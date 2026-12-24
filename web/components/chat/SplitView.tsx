'use client';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Columns2, Plus } from 'lucide-react';
import { useHiveData } from '@/lib/store';
import { useAttention } from '@/lib/attention';
import { useSplit } from '@/lib/split';
import { addAgent, capacityOf, focusAgent, nextPane, removeAgent, tabGap, tabStop, visibleOf } from '@/lib/splitRules';
import { movePin, pruneIds } from '@/lib/pinRules';
import { attentionKind, dotState, reasonOf } from '@/lib/attentionRules';
import { LAST_CHAT } from '@/lib/lastChat';
import { writeStored } from '@/lib/hooks/usePersistentState';
import { useI18n } from '@/lib/i18n';
import type { Agent } from '@/lib/types';
import { Banner, EmptyState, useToast } from '@/components/ui';
import { SplitPane } from './SplitPane';
import { SplitStrip, type StripEntry } from './SplitStrip';
import { AgentPicker } from './AgentPicker';

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"]), summary';
const shown = (el: HTMLElement) => el.getClientRects().length > 0;

/**
 * The split view of the chat (a mode of /agents/<id>, where <id> is the active panel): as many panels as fit the width (at most 4,
 * each at least 420 px), the rest of the chosen agents as entries of the strip. Not keyed by the URL's agent, so changing the
 * active panel never mounts it again; panels sit in a fixed DOM order and are placed with CSS `order`. Rules: lib/splitRules.ts.
 */
export function SplitView({ focusId }: { focusId: string }) {
  const { t } = useI18n();
  const router = useRouter();
  const toast = useToast();
  const { agents, ready } = useHiveData();
  const { unread, visit, announce, registerPanels } = useAttention();
  const { ids, update, panes, setOn } = useSplit();

  // The area is measured, not the window: the rail, the side list (folded or not) and the terminal dock change it at runtime.
  const root = useRef<HTMLDivElement>(null);
  // Only the capacity is kept, so dragging the window's edge re-renders when a panel comes or goes, not on every pixel.
  const [cap, setCap] = useState<number | null>(null);
  useLayoutEffect(() => {
    const el = root.current; if (!el) return;
    setCap(capacityOf(el.getBoundingClientRect().width));
    const ro = new ResizeObserver(([e]) => setCap(capacityOf(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const measured = cap !== null;
  const capacity = cap ?? 1;

  const byId = useMemo(() => new Map(agents.map((a) => [a.id, a])), [agents]);
  const visible = useMemo(() => visibleOf(ids, capacity), [ids, capacity]);
  const shownIds = useMemo(() => (ready ? visible.filter((id) => byId.has(id)) : []), [ready, visible, byId]);
  const activeId = shownIds.includes(focusId) ? focusId : null;

  // The URL's agent goes into a panel by the rule of `focusAgent`, measured against the panel that was active before it.
  const prevActive = useRef<string | null>(null);
  // After removing the last panel the URL still names that agent: it must not come back by itself.
  const skipFocus = useRef<string | null>(null);
  // The URL's agent asked into the selection, until the selection holds it (so the fallback below does not undo it meanwhile).
  const placing = useRef<string | null>(null);
  const known = byId.has(focusId);
  useEffect(() => {
    if (!measured || !ready || !known) return;
    if (skipFocus.current === focusId) return;
    skipFocus.current = null;
    update((cur) => focusAgent(cur, capacity, prevActive.current, focusId));
    prevActive.current = focusId;
    placing.current = focusId;
  }, [measured, ready, known, focusId, capacity, update]);

  // Only the active agent is the "last chat" and goes into the recent ones.
  useEffect(() => { if (activeId) { writeStored(LAST_CHAT, activeId); visit(activeId); } }, [activeId, visit]);

  // What counts as seen: the agents in the visible panels (a hidden strip entry keeps collecting its notice).
  const shownKey = shownIds.join('\n');
  useEffect(() => { if (measured && ready) registerPanels(shownKey ? shownKey.split('\n') : []); }, [measured, ready, shownKey, registerPanels]);
  useEffect(() => () => registerPanels(null), [registerPanels]);

  // Making a panel active is a URL change without a page load; asked once per agent until the URL follows.
  // Stable (it reads the URL's agent from a ref), so changing the active panel does not re-render the others.
  const focusRef = useRef(focusId); focusRef.current = focusId;
  const wanted = useRef<string | null>(null);
  useEffect(() => { wanted.current = null; }, [focusId]);
  const go = useCallback((id: string) => {
    if (id === focusRef.current || id === wanted.current) return;
    wanted.current = id;
    router.replace(`/agents/${id}`, { scroll: false });
  }, [router]);

  // A new selection from the panels, the strip or the picker. When the active agent leaves the visible panels, the panel that
  // took its place (or the first one) becomes active; with none left the invitation shows and the URL's agent stays out.
  const capRef = useRef(capacity); capRef.current = capacity;
  const idsRef = useRef(ids); idsRef.current = ids;
  const commit = useCallback((fn: (cur: string[]) => string[]) => {
    const base = idsRef.current, next = fn(base);
    if (next === base) return;
    update(() => next);
    const focus = focusRef.current, vis = visibleOf(next, capRef.current);
    if (vis.includes(focus)) return;
    const was = visibleOf(base, capRef.current).indexOf(focus);
    const to = vis[Math.max(0, Math.min(was, vis.length - 1))];
    if (to) go(to); else skipFocus.current = focus;
  }, [update, go]);

  // Agents deleted (here or in another tab) leave the selection once the agents are known, said once.
  useEffect(() => {
    if (!ready) return;
    const exist = new Set(agents.map((a) => a.id));
    const gone = idsRef.current.filter((id) => !exist.has(id)).length;
    if (!gone) return;
    update((cur) => pruneIds(cur, exist, ready));
    const msg = t('split.pruned', { count: gone });
    announce(msg); toast(msg);
  }, [ready, agents, update, announce, toast, t]);
  // The URL's agent no longer exists (deleted, or a stale link), or it left the selection while it stayed in the URL (removed in
  // another tab): the first panel becomes the active one. Not while `focusAgent` is still placing it (the side list, a link).
  // Declared after the effect above, which sets `placing` in the same commit.
  const first = shownIds[0];
  useEffect(() => {
    if (!ready || !first) return;
    if (!known) { go(first); return; }
    if (!measured) return;
    if (ids.includes(focusId)) { if (placing.current === focusId) placing.current = null; return; }
    if (placing.current !== focusId && skipFocus.current !== focusId) go(first);
  }, [ready, measured, known, first, ids, focusId, go]);

  const onRemove = useCallback((id: string) => commit((cur) => removeAgent(cur, id)), [commit]);
  const onMaximize = useCallback((id: string) => { setOn(false); router.push(`/agents/${id}`); }, [setOn, router]);
  const [picking, setPicking] = useState(false);
  const openPicker = useCallback(() => setPicking(true), []);
  // From the invitation (nothing active), the agent added becomes the active panel (`commit`).
  const onAdd = useCallback((id: string) => commit((cur) => addAgent(cur, id)), [commit]);
  const onMove = useCallback((id: string, by: -1 | 1) => commit((cur) => movePin(cur, id, by)), [commit]);

  // `[` and `]` (lib/hotkeys.ts through the Shell): the previous or next visible panel, with the focus on its thread so the key
  // can be pressed again; Enter there goes to write.
  const paneRoot = useRef<HTMLDivElement>(null);
  const focusThread = (id: string) => paneRoot.current?.querySelector<HTMLElement>(`[data-pane="${CSS.escape(id)}"] .thread`)?.focus({ preventScroll: true });
  const moveRef = useRef<(by: -1 | 1) => void>(() => undefined);
  moveRef.current = (by) => {
    const to = nextPane(shownIds, activeId, by);
    if (!to) return;
    go(to); focusThread(to);
  };
  useEffect(() => {
    panes.current = { count: 0, move: (by) => moveRef.current(by) };
    return () => { panes.current = null; };
  }, [panes]);
  useEffect(() => { if (panes.current) panes.current.count = shownIds.length; }, [panes, shownIds.length]);

  // Panels sit in DOM order by id (moving a node would reset its scroll and focus), so Tab follows the visual order by hand
  // (`tabStop`): inside the panels, and when it enters them from the strip (forward) or from what follows (backward). On the
  // document, after the handlers of the controls, so a control that uses Tab itself (preventDefault) keeps it.
  const tabRef = useRef<(e: KeyboardEvent) => void>(() => undefined);
  tabRef.current = (e) => {
    const box = paneRoot.current;
    if (e.key !== 'Tab' || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || !box) return;
    const groups = [...shownIds.map((id) => box.querySelector(`[data-pane="${CSS.escape(id)}"]`)), ...box.querySelectorAll('.sp-free')];
    const stops = groups.flatMap((g, gi) => [...(g?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])].filter(shown).map((el) => ({ el, gi })));
    const order = stops.map((x) => x.el);
    const all = [...document.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => shown(el) && !el.closest('[inert]'));
    const inside = (el: HTMLElement) => box.contains(el);
    const cur = document.activeElement as HTMLElement | null;
    let to: number | 'out' | null;
    if (cur && inside(cur)) {
      const at = order.indexOf(cur), gi = groups.findIndex((g) => g?.contains(cur));
      if (at >= 0 || gi < 0) to = tabStop(order.length, at, e.shiftKey);
      else {
        // Not a stop itself (the thread, focused by `[` / `]`): its place is before the first stop that follows it, panel by panel.
        const j = stops.findIndex((x) => x.gi > gi || (x.gi === gi && !!(cur.compareDocumentPosition(x.el) & Node.DOCUMENT_POSITION_FOLLOWING)));
        to = tabGap(order.length, j < 0 ? order.length : j, e.shiftKey);
      }
    } else {
      const i = cur ? all.indexOf(cur) : -1;
      const next = i < 0 ? undefined : all[i + (e.shiftKey ? -1 : 1)];
      if (!next || !inside(next)) return;
      to = tabStop(order.length, null, e.shiftKey);
    }
    if (to === null) return;
    // Out of the panels: the first control after them (or the page's first, as the browser would wrap), or the last one before them (the strip).
    const el = to !== 'out' ? order[to]
      : e.shiftKey ? all.slice(0, all.findIndex(inside)).pop() : (all.slice(all.findLastIndex(inside) + 1)[0] ?? all[0]);
    if (el) { e.preventDefault(); el.focus(); }
  };
  useEffect(() => {
    const on = (e: KeyboardEvent) => tabRef.current(e);
    document.addEventListener('keydown', on);
    return () => document.removeEventListener('keydown', on);
  }, []);

  const stateOf = useCallback((a: Pick<Agent, 'id' | 'status'>) => {
    const kind = attentionKind(a.status, unread[a.id]);
    return a.status === 'running' ? t('status.running') : kind ? t(reasonOf(kind)) : '';
  }, [unread, t]);
  const entries = useMemo<StripEntry[]>(() => ids.flatMap((id) => {
    const a = byId.get(id);
    return a ? [{ agent: a, visible: shownIds.includes(id), dot: dotState(a.status, unread[id]), state: stateOf(a) }] : [];
  }), [ids, byId, shownIds, unread, stateOf]);
  const onPick = useCallback((id: string) => go(id), [go]);

  // Fixed DOM order, by id; `slot` is the place on screen.
  const domOrder = useMemo(() => [...shownIds].sort(), [shownIds]);
  const free = ready ? Math.max(0, capacity - shownIds.length) : 0;
  const skeletons = ready ? 0 : Math.min(ids.length, capacity);

  return (
    <section className="sp" ref={root} aria-label={t('split.toggle')}>
      {measured && (<>
        <SplitStrip entries={entries} activeId={activeId} focusId={focusId} onPick={onPick} onEdit={openPicker} />
        {capacity === 1 && <Banner kind="warn">{t('split.narrow')}</Banner>}
        {ready && ids.length === 0 ? (
          <div className="sp-empty">
            <EmptyState icon={<Columns2 size={26} />} title={t('split.empty.title')} body={t('split.empty.body')}
              action={<button type="button" className="btn primary" aria-haspopup="dialog" onClick={openPicker}>{t('split.edit')}</button>} />
          </div>
        ) : (
          <div className="sp-panes" ref={paneRoot}>
            {domOrder.map((id) => {
              const a = byId.get(id)!;
              return <SplitPane key={id} id={id} slot={shownIds.indexOf(id)} active={id === activeId} dot={dotState(a.status, unread[id])} state={stateOf(a)}
                onActivate={go} onMaximize={onMaximize} onRemove={onRemove} />;
            })}
            {Array.from({ length: skeletons }, (_, i) => <div key={`sk${i}`} className="sp-pane sp-skel" aria-hidden><div className="skel" /></div>)}
            {Array.from({ length: free }, (_, i) => (
              <div key={`free${i}`} className="sp-pane sp-free" style={{ order: shownIds.length + i }}>
                <button type="button" className="sp-slot" aria-haspopup="dialog" onClick={openPicker}><Plus size={18} aria-hidden />{t('split.addSlot')}</button>
              </div>
            ))}
            {!ready && <span className="sr-only" role="status">{t('split.loading')}</span>}
          </div>
        )}
      </>)}
      {picking && <AgentPicker ids={ids} onAdd={onAdd} onRemove={onRemove} onMove={onMove} onClose={() => setPicking(false)} />}
    </section>
  );
}
