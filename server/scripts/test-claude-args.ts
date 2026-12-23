// The arguments and the stdin Claude Code really gets (no model): the base flags and what each permission adds, resume, model and effort,
// the instructions only as the system prompt in a new session and as an update inside the message of a resumed one, the browser,
// the hive MCP config, the inbox folder, the Claude Code settings (autocompact, spending limit, fallback model), the error of a turn stopped by its
// spending limit and the model a turn reports when it used several. A stub `claude` on PATH records each call.
//   HIVE_AM_HOME=$(mktemp -d) npx tsx scripts/test-claude-args.ts
import './_guard.js';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DATA_DIR } from '../src/db.js';
import { CLAUDE_EDIT_DENY, runClaude } from '../src/providers/claude.js';
import { learnWindows } from '../src/context.js';
import type { StreamEvent } from '../src/types.js';
import { inboxDir } from '../src/connections/files.js';

let fail = 0;
const check = (ok: boolean, what: string) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) fail++; };

// The stub writes its arguments one per line and its stdin to files, then answers like `claude -p` does.
const dir = mkdtempSync(join(tmpdir(), 'cargs-'));
const argsFile = join(dir, 'args'), stdinFile = join(dir, 'stdin'), answerFile = join(dir, 'answer');
const f = join(dir, 'claude');
// It answers with the lines of `answer` when that file exists, else with a plain successful result.
writeFileSync(f, `#!/bin/sh\nprintf '%s\\n' "$@" > "${argsFile}"\ncat > "${stdinFile}"\nif [ -f "${answerFile}" ]; then cat "${answerFile}"; else echo '{"session_id":"s","type":"result","result":"ok"}'; fi\n`);
chmodSync(f, 0o755);
process.env.PATH = `${dir}:${process.env.PATH}`;

const base: any = { id: 'claude-args', name: 'c', cwd: dir, model: '', permission: 'acceptEdits', session_id: null, browser: false, autocompact: '', max_budget_usd: 0, fallback_model: '' };
const run = async (a: Record<string, unknown> = {}, o: Record<string, unknown> = {}) => {
  const events: StreamEvent[] = [];
  for await (const ev of runClaude({ agent: { ...base, ...a }, prompt: 'hello there', signal: new AbortController().signal, instructions: '', mcpCaps: [], refreshInstructions: false, ...o } as any)) events.push(ev);
  return { args: readFileSync(argsFile, 'utf8').split('\n').slice(0, -1), stdin: readFileSync(stdinFile, 'utf8'), events };
};
const after = (args: string[], flag: string) => (args.includes(flag) ? args[args.indexOf(flag) + 1] : undefined);

// ---- 1. the base flags of a new session ----
let { args } = await run();
check(args.join(' ') === ['-p', '--output-format', 'stream-json', '--verbose', '--include-partial-messages', '--permission-mode', 'acceptEdits', '--disallowedTools', ...CLAUDE_EDIT_DENY].join(' '),
  'a new acceptEdits session runs with the base flags and the protected files denied, nothing else');
check(['--resume', '--model', '--effort', '--chrome', '--mcp-config', '--append-system-prompt', '--allowedTools', '--add-dir', '--autocompact', '--max-budget-usd', '--fallback-model'].every((x) => !args.includes(x)),
  'and with no resume, model, effort, browser, MCP, instructions, extra folder, autocompact, spending limit or fallback model');

// ---- 2. the other permissions ----
for (const permission of ['plan', 'bypassPermissions']) {
  ({ args } = await run({ permission }));
  check(after(args, '--permission-mode') === permission && !args.includes('--disallowedTools'), `${permission}: --permission-mode ${permission} and no --disallowedTools`);
}

// ---- 3. resume, model, effort ----
({ args } = await run({ session_id: 's1', model: 'sonnet' }, { effort: 'high' }));
check(after(args, '--resume') === 's1' && after(args, '--model') === 'sonnet' && after(args, '--effort') === 'high', 'a session adds --resume, a model --model and an effort --effort');

// ---- 4. the instructions as the system prompt ----
({ args } = await run({}, { instructions: 'RULES' }));
check(after(args, '--append-system-prompt') === 'RULES', 'a new session gets the instructions with --append-system-prompt');
({ args } = await run({ session_id: 's1' }, { instructions: 'RULES' }));
check(after(args, '--append-system-prompt') === 'RULES', 'so does a resumed one (the CLI ignores it there)');
({ args } = await run({}, { instructions: '' }));
check(!args.includes('--append-system-prompt'), 'no flag when there are no instructions');

// ---- 5. stdin of a new session: the message alone ----
let { stdin } = await run({}, { instructions: 'RULES' });
check(stdin === 'hello there' && !stdin.includes('<instructions'), 'a new session gets the message as it is, without the instructions a second time');

// ---- 6. stdin of a resumed session ----
({ stdin } = await run({ session_id: 's1' }, { instructions: 'RULES', refreshInstructions: false }));
check(stdin === 'hello there', 'a resumed session whose instructions did not change gets the message alone');
({ stdin } = await run({ session_id: 's1' }, { instructions: 'RULES', refreshInstructions: true }));
check(stdin.startsWith('<instructions update="true">') && stdin.split('RULES').length === 2 && stdin.endsWith('hello there'), 'one whose instructions changed gets them once, as an update before the message');

// ---- 7. the browser ----
({ args } = await run({ browser: true }));
check(args.includes('--chrome') && after(args, '--allowedTools') === 'mcp__claude-in-chrome', 'the Browser switch adds --chrome and allows mcp__claude-in-chrome');
({ args } = await run({ browser: true, permission: 'plan' }));
check(!args.includes('--chrome') && !args.includes('mcp__claude-in-chrome'), 'but not in read-only mode');

// ---- 8. the hive MCP tools ----
({ args } = await run({}, { mcpCaps: ['dispatch'] }));
const file = after(args, '--mcp-config');
const cfg = file && existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null;
check(file === join(DATA_DIR, 'mcp', `${base.id}.json`) && cfg?.mcpServers?.hive?.env?.HIVE_CAPS === 'dispatch', '--mcp-config points at the agent\'s file, whose hive server gets the caps');
check(after(args, '--allowedTools') === 'mcp__hive', 'and mcp__hive is allowed');
({ args } = await run({ browser: true }, { mcpCaps: ['dispatch', 'channel'] }));
check(args.filter((x) => x === '--allowedTools').length === 1 && args.slice(args.indexOf('--allowedTools') + 1).join(' ') === 'mcp__claude-in-chrome mcp__hive', 'with the browser too, both follow one --allowedTools, the last option group');

// ---- 9. the inbox folder ----
mkdirSync(inboxDir('claude-inbox'), { recursive: true });
({ args } = await run({ id: 'claude-inbox' }));
check(after(args, '--add-dir') === inboxDir('claude-inbox'), 'an existing inbox folder is added with --add-dir');

// ---- 10. the Claude Code settings ----
({ args } = await run({ autocompact: 'auto' }));
check(after(args, '--autocompact') === 'auto', 'autocompact "auto" passes --autocompact auto');
({ args } = await run({ autocompact: '500000' }));
check(after(args, '--autocompact') === '500000', 'autocompact 500000 passes --autocompact 500000');
({ args } = await run({ max_budget_usd: 2.5 }));
check(after(args, '--max-budget-usd') === '2.5', 'a spending limit of 2.5 passes --max-budget-usd 2.5');
({ args } = await run({ max_budget_usd: 0, autocompact: '', fallback_model: '' }));
check(!args.includes('--max-budget-usd') && !args.includes('--autocompact') && !args.includes('--fallback-model'), 'a limit of 0 and empty autocompact and fallback pass nothing');
({ args } = await run({ model: 'opus', fallback_model: 'sonnet' }));
check(after(args, '--fallback-model') === 'sonnet' && after(args, '--model') === 'opus', 'fallback model "sonnet" passes --fallback-model sonnet, next to --model');
({ args } = await run({ autocompact: 'auto', max_budget_usd: 1, fallback_model: 'sonnet', session_id: 's1' }));
check(after(args, '--autocompact') === 'auto' && after(args, '--max-budget-usd') === '1' && after(args, '--fallback-model') === 'sonnet' && after(args, '--resume') === 's1', 'the three go together, also on a resumed session');

// An autocompact larger than the model's known window is left out of the turn, with a line in the log.
learnWindows('claude', { 'small-model': 200_000 });
const warned: string[] = []; const warn = console.warn; console.warn = (m: string) => { warned.push(String(m)); };
({ args } = await run({ model: 'small-model', autocompact: '500000' }));
console.warn = warn;
check(!args.includes('--autocompact') && warned.some((w) => w.includes('[autocompact]') && w.includes('500000')), 'an autocompact larger than the known window is not passed, and is logged');
({ args } = await run({ model: 'small-model', autocompact: '150000' }));
check(after(args, '--autocompact') === '150000', 'one within the window is passed');
({ args } = await run({ model: 'brand-new-model', autocompact: '5000000' }));
check(after(args, '--autocompact') === '5000000', 'with a window that is not known it is passed as it is');

// ---- 11. a turn stopped by its spending limit, and other errors ----
const answer = (...lines: unknown[]) => writeFileSync(answerFile, lines.map((l) => JSON.stringify(l)).join('\n') + '\n');
const errorOf = (events: StreamEvent[]) => events.find((e): e is Extract<StreamEvent, { t: 'error' }> => e.t === 'error')?.message;
answer({ type: 'result', is_error: true, subtype: 'error_max_budget_usd', session_id: 's' });
let { events } = await run({ max_budget_usd: 2.5 });
check(/spending limit of \$2\.50/.test(errorOf(events) ?? '') && events.some((e) => e.t === 'session'), 'a result stopped by the limit, with no text, is the spending limit error with the amount (and the session is kept)');
answer({ type: 'result', is_error: true, subtype: 'error_during_execution', errors: ['boom', { message: 'bang' }], session_id: 's' });
({ events } = await run());
check(errorOf(events) === 'boom\nbang', 'an error result with no text says its errors');
answer({ type: 'result', is_error: true, result: 'API Error: 500', session_id: 's' });
({ events } = await run());
check(errorOf(events) === 'API Error: 500', 'an error result with text says that text');
answer({ type: 'result', is_error: true, session_id: 's' });
({ events } = await run());
check(errorOf(events) === 'Claude returned an error', 'one with nothing at all keeps the generic error');

// ---- 12. the model a turn reports ----
const usage = { input_tokens: 1, output_tokens: 1 };
answer({ type: 'result', result: 'ok', session_id: 's', usage, modelUsage: { 'claude-opus-5-1': { inputTokens: 10, outputTokens: 5, contextWindow: 1_000_000 }, 'claude-sonnet-5-1': { inputTokens: 900, outputTokens: 300, contextWindow: 1_000_000 } } });
({ events } = await run());
const modelOf = (events: StreamEvent[]) => events.find((e): e is Extract<StreamEvent, { t: 'usage' }> => e.t === 'usage')?.model;
check(modelOf(events) === 'claude-sonnet-5-1', 'with two models in modelUsage, the one with the most tokens is the model of the turn');
answer({ type: 'result', result: 'ok', session_id: 's', usage, modelUsage: { 'claude-opus-5-1': {}, 'claude-haiku-4-5': {} } });
({ events } = await run());
check(modelOf(events) === 'claude-opus-5-1', 'with no counts, the first one');
rmSync(answerFile);

console.log(fail ? `\n${fail} FAILED` : '\nall passed');
process.exit(fail ? 1 : 0);
