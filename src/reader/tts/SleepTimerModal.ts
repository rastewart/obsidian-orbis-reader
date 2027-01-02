// The Sleep timer dialog: three times that start at once, a time and a number of chapters that start with Start, and
// Turn off. Opened by the timer's buttons and by the command Set sleep timer.

import type { App } from 'obsidian';
import { actionButton, actionRow } from '../../controls';
import { t } from '../../i18n';
import { OrbisModal } from '../../OrbisModal';
import { TIMER_SVG } from '../../system-glyphs';
import { SLEEP_MINUTES, type SleepChapter, type SleepLeft } from './sleep-timer';

export interface SleepTimerDeps {
  /** The three times from settings, in minutes. */
  times: readonly number[];
  /** What the Minutes row opens at. */
  minutes: number;
  /** The chapter being read and every one after it. */
  chapters: readonly SleepChapter[];
  /** What is left of the timer that is running, or null. */
  left: SleepLeft | null;
  onMinutes(minutes: number, fromRow: boolean): void;
  onChapter(chapter: SleepChapter): void;
  onOff(): void;
}

/** How long a button is held before it repeats, and how often it does, in milliseconds. */
const HOLD_MS = 450;
const REPEAT_MS = 110;

export class SleepTimerModal extends OrbisModal {
  private stopHold: () => void = () => undefined;

  constructor(
    app: App,
    private readonly deps: SleepTimerDeps
  ) {
    super(app, { icon: TIMER_SVG, compact: true });
  }

  protected dialogTitle(): string {
    return t('sleep_timer.title');
  }

  protected renderDialog(): void {
    const { contentEl, deps } = this;
    this.modalEl.addClass('orbis-sleep-timer');
    // The dialog itself has the keyboard first: the outline on the first time made it look like the one chosen.
    contentEl.tabIndex = -1;
    contentEl.dataset.orbisStart = '';
    if (deps.left) contentEl.createDiv({ cls: 'orbis-sleep-now', text: sleepLeftText(deps.left) });

    const times = contentEl.createDiv({ cls: 'orbis-sleep-times' });
    for (const minutes of deps.times) {
      actionButton(times, {
        label: t('sleep_timer.minutes_button', { n: String(minutes) }),
        onClick: () => this.answer(() => deps.onMinutes(minutes, false)),
      });
    }

    let minutes = deps.minutes;
    const { step, max } = SLEEP_MINUTES;
    this.stepRow(contentEl, {
      label: t('sleep_timer.minutes'),
      fewer: t('sleep_timer.fewer_minutes'),
      more: t('sleep_timer.more_minutes'),
      start: t('sleep_timer.start_minutes'),
      value: () => minutes,
      canStep: (dir) => (dir > 0 ? minutes < max : minutes > step),
      step: (dir) => (minutes += dir * step),
      onStart: () => deps.onMinutes(minutes, true),
    });

    if (deps.chapters.length) {
      const group = contentEl.createDiv({ cls: 'orbis-sleep-group' });
      let count = 1;
      const after = (): string =>
        t('sleep_timer.stops_after', { chapter: deps.chapters[count - 1].label || t('sleep_timer.this_chapter') });
      this.stepRow(group, {
        label: t('sleep_timer.chapters'),
        fewer: t('sleep_timer.fewer_chapters'),
        more: t('sleep_timer.more_chapters'),
        start: t('sleep_timer.start_chapters'),
        value: () => count,
        canStep: (dir) => (dir > 0 ? count < deps.chapters.length : count > 1),
        step: (dir) => {
          count += dir;
          afterEl.setText(after());
        },
        onStart: () => deps.onChapter(deps.chapters[count - 1]),
      });
      const afterEl = group.createDiv({ cls: 'orbis-sleep-after', text: after() });
      afterEl.setAttribute('aria-live', 'polite');
    }

    if (deps.left) {
      const row = actionRow(contentEl, { stack: true });
      actionButton(row, { label: t('sleep_timer.turn_off'), onClick: () => this.answer(() => deps.onOff()) });
    }
  }

  protected onDialogClose(): void {
    this.stopHold();
  }

  private answer(act: () => void): void {
    this.close();
    act();
  }

  /** `Label  −  20  +  Start`. */
  private stepRow(
    parent: HTMLElement,
    spec: {
      label: string;
      fewer: string;
      more: string;
      start: string;
      value(): number;
      canStep(dir: 1 | -1): boolean;
      step(dir: 1 | -1): void;
      onStart(): void;
    }
  ): void {
    const row = parent.createDiv({ cls: 'orbis-sleep-row' });
    row.createDiv({ cls: 'orbis-sleep-label', text: spec.label });
    const buttons: [HTMLButtonElement, 1 | -1][] = [];
    const draw = (): void => {
      value.setText(String(spec.value()));
      // `aria-disabled`, not `disabled`, which would drop the keyboard as the last step is taken.
      for (const [b, dir] of buttons) b.setAttribute('aria-disabled', String(!spec.canStep(dir)));
    };
    const take = (dir: 1 | -1): void => {
      if (!spec.canStep(dir)) return;
      spec.step(dir);
      draw();
    };
    const stepper = (dir: 1 | -1, text: string, name: string): void => {
      const b = actionButton(row, { label: text, tooltip: name, onClick: () => !held && take(dir) });
      b.addClass('orbis-sleep-step');
      buttons.push([b, dir]);
      let held = false;
      b.addEventListener('pointerdown', () => {
        held = false;
        this.stopHold();
        const win = b.win;
        let timer = win.setTimeout(function repeat() {
          held = true; // so the click that ends the press doesn't step once more
          take(dir);
          timer = win.setTimeout(repeat, REPEAT_MS);
        }, HOLD_MS);
        this.stopHold = () => win.clearTimeout(timer);
      });
      for (const end of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(end, () => this.stopHold());
      // A press that ended somewhere else left `held` on, and a key press is never a hold.
      b.addEventListener('keydown', () => (held = false));
      b.addEventListener('contextmenu', (e) => e.preventDefault());
    };
    stepper(-1, '−', spec.fewer);
    const value = row.createDiv({ cls: 'orbis-sleep-value' });
    value.setAttribute('aria-live', 'polite');
    stepper(1, '+', spec.more);
    actionButton(row, {
      label: t('sleep_timer.start'),
      tooltip: spec.start,
      onClick: () => this.answer(() => spec.onStart()),
    }).addClass('orbis-sleep-start');
    draw();
  }
}

/** What is left, in words: the dialog's first line and the buttons' accessible name. */
export function sleepLeftText(left: SleepLeft): string {
  if (left.kind === 'chapters') return t('sleep_timer.left_chapter', { chapter: left.label });
  return t(left.minutes === 1 ? 'sleep_timer.left_minute' : 'sleep_timer.left_minutes', { n: String(left.minutes) });
}
