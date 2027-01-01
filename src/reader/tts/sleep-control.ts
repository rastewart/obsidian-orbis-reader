// The sleep timer on the screen: its button in the full-screen audio player with the time under it, the floating button
// over the book while a timer is set, and the dialog behind both. The rules are
// in `sleep-timer.ts`. Pausing the audio is the controller's, which then calls `ended`.

import type { App } from 'obsidian';
import type { ChapterPart } from '../../book-chapters';
import { deviceSetting, setDeviceSetting } from '../../device-settings';
import { t } from '../../i18n';
import { TIMER_SVG } from '../../system-glyphs';
import { setSvgIcon } from '../../ui-utils';
import { SleepTimerModal, sleepLeftText } from './SleepTimerModal';
import { SleepTimer, settleSleepStep, sleepChapters } from './sleep-timer';

export interface SleepControlDeps {
  app: App;
  /** The reader's pane, which the floating button goes in. */
  pane: HTMLElement;
  /** Whether the full-screen player shows, which has the time itself. */
  playerShowing(): boolean;
  parts(): readonly ChapterPart[];
  /** The track the player names, or -1. */
  partIndex(): number;
  /** The three times from settings. */
  times(): readonly number[];
  /** Pocket mode: a keyboard can still reach the button. */
  locked(): boolean;
  /** Play, unless it is playing already: a timer that is started and waits looks broken. */
  play(): void;
}

export class SleepControl {
  readonly timer = new SleepTimer(() => performance.now());
  private btn: HTMLButtonElement | null = null;
  private leftEl: HTMLElement | null = null;
  /** Over the book, while a timer is set. */
  private chip: HTMLButtonElement | null = null;
  private chipLeftEl: HTMLElement | null = null;
  /** Stops the interval that keeps the time right. */
  private stopTick: () => void = () => undefined;

  constructor(private readonly deps: SleepControlDeps) {}

  buildButton(parent: HTMLElement): void {
    const btn = parent.createEl('button', { cls: 'orbis-ctrl-btn orbis-tts-player-sleep' });
    setSvgIcon(btn.createSpan({ cls: 'orbis-tts-icon' }), TIMER_SVG);
    this.leftEl = btn.createSpan({ cls: 'orbis-tts-player-sleep-left' });
    btn.addEventListener('click', () => this.open());
    this.btn = btn;
    this.paint();
  }

  /** The Sleep timer dialog, from a button or the command. */
  open(): void {
    const { deps, timer } = this;
    if (deps.locked()) return;
    const parts = deps.parts();
    const at = deps.partIndex();
    new SleepTimerModal(deps.app, {
      times: deps.times(),
      minutes: settleSleepStep(deviceSetting('sleepTimerMinutes')),
      chapters: at < 0 ? [] : sleepChapters(parts).filter((c) => c.last >= at),
      left: timer.left(parts, at),
      onMinutes: (minutes, fromRow) => {
        if (fromRow) setDeviceSetting('sleepTimerMinutes', minutes);
        timer.startMinutes(minutes);
        this.changed();
        deps.play();
      },
      onChapter: (chapter) => {
        timer.startChapter(chapter.href);
        this.changed();
        deps.play();
      },
      onOff: () => this.off(),
    }).open();
  }

  /** The reader went from one track to another. A timer in chapters keeps its count from there. */
  moved(from: number, to: number): void {
    this.timer.moved(this.deps.parts(), from, to);
    this.paint();
  }

  off(): void {
    this.timer.off();
    this.changed();
  }

  /** The player is gone. */
  dispose(): void {
    this.btn = null;
    this.leftEl = null;
    this.off();
  }

  private changed(): void {
    this.stopTick();
    this.stopTick = () => undefined;
    const win = this.btn?.win;
    if (win && this.timer.isSet()) {
      const tick = win.setInterval(() => this.paint(), 1000);
      this.stopTick = () => win.clearInterval(tick);
    }
    this.paint();
  }

  /** What is left, on both buttons. The controller calls it too, as the player opens and closes. */
  paint(): void {
    const { btn, leftEl, deps, timer } = this;
    const left = btn && timer.isSet() ? timer.left(deps.parts(), deps.partIndex()) : null;
    let short = '';
    if (left?.kind === 'minutes') short = t('sleep_timer.short_minutes', { n: String(left.minutes) });
    if (left?.kind === 'chapters') short = t('sleep_timer.short_chapters', { n: String(left.chapters) });
    const title = t('sleep_timer.title');
    const label = left ? `${title}. ${sleepLeftText(left)}` : title;
    this.paintChip(left ? short : '', label);
    if (!btn || !leftEl) return;
    btn.toggleClass('is-set', !!left);
    leftEl.setText(short);
    if (btn.getAttribute('aria-label') !== label) btn.setAttribute('aria-label', label);
  }

  /** The floating button: there with a time to show, and out of sight behind the full-screen player. */
  private paintChip(short: string, label: string): void {
    if (!short) {
      this.chip?.remove();
      this.chip = null;
      return;
    }
    if (!this.chip) {
      const chip = this.deps.pane.createEl('button', { cls: 'orbis-sleep-chip' });
      setSvgIcon(chip.createSpan({ cls: 'orbis-sleep-chip-icon' }), TIMER_SVG);
      this.chipLeftEl = chip.createSpan();
      chip.addEventListener('click', () => this.open());
      this.chip = chip;
    }
    const { chip } = this;
    this.chipLeftEl?.setText(short);
    if (chip.getAttribute('aria-label') !== label) chip.setAttribute('aria-label', label);
    chip.toggle(!this.deps.playerShowing());
  }
}
