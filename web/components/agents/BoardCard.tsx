'use client';
import Link from 'next/link';
import { memo } from 'react';
import { CircleCheck, LoaderCircle, MessageCircleQuestion, TriangleAlert } from 'lucide-react';
import { useHiveSelector } from '@/lib/store';
import { useNow } from '@/lib/hooks/useNow';
import { activity } from '@/lib/activity';
import { dotState, reasonOf, statusLine, type AttentionKind, type Notice } from '@/lib/attentionRules';
import { elapsed, type FolderChanges } from '@/lib/boardRules';
import { PROVIDERS } from '@/lib/meta';
import { useI18n } from '@/lib/i18n';
import type { Agent, Colony, Dispatch } from '@/lib/types';
import { Hex } from '@/components/ui';
import { StatePip } from './StatePip';
import { PinButton } from './PinButton';

export type CardKind = AttentionKind | 'working';
const ICON = { failed: TriangleAlert, asks: MessageCircleQuestion, done: CircleCheck, working: LoaderCircle } as const;

/** How long the turn has been running. Its own component: only it re-renders on each tick of the shared clock. */
function Elapsed({ since }: { since: number }) {
  const now = useNow();
  return <span className="bd-time">{elapsed(now - since)}</span>;
}

/**
 * One card of the Board (not to be confused with AgentCard, the floating card of the side list). The name is the link and
 * its `::after` covers the card; the buttons sit above it. A working card reads its live turn through selectors that return
 * primitives, so a token of another agent never re-renders it; the other cards do not read the live turn at all.
 */
export const BoardCard = memo(function BoardCard({ agent: a, kind, notice, colony, dispatches, names, folder, shared, onMarkRead, onDismiss }: {
  agent: Agent; kind: CardKind; notice?: Notice; colony?: Pick<Colony, 'name' | 'color'>; dispatches: Dispatch[]; names: Map<string, string>;
  /** The changes of the agent's folder, when known, and how many other agents use that folder. */
  folder?: FolderChanges; shared: number;
  onMarkRead: (id: string) => void; onDismiss: (id: string, updatedAt: number) => void;
}) {
  const { t } = useI18n();
  const working = kind === 'working';
  const act = useHiveSelector((s) => (working ? activity(s.live[a.id]) : null));
  const since = useHiveSelector((s) => { const l = working ? s.live[a.id] : undefined; return l && !l.guessed ? l.startedAt : null; });
  const ctx = useHiveSelector((s) => (working ? s.live[a.id]?.usage?.contextPct ?? null : null));
  const line = statusLine({ agent: a, dispatches, nameOf: (id) => names.get(id), activity: act, notice }, t);
  const state = working ? t('status.running') : t(reasonOf(kind));
  const Icon = ICON[kind];
  return (
    <article className={`bd-card ${kind}`}>
      <div className="bd-top">
        <span className="sw-av"><Hex agent={a} /><StatePip state={dotState(a.status, notice)} /></span>
        <div className="bd-id">
          <h3 className="bd-name">
            <Link href={`/agents/${a.id}`} className="bd-link" aria-label={`${t('board.card.aria', { name: a.name, state })}, ${line.text}`}>{a.name}</Link>
            {a.role === 'orchestrator' && <em>{t('role.orchestrator')}</em>}
          </h3>
          <span className="bd-sub">
            {colony && <span><i className="cdot" style={{ background: colony.color || 'var(--honey)' }} />{colony.name}</span>}
            <span><i className="bd-prov" style={{ background: PROVIDERS[a.provider].color }} />{PROVIDERS[a.provider].short}{a.model ? ` · ${a.model}` : ''}</span>
          </span>
        </div>
        <span className={`bd-state ${kind}`}><Icon size={14} aria-hidden className={working ? 'spin' : undefined} />{state}{working && since !== null && <> · <Elapsed since={since} /></>}</span>
      </div>
      <p className={`bd-line ${line.kind}`}>{line.text}</p>
      <div className="bd-foot">
        <span className="bd-facts">
          {!!a.queued && a.queued > 0 && <span>{t('queue.count', { count: a.queued })}</span>}
          {folder && <span title={t('board.folderTip')}>{t('board.folder', { added: folder.added, removed: folder.removed, files: folder.files })}{shared > 0 && ` (${t('board.folderShared', { count: shared })})`}</span>}
          {ctx !== null && <span>{t('board.ctx', { pct: Math.round(ctx) })}</span>}
        </span>
        <span className="bd-acts">
          {notice && !working && <button type="button" className="btn ghost sm" onClick={() => onMarkRead(a.id)}>{t('board.markRead')}</button>}
          {a.status === 'error' && <button type="button" className="btn ghost sm" title={t('board.dismissTip')} onClick={() => onDismiss(a.id, a.updated_at)}>{t('board.dismiss')}</button>}
          <PinButton agent={a} />
          <span className="btn sm bd-open" aria-hidden>{t('board.open')}</span>
        </span>
      </div>
    </article>
  );
});
