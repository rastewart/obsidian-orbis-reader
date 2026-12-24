// What the Orbis menu lists. Pure. See `OrbisMenuModal`.

import { RIBBON_ICONS } from './ribbon';

/** Each row's icon, in the menu's order: the ribbon's own, then Obsidian's for settings. */
export const ORBIS_MENU_ROWS = { ...RIBBON_ICONS, settings: 'settings' } as const;

export type OrbisMenuRow = keyof typeof ORBIS_MENU_ROWS;

/** The rows to list: the capabilities turned on, then the settings, so the menu always has something to open. */
export function rowsOffered(on: Record<Exclude<OrbisMenuRow, 'settings'>, boolean>): OrbisMenuRow[] {
  return (Object.keys(ORBIS_MENU_ROWS) as OrbisMenuRow[]).filter((id) => id === 'settings' || on[id]);
}
