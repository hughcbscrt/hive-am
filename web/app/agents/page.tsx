'use client';
import { useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import { useHiveData } from '@/lib/store';
import { usePersistentState } from '@/lib/hooks/usePersistentState';
import { PROVIDERS } from '@/lib/meta';
import { VIEW_KEY } from '@/lib/boardRules';
import type { Provider, Role } from '@/lib/types';
import { Banner, EmptyState, Hex, SearchInput, Segmented } from '@/components/ui';
import { NewAgentDrawer } from '@/components/agents/NewAgentDrawer';
import { AgentsTable } from '@/components/agents/AgentsTable';
import { AgentBoard, BoardSkeleton } from '@/components/agents/AgentBoard';
import { useI18n } from '@/lib/i18n';

export default function Agents() {
  const { t } = useI18n();
  const { agents, colonies, ready, error, retry } = useHiveData();
  const [q, setQ] = usePersistentState('hive-am.agents.q', '');
  const [role, setRole] = usePersistentState<'all' | Role>('hive-am.agents.role', 'all');
  const [prov, setProv] = usePersistentState<'all' | Provider>('hive-am.agents.provider', 'all');
  // Board (who needs you, who is working, the rest folded) or Table (every agent in rows); the filters apply to both.
  const [viewRaw, setView] = usePersistentState<'board' | 'table'>(VIEW_KEY, 'board');
  const view = viewRaw === 'table' ? 'table' : 'board';
  const [creating, setCreating] = useState(false);
  const list = useMemo(() => agents.filter((a) =>
    (role === 'all' || a.role === role) && (prov === 'all' || a.provider === prov) &&
    (!q || `${a.name} ${a.description} ${a.cwd}`.toLowerCase().includes(q.toLowerCase()))), [agents, q, role, prov]);

  return (
    <div className="page">
      <div className="page-head">
        <div><h1>{t('nav.agents')}</h1><p>{t('agents.subtitle')}</p></div>
        <button className="btn primary" onClick={() => setCreating(true)}><Plus size={16} />{t('newAgent.title')}</button>
      </div>
      {!ready && error && <Banner kind="err"><div className="row gap-s wrap"><span className="grow">{t('cx.loadFailed')} {error}</span><button className="btn sm" onClick={() => void retry()}>{t('cx.retry')}</button></div></Banner>}
      <div className="row wrap agents-filters">
        <SearchInput className="grow" value={q} onChange={setQ} placeholder={t('agents.searchPlaceholder')} label={t('agents.searchLabel')} />
        <Segmented value={role} onChange={setRole} options={[{ id: 'all', label: t('common.all') }, { id: 'orchestrator', label: t('agents.filter.orchestrators') }, { id: 'worker', label: t('agents.filter.workers') }]} />
        <Segmented value={prov} onChange={setProv} options={[{ id: 'all', label: t('agents.filter.anyProvider') }, ...(Object.keys(PROVIDERS) as Provider[]).map((p) => ({ id: p, label: PROVIDERS[p].short }))]} />
        <Segmented label={t('agents.view.label')} value={view} onChange={setView} options={[{ id: 'board', label: t('agents.view.board') }, { id: 'table', label: t('agents.view.table') }]} />
      </div>
      {ready && agents.length === 0 ? (
        <EmptyState icon={<Hex size="lg" queen label="+" />} title={t('agents.empty.title')} body={t('agents.empty.body')} action={<button className="btn primary" onClick={() => setCreating(true)}><Plus size={16} />{t('newAgent.create')}</button>} />
      ) : !ready ? (view === 'board' ? <BoardSkeleton /> : (
        <div className="card comb-skel" role="status" aria-label={t('cx.loading')}><div className="skel" style={{ width: '100%', height: 48 }} /><div className="skel" style={{ width: '100%', height: 48 }} /><div className="skel" style={{ width: '100%', height: 48 }} /></div>
      )) : list.length === 0 ? (
        <EmptyState title={t('agents.noMatch.title')} body={t('agents.noMatch.body')} action={<button className="btn" onClick={() => { setQ(''); setRole('all'); setProv('all'); }}>{t('common.clearFilters')}</button>} />
      ) : view === 'table' ? <AgentsTable list={list} colonies={colonies} /> : <AgentBoard list={list} searching={!!q} />}
      {creating && <NewAgentDrawer onClose={() => setCreating(false)} />}
    </div>
  );
}
