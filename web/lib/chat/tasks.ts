import type { Dispatch } from '../types';
import { oneLine, openDelegations, type Translate } from '../attentionRules';
import { planFinished, type Plan, type PlanStatus } from './plan';

/** The five states a row of the tasks strip can show (each has its own icon and word). */
export type TaskState = 'queued' | 'running' | 'done' | 'failed' | 'cancelled';
export interface DelegRow { id: string; toId: string; to: string; task: string; state: TaskState }
export interface ServingRow { from: string | null; task: string; state: TaskState }
export interface PlanRow { content: string; state: TaskState }
export interface Tasks {
  /** Open delegations, the oldest first, then the latest finished ones, the newest first. */
  deleg: DelegRow[];
  /** How many of `deleg` are still queued or running. */
  open: number;
  serving: ServingRow | null;
  plan: (Plan & { rows: PlanRow[]; finished: boolean }) | null;
  /** Something is still going on: the strip starts open. */
  active: boolean;
}
export interface TasksInput {
  agentId: string;
  dispatches: Dispatch[];
  /** The agent's live turn, if any (`error`: it ended in an error and is kept on screen). */
  live?: { source: 'user' | 'dispatch'; from?: string; prompt: string; error?: string } | null;
  plan: Plan | null;
  /** Name of an agent by id; undefined when it no longer exists. */
  nameOf: (id: string) => string | undefined;
}

/** How many finished delegations stay listed under the open ones. */
export const FINISHED_SHOWN = 3;
/** Width of the tasks column at the right of the chat, open. */
export const TASKS_SIDE_PX = 280;
/** The narrowest the thread and the composer may get to make room for the column. */
export const THREAD_MIN_PX = 560;

/**
 * Where the tasks go, from the width of the chat's own area (not the window's): a column at the right when the thread keeps at
 * least `THREAD_MIN_PX` beside it, else the band above the thread. A split view panel (`dense`) always keeps the band. The width
 * is the open column's even when it is folded, so folding or opening it never moves it.
 */
export function tasksPlacement(width: number, dense: boolean): 'side' | 'band' {
  return !dense && width >= THREAD_MIN_PX + TASKS_SIDE_PX ? 'side' : 'band';
}

const DISPATCH_STATE: Record<Dispatch['status'], TaskState> = { queued: 'queued', running: 'running', done: 'done', failed: 'failed', interrupted: 'failed', cancelled: 'cancelled' };
const PLAN_STATE: Record<PlanStatus, TaskState> = { pending: 'queued', in_progress: 'running', completed: 'done', cancelled: 'cancelled' };

/**
 * What the tasks strip shows, from what exists for every provider: the delegations an orchestrator started, the delegated task
 * a worker is serving, and the agent's own to-do list only when it wrote one. Null when there is nothing (the strip is not drawn).
 * Delegations to an agent that no longer exists are left out, as in the status line.
 */
export function tasksOf({ agentId, dispatches, live, plan, nameOf }: TasksInput): Tasks | null {
  const row = (d: Dispatch): DelegRow => ({ id: d.id, toId: d.to_id, to: nameOf(d.to_id)!, task: oneLine(d.task), state: DISPATCH_STATE[d.status] });
  const known = (d: Dispatch) => nameOf(d.to_id) !== undefined;
  const open = openDelegations(dispatches, agentId).filter(known);
  const ended = dispatches.filter((d) => d.from_id === agentId && d.status !== 'queued' && d.status !== 'running' && known(d))
    .sort((a, b) => (b.finished_at ?? b.created_at) - (a.finished_at ?? a.created_at)).slice(0, FINISHED_SHOWN);
  const by = live?.source === 'dispatch' ? servedBy(dispatches, agentId, live.from) : undefined;
  const serving: ServingRow | null = live?.source === 'dispatch'
    ? { from: (by && nameOf(by)) || null, task: oneLine(live.prompt), state: live.error ? 'failed' : 'running' }
    : null;
  // An item "in progress" only looks like work while a turn runs: a list left half done by a past turn is not being worked on.
  const working = !!live && !live.error;
  const stateOf = (x: PlanStatus): TaskState => (x === 'in_progress' && !working ? 'queued' : PLAN_STATE[x]);
  const planned = plan && plan.total > 0 ? { ...plan, rows: plan.items.map((x) => ({ content: oneLine(x.content), state: stateOf(x.status) })), finished: planFinished(plan) } : null;
  if (!open.length && !ended.length && !serving && !planned) return null;
  return {
    deleg: [...open, ...ended].map(row), open: open.length, serving, plan: planned,
    active: open.length > 0 || serving?.state === 'running' || (!!planned && !planned.finished && working),
  };
}

/**
 * The orchestrator a worker's delegated turn serves: the turn's own `from`, else the one that started the delegation running on
 * this worker (a page opened mid-turn may not know `from` yet). Undefined when neither says.
 */
export function servedBy(dispatches: Dispatch[], agentId: string, from?: string): string | undefined {
  return from || dispatches.find((d) => d.to_id === agentId && d.status === 'running')?.from_id;
}

/**
 * The folded line after "Tasks": open delegations, the task being served, the plan's progress (with how old it is when it is
 * over, so an old list does not look current). Only the parts that apply. `ago` formats a time ("2 d ago").
 */
export function tasksSummary(x: Tasks, t: Translate, ago: (ts: number) => string): string[] {
  const parts: string[] = [];
  if (x.open) parts.push(t('tasks.summary.deleg', { count: x.open }));
  if (x.serving) parts.push(t('tasks.serving', { name: x.serving.from ?? t('chat.anOrchestrator') }));
  if (x.plan) {
    parts.push(t('tasks.summary.plan', { done: x.plan.done, total: x.plan.total }));
    if (x.plan.finished && x.plan.at) parts.push(t('tasks.stale', { when: ago(x.plan.at) }));
  }
  return parts;
}
