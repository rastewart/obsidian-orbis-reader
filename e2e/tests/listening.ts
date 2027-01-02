// Listening with a made-up voice, which is silent and takes a moment for each sentence: what it is given to read, the
// sleep timer, and the full-screen player on a small phone. The timer's rules are in src/__tests__/sleep-timer.test.ts
// and the footnote numbers' in tts-note-refs.test.ts. See docs/design/text-to-speech.md.

import {
  closeSettings,
  noticeCount,
  noticesSince,
  openBook,
  orbisCommands,
  runCommand,
  setDisplay,
  setPluginSetting,
  settledPlace,
  turnTo,
} from '../in-page';
import { dismissDialogs, type E2eTest, expect, until } from '../runner';

type Page = Parameters<E2eTest['run']>[0]['page'];

const FOOTNOTES = 'fixtures/footnotes.epub';
const SLEEP = 'orbis-reader:orbis-set-sleep-timer';
const LOCK = 'orbis-reader:orbis-lock-listening-controls';
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Opens the full-screen audio player with the silent voice, and reads from the page shown if `play`. */
function listen(msEach: number, play: boolean): void {
  type Tts = Record<string, unknown> & {
    startListenMode(): boolean;
    start(): void;
    screen: { keepOn: unknown };
    voiceGate: { withVoice: unknown };
  };
  const w = window as unknown as {
    app: { workspace: { getLeavesOfType(t: string): { view: { tts: Tts } }[] } };
    heard: string[];
    screenOn: boolean;
  };
  const { tts } = w.app.workspace.getLeavesOfType('orbis-reader')[0].view;
  w.heard = [];
  w.screenOn = false;
  tts.screen.keepOn = (on: boolean) => {
    w.screenOn = on;
    return Promise.resolve();
  };
  let finish: (() => void) | null = null;
  const stop = () => finish?.();
  tts.engine = {
    id: 'web-speech',
    label: 'Silent',
    isAvailable: () => true,
    speak: (text: string) =>
      new Promise<void>((resolve) => {
        w.heard.push(text);
        const timer = window.setTimeout(() => stop(), msEach);
        finish = () => {
          window.clearTimeout(timer);
          finish = null;
          resolve();
        };
      }),
    pause: stop,
    resume: () => {},
    stop,
    setRate: () => {},
    canPauseMidUtterance: () => false,
    dispose: stop,
  };
  tts.canSpeakNow = () => Promise.resolve(true);
  tts.voiceGate.withVoice = (then: (downloaded: boolean) => void) => Promise.resolve(then(false));
  tts.dropEngineIfVoiceChanged = () => false;
  tts.loadRecordedFor = () => Promise.resolve(null);
  tts.startListenMode();
  if (play) tts.start();
}

/** Gives every track a silent recording of four sentences, one second each. Call it after `listen`. */
function recordSilently(): void {
  const w = window as unknown as {
    app: { workspace: { getLeavesOfType(t: string): { view: { tts: Record<string, unknown> } }[] } };
  };
  const { tts } = w.app.workspace.getLeavesOfType('orbis-reader')[0].view;
  const RATE = 8000;
  const wav = new DataView(new ArrayBuffer(44 + RATE * 4));
  const text = (at: number, s: string) => [...s].forEach((c, i) => wav.setUint8(at + i, c.charCodeAt(0)));
  text(0, 'RIFF');
  wav.setUint32(4, 36 + RATE * 4, true);
  text(8, 'WAVEfmt ');
  wav.setUint32(16, 16, true);
  wav.setUint16(20, 1, true);
  wav.setUint16(22, 1, true);
  wav.setUint32(24, RATE, true);
  wav.setUint32(28, RATE, true);
  wav.setUint16(32, 1, true);
  wav.setUint16(34, 8, true);
  text(36, 'data');
  wav.setUint32(40, RATE * 4, true);
  for (let i = 44; i < wav.byteLength; i++) wav.setUint8(i, 128);
  const segments = [0, 1, 2, 3].map((start) => ({ start, dur: 1, cfi: '', text: `Sentence ${start}.` }));
  tts.loadRecordedFor = (chapterIndex: number) =>
    Promise.resolve({
      chapterIndex,
      audioUrl: URL.createObjectURL(new Blob([wav.buffer], { type: 'audio/wav' })),
      duration: 4,
      laterRecorded: new Map(),
      segments,
    });
}

/** Where the recording is: its track, and the seconds into it. */
function recordingAt(): { track: number; seconds: number } {
  type Tts = { recordedChapterIdx: number; recorded: { currentTime: number } | null };
  const w = window as unknown as {
    app: { workspace: { getLeavesOfType(t: string): { view: { tts: Tts } }[] } };
  };
  const { tts } = w.app.workspace.getLeavesOfType('orbis-reader')[0].view;
  return { track: tts.recordedChapterIdx, seconds: tts.recorded?.currentTime ?? -1 };
}

/** What was read, whether it goes on, and what the player and its timer say. */
function listening(): {
  heard: string[];
  playing: boolean;
  track: string;
  left: string;
  label: string;
  screenOn: boolean;
} {
  const w = window as unknown as {
    app: { workspace: { getLeavesOfType(t: string): { view: { tts: { isPlaying(): boolean } } }[] } };
    heard: string[];
    screenOn: boolean;
  };
  const timer = document.querySelector('.orbis-tts-player-sleep');
  return {
    heard: [...w.heard],
    playing: w.app.workspace.getLeavesOfType('orbis-reader')[0].view.tts.isPlaying(),
    track: document.querySelector('.orbis-tts-player-chapter-label')?.textContent ?? '',
    left: timer?.textContent ?? '',
    label: timer?.getAttribute('aria-label') ?? '',
    screenOn: w.screenOn,
  };
}

/** Moves the sleep timer's clock on, so a test doesn't wait for minutes. */
function minutesPass(minutes: number): void {
  const w = window as unknown as {
    app: {
      workspace: { getLeavesOfType(t: string): { view: { tts: { sleep: { timer: { now: () => number } } } } }[] };
    };
  };
  const { timer } = w.app.workspace.getLeavesOfType('orbis-reader')[0].view.tts.sleep;
  const { now } = timer;
  timer.now = () => now() + minutes * 60_000;
}

function pressIn(where: string, label: string): void {
  const b = [...document.querySelectorAll<HTMLElement>(`${where} button, button${where}`)].find(
    (e) => e.isShown() && (!label || e.textContent === label || e.getAttribute('aria-label') === label)
  );
  if (!b) throw new Error(`no button ${label} in ${where}`);
  b.click();
}

/** The Sleep timer dialog's lines and buttons, as read on the screen. */
function timerDialog(): {
  now: string;
  times: string[];
  minutes: string;
  chapters: string;
  after: string;
  off: boolean;
} {
  const all = (s: string) => [...document.querySelectorAll(`.orbis-sleep-timer ${s}`)].map((e) => e.textContent ?? '');
  const [minutes = '', chapters = ''] = all('.orbis-sleep-value');
  return {
    now: all('.orbis-sleep-now').join(),
    times: all('.orbis-sleep-times button'),
    minutes,
    chapters,
    after: all('.orbis-sleep-after').join(),
    off: all('button').includes('Turn off'),
  };
}

/** The background behind the full-screen player, as set and as drawn through its brightness. */
function playerColors(): string {
  const w = window as unknown as { app: { workspace: { getLeavesOfType(t: string): { view: ItemView }[] } } };
  type ItemView = { contentEl: HTMLElement };
  const { style } = w.app.workspace.getLeavesOfType('orbis-reader')[0].view.contentEl;
  return `${style.getPropertyValue('--orbis-host-bg')} ${style.getPropertyValue('--orbis-host-filter')}`;
}

/** As when another device's settings reach this one. */
function settingsArrive(): Promise<void> {
  type Plugin = { onExternalSettingsChange(): Promise<void> };
  const w = window as unknown as { app: { plugins: { plugins: Record<string, Plugin> } } };
  return w.app.plugins.plugins['orbis-reader'].onExternalSettingsChange();
}

/** The end of the book is read, as the last page tells the reader. */
function endRead(): void {
  const w = window as unknown as {
    app: { workspace: { getLeavesOfType(t: string): { view: { finishRead(): void } }[] } };
  };
  w.app.workspace.getLeavesOfType('orbis-reader')[0].view.finishRead();
}

/** What has the keyboard: a button by its text, or the dialog itself, where no button is outlined. */
function focusedInDialog(): string {
  const el = document.activeElement;
  if (el?.matches('.orbis-sleep-timer .modal-content')) return 'the dialog';
  return el?.closest('.orbis-sleep-timer') ? (el.textContent ?? '') : 'nothing in the dialog';
}

const TIMER = '.orbis-tts-player-sleep';
const DIALOG = '.orbis-sleep-timer';
const PLAY = '.orbis-tts-player-play';

/** The floating timer over the book: what it says, or null when it isn't on the screen. */
function floating(): string | null {
  const chip = document.querySelector<HTMLElement>('.orbis-sleep-chip');
  return chip?.isShown() ? chip.textContent : null;
}

async function openPlayer(page: Page, section: number, msEach: number, play: boolean): Promise<void> {
  await page.run(openBook, FOOTNOTES, 30_000);
  await dismissDialogs(page);
  await page.run(settledPlace, 15_000);
  await page.run(turnTo, section, 0);
  await page.run(listen, msEach, play);
}

const paused = (page: Page, why: string) =>
  until(
    () => page.run(listening),
    (l) => !l.playing,
    20_000,
    why
  );

/** The player is closed, or the next book would open with it. */
function closePlayer(): void {
  const w = window as unknown as {
    app: { workspace: { getLeavesOfType(t: string): { view: { tts: { closeBar(): void } } }[] } };
  };
  w.app.workspace.getLeavesOfType('orbis-reader')[0]?.view.tts.closeBar();
}

/** The section Chapter One is in: its first paragraph has a footnote. */
function sectionOf(words: string): number {
  const w = window as unknown as {
    app: {
      workspace: {
        getLeavesOfType(t: string): { view: { chapterParts(): { baseLabel: string; sectionIndex: number }[] } }[];
      };
    };
  };
  const parts = w.app.workspace.getLeavesOfType('orbis-reader')[0].view.chapterParts();
  return parts.find((p) => p.baseLabel === words)?.sectionIndex ?? -1;
}

/** Goes to a chapter as its row in the navigator does. */
function chooseChapter(words: string): void {
  type View = { chapterParts(): { baseLabel: string; chapterHref: string }[]; goToChapterHref(href: string): void };
  const w = window as unknown as { app: { workspace: { getLeavesOfType(t: string): { view: View }[] } } };
  const { view } = w.app.workspace.getLeavesOfType('orbis-reader')[0];
  const part = view.chapterParts().find((p) => p.baseLabel === words);
  if (!part) throw new Error(`no chapter ${words}`);
  view.goToChapterHref(part.chapterHref);
}

type ReaderApp = {
  app: {
    workspace: {
      getLeavesOfType(t: string): {
        view: {
          bookSections: unknown[];
          currentSectionIndex: number;
          tocItemHref: string;
          locIndex: { anchorOf(href: string): string | null };
        };
      }[];
    };
  };
};

function lastSection(): number {
  const w = window as unknown as ReaderApp;
  return w.app.workspace.getLeavesOfType('orbis-reader')[0].view.bookSections.length - 1;
}

function sectionShown(): number {
  const w = window as unknown as ReaderApp;
  return w.app.workspace.getLeavesOfType('orbis-reader')[0].view.currentSectionIndex;
}

/** Turns to the next file, as the last page's arrow does. Listening, paused, stays where it was. */
async function turnToNextFile(): Promise<void> {
  type View = { foliateView: { renderer: { nextSection(): Promise<void> } } };
  const w = window as unknown as { app: { workspace: { getLeavesOfType(t: string): { view: View }[] } } };
  await w.app.workspace.getLeavesOfType('orbis-reader')[0].view.foliateView.renderer.nextSection();
}

/** As in a book where a chapter's contents entry links below its heading: the heading is in the chapter before. */
function headingAboveLink(section: number): void {
  type Tts = { sectionIdx: number; unitIdx: number; currentChapterIndex(): number };
  const w = window as unknown as { app: { workspace: { getLeavesOfType(t: string): { view: { tts: Tts } }[] } } };
  const { tts } = w.app.workspace.getLeavesOfType('orbis-reader')[0].view;
  const before = tts.currentChapterIndex();
  const index = tts.currentChapterIndex.bind(tts);
  tts.currentChapterIndex = () => {
    if (tts.sectionIdx === section && tts.unitIdx === 0) return before;
    if (tts.sectionIdx === section) tts.currentChapterIndex = index;
    return index();
  };
}

/** As in a book whose contents entries link to whole files. This one's link to the headings. */
function linkWholeFiles(): void {
  const w = window as unknown as ReaderApp;
  w.app.workspace.getLeavesOfType('orbis-reader')[0].view.locIndex.anchorOf = () => null;
}

/** The contents entry of the last heading on the page. */
function pageChapter(): string {
  const w = window as unknown as ReaderApp;
  return w.app.workspace.getLeavesOfType('orbis-reader')[0].view.tocItemHref;
}

/** Chooses a chapter, and ends the last sentence of the file or the recorded track while the jump is under way. */
async function endsDuringJump(words: string, recording: boolean): Promise<boolean> {
  type View = {
    chapterParts(): { baseLabel: string; chapterHref: string }[];
    goToChapterHref(href: string): void;
    readerIsJumping(): boolean;
    tts: { units: unknown[]; unitIdx: number; engine: { stop(): void }; onRecordedEnded(): Promise<void> };
  };
  const w = window as unknown as { app: { workspace: { getLeavesOfType(t: string): { view: View }[] } } };
  const { view } = w.app.workspace.getLeavesOfType('orbis-reader')[0];
  const { tts } = view;
  if (!recording) tts.unitIdx = tts.units.length - 1;
  view.goToChapterHref(view.chapterParts().find((p) => p.baseLabel === words)?.chapterHref ?? '');
  for (let i = 0; i < 200 && !view.readerIsJumping(); i++) await new Promise((r) => window.setTimeout(r, 0));
  const jumping = view.readerIsJumping();
  if (recording) void tts.onRecordedEnded();
  else tts.engine.stop();
  return jumping;
}

/**
 * The recorded track ends, and a chapter is chosen `wait` ms into the `load` ms that the next track takes to load.
 * Answers with every section shown in the second after.
 */
async function choosesWhileLoading(words: string, load: number, wait: number): Promise<number[]> {
  type View = {
    chapterParts(): { baseLabel: string; chapterHref: string }[];
    goToChapterHref(href: string): void;
    currentSectionIndex: number;
    tts: {
      loadRecordedFor(chapter: number): Promise<unknown>;
      recorded: { seek(seconds: number): void; ended: boolean };
    };
  };
  const w = window as unknown as { app: { workspace: { getLeavesOfType(t: string): { view: View }[] } } };
  const { view } = w.app.workspace.getLeavesOfType('orbis-reader')[0];
  const { tts } = view;
  const sleep = (ms: number) => new Promise((r) => window.setTimeout(r, ms));
  const get = tts.loadRecordedFor;
  let loading = false;
  tts.loadRecordedFor = async (chapter) => {
    // The next track alone is slow, so a jump can be over before it has loaded.
    const first = !loading;
    loading = true;
    if (first) await sleep(load);
    return get(chapter);
  };
  tts.recorded.seek(3.9);
  for (let i = 0; i < 400 && !loading; i++) await sleep(5);
  await sleep(wait);
  view.goToChapterHref(view.chapterParts().find((p) => p.baseLabel === words)?.chapterHref ?? '');
  const shown: number[] = [];
  for (let i = 0; i < 50; i++) {
    await sleep(20);
    if (shown.at(-1) !== view.currentSectionIndex) shown.push(view.currentSectionIndex);
  }
  return shown;
}

/** Presses Play or Pause in the 600 ms another track takes to load: as this one ends, by **Next track** or a chapter. */
async function pressWhileLoading(button: string, how: string): Promise<void> {
  type Tts = { loadRecordedFor(chapter: number): Promise<unknown>; recorded: { seek(seconds: number): void } };
  type View = {
    chapterParts(): { baseLabel: string; chapterHref: string }[];
    goToChapterHref(href: string): void;
    tts: Tts;
  };
  const w = window as unknown as { app: { workspace: { getLeavesOfType(t: string): { view: View }[] } } };
  const { view } = w.app.workspace.getLeavesOfType('orbis-reader')[0];
  const { tts } = view;
  const sleep = (ms: number) => new Promise((r) => window.setTimeout(r, ms));
  const get = tts.loadRecordedFor;
  let loading = false;
  tts.loadRecordedFor = async (chapter) => {
    loading = true;
    await sleep(600);
    return get(chapter);
  };
  if (how === 'ends') tts.recorded.seek(3.9);
  else if (how === 'Next track')
    document.querySelector<HTMLElement>('.orbis-tts-player-controls [aria-label="Next track"]')?.click();
  else view.goToChapterHref(view.chapterParts().find((p) => p.baseLabel === how)?.chapterHref ?? '');
  for (let i = 0; i < 400 && !loading; i++) await sleep(5);
  await sleep(200);
  document.querySelector<HTMLElement>(button)?.click();
}

/** Does `what`, which loads another track for 300 ms, and closes listening while it loads. Answers if it was loading. */
async function closesWhileLoading(what: string): Promise<boolean> {
  type Tts = {
    loadRecordedFor(chapter: number): Promise<unknown>;
    skipSeconds(seconds: number): void;
    closeBar(): void;
  };
  type View = {
    chapterParts(): { baseLabel: string; chapterHref: string }[];
    goToChapterHref(href: string): void;
    tts: Tts;
  };
  const w = window as unknown as { app: { workspace: { getLeavesOfType(t: string): { view: View }[] } } };
  const { view } = w.app.workspace.getLeavesOfType('orbis-reader')[0];
  const { tts } = view;
  const sleep = (ms: number) => new Promise((r) => window.setTimeout(r, ms));
  const press = (label: string) =>
    document.querySelector<HTMLElement>(`.orbis-tts-player-controls [aria-label="${label}"]`)?.click();
  const get = tts.loadRecordedFor;
  let loading = false;
  tts.loadRecordedFor = async (chapter) => {
    loading = true;
    await sleep(300);
    return what === 'Next track, live' ? null : get(chapter);
  };
  if (what === 'Rewind') tts.skipSeconds(-15);
  else if (what === 'Next track, live') press('Next track');
  else if (what.endsWith('track')) press(what);
  else view.goToChapterHref(view.chapterParts().find((p) => p.baseLabel === what)?.chapterHref ?? '');
  for (let i = 0; i < 400 && !loading; i++) await sleep(5);
  tts.closeBar();
  return loading;
}

/** The recorded track ends during a jump, and the jump is to a place one second into the same track. */
async function jumpsWithinEndedTrack(): Promise<void> {
  type Player = { seek(seconds: number): void; ended: boolean };
  type View = { readerIsJumping(): boolean; tts: { recorded: Player } };
  const w = window as unknown as { app: { workspace: { getLeavesOfType(t: string): { view: View }[] } } };
  const { view } = w.app.workspace.getLeavesOfType('orbis-reader')[0];
  const { recorded } = view.tts;
  const { readerIsJumping } = view;
  view.readerIsJumping = () => true;
  recorded.seek(3.9);
  for (let i = 0; i < 100 && !recorded.ended; i++) await new Promise((r) => window.setTimeout(r, 20));
  recorded.seek(1);
  view.readerIsJumping = readerIsJumping;
}

/** As on a book's first open, before the location index has found where the chapters start. */
function indexNotReady(): void {
  type Index = { locationIndexReady: boolean; tocAnchorIds: Map<string, string>; maybeBuild(): void };
  const w = window as unknown as {
    app: { workspace: { getLeavesOfType(t: string): { view: { locIndex: Index } }[] } };
  };
  const { locIndex } = w.app.workspace.getLeavesOfType('orbis-reader')[0].view;
  locIndex.maybeBuild = () => {};
  locIndex.locationIndexReady = false;
  locIndex.tocAnchorIds = new Map();
}

async function chapterOne(page: Page): Promise<number> {
  await page.run(openBook, FOOTNOTES, 30_000);
  await dismissDialogs(page);
  const at = await until(
    () => page.run(sectionOf, 'Chapter One'),
    (n) => n >= 0,
    10_000,
    'Chapter One is not listed'
  );
  return at;
}

export const listeningTests: E2eTest[] = [
  {
    name: 'listening leaves out footnote numbers, and reads the sentences beside one separately',
    run: async ({ page }) => {
      try {
        await openPlayer(page, await chapterOne(page), 60, true);
        const { heard } = await until(
          () => page.run(listening),
          (l) => l.heard.length >= 8,
          15_000,
          'eight sentences were not read'
        );
        const all = heard.join(' | ');
        const first = heard.find((s) => s.includes('InDesign-style reference'));
        expect(/reference\s*\.$/.test(first?.trim() ?? ''), `the sentence with the footnote was read as: ${first}`);
        const second = heard.find((s) => s.includes('bare fragment'));
        expect(/href\s*\.$/.test(second?.trim() ?? ''), `the second was read as: ${second}`);
        expect(!/(reference|href)\s*\d/.test(all), `a footnote number was read: ${all}`);
      } finally {
        await page.run(closePlayer);
      }
    },
  },
  {
    name: 'the sleep timer finishes the sentence and pauses, waits while paused, and lets the screen turn off',
    run: async ({ page }) => {
      try {
        await openPlayer(page, await chapterOne(page), 400, true);
        await page.run(pressIn, TIMER, '');
        const fresh = await page.run(timerDialog);
        expect(fresh.times.join() === '15 min,30 min,60 min', `the times were ${fresh.times.join()}`);
        expect(fresh.now === '' && !fresh.off, `with no timer set it said "${fresh.now}"`);
        await page.run(pressIn, DIALOG, '15 min');
        expect((await page.run(listening)).playing, 'setting the timer paused the audio');
        await page.run(minutesPass, 10);
        const set = await until(
          () => page.run(listening),
          (l) => l.left === '5m',
          5_000,
          'the timer button did not show 5m'
        );
        expect(set.label === 'Sleep timer. Stops in 5 minutes', `the timer button is named "${set.label}"`);

        await page.run(pressIn, PLAY, '');
        await paused(page, 'it did not pause');
        await page.run(minutesPass, 60);
        await pause(1200);
        const held = await page.run(listening);
        expect(held.left === '5m', `after an hour paused the timer button said ${held.left}`);

        // In Pocket mode: the time shows, the command isn't offered, and the screen stays on until the timer ends.
        await page.run(pressIn, PLAY, '');
        await page.run(runCommand, LOCK);
        const locked = await until(
          () => page.run(listening),
          (l) => l.screenOn,
          5_000,
          'Pocket mode let the screen go'
        );
        expect(locked.left === '5m', `in Pocket mode the timer button said ${locked.left}`);
        const offered = (await page.run(orbisCommands)).some((c) => c.id === SLEEP);
        expect(!offered, 'the command was offered with the controls locked');

        const from = await page.run(noticeCount);
        await page.run(minutesPass, 5);
        const ended = await paused(page, 'the timer did not pause the audio');
        expect(ended.left === '' && ended.label === 'Sleep timer', `after it the timer button said "${ended.label}"`);
        expect(!ended.screenOn, 'the screen was still kept on');
        const said = await page.run(noticesSince, from, '', 500);
        expect(said.length === 0, `a notice showed: ${said.join()}`);
        const count = ended.heard.length;
        await pause(1000);
        expect((await page.run(listening)).heard.length === count, 'it read on after the timer');

        await page.run(runCommand, LOCK);
        await page.run(pressIn, PLAY, '');
        const on = await until(
          () => page.run(listening),
          (l) => l.heard.length > count,
          5_000,
          'Play did not go on'
        );
        expect(on.heard[count] !== on.heard[count - 1], `Play read a sentence again: ${on.heard[count]}`);
      } finally {
        await page.run(closePlayer);
      }
    },
  },
  {
    name: 'in Pocket mode the screen can turn off when the book ends before the sleep timer does',
    run: async ({ page }) => {
      try {
        for (const timer of ['60 min', 'Start with these chapters']) {
          await chapterOne(page);
          // Slow enough to set the timer and lock the controls before the last section is over.
          await openPlayer(page, await page.run(lastSection), 1500, true);
          await until(
            () => page.run(listening),
            (l) => l.heard.length > 0,
            10_000,
            'nothing was read'
          );
          await page.run(pressIn, TIMER, '');
          await page.run(pressIn, DIALOG, timer);
          await page.run(runCommand, LOCK);
          const locked = await page.run(listening);
          expect(locked.playing && locked.left !== '', `${timer}: the book ended before the controls were locked`);
          expect(locked.screenOn, `${timer}: Pocket mode let the screen go`);
          await paused(page, `${timer}: the book did not end`);
          const ended = await page.run(listening);
          expect(ended.left === '', `${timer}: the timer was still set: ${ended.left}`);
          expect(!ended.screenOn, `${timer}: the screen was still kept on`);
          await page.run(runCommand, LOCK);
          await page.run(closePlayer);
        }
      } finally {
        await page.run(closePlayer);
      }
    },
  },
  {
    name: 'Pocket mode stays black when settings arrive, and the end of the book waits for unlocking',
    run: async ({ page }) => {
      const BLACK = '#000000 none';
      const END = 'You reached the end';
      try {
        await page.run(setPluginSetting, 'historyEnabled', true);
        const one = await chapterOne(page);
        await page.run(setDisplay, 'orbis-theme', 'sepia');
        await page.run(setDisplay, 'orbis-brightness', '60');
        const colors = await page.run(playerColors);
        expect(colors.endsWith('brightness(60%)'), `the book's colors were ${colors}`);
        await openPlayer(page, one, 60_000, true);
        await page.run(runCommand, LOCK);
        expect((await page.run(playerColors)) === BLACK, 'it did not go black');
        await page.run(settingsArrive);
        await pause(300);
        const after = await page.run(playerColors);
        expect(after === BLACK, `after settings arrived it was ${after}`);

        const from = await page.run(noticeCount);
        await page.run(endRead);
        const locked = await page.run(noticesSince, from, END, 800);
        expect(!locked.some((n) => n.includes(END)), 'the offer came while the controls were locked');
        await page.run(runCommand, LOCK);
        const unlocked = await page.run(noticesSince, from, END, 2000);
        expect(unlocked.filter((n) => n.includes(END)).length === 1, `unlocking showed ${unlocked.join(' | ')}`);
        const back = await page.run(playerColors);
        expect(back === colors, `unlocked, it was ${back}, not ${colors}`);
      } finally {
        await page.run(closePlayer);
      }
    },
  },
  {
    name: 'the sleep timer stops after the chapters asked for, and Play starts the next one',
    run: async ({ page }) => {
      try {
        // Paused first, so that the voice can't reach the next chapter while the dialog is open.
        await openPlayer(page, await chapterOne(page), 60, true);
        await until(
          () => page.run(listening),
          (l) => l.heard.length > 0,
          10_000,
          'nothing was read'
        );
        await page.run(pressIn, PLAY, '');
        await paused(page, 'it did not pause');
        expect(await page.run(runCommand, SLEEP), 'the command was not offered');
        const one = await page.run(timerDialog);
        expect(one.chapters === '1' && one.after === 'Stops after “Chapter One”', `it opened at: ${one.after}`);
        await page.run(pressIn, DIALOG, 'More chapters');
        const two = await page.run(timerDialog);
        expect(two.chapters === '2' && two.after !== one.after, `at two it said: ${two.after}`);
        const last = two.after.replace(/^Stops after “|”$/g, '');
        await page.run(pressIn, DIALOG, 'Start with these chapters');
        // Start plays what was paused.
        const started = await page.run(listening);
        expect(started.left === '2 ch', `the timer button said ${started.left}, not two chapters`);
        expect(started.playing, 'Start did not play the audio');
        const left = await until(
          () => page.run(listening),
          (l) => l.left === '1 ch' && l.track.startsWith(last),
          30_000,
          'it did not count down'
        );
        expect(left.track.startsWith(last) && left.playing, `with one left it was in ${left.track}`);
        const ended = await paused(page, 'it did not stop after the second chapter');
        const count = ended.heard.length;
        await page.run(pressIn, PLAY, '');
        const next = await until(
          () => page.run(listening),
          (l) => l.heard.length > count && !l.track.startsWith(last),
          10_000,
          'Play did not start the next chapter'
        );
        expect(next.left === '', `the timer was still set: ${next.left}`);
      } finally {
        await page.run(closePlayer);
      }
    },
  },
  {
    name: 'after a chapter ends, the sleep timer and Play start the next one, on screen or not',
    run: async ({ page }) => {
      try {
        const one = await chapterOne(page);
        for (const how of ['Start', 'Start, page turned', 'Play, page turned', 'Start, heading above the link']) {
          await openPlayer(page, one + 1, 40, true);
          await page.run(pressIn, TIMER, '');
          await page.run(pressIn, DIALOG, 'Start with these chapters');
          const count = (await paused(page, `${how}: it did not stop after the chapter`)).heard.length;
          if (how.endsWith('link')) await page.run(headingAboveLink, one + 2);
          if (how.endsWith('turned')) {
            await page.run(turnToNextFile);
            expect((await page.run(sectionShown)) === one + 2, `${how}: the next chapter was not on screen`);
          }
          if (how.startsWith('Play')) await page.run(pressIn, PLAY, '');
          else {
            await page.run(pressIn, TIMER, '');
            const { after } = await page.run(timerDialog);
            expect(after === 'Stops after “Chapter Three”', `${how}: the dialog said ${after}`);
            await page.run(pressIn, DIALOG, 'Start with these chapters');
          }
          const next = await until(
            () => page.run(listening),
            (l) => l.heard.length > count + 5,
            4_000,
            `${how}: the next chapter was not read`
          );
          expect(next.heard[count] === 'Chapter Three', `${how}: it began with ${next.heard[count]}`);
          await page.run(closePlayer);
        }
      } finally {
        await page.run(closePlayer);
      }
    },
  },
  {
    name: 'the sleep timer keeps its number of chapters when the reader goes to another place',
    run: async ({ page }) => {
      const arrives = (track: string, how: string) =>
        until(
          () => page.run(listening),
          (l) => l.playing && l.track.startsWith(track),
          10_000,
          `${how} did not take the audio to ${track}`
        );
      // The count is drawn once a second.
      const stillOne = async (how: string) => {
        await pause(1100);
        const { left, track } = await page.run(listening);
        expect(left === '1 ch', `after ${how}, in ${track}, it said ${left}`);
      };
      try {
        const one = await chapterOne(page);
        await page.run(setDisplay, 'orbis-flow', 'scrolled');
        await openPlayer(page, one + 2, 400, true);
        await arrives('Chapter Three', 'Play');
        await page.run(pressIn, TIMER, '');
        await page.run(pressIn, DIALOG, 'Start with these chapters');
        await page.run(pressIn, '.orbis-tts-player-collapse', '');
        await page.run(pressIn, '.orbis-nav-prev', '');
        await arrives('Chapter Two', 'The left arrow');
        await stillOne('the left arrow');
        await page.run(pressIn, '.orbis-nav-next', '');
        await arrives('Chapter Three', 'The right arrow');
        await stillOne('the right arrow');
        await page.run(pressIn, '.orbis-tts-listen', '');
        await page.run(pressIn, '.orbis-tts-player-controls', 'Previous track');
        // By what is read: the player says "Loading track…" until a real voice reports that it has started.
        await until(
          () => page.run(listening),
          (l) => l.playing && l.heard.at(-1) === 'Chapter Two',
          10_000,
          'Previous track did not read Chapter Two'
        );
        await stillOne('Previous track');
        await page.run(closePlayer);

        // In Paged mode this chapter's heading is partway down a page that begins in the chapter before.
        await page.run(setDisplay, 'orbis-flow', 'paginated');
        await openPlayer(page, one, 400, true);
        await arrives('Chapter One', 'Play');
        await page.run(pressIn, TIMER, '');
        await page.run(pressIn, DIALOG, 'Start with these chapters');
        await page.run(pressIn, '.orbis-tts-player-collapse', '');
        await page.run(chooseChapter, 'Chapter One, Continued');
        await arrives('Chapter One', 'The navigator');
        await stillOne('choosing a chapter');
        const ended = await paused(page, 'it did not stop after the chosen chapter');
        expect(ended.left === '', `the timer was still set: ${ended.left}`);
        await page.run(pressIn, '.orbis-tts-listen', '');
        await page.run(pressIn, PLAY, '');
        const next = await until(
          () => page.run(listening),
          (l) => l.heard.length > ended.heard.length,
          10_000,
          'Play did not go on'
        );
        const then = next.heard[ended.heard.length];
        expect(then === 'Chapter Two', `it stopped before “${then}”, not before Chapter Two`);
      } finally {
        await page.run(closePlayer);
        await page.run(setDisplay, 'orbis-flow', 'paginated');
      }
    },
  },
  {
    name: 'the sleep timer counts from a chapter chosen at the top of its file, with the next heading on the same page',
    run: async ({ page }) => {
      try {
        const one = await chapterOne(page);
        // Small enough for both of the file's headings on one page.
        await page.run(setDisplay, 'orbis-font-size', '50');
        await page.run(setDisplay, 'orbis-margins', '0');
        await page.run(setDisplay, 'orbis-line-height', '1');
        await openPlayer(page, one + 1, 400, true);
        await until(
          () => page.run(listening),
          (l) => l.heard.length > 0,
          10_000,
          'nothing was read'
        );
        await page.run(pressIn, TIMER, '');
        await page.run(pressIn, DIALOG, 'Start with these chapters');
        await page.run(pressIn, '.orbis-tts-player-collapse', '');
        await page.run(linkWholeFiles);
        const count = (await page.run(listening)).heard.length;
        await page.run(chooseChapter, 'Chapter One');
        const { label } = await until(
          () => page.run(listening),
          (l) => l.heard.indexOf('Chapter One', count) >= count && !l.label.includes('Two'),
          10_000,
          'the audio did not go to Chapter One'
        );
        const onPage = await page.run(pageChapter);
        expect(onPage.endsWith('#c1b'), `the next heading is not on the page, which is in ${onPage}`);
        expect(label === 'Sleep timer. Stops after “Chapter One”', `the timer button is named "${label}"`);
      } finally {
        await page.run(closePlayer);
      }
    },
  },
  {
    name: 'the sleep timer has the times from settings and remembers its minutes, and is off after listening closes',
    run: async ({ page }) => {
      try {
        await page.run(setPluginSetting, 'sleepTimerTimes', [10, 45, 90]);
        await openPlayer(page, await chapterOne(page), 400, false);
        await page.run(pressIn, TIMER, '');
        const dialog = await page.run(timerDialog);
        expect(dialog.times.join() === '10 min,45 min,90 min', `the times were ${dialog.times.join()}`);
        expect(dialog.minutes === '20', `the Minutes row opened at ${dialog.minutes}`);
        // After the dialog's last try at taking the keyboard, which is 60 ms in.
        await pause(150);
        const starts = await page.run(focusedInDialog);
        expect(starts === 'the dialog', `the keyboard started on ${starts}`);
        await page.press('Tab');
        const tabbed = await page.run(focusedInDialog);
        expect(tabbed === '10 min', `Tab went to ${tabbed}`);
        await page.run(pressIn, DIALOG, 'More minutes');
        await page.run(pressIn, DIALOG, 'Start with these minutes');
        expect((await page.run(listening)).left === '25m', 'the timer button did not show 25m');
        await until(
          () => page.run(listening),
          (l) => l.playing && l.heard.length > 0,
          10_000,
          'Start did not play audio that had not played yet'
        );
        await page.run(pressIn, TIMER, '');
        const again = await page.run(timerDialog);
        expect(again.minutes === '25', `the Minutes row opened again at ${again.minutes}`);
        expect(again.now === 'Stops in 25 minutes', `it said "${again.now}"`);
        await page.run(pressIn, DIALOG, 'Turn off');
        expect((await page.run(listening)).left === '', 'the timer button still had a time');

        await page.run(pressIn, TIMER, '');
        await page.run(pressIn, DIALOG, '45 min');
        await page.run(closePlayer);
        expect(!(await page.run(orbisCommands)).some((c) => c.id === SLEEP), 'the command was offered with no bar');
        await page.run(listen, 400, false);
        expect((await page.run(listening)).left === '', 'the timer was still set after listening closed');
      } finally {
        await page.run(closePlayer);
        await page.run(closeSettings);
        await page.run(setPluginSetting, 'sleepTimerTimes', [15, 30, 60]);
      }
    },
  },
  {
    name: 'the sleep timer floats over the book while it is set, and opens its dialog',
    run: async ({ page }) => {
      const CHIP = '.orbis-sleep-chip';
      try {
        await openPlayer(page, await chapterOne(page), 400, false);
        await page.run(pressIn, '.orbis-tts-player-collapse', '');
        expect((await page.run(floating)) === null, 'it showed with no timer set');
        expect(await page.run(runCommand, SLEEP), 'the command was not offered');
        await page.run(pressIn, DIALOG, '30 min');
        expect((await page.run(floating)) === '30m', `over the book it said ${await page.run(floating)}`);
        await page.run(pressIn, '.orbis-tts-listen', '');
        expect((await page.run(floating)) === null, 'it showed over the full-screen player');
        await page.run(pressIn, '.orbis-tts-player-collapse', '');
        expect((await page.run(floating)) === '30m', 'it did not come back with the book');
        await page.run(pressIn, CHIP, '');
        expect((await page.run(timerDialog)).now === 'Stops in 30 minutes', 'it did not open the dialog');
        await page.run(pressIn, DIALOG, 'Turn off');
        expect((await page.run(floating)) === null, 'it showed after Turn off');
        expect(await page.run(runCommand, SLEEP), 'the command was not offered again');
        await page.run(pressIn, DIALOG, '15 min');
        await page.run(closePlayer);
        expect((await page.run(floating)) === null, 'it showed after listening closed');
      } finally {
        await page.run(closePlayer);
      }
    },
  },
  {
    name: 'a chapter chosen while listening is the one read, when it starts partway through another file',
    run: async ({ page }) => {
      const CHOSEN = 'Chapter One, Continued';
      try {
        const one = await chapterOne(page);
        for (const flow of ['paginated', 'scrolled']) {
          for (const player of [true, false]) {
            const where = `${flow}, with the player ${player ? 'open' : 'closed'}`;
            await page.run(setDisplay, 'orbis-flow', flow);
            await openPlayer(page, one + 1, 1000, true);
            await until(
              () => page.run(listening),
              (l) => l.heard.length > 0,
              10_000,
              'nothing was read'
            );
            if (!player) await page.run(pressIn, '.orbis-tts-player-collapse', '');
            const count = (await page.run(listening)).heard.length;
            await page.run(chooseChapter, CHOSEN);
            // The sentence after it too: the jump's last steps must not move the audio again.
            const { heard } = await until(
              () => page.run(listening),
              (l) => l.heard.length > count + 1,
              10_000,
              `${where}, it did not go on`
            );
            const at = heard.indexOf(CHOSEN, count);
            expect(at >= count && at <= count + 1, `${where}, it read “${heard.slice(count).join('”, “')}”`);
            await page.run(closePlayer);
          }
        }
        // A recording's track button places the audio itself, and the page only follows.
        await openPlayer(page, one + 1, 400, false);
        await page.run(recordSilently);
        await page.run(pressIn, PLAY, '');
        const began = await until(
          () => page.run(recordingAt),
          (r) => r.seconds > 0.3,
          10_000,
          'the recording did not play'
        );
        await page.run(pressIn, '.orbis-tts-player-controls', 'Previous track');
        await pause(1000);
        const at = await page.run(recordingAt);
        expect(at.track === began.track - 1, `Previous track went from track ${began.track} to ${at.track}`);
      } finally {
        await page.run(closePlayer);
        await page.run(setDisplay, 'orbis-flow', 'paginated');
      }
    },
  },
  {
    name: 'an arrow in Scrolled mode takes the audio along when a sentence ends during the jump',
    run: async ({ page }) => {
      try {
        const one = await chapterOne(page);
        await page.run(setDisplay, 'orbis-flow', 'scrolled');
        // More than once, since the sentence has to end in the moment the other file loads.
        for (let i = 1; i <= 6; i++) {
          await openPlayer(page, one + 2, 60, true);
          await until(
            () => page.run(listening),
            (l) => l.heard.length > 1,
            10_000,
            'nothing was read'
          );
          await page.run(pressIn, '.orbis-tts-player-collapse', '');
          await page.run(pressIn, '.orbis-nav-prev', '');
          await pause(300);
          const at = await page.run(sectionShown);
          expect(at === one + 1, `try ${i}: the left arrow from section ${one + 2} ended in section ${at}`);
          await page.run(closePlayer);
        }
      } finally {
        await page.run(closePlayer);
        await page.run(setDisplay, 'orbis-flow', 'paginated');
      }
    },
  },
  {
    name: 'a chapter chosen as the last sentence of a file or a track ends is the one read',
    run: async ({ page }) => {
      try {
        const one = await chapterOne(page);
        for (const flow of ['paginated', 'scrolled']) {
          for (const recording of [false, true]) {
            const where = `${flow}, ${recording ? 'recorded' : 'live'}`;
            await page.run(setDisplay, 'orbis-flow', flow);
            await openPlayer(page, one + 2, 60_000, !recording);
            if (recording) {
              await page.run(recordSilently);
              await page.run(pressIn, PLAY, '');
              await until(
                () => page.run(recordingAt),
                (r) => r.seconds > 0.3,
                10_000,
                'the recording did not play'
              );
            } else {
              await until(
                () => page.run(listening),
                (l) => l.heard.length > 0,
                10_000,
                'nothing was read'
              );
            }
            await page.run(pressIn, '.orbis-tts-player-collapse', '');
            const before = await page.run(recordingAt);
            expect(await page.run(endsDuringJump, 'Chapter One', recording), `${where}, the jump was over too soon`);
            await pause(800);
            const at = await page.run(sectionShown);
            expect(at === one, `${where}, it ended in section ${at}, not ${one}`);
            expect((await page.run(listening)).playing, `${where}, it stopped`);
            if (recording) {
              const { track } = await page.run(recordingAt);
              expect(track < before.track, `${where}, it went from track ${before.track} to ${track}`);
            } else {
              const last = (await page.run(listening)).heard.at(-1);
              expect(last === 'Chapter One', `${where}, it read “${last}”`);
            }
            await page.run(closePlayer);
          }
        }
        await openPlayer(page, one, 400, false);
        await page.run(recordSilently);
        await page.run(pressIn, PLAY, '');
        await until(
          () => page.run(recordingAt),
          (r) => r.seconds > 0.3,
          10_000,
          'the recording did not play'
        );
        const { track } = await page.run(recordingAt);
        await page.run(jumpsWithinEndedTrack);
        await pause(700);
        const on = await page.run(recordingAt);
        expect(on.track === track, `it went from track ${track} to ${on.track}`);
        expect(on.seconds > 1.2 && on.seconds < 3, `it did not play on from one second, but is at ${on.seconds}`);
      } finally {
        await page.run(closePlayer);
        await page.run(setDisplay, 'orbis-flow', 'paginated');
      }
    },
  },
  {
    name: 'a chapter chosen while the next track loads is the one read',
    run: async ({ page }) => {
      try {
        const one = await chapterOne(page);
        for (const flow of ['paginated', 'scrolled']) {
          for (const [load, wait] of [
            [80, 40],
            [300, 150],
            [600, 20],
          ]) {
            const where = `${flow}, chosen ${wait} ms into ${load}`;
            await page.run(setDisplay, 'orbis-flow', flow);
            await openPlayer(page, one + 1, 60_000, false);
            await page.run(recordSilently);
            await page.run(pressIn, PLAY, '');
            await until(
              () => page.run(recordingAt),
              (r) => r.seconds > 0.3,
              10_000,
              'the recording did not play'
            );
            await page.run(pressIn, '.orbis-tts-player-collapse', '');
            const before = await page.run(recordingAt);
            const shown = await page.run(choosesWhileLoading, 'Chapter One', load, wait);
            const after = await page.run(recordingAt);
            expect(!shown.includes(one + 2), `${where}, the next track's page was shown, in ${shown.join(', ')}`);
            expect(shown.at(-1) === one, `${where}, it ended in section ${shown.at(-1)}, not ${one}`);
            expect(after.track < before.track, `${where}, it went from track ${before.track} to ${after.track}`);
            expect((await page.run(listening)).playing, `${where}, it stopped`);
            await page.run(closePlayer);
          }
        }
      } finally {
        await page.run(closePlayer);
        await page.run(setDisplay, 'orbis-flow', 'paginated');
      }
    },
  },
  {
    name: 'Pause and Play pressed while the next track loads are kept',
    run: async ({ page }) => {
      try {
        const one = await chapterOne(page);
        for (const [what, how, timer] of [
          ['Pause as a track ends', 'ends', false],
          ['Pause after Next track', 'Next track', false],
          ['Pause after choosing a chapter', 'Chapter One', false],
          ['Play after the sleep timer', 'ends', true],
        ] as const) {
          await openPlayer(page, one + 1, 60_000, false);
          await page.run(recordSilently);
          await page.run(pressIn, PLAY, '');
          const before = await until(
            () => page.run(recordingAt),
            (r) => r.seconds > 0.3,
            10_000,
            'the recording did not play'
          );
          if (timer) {
            await page.run(pressIn, TIMER, '');
            await page.run(pressIn, DIALOG, 'Start with these chapters');
          }
          await page.run(pressWhileLoading, PLAY, how);
          await pause(1000);
          const { track, seconds } = await page.run(recordingAt);
          const moved = how === 'Chapter One' ? track < before.track : track === before.track + 1;
          expect(moved, `${what}: it went from track ${before.track} to ${track}`);
          const { playing } = await page.run(listening);
          expect(playing === timer, `${what}: it ${playing ? 'plays' : 'is paused'}`);
          expect(timer ? seconds > 0.2 : seconds < 0.2, `${what}: the next track is at ${seconds}`);
          await page.run(closePlayer);
        }
      } finally {
        await page.run(closePlayer);
      }
    },
  },
  {
    name: 'listening closed while the next track loads stays closed',
    run: async ({ page }) => {
      try {
        const one = await chapterOne(page);
        const played: string[] = [];
        for (const what of ['Next track', 'Next track, live', 'Previous track', 'Rewind', 'Chapter One']) {
          await openPlayer(page, one + 1, 60_000, false);
          await page.run(recordSilently);
          await page.run(pressIn, PLAY, '');
          await until(
            () => page.run(recordingAt),
            (r) => r.seconds > 0.3,
            10_000,
            'the recording did not play'
          );
          expect(await page.run(closesWhileLoading, what), `${what}: nothing was loading`);
          await pause(700);
          const { track } = await page.run(recordingAt);
          if ((await page.run(listening)).playing || track >= 0) played.push(what);
          await page.run(closePlayer);
        }
        expect(!played.length, `it played after closing: ${played.join('; ')}`);
      } finally {
        await page.run(closePlayer);
      }
    },
  },
  {
    name: 'a chapter of a MOBI book chosen before its index is ready is read from the page it is on',
    run: async ({ page }) => {
      try {
        await page.run(openBook, 'fixtures/annotation-workhorse.mobi', 30_000);
        await dismissDialogs(page);
        await page.run(settledPlace, 15_000);
        for (const flow of ['paginated', 'scrolled']) {
          await page.run(setDisplay, 'orbis-flow', flow);
          await page.run(turnTo, 2, 0);
          await page.run(listen, 300, true);
          await until(
            () => page.run(listening),
            (l) => l.heard.length > 0,
            10_000,
            'nothing was read'
          );
          await page.run(pressIn, '.orbis-tts-player-collapse', '');
          await page.run(indexNotReady);
          const count = (await page.run(listening)).heard.length;
          await page.run(chooseChapter, 'THE NIGHT FERRY');
          // The page can begin in the end of the chapter before.
          await until(
            () => page.run(listening),
            (l) => l.heard.slice(count).some((h) => h.toLowerCase() === 'the night ferry'),
            10_000,
            `${flow}, the chapter was not read`
          );
          const { heard } = await page.run(listening);
          const first = heard.slice(count).find((h) => h.startsWith('Annotation workhorse'));
          expect(!first, `${flow}, it read the top of the file: “${first}”`);
          await page.run(closePlayer);
        }
      } finally {
        await page.run(closePlayer);
        await page.run(setDisplay, 'orbis-flow', 'paginated');
      }
    },
  },
  {
    name: 'the sleep timer pauses a recording between sentences and at the end of its chapter',
    run: async ({ page }) => {
      try {
        await openPlayer(page, await chapterOne(page), 400, false);
        await page.run(recordSilently);
        await page.run(pressIn, PLAY, '');
        // Past the player's first report, a quarter second in, or the time is up before its first sentence.
        const began = await until(
          () => page.run(recordingAt),
          (r) => r.seconds > 0.5,
          10_000,
          'it did not play'
        );
        await page.run(pressIn, TIMER, '');
        await page.run(pressIn, DIALOG, '15 min');
        await page.run(minutesPass, 15);
        await paused(page, 'the timer did not pause the recording');
        const at = await page.run(recordingAt);
        expect(
          at.track === began.track && Math.abs(at.seconds - Math.round(at.seconds)) < 0.05 && at.seconds > 0.5,
          `it paused ${at.seconds} seconds into track ${at.track}, not at the start of a sentence`
        );

        await page.run(pressIn, TIMER, '');
        await page.run(pressIn, DIALOG, 'Start with these chapters');
        await until(
          () => page.run(recordingAt),
          (r) => r.track === began.track + 1,
          15_000,
          'the chapter did not end'
        );
        await pause(1200);
        const next = await page.run(recordingAt);
        const state = await page.run(listening);
        expect(!state.playing && next.seconds < 0.05, `the next track was ${next.seconds} seconds in`);
        expect(state.left === '', `the timer button still said ${state.left}`);
        await page.run(pressIn, PLAY, '');
        await until(
          () => page.run(recordingAt),
          (r) => r.seconds > 0.2,
          5_000,
          'Play did not start the next chapter'
        );
      } finally {
        await page.run(closePlayer);
      }
    },
  },
  {
    name: 'on a small phone the full-screen player shows the chapter name, and its buttons are in reach',
    run: async ({ page }) => {
      try {
        await openPlayer(page, await chapterOne(page), 400, false);
        // A phone's height once Obsidian's own bars are out of it.
        await page.send('Emulation.setDeviceMetricsOverride', {
          width: 375,
          height: 600,
          deviceScaleFactor: 2,
          mobile: false,
        });
        await page.run(() => document.body.classList.add('is-mobile'));
        await pause(600);
        for (const name of [
          'Short',
          'A chapter with a name so long that it could never fit on one line of a small phone',
        ]) {
          const at = await page.run((text: string) => {
            const all = (s: string) => document.querySelector<HTMLElement>(`.orbis-tts-player-${s}`);
            const [label, actions, player] = [
              all('chapter-label'),
              all('actions'),
              all('chapter-label')?.parentElement,
            ];
            if (!label || !actions || !player) return null;
            label.textContent = text;
            return {
              lines: Math.round(label.clientHeight / Number.parseFloat(getComputedStyle(label).lineHeight)),
              below: Math.round(actions.getBoundingClientRect().bottom - player.getBoundingClientRect().bottom),
            };
          }, name);
          expect(at?.lines === (name === 'Short' ? 1 : 2), `"${name}" had ${at?.lines} lines`);
          expect((at?.below ?? 1) < 0, `with "${name}" the buttons ended ${at?.below} pixels below the player`);
        }
      } finally {
        await page.run(() => document.body.classList.remove('is-mobile'));
        await page.send('Emulation.clearDeviceMetricsOverride');
        await page.run(closePlayer);
      }
    },
  },
];
