// The settings rows for switches a reader feature keeps for itself, on this device: the note icons and the recall
// entries. Each feature reads and writes its own key in local storage and tells every open book, so the toolbar button,
// the command, the Recall list tab's checkbox and the setting are one switch.
//
// **The rows draw their own toggle and keep it**, as the Appearance page's rows keep theirs (`syncStyleControl`), so a
// change made from the book while the settings window is open is written into the toggle on screen. A declarative
// `control` row reads its value once, when the page is drawn, and redrawing the tab does not reach a page in the
// settings window. See docs/design/settings.md.

import type { App, Plugin, SettingDefinitionItem, ToggleComponent } from 'obsidian';
import { NOTE_ICONS_SHOWN_EVENT, noteIconsShown, setNoteIconsShown } from './reader/NoteIcons';
import { RECALL_SHOWN_EVENT, recallShown, setRecallShown } from './reader/recall/RecallMarks';

interface FeatureSwitch {
  get(app: App): boolean;
  set(app: App, on: boolean): void;
  /** What the feature tells every open book when it changes. */
  event: string;
}

export const NOTE_ICONS_SWITCH: FeatureSwitch = {
  get: noteIconsShown,
  set: setNoteIconsShown,
  event: NOTE_ICONS_SHOWN_EVENT,
};
export const RECALL_SWITCH: FeatureSwitch = { get: recallShown, set: setRecallShown, event: RECALL_SHOWN_EVENT };

/** The toggle each switch's row last drew, which a change from elsewhere is written into. */
const drawn = new Map<FeatureSwitch, ToggleComponent>();

/** A settings row for `feature`, its toggle drawn here and kept, so `watchFeatureSwitches` can write into it. */
export function featureSwitchRow(app: App, feature: FeatureSwitch, name: string, desc: string): SettingDefinitionItem {
  return {
    name,
    desc,
    render: (setting) => {
      setting.addToggle((toggle) => {
        drawn.set(feature, toggle);
        // Only a change the switch does not already hold: writing an outside change into the toggle calls this too.
        toggle.setValue(feature.get(app)).onChange((on) => {
          if (feature.get(app) !== on) feature.set(app, on);
        });
      });
    },
  };
}

/**
 * Write each switch's value into its row's toggle whenever it changes, from the book or from the row, for as long as
 * the plugin is loaded. A toggle not on screen is written to harmlessly, and drawn afresh when its page opens.
 */
export function watchFeatureSwitches(plugin: Plugin): void {
  for (const feature of [NOTE_ICONS_SWITCH, RECALL_SWITCH]) {
    plugin.registerEvent(
      // @ts-expect-error -- custom events are not typed in Obsidian's Workspace definition
      plugin.app.workspace.on(feature.event, () => drawn.get(feature)?.setValue(feature.get(plugin.app)))
    );
  }
}
