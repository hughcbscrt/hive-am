import { agents, colonies, db, resolved } from '../db.js';
import { notebooks } from '../skills/notebook.js';
import { checkEffort } from '../efforts.js';
import { CLAUDE_OPTION_FIELDS, NO_CLAUDE_OPTIONS, checkClaudeOptions, storedClaudeOptions } from '../claude-options.js';
import { defaultModel } from './providers.js';
import { channelPermissionError } from '../connections/rules.js';
import { liveTurn, notifyAgentsChanged, stopAgent } from '../runtime.js';
import { findRepo } from '../git/repo.js';
import type { Agent, AgentType } from '../types.js';
import { bad, notFound } from '../http/errors.js';
import { trimmed, type AgentInput } from '../http/validate.js';

type NewAgent = Parameters<typeof agents.create>[0];
const NO_FOLDER = 'Choose a working folder, or put the agent in a colony that provides one.';

export const agentOrFail = (id: string): Agent => agents.get(id) ?? (() => { throw notFound('Agent not found'); })();
/** The folder the agent really works in (its own, or its colony's when it inherits). */
export const agentCwd = (id: string): string => resolved(agentOrFail(id)).cwd;

const uniqueName = (name: string, exceptId?: string) => { const o = agents.byName(name); if (o && o.id !== exceptId) throw bad(`An agent named "${name}" already exists`); };

/** Creates an agent. With no folder of its own and none inherited it could never run, so it is removed again. */
function create(p: NewAgent): Agent {
  const a = agents.create(p);
  if (!a.effective.cwd) { agents.remove(a.id); throw bad(NO_FOLDER); }
  notifyAgentsChanged();
  return a;
}
/** An effort that does not apply to the provider and model is refused (an empty one always applies). */
const checkAgentEffort = (provider: Agent['provider'], model: string, effort: unknown) => { const why = checkEffort(provider, model, effort); if (why) throw bad(why); };
/**
 * The Claude Code settings (autocompact, spending limit, fallback model) that are sent, checked against the provider and model the agent will have
 * and in the form they are stored. One that is sent and does not apply is refused; an empty one always applies.
 */
function claudeOptionsOf(provider: Agent['provider'], model: string, p: AgentInput): Partial<AgentInput> {
  const why = checkClaudeOptions(provider, model, p); if (why) throw bad(why);
  return storedClaudeOptions(provider, p);
}

export function createAgent(p: AgentInput): Agent {
  const name = trimmed(p.name);
  uniqueName(name);
  const model = p.model ?? defaultModel(p.provider);
  if (p.effort !== undefined && p.provider) checkAgentEffort(p.provider, model, p.effort);
  const claude = p.provider ? claudeOptionsOf(p.provider, model, p) : {};
  return create({ ...p, ...claude, name, model, cwd: p.cwd ?? '' } as NewAgent);
}
/** A new agent that starts from a type: the type lends everything but name, description, folder and colony. */
export function spawnFromType(t: AgentType, p: AgentInput & { description?: string }): Agent {
  const name = trimmed(p.name);
  uniqueName(name);
  const model = t.model || defaultModel(t.provider);
  return create({
    name, description: p.description ?? t.description, role: t.role, type_id: t.id, provider: t.provider, model,
    effort: checkEffort(t.provider, t.model, t.effort) === null ? t.effort : '',     // a type whose level the model no longer takes starts at the default
    ...claudeOptionsOf(t.provider, model, p),                                        // a type has none: only what the request sets
    system_prompt: t.system_prompt, permission: t.permission, cwd: p.cwd ?? '', skill_ids: t.skill_ids, skill_loads: t.skill_loads, colony_id: p.colony_id ?? null,
  });
}

/**
 * A separate agent with the same configuration as `sourceId`: it runs in parallel with it (the turns of one agent are serialized, so conversations at the
 * same time need separate agents) and READS THE SAME NOTEBOOK. It copies what the agent is (description, role, type, provider, model, prompt, permission,
 * folder, overrides, browser, Claude Code settings, skills and, for an orchestrator, its team) and nothing it has done or is attached to: not its conversation or sessions,
 * connections, wake-ups, schedules, watches, delegations or managed resources. Its colony is the source's unless another is given.
 */
export function cloneAgent(sourceId: string, p: { name?: unknown; colony_id?: unknown }): Agent {
  const src = agentOrFail(sourceId);
  const name = trimmed(typeof p.name === 'string' ? p.name : '');
  if (!name) throw bad('Give the clone a name');
  uniqueName(name);
  const colony = p.colony_id === undefined ? src.colony_id : p.colony_id ? String(p.colony_id) : null;
  if (colony && !colonies.get(colony)) throw bad('That colony no longer exists');
  const clone = create({
    name, description: src.description, role: src.role, type_id: src.type_id, provider: src.provider, model: src.model, effort: src.effort, system_prompt: src.system_prompt,
    permission: src.permission, cwd: src.cwd, overrides: src.overrides, browser: src.browser,
    autocompact: src.autocompact, max_budget_usd: src.max_budget_usd, fallback_model: src.fallback_model, skill_ids: src.skill_ids, skill_loads: src.skill_loads,
    worker_ids: src.role === 'orchestrator' ? src.worker_ids : [], colony_id: colony, cloned_from: src.id,
  });
  try { notebooks.share(src.id, clone.id); }
  catch (e) { agents.remove(clone.id); throw e; }                  // never leave a clone that does not read the notebook of its source
  notifyAgentsChanged();
  return agents.get(clone.id)!;
}

export function updateAgent(id: string, p: AgentInput): Agent | undefined {
  const cur = agentOrFail(id);
  if (p.name && p.name.toLowerCase() !== cur.name.toLowerCase()) uniqueName(p.name, id);
  // The effort has to apply to the provider and model the agent will have. One that is sent is checked; one that was saved and no longer applies
  // (the provider or the model changed) falls back to the CLI's default instead of failing every turn.
  const provider = p.provider ?? cur.provider, model = p.model ?? cur.model;
  if (p.effort !== undefined) checkAgentEffort(provider, model, p.effort);
  else if (cur.effort && checkEffort(provider, model, cur.effort) !== null) p = { ...p, effort: '' };
  // The same for the Claude Code settings: sent ones are checked, saved ones that no longer apply (another provider, a fallback that became the
  // main model, an autocompact larger than the new model's window) are cleared.
  p = { ...p, ...claudeOptionsOf(provider, model, p) };
  for (const k of CLAUDE_OPTION_FIELDS) if (p[k] === undefined && checkClaudeOptions(provider, model, { [k]: cur[k] }) !== null) p = { ...p, [k]: NO_CLAUDE_OPTIONS[k] };
  // Changing provider invalidates the native session pointer. (A changed folder is detected when the next turn starts.)
  // All-or-nothing: a change that would leave a linked agent in Plan mode is rolled back.
  const a = db.transaction(() => {
    const u = agents.update(id, p)!;
    const why = channelPermissionError(u.id); if (why) throw bad(why);
    return u;
  })();
  if (p.provider && p.provider !== cur.provider) agents.setSession(a, null);
  if (!agents.get(a.id)!.effective.cwd) throw bad('Choose a working folder, or keep inheriting the colony’s folder.');
  notifyAgentsChanged();
  return agents.get(id);
}

export function removeAgent(id: string): void {
  stopAgent(id);
  if (!agents.remove(id)) throw notFound('Agent not found');
  notifyAgentsChanged();
}

/** The session to read: the requested one must belong to the agent (its own or a delegated one). */
export function sessionToRead(a: Agent, requested: string | null): string | null {
  const sid = requested ?? a.session_id;
  if (sid && sid !== a.session_id && !agents.sessions(a.id).some((s) => s.session_id === sid)) throw bad('That session does not belong to this agent');
  return sid;
}

/** Only the agent's own conversations can be made current; delegated ones are read-only. */
/** True when an OpenCode conversation started under a different permission than the agent has now: OpenCode keeps the tools a session started with. */
export function permissionStale(a: Agent): boolean {
  if (a.provider !== 'opencode' || !a.session_id) return false;
  const row = agents.sessions(a.id).find((s) => s.session_id === a.session_id);
  return !!row && row.permission !== null && row.permission !== a.effective.permission;
}

export function resumeSession(a: Agent, sessionId: unknown): void {
  if (!agents.sessions(a.id).some((s) => s.session_id === sessionId && s.kind !== 'delegation')) throw bad('Only the agent’s own conversations can be made current. Delegated sessions are read-only.');
  agents.setSession(a, sessionId as string); notifyAgentsChanged();
}

/** Which other agents are working in the same repository right now (a branch switch moves their files too). */
export async function othersInRepo(agentId: string, cwd: string): Promise<{ id: string; name: string }[]> {
  const others: { id: string; name: string }[] = [];
  const here = await findRepo(cwd);
  if (here.ok) for (const a of agents.list()) {
    if (a.id === agentId || !(a.status === 'running' || liveTurn(a.id))) continue;
    const there = await findRepo(resolved(a).cwd);
    if (there.ok && there.repo.root === here.repo.root) others.push({ id: a.id, name: a.name });
  }
  return others;
}
