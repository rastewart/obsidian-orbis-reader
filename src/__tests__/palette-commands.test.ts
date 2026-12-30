// The commands that stand in for a menu or a settings page: what each writes, what it says, and when it is offered.
// See src/palette-commands.ts and docs/design/palette-commands.md. That they change the book is in e2e/tests/palette-commands.ts.

import type { Command } from 'obsidian';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const notices: string[] = [];
vi.mock('obsidian', async (load) => ({
  ...(await load<object>()),
  Notice: class {
    constructor(message: string) {
      notices.push(message);
    }
  },
}));

const device: Record<string, unknown> = {};
vi.mock('../device-settings', () => ({
  deviceSetting: (key: string) => device[key],
  setDeviceSetting: (key: string, value: unknown) => {
    device[key] = value;
  },
}));

let hyphenates = true;
// What `autoHyphenates` would probe; it is answered by `hyphenates` instead.
vi.stubGlobal('activeDocument', {});
vi.mock('../hyphenation', async (load) => ({
  ...(await load<object>()),
  autoHyphenates: () => hyphenates,
}));

const openWhatsNew = vi.fn<(app: unknown, version: string) => void>();
vi.mock('../WhatsNewModal', () => ({
  openWhatsNew: (app: unknown, version: string) => {
    openWhatsNew(app, version);
  },
}));

const { HYPHENATIONS, nextOf, PAGE_DISPLAYS, registerPaletteCommands } = await import('../palette-commands');

interface ViewStub {
  focusMode: boolean;
  pressSelectionButton: ReturnType<typeof vi.fn>;
  playOrPauseListening: ReturnType<typeof vi.fn>;
  listeningStarted: () => boolean;
  skipListening: ReturnType<typeof vi.fn>;
  stepListeningSpeed: (direction: 1 | -1) => number;
  toggleReadingRuler: ReturnType<typeof vi.fn>;
  autoScroll: {
    toggle: ReturnType<typeof vi.fn>;
    playOrPauseAnywhere: ReturnType<typeof vi.fn>;
    stepSpeed: (direction: 1 | -1) => number;
  };
}

function viewStub(over: Partial<ViewStub> = {}): ViewStub {
  return {
    focusMode: false,
    pressSelectionButton: vi.fn(() => 'pressed'),
    playOrPauseListening: vi.fn(),
    listeningStarted: () => false,
    skipListening: vi.fn(),
    stepListeningSpeed: (direction) => 1 + direction / 10,
    toggleReadingRuler: vi.fn(),
    autoScroll: {
      toggle: vi.fn(),
      playOrPauseAnywhere: vi.fn(),
      stepSpeed: (direction) => 200 + direction * 25,
    },
    ...over,
  };
}

/** The plugin, as far as the commands reach into it, with a book open unless `view` is null. */
function setup(view: ViewStub | null = viewStub()) {
  const storage = new Map<string, string>();
  const announced: Array<[string, string]> = [];
  const commands = new Map<string, Command>();
  const refreshViews = vi.fn();
  const plugin = {
    app: {
      loadLocalStorage: (key: string) => storage.get(key) ?? null,
      saveLocalStorage: (key: string, value: string) => storage.set(key, value),
      workspace: {
        trigger: (_event: string, key: string, value: string) => announced.push([key, value]),
        getLeavesOfType: () => (view ? [{}] : []),
      },
    },
    settings: { readerThemes: [], hiddenFonts: [] },
    manifest: { version: '0.1.10' },
    refreshViews,
    getActiveView: () => view,
    addCommand: (command: Command) => commands.set(command.id.replace(/^orbis-/, ''), command),
  };
  registerPaletteCommands(plugin as never);
  const command = (id: string): Command => {
    const found = commands.get(id);
    if (!found) throw new Error(`no command ${id}`);
    return found;
  };
  return {
    storage,
    announced,
    refreshViews,
    commands,
    run: (id: string) => {
      const c = command(id);
      if (c.callback) c.callback();
      else c.checkCallback?.(false);
    },
    offered: (id: string) => {
      const c = command(id);
      return c.callback ? true : c.checkCallback?.(true) === true;
    },
  };
}

beforeEach(() => {
  notices.length = 0;
  for (const key of Object.keys(device)) delete device[key];
  Object.assign(device, {
    pageNumbersOrLocations: 'pages',
    showPageBreaks: false,
    showProgressIndicator: true,
    showFocusProgressIndicator: true,
    showPageArrows: true,
    readingRulerLines: 3,
    readingRulerDimming: 'medium',
    readingRulerHandle: 'right',
  });
  hyphenates = true;
  openWhatsNew.mockClear();
});

describe('nextOf', () => {
  it('steps through the values and wraps round, starting from the first for an unknown one', () => {
    expect(nextOf(PAGE_DISPLAYS, 'pages')).toBe('locations');
    expect(nextOf(PAGE_DISPLAYS, 'both')).toBe('pages');
    expect(nextOf(HYPHENATIONS, 'off')).toBe('book');
    expect(nextOf(['a', 'b'], 'z')).toBe('a');
  });
});

describe('the commands', () => {
  it('registers twenty-nine, none with a default hotkey', () => {
    const { commands } = setup();
    expect(commands.size).toBe(29);
    expect([...commands.values()].filter((c) => c.hotkeys)).toEqual([]);
  });
});

describe('page numbers and the reading settings', () => {
  it('cycles Page numbers or locations, tells the readers and names the new value', () => {
    const { run, refreshViews } = setup();
    run('cycle-page-numbers-or-locations');
    expect(device.pageNumbersOrLocations).toBe('locations');
    expect(refreshViews).toHaveBeenCalledTimes(1);
    expect(notices).toEqual(['Page numbers or locations: Locations']);
    run('cycle-page-numbers-or-locations');
    run('cycle-page-numbers-or-locations');
    expect(device.pageNumbersOrLocations).toBe('pages');
  });

  it('turns page breaks on and off, and says when Locations hides them', () => {
    const { run } = setup();
    run('toggle-page-breaks-in-the-text');
    expect(device.showPageBreaks).toBe(true);
    expect(notices).toEqual([]);
    run('toggle-page-breaks-in-the-text');
    device.pageNumbersOrLocations = 'locations';
    run('toggle-page-breaks-in-the-text');
    expect(notices).toEqual([
      'Page breaks are on. They do not show while Page numbers or locations is set to Locations.',
    ]);
  });

  it('toggles the progress indicator and the page arrows without a notice', () => {
    const { run, refreshViews } = setup();
    run('toggle-reading-progress-indicator');
    run('toggle-page-arrows');
    expect(device).toMatchObject({ showProgressIndicator: false, showPageArrows: false });
    expect(refreshViews).toHaveBeenCalledTimes(2);
    expect(notices).toEqual([]);
  });

  it('toggles each progress indicator on its own, with a notice when that one is not on screen', () => {
    const TOOLBAR = 'toggle-reading-progress-indicator';
    const FOCUS = 'toggle-focus-mode-progress-indicator';
    const cases = [
      { view: viewStub({ focusMode: true }), quiet: FOCUS, notes: { [TOOLBAR]: 'Toolbar' } },
      { view: viewStub(), quiet: TOOLBAR, notes: { [FOCUS]: 'Focus mode' } },
      { view: null, quiet: null, notes: { [TOOLBAR]: 'Toolbar', [FOCUS]: 'Focus mode' } },
    ];
    for (const { view, quiet, notes } of cases) {
      const { run } = setup(view);
      notices.length = 0;
      if (quiet) {
        run(quiet);
        run(quiet);
      }
      expect(notices).toEqual([]);
      for (const [id, name] of Object.entries(notes)) {
        run(id);
        run(id);
        expect(notices.splice(0)).toEqual([`${name} progress indicator: off`, `${name} progress indicator: on`]);
      }
    }
    const { run } = setup();
    run(TOOLBAR);
    expect(device).toMatchObject({ showProgressIndicator: false, showFocusProgressIndicator: true });
    run(FOCUS);
    run(TOOLBAR);
    expect(device).toMatchObject({ showProgressIndicator: true, showFocusProgressIndicator: false });
  });

  it('offers the device settings and What’s new with no book open', () => {
    const { offered, run } = setup(null);
    for (const id of [
      'cycle-page-numbers-or-locations',
      'toggle-page-breaks-in-the-text',
      'toggle-reading-progress-indicator',
      'toggle-focus-mode-progress-indicator',
      'toggle-page-arrows',
      'show-whats-new',
    ])
      expect(offered(id), id).toBe(true);
    run('show-whats-new');
    expect(openWhatsNew).toHaveBeenCalledWith(expect.anything(), '0.1.10');
  });
});

describe('display style settings', () => {
  it('toggles bold text, stored and announced as the display style menu does', () => {
    const { run, storage, announced } = setup();
    run('toggle-bold-text');
    expect(storage.get('orbis-bold-text')).toBe('on');
    expect(announced).toEqual([['orbis-bold-text', 'on']]);
    run('toggle-bold-text');
    expect(storage.get('orbis-bold-text')).toBe('off');
  });

  it('cycles the paragraph indent from the book’s through every value, and names each', () => {
    const { run, storage } = setup();
    for (let i = 0; i < 5; i++) run('cycle-paragraph-indent');
    expect(notices).toEqual(
      ['None', 'Small', 'Medium', 'Large', 'Follow the book'].map((v) => `Paragraph indent: ${v}`)
    );
    expect(storage.get('orbis-paragraph-indent')).toBe('book');
  });

  it('cycles hyphenation from the book’s, and says when this device cannot hyphenate', () => {
    const { run, storage } = setup();
    hyphenates = false;
    run('cycle-hyphenation');
    expect(storage.get('orbis-hyphenation')).toBe('on');
    expect(notices).toEqual(['Hyphenation: On\nThis device does not hyphenate words automatically.']);
    run('cycle-hyphenation');
    expect(notices[1]).toBe('Hyphenation: Off');
  });

  it('toggles the page turn animation, and is hidden in Scrolled mode', () => {
    const { run, storage, offered } = setup();
    run('toggle-page-turn-animation');
    expect(storage.get('orbis-page-turn')).toBe('slide');
    expect(notices).toEqual(['Page turn: Slide']);
    storage.set('orbis-flow', 'scrolled');
    expect(offered('toggle-page-turn-animation')).toBe(false);
  });

  it('needs a book open', () => {
    const { offered } = setup(null);
    for (const id of [
      'toggle-bold-text',
      'cycle-paragraph-indent',
      'cycle-hyphenation',
      'toggle-page-turn-animation',
      'switch-reader-theme',
      'switch-font',
    ])
      expect(offered(id), id).toBe(false);
  });
});

describe('the marks bar', () => {
  it('presses the button, and says when there is no selection or the selection has no such button', () => {
    const view = viewStub();
    const { run } = setup(view);
    run('look-up-selection');
    expect(view.pressSelectionButton).toHaveBeenLastCalledWith('look-up');
    expect(notices).toEqual([]);
    view.pressSelectionButton.mockReturnValueOnce('none');
    run('copy-selected-text');
    view.pressSelectionButton.mockReturnValueOnce('hidden');
    run('add-note-to-selection');
    expect(notices).toEqual(['Select a passage first.', 'Not available for this selection.']);
    run('copy-link-to-selection');
    expect(view.pressSelectionButton).toHaveBeenLastCalledWith('copy-link');
  });
});

describe('auto-scroll and the reading ruler', () => {
  it('opens the auto-scroll bar, plays or pauses, and turns the ruler on or off', () => {
    const view = viewStub();
    const { run } = setup(view);
    run('toggle-auto-scroll');
    run('play-or-pause-auto-scroll');
    run('toggle-reading-ruler');
    expect(view.autoScroll.toggle).toHaveBeenCalledTimes(1);
    expect(view.autoScroll.playOrPauseAnywhere).toHaveBeenCalledTimes(1);
    expect(view.toggleReadingRuler).toHaveBeenCalledTimes(1);
    expect(notices).toEqual([]);
  });

  it('steps the auto-scroll speed and names it', () => {
    const { run } = setup();
    run('increase-auto-scroll-speed');
    run('decrease-auto-scroll-speed');
    expect(notices).toEqual(['Auto-scroll speed: 225 wpm', 'Auto-scroll speed: 175 wpm']);
  });

  it('cycles each of the ruler’s settings through every value, tells the readers and names each', () => {
    const { run, refreshViews } = setup();
    for (const [id, key, name, values] of [
      [
        'height',
        'readingRulerLines',
        'height',
        { 5: '5 lines', 7: '7 lines', 9: '9 lines', 1: '1 line', 3: '3 lines' },
      ],
      ['dimming', 'readingRulerDimming', 'dimming', { strong: 'Strong', light: 'Light', medium: 'Medium' }],
      ['handle', 'readingRulerHandle', 'handle', { off: 'Off', left: 'Left', right: 'Right' }],
    ] as const) {
      const was = device[key];
      const said = new Map<string, string>();
      for (let i = 0; i < Object.keys(values).length; i++) {
        run(`cycle-reading-ruler-${id}`);
        said.set(String(device[key]), notices.splice(0).join());
      }
      expect(Object.fromEntries(said)).toEqual(
        Object.fromEntries(Object.entries(values).map(([value, label]) => [value, `Reading ruler ${name}: ${label}`]))
      );
      expect(device[key]).toBe(was);
    }
    expect(refreshViews).toHaveBeenCalledTimes(11);
  });

  it('starts a cycle from the default when what is stored is not one of the values', () => {
    const { run } = setup();
    Object.assign(device, { readingRulerLines: 4, readingRulerHandle: undefined });
    run('cycle-reading-ruler-height');
    run('cycle-reading-ruler-handle');
    expect(device).toMatchObject({ readingRulerLines: 5, readingRulerHandle: 'off' });
  });

  it('needs a book open', () => {
    const { commands, offered } = setup(null);
    const ids = [...commands.keys()].filter((id) => /auto-scroll|reading-ruler/.test(id));
    expect(ids).toHaveLength(8);
    for (const id of ids) expect(offered(id), id).toBe(false);
  });
});

describe('listening', () => {
  it('plays or pauses', () => {
    const view = viewStub();
    setup(view).run('play-or-pause-listening');
    expect(view.playOrPauseListening).toHaveBeenCalledTimes(1);
  });

  it('offers Skip back and Skip forward only once audio has started', () => {
    const idle = setup(viewStub());
    expect(idle.offered('skip-back')).toBe(false);
    const view = viewStub({ listeningStarted: () => true });
    const started = setup(view);
    started.run('skip-back');
    started.run('skip-forward');
    expect(view.skipListening.mock.calls).toEqual([[-1], [1]]);
  });

  it('steps the speed and names it', () => {
    const { run } = setup();
    run('increase-listening-speed');
    run('decrease-listening-speed');
    expect(notices).toEqual(['Listening speed: 1.1×', 'Listening speed: 0.9×']);
  });
});
