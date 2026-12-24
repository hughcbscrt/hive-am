import { attentionKind, attentionRank, type Notice, type Unread } from './attentionRules';
import type { Agent, Colony } from './types';

/*
 * What the command palette lists for a query, with no React or DOM, so `server/scripts/test-web-palette.ts` checks it.
 * Sections in order: Pinned, Unread, Recent, More sections, Agents, Go to, Actions; an empty one is left out. Pinned, Recent
 * and "More sections" (the screens out of the menu) are only for an empty query, which also lists just the first agents,
 * so they are in sight without scrolling. With a query a pinned agent goes before an unpinned one of the same rank.
 */

export const MAX_AGENTS = 50;
/** Agents listed with an empty query. */
export const EMPTY_AGENTS = 5;
/** Recent agents listed with an empty query. */
export const EMPTY_RECENT = 5;

/** Lower case and without diacritics, so "agil" finds "Ágil". */
export const normalize = (s: string): string => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

export type PaletteAgent = Pick<Agent, 'id' | 'name' | 'role' | 'description' | 'provider' | 'model' | 'status' | 'colony_id' | 'updated_at'>;
export interface GoTo { id: string; label: string; href: string; /** Other words that find it (`lib/sections.ts`). */ keywords?: string[]; /** Out of the menu: "More sections" with an empty query. */ more?: boolean }
export interface PaletteAction {
  id: string; label: string;
  /** Hidden with no unread notice (mark all as read). */ needsUnread?: boolean;
  /** Hidden when no agent needs you (go to the next one). */ needsNeeding?: boolean;
  /** Only on an agent's chat (`/agents/<id>`): the split view. */ needsAgentRoute?: boolean;
  /** Other words that find it, in any language ("split", "dividida"). */ keywords?: string[];
}
export type PaletteItem =
  | { kind: 'pinned'; key: string; agent: PaletteAgent; /** Its key with an empty field, 1 to 9. */ digit: number }
  | { kind: 'unread'; key: string; agent: PaletteAgent; notice: Notice }
  | { kind: 'recent'; key: string; agent: PaletteAgent }
  | { kind: 'agent'; key: string; agent: PaletteAgent }
  | { kind: 'screen'; key: string; goTo: GoTo; /** The keyword that matched, when the label did not. */ via?: string }
  | { kind: 'action'; key: string; action: PaletteAction };
export interface PaletteSection { id: 'pinned' | 'unread' | 'recent' | 'more' | 'agents' | 'screens' | 'actions'; items: PaletteItem[] }

export interface PaletteInput {
  query: string;
  /** False while the agents load: then only Go to and Actions (no agent is made up). */
  ready: boolean;
  agents: PaletteAgent[];
  colonies: Pick<Colony, 'id' | 'name'>[];
  unread: Unread;
  /** Id of the last chat opened (`hive-am.lastChat`). */
  lastChat: string;
  /** Pinned agent ids, in key order (`hive-am.pinned`). */
  pinned?: string[];
  /** The last chats opened, the newest first (`hive-am.recent`). */
  recent?: string[];
  /** Some agent needs you (`needing` in lib/attentionRules.ts is not empty). */
  anyNeeding?: boolean;
  /** The page is an agent's chat (`/agents/<id>`). */
  agentRoute?: boolean;
  goTo: GoTo[];
  actions: PaletteAction[];
  /** Provider names to match besides their ids (e.g. "Claude Code"). */
  providerNames?: Partial<Record<Agent['provider'], string>>;
}

export function paletteSections(input: PaletteInput): { sections: PaletteSection[]; items: PaletteItem[]; more: boolean } {
  const q = normalize(input.query.trim());
  const hit = (text: string) => !q || normalize(text).includes(q);
  const colony = new Map(input.colonies.map((c) => [c.id, c.name]));
  const agentHit = (a: PaletteAgent) => hit([a.name, a.colony_id ? colony.get(a.colony_id) ?? '' : '', a.description, a.provider, input.providerNames?.[a.provider] ?? '', a.model].join(' '));
  const sections: PaletteSection[] = [];
  let more = false;
  const screen = (goTo: GoTo): PaletteItem => ({ kind: 'screen', key: `s:${goTo.id}`, goTo, ...(q && !hit(goTo.label) ? { via: goTo.keywords?.find(hit) } : {}) });
  const screenHit = (g: GoTo) => hit(g.label) || (g.keywords ?? []).some(hit);

  const byId = new Map(input.agents.map((a) => [a.id, a]));
  const pinned = (input.pinned ?? []).filter((id) => byId.has(id));
  // Agents already listed above Agents with an empty query, so none shows twice.
  const listed = new Set<string>();
  if (input.ready && !q) {
    sections.push({ id: 'pinned', items: pinned.map((id, i) => ({ kind: 'pinned', key: `p:${id}`, agent: byId.get(id)!, digit: i + 1 })) });
    pinned.forEach((id) => listed.add(id));
  }
  if (input.ready) {
    // The most urgent first (failed, seems to ask you something, finished), then the most recent.
    const urgency = (id: string, n: Notice) => { const k = attentionKind(byId.get(id)!.status, n); return k ? attentionRank(k) : 3; };
    const unread = Object.entries(input.unread).filter(([id]) => byId.has(id) && agentHit(byId.get(id)!)).sort((a, b) => urgency(a[0], a[1]) - urgency(b[0], b[1]) || b[1].at - a[1].at);
    sections.push({ id: 'unread', items: unread.map(([id, notice]) => ({ kind: 'unread', key: `u:${id}`, agent: byId.get(id)!, notice })) });
  }
  if (input.ready && !q) {
    const recent = (input.recent ?? []).filter((id) => byId.has(id) && !listed.has(id)).slice(0, EMPTY_RECENT);
    sections.push({ id: 'recent', items: recent.map((id) => ({ kind: 'recent', key: `r:${id}`, agent: byId.get(id)! })) });
    recent.forEach((id) => listed.add(id));
  }
  if (!q) sections.push({ id: 'more', items: input.goTo.filter((g) => g.more).map(screen) });
  if (input.ready) {
    // Working first, then the last chat, then the most recently active; a pinned agent before an unpinned one of the same rank.
    const rank = (a: PaletteAgent) => (a.status === 'running' ? 0 : a.id === input.lastChat ? 1 : 2);
    const pin = (a: PaletteAgent) => (pinned.includes(a.id) ? 0 : 1);
    const agents = input.agents.filter((a) => !listed.has(a.id) && agentHit(a)).sort((a, b) => rank(a) - rank(b) || pin(a) - pin(b) || b.updated_at - a.updated_at);
    const max = q ? MAX_AGENTS : EMPTY_AGENTS;
    more = agents.length > max;
    sections.push({ id: 'agents', items: agents.slice(0, max).map((agent) => ({ kind: 'agent', key: `a:${agent.id}`, agent })) });
  }
  // A screen whose name matches goes before one found by a keyword.
  const viaRank = (i: PaletteItem) => (i.kind === 'screen' && i.via ? 1 : 0);
  sections.push({ id: 'screens', items: input.goTo.filter((g) => (q ? screenHit(g) : !g.more)).map(screen).sort((a, b) => viaRank(a) - viaRank(b)) });
  const anyUnread = Object.keys(input.unread).length > 0;
  const shows = (a: PaletteAction) => (anyUnread || !a.needsUnread) && (!!input.anyNeeding || !a.needsNeeding) && (!!input.agentRoute || !a.needsAgentRoute);
  const actionHit = (a: PaletteAction) => hit(a.label) || (!!q && (a.keywords ?? []).some(hit));
  sections.push({ id: 'actions', items: input.actions.filter((a) => shows(a) && actionHit(a)).map((action) => ({ kind: 'action', key: `x:${action.id}`, action })) });

  const shown = sections.filter((s) => s.items.length > 0);
  return { sections: shown, items: shown.flatMap((s) => s.items), more };
}

/** Modifier keys of a key press, as a KeyboardEvent has them. */
export interface KeyMods { ctrlKey: boolean; metaKey: boolean; altKey: boolean; shiftKey: boolean }
/**
 * `1` to `9` in the palette: the pinned agent with that number, only with an empty field, no modifier and no composition.
 * Null otherwise, and then the digit is typed as usual.
 */
export function pinnedDigit(key: string, mods: KeyMods, composing: boolean, query: string, pinned: string[]): string | null {
  if (composing || query !== '' || mods.ctrlKey || mods.metaKey || mods.altKey || mods.shiftKey || !/^[1-9]$/.test(key)) return null;
  return pinned[Number(key) - 1] ?? null;
}
