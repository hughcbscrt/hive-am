'use client';
import { memo, useEffect, useId, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { ChevronDown, ChevronLeft, ChevronRight, CircleCheck, CircleDashed, CircleSlash, ListChecks, LoaderCircle, TriangleAlert } from 'lucide-react';
import { useHiveData } from '@/lib/store';
import { usePersistentState } from '@/lib/hooks/usePersistentState';
import { tasksOf, tasksSummary, type TaskState } from '@/lib/chat/tasks';
import type { Plan } from '@/lib/chat/plan';
import { ago } from '@/lib/meta';
import { useI18n } from '@/lib/i18n/index';

const ICON = { queued: CircleDashed, running: LoaderCircle, done: CircleCheck, failed: TriangleAlert, cancelled: CircleSlash } as const;

function State({ state }: { state: TaskState }) {
  const { t } = useI18n();
  const Icon = ICON[state];
  return <span className={`tk-state ${state}`}><Icon size={14} aria-hidden className={state === 'running' ? 'spin' : undefined} />{t(`tasks.state.${state}`)}</span>;
}

/**
 * What the agent is doing, in terms every provider has: the tasks it delegated (each a link to the worker's chat), the delegated
 * task it serves, and its own to-do list when it wrote one. It is not drawn at all when there is nothing. `side`: a column at the
 * right of the chat with the whole list (folded, a narrow strip with a button); otherwise the band between the stats bar and the
 * thread. Open or folded is saved per agent (`hive-am.tasks.<id>`, the same choice for both); until chosen it is open when
 * something is in progress. In a split view panel (`dense`) it starts folded and the choice is not saved.
 */
export const TasksStrip = memo(function TasksStrip({ agentId, live, plan, dense, side = false }: {
  agentId: string; live: { source: 'user' | 'dispatch'; from?: string; prompt: string; error?: string } | null; plan: Plan | null; dense: boolean; side?: boolean;
}) {
  const { t } = useI18n();
  const { agents, dispatches } = useHiveData();
  const listId = useId();
  const [saved, setSaved] = usePersistentState<boolean | null>(`hive-am.tasks.${agentId}`, null);
  const [panelOpen, setPanelOpen] = useState(false);
  // In the column the button that folds and the one that opens are different elements: the focus moves to the one now shown.
  const sideBtn = useRef<HTMLButtonElement>(null);
  const refocus = useRef(false);
  useEffect(() => { if (refocus.current) { refocus.current = false; sideBtn.current?.focus(); } });
  const tasks = useMemo(() => {
    const names = new Map(agents.map((a) => [a.id, a.name]));
    return tasksOf({ agentId, dispatches, live, plan, nameOf: (id) => names.get(id) });
  }, [agentId, agents, dispatches, live, plan]);
  if (!tasks) return null;
  const open = dense ? panelOpen : saved ?? tasks.active;
  const toggle = () => { refocus.current = side; if (dense) setPanelOpen(!open); else setSaved(!open); };
  const parts = tasksSummary(tasks, t, ago);
  const list = (
    <div id={listId} className="tk-list" hidden={!open}>
      {tasks.deleg.length > 0 && (
        <section>
          <div className="tk-group">{t('tasks.group.deleg')}</div>
          <ul>{tasks.deleg.map((d) => (
            <li key={d.id}><Link className="tk-row" href={`/agents/${d.toId}`} title={t('tasks.link', { name: d.to })}>
              <State state={d.state} /><b className="tk-who">{d.to}</b><span className="tk-task">{d.task}</span>
            </Link></li>
          ))}</ul>
        </section>
      )}
      {tasks.serving && (
        <ul><li className="tk-row">
          <State state={tasks.serving.state} /><b className="tk-who">{t('tasks.serving', { name: tasks.serving.from ?? t('chat.anOrchestrator') })}</b><span className="tk-task">{tasks.serving.task}</span>
        </li></ul>
      )}
      {tasks.plan && (
        <section>
          <div className="tk-group">{t('tasks.group.plan')} <span className="tk-count">{t('tasks.summary.plan', { done: tasks.plan.done, total: tasks.plan.total })}</span></div>
          <ul>{tasks.plan.rows.map((r, i) => <li key={i} className="tk-row"><State state={r.state} /><span className="tk-task">{r.content}</span></li>)}</ul>
        </section>
      )}
    </div>
  );
  if (side) {
    // Folded, the column is a narrow strip whose one button says what it hides; open, the head folds it and the list scrolls on its own.
    const summary = parts.join(' · ');
    return (
      <aside className={`tk-side ${open ? 'open' : 'folded'}`} aria-label={t('tasks.head')}>
        {open ? (
          <div className="tk-side-head">
            <div className="tk-side-title"><ListChecks size={14} aria-hidden /><b>{t('tasks.head')}</b></div>
            <button ref={sideBtn} type="button" className="linkbtn tk-hide" aria-expanded aria-controls={listId} title={t('tasks.toggle')} onClick={toggle}>
              {t('tasks.hide')}<ChevronRight size={14} aria-hidden />
            </button>
            {parts.length > 0 && <div className="tk-side-sum">{summary}</div>}
          </div>
        ) : (
          <button ref={sideBtn} type="button" className="tk-show" aria-expanded={false} aria-controls={listId} onClick={toggle}
            aria-label={summary ? t('tasks.showWith', { summary }) : t('tasks.show')} title={summary ? t('tasks.showWith', { summary }) : t('tasks.show')}>
            <ChevronLeft size={14} aria-hidden /><ListChecks size={15} aria-hidden />{tasks.open > 0 && <span className="tk-badge" aria-hidden>{tasks.open}</span>}
          </button>
        )}
        {list}
      </aside>
    );
  }
  return (
    <div className="tk-strip">
      <button type="button" className="tk-head" aria-expanded={open} aria-controls={listId} title={t('tasks.toggle')} onClick={toggle}>
        <ListChecks size={14} aria-hidden /><b>{t('tasks.head')}</b>
        {parts.map((p) => <span key={p} className="tk-part">· {p}</span>)}
        <ChevronDown size={15} aria-hidden className={`chev2 ${open ? 'open' : ''}`} />
      </button>
      {list}
    </div>
  );
});
