import { describe, expect, it } from 'vitest';
import { parseGoToInput } from '../goto-parser';

describe('parseGoToInput', () => {
  it('rejects empty input', () => {
    expect(parseGoToInput('', 500)).toEqual({ valid: false, error: 'empty' });
    expect(parseGoToInput('   ', 500)).toEqual({ valid: false, error: 'empty' });
  });

  it('passes an epubcfi straight through without validating against totalLocs', () => {
    const cfi = 'epubcfi(/6/4!/4/2)';
    expect(parseGoToInput(cfi, 10)).toEqual({ valid: true, target: cfi });
    expect(parseGoToInput(cfi, null)).toEqual({ valid: true, target: cfi });
  });

  it('accepts a valid percentage', () => {
    expect(parseGoToInput('34%', 500)).toEqual({ valid: true, target: '34%' });
    expect(parseGoToInput('0%', 500)).toEqual({ valid: true, target: '0%' });
    expect(parseGoToInput('100%', 500)).toEqual({ valid: true, target: '100%' });
  });

  it('accepts a percentage with internal whitespace before the % sign', () => {
    expect(parseGoToInput(' 34 %', 500)).toEqual({ valid: true, target: '34 %' });
  });

  it('rejects an out-of-range or non-numeric percentage', () => {
    expect(parseGoToInput('101%', 500)).toEqual({ valid: false, error: 'pct_out_of_range' });
    expect(parseGoToInput('-1%', 500)).toEqual({ valid: false, error: 'pct_out_of_range' });
    expect(parseGoToInput('abc%', 500)).toEqual({ valid: false, error: 'pct_out_of_range' });
  });

  it('percentage validation is independent of totalLocs', () => {
    expect(parseGoToInput('50%', null)).toEqual({ valid: true, target: '50%' });
  });

  it('accepts a valid location number within range', () => {
    expect(parseGoToInput('47', 500)).toEqual({ valid: true, target: '47' });
  });

  it('accepts any positive location number when totalLocs is unknown', () => {
    expect(parseGoToInput('99999', null)).toEqual({ valid: true, target: '99999' });
  });

  it('rejects a location number above totalLocs', () => {
    expect(parseGoToInput('501', 500)).toEqual({ valid: false, error: 'invalid_location' });
  });

  it('rejects zero, negative, or non-numeric locations', () => {
    expect(parseGoToInput('0', 500)).toEqual({ valid: false, error: 'invalid_location' });
    expect(parseGoToInput('-5', 500)).toEqual({ valid: false, error: 'invalid_location' });
    expect(parseGoToInput('abc', 500)).toEqual({ valid: false, error: 'invalid_location' });
  });

  it('accepts a location exactly at the totalLocs boundary', () => {
    expect(parseGoToInput('500', 500)).toEqual({ valid: true, target: '500' });
  });
});

describe('parseGoToInput with Page chosen', () => {
  const labels = ['i', 'ii', 'xii', '1', '2', '12', '[42]', '12'];

  it('goes to the page with that label, as text', () => {
    expect(parseGoToInput('12', 500, labels)).toEqual({ valid: true, target: '12', page: 5 }); // the first 12
    expect(parseGoToInput('xii', 500, labels)).toEqual({ valid: true, target: 'xii', page: 2 });
    expect(parseGoToInput('[42]', 500, labels)).toEqual({ valid: true, target: '[42]', page: 6 });
  });

  it('accepts a roman numeral in any case', () => {
    expect(parseGoToInput(' XII ', 500, labels)).toEqual({ valid: true, target: 'xii', page: 2 });
  });

  it('rejects a page the book does not have, whatever the locations are', () => {
    expect(parseGoToInput('17', 500, labels)).toEqual({ valid: false, error: 'no_such_page' });
    expect(parseGoToInput('42', 500, labels)).toEqual({ valid: false, error: 'no_such_page' });
  });

  it('finds a page typed as a citation writes it, after the whole input fails', () => {
    for (const typed of ['p. 12', 'p12', 'P.12', 'page 12', 'Page 12'])
      expect(parseGoToInput(typed, 500, labels)).toEqual({ valid: true, target: '12', page: 5 });
    expect(parseGoToInput('p. XII', 500, labels)).toEqual({ valid: true, target: 'xii', page: 2 });
    expect(parseGoToInput('p. 17', 500, labels)).toEqual({ valid: false, error: 'no_such_page' });
    // A label that begins with p is found as it is.
    expect(parseGoToInput('pl. 3', 500, ['pl. 3', '3'])).toEqual({ valid: true, target: 'pl. 3', page: 0 });
    expect(parseGoToInput('p', 500, ['p', '1'])).toEqual({ valid: true, target: 'p', page: 0 });
  });

  it('still takes a percentage and a CFI', () => {
    expect(parseGoToInput('34%', 500, labels)).toEqual({ valid: true, target: '34%' });
    expect(parseGoToInput('epubcfi(/6/4!/4/2)', 500, labels)).toEqual({ valid: true, target: 'epubcfi(/6/4!/4/2)' });
  });

  it('reads xii as no location with Location chosen', () => {
    expect(parseGoToInput('xii', 500)).toEqual({ valid: false, error: 'invalid_location' });
  });
});
