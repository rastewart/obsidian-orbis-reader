// The one-time rewrite of `{{loc}}` in saved notes styles, now that it says what it is (`loc. 51`).
//
// See docs/design/page-numbers.md ("The migration"). `{{loc}}` used to be the bare number, so a template that wrote
// `loc. {{loc}}` would now read `loc. loc. 51`. The abbreviation in front of the placeholder is taken off: `loc. {{loc}}`
// and `loc {{loc}}`, in any case, become `{{loc}}`. Any other wording is left as it is — `Location {{loc}}` becomes
// `Location loc. 51`, which the reader can edit.
//
// **Run on every load, with no guard flag.** It finds nothing to change a second time, and notes styles travel between
// devices: a guard would leave a template synced in later, from a device on an older version, unfixed. The built-in
// templates do not use `{{loc}}`, so only a reader's own templates change. Remove before 1.0 — see the roadmap.

/** A template with the abbreviation in front of `{{loc}}` taken off. */
export function migrateLocPlaceholder(template: string): string {
  return template.replace(/\bloc\.?[ \t]*\{\{loc\}\}/gi, '{{loc}}');
}

/** Every template of every notes style, rewritten; whether any changed. */
export function migrateNoteStyleLocs(styles: ReadonlyArray<{ config: object }>): boolean {
  let changed = false;
  for (const style of styles) {
    const config = style.config as Record<string, unknown>;
    for (const [key, value] of Object.entries(config)) {
      if (typeof value !== 'string' || !value.includes('{{loc}}')) continue;
      const next = migrateLocPlaceholder(value);
      if (next !== value) {
        config[key] = next;
        changed = true;
      }
    }
  }
  return changed;
}
