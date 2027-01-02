// The three number fields of Sleep timer durations, in Settings → Listening.

import type { Setting } from 'obsidian';
import { t } from '../../i18n';
import type { OrbisPluginSettings } from '../../settings';
import { SLEEP_MINUTES, settleSleepTimes } from './sleep-timer';

export function sleepTimesFields(
  setting: Setting,
  plugin: { settings: OrbisPluginSettings; saveSettings(): Promise<void> }
): void {
  settleSleepTimes(plugin.settings.sleepTimerTimes).forEach((minutes, i) => {
    const input = setting.controlEl.createEl('input', {
      type: 'number',
      cls: 'orbis-num-input-sm',
      attr: {
        min: String(SLEEP_MINUTES.min),
        max: String(SLEEP_MINUTES.max),
        step: '1',
        'aria-label': t('listening_page.sleep_time_n', { n: String(i + 1) }),
      },
    });
    input.value = String(minutes);
    // When the field is left, so a number half typed is never settled under the reader.
    input.addEventListener('change', () => {
      const times = settleSleepTimes(plugin.settings.sleepTimerTimes);
      times[i] = Number.parseInt(input.value, 10);
      const settled = settleSleepTimes(times);
      input.value = String(settled[i]);
      plugin.settings.sleepTimerTimes = settled;
      void plugin.saveSettings();
    });
  });
}
