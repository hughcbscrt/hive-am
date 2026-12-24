'use client';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronRight, Circle, CircleCheck, LoaderCircle, Star, TriangleAlert, WifiOff } from 'lucide-react';
import { useHiveData, useHiveSelector } from '@/lib/store';
import { useAttention } from '@/lib/attention';
import { usePersistentState } from '@/lib/hooks/usePersistentState';
import { useDismiss } from '@/lib/useDismiss';
import { useFolderChanges } from '@/lib/useFolderChanges';
import { dotState } from '@/lib/attentionRules';
import { FOLDED_KEY, boardOf, foldersOf, isFolded, parseFolded, parseStarts, sharedWith, startsKey, toggleFolded, type Folded } from '@/lib/boardRules';
import { PROVIDERS, ago } from '@/lib/meta';
import { useI18n } from '@/lib/i18n';
import type { Agent } from '@/lib/types';
import { Hex } from '@/components/ui';
import { StatePip } from './StatePip';
import { BoardCard, type CardKind } from './BoardCard';
import { AgentOrderList } from './AgentOrderList';

/** The pinned agents in a popover under the Board's header, reorderable by keyboard. */
function PinnedMenu({ agents }: { agents: Agent[] }) {
  const { t } = useI18n();
  const { pinned, movePin } = useAttention();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null), trigger = useRef<HTMLButtonElement>(null), pop = useRef<HTMLDivElement>(null);
  useDismiss(open, box, () => setOpen(false), () => trigger.current?.focus());
  useEffect(() => { if (open) pop.current?.querySelector<HTMLElement>('button')?.focus(); }, [open]);
  const byId = new Map(agents.map((a) => [a.id, a]));
  const list = pinned.map((id) => byId.get(id)).filter((a): a is Agent => !!a);
  const label = t('pin.manage', { count: list.length });
  return (
    <div className="menu" ref={box} onBlur={(e) => { if (open && e.relatedTarget && !box.current?.contains(e.relatedTarget as Node)) setOpen(false); }}>
      <button ref={trigger} type="button" className="btn sm" aria-expanded={open} onClick={() => setOpen((o) => !o)}><Star size={14} aria-hidden />{label}</button>
      {open && (
        <div ref={pop} className="menu-pop bd-pins" role="dialog" aria-label={label}>
          {list.length ? <AgentOrderList agents={list} onMove={movePin} label={label} /> : <p className="muted small">{t('pin.empty')}</p>}
        </div>
      )}
    </div>
  );
}

/**
 * The Board view of /agents: who needs you, who is working, and the rest folded by colony, so its height follows the active
 * agents and not the total. It reads the store without `live` (each working card reads its own turn), so a streamed token
 * re-renders no card of another agent. Rules in lib/boardRules.ts.
 */
export function AgentBoard({ list, searching }: { list: Agent[]; searching: boolean }) {
  const { t } = useI18n();
  const { agents, colonies, dispatches, connected, ready } = useHiveData();
  const { unread, dismissed, dismiss, markRead, announce } = useAttention();
  // When each running turn started, as one string: it changes when a turn starts or ends, not on each token.
  const startsStr = useHiveSelector((s) => startsKey(s.live));
  const starts = useMemo(() => parseStarts(startsStr), [startsStr]);
  const [showAll, setShowAll] = useState(false);
  const [foldedRaw, setFolded] = usePersistentState<Folded>(FOLDED_KEY, {});
  const folded = parseFolded(foldedRaw);

  const board = useMemo(() => boardOf(list, unread, dismissed, colonies, t('common.noColony'), starts, showAll),
    [list, unread, dismissed, colonies, t, starts, showAll]);
  const cardIds = useMemo(() => [...board.attention.map((c) => c.agent.id), ...board.working.map((a) => a.id)], [board]);
  // Shared folders are counted over every agent, not only the ones the filters leave.
  const folders = useMemo(() => foldersOf(agents, cardIds), [agents, cardIds]);
  const changes = useFolderChanges(folders);
  const folderOf = useMemo(() => new Map(folders.flatMap((f) => f.agentIds.map((id) => [id, f] as const))), [folders]);
  const names = useMemo(() => new Map(agents.map((a) => [a.id, a.name])), [agents]);
  const colonyOf = useMemo(() => new Map(colonies.map((c) => [c.id, c])), [colonies]);

  // A card that goes away (read, dismissed) would drop the focus to the page: it goes to the section's heading instead.
  const attnHead = useRef<HTMLHeadingElement>(null);
  const onMarkRead = useCallback((id: string) => { markRead(id); attnHead.current?.focus(); }, [markRead]);
  const onDismiss = useCallback((id: string, at: number) => { dismiss(id, at); attnHead.current?.focus(); }, [dismiss]);

  const { counts } = board;
  const summary = [t('board.sum.attn', { count: counts.attention }), t('board.sum.working', { count: counts.working }), t('board.sum.idle', { count: counts.idle }), t('board.sum.total', { count: counts.total })];
  // The counts are said through the shared live region (at most one message every 2 s), not on the first render.
  const said = useRef<string | null>(null);
  const summaryText = summary.join(', ');
  useEffect(() => { if (said.current !== null && said.current !== summaryText) announce(summaryText); said.current = summaryText; }, [summaryText, announce]);

  const card = (a: Agent, kind: CardKind) => {
    const f = folderOf.get(a.id);
    return <BoardCard key={a.id} agent={a} kind={kind} notice={unread[a.id]} colony={a.colony_id ? colonyOf.get(a.colony_id) : undefined} dispatches={dispatches} names={names}
      folder={f ? changes[f.cwd] : undefined} shared={f ? sharedWith(f, a.id) : 0} onMarkRead={onMarkRead} onDismiss={onDismiss} />;
  };
  const known = new Set(colonies.map((c) => c.id));

  return (
    <div className="bd">
      <div className="bd-bar">
        <nav className="statsbar bd-sum" aria-label={t('agents.view.board')}>
          <a className="sb" href="#bd-attn"><TriangleAlert size={14} aria-hidden />{summary[0]}</a>
          <a className="sb" href="#bd-work"><LoaderCircle size={14} aria-hidden />{summary[1]}</a>
          <a className="sb" href="#bd-idle"><Circle size={14} aria-hidden />{summary[2]}</a>
          <span className="sb">{summary[3]}</span>
        </nav>
        <span className="bd-offline" role="status">{ready && !connected && <><WifiOff size={14} aria-hidden />{t('board.offline')}</>}</span>
        <PinnedMenu agents={agents} />
      </div>

      <section className="bd-sec" id="bd-attn" aria-labelledby="bd-attn-h">
        <div className="bd-sec-head">
          <h2 id="bd-attn-h" ref={attnHead} tabIndex={-1}>{t('board.attn.head')}</h2>
          {counts.attention === 0 && <p className="bd-none"><CircleCheck size={15} aria-hidden />{t('board.attn.none')}</p>}
        </div>
        {board.attention.length > 0 && <div className="bd-grid">{board.attention.map((c) => card(c.agent, c.kind))}</div>}
        {board.more > 0 && <button type="button" className="btn sm bd-more" onClick={() => setShowAll(true)}>{t('board.attn.more', { count: board.more })}</button>}
      </section>

      <section className="bd-sec" id="bd-work" aria-labelledby="bd-work-h">
        <div className="bd-sec-head">
          <h2 id="bd-work-h">{t('board.work.head')}</h2>
          {counts.working === 0 && <p className="bd-none">{t('attn.runningEmpty')}</p>}
        </div>
        {board.working.length > 0 && <div className="bd-grid">{board.working.map((a) => card(a, 'working'))}</div>}
      </section>

      <section className="bd-sec" id="bd-idle" aria-labelledby="bd-idle-h">
        <div className="bd-sec-head"><h2 id="bd-idle-h">{t('board.idle.head')}</h2></div>
        <div className="bd-groups">
          {board.idle.map((g) => {
            const open = !isFolded(folded, g.key, searching);
            return (
              <div key={g.key} className="bd-group">
                <button type="button" className="switcher-group" aria-expanded={open} disabled={searching} onClick={() => setFolded((f) => toggleFolded(parseFolded(f), g.key, known))}
                  title={open ? t('switcher.groupFold', { name: g.name }) : t('switcher.groupUnfold', { name: g.name })}>
                  <ChevronRight size={13} className="chev" aria-hidden />{g.color && <i className="cdot" style={{ background: g.color }} />}<span className="sg-name">{g.name}</span><span className="sg-count">{g.items.length}</span>
                </button>
                {open && g.items.map((a) => (
                  <Link key={a.id} href={`/agents/${a.id}`} className="bd-row">
                    <span className="sw-av"><Hex agent={a} size="sm" /><StatePip state={dotState(a.status, unread[a.id])} /></span>
                    <b>{a.name}</b>{a.role === 'orchestrator' && <em>{t('role.orchestrator')}</em>}
                    <span className="bd-row-meta"><i className="bd-prov" style={{ background: PROVIDERS[a.provider].color }} />{PROVIDERS[a.provider].short}<span>{ago(a.updated_at)}</span></span>
                  </Link>
                ))}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}

/** What the Board shows while the agents load: six skeleton cards. */
export function BoardSkeleton() {
  const { t } = useI18n();
  return <div className="bd-grid" role="status" aria-label={t('cx.loading')}>{Array.from({ length: 6 }, (_, i) => <div key={i} className="skel bd-skel" />)}</div>;
}
