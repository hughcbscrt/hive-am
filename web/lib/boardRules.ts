import { needing, type AttentionKind, type Dismissed, type Unread } from './attentionRules';
import type { Agent, Colony } from './types';

/*
 * The rules of the Board view of /agents (components/agents/AgentBoard.tsx), with no React, DOM or `@/` imports, so
 * `server/scripts/test-web-board.ts` runs them as they are: which section each agent goes to, the order, the cap of the
 * attention cards, the folded colonies and the folder changes, which are counted per folder because agents share folders.
 */

export const VIEW_KEY = 'hive-am.agents.view';
export const FOLDED_KEY = 'hive-am.board.folded';
/** Attention cards shown before `Show {n} more`. */
export const ATTN_CAP = 12;

export type BoardAgent = Pick<Agent, 'id' | 'status' | 'updated_at' | 'role' | 'colony_id'>;
export interface AttentionCard<A> { agent: A; kind: AttentionKind }
export interface IdleGroup<A> { key: string; name: string; color: string | null; items: A[] }
export interface Board<A> {
  /** Failed, then asks, then done; the most recent first inside each. Only the first 12 unless `showAll`. */
  attention: AttentionCard<A>[];
  /** Attention cards left out by the cap. */
  more: number;
  /** Orchestrators first, then the one running the longest (an unknown start goes last). */
  working: A[];
  /** Everything else (dismissed agents included), one group per colony in the colonies' order, then the agents with none. */
  idle: IdleGroup<A>[];
  /** Each agent is in exactly one section, so the three add up to `total`. */
  counts: { attention: number; working: number; idle: number; total: number };
}

const orchestratorsFirst = <A extends BoardAgent>(a: A, b: A) => Number(b.role === 'orchestrator') - Number(a.role === 'orchestrator');

/**
 * Splits the agents into the Board's sections. A running agent is always working, even with a notice; a dismissed one
 * (`dismissed[id] === updated_at`) is idle. `startedAt` holds when each running turn started, when known.
 */
export function boardOf<A extends BoardAgent>(agents: A[], unread: Unread, dismissed: Dismissed, colonies: Pick<Colony, 'id' | 'name' | 'color'>[], noColony: string,
  startedAt: Record<string, number> = {}, showAll = false): Board<A> {
  const byId = new Map(agents.map((a) => [a.id, a]));
  const all = needing(agents, unread, dismissed).map((n) => ({ agent: byId.get(n.id)!, kind: n.kind }));
  const taken = new Set(all.map((c) => c.agent.id));
  const started = (a: A) => startedAt[a.id] ?? Infinity;
  const working = agents.filter((a) => a.status === 'running').sort((a, b) => orchestratorsFirst(a, b) || started(a) - started(b));
  for (const a of working) taken.add(a.id);
  const rest = agents.filter((a) => !taken.has(a.id));
  const known = new Set(colonies.map((c) => c.id));
  const idle: IdleGroup<A>[] = colonies.map((c) => ({ key: c.id, name: c.name, color: c.color || 'var(--honey)', items: rest.filter((a) => a.colony_id === c.id) }));
  idle.push({ key: 'free', name: noColony, color: null, items: rest.filter((a) => !a.colony_id || !known.has(a.colony_id)) });
  for (const g of idle) g.items.sort(orchestratorsFirst);
  const attention = showAll ? all : all.slice(0, ATTN_CAP);
  return {
    attention, more: all.length - attention.length, working, idle: idle.filter((g) => g.items.length),
    counts: { attention: all.length, working: working.length, idle: rest.length, total: agents.length },
  };
}

/** Colonies you unfolded on the Board: group key to `false` (unfolded). Every group is folded unless it says so. */
export type Folded = Record<string, boolean>;
export function parseFolded(raw: unknown): Folded {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  return Object.fromEntries(Object.entries(raw).filter(([, v]) => typeof v === 'boolean')) as Folded;
}
/** Folded unless unfolded by hand; while searching, a group with matches is always open. */
export const isFolded = (folded: Folded, key: string, searching: boolean): boolean => !searching && folded[key] !== false;
/** Flips one group and drops the keys of colonies that no longer exist ('free' always stays), like the side list does. */
export function toggleFolded(folded: Folded, key: string, colonyIds: ReadonlySet<string>): Folded {
  const kept = Object.fromEntries(Object.entries(folded).filter(([k]) => k === 'free' || colonyIds.has(k)));
  return { ...kept, [key]: !isFolded(kept, key, false) };
}

/** A folder some card's agent works in: the agent whose `git/status` is asked (one per folder) and every agent that uses it. */
export interface FolderUse { cwd: string; askId: string; agentIds: string[] }
/**
 * One entry per distinct `effective.cwd` among the cards (`cardIds`), in the order of the cards, with every agent of the
 * list that shares it. Agents with no folder are left out.
 */
export function foldersOf(agents: { id: string; effective: { cwd: string } }[], cardIds: string[]): FolderUse[] {
  const users = new Map<string, string[]>();
  for (const a of agents) if (a.effective.cwd) users.set(a.effective.cwd, [...(users.get(a.effective.cwd) ?? []), a.id]);
  const cwdOf = new Map(agents.map((a) => [a.id, a.effective.cwd]));
  const out = new Map<string, FolderUse>();
  for (const id of cardIds) {
    const cwd = cwdOf.get(id);
    if (cwd && !out.has(cwd)) out.set(cwd, { cwd, askId: id, agentIds: users.get(cwd) ?? [id] });
  }
  return [...out.values()];
}
/** How many other agents use the folder of `agentId`. */
export const sharedWith = (folder: FolderUse, agentId: string): number => folder.agentIds.filter((id) => id !== agentId).length;

export interface FolderChanges { added: number; removed: number; files: number }
/** The `+A −R · N files` of a folder: `null` line counts (binary or very large files) count as 0. */
export function sumChanges(changes: { additions: number | null; deletions: number | null }[]): FolderChanges {
  return changes.reduce((s, c) => ({ added: s.added + (c.additions ?? 0), removed: s.removed + (c.deletions ?? 0), files: s.files + 1 }), { added: 0, removed: 0, files: 0 });
}
/** Whether two `folder → changes` maps hold the same values, so a poll that changed nothing keeps the old object (and renders nothing). */
export function sameChanges(a: Record<string, FolderChanges>, b: Record<string, FolderChanges>): boolean {
  const ka = Object.keys(a);
  if (ka.length !== Object.keys(b).length) return false;
  return ka.every((k) => { const x = a[k], y = b[k]; return !!y && x.added === y.added && x.removed === y.removed && x.files === y.files; });
}

/** How long a turn has been running, as `m min s s` (`h h m min` past an hour). */
export function elapsed(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000)), m = Math.floor(s / 60), h = Math.floor(m / 60);
  return h ? `${h} h ${m % 60} min` : m ? `${m} min ${s % 60} s` : `${s} s`;
}

/** `id:startedAt` of each running turn whose start is known, as one string: a stable value for a store selector. */
export const startsKey = (live: Record<string, { startedAt: number; guessed?: true }>): string =>
  Object.entries(live).filter(([, l]) => !l.guessed).map(([id, l]) => `${id}:${l.startedAt}`).sort().join(',');
export const parseStarts = (key: string): Record<string, number> =>
  Object.fromEntries(key ? key.split(',').map((p) => { const i = p.lastIndexOf(':'); return [p.slice(0, i), Number(p.slice(i + 1))]; }) : []);
