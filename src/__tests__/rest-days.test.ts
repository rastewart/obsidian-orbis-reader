import { describe, expect, it } from 'vitest';
import { datesFrom, emptyRestFile, mergeRestDays, restDateAllowed, settleRestFile, withRestChange } from '../rest-days';

describe('marked rest days', () => {
  it('reads a file, leaving out a date or a change of the wrong kind', () => {
    const file = settleRestFile({
      version: 1,
      deviceId: 'dev1',
      days: {
        '2026-12-24': { rest: true, at: 100 },
        'Christmas Eve': { rest: true, at: 100 },
        '2026-12-25': { rest: 'yes', at: 100 },
        '2026-12-26': { rest: false },
      },
    });
    expect(file).toEqual({ version: 1, deviceId: 'dev1', days: { '2026-12-24': { rest: true, at: 100 } } });
    expect(settleRestFile({ days: {} })).toBe(null);
    expect(settleRestFile('nonsense')).toBe(null);
  });

  it('marks and unmarks dates at a time, leaving the file given as it was', () => {
    const empty = emptyRestFile('dev1');
    const marked = withRestChange(empty, ['2026-12-24', '2026-12-25'], true, 100);
    expect(empty.days).toEqual({});
    expect(mergeRestDays([marked])).toEqual(new Set(['2026-12-24', '2026-12-25']));
    const unmarked = withRestChange(marked, ['2026-12-25'], false, 200);
    expect(mergeRestDays([unmarked])).toEqual(new Set(['2026-12-24']));
  });

  it('takes the newest change for a date across every device', () => {
    const phone = withRestChange(emptyRestFile('phone'), ['2026-12-24', '2026-12-31'], true, 100);
    const laptop = withRestChange(emptyRestFile('laptop'), ['2026-12-24'], false, 200);
    expect(mergeRestDays([phone, laptop])).toEqual(new Set(['2026-12-31']));
    // Marked again on the phone later, so it is a rest day again.
    const again = withRestChange(phone, ['2026-12-24'], true, 300);
    expect(mergeRestDays([laptop, again])).toEqual(new Set(['2026-12-24', '2026-12-31']));
  });

  it('lists the dates from one to another, whichever comes first, across a month', () => {
    expect(datesFrom('2026-12-30', '2027-01-02')).toEqual(['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02']);
    expect(datesFrom('2026-12-31', '2026-12-30')).toEqual(['2026-12-30', '2026-12-31']);
    expect(datesFrom('2026-12-24', '2026-12-24')).toEqual(['2026-12-24']);
  });

  it('allows any past date, today, and up to a year ahead', () => {
    expect(restDateAllowed('2020-01-01', '2026-12-19')).toBe(true);
    expect(restDateAllowed('2026-12-19', '2026-12-19')).toBe(true);
    expect(restDateAllowed('2027-12-19', '2026-12-19')).toBe(true);
    expect(restDateAllowed('2028-01-01', '2026-12-19')).toBe(false);
    expect(restDateAllowed('not a date', '2026-12-19')).toBe(false);
  });
});
