'use client';
import { createContext, useCallback, useContext, useLayoutEffect, useMemo, useRef, useState, type MutableRefObject, type ReactNode } from 'react';
import { readStored, writeStored } from './hooks/usePersistentState';
import { EMPTY_SPLIT, SPLIT_KEY, parseSplit, type SplitState } from './splitRules';

/*
 * The split view of the chat: whether it is on and which agents are chosen, kept in this browser (`hive-am.split`) and shared
 * between tabs through the `storage` event. Mounted in the Shell, so the chat page, its header button and the palette read the
 * same state. The view itself (components/chat/SplitView.tsx) registers its panels here for `[` and `]`. Rules: lib/splitRules.ts.
 */

/** What the mounted split view offers the global keys: how many panels are visible and how to move between them. */
export interface PaneControl { count: number; move: (by: -1 | 1) => void }
interface SplitCtx {
  /** False until the saved value is read (after mounting): the chat page renders nothing before, so nothing flashes. */
  loaded: boolean;
  /** The saved choice. */
  on: boolean;
  /** The window is phone sized (760 px or less): no split view, and a saved `on` is ignored (not erased). */
  phone: boolean;
  /** The split view shows: on, and not on a phone sized window. */
  active: boolean;
  ids: string[];
  setOn: (on: boolean) => void;
  /** Turns it on from an agent's chat: with nothing chosen yet, that agent is the first one; a saved selection is kept. */
  turnOn: (agentId: string) => void;
  /** Changes the chosen agents; a function that returns the same array saves nothing. */
  update: (fn: (ids: string[]) => string[]) => void;
  /** Both at once (turning it on with the first agent), in one write. */
  set: (fn: (s: SplitState) => SplitState) => void;
  panes: MutableRefObject<PaneControl | null>;
}
const S = createContext<SplitCtx | null>(null);
export const useSplit = (): SplitCtx => { const c = useContext(S); if (!c) throw new Error('SplitProvider missing'); return c; };

const PHONE = '(max-width: 760px)';
const readSplit = (): SplitState => parseSplit(readStored<unknown>(SPLIT_KEY, null));

export function SplitProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<SplitState>(EMPTY_SPLIT);
  const cur = useRef<SplitState>(EMPTY_SPLIT);
  const [loaded, setLoaded] = useState(false);
  const [phone, setPhone] = useState(false);
  const panes = useRef<PaneControl | null>(null);

  // Stored values only after mounting, so the first render matches the server's.
  useLayoutEffect(() => {
    cur.current = readSplit(); setState(cur.current); setLoaded(true);
    const mq = window.matchMedia(PHONE);
    const onMq = () => setPhone(mq.matches);
    onMq(); mq.addEventListener('change', onMq);
    const onStorage = (e: StorageEvent) => { if (e.key === SPLIT_KEY || e.key === null) { cur.current = readSplit(); setState(cur.current); } };
    window.addEventListener('storage', onStorage);
    return () => { mq.removeEventListener('change', onMq); window.removeEventListener('storage', onStorage); };
  }, []);

  const set = useCallback((fn: (s: SplitState) => SplitState) => {
    const next = fn(cur.current);
    if (next === cur.current || (next.on === cur.current.on && next.ids === cur.current.ids)) return;
    cur.current = next; setState(next); writeStored(SPLIT_KEY, next);
  }, []);
  const setOn = useCallback((on: boolean) => set((s) => (s.on === on ? s : { ...s, on })), [set]);
  const turnOn = useCallback((agentId: string) => set((s) => ({ on: true, ids: s.ids.length ? s.ids : [agentId] })), [set]);
  const update = useCallback((fn: (ids: string[]) => string[]) => set((s) => { const ids = fn(s.ids); return ids === s.ids ? s : { ...s, ids }; }), [set]);

  const value = useMemo<SplitCtx>(() => ({
    loaded, on: state.on, phone, active: loaded && state.on && !phone, ids: state.ids, setOn, turnOn, update, set, panes,
  }), [loaded, state, phone, setOn, turnOn, update, set]);
  return <S.Provider value={value}>{children}</S.Provider>;
}
