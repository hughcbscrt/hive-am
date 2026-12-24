'use client';
import { useEffect, useReducer } from 'react';
import { api } from '@/lib/api';
import { useFinished, useHiveSelector } from '@/lib/store';
import type { Agent, SessionStats } from '@/lib/types';

/*
 * One `GET /agents/:id/stats` per agent, session and finished turn, shared by every component that shows it (the stats bar of
 * the agent page and the context meter of the chat are siblings and mount together). The cache lives in the module: one
 * entry per agent and session, holding the last result and the request in flight. A request is made when the agent finished a
 * turn since the last one (`finished[agent.id]`), or when nobody was showing that entry (a page opened again reads it fresh).
 */
interface Entry { fin: number; value: SessionStats | null; pending: Promise<void> | null; subs: Set<() => void> }
const cache = new Map<string, Entry>();

function entryOf(key: string): Entry {
  let e = cache.get(key);
  if (!e) cache.set(key, (e = { fin: -1, value: null, pending: null, subs: new Set() }));
  return e;
}

function refresh(e: Entry, url: string, fin: number) {
  e.fin = fin;
  const p: Promise<void> = api.get<SessionStats>(url)
    .then((v) => { if (e.pending === p) { e.value = v; e.subs.forEach((f) => f()); } })
    .catch(() => { if (e.pending === p) e.fin = -1; })   // the next mount or turn tries again
    .finally(() => { if (e.pending === p) e.pending = null; });
  e.pending = p;
}

/**
 * The saved totals of the agent's current session, or of `session` (an old one being read). Null until known, without a
 * session, or with `off` (nothing is asked).
 */
export function useSessionStats(agent: Pick<Agent, 'id' | 'session_id'>, session?: string | null, off = false): SessionStats | null {
  const fin = useFinished(agent.id);
  const has = !off && !!(agent.session_id || session);
  // The current session is asked without `?session=`; its id is in the key so a new conversation is not served the old totals.
  const key = `${agent.id}|${session ? `s:${session}` : `c:${agent.session_id ?? ''}`}`;
  const [, bump] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    if (!has) return;
    const e = entryOf(key);
    const stale = e.fin !== fin || (!e.pending && e.subs.size === 0);
    e.subs.add(bump);
    if (stale && !(e.pending && e.fin === fin)) refresh(e, `/agents/${agent.id}/stats${session ? `?session=${encodeURIComponent(session)}` : ''}`, fin);
    return () => { e.subs.delete(bump); };
  }, [key, has, fin]); // eslint-disable-line react-hooks/exhaustive-deps
  return has ? cache.get(key)?.value ?? null : null;
}

export interface ContextUsage { pct: number; used: number; window: number | null }

/**
 * The share of the context window in use: the live turn's gauge while it runs (it re-renders only when that number changes,
 * not on each token), else the saved session's. Null when the provider gives no percentage, or with `off`.
 */
export function useContextUsage(agent: Pick<Agent, 'id' | 'session_id'>, session?: string | null, off = false): ContextUsage | null {
  const s = useSessionStats(agent, session, off);
  const livePct = useHiveSelector((st) => (off ? undefined : st.live[agent.id]?.usage?.contextPct));
  const pct = livePct ?? s?.contextPct ?? null;
  if (pct === null || !Number.isFinite(pct)) return null;
  const window = s?.contextWindow ?? null;
  return { pct, used: livePct !== undefined && window ? Math.round((livePct / 100) * window) : s?.lastContext ?? 0, window };
}
