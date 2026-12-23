export type Provider = 'claude' | 'opencode' | 'kiro' | 'cursor';
export type Role = 'orchestrator' | 'worker';
export type Permission = 'plan' | 'acceptEdits' | 'bypassPermissions';
export type AgentStatus = 'idle' | 'running' | 'error';

export interface AgentType {
  id: string;
  name: string;
  description: string;
  role: Role;
  provider: Provider;
  model: string;
  /** Reasoning effort agents made from this type start with ('' is the CLI's default). */
  effort: string;
  system_prompt: string;
  permission: Permission;
  color: string;
  skill_ids: string[];
  /** How each assigned skill is loaded: all its text in the instructions (`always`) or read when needed (`on_demand`). */
  skill_loads: Record<string, SkillLoad>;
  created_at: number;
}

/** Fields a colony can lend to its agents. Provider and model are never inherited. */
export type InheritField = 'cwd' | 'permission' | 'skills' | 'prompt';
export type InheritFlags = Record<InheritField, boolean>;

export interface Colony {
  id: string;
  name: string;
  color: string;
  cwd: string;
  permission: Permission;
  /** Shared context, placed before each member's own prompt. */
  system_prompt: string;
  skill_ids: string[];
  skill_loads: Record<string, SkillLoad>;
  /** Which fields members follow by default. A member can opt out per field. */
  inherit: InheritFlags;
  agent_ids: string[];
  created_at: number;
}

export interface Agent {
  id: string;
  name: string;
  description: string;
  role: Role;
  type_id: string | null;
  provider: Provider;
  model: string;
  system_prompt: string;
  permission: Permission;
  cwd: string;
  colony_id: string | null;
  /** Claude only: lets the agent drive the person's Chrome through the Claude in Chrome extension (`--chrome`). Off unless the person turns it on. */
  browser: boolean;
  /** Claude only: context size at which the conversation compacts (`--autocompact`): '' is the CLI's default, else 'auto' or a number of tokens as digits. */
  autocompact: string;
  /** Claude only: spending limit of each turn in USD (`--max-budget-usd`). 0 is no limit. */
  max_budget_usd: number;
  /** Claude only: the model a turn falls back to when the main one is overloaded (`--fallback-model`). '' is none. */
  fallback_model: string;
  /** Fields where this agent ignores its colony and uses its own value. */
  overrides: InheritField[];
  /** What actually runs: own values merged with the colony's according to inherit/overrides. */
  effective: { cwd: string; permission: Permission; system_prompt: string; skill_ids: string[]; skill_loads: Record<string, SkillLoad>; inherited: InheritField[] };
  /** Native session pointer — the conversation itself lives in the CLI's own store. */
  session_id: string | null;
  /** Folder the session was created in; resuming from another folder would fail. */
  session_cwd: string | null;
  /** Fingerprint of the instructions the current session last received (CLIs without a system-prompt flag only see them in messages). */
  instr_hash: string | null;
  status: AgentStatus;
  skill_ids: string[];
  skill_loads: Record<string, SkillLoad>;
  /** Workers this orchestrator may dispatch to (only meaningful for orchestrators). */
  worker_ids: string[];
  /** Reasoning effort every turn of this agent asks for; '' keeps the CLI's own default. Claude and Kiro take a level, OpenCode a variant of the model, Cursor none (the level is part of its model id). */
  effort: string;
  /** The agent this one was cloned from (null for any other agent, and when that agent was deleted). */
  cloned_from: string | null;
  created_at: number;
  updated_at: number;
}

export type SkillLoad = 'always' | 'on_demand';

export interface Skill {
  id: string;
  name: string;
  description: string;
  content: string;
  /** `always`: the text is part of the agent's instructions; `on_demand`: only name + description are, and the text is read with `skill_read`. */
  load: SkillLoad;
  created_at: number;
  updated_at: number;
}

/** What every provider adapter emits while a turn runs. */
export type StreamEvent =
  | { t: 'session'; sessionId: string }
  | { t: 'text'; delta: string }
  | { t: 'thinking'; delta: string }
  | { t: 'tool'; id: string; name: string; input: unknown }
  | { t: 'tool_result'; id: string; output: string; error?: boolean }
  | { t: 'usage'; usage: Partial<Usage>; cost?: number; model?: string; durationMs?: number }
  | { t: 'done'; ok: boolean; summary?: string }
  | { t: 'error'; message: string };

export interface Usage {
  input: number; output: number; cacheRead: number; cacheWrite: number; reasoning: number;
  /** Kiro bills in credits rather than tokens. */
  credits?: number;
  /** Kiro reports how full the context window is. */
  contextPct?: number;
}
export interface MsgMeta { model?: string; usage?: Usage; /** USD; estimated unless the CLI reports it. */ cost?: number; costEstimated?: boolean; endTs?: number }

export type Block =
  | { type: 'text'; text: string }
  | { type: 'thinking'; text: string }
  | { type: 'tool'; id: string; name: string; input: unknown; output?: string; error?: boolean; durationMs?: number };

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  ts: number | null;
  blocks: Block[];
  meta?: MsgMeta;
  /** Set on a marker (no blocks) where the CLI compacted the conversation: tokens in context before and after. */
  compact?: { pre: number; post: number };
}

export interface TurnOptions {
  agent: Agent;
  prompt: string;
  /** Composed system prompt (agent prompt + skills). */
  instructions: string;
  /** The session already received older instructions; send the new ones before this message. */
  refreshInstructions?: boolean;
  /** Hive MCP tool groups this agent gets (`dispatch`, `channel`); empty means no hive MCP at all. */
  mcpCaps: string[];
  /** Reasoning effort for this turn (`low`/`medium`/`high`); unset keeps the CLI's default. */
  effort?: string;
  signal: AbortSignal;
}
