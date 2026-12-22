import { describe, expect, it } from 'vitest';
import { ListenedText } from '../listened-text';

const SEC = 1000;
/** Sentence `i` of a text of 60-character sentences, which take 4 s at normal speed. */
const sentence = (i: number) => ({ from: i * 60, to: (i + 1) * 60 });

/** Plays sentences `from` to `to`, each for `ms`, from the time `at`. Returns those heard, by number. */
function play(text: ListenedText, from: number, to: number, ms = 4 * SEC, at = 0, rate = 1): number[] {
  const heard: number[] = [];
  let now = at;
  for (let i = from; i <= to; i++, now += ms) {
    const done = text.sentenceAt(now, sentence(i), true, rate);
    if (done) heard.push(done.chars.from / 60);
  }
  const last = text.setPlaying(now, false, rate);
  if (last) heard.push(last.chars.from / 60);
  return heard;
}

describe('the sentences heard', () => {
  it('counts each one as the next starts, and the last as playback stops', () => {
    expect(play(new ListenedText(), 0, 3)).toEqual([0, 1, 2, 3]);
  });

  it('leaves out sentences skipped before they were half heard', () => {
    expect(play(new ListenedText(), 0, 3, 1 * SEC)).toEqual([]);
  });

  it('needs less time at a higher listening speed', () => {
    expect(play(new ListenedText(), 0, 1, 1 * SEC, 0, 1)).toEqual([]);
    expect(play(new ListenedText(), 0, 1, 1.4 * SEC, 0, 3)).toEqual([0, 1]);
  });

  it('does not count the time paused', () => {
    const text = new ListenedText();
    text.sentenceAt(0, sentence(0), true, 1);
    expect(text.setPlaying(500, false, 1)).toBeNull();
    expect(text.setPlaying(60 * SEC, true, 1)).toBeNull();
    expect(text.sentenceAt(60.5 * SEC, sentence(5), true, 1)).toBeNull();
  });

  it('counts nothing for a place chosen while paused', () => {
    const text = new ListenedText();
    text.sentenceAt(0, sentence(0), false, 1);
    expect(text.sentenceAt(60 * SEC, sentence(9), false, 1)).toBeNull();
  });

  it('keeps the time of a sentence drawn again', () => {
    const text = new ListenedText();
    text.sentenceAt(0, sentence(0), true, 1);
    text.sentenceAt(1 * SEC, sentence(0), true, 1);
    expect(text.sentenceAt(2 * SEC, sentence(1), true, 1)?.chars).toEqual(sentence(0));
  });

  it('passes over a sentence whose characters are not known', () => {
    const text = new ListenedText();
    text.sentenceAt(0, null, true, 1);
    expect(text.sentenceAt(4 * SEC, sentence(0), true, 1)).toBeNull();
  });
});

describe('the locations heard', () => {
  /** 10 sentences to a location. */
  const LOC = 600;

  it('counts a location once half of its text is heard', () => {
    const text = new ListenedText();
    play(text, 0, 3);
    expect(text.locsHeard(sentence(3), LOC, [])).toEqual([]);
    play(text, 4, 4);
    expect(text.locsHeard(sentence(4), LOC, [])).toEqual([1]);
  });

  it('counts nothing for one sentence heard between skips', () => {
    const text = new ListenedText();
    for (let i = 0; i < 40; i += 5) {
      play(text, i, i, 4 * SEC, i * 10 * SEC);
      expect(text.locsHeard(sentence(i), LOC, [])).toEqual([]);
    }
  });

  it('does not count the same text heard again as more of it', () => {
    const text = new ListenedText();
    for (let n = 0; n < 5; n++) play(text, 0, 1, 4 * SEC, n * 60 * SEC);
    expect(text.locsHeard(sentence(1), LOC, [])).toEqual([]);
  });

  it("counts a chapter's lines in a location it shares with the chapter before", () => {
    const text = new ListenedText();
    play(text, 8, 9);
    expect(text.locsHeard(sentence(9), LOC, [])).toEqual([]);
    expect(text.locsHeard(sentence(9), LOC, [480])).toEqual([1]);
  });

  it('forgets what was heard on a new day', () => {
    const text = new ListenedText();
    play(text, 0, 4);
    text.reset();
    expect(text.locsHeard(sentence(4), LOC, [])).toEqual([]);
  });

  it('counts nothing before the location index is up', () => {
    const text = new ListenedText();
    play(text, 0, 9);
    expect(text.locsHeard(sentence(9), 0, [])).toEqual([]);
  });
});
