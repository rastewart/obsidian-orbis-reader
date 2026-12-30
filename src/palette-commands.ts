// The commands that stand in for a menu or a settings page: page numbers, What's new, the display style settings, the
// reader theme and font, the marks bar's actions, auto-scroll's bar, play and speed, the reading ruler and its three
// settings, and listening's play, skip and speed.
//
// See docs/design/palette-commands.md. **Each goes through the path its control uses**, so the book and every other
// open surface follow it: a device setting is written and the readers refreshed, as the settings page's
// `setControlValue` does; a display style setting is stored and announced, as the display style menu's `saveSetting`
// does; the selection commands press the marks bar's own button.
//
// **Each says what it did when the page does not show it**: a value with three settings, a change seen only on the next
// page turn, a speed. One you can see on the page says nothing, as **Toggle scrolled mode** says nothing.

import { type App, FuzzySuggestModal, Notice } from 'obsidian';
import { parseBoldText, STORAGE_KEY_BOLD_TEXT } from './bold-text';
import { type DeviceSettings, deviceSetting, setDeviceSetting } from './device-settings';
import { type FontChoice, fontChoices } from './fonts';
import {
  autoHyphenates,
  HYPHENATION_LABELS,
  type Hyphenation,
  parseHyphenation,
  STORAGE_KEY_HYPHENATION,
} from './hyphenation';
import { t } from './i18n';
import type { TranslationKey } from './i18n/en';
import type OrbisReaderPlugin from './main';
import { VIEW_TYPE_ORBIS } from './OrbisReaderView';
import { PAGE_TURN_LABELS, parsePageTurn, STORAGE_KEY_PAGE_TURN } from './page-turn';
import {
  PARAGRAPH_INDENT_LABELS,
  PARAGRAPH_INDENTS,
  parseParagraphIndent,
  STORAGE_KEY_PARAGRAPH_INDENT,
} from './paragraph-indent';
import { type ProgressHome, toggleProgress } from './progress-place';
import type { SelectionAction } from './reader/AnnotationController';
import {
  RULER_DIMMINGS,
  RULER_HANDLES,
  RULER_LINES,
  settleRulerDimming,
  settleRulerHandle,
  settleRulerLines,
} from './reader/ruler-place';
import { formatRate } from './reader/TtsController';
import { resolveThemeId, type ThemeChoice, themeChoices } from './reader-themes';
import { RULER_DIMMING_LABELS, RULER_HANDLE_LABELS, rulerLinesLabel } from './ruler-settings';
import {
  DISPLAY_DEFAULTS,
  type PageDisplay,
  STORAGE_KEY_FLOW,
  STORAGE_KEY_FONT_FAMILY,
  STORAGE_KEY_THEME,
} from './settings';
import { openWhatsNew } from './WhatsNewModal';

/** The value after `current`, wrapping round; the first when `current` is not one of them. */
export function nextOf<T>(values: readonly T[], current: T): T {
  return values[(values.indexOf(current) + 1) % values.length];
}

/** **Page numbers or locations** in the dropdown's order, with the names it gives them. */
export const PAGE_DISPLAYS: readonly PageDisplay[] = ['pages', 'locations', 'both'];
const PAGE_DISPLAY_LABELS: Record<PageDisplay, TranslationKey> = {
  pages: 'toolbar_page.show_page_numbers',
  locations: 'toolbar_page.show_locations',
  both: 'toolbar_page.show_both',
};

/** **Hyphenation** in the dropdown's order. */
export const HYPHENATIONS: readonly Hyphenation[] = ['book', 'on', 'off'];

/** A device setting, as the settings page writes one: stored beside the device, and the open readers told. */
function setDevice<K extends keyof DeviceSettings>(plugin: OrbisReaderPlugin, key: K, value: DeviceSettings[K]): void {
  setDeviceSetting(key, value);
  plugin.refreshViews();
}

/** A display style setting, as the display style menu writes one: stored, and announced to every reader. */
function setDisplay(app: App, key: string, value: string): void {
  app.saveLocalStorage(key, value);
  app.workspace.trigger('orbis:settings-change', key, value);
}

const stored = (app: App, key: string): string | null => app.loadLocalStorage(key) as string | null;

/** Whether a book is open in any tab: what **Switch display style** asks, and the two lists below with it. */
const bookOpen = (plugin: OrbisReaderPlugin): boolean =>
  plugin.app.workspace.getLeavesOfType(VIEW_TYPE_ORBIS).length > 0;

class SwitchThemeModal extends FuzzySuggestModal<ThemeChoice> {
  constructor(private plugin: OrbisReaderPlugin) {
    super(plugin.app);
    this.setPlaceholder(t('quick_pick.switch_theme_placeholder'));
  }
  getItems(): ThemeChoice[] {
    const s = this.plugin.settings;
    return themeChoices(s, resolveThemeId(stored(this.app, STORAGE_KEY_THEME) ?? DISPLAY_DEFAULTS.theme, s));
  }
  getItemText(item: ThemeChoice): string {
    return item.label;
  }
  onChooseItem(item: ThemeChoice): void {
    setDisplay(this.app, STORAGE_KEY_THEME, item.id);
  }
}

class SwitchFontModal extends FuzzySuggestModal<FontChoice> {
  constructor(private plugin: OrbisReaderPlugin) {
    super(plugin.app);
    this.setPlaceholder(t('quick_pick.switch_font_placeholder'));
  }
  getItems(): FontChoice[] {
    const current = stored(this.app, STORAGE_KEY_FONT_FAMILY) || DISPLAY_DEFAULTS.fontFamily;
    return fontChoices(this.plugin.settings.hiddenFonts ?? [], current, activeDocument);
  }
  getItemText(item: FontChoice): string {
    return item.label;
  }
  onChooseItem(item: FontChoice): void {
    setDisplay(this.app, STORAGE_KEY_FONT_FAMILY, item.value);
  }
}

export function registerPaletteCommands(plugin: OrbisReaderPlugin): void {
  const { app } = plugin;
  const withBook = (run: () => void) => (checking: boolean) => {
    if (!plugin.getActiveView()) return false;
    if (!checking) run();
    return true;
  };

  // ── Page numbers: device settings, offered with or without a book, since they change what every book shows ──

  plugin.addCommand({
    id: 'orbis-cycle-page-numbers-or-locations',
    name: t('command_palette.cycle_page_numbers_or_locations'),
    callback: () => {
      const next = nextOf(PAGE_DISPLAYS, deviceSetting('pageNumbersOrLocations'));
      setDevice(plugin, 'pageNumbersOrLocations', next);
      new Notice(t('notices.page_numbers_now', { value: t(PAGE_DISPLAY_LABELS[next]) }));
    },
  });

  plugin.addCommand({
    id: 'orbis-toggle-page-breaks-in-the-text',
    name: t('command_palette.toggle_page_breaks'),
    callback: () => {
      const on = !deviceSetting('showPageBreaks');
      setDevice(plugin, 'showPageBreaks', on);
      // The setting's own row is hidden with Locations, so the command is the one place it can be set unseen.
      if (on && deviceSetting('pageNumbersOrLocations') === 'locations')
        new Notice(t('notices.page_breaks_hidden_by_locations'));
    },
  });

  // One command for each indicator, so a hotkey always does the same thing. Focus mode hides the toolbar, so one of the
  // two is never on screen, and with no book open neither is: then a notice says what changed.
  const toggleIndicator = (home: ProgressHome, onNotice: TranslationKey, offNotice: TranslationKey) => () => {
    const on = toggleProgress(home);
    plugin.refreshViews();
    const view = plugin.getActiveView();
    if (!view || view.focusMode !== (home === 'focus')) new Notice(t(on ? onNotice : offNotice));
  };

  // The id is from when one command was for both, kept for the hotkeys set on it.
  plugin.addCommand({
    id: 'orbis-toggle-reading-progress-indicator',
    name: t('command_palette.toggle_toolbar_progress_indicator'),
    callback: toggleIndicator('toolbar', 'notices.toolbar_progress_on', 'notices.toolbar_progress_off'),
  });

  plugin.addCommand({
    id: 'orbis-toggle-focus-mode-progress-indicator',
    name: t('command_palette.toggle_focus_mode_progress_indicator'),
    callback: toggleIndicator('focus', 'notices.focus_progress_on', 'notices.focus_progress_off'),
  });

  plugin.addCommand({
    id: 'orbis-toggle-page-arrows',
    name: t('command_palette.toggle_page_arrows'),
    callback: () => setDevice(plugin, 'showPageArrows', !deviceSetting('showPageArrows')),
  });

  // The same dialog as the settings page's What's new button.
  plugin.addCommand({
    id: 'orbis-show-whats-new',
    name: t('command_palette.show_whats_new'),
    callback: () => openWhatsNew(app, plugin.manifest.version),
  });

  // ── Display style settings: they change the display style in use, as Increase font size does ──

  plugin.addCommand({
    id: 'orbis-toggle-bold-text',
    name: t('command_palette.toggle_bold_text'),
    checkCallback: withBook(() => {
      const on = parseBoldText(stored(app, STORAGE_KEY_BOLD_TEXT)) !== 'on';
      setDisplay(app, STORAGE_KEY_BOLD_TEXT, on ? 'on' : 'off');
    }),
  });

  // Says the value, since a page can show no paragraph that starts on it, and None can match the book.
  plugin.addCommand({
    id: 'orbis-cycle-paragraph-indent',
    name: t('command_palette.cycle_paragraph_indent'),
    checkCallback: withBook(() => {
      const next = nextOf(PARAGRAPH_INDENTS, parseParagraphIndent(stored(app, STORAGE_KEY_PARAGRAPH_INDENT)));
      setDisplay(app, STORAGE_KEY_PARAGRAPH_INDENT, next);
      new Notice(t('notices.paragraph_indent_now', { value: t(PARAGRAPH_INDENT_LABELS[next]) }));
    }),
  });

  plugin.addCommand({
    id: 'orbis-cycle-hyphenation',
    name: t('command_palette.cycle_hyphenation'),
    checkCallback: withBook(() => {
      const next = nextOf(HYPHENATIONS, parseHyphenation(stored(app, STORAGE_KEY_HYPHENATION)));
      setDisplay(app, STORAGE_KEY_HYPHENATION, next);
      const now = t('notices.hyphenation_now', { value: t(HYPHENATION_LABELS[next]) });
      // On, where the device cannot hyphenate, changes nothing on the page: the display style menu says so, and so does this.
      const cannot = next === 'on' && !autoHyphenates(activeDocument);
      new Notice(cannot ? `${now}\n${t('appearance_page.hyphenation_unsupported')}` : now);
    }),
  });

  // Hidden in Scrolled mode, as the Page turn setting is: there is no page to turn.
  plugin.addCommand({
    id: 'orbis-toggle-page-turn-animation',
    name: t('command_palette.toggle_page_turn_animation'),
    checkCallback: (checking) => {
      if (!plugin.getActiveView() || stored(app, STORAGE_KEY_FLOW) === 'scrolled') return false;
      if (!checking) {
        const next = parsePageTurn(stored(app, STORAGE_KEY_PAGE_TURN)) === 'slide' ? 'none' : 'slide';
        setDisplay(app, STORAGE_KEY_PAGE_TURN, next);
        new Notice(t('notices.page_turn_now', { value: t(PAGE_TURN_LABELS[next]) }));
      }
      return true;
    },
  });

  // With a book open in any tab, as Switch display style: notes beside the book is the usual layout.
  plugin.addCommand({
    id: 'orbis-switch-reader-theme',
    name: t('command_palette.switch_reader_theme'),
    checkCallback: (checking) => {
      if (!bookOpen(plugin)) return false;
      if (!checking) new SwitchThemeModal(plugin).open();
      return true;
    },
  });

  plugin.addCommand({
    id: 'orbis-switch-font',
    name: t('command_palette.switch_font'),
    checkCallback: (checking) => {
      if (!bookOpen(plugin)) return false;
      if (!checking) new SwitchFontModal(plugin).open();
      return true;
    },
  });

  // ── The marks bar's buttons ──
  //
  // Offered whenever a book is open, not only with a selection: opening the palette takes the keyboard out of the
  // book, and a command hidden then would be hidden exactly when its notice is the useful answer.
  for (const [id, name, action] of [
    ['orbis-look-up-selection', 'command_palette.look_up_selection', 'look-up'],
    ['orbis-add-note-to-selection', 'command_palette.add_note_to_selection', 'add-note'],
    ['orbis-copy-selected-text', 'command_palette.copy_selected_text', 'copy-text'],
    ['orbis-copy-link-to-selection', 'command_palette.copy_link_to_selection', 'copy-link'],
  ] as const satisfies ReadonlyArray<readonly [string, TranslationKey, SelectionAction]>) {
    plugin.addCommand({
      id,
      name: t(name),
      checkCallback: (checking) => {
        const view = plugin.getActiveView();
        if (!view) return false;
        if (checking) return true;
        const pressed = view.pressSelectionButton(action);
        if (pressed === 'none') new Notice(t('notices.select_a_passage_first'));
        else if (pressed === 'hidden') new Notice(t('notices.not_available_for_selection'));
        return true;
      },
    });
  }

  // ── Auto-scroll, the reading ruler and listening ──

  // In Paged mode too, where a notice says which mode it needs.
  plugin.addCommand({
    id: 'orbis-toggle-auto-scroll',
    name: t('command_palette.toggle_auto_scroll'),
    checkCallback: withBook(() => plugin.getActiveView()?.autoScroll.toggle()),
  });

  plugin.addCommand({
    id: 'orbis-play-or-pause-auto-scroll',
    name: t('command_palette.play_or_pause_auto_scroll'),
    checkCallback: withBook(() => plugin.getActiveView()?.autoScroll.playOrPauseAnywhere()),
  });

  // The speed is on a bar that may be closed, as the listening bar's is.
  for (const [id, name, direction] of [
    ['orbis-increase-auto-scroll-speed', 'command_palette.increase_auto_scroll_speed', 1],
    ['orbis-decrease-auto-scroll-speed', 'command_palette.decrease_auto_scroll_speed', -1],
  ] as const) {
    plugin.addCommand({
      id,
      name: t(name),
      checkCallback: withBook(() => {
        const wpm = plugin.getActiveView()?.autoScroll.stepSpeed(direction);
        if (wpm === undefined) return;
        new Notice(t('notices.auto_scroll_speed_now', { speed: t('stats_tab.n_wpm', { n: String(wpm) }) }));
      }),
    });
  }

  plugin.addCommand({
    id: 'orbis-toggle-reading-ruler',
    name: t('command_palette.toggle_reading_ruler'),
    checkCallback: withBook(() => plugin.getActiveView()?.toggleReadingRuler()),
  });

  // Each says the value, since the ruler can be off, and a small page has room for fewer lines than are set.
  plugin.addCommand({
    id: 'orbis-cycle-reading-ruler-height',
    name: t('command_palette.cycle_reading_ruler_height'),
    checkCallback: withBook(() => {
      const next = nextOf(RULER_LINES, settleRulerLines(deviceSetting('readingRulerLines')));
      setDevice(plugin, 'readingRulerLines', next);
      new Notice(t('notices.reading_ruler_height_now', { value: rulerLinesLabel(next) }));
    }),
  });

  plugin.addCommand({
    id: 'orbis-cycle-reading-ruler-dimming',
    name: t('command_palette.cycle_reading_ruler_dimming'),
    checkCallback: withBook(() => {
      const next = nextOf(RULER_DIMMINGS, settleRulerDimming(deviceSetting('readingRulerDimming')));
      setDevice(plugin, 'readingRulerDimming', next);
      new Notice(t('notices.reading_ruler_dimming_now', { value: t(RULER_DIMMING_LABELS[next]) }));
    }),
  });

  plugin.addCommand({
    id: 'orbis-cycle-reading-ruler-handle',
    name: t('command_palette.cycle_reading_ruler_handle'),
    checkCallback: withBook(() => {
      const next = nextOf(RULER_HANDLES, settleRulerHandle(deviceSetting('readingRulerHandle')));
      setDevice(plugin, 'readingRulerHandle', next);
      new Notice(t('notices.reading_ruler_handle_now', { value: t(RULER_HANDLE_LABELS[next]) }));
    }),
  });

  plugin.addCommand({
    id: 'orbis-play-or-pause-listening',
    name: t('command_palette.play_or_pause_listening'),
    checkCallback: withBook(() => plugin.getActiveView()?.playOrPauseListening()),
  });

  // Hidden until audio has started, since before then there is nothing to skip through.
  for (const [id, name, direction] of [
    ['orbis-skip-back', 'command_palette.skip_back', -1],
    ['orbis-skip-forward', 'command_palette.skip_forward', 1],
  ] as const) {
    plugin.addCommand({
      id,
      name: t(name),
      checkCallback: (checking) => {
        const view = plugin.getActiveView();
        if (!view?.listeningStarted()) return false;
        if (!checking) view.skipListening(direction);
        return true;
      },
    });
  }

  // The speed is on the listening bar's chip, which may be closed, so the notice says it.
  for (const [id, name, direction] of [
    ['orbis-increase-listening-speed', 'command_palette.increase_listening_speed', 1],
    ['orbis-decrease-listening-speed', 'command_palette.decrease_listening_speed', -1],
  ] as const) {
    plugin.addCommand({
      id,
      name: t(name),
      checkCallback: withBook(() => {
        const rate = plugin.getActiveView()?.stepListeningSpeed(direction);
        if (rate !== undefined) new Notice(t('notices.listening_speed_now', { speed: formatRate(rate) }));
      }),
    });
  }
}
