// The one-time rewrite of `{{loc}}` in saved notes styles — see src/loc-placeholder.ts.

import { describe, expect, it } from 'vitest';
import { migrateLocPlaceholder, migrateNoteStyleLocs } from '../loc-placeholder';

describe('migrateLocPlaceholder', () => {
  it('takes the abbreviation off, in any case and spacing', () => {
    expect(migrateLocPlaceholder('- "{{selection}}" (loc. {{loc}})')).toBe('- "{{selection}}" ({{loc}})');
    expect(migrateLocPlaceholder('loc {{loc}}')).toBe('{{loc}}');
    expect(migrateLocPlaceholder('Loc.{{loc}} and LOC. {{loc}}')).toBe('{{loc}} and {{loc}}');
  });

  it('leaves any other wording as it is', () => {
    expect(migrateLocPlaceholder('Location {{loc}}')).toBe('Location {{loc}}');
    expect(migrateLocPlaceholder('at {{loc}}')).toBe('at {{loc}}');
    expect(migrateLocPlaceholder('{{link}} — {{chapter}}')).toBe('{{link}} — {{chapter}}');
  });

  it('finds nothing to change a second time', () => {
    const once = migrateLocPlaceholder('- {{mark}}"{{selection}}" loc. {{loc}}');
    expect(migrateLocPlaceholder(once)).toBe(once);
  });
});

describe('migrateNoteStyleLocs', () => {
  it('rewrites every template of every style, and says whether anything changed', () => {
    const styles = [
      {
        config: {
          highlightLineTemplate: '- "{{selection}}" loc. {{loc}}',
          noteLineTemplate: '{{note_text}}',
          count: 3,
        },
      },
      { config: { bookmarkLineTemplate: 'Location {{loc}}' } },
    ];
    expect(migrateNoteStyleLocs(styles)).toBe(true);
    expect(styles[0].config.highlightLineTemplate).toBe('- "{{selection}}" {{loc}}');
    expect(styles[0].config.noteLineTemplate).toBe('{{note_text}}');
    expect(styles[1].config.bookmarkLineTemplate).toBe('Location {{loc}}');
    expect(migrateNoteStyleLocs(styles)).toBe(false);
  });
});
