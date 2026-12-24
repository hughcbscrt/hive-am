import type { Block, ChatMessage } from '../types';

export type PlanStatus = 'pending' | 'in_progress' | 'completed' | 'cancelled';
export interface PlanItem { content: string; status: PlanStatus }
/** An agent's own to-do list. `at`: when it was written (the message time), null when it comes from the live turn. */
export interface Plan { items: PlanItem[]; done: number; total: number; at: number | null }

const STATUSES: PlanStatus[] = ['pending', 'in_progress', 'completed', 'cancelled'];
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * The last to-do list in a run of blocks: the last tool block named `todowrite` (Claude's `TodoWrite`, OpenCode's
 * `todowrite`; the same lower-casing as `describe()` in ToolCall.tsx) whose `input.todos` is an array. Items that are not
 * objects are dropped; an item without a known `status` is pending. Null when there is none (Kiro and Cursor never have one).
 */
export function latestPlan(blocks: Block[], at: number | null = null): Plan | null {
  for (let i = blocks.length - 1; i >= 0; i--) {
    const b = blocks[i];
    if (b.type !== 'tool' || b.name.toLowerCase() !== 'todowrite' || !isObj(b.input) || !Array.isArray(b.input.todos)) continue;
    const items = b.input.todos.filter(isObj).map((x): PlanItem => ({
      content: typeof x.content === 'string' ? x.content : '',
      status: STATUSES.includes(x.status as PlanStatus) ? (x.status as PlanStatus) : 'pending',
    }));
    return { items, done: items.filter((x) => x.status === 'completed').length, total: items.length, at };
  }
  return null;
}

/** The plan of the live turn, else the newest one in the loaded history (with that message's time). */
export function planOf(live: Block[] | undefined, msgs: Pick<ChatMessage, 'role' | 'ts' | 'blocks'>[]): Plan | null {
  const now = live ? latestPlan(live) : null;
  if (now) return now;
  for (let i = msgs.length - 1; i >= 0; i--) {
    const m = msgs[i];
    if (m.role !== 'assistant') continue;
    const p = latestPlan(m.blocks, m.ts);
    if (p) return p;
  }
  return null;
}

/** Every item is completed or cancelled: the list is over, not something the agent is still doing. */
export const planFinished = (p: Plan): boolean => p.items.every((x) => x.status === 'completed' || x.status === 'cancelled');
