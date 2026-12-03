export type PanelTabId = 'contents' | 'search' | 'saved' | 'backlinks' | 'stats' | 'recall';

// Recall list last, so adding it moved none of the icons before it. A reader finds a tab by where it is.
export const ALL_PANEL_TAB_IDS: PanelTabId[] = ['contents', 'search', 'saved', 'backlinks', 'stats', 'recall'];
