import { EventEmitter } from 'node:events';
import { createHash } from 'node:crypto';
import { agents, dispatches, resolved } from './db.js';
import { composeInstructions, mcpCaps, notebookBlock } from './instructions.js';
import { runners } from './providers/index.js';
import { notebooks } from './skills/notebook.js';
import type { Origin } from './connections/types.js';
import type { Agent, StreamEvent } from './types.js';
import { resolveEffort } from './efforts.js';

export type BusMessage =
  | { kind: 'event'; agentId: string; turnId: string; event: StreamEvent }
  | { kind: 'turn_start'; agentId: string; turnId: string; prompt: string; source: 'user' | 'dispatch'; from?: string; channel?: { platform: string; place: string; user: string } }
  | { kind: 'status'; agentId: string; status: 'idle' | 'running' | 'error' | 'queued'; queued: number }
  | { kind: 'agents_changed' }
  | { kind: 'objects_changed' };

export const bus = new EventEmitter();
bus.setMaxListeners(0);
const emit = (m: BusMessage) => bus.emit('msg', m);
export const notifyAgentsChanged = () => emit({ kind: 'agents_changed' });

/** The turn running now. `startedAt` (epoch ms) lets a page opened mid-turn show how long it has been running. */
interface Live { turnId: string; prompt: string; events: StreamEvent[]; source: 'user' | 'dispatch'; origin?: Origin; startedAt: number }
// `dispatchId` is the delegation the running turn serves; `cancelled` holds queued delegations taken back before their turn came.
interface State { chain: Promise<unknown>; controller: AbortController | null; dispatchId: string | null; queued: number; live: Live | null; cancelled: Set<string> }
const states = new Map<string, State>();
const st = (id: string): State => {
  let s = states.get(id);
  if (!s) states.set(id, (s = { chain: Promise.resolve(), controller: null, dispatchId: null, queued: 0, live: null, cancelled: new Set() }));
  return s;
};

export const liveTurn = (id: string) => states.get(id)?.live ?? null;
export const queueDepth = (id: string) => states.get(id)?.queued ?? 0;
/** The channel message the agent is answering right now, if the running turn came from one. */
export const liveOrigin = (id: string) => states.get(id)?.live?.origin;
export const liveSource = (id: string) => states.get(id)?.live?.source;
/** Whether the turn running now is the agent's own conversation (not work delegated to it by an orchestrator). */
export const liveIsDirect = (id: string) => states.get(id)?.live?.source === 'user';


/**
 * The reasoning effort a turn asks for: the one a connection sets for its own turns, else the agent's. One that does not apply to the agent's
 * model (it changed, or the model never had that level) falls back to the CLI's own default, with a line in the log, instead of failing the turn.
 */
function effortOf(agent: Agent, fromOrigin?: string): string | undefined {
  const asked = fromOrigin || agent.effort;
  if (!asked) return undefined;
  const use = resolveEffort(agent.provider, agent.model, asked);
  if (!use) console.warn(`[effort] ${agent.name}: "${asked}" does not apply to ${agent.model || 'the default model'} (${agent.provider}): the turn runs at the CLI's own default`);
  return use || undefined;
}

export interface TurnResult { ok: boolean; text: string; error?: string }

/** Queue a prompt for an agent. Turns for one agent run strictly one at a time. */
export function sendTurn(agentId: string, prompt: string, source: 'user' | 'dispatch' = 'user', from?: string, dispatchId?: string, origin?: Origin): Promise<TurnResult> {
  const s = st(agentId);
  s.queued++;
  emit({ kind: 'status', agentId, status: s.live ? 'running' : 'queued', queued: s.queued });
  const job = s.chain.then(() => execute(agentId, prompt, source, from, dispatchId, origin));
  s.chain = job.catch(() => undefined);
  return job;
}

async function execute(agentId: string, prompt: string, source: 'user' | 'dispatch', from?: string, dispatchId?: string, origin?: Origin): Promise<TurnResult> {
  const s = st(agentId);
  // A delegation cancelled while it waited never reaches the provider; it already left the queue count when it was cancelled.
  if (dispatchId && s.cancelled.delete(dispatchId)) return { ok: false, text: '', error: 'Cancelled' };
  s.queued--;
  let raw: ReturnType<typeof agents.get>;
  let agent: ReturnType<typeof resolved>;
  let delegated = false;
  try {
    raw = agents.get(agentId);
    if (!raw) return { ok: false, text: '', error: 'Agent no longer exists' };
    agent = resolved(raw);
    if (!agent.cwd) return { ok: false, text: '', error: 'This agent has no working folder. Set one on the agent or on its colony.' };
    delegated = source === 'dispatch';
    if (delegated) {
      // Every delegation gets its own native session, so the agent's direct conversation never fills up with delegated work.
      agent.session_id = null;
    } else if (raw.session_id && raw.session_cwd && raw.session_cwd !== agent.cwd) {
      // Native sessions are tied to the folder they started in; if the folder changed, start a fresh one.
      agents.setSession(raw, null); agent.session_id = null; emit({ kind: 'agents_changed' });
    }
  } catch (e) {
    // Preparing a turn can fail too (a damaged row, a database write): that is this turn's error, not a rejected promise nobody waits for.
    return { ok: false, text: '', error: e instanceof Error ? e.message : String(e) };
  }

  const turnId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const controller = new AbortController();
  let text = '';
  let summary: string | undefined;
  let error: string | undefined;
  let events = 0;
  let hash = '', nbVersion = 0;
  const push = (event: StreamEvent) => { s.live?.events.push(event); emit({ kind: 'event', agentId, turnId, event }); };

  try {
    s.controller = controller;
    s.dispatchId = dispatchId ?? null;
    s.live = { turnId, prompt, events: [], source, origin, startedAt: Date.now() };
    if (dispatchId) dispatches.setRunning(dispatchId);
    agents.setStatus(agentId, 'running');
    emit({ kind: 'turn_start', agentId, turnId, prompt, source, from, channel: origin && { platform: origin.platform, place: origin.place, user: origin.userName } });
    emit({ kind: 'status', agentId, status: 'running', queued: s.queued });
    // Composing the instructions can fail too (a damaged skill row...): that is this turn's error, and it must not leave the agent "running" forever.
    const base = composeInstructions(agent, delegated);
    nbVersion = notebooks.get(agentId).version;
    const instructions = [base, notebookBlock(agent)].filter(Boolean).join('\n\n');
    hash = createHash('sha1').update(base).digest('hex').slice(0, 16);
    // The conversation is re-sent the instructions when its configuration changed, or when the notes were edited behind its back (by the user, or in another conversation).
    const refreshInstructions = !delegated && !!agent.session_id && (raw.instr_hash !== hash || notebooks.get(agentId).seen < nbVersion);
    const stream = runners[agent.provider]({
      agent, prompt, signal: controller.signal,
      instructions, refreshInstructions,
      mcpCaps: mcpCaps(agent), effort: effortOf(agent, origin?.effort),
    });
    for await (const ev of stream) {
      if (ev.t !== 'done') events++;
      if (ev.t === 'session') {
        if (delegated) { agents.recordSession(agent, ev.sessionId, 'delegation', from, prompt); if (dispatchId) dispatches.setSession(dispatchId, ev.sessionId); }
        else { agents.setSession(agent, ev.sessionId); agent.session_id = ev.sessionId; }
        emit({ kind: 'agents_changed' });
      }
      else if (ev.t === 'text') text += ev.delta;
      else if (ev.t === 'tool') text = '';           // keep only the text after the last tool call as the "final answer"
      else if (ev.t === 'done') { summary = ev.summary; }
      else if (ev.t === 'error') error = ev.message;
      push(ev);
    }
  } catch (e) {
    if (!controller.signal.aborted) { error = e instanceof Error ? e.message : String(e); push({ t: 'error', message: error }); }
  }

  // A turn with no event of any kind (no session, text, tool or usage) never reached the model: it is not an empty answer.
  if (!events && !error && !controller.signal.aborted) { error = 'The agent produced no events, so the turn did not run'; push({ t: 'error', message: error }); }
  if (controller.signal.aborted && !error) push({ t: 'done', ok: false, summary: 'Stopped' });
  s.controller = null;
  s.dispatchId = null;
  s.live = null;
  if (!error && !delegated && !controller.signal.aborted) { agents.setInstrHash(agentId, hash); notebooks.markSeen(agentId, nbVersion); }
  agents.setStatus(agentId, error ? 'error' : 'idle');
  emit({ kind: 'status', agentId, status: error ? 'error' : 'idle', queued: s.queued });
  return { ok: !error && !controller.signal.aborted, text: (summary ?? text).trim(), error: error ?? (controller.signal.aborted ? 'Stopped' : undefined) };
}

export function stopAgent(agentId: string, clearQueue = true): boolean {
  const s = states.get(agentId);
  if (!s?.controller) return false;
  s.controller.abort();
  return true;
}

/** Takes a queued delegation out of the worker's queue: its turn is skipped when the chain reaches it, and the count drops now. */
export function cancelQueued(agentId: string, dispatchId: string): boolean {
  const s = states.get(agentId);
  if (!s || s.queued <= 0 || s.cancelled.has(dispatchId)) return false;
  s.cancelled.add(dispatchId);
  s.queued--;
  emit({ kind: 'status', agentId, status: s.live ? 'running' : s.queued ? 'queued' : agents.get(agentId)?.status === 'error' ? 'error' : 'idle', queued: s.queued });
  return true;
}

/** Aborts the worker's turn only if it is serving this delegation, so cancelling one task never stops another. */
export function abortDispatch(agentId: string, dispatchId: string): boolean {
  const s = states.get(agentId);
  if (!s?.controller || s.dispatchId !== dispatchId) return false;
  s.controller.abort();
  return true;
}

export interface StartedDispatch { id: string; worker: Agent; done: Promise<TurnResult> }

/**
 * Orchestrator → worker delegation. Enforces the explicit assignment rule. The task is stored and queued on the worker at once; `done`
 * settles when the worker's turn ends, after the row holds the result, so nothing depends on the caller still waiting for it.
 */
export function startDispatch(fromId: string, workerName: string, task: string, mode: 'sync' | 'background' = 'sync', origin: string | null = null): StartedDispatch {
  const from = agents.get(fromId);
  if (!from) throw new Error('Unknown orchestrator');
  const worker = agents.byName(workerName);
  if (!worker) throw new Error(`No agent named "${workerName}"`);
  if (!from.worker_ids.includes(worker.id)) throw new Error(`"${worker.name}" is not assigned to ${from.name}`);
  const id = dispatches.start(from.id, worker.id, task, mode, origin);
  const done = sendTurn(worker.id, task, 'dispatch', from.id, id).then((res) => {
    // A no-op when the task was cancelled meanwhile: the aborted or skipped turn does not turn `cancelled` into `failed`.
    // A failed one keeps why it failed first (a spending limit, a crash), then whatever the worker had written before.
    dispatches.finish(id, res.ok ? 'done' : 'failed', dispatchResult(res));
    return res;
  });
  return { id, worker, done };
}

/** What a finished delegation stores: the answer, or for a failed one the error followed by the partial output. A stopped one keeps what it wrote. */
export function dispatchResult(res: TurnResult): string {
  if (res.ok || !res.error || res.error === 'Stopped') return res.text || res.error || '';
  return res.text ? `${res.error}\n\nPartial output:\n${res.text}` : res.error;
}

/** A delegation awaited to the end (the original blocking form, kept for callers that hold the request open). */
export async function dispatch(fromId: string, workerName: string, task: string): Promise<TurnResult> {
  return startDispatch(fromId, workerName, task).done;
}
