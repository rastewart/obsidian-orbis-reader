import type { AnnotationPreset } from '../annotation-presets';
import type { RecallPlace } from './recall/new-entry';
import type { RecallAtMark } from './recall/RecallController';
/**
 * The narrow host contract the annotation collaborators (`BookmarkController`, and
 * later `AnnotationController` for highlights/notes) need from `OrbisReaderView` —
 * the view-side callbacks they trigger, kept off the shared `ReaderContext` because
 * they're annotation-specific (the OrbisPopupHost / FocusModeHost pattern). It grows
 * when highlights/notes land (they'll add e.g. copyLocationLink / applyHostBg).
 * See docs/design/reader-architecture.md (Phase 5).
 */
export interface AnnotationHost {
  /** Re-render the Saved panel's lists if it's currently open (after a create/delete). */
  refreshSavedPanelIfOpen(): void;
  /** The library's copy of a preset by id, or undefined when this device does not have it. Lets the controller
   *  reconcile a book against the template it tracks — see `adoptFreedPresetMarks`. */
  presetFor(id: string): AnnotationPreset | undefined;
  /** Copy an `obsidian://orbis-nav` link to the given CFI (or notice `errorMsg` if unavailable). */
  copyLocationLink(cfi: string | undefined | null, errorMsg: string): Promise<void>;
  /** Re-apply the reader host background/brightness (notes column visibility affects layout). */
  applyHostBg(): void;
  /** Bounce the flow attribute to force Foliate to reflow adjacent sections at the new width. */
  reloadAdjacentSections(): void;
  /** Look up the selected text (dictionary/vault/web) — opens the lookup popup. `onDismissed` runs when it is closed
   *  without leaving for a note or a search. `place` is where the selection is, for the recall list. */
  lookUp(text: string, onDismissed?: () => void, place?: RecallPlace): void;
  /**
   * What a toolbar button can open that is open now, by name: the Navigator, a bar or menu below the toolbar, or a
   * dialog. The marks bar put aside for one comes back once nothing is open that was not open when it was put aside
   * (`AnnotationController.bringBarBack`), so a Listen bar left open while reading does not keep it away.
   */
  openSurfaces(): string[];
  /** What the recall list holds at the mark or note on `cfiRange`, for its **Recall** button. */
  recallAt(cfiRange: string, text: string): RecallAtMark;
  /** Is the recall list turned on? Off, no **Recall** button is drawn on a mark, a note or the bar. */
  recallOn(): boolean;
  /** The **Recall** button on a mark or a note, pressed. See `RecallController.pressRecall`. */
  pressRecall(cfiRange: string, text: string, anchor: DOMRect, onLeft?: () => void): void;
  /** Open the annotation-preset manager on This book — the reader's own marks. Routed through the host
   *  rather than imported here so the controller keeps its one-way dependency on the view's surface.
   *  `onClosed` runs when the manager closes: the mark list uses it to come back. */
  openAnnotationPresets(onClosed?: () => void): void;
}
