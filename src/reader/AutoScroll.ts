// Auto-scroll: the bar with Play, Pause and the speed, its toolbar button, and the page as a control while it plays.
// `TextMover` moves the text. See docs/design/auto-scroll.md.
//
// Scrolled mode only, as a page in Paged mode has nothing to scroll. It opens paused, and pauses by itself when words
// are selected, when something covers the book or another pane comes to the front, and at the end of a section. There
// its Play button is a Next section button, as the one under the text is (`NextSectionButton`). While the command
// palette is open the text waits, and then goes on.

import { Notice, setIcon } from 'obsidian';
import { deviceSetting, setDeviceSetting } from '../device-settings';
import { t } from '../i18n';
import { setSvgIcon } from '../ui-utils';
import { AUTO_SCROLL_WPM, settleWpm } from './auto-scroll-speed';
import type { NextSectionButton } from './NextSectionButton';
import { paletteOver } from './over-the-book';
import type { ReaderContext } from './ReaderContext';
import type { ReadingRuler } from './ReadingRuler';
import { SecondaryBar, type SecondaryBarRegistry } from './SecondaryBar';
import { ScreenLock } from './screen-lock';
import { TapTracker } from './tap';
import { atSectionEnd, type MayGoOn, type ScrollingRenderer, TextMover } from './text-mover';
import { AUTO_SCROLL_GLYPH, PAUSE_SVG, PLAY_SVG } from './toolbar-icons';

/** What auto-scroll asks of the reader. */
interface AutoScrollHost {
  ruler: Pick<ReadingRuler, 'pace' | 'unread' | 'refresh'>;
  nextSection: Pick<NextSectionButton, 'goesOn' | 'furthest' | 'isAt'>;
  currentSectionDoc(): Document | undefined;
  /** A panel, a dialog or a note is over the book. Not the command palette, which the text waits for. */
  covered(): boolean;
  /** The book is in front, by the rule that counts reading time. */
  inFront(): boolean;
  /** Someone is reading, though nothing is touched. */
  stillReading(): void;
  focusReader(): void;
  /** The app was put away, and the device may close it: save the place now. */
  putAway(): void;
}

/** The click a browser makes from a tap comes within this long of it. */
const CLICK_AFTER_TAP_MS = 700;

const PLAY_LABELS = { play: 'tts.play', pause: 'tts.pause', next: 'reader.next_section' } as const;

/** Right after the text stopped at the end of a section, a press meant to pause it doesn't go to the next one. */
const JUST_ENDED_MS = 700;
/** How often the last screen counts as still being read. */
const REST_MS = 3000;

const swallow = (e: Event): void => {
  if (e.cancelable) e.preventDefault();
  e.stopImmediatePropagation();
};

export class AutoScroll {
  private bar: SecondaryBar | null = null;
  private button: HTMLButtonElement | null = null;
  private playBtn: HTMLButtonElement | null = null;
  private playIcon: HTMLElement | null = null;
  private slower: HTMLButtonElement | null = null;
  private faster: HTMLButtonElement | null = null;
  private speed: HTMLElement | null = null;
  private mover: TextMover | null = null;
  private playing = false;
  /** Going to the next section, which has to load before the text can move. */
  private turning = false;
  private endedAt = Number.NEGATIVE_INFINITY;
  /** While the last screen is read, after the text stopped at the end of a section. */
  private resting: number | null = null;
  /** What the Play button shows. */
  private shown: 'play' | 'pause' | 'next' | null = null;
  private readonly screen = new ScreenLock();
  private readonly tap = new TapTracker();
  private tappedAt = Number.NEGATIVE_INFINITY;
  /** Where the finger and the text were as it came down, then how far each had gone as it lifted, for the log. */
  private down = { y: 0, text: 0 };
  private drag: { finger: number; text: number; at: number } | null = null;
  /** Undo what listens only while it plays. */
  private unlisten: (() => void) | null = null;

  constructor(
    private readonly ctx: ReaderContext,
    private readonly registry: SecondaryBarRegistry,
    private readonly host: AutoScrollHost
  ) {}

  get toolbarButton(): HTMLButtonElement | null {
    return this.button;
  }

  buildToolbarButton(container: HTMLElement): void {
    const button = container.createEl('button', { cls: 'orbis-ctrl-btn', attr: { 'data-orbis-opens': 'auto-scroll' } });
    button.setAttribute('aria-label', t('toolbar.auto_scroll'));
    setSvgIcon(button, AUTO_SCROLL_GLYPH);
    // As the Listen button does: a mouse click leaves the keyboard on the book, and Enter or Space takes it to the bar.
    button.addEventListener('click', (e) => this.toggle(e.detail === 0));
    this.button = button;
  }

  buildBar(container: HTMLElement): void {
    this.bar = new SecondaryBar(this.ctx, this.registry, {
      cls: 'orbis-auto-scroll-bar',
      reserveFocusSpace: true,
      onOpen: () => this.button?.addClass('is-active'),
      onClose: () => {
        this.pause();
        this.button?.removeClass('is-active');
      },
    });
    const bar = this.bar.build(container);
    bar.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      this.closeToBook();
    });
    const button = (label: string, act: () => void): { btn: HTMLButtonElement; icon: HTMLElement } => {
      const btn = bar.createEl('button', { cls: 'orbis-ctrl-btn orbis-auto-scroll-btn' });
      btn.setAttribute('aria-label', label);
      btn.addEventListener('click', act);
      return { btn, icon: btn.createSpan({ cls: 'orbis-tts-icon' }) };
    };
    const play = button(t('tts.play'), () => this.playOrPause());
    this.playBtn = play.btn;
    this.playIcon = play.icon;
    const slower = button(t('auto_scroll.slower'), () => this.stepSpeed(-1));
    setIcon(slower.icon, 'minus');
    this.slower = slower.btn;
    this.speed = bar.createSpan({ cls: 'orbis-auto-scroll-speed', attr: { 'aria-live': 'polite' } });
    const faster = button(t('auto_scroll.faster'), () => this.stepSpeed(1));
    setIcon(faster.icon, 'plus');
    this.faster = faster.btn;
    const close = bar.createEl('button', { cls: 'orbis-ctrl-btn orbis-sb-close', text: '×' });
    close.setAttribute('aria-label', t('auto_scroll.close'));
    close.addEventListener('click', () => this.closeToBook());
    this.showPlaying();
    this.showSpeed();
  }

  isOpen(): boolean {
    return this.bar?.isOpen() ?? false;
  }

  isPlaying(): boolean {
    return this.playing;
  }

  /** Open the bar, paused, or close it. `focusBar`: whether the keyboard goes to it. */
  toggle(focusBar = false): void {
    if (this.isOpen()) {
      this.close();
      return;
    }
    const renderer = this.ctx.foliateView?.renderer;
    if (!renderer || !this.bar) return;
    // A fixed-layout book has no Scrolled mode to switch to.
    if (renderer.scrolled === undefined) {
      new Notice(t('auto_scroll.not_this_book'));
      return;
    }
    if (this.ctx.flow !== 'scrolled') {
      new Notice(t('auto_scroll.scrolled_only'));
      return;
    }
    this.open();
    if (focusBar) this.playBtn?.focus();
  }

  /**
   * The book opens with the bar, as set in **Open with**. In Paged mode and in a fixed-layout book it opens without it,
   * and says nothing, as a notice would come with every book. The keyboard stays on the book, where Space plays.
   * False means "not yet".
   */
  openWithBook(): boolean {
    const renderer = this.ctx.foliateView?.renderer;
    if (!renderer || !this.bar) return false;
    if (!this.isOpen() && renderer.scrolled !== undefined && this.ctx.flow === 'scrolled') this.open();
    return true;
  }

  private open(): void {
    this.ctx.closePanel();
    this.showSpeed();
    this.bar?.open();
    this.showPlaying();
  }

  close(): void {
    if (this.isOpen()) this.bar?.close();
  }

  /** Close the bar and put the keyboard on the book, as it was on a control that is gone. */
  private closeToBook(): void {
    this.close();
    this.host.focusReader();
  }

  /** The reading mode was set: the bar has no use outside Scrolled mode. */
  flowChanged(): void {
    if (this.ctx.flow !== 'scrolled') this.close();
  }

  onFocusModeToggled(active: boolean): void {
    this.bar?.onFocusModeToggled(active);
  }

  /** Space plays and pauses while the bar is open, once however long it's pressed. Whether the key was for this. */
  playKey(e: Pick<KeyboardEvent, 'key' | 'repeat'>): boolean {
    if (e.key !== ' ' || !this.isOpen()) return false;
    if (!e.repeat) this.playOrPause();
    return true;
  }

  /** The command, which works with the bar closed too and with a panel over the book. */
  playOrPauseAnywhere(): void {
    if (this.isOpen()) this.ctx.closePanel();
    else this.toggle();
    if (this.isOpen()) this.playOrPause();
  }

  private playOrPause(): void {
    if (this.playing) this.pause();
    else if (performance.now() - this.endedAt > JUST_ENDED_MS) void this.play();
  }

  /** The button under the text was pressed. With the bar open the next section moves too, so this goes there. */
  goesToNext(): boolean {
    if (!this.isOpen()) return false;
    this.pause();
    void this.play();
    return true;
  }

  /** The end of the section comes into view, and goes, by scrolling and by a new layout. */
  follow(renderer: HTMLElement): void {
    for (const moved of ['scroll', 'relocate']) renderer.addEventListener(moved, () => this.showPlaying());
    // Another section opened, by a page arrow or the Navigator, so the last screen of the one before isn't being read.
    renderer.addEventListener('load', () => this.endRest());
  }

  private async play(): Promise<void> {
    const view = this.ctx.foliateView;
    if (!view || this.playing) return;
    this.endRest();
    this.ctx.clearSelection();
    this.setPlaying(true);
    if (this.turning) return; // the play that is turning goes on with this
    if (atSectionEnd(view.renderer)) {
      if (!this.host.nextSection.goesOn()) {
        this.pause();
        new Notice(t('auto_scroll.end_of_book'));
        return;
      }
      this.turning = true;
      await view.next().finally(() => {
        this.turning = false;
      });
      if (!this.playing) return;
    }
    const doc = this.host.currentSectionDoc();
    if (!doc) {
      this.pause();
      return;
    }
    this.ctx.debug(`auto-scroll: playing section ${this.ctx.currentSectionIndex} at ${this.wpm()} wpm`, 'nav');
    const calls = {
      wpm: () => this.wpm(),
      pace: () => this.host.ruler.pace(),
      unread: () => this.host.ruler.unread(),
      mayGoOn: () => this.mayGoOn(),
      furthest: () => this.host.nextSection.furthest(),
      reported: () => this.reported(),
      ended: (why: string, screenMs: number) => {
        this.ctx.debug(`auto-scroll: paused by itself, ${why}`, 'nav');
        this.pause();
        if (why === 'end') this.rest(screenMs);
      },
    };
    this.mover = new TextMover(view.renderer as ScrollingRenderer, doc, calls);
  }

  private mayGoOn(): MayGoOn {
    if (this.host.covered() || !this.host.inFront()) return 'no';
    return paletteOver(this.ctx.contentEl.doc) ? 'wait' : 'yes';
  }

  /**
   * The text stopped at the end of a section, with a whole screen still to read. Nobody touches it, so for the time
   * that takes the device's screen stays on and reading time goes on.
   */
  private rest(screenMs: number): void {
    this.endedAt = performance.now();
    void this.screen.keepOn(true);
    this.resting = window.setInterval(() => {
      if (performance.now() - this.endedAt < screenMs && this.mayGoOn() !== 'no') this.reported();
      else this.endRest();
    }, REST_MS);
  }

  private endRest(): void {
    if (this.resting === null) return;
    window.clearInterval(this.resting);
    this.resting = null;
    void this.screen.keepOn(false);
  }

  private pause(): void {
    this.endRest();
    this.mover?.stop();
    this.mover = null;
    if (this.playing) this.setPlaying(false);
  }

  private setPlaying(on: boolean): void {
    this.playing = on;
    this.showPlaying();
    this.host.ruler.refresh(); // its band moves with the text, or has whole lines in it once that is still
    void this.screen.keepOn(on);
    this.unlisten?.();
    this.unlisten = null;
    if (!on) return;
    // No frame comes while the page is hidden, so the mover can't see it. Back in view, it would have gone on.
    const { doc } = this.ctx.contentEl;
    const onHidden = () => {
      this.pause();
      this.host.putAway();
    };
    doc.addEventListener('visibilitychange', onHidden);
    this.unlisten = () => doc.removeEventListener('visibilitychange', onHidden);
  }

  /** The place moved on: it's where going back leads from here, and reading time goes on without a touch. */
  private reported(): void {
    const { foliateView, lastCfi } = this.ctx;
    if (lastCfi) foliateView?.history.replaceState(lastCfi);
    this.host.stillReading();
    if (!this.drag) return;
    const { finger, text, at } = this.drag;
    this.drag = null;
    const glide = Math.round(this.textAt() - at);
    this.ctx.debug(`auto-scroll: a finger went ${finger}px, the text ${text}px, then ${glide}px once it lifted`, 'nav');
  }

  /** How far down the section the text is. */
  private textAt(): number {
    return this.ctx.foliateView?.renderer.start ?? 0;
  }

  /**
   * The page as a control, while the text moves. A tap pauses it and does nothing else, so nothing else that listens
   * may see it. A drag moves the text, which waits for it. `page` is the window of a section, where this hears a tap
   * before the section's document does, or the book's element, for the margins beside the text.
   *
   * **A finger is placed on the screen, not in the section,** which goes with the finger as it's dragged. By its place
   * in the section, a finger that dragged the text never moved, and lifting it was a tap.
   *
   * The Next section button is on the page too, and a tap or a click there is for it.
   */
  listenTo(page: Window | HTMLElement): void {
    const on = (type: string, heard: (e: TouchEvent) => void, passive = true) =>
      page.addEventListener(type, heard as (e: Event) => void, { capture: true, passive });
    // A section's window counts from its own corner, and never hears the button.
    const onButton = ({ clientX, clientY }: MouseEvent | Touch) =>
      !('document' in page) && this.host.nextSection.isAt(clientX, clientY);
    const lifted = (e: TouchEvent) => {
      if (!this.playing || e.touches.length > 0) return;
      this.mover?.hold(false);
      const touch = e.changedTouches[0];
      const at = this.textAt();
      if (e.type === 'touchcancel' || !this.tap.isTap(touch.screenX, touch.screenY) || this.tap.turnedPage(at)) {
        this.drag = { finger: Math.round(this.down.y - touch.screenY), text: Math.round(at - this.down.text), at };
        return;
      }
      if (onButton(touch)) return;
      if (this.host.currentSectionDoc()?.getSelection()?.type === 'Range') return; // a long press on a word
      this.ctx.debug('auto-scroll: paused by a tap', 'nav');
      this.pause();
      this.tappedAt = performance.now();
      swallow(e);
    };
    on('touchstart', (e) => {
      const touch = e.touches[0];
      this.mover?.hold(true);
      this.tap.down(touch.screenX, touch.screenY, e.touches.length, this.textAt());
      if (e.touches.length === 1) this.down = { y: touch.screenY, text: this.textAt() };
    });
    on('touchend', lifted, false);
    on('touchcancel', lifted);
    page.addEventListener(
      'click',
      (e) => {
        // A key on a link in the text makes a click too, which counts none.
        if ((e as MouseEvent).detail === 0 || onButton(e as MouseEvent)) return;
        if (this.playing) this.pause();
        else if (performance.now() - this.tappedAt > CLICK_AFTER_TAP_MS) return;
        swallow(e);
      },
      { capture: true }
    );
  }

  private wpm(): number {
    return settleWpm(deviceSetting('autoScrollWpm'));
  }

  /** One step faster or slower. Answers the new speed, in words a minute. */
  stepSpeed(direction: 1 | -1): number {
    setDeviceSetting('autoScrollWpm', settleWpm(this.wpm() + direction * AUTO_SCROLL_WPM.step));
    this.showSpeed();
    return this.wpm();
  }

  private showSpeed(): void {
    const wpm = this.wpm();
    this.speed?.setText(t('stats_tab.n_wpm', { n: String(wpm) }));
    this.slower?.toggleAttribute('disabled', wpm <= AUTO_SCROLL_WPM.min);
    this.faster?.toggleAttribute('disabled', wpm >= AUTO_SCROLL_WPM.max);
  }

  /** Pause while the text moves, Next section once the end of one is in view, and Play otherwise. */
  private showPlaying(): void {
    const { playBtn, playIcon } = this;
    const renderer = this.ctx.foliateView?.renderer;
    if (!playBtn || !playIcon) return;
    const atEnd = () => !!renderer?.scrolled && atSectionEnd(renderer) && this.host.nextSection.goesOn();
    const show = this.playing ? 'pause' : this.isOpen() && atEnd() ? 'next' : 'play';
    if (show === this.shown) return;
    this.shown = show;
    playBtn.setAttribute('aria-label', t(PLAY_LABELS[show]));
    if (show === 'next') setIcon(playIcon, 'skip-forward');
    else setSvgIcon(playIcon, show === 'pause' ? PAUSE_SVG : PLAY_SVG);
  }

  /** The book closes. */
  dispose(): void {
    this.pause();
    this.shown = null;
    this.bar?.dispose();
    this.bar = null;
    this.button = this.playBtn = this.slower = this.faster = null;
    this.playIcon = this.speed = null;
  }
}
