// Where a recording run writes, and what is left of one that fails to start.

import { describe, expect, it, vi } from 'vitest';
import type { ReaderContext } from '../reader/ReaderContext';
import { RecordingRun, type RecordingRunHost } from '../reader/tts/recording-run';

const FOLDER = '!orbis-data/audio/book.epub.audio/toc-5d19109c';

/** A run whose voice can't be made, so that it stops after the recording is registered. */
function failingRun(folder: string | null): { run: RecordingRun; written: string[] } {
  const written: string[] = [];
  const adapter = {
    exists: async () => false,
    mkdir: async () => {},
    write: async (path: string) => void written.push(path),
  };
  const ctx = { app: { vault: { adapter } }, currentFile: { path: 'book.epub' }, debug: () => {} };
  const host = { recordedAudioDir: () => folder };
  const run = new RecordingRun(ctx as unknown as ReaderContext, host as unknown as RecordingRunHost);
  vi.spyOn(run as unknown as { buildRecordingSynth(): Promise<never> }, 'buildRecordingSynth').mockRejectedValue(
    new Error('no voice')
  );
  return { run, written };
}

describe('RecordingRun', () => {
  // The folder depends on the table of contents in use, and playback and the dialog read it from the same place.
  it('writes to the folder the book plays from', async () => {
    const { run, written } = failingRun(FOLDER);
    await run.startRecording([0], { voice: 'a', method: 'server' });
    expect(written).toEqual([`${FOLDER}/editions.json`]);
  });

  it('is not left running when it fails to start', async () => {
    const { run } = failingRun(FOLDER);
    await run.startRecording([0], { voice: 'a', method: 'server' });
    expect(run.activeRunKey()).toBeNull();
    expect(run.currentRecordingRunSections()).toBeNull();
  });
});
