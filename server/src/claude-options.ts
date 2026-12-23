import { contextWindow } from './context.js';
import type { Agent, Provider } from './types.js';

/**
 * Three settings of a Claude Code agent that become flags of `claude -p`: the context size at which it compacts (`--autocompact`), a spending
 * limit for each turn (`--max-budget-usd`) and the model it falls back to when the main one is overloaded (`--fallback-model`). Empty (or 0 for
 * the limit) means the flag is not passed, so the CLI's own default applies. They exist only for Claude Code: any other provider keeps them empty.
 */
export interface ClaudeOptions { autocompact: string; max_budget_usd: number; fallback_model: string }
export const CLAUDE_OPTION_FIELDS = ['autocompact', 'max_budget_usd', 'fallback_model'] as const;
export const NO_CLAUDE_OPTIONS: ClaudeOptions = { autocompact: '', max_budget_usd: 0, fallback_model: '' };

/** Bounds of `--autocompact` in tokens (the CLI refuses less than 100k) and of the spending limit in USD. */
export const AUTOCOMPACT_MIN = 100_000, AUTOCOMPACT_MAX = 10_000_000, BUDGET_MAX = 10_000;
/** What a model id can look like (`sonnet`, `claude-opus-5-1`, `claude-sonnet-4-5[1m]`, `us.anthropic.claude-...:0`, `vertex/model`). */
const MODEL_ID = /^[A-Za-z0-9._:[\]/-]{1,100}$/;

const unset = (v: unknown) => v === undefined || v === null || v === '';

/** The stored form of an autocompact value: '' (not set), 'auto', or the token count as digits. Null when it is none of those. */
export function normalizeAutocompact(v: unknown): string | null {
  if (unset(v)) return '';
  const s = typeof v === 'number' ? String(v) : typeof v === 'string' ? v.trim().toLowerCase() : null;
  if (s === null) return null;
  if (s === 'auto') return 'auto';
  if (!/^\d+$/.test(s)) return null;
  const n = Number(s);
  return n >= AUTOCOMPACT_MIN && n <= AUTOCOMPACT_MAX ? String(n) : null;
}

/** The stored form of a spending limit: 0 (no limit) or a number above 0 and up to BUDGET_MAX. Null when it is not. */
export function normalizeBudget(v: unknown): number | null {
  if (unset(v)) return 0;
  if (typeof v !== 'number' || !Number.isFinite(v)) return null;
  return v === 0 || (v > 0 && v <= BUDGET_MAX) ? v : null;
}

/** Why one of these settings cannot be stored for this provider and model, or null when they all can. Fields not given are not checked. */
export function checkClaudeOptions(provider: Provider, model: string, o: Partial<Record<keyof ClaudeOptions, unknown>>): string | null {
  const given = CLAUDE_OPTION_FIELDS.filter((k) => o[k] !== undefined);
  if (provider !== 'claude') {
    const set = given.filter((k) => !unset(o[k]) && o[k] !== 0);
    return set.length ? `${set.join(', ')} ${set.length > 1 ? 'are Claude Code settings' : 'is a Claude Code setting'}: leave ${set.length > 1 ? 'them' : 'it'} empty for ${provider}.` : null;
  }
  if (o.autocompact !== undefined) {
    const ac = normalizeAutocompact(o.autocompact);
    if (ac === null) return `autocompact must be empty, "auto" or a number of tokens from ${AUTOCOMPACT_MIN} to ${AUTOCOMPACT_MAX}`;
    const win = ac && ac !== 'auto' ? contextWindow('claude', model) : null;
    if (win && Number(ac) > win) return `autocompact ${ac} is larger than the context window of ${model} (${win} tokens).`;
  }
  if (o.max_budget_usd !== undefined && normalizeBudget(o.max_budget_usd) === null) return `max_budget_usd must be empty, 0 (no limit) or a number above 0 and up to ${BUDGET_MAX}`;
  if (o.fallback_model !== undefined && !unset(o.fallback_model)) {
    const f = o.fallback_model;
    if (typeof f !== 'string' || !MODEL_ID.test(f)) return 'fallback_model must be a model id of up to 100 letters, digits and . _ : [ ] / -';
    if (f === model) return 'The fallback model cannot be the same as the main model.';
  }
  return null;
}

/** The values as they are stored: normalized, and empty for a provider that is not Claude Code. Only the fields given are returned. */
export function storedClaudeOptions(provider: Provider, o: Partial<Record<keyof ClaudeOptions, unknown>>): Partial<ClaudeOptions> {
  const out: Partial<ClaudeOptions> = {};
  const claude = provider === 'claude';
  if (o.autocompact !== undefined) out.autocompact = claude ? normalizeAutocompact(o.autocompact) ?? '' : '';
  if (o.max_budget_usd !== undefined) out.max_budget_usd = claude ? normalizeBudget(o.max_budget_usd) ?? 0 : 0;
  if (o.fallback_model !== undefined) out.fallback_model = claude && typeof o.fallback_model === 'string' ? o.fallback_model : '';
  return out;
}

/**
 * The flags a turn of this agent adds to `claude -p`. An autocompact value larger than the model's known window (the model changed, or its
 * window was learned later) is left out with a line in the log instead of failing the turn, like an effort the model does not take.
 */
export function claudeOptionArgs(agent: Pick<Agent, 'name' | 'model'> & Partial<ClaudeOptions>): string[] {
  const args: string[] = [];
  const ac = agent.autocompact ?? '';
  if (ac) {
    const win = ac === 'auto' ? null : contextWindow('claude', agent.model);
    if (win && Number(ac) > win) console.warn(`[autocompact] ${agent.name}: ${ac} is larger than the context window of ${agent.model} (${win} tokens): the turn runs with the CLI's own default`);
    else args.push('--autocompact', ac);
  }
  if (agent.max_budget_usd && agent.max_budget_usd > 0) args.push('--max-budget-usd', String(agent.max_budget_usd));
  if (agent.fallback_model && agent.fallback_model !== agent.model) args.push('--fallback-model', agent.fallback_model);
  return args;
}

/** What the person reads when a turn was stopped by its spending limit. */
export const budgetMessage = (limit: number): string =>
  `This turn reached its spending limit${limit > 0 ? ` of $${limit.toFixed(2)}` : ''} and was stopped. The conversation continues on the next message. Raise the limit in the agent settings.`;
