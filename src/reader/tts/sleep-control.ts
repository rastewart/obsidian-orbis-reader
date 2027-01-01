// The sleep timer on the full-screen audio player: its moon, the time under it, and the dialog behind it. The rules are
// in `sleep-timer.ts`. Pausing the audio is the controller's, which then calls `ended`.

import type { App } from 'obsidian';
import type { ChapterPart } from '../../book-chapters';
import { deviceSetting, setDeviceSetting } from '../../device-settings';
import { t } from '../../i18n';
import { MOON_SVG } from '../../system-glyphs';
import { setSvgIcon } from '../../ui-utils';
import { SleepTimerModal, sleepLeftText } from './SleepTimerModal';
import { SleepTimer, settleSleepStep, sleepChapters } from './sleep-timer';

export interface SleepControlDeps {
  app: App;
  parts(): readonly ChapterPart[];
  /** The track the player names, or -1. */
  partIndex(): number;
  /** The three times from settings. */
  times(): readonly number[];
  /** Pocket mode: a keyboard can still reach the moon. */
  locked(): boolean;
  /** Play, unless it is playing already: a timer that is started and waits looks broken. */
  play(): void;
}

export class SleepControl {
  readonly timer = new SleepTimer(() => performance.now());
  private btn: HTMLButtonElement | null = null;
  private leftEl: HTMLElement | null = null;
  /** Stops the interval that keeps the time under the moon right. */
  private stopTick: () => void = () => undefined;

  constructor(private readonly deps: SleepControlDeps) {}

  buildButton(parent: HTMLElement): void {
    const btn = parent.createEl('button', { cls: 'orbis-ctrl-btn orbis-tts-player-sleep' });
    setSvgIcon(btn.createSpan({ cls: 'orbis-tts-icon' }), MOON_SVG);
    this.leftEl = btn.createSpan({ cls: 'orbis-tts-player-sleep-left' });
    btn.addEventListener('click', () => this.open());
    this.btn = btn;
    this.paint();
  }

  /** The Sleep timer dialog, from the moon or the command. */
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

  private paint(): void {
    const { btn, leftEl, deps, timer } = this;
    if (!btn || !leftEl) return;
    const left = timer.isSet() ? timer.left(deps.parts(), deps.partIndex()) : null;
    btn.toggleClass('is-set', !!left);
    let short = '';
    if (left?.kind === 'minutes') short = t('sleep_timer.short_minutes', { n: String(left.minutes) });
    if (left?.kind === 'chapters') short = t('sleep_timer.short_chapters', { n: String(left.chapters) });
    leftEl.setText(short);
    const title = t('sleep_timer.title');
    const label = left ? `${title}. ${sleepLeftText(left)}` : title;
    if (btn.getAttribute('aria-label') !== label) btn.setAttribute('aria-label', label);
  }
}
