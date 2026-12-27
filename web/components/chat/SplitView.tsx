'use client';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { useRouter } from 'next/navigation';
import { Columns2 } from 'lucide-react';
import { useHiveData } from '@/lib/store';
import { useAttention } from '@/lib/attention';
import { useSplit } from '@/lib/split';
import {
  MIN_H, MIN_W, afterRemove, focusAgent, insertBeside, layout, leaves, minSize, neighbor, nextPane, removeLeaf, swapLeaves, tabGap, tabStop,
  type Dir, type Rect, type Side, type Tree,
} from '@/lib/splitRules';
import { attentionKind, dotState, reasonOf } from '@/lib/attentionRules';
import { LAST_CHAT } from '@/lib/lastChat';
import { writeStored } from '@/lib/hooks/usePersistentState';
import { useI18n } from '@/lib/i18n';
import type { Agent } from '@/lib/types';
import { EmptyState, useToast } from '@/components/ui';
import { SplitPane } from './SplitPane';
import { SplitStrip, type StripEntry } from './SplitStrip';
import { AgentPicker } from './AgentPicker';

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"]), summary';
const shown = (el: HTMLElement) => el.getClientRects().length > 0;
const place = (r: Rect): CSSProperties => ({ left: `${r.x * 100}%`, top: `${r.y * 100}%`, width: `${r.w * 100}%`, height: `${r.h * 100}%` });
/** Runs `fn` with what `find` returns as soon as it exists (a panel or its chat may render a frame later), for about a second. */
function whenThere<T>(find: () => T | null | undefined, fn: (el: T) => void) {
  let n = 0;
  const tick = () => { const el = find(); if (el) fn(el); else if (++n < 60) requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
}

/**
 * The split view of the chat (a mode of /agents/<id>, where <id> is the active panel) as a tiling: a tree of rows and columns
 * whose children share the space in equal parts, always filling the area; below 360 x 320 px a panel the area scrolls. The
 * panels are a flat list keyed by agent id in a fixed DOM order (by id), each placed by its rectangle, and the tree is never
 * rendered as nested elements: adding, removing, swapping or collapsing only moves rectangles, so no chat is mounted again.
 * A chat mounts once its panel comes within one area of the visible zone and stays. Rules: lib/splitRules.ts.
 */
export function SplitView({ focusId }: { focusId: string }) {
  const { t } = useI18n();
  const router = useRouter();
  const toast = useToast();
  const { agents, ready } = useHiveData();
  const { unread, visit, announce, registerPanels } = useAttention();
  const { tree, mutate, panes, setOn } = useSplit();

  const byId = useMemo(() => new Map(agents.map((a) => [a.id, a])), [agents]);
  const byIdRef = useRef(byId); byIdRef.current = byId;
  const nameOf = useCallback((id: string) => byIdRef.current.get(id)?.name ?? id, []);
  const order = useMemo(() => leaves(tree), [tree]);
  const rects = useMemo(() => layout(tree), [tree]);
  // The panels shown, in reading order (none before the agents are known: their place shows a skeleton meanwhile).
  const shownIds = useMemo(() => (ready ? order.filter((id) => byId.has(id)) : []), [ready, order, byId]);
  const known = byId.has(focusId);
  const inTree = order.includes(focusId);
  const activeId = known && inTree ? focusId : null;

  // A change of the tree, with the tree it started from (read at the moment of the change, so two in a row do not race).
  const change = useCallback((fn: (cur: Tree) => Tree) => {
    const r = { base: null as Tree, next: null as Tree };
    mutate((cur) => { r.base = cur; r.next = fn(cur); return r.next; });
    return r;
  }, [mutate]);

  // The area is measured only for the panel's effective minimum (never more than the area itself, so one panel fills a narrow
  // one); kept as two numbers, so resizing re-renders only when one of them changes.
  const paneRoot = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLElement>(null);
  const hasArea = !(ready && !tree);
  const [eff, setEff] = useState<[number, number]>([MIN_W, MIN_H]);
  useLayoutEffect(() => {
    const el = paneRoot.current; if (!el) return;
    const apply = (w: number, h: number) => setEff((cur) => {
      const next: [number, number] = [Math.min(MIN_W, Math.floor(w)), Math.min(MIN_H, Math.floor(h))];
      return next[0] === cur[0] && next[1] === cur[1] ? cur : next;
    });
    apply(el.clientWidth, el.clientHeight);
    const ro = new ResizeObserver(([e]) => apply(e.contentRect.width, e.contentRect.height));
    ro.observe(el);
    return () => ro.disconnect();
  }, [hasArea]);
  const [needW, needH] = useMemo(() => minSize(tree, eff[0], eff[1]), [tree, eff]);

  const paneEl = useCallback((id: string) => paneRoot.current?.querySelector<HTMLElement>(`[data-pane="${CSS.escape(id)}"]`) ?? null, []);
  /** Scrolls the area to a panel (only as much as needed; smooth unless the person asked for reduced motion). */
  const reveal = useCallback((id: string) => whenThere(() => paneEl(id), (el) => el.scrollIntoView({
    block: 'nearest', inline: 'nearest', behavior: window.matchMedia('(prefers-reduced-motion: no-preference)').matches ? 'smooth' : 'auto',
  })), [paneEl]);
  const focusIn = useCallback((id: string, selector: string) => whenThere(() => paneEl(id)?.querySelector<HTMLElement>(selector), (el) => el.focus({ preventScroll: true })), [paneEl]);

  // Chats mount when their panel comes near the visible zone and then stay (until the panel leaves the tree).
  const [mounted, setMounted] = useState<ReadonlySet<string>>(() => new Set());
  const mount = useCallback((ids: string[]) => setMounted((cur) => (ids.every((id) => cur.has(id)) ? cur : new Set([...cur, ...ids]))), []);
  useEffect(() => setMounted((cur) => ([...cur].every((id) => order.includes(id)) ? cur : new Set([...cur].filter((id) => order.includes(id))))), [order]);
  // Half of a panel or more inside the visible area counts as seen (notices, and the strip's solid entries).
  const [seen, setSeen] = useState<ReadonlySet<string>>(() => new Set());
  const domOrder = useMemo(() => [...shownIds].sort(), [shownIds]);
  const domKey = domOrder.join('\n');
  useEffect(() => {
    const box = paneRoot.current; if (!box || !domKey) return;
    const idOf = (e: IntersectionObserverEntry) => (e.target as HTMLElement).dataset.pane ?? '';
    const near = new IntersectionObserver((es) => { const ids = es.filter((e) => e.isIntersecting).map(idOf); if (ids.length) mount(ids); }, { root: box, rootMargin: '100%' });
    const half = new IntersectionObserver((es) => setSeen((cur) => {
      let next = cur;
      for (const e of es) {
        const id = idOf(e), on = e.isIntersecting && e.intersectionRatio >= 0.499;
        if (on === cur.has(id)) continue;
        if (next === cur) next = new Set(cur);
        if (on) (next as Set<string>).add(id); else (next as Set<string>).delete(id);
      }
      return next;
    }), { root: box, threshold: [0, 0.5, 1] });
    for (const el of box.querySelectorAll<HTMLElement>('[data-pane]')) { near.observe(el); half.observe(el); }
    return () => { near.disconnect(); half.disconnect(); };
  }, [domKey, mount]);
  const seenKey = shownIds.filter((id) => seen.has(id)).join('\n');
  useEffect(() => { if (ready) registerPanels(seenKey ? seenKey.split('\n') : []); }, [ready, seenKey, registerPanels]);
  useEffect(() => () => registerPanels(null), [registerPanels]);

  // Making a panel active is a URL change without a page load; asked once per agent until the URL follows. Stable (it reads the
  // URL's agent from a ref), so changing the active panel does not re-render the others. `own` marks a change made here, which
  // already took care of scrolling; one from outside (the side list, a link) scrolls to the panel.
  const focusRef = useRef(focusId); focusRef.current = focusId;
  const wanted = useRef<string | null>(null);
  const own = useRef<string | null>(null);
  useEffect(() => { wanted.current = null; }, [focusId]);
  const go = useCallback((id: string) => {
    if (id === focusRef.current || id === wanted.current) return;
    wanted.current = id; own.current = id;
    router.replace(`/agents/${id}`, { scroll: false });
  }, [router]);

  // The URL's agent goes into the view by the rule of `focusAgent`, against the panel that was active before it: in the tree it
  // only becomes active; out of it, it takes the active panel's place (said to screen readers; the replaced one is not lost).
  const prevActive = useRef<string | null>(null);
  // After removing the last panel the URL still names that agent: it must not come back by itself.
  const skipFocus = useRef<string | null>(null);
  // The URL's agent asked into the tree, until the tree holds it (so the fallback below does not undo it meanwhile).
  const placing = useRef<string | null>(null);
  useEffect(() => {
    if (!ready || !known) return;
    if (skipFocus.current === focusId) return;
    skipFocus.current = null;
    const mine = own.current === focusId; own.current = null;
    const { base, next } = change((cur) => focusAgent(cur, prevActive.current, focusId));
    prevActive.current = focusId;
    if (next === base) { if (!mine) reveal(focusId); return; }
    placing.current = focusId;
    const old = leaves(base).find((id) => !leaves(next).includes(id));
    if (old) announce(t('split.replaced', { name: nameOf(focusId), old: nameOf(old) }));
  }, [ready, known, focusId, change, reveal, announce, nameOf, t]);

  // Only the active agent is the "last chat" and goes into the recent ones.
  useEffect(() => { if (activeId) { writeStored(LAST_CHAT, activeId); visit(activeId); } }, [activeId, visit]);

  // Agents deleted (here or in another tab) leave the tree once the agents are known, said once.
  useEffect(() => {
    if (!ready) return;
    const exist = new Set(agents.map((a) => a.id));
    const { base, next } = change((cur) => leaves(cur).filter((id) => !exist.has(id)).reduce<Tree>(removeLeaf, cur));
    const gone = leaves(base).length - leaves(next).length;
    if (!gone) return;
    const msg = t('split.pruned', { count: gone });
    announce(msg); toast(msg);
  }, [ready, agents, change, announce, toast, t]);
  // The URL's agent no longer exists (deleted, or a stale link), or it left the tree while it stayed in the URL (removed in
  // another tab): the first panel becomes the active one. Not while `focusAgent` is still placing it (the side list, a link).
  // Declared after the effect above, which sets `placing` in the same commit.
  const first = shownIds[0];
  useEffect(() => {
    if (!ready || !first) return;
    if (!known) { go(first); return; }
    if (inTree) { if (placing.current === focusId) placing.current = null; return; }
    if (placing.current !== focusId && skipFocus.current !== focusId) go(first);
  }, [ready, known, first, inTree, focusId, go]);

  // Remove: the siblings share the space; the previous panel in reading order (or the next) becomes active and its Remove button
  // takes the focus, so it never falls to the page; with none left, the invitation's button does, and the URL's agent stays out.
  const onRemove = useCallback((id: string) => {
    const focus = focusRef.current;
    const { base, next } = change((cur) => removeLeaf(cur, id));
    if (next === base) return;
    announce(t('split.removed', { name: nameOf(id) }));
    const active = id !== focus && leaves(next).includes(focus) ? focus : afterRemove(base, id);
    if (!active) {
      skipFocus.current = focus;
      whenThere(() => root.current?.querySelector<HTMLElement>('.sp-empty .btn.primary'), (el) => el.focus());
      return;
    }
    go(active);
    focusIn(active, '.sp-remove');
  }, [change, announce, nameOf, t, go, focusIn]);
  const onMaximize = useCallback((id: string) => { setOn(false); router.push(`/agents/${id}`); }, [setOn, router]);

  // The picker opens with a direction and the panel to add next to (null: the whole view, or the first agent of an empty view).
  const [picker, setPicker] = useState<{ dir: Dir; targetId: string | null } | null>(null);
  const onAddBeside = useCallback((id: string, dir: Dir) => setPicker({ dir, targetId: id }), []);
  const activeRef = useRef(activeId); activeRef.current = activeId;
  const orderRef = useRef(order); orderRef.current = order;
  const openFromStrip = useCallback(() => setPicker({ dir: 'right', targetId: activeRef.current ?? orderRef.current[0] ?? null }), []);
  // Added: the new panel becomes active, the area scrolls to it and its composer takes the focus.
  const onAdd = useCallback((id: string, dir: Dir, targetId: string | null) => {
    setPicker(null);
    const { base, next } = change((cur) => insertBeside(cur, targetId, dir, id));
    if (next === base) return;
    const other = targetId && leaves(base).includes(targetId) ? targetId : null;
    announce(!base ? t('split.added.first', { name: nameOf(id) })
      : other ? t(dir === 'right' ? 'split.added.right' : 'split.added.below', { name: nameOf(id), other: nameOf(other) })
        : t('split.added.whole', { name: nameOf(id) }));
    mount([id]); go(id); reveal(id);
    focusIn(id, '.composer textarea');
  }, [change, announce, nameOf, t, mount, go, reveal, focusIn]);
  const onGo = useCallback((id: string) => { setPicker(null); mount([id]); go(id); reveal(id); focusIn(id, '.thread'); }, [mount, go, reveal, focusIn]);
  // Swap with the panel on that side: only the rectangles move; the panel keeps the focus on its menu button.
  const onSwap = useCallback((id: string, side: Side) => {
    const { base, next } = change((cur) => { const other = neighbor(cur, id, side); return other ? swapLeaves(cur, id, other) : cur; });
    if (next === base) return;
    const other = neighbor(base, id, side);
    if (other) announce(t('split.moved', { name: nameOf(id), other: nameOf(other) }));
    reveal(id);
    focusIn(id, '.sp-head [aria-haspopup="menu"]');
  }, [change, announce, nameOf, t, reveal, focusIn]);

  // `[` and `]` (lib/hotkeys.ts through the Shell): the previous or next panel in reading order, scrolled into view, with the
  // focus on its thread so the key can be pressed again; Enter there goes to write.
  const moveRef = useRef<(by: -1 | 1) => void>(() => undefined);
  moveRef.current = (by) => {
    const to = nextPane(shownIds, activeId, by);
    if (!to) return;
    mount([to]); go(to); reveal(to); focusIn(to, '.thread');
  };
  useEffect(() => {
    panes.current = { count: 0, move: (by) => moveRef.current(by) };
    return () => { panes.current = null; };
  }, [panes]);
  useEffect(() => { if (panes.current) panes.current.count = shownIds.length; }, [panes, shownIds.length]);

  // Panels sit in DOM order by id (moving a node would reset its scroll and focus), so Tab follows the reading order by hand
  // (`tabStop`): inside the panels, and when it enters them from the strip (forward) or from what follows (backward). On the
  // document, after the handlers of the controls, so a control that uses Tab itself (preventDefault) keeps it.
  const tabRef = useRef<(e: KeyboardEvent) => void>(() => undefined);
  tabRef.current = (e) => {
    const box = paneRoot.current;
    if (e.key !== 'Tab' || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || !box) return;
    const groups = shownIds.map((id) => box.querySelector(`[data-pane="${CSS.escape(id)}"]`));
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
  const entries = useMemo<StripEntry[]>(() => shownIds.flatMap((id) => {
    const a = byId.get(id);
    return a ? [{ agent: a, visible: seen.has(id), dot: dotState(a.status, unread[id]), state: stateOf(a) }] : [];
  }), [shownIds, byId, seen, unread, stateOf]);
  const onPick = useCallback((id: string) => { mount([id]); go(id); reveal(id); }, [mount, go, reveal]);
  const near = useMemo(() => new Map(order.map((id) => [id, { left: neighbor(tree, id, 'left'), right: neighbor(tree, id, 'right'), up: neighbor(tree, id, 'up'), down: neighbor(tree, id, 'down') }])), [order, tree]);

  return (
    <section className="sp" ref={root} aria-label={t('split.toggle')}>
      <SplitStrip entries={entries} activeId={activeId} focusId={focusId} onPick={onPick} onAdd={openFromStrip} />
      {!hasArea ? (
        <div className="sp-empty">
          <EmptyState icon={<Columns2 size={26} />} title={t('split.empty.title')} body={t('split.empty.body')}
            action={<button type="button" className="btn primary" aria-haspopup="dialog" onClick={() => setPicker({ dir: 'right', targetId: null })}>{t('split.empty.action')}</button>} />
        </div>
      ) : (
        <div className="sp-panes" ref={paneRoot}>
          <div className="sp-canvas" style={{ minWidth: needW, minHeight: needH }}>
            {ready ? domOrder.map((id) => {
              const a = byId.get(id)!, r = rects.get(id)!, n = near.get(id)!;
              return <SplitPane key={id} id={id} x={r.x} y={r.y} w={r.w} h={r.h} active={id === activeId} mounted={mounted.has(id)} dot={dotState(a.status, unread[id])} state={stateOf(a)}
                left={n.left} right={n.right} up={n.up} down={n.down}
                onActivate={go} onMaximize={onMaximize} onRemove={onRemove} onAddBeside={onAddBeside} onSwap={onSwap} />;
            }) : order.map((id) => <div key={id} className="sp-pane sp-skel" style={place(rects.get(id)!)} aria-hidden><div className="skel" /></div>)}
          </div>
          {!ready && <span className="sr-only" role="status">{t('split.loading')}</span>}
        </div>
      )}
      {picker && <AgentPicker order={shownIds} activeId={activeId} dir={picker.dir} targetId={picker.targetId} onAdd={onAdd} onGo={onGo} onClose={() => setPicker(null)} />}
    </section>
  );
}
