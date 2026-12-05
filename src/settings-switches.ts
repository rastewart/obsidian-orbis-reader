// The settings rows for switches a reader feature keeps for itself, on this device: the note icons and the recall
// entries. Each feature reads and writes its own key in local storage and tells every open book, so the toolbar button,
// the command and the setting are one switch. The settings tab routes these control keys here.

import type { App } from 'obsidian';
import { noteIconsShown, setNoteIconsShown } from './reader/NoteIcons';
import { recallShown, setRecallShown } from './reader/recall/RecallMarks';

/** The control keys of **Show note icons** and **Show recall entries**, on Reading behavior. */
export const NOTE_ICONS_SHOWN_CONTROL = 'noteIconsShown';
export const RECALL_SHOWN_CONTROL = 'recallShown';

const SWITCHES: Record<string, { get(app: App): boolean; set(app: App, on: boolean): void }> = {
  [NOTE_ICONS_SHOWN_CONTROL]: { get: noteIconsShown, set: setNoteIconsShown },
  [RECALL_SHOWN_CONTROL]: { get: recallShown, set: setRecallShown },
};

/** Is `key` one of these switches? */
export function isFeatureSwitch(key: string): boolean {
  return key in SWITCHES;
}

export function readFeatureSwitch(app: App, key: string): boolean {
  return SWITCHES[key]?.get(app) ?? false;
}

export function writeFeatureSwitch(app: App, key: string, on: boolean): void {
  SWITCHES[key]?.set(app, on);
}
