/*
 * Pinned and recent agents, kept in this browser, with no React or DOM, so `server/scripts/test-web-palette.ts` checks them.
 * Pinned: up to 9 ids, the position is the key (1 to 9) that opens it from the palette. Recent: the last 8 chats opened.
 * Both are pruned of deleted agents only once the agents loaded (`ready`): before that the empty list would erase them.
 */

export const PINNED_KEY = 'hive-am.pinned';
export const RECENT_KEY = 'hive-am.recent';
export const MAX_PINNED = 9;
export const MAX_RECENT = 8;

/** Whatever was stored, as a list of distinct ids (an old or hand-edited value must not break the palette). */
export function parseIds(raw: unknown, max: number): string[] {
  if (!Array.isArray(raw)) return [];
  return [...new Set(raw.filter((x): x is string => typeof x === 'string' && x !== ''))].slice(0, max);
}

/** Room for one more pin, or the agent is already pinned (unpinning is always allowed). */
export const canPin = (pinned: string[], id: string): boolean => pinned.includes(id) || pinned.length < MAX_PINNED;

/** Pins or unpins; the ones after an unpinned agent move up a number. With 9 pinned a new one is refused: same array. */
export function togglePin(pinned: string[], id: string): string[] {
  if (pinned.includes(id)) return pinned.filter((x) => x !== id);
  return canPin(pinned, id) ? [...pinned, id] : pinned;
}

/** Moves a pinned agent one place up (-1) or down (+1). Same array at the ends or for an id that is not pinned. */
export function movePin(pinned: string[], id: string, by: -1 | 1): string[] {
  const at = pinned.indexOf(id), to = at + by;
  if (at < 0 || to < 0 || to >= pinned.length) return pinned;
  const next = [...pinned];
  [next[at], next[to]] = [next[to], next[at]];
  return next;
}

/** Drops the ids of agents that no longer exist, keeping the order. Only when `ready`; same array when nothing changes. */
export function pruneIds(ids: string[], agentIds: ReadonlySet<string>, ready: boolean): string[] {
  if (!ready) return ids;
  const kept = ids.filter((id) => agentIds.has(id));
  return kept.length === ids.length ? ids : kept;
}
export const prunePins = pruneIds;
export const pruneRecent = pruneIds;

/** The chat just opened goes first; a repeated id moves to the front; at most 8. Same array when it already is first. */
export function pushRecent(recent: string[], id: string): string[] {
  if (recent[0] === id) return recent;
  return [id, ...recent.filter((x) => x !== id)].slice(0, MAX_RECENT);
}
