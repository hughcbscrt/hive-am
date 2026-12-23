import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import type { StreamEvent, TurnOptions } from '../types.js';
import { flattenText, spawnJson } from './spawn.js';
import { DATA_DIR } from '../db.js';
import { dispatchMcpConfig } from '../mcp-config.js';
import { existsSync } from 'node:fs';
import { inboxDir } from '../connections/files.js';
import { withInstructions } from './preamble.js';
import { learnWindows } from '../context.js';
import { budgetMessage, claudeOptionArgs } from '../claude-options.js';

/** What editing a project must not touch: the repository's own data and private keys (.env stays editable, like in OpenCode). */
export const CLAUDE_EDIT_DENY = ['Edit(**/.git/**)', 'Edit(**/*.pem)', 'Edit(**/*.key)'];

/** Claude Code: `claude -p` with stream-json; the prompt goes through stdin, the session is resumed by id. */
export async function* runClaude(o: TurnOptions): AsyncGenerator<StreamEvent> {
  const { agent } = o;
  const args = ['-p', '--output-format', 'stream-json', '--verbose', '--include-partial-messages', '--permission-mode', agent.permission];
  if (agent.permission === 'acceptEdits') args.push('--disallowedTools', ...CLAUDE_EDIT_DENY);
  if (agent.session_id) args.push('--resume', agent.session_id);
  if (agent.model) args.push('--model', agent.model);
  if (o.effort) args.push('--effort', o.effort);
  args.push(...claudeOptionArgs(agent));
  // Files people sent through a connection live outside the working folder; let the agent read them.
  if (existsSync(inboxDir(agent.id))) args.push('--add-dir', inboxDir(agent.id));
  // The system prompt of a session is fixed when it starts: `--append-system-prompt` is ignored on `--resume`. A new session gets the
  // instructions only as the system prompt; a resumed conversation whose instructions changed (skills, team, notebook…) gets them as an update inside the message.
  if (o.instructions) args.push('--append-system-prompt', o.instructions);
  const prompt = agent.session_id ? withInstructions(o.prompt, o.instructions, true, o.refreshInstructions) : o.prompt;
  // Agents with the Browser switch on drive the person's Chrome through its extension; `-p` has nobody to approve each call, so the tools are allowed up front.
  const allowed: string[] = [];
  if (agent.browser && agent.permission !== 'plan') { args.push('--chrome'); allowed.push('mcp__claude-in-chrome'); }
  if (o.mcpCaps.length) {
    const dir = join(DATA_DIR, 'mcp'); mkdirSync(dir, { recursive: true });
    const file = join(dir, `${agent.id}.json`);
    writeFileSync(file, JSON.stringify(dispatchMcpConfig(agent.id, o.mcpCaps)));
    args.push('--mcp-config', file); allowed.push('mcp__hive');
  }
  if (allowed.length) args.push('--allowedTools', ...allowed);

  const toolNames = new Map<string, string>();
  let streamedText = false;
  let sawSession = false;

  for await (const ev of spawnJson({ cmd: 'claude', args, cwd: agent.cwd, stdin: prompt, signal: o.signal })) {
    if (ev.session_id && !sawSession) { sawSession = true; yield { t: 'session', sessionId: ev.session_id }; }

    if (ev.type === 'stream_event') {
      const d = ev.event?.delta;
      if (ev.event?.type === 'content_block_delta' && d) {
        if (d.type === 'text_delta' && d.text) { streamedText = true; yield { t: 'text', delta: d.text }; }
        else if (d.type === 'thinking_delta' && d.thinking) yield { t: 'thinking', delta: d.thinking };
      }
    } else if (ev.type === 'assistant') {
      for (const b of ev.message?.content ?? []) {
        if (b.type === 'tool_use') { toolNames.set(b.id, b.name); yield { t: 'tool', id: b.id, name: b.name, input: b.input }; }
        else if (b.type === 'text' && !streamedText && b.text) yield { t: 'text', delta: b.text };
      }
      streamedText = false;
    } else if (ev.type === 'user') {
      const content = ev.message?.content;
      if (Array.isArray(content)) for (const b of content) {
        if (b.type === 'tool_result') yield { t: 'tool_result', id: b.tool_use_id, output: flattenText(b.content), error: !!b.is_error };
      }
    } else if (ev.type === 'result') {
      // The CLI says how big each model's window is: keep it, a saved conversation does not.
      learnWindows('claude', Object.fromEntries(Object.entries(ev.modelUsage ?? {}).map(([m, x]: [string, any]) => [m, Number(x?.contextWindow)])));
      const u = ev.usage;
      if (u) yield {
        t: 'usage', cost: ev.total_cost_usd, durationMs: ev.duration_ms, model: busiestModel(ev.modelUsage),
        usage: { input: u.input_tokens, output: u.output_tokens, cacheRead: u.cache_read_input_tokens, cacheWrite: u.cache_creation_input_tokens, reasoning: u.output_tokens_details?.thinking_tokens },
      };
      yield ev.is_error
        ? { t: 'error', message: resultError(ev, agent.max_budget_usd) }
        : { t: 'done', ok: true, summary: typeof ev.result === 'string' ? ev.result : undefined };
      return;
    }
  }
  yield { t: 'done', ok: true };
}

/**
 * The model that did the work of a turn. `modelUsage` has one entry per model it used: with a fallback model (or subagents) there can be several,
 * and the one with the most tokens is the one that answered. On a tie, or with no counts, the first one.
 */
export function busiestModel(modelUsage: unknown): string | undefined {
  if (!modelUsage || typeof modelUsage !== 'object') return undefined;
  let best: string | undefined, most = -1;
  for (const [m, x] of Object.entries(modelUsage as Record<string, { inputTokens?: unknown; outputTokens?: unknown } | null>)) {
    const n = (Number(x?.inputTokens) || 0) + (Number(x?.outputTokens) || 0);
    if (n > most) { best = m; most = n; }
  }
  return best;
}

/** Why a turn failed, from its `result` event: a turn stopped by its spending limit says so (that event carries no `result` text), else its text or `errors`. */
export function resultError(ev: { subtype?: unknown; result?: unknown; errors?: unknown }, limit: number): string {
  if (ev.subtype === 'error_max_budget_usd') return budgetMessage(limit);
  if (typeof ev.result === 'string' && ev.result.trim()) return ev.result;
  const errors = Array.isArray(ev.errors) ? ev.errors.map((e) => (typeof e === 'string' ? e : e && typeof e === 'object' && 'message' in e ? String(e.message) : '')).filter(Boolean) : [];
  return errors.length ? errors.join('\n') : 'Claude returned an error';
}
