'use client';
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { readStored, writeStored } from './hooks/usePersistentState';
import { useHiveActions, useHiveSelector } from './store';
import { useI18n } from './i18n';
import {
  DISMISSED_KEY, NOTIFY_KEY, UNREAD_KEY, addNotice, dismiss as hide, isSeen, markAll as clearAll, markRead as dropOne, needing as needingOf, parseDismissed, parseUnread, pruneDismissed, pruneUnread, seenIds, shouldPrune, shouldRecord, tabTitle,
  type Dismissed, type Needing, type Unread,
} from './attentionRules';
import { MAX_PINNED, MAX_RECENT, PINNED_KEY, RECENT_KEY, movePin as shiftPin, parseIds, pruneIds, pushRecent, togglePin as flipPin } from './pinRules';

/*
 * Unread notices: what finished while you were looking elsewhere. Kept per agent in this browser (`hive-am.unread`), shared
 * between tabs through the `storage` event. It reads the store with narrow selectors only (never `live`), so a streamed token
 * re-renders nothing here. Rules in lib/attentionRules.ts. It also keeps the pinned and recent agents (lib/pinRules.ts), which
 * the side list, the chat header and the palette share.
 */

export type NotifyState = 'unsupported' | 'default' | 'granted' | 'denied';
interface AttnCtx {
  unread: Unread;
  /** The agents that need you, the most urgent first (`needing` in lib/attentionRules.ts): what `Ctrl/⌘ .` walks. */
  needing: Needing[];
  /** Agents hidden from the Board (and `Ctrl/⌘ .`) until their `updated_at` changes; `dismiss` hides one at its current value. */
  dismissed: Dismissed; dismiss: (id: string, updatedAt: number) => void;
  markRead: (id: string) => void;
  markAll: () => void;
  /** Browser notifications: the saved choice and what the browser allows. */
  notify: boolean; notifyState: NotifyState; setNotify: (on: boolean) => Promise<void>;
  /** Says something through the polite live region (at most one message every 2 s). */
  announce: (text: string) => void;
  /** Pinned agent ids (at most 9, the position is the key in the palette) and the last chats opened, the newest first. */
  pinned: string[]; togglePin: (id: string) => void; movePin: (id: string, by: -1 | 1) => void;
  recent: string[]; visit: (id: string) => void;
  /** The split view says which agents are in its visible panels (null when it leaves): they count as seen instead of the route's. */
  registerPanels: (ids: string[] | null) => void;
}
interface PanelCtx { open: boolean; openActivity: () => void; closeActivity: () => void; toggleActivity: () => void }
const A = createContext<AttnCtx | null>(null);
const P = createContext<PanelCtx | null>(null);

export const useAttention = (): AttnCtx => { const c = useContext(A); if (!c) throw new Error('AttentionProvider missing'); return c; };
export const useActivityPanel = (): PanelCtx => { const c = useContext(P); if (!c) throw new Error('AttentionProvider missing'); return c; };

const ANNOUNCE_GAP = 2000;
const viewedAgent = (path: string | null) => /^\/agents\/([^/]+)/.exec(path ?? '')?.[1] ?? null;

const readUnread = (): Unread => parseUnread(readStored<unknown>(UNREAD_KEY, {}));
/** Dismissed agents (written by the Board). */
const readDismissed = (): Dismissed => parseDismissed(readStored<unknown>(DISMISSED_KEY, {}));
const readPinned = () => parseIds(readStored<unknown>(PINNED_KEY, []), MAX_PINNED);
const readRecent = () => parseIds(readStored<unknown>(RECENT_KEY, []), MAX_RECENT);

/** A list of ids kept in localStorage: the state, a ref with the current value and a setter that saves only real changes. */
function useStoredIds(key: string) {
  const [ids, setIds] = useState<string[]>([]);
  const cur = useRef<string[]>([]);
  const update = useCallback((fn: (v: string[]) => string[]) => {
    const next = fn(cur.current);
    if (next === cur.current) return;
    cur.current = next; setIds(next); writeStored(key, next);
  }, [key]);
  const load = useCallback((v: string[]) => { cur.current = v; setIds(v); }, []);
  return { ids, update, load };
}

function notifyState(): NotifyState {
  if (typeof Notification === 'undefined' || !window.isSecureContext) return 'unsupported';
  return Notification.permission === 'default' ? 'default' : Notification.permission;
}

export function AttentionProvider({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const path = usePathname();
  const router = useRouter();
  const { agent, onTurnEnd } = useHiveActions();
  const agents = useHiveSelector((s) => s.agents);
  const ready = useHiveSelector((s) => s.ready);

  const [unread, setUnread] = useState<Unread>({});
  const cur = useRef<Unread>({});
  const [loaded, setLoaded] = useState(false);
  const [dismissed, setDismissed] = useState<Dismissed>({});
  const curDismissed = useRef<Dismissed>({});
  const updateDismissed = useCallback((fn: (d: Dismissed) => Dismissed) => {
    const next = fn(curDismissed.current);
    if (next === curDismissed.current) return;
    curDismissed.current = next; setDismissed(next); writeStored(DISMISSED_KEY, next);
  }, []);
  const loadDismissed = useCallback(() => { curDismissed.current = readDismissed(); setDismissed(curDismissed.current); }, []);
  const pins = useStoredIds(PINNED_KEY), recents = useStoredIds(RECENT_KEY);
  const { load: loadPins, update: updatePins } = pins, { load: loadRecent, update: updateRecent } = recents;
  const [notifyOn, setNotifyOn] = useState(false);
  const [perm, setPerm] = useState<NotifyState>('unsupported');
  const update = useCallback((fn: (u: Unread) => Unread) => {
    const next = fn(cur.current);
    if (next === cur.current) return;
    cur.current = next; setUnread(next); writeStored(UNREAD_KEY, next);
  }, []);

  // Stored values only after mounting, so the first render matches the server's.
  useLayoutEffect(() => {
    cur.current = readUnread(); setUnread(cur.current);
    loadDismissed(); loadPins(readPinned()); loadRecent(readRecent());
    setNotifyOn(readStored<boolean>(NOTIFY_KEY, false) === true); setPerm(notifyState());
    setLoaded(true);
    const onStorage = (e: StorageEvent) => {
      if (e.key === UNREAD_KEY || e.key === null) { cur.current = readUnread(); setUnread(cur.current); }
      if (e.key === DISMISSED_KEY || e.key === null) loadDismissed();
      if (e.key === PINNED_KEY || e.key === null) loadPins(readPinned());
      if (e.key === RECENT_KEY || e.key === null) loadRecent(readRecent());
      if (e.key === NOTIFY_KEY || e.key === null) setNotifyOn(readStored<boolean>(NOTIFY_KEY, false) === true);
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [loadPins, loadRecent, loadDismissed]);

  // What "seen" means: the agent is on screen (the route's chat, or a visible panel of the split view) and the tab is visible.
  // Kept in refs for the turn listener.
  const [visible, setVisible] = useState(true);
  const [panels, setPanels] = useState<string[] | null>(null);
  const registerPanels = useCallback((ids: string[] | null) => setPanels((p) => (p === ids || (p && ids && p.join('\n') === ids.join('\n')) ? p : ids)), []);
  const visibleRef = useRef(true), seenRef = useRef<string[]>([]);
  useEffect(() => {
    const read = () => { visibleRef.current = document.visibilityState === 'visible'; setVisible(visibleRef.current); };
    read();
    document.addEventListener('visibilitychange', read);
    return () => document.removeEventListener('visibilitychange', read);
  }, []);
  const seen = useMemo(() => seenIds(viewedAgent(path), panels), [path, panels]);
  seenRef.current = seen;
  useEffect(() => {
    if (!loaded || !visible) return;
    for (const id of seen) if (unread[id]) update((u) => dropOne(u, id));
  }, [loaded, visible, seen, unread, update]);

  // Prune once the agents are known (an empty list while loading would drop everything).
  useEffect(() => {
    if (!loaded || !shouldPrune(ready)) return;
    const ids = new Set(agents.map((a) => a.id));
    update((u) => pruneUnread(u, ids));
    updatePins((p) => pruneIds(p, ids, ready)); updateRecent((r) => pruneIds(r, ids, ready));
    updateDismissed((d) => pruneDismissed(d, agents, ready));
  }, [loaded, ready, agents, update, updatePins, updateRecent, updateDismissed]);
  const needing = useMemo(() => needingOf(agents, unread, dismissed), [agents, unread, dismissed]);
  const togglePin = useCallback((id: string) => updatePins((p) => flipPin(p, id)), [updatePins]);
  const movePin = useCallback((id: string, by: -1 | 1) => updatePins((p) => shiftPin(p, id, by)), [updatePins]);
  const dismiss = useCallback((id: string, updatedAt: number) => updateDismissed((d) => hide(d, id, updatedAt)), [updateDismissed]);
  const visit = useCallback((id: string) => updateRecent((r) => pushRecent(r, id)), [updateRecent]);

  // The live region: a message replaces the pending one, and none is said sooner than 2 s after the previous.
  const [said, setSaid] = useState('');
  const sayTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const lastSaid = useRef(0);
  const announce = useCallback((text: string) => {
    clearTimeout(sayTimer.current); setSaid('');
    const wait = Math.max(0, lastSaid.current + ANNOUNCE_GAP - Date.now());
    sayTimer.current = setTimeout(() => { lastSaid.current = Date.now(); setSaid(text); }, wait);
  }, []);
  useEffect(() => () => clearTimeout(sayTimer.current), []);

  const notifyRef = useRef(false);
  notifyRef.current = notifyOn && perm === 'granted';
  // Permission is asked only here, when the person switches it on.
  const setNotify = useCallback(async (on: boolean) => {
    if (!on) { setNotifyOn(false); writeStored(NOTIFY_KEY, false); return; }
    let p = notifyState();
    if (p === 'default') { try { await Notification.requestPermission(); } catch { /* old browsers: the callback form, or nothing */ } p = notifyState(); }
    setPerm(p);
    const granted = p === 'granted';
    setNotifyOn(granted); writeStored(NOTIFY_KEY, granted);
  }, []);

  const tRef = useRef(t); tRef.current = t;
  useEffect(() => onTurnEnd((end) => {
    if (!shouldRecord(end, isSeen(end.agentId, seenRef.current, visibleRef.current))) return;
    update((u) => addNotice(u, end));
    const name = agent(end.agentId)?.name ?? '';
    const tr = tRef.current;
    if (visibleRef.current) announce(tr(end.kind === 'error' ? 'attn.announce.error' : 'attn.announce.done', { name }));
    if (notifyRef.current && (document.hidden || !document.hasFocus())) {
      try {
        const n = new Notification(name, { body: [tr(end.kind === 'error' ? 'status.error' : end.ask ? 'attn.state.asks' : 'attn.state.done'), end.snippet].filter(Boolean).join('\n'), tag: end.agentId, silent: true });
        n.onclick = () => { window.focus(); router.push(`/agents/${end.agentId}`); n.close(); };
      } catch { /* a browser that only allows notifications from a service worker */ }
    }
  }), [onTurnEnd, update, agent, announce, router]);

  // The tab title counts the agents with a notice. Next may set the title again on navigation: put ours back.
  const count = Object.keys(unread).length;
  const want = useRef('hive-am');
  useEffect(() => { want.current = tabTitle(count); if (document.title !== want.current) document.title = want.current; }, [count, path]);
  useEffect(() => {
    const mo = new MutationObserver(() => { if (document.title !== want.current) document.title = want.current; });
    mo.observe(document.head, { childList: true, subtree: true, characterData: true });
    return () => mo.disconnect();
  }, []);

  const [open, setOpen] = useState(false);
  const panel = useMemo<PanelCtx>(() => ({ open, openActivity: () => setOpen(true), closeActivity: () => setOpen(false), toggleActivity: () => setOpen((o) => !o) }), [open]);

  const value = useMemo<AttnCtx>(() => ({
    unread, needing, dismissed, dismiss,
    markRead: (id) => update((u) => dropOne(u, id)), markAll: () => update(clearAll),
    notify: notifyOn && perm === 'granted', notifyState: perm, setNotify, announce,
    pinned: pins.ids, togglePin, movePin, recent: recents.ids, visit, registerPanels,
  }), [unread, needing, dismissed, dismiss, update, notifyOn, perm, setNotify, announce, pins.ids, togglePin, movePin, recents.ids, visit, registerPanels]);

  return (
    <A.Provider value={value}>
      <P.Provider value={panel}>
        {children}
        <div className="sr-only" role="status" aria-live="polite" data-live>{said}</div>
      </P.Provider>
    </A.Provider>
  );
}
