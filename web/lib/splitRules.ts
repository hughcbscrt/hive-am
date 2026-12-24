import { parseIds } from './pinRules';

/*
 * The split view of the chat: which agents are chosen, how many panels fit and which agent shows where, with no React or
 * DOM, so `server/scripts/test-web-split.ts` checks it. The selection has no maximum; the panels shown are the first
 * `capacity` ids, the rest wait as entries of the strip. Every function returns the same array when nothing changes.
 */

export const SPLIT_KEY = 'hive-am.split';
/** Narrowest a panel may be, in px. */
export const MIN_PANE = 420;
/** Most panels shown side by side, whatever the width. */
export const MAX_VISIBLE = 4;

export interface SplitState { on: boolean; ids: string[] }
export const EMPTY_SPLIT: SplitState = { on: false, ids: [] };

/** Whatever was stored, as a valid state: distinct non-empty ids, anything else (an old or hand-edited value) the empty one. */
export function parseSplit(raw: unknown): SplitState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return EMPTY_SPLIT;
  const r = raw as { on?: unknown; ids?: unknown };
  if (typeof r.on !== 'boolean' || !Array.isArray(r.ids)) return EMPTY_SPLIT;
  return { on: r.on, ids: parseIds(r.ids, Infinity) };
}

/** Panels that fit in an area `width` px wide: 1 below 840, 2 from 840, 3 from 1260, 4 from 1680 (never fewer than 1). */
export function capacityOf(width: number): number {
  if (!Number.isFinite(width) || width <= 0) return 1;
  return Math.min(MAX_VISIBLE, Math.max(1, Math.floor(width / MIN_PANE)));
}

/** The agents shown as panels: the first `capacity` of the selection. */
export const visibleOf = (ids: string[], capacity: number): string[] => ids.slice(0, Math.max(1, capacity));

/**
 * Showing `targetId` (a link, the side list, the palette, `Ctrl/⌘ .`, a notice) while the split view is on:
 * 1. in a visible panel: nothing moves (it just becomes the active one);
 * 2. in the strip: it swaps places with the active panel (with no known active panel, with the last visible one);
 * 3. not chosen: appended when there is a free slot; otherwise it takes the active panel's slot and the agent that was
 *    there goes to the end of the selection (a strip entry, not lost).
 */
export function focusAgent(ids: string[], capacity: number, activeId: string | null, targetId: string): string[] {
  const shown = Math.min(ids.length, Math.max(1, capacity));
  const at = ids.indexOf(targetId);
  if (at >= 0 && at < shown) return ids;
  const act = activeId ? ids.indexOf(activeId) : -1;
  const slot = act >= 0 && act < shown ? act : shown - 1;
  if (at >= 0) {
    const next = [...ids];
    [next[slot], next[at]] = [next[at], next[slot]];
    return next;
  }
  if (ids.length < Math.max(1, capacity)) return [...ids, targetId];
  const next = [...ids];
  const out = next[slot];
  next[slot] = targetId;
  return [...next, out];
}

/** Adds an agent at the end of the selection; same array when it is already chosen. No maximum. */
export const addAgent = (ids: string[], id: string): string[] => (ids.includes(id) ? ids : [...ids, id]);
/** Takes an agent out of the selection; same array when it was not chosen. */
export const removeAgent = (ids: string[], id: string): string[] => (ids.includes(id) ? ids.filter((x) => x !== id) : ids);

/** The visible panel `by` places from the active one, wrapping; null with fewer than 2 panels. */
export function nextPane(visibleIds: string[], activeId: string | null, by: -1 | 1): string | null {
  if (visibleIds.length < 2) return null;
  const at = activeId ? visibleIds.indexOf(activeId) : -1;
  if (at < 0) return visibleIds[by > 0 ? 0 : visibleIds.length - 1];
  return visibleIds[(at + by + visibleIds.length) % visibleIds.length];
}

/** The active panel after the URL's agent left the selection: the first one still there, or none. */
export const fallbackActive = (ids: string[], capacity: number): string | null => visibleOf(ids, capacity)[0] ?? null;

/**
 * Tab among the panels' controls, which sit in DOM order by id while the screen shows them by slot. `order` holds `count`
 * controls in visual order (panel after panel, then the free slots); `at` is the focused one, or null when the focus is outside
 * and the browser's next stop in that direction would land inside the panels. Returns the index to focus (entering forward is
 * the first one, backward the last one), or 'out' when the key leaves the panels on that side; null leaves it to the browser.
 */
export function tabStop(count: number, at: number | null, back: boolean): number | 'out' | null {
  if (count <= 0) return null;
  if (at === null) return tabGap(count, back ? count : 0, back);
  if (at < 0 || at >= count) return null;
  const to = at + (back ? -1 : 1);
  return to >= 0 && to < count ? to : 'out';
}

/** Like `tabStop` from a focus that is not a stop (a panel's thread): `gap` is its place, between stops `gap - 1` and `gap`. */
export function tabGap(count: number, gap: number, back: boolean): number | 'out' | null {
  if (count <= 0 || gap < 0 || gap > count) return null;
  const to = back ? gap - 1 : gap;
  return to >= 0 && to < count ? to : 'out';
}
