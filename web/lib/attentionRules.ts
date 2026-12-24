import type { MessageKey } from './i18n/en';
import type { Agent, Block, Dispatch } from './types';

/*
 * The rules behind the unread notices and the one-line status of an agent, with no React, DOM or `@/` imports,
 * so `server/scripts/test-web-attention.ts` runs them as they are. The provider (lib/attention.tsx) keeps the state.
 */

export type NoticeKind = 'done' | 'error';
/**
 * What a finished turn leaves behind for an agent you were not looking at. One per agent: a newer one replaces it.
 * `ask` (only on `done`, and only present when true) says the turn seems to end with a question for you (`askedQuestion`).
 */
export interface Notice { kind: NoticeKind; at: number; snippet: string; ask?: true }
export type Unread = Record<string, Notice>;
export interface TurnEnd { agentId: string; kind: NoticeKind; source: 'user' | 'dispatch'; at: number; snippet: string; ask?: true }
/** The part of a streamed turn these rules read (`LiveTurn` in lib/store.tsx fits it). */
export interface TurnLike { source: 'user' | 'dispatch'; blocks: Block[]; error?: string }
export type Translate = (key: MessageKey, params?: Record<string, string | number>) => string;

export const UNREAD_KEY = 'hive-am.unread';
export const NOTIFY_KEY = 'hive-am.notify';
export const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
export const MAX_NOTICES = 100;
export const SNIPPET_MAX = 140;

/** Whitespace (line breaks included) collapsed to single spaces, then cut to `max` code points with `…` as the last one. */
export function oneLine(s: string, max = Infinity): string {
  const flat = s.replace(/\s+/g, ' ').trim();
  const chars = Array.from(flat);
  return chars.length > max ? chars.slice(0, max - 1).join('') + '…' : flat;
}

/** The excerpt of a finished turn: the error when it failed with one, else its last text block. Empty when there is none. */
export function snippetOf(blocks: Block[], error?: string): string {
  if (error) return oneLine(error, SNIPPET_MAX);
  for (let i = blocks.length - 1; i >= 0; i--) {
    const b = blocks[i];
    if (b.type === 'text') return oneLine(b.text, SNIPPET_MAX);
  }
  return '';
}

// Closing characters a question may carry after its `?`: brackets, quotes, Markdown emphasis and emoji.
const TRAILING = /[\s)\]"'`“”‘’«»*_\p{Extended_Pictographic}\u{FE0F}\u{200D}\u{1F3FB}-\u{1F3FF}]+$/u;
/** Lower case and letters only, with an `mcp__<server>__` prefix dropped (as components/chat/ToolCall.tsx reads tool names). */
const toolName = (name: string): string => (/^mcp__.+?__(.+)$/.exec(name)?.[1] ?? name).toLowerCase().replace(/[^a-z]/g, '');

// A Markdown fence line (``` or ~~~, up to three spaces in), opening or closing a code block.
const FENCE = /^ {0,3}(`{3,}|~{3,})/;
/** Whether the text ends with a code block, closed or still open: its last paragraph is code, not a question to you. */
function endsWithCode(text: string): boolean {
  const lines = text.trimEnd().split('\n');
  let open = false;
  for (const l of lines) if (FENCE.test(l)) open = !open;
  return open || FENCE.test(lines[lines.length - 1]);
}

/**
 * Whether a turn seems to end by asking you something: its last block is an `AskUserQuestion` call, or the last paragraph
 * of its last text block ends with a question mark (a code block there does not count, whatever its last line says).
 * A guess (an "Anything else?" counts), so it is always worded "seems to".
 */
export function askedQuestion(blocks: Block[]): boolean {
  const last = blocks[blocks.length - 1];
  if (last?.type === 'tool' && toolName(last.name) === 'askuserquestion') return true;
  for (let i = blocks.length - 1; i >= 0; i--) {
    const b = blocks[i];
    if (b.type !== 'text') continue;
    if (endsWithCode(b.text)) return false;
    const para = b.text.trim().split(/\n\s*\n/).pop() ?? '';
    return /[?？]$/.test(para.replace(TRAILING, ''));
  }
  return false;
}

/**
 * A status change that ends a streamed turn (the same condition that bumps `finished` in the store), or null.
 * `silent` is the store's `clearLive`: dismissing an error banner is not the end of a turn.
 */
export function turnEnd(agentId: string, prev: TurnLike | undefined, status: Agent['status'], silent = false, now = Date.now()): TurnEnd | null {
  if (status === 'running' || !prev || silent) return null;
  const kind: NoticeKind = status === 'error' ? 'error' : 'done';
  const end: TurnEnd = { agentId, kind, source: prev.source, at: now, snippet: snippetOf(prev.blocks, kind === 'error' ? prev.error : undefined) };
  if (kind === 'done' && askedQuestion(prev.blocks)) end.ask = true;
  return end;
}

/** False when you are looking at the agent, and when a delegated turn ended well (its orchestrator tells you instead). */
export const shouldRecord = (end: TurnEnd, seen: boolean): boolean => !seen && !(end.kind === 'done' && end.source === 'dispatch');

/**
 * The agents on screen: the ones in the visible panels while the split view registered them (`panels`, even empty), otherwise
 * the agent of the route (`/agents/<id>`), as before the split view.
 */
export const seenIds = (routeAgent: string | null, panels: string[] | null): string[] => (panels ? panels : routeAgent ? [routeAgent] : []);
/** An agent counts as seen when it is on screen and the tab is visible. */
export const isSeen = (id: string, seen: string[], tabVisible: boolean): boolean => tabVisible && seen.includes(id);

export const addNotice = (unread: Unread, end: TurnEnd): Unread =>
  ({ ...unread, [end.agentId]: { kind: end.kind, at: end.at, snippet: end.snippet, ...(end.ask === true && end.kind === 'done' ? { ask: true as const } : {}) } });

/** Whatever was stored, only the well-formed notices (an old or hand-edited value must not break the rail). `ask` stays only when exactly true. */
export function parseUnread(raw: unknown): Unread {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Unread = {};
  for (const [id, n] of Object.entries(raw as Record<string, Partial<Notice> | null>)) {
    if (!n || typeof n !== 'object' || (n.kind !== 'done' && n.kind !== 'error') || typeof n.at !== 'number') continue;
    out[id] = { kind: n.kind, at: n.at, snippet: typeof n.snippet === 'string' ? n.snippet : '', ...(n.ask === true && n.kind === 'done' ? { ask: true as const } : {}) };
  }
  return out;
}

/** Pruning only runs once the agents loaded: before that the empty list would drop every notice. */
export const shouldPrune = (ready: boolean): boolean => ready;

/** Drops notices of agents that no longer exist and older than 7 days, and keeps the 100 most recent. Same object when nothing changes. */
export function pruneUnread(unread: Unread, agentIds: ReadonlySet<string>, now = Date.now()): Unread {
  const kept = Object.entries(unread).filter(([id, n]) => agentIds.has(id) && now - n.at <= MAX_AGE_MS).sort((a, b) => b[1].at - a[1].at).slice(0, MAX_NOTICES);
  if (kept.length === Object.keys(unread).length) return unread;
  return Object.fromEntries(kept);
}

export function markRead(unread: Unread, id: string): Unread {
  if (!(id in unread)) return unread;
  const next = { ...unread }; delete next[id];
  return next;
}
export const markAll = (): Unread => ({});

/** Notices with their agent id, the most recent first. */
export const orderedNotices = (unread: Unread): (Notice & { id: string })[] => Object.entries(unread).map(([id, n]) => ({ id, ...n })).sort((a, b) => b.at - a.at);

const countText = (count: number) => (count > 99 ? '99+' : String(count));

/** The Activity badge: the number of agents with a notice, red when one of them failed. No badge (`tone: null`) at 0. */
export function badgeOf(unread: Unread): { count: number; text: string; tone: 'err' | 'ok' | null } {
  const all = Object.values(unread);
  return { count: all.length, text: countText(all.length), tone: !all.length ? null : all.some((n) => n.kind === 'error') ? 'err' : 'ok' };
}

export const tabTitle = (count: number): string => (count > 0 ? `(${countText(count)}) hive-am` : 'hive-am');

export type DotState = 'running' | 'err' | 'ask' | 'unread' | null;
/** The dot on an agent's avatar: working beats failed, which beats seems to ask you something, which beats finished unread. */
export function dotState(status: Agent['status'], notice?: Notice): DotState {
  if (status === 'running') return 'running';
  if (status === 'error' || notice?.kind === 'error') return 'err';
  if (notice?.kind === 'done' && status === 'idle') return notice.ask ? 'ask' : 'unread';
  return null;
}

/** Why an agent needs you, the most urgent first: it failed, it seems to ask you something, it finished unread. */
export type AttentionKind = 'failed' | 'asks' | 'done';
export const ATTENTION_ORDER: AttentionKind[] = ['failed', 'asks', 'done'];
export const attentionRank = (kind: AttentionKind): number => ATTENTION_ORDER.indexOf(kind);
/** The words of each reason (the same in the palette, the side list and the Activity panel). */
const REASON: Record<AttentionKind, MessageKey> = { failed: 'attn.state.failed', asks: 'attn.state.asks', done: 'attn.state.doneUnread' };
export const reasonOf = (kind: AttentionKind): MessageKey => REASON[kind];

/** Why the agent needs you, or null when it does not (a running agent never does). Same priority as `dotState`. */
export function attentionKind(status: Agent['status'], notice?: Notice): AttentionKind | null {
  const d = dotState(status, notice);
  return d === 'err' ? 'failed' : d === 'ask' ? 'asks' : d === 'unread' ? 'done' : null;
}

/** Agents hidden by hand while their error is old: id to the `updated_at` they had then (`hive-am.board.dismissed`). */
export type Dismissed = Record<string, number>;
export const DISMISSED_KEY = 'hive-am.board.dismissed';
export interface Needing { id: string; kind: AttentionKind; at: number }
/** Whatever was stored, only ids with a number. */
export function parseDismissed(raw: unknown): Dismissed {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  return Object.fromEntries(Object.entries(raw).filter(([, v]) => typeof v === 'number')) as Dismissed;
}
/** Hides an agent until its `updated_at` changes (any new turn changes it). */
export const dismiss = (dismissed: Dismissed, id: string, updatedAt: number): Dismissed => ({ ...dismissed, [id]: updatedAt });
/** Drops agents that no longer exist or changed since (their entry no longer hides anything). Only when `ready`; same object when nothing changes. */
export function pruneDismissed(dismissed: Dismissed, agents: Pick<Agent, 'id' | 'updated_at'>[], ready: boolean): Dismissed {
  if (!ready) return dismissed;
  const at = new Map(agents.map((a) => [a.id, a.updated_at]));
  const kept = Object.entries(dismissed).filter(([id, v]) => at.get(id) === v);
  return kept.length === Object.keys(dismissed).length ? dismissed : Object.fromEntries(kept);
}

/**
 * The agents that need you: failed, then asks, then done; the most recent first inside each (the notice's time, or
 * `updated_at` for an agent in error with no notice). An agent dismissed at its current `updated_at` is left out.
 */
export function needing(agents: Pick<Agent, 'id' | 'status' | 'updated_at'>[], unread: Unread, dismissed: Dismissed = {}): Needing[] {
  const out: Needing[] = [];
  for (const a of agents) {
    const notice = unread[a.id], kind = attentionKind(a.status, notice);
    if (!kind || dismissed[a.id] === a.updated_at) continue;
    out.push({ id: a.id, kind, at: notice?.at ?? a.updated_at });
  }
  return out.sort((x, y) => attentionRank(x.kind) - attentionRank(y.kind) || y.at - x.at);
}

/**
 * Where `Ctrl/⌘ .` goes: the entry after the agent you are on (wrapping around), the first one when you are on none of
 * them, and null when there is nobody else. `before` is the list as it was at the previous jump (the caller keeps it in
 * memory): opening an agent clears its notice and takes it out of `list`, so when you are on such an agent the walk goes on
 * from its old place, to the next agent of `before` that still needs you, instead of starting over from the first.
 */
export function nextNeeding(list: { id: string }[], currentId: string | null, before: string[] = []): string | null {
  const at = currentId ? list.findIndex((n) => n.id === currentId) : -1;
  if (at >= 0) return list.length > 1 ? list[(at + 1) % list.length].id : null;
  const was = currentId ? before.indexOf(currentId) : -1;
  if (was >= 0) {
    const still = new Set(list.map((n) => n.id));
    for (let i = 1; i < before.length; i++) {
      const id = before[(was + i) % before.length];
      if (still.has(id)) return id;
    }
  }
  return list[0]?.id ?? null;
}

/** Delegations an agent started that have not finished, the oldest first. */
export const openDelegations = (dispatches: Dispatch[], agentId: string): Dispatch[] =>
  dispatches.filter((d) => d.from_id === agentId && (d.status === 'queued' || d.status === 'running')).sort((a, b) => a.created_at - b.created_at);

export interface StatusInput {
  agent: Pick<Agent, 'id' | 'status' | 'description'>;
  dispatches: Dispatch[];
  /** Name of an agent by id; undefined when it no longer exists. */
  nameOf: (id: string) => string | undefined;
  /** What `activity()` (lib/activity.ts) says about its live turn, already computed. */
  activity: string | null;
  notice?: Notice;
}
export type StatusKind = 'deleg' | 'live' | 'done' | 'error' | 'desc';

/** The one line under an agent's name: its open delegations, else what it is doing (only while it runs: a live turn kept after an error is over), else its unread result, its error or its description. */
export function statusLine({ agent, dispatches, nameOf, activity, notice }: StatusInput, t: Translate): { kind: StatusKind; text: string } {
  const open = openDelegations(dispatches, agent.id).filter((d) => nameOf(d.to_id) !== undefined);
  if (open.length === 1) {
    const d = open[0];
    const line = t('attn.delegated', { count: 1, to: nameOf(d.to_id)!, task: oneLine(d.task) });
    return { kind: 'deleg', text: d.status === 'queued' ? `${line} (${t('attn.queuedTag')})` : line };
  }
  if (open.length > 1) {
    const names = [...new Set(open.map((d) => nameOf(d.to_id)!))].join(', ');
    return { kind: 'deleg', text: t('attn.delegated', { count: open.length, names }) };
  }
  if (activity && agent.status === 'running') return { kind: 'live', text: activity };
  if (notice?.kind === 'done') return { kind: 'done', text: notice.snippet ? t('attn.line.done', { text: notice.snippet }) : t('attn.state.done') };
  if (agent.status === 'error') return { kind: 'error', text: t('status.error') };
  return { kind: 'desc', text: agent.description || t('switcher.noDescription') };
}
