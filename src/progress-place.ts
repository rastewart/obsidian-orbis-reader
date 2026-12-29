// Where the reading progress indicator is on this device, or off: on the toolbar, and in Focus mode.
//
// Each is its own choice of four in settings, kept as two values: whether it's shown, and the side it's on. So the
// command that turns one off and on brings it back where it was.

import { deviceSetting, setDeviceSetting } from './device-settings';
import { t } from './i18n';

type ProgressSide = 'left' | 'center' | 'right';
export type ProgressPlace = 'off' | ProgressSide;
/** The two that have an indicator. */
export type ProgressHome = 'toolbar' | 'focus';

/** Each one's key in settings, which stands for both of its values, then the values. */
const KEYS = {
  toolbar: { control: 'progressPlace', shown: 'showProgressIndicator', side: 'progressIndicatorSide' },
  focus: { control: 'focusProgressPlace', shown: 'showFocusProgressIndicator', side: 'focusProgressIndicatorSide' },
} as const;

const asSide = (value: unknown): ProgressSide => (value === 'left' || value === 'right' ? value : 'center');

export function progressPlace(home: ProgressHome): ProgressPlace {
  const { shown, side } = KEYS[home];
  return deviceSetting(shown) ? asSide(deviceSetting(side)) : 'off';
}

export function setProgressPlace(home: ProgressHome, place: unknown): void {
  const { shown, side } = KEYS[home];
  setDeviceSetting(shown, place !== 'off');
  if (place !== 'off') setDeviceSetting(side, asSide(place));
}

/** Turns one off, or on again on the side it was on. Answers whether it's on now. */
export function toggleProgress(home: ProgressHome): boolean {
  const on = !deviceSetting(KEYS[home].shown);
  setDeviceSetting(KEYS[home].shown, on);
  return on;
}

/** Which of the two a settings key is for, or null when it's for neither. */
export function progressHomeOf(key: string): ProgressHome | null {
  if (key === KEYS.toolbar.control) return 'toolbar';
  return key === KEYS.focus.control ? 'focus' : null;
}

/** Whether there is an indicator anywhere, which is what its modes are for. */
export const progressShown = (): boolean =>
  deviceSetting('showProgressIndicator') || deviceSetting('showFocusProgressIndicator');

/** One of the two rows in Reading behavior. The group's heading names the indicator, and search shows a row without it. */
const placeRow = (home: ProgressHome, name: string) => ({
  name,
  aliases: [t('toolbar_page.progress_heading')],
  control: {
    type: 'dropdown' as const,
    key: KEYS[home].control,
    options: {
      off: t('toolbar_page.progress_off'),
      left: t('toolbar_page.progress_left'),
      center: t('toolbar_page.progress_center'),
      right: t('toolbar_page.progress_right'),
    },
  },
});

export const progressPlaceRows = () => [
  placeRow('toolbar', t('toolbar_page.progress_on_toolbar')),
  placeRow('focus', t('toolbar_page.progress_in_focus_mode')),
];
