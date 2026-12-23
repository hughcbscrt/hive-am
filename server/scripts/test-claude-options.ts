// The Claude Code settings of an agent (autocompact, spending limit per turn, fallback model), no model and no server: what is valid, what the
// services store and refuse (create, update, spawn from a type, clone), that another provider empties them, and what a failed delegation keeps.
//   HIVE_AM_HOME=$(mktemp -d) npx tsx scripts/test-claude-options.ts
import './_guard.js';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const { agents, types } = await import('../src/db.js');
const { checkClaudeOptions, normalizeAutocompact, normalizeBudget, budgetMessage } = await import('../src/claude-options.js');
const { cloneAgent, createAgent, spawnFromType, updateAgent } = await import('../src/services/agents.js');
const { validateAgentInput } = await import('../src/http/validate.js');
const { learnWindows } = await import('../src/context.js');
const { dispatchResult } = await import('../src/runtime.js');

let fail = 0;
const check = (ok: boolean, what: string) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) fail++; };
const refused = (fn: () => unknown, re?: RegExp) => { try { fn(); return false; } catch (e) { return !re || re.test(e instanceof Error ? e.message : String(e)); } };
const cwd = mkdtempSync(join(tmpdir(), 'copts-'));
learnWindows('claude', { 'small-model': 200_000 });

// ---- 1. autocompact ----
check(normalizeAutocompact('') === '' && normalizeAutocompact(undefined) === '' && normalizeAutocompact(null) === '', 'empty autocompact is not set');
check(normalizeAutocompact('auto') === 'auto' && normalizeAutocompact(' AUTO ') === 'auto', '"auto" is valid');
check(normalizeAutocompact('100000') === '100000' && normalizeAutocompact(10_000_000) === '10000000' && normalizeAutocompact('500000') === '500000', 'the bounds 100000 and 10000000 are valid, as text or number');
check([99_999, '99999', 10_000_001, '10000001', 'abc', '500k', '1.5m', '200000.5', -1, ' ', true].every((v) => normalizeAutocompact(v) === null), 'below 100000, above 10000000, shorthands, decimals and other values are not');
check(checkClaudeOptions('claude', 'small-model', { autocompact: '500000' })?.includes('context window') === true, 'an autocompact larger than the known window is refused');
check(checkClaudeOptions('claude', 'small-model', { autocompact: '200000' }) === null && checkClaudeOptions('claude', 'small-model', { autocompact: 'auto' }) === null, 'one equal to the window, or auto, is not');
check(checkClaudeOptions('claude', '', { autocompact: '5000000' }) === null && checkClaudeOptions('claude', 'brand-new', { autocompact: '5000000' }) === null, 'with no model or an unknown window it is accepted');

// ---- 2. spending limit ----
check(normalizeBudget(0) === 0 && normalizeBudget('') === 0 && normalizeBudget(null) === 0 && normalizeBudget(undefined) === 0, '0, empty and null are no limit');
check(normalizeBudget(2.5) === 2.5 && normalizeBudget(10_000) === 10_000 && normalizeBudget(0.01) === 0.01, 'above 0 and up to 10000 are valid');
check([-1, 10_000.01, 'abc', '2.5', Number.NaN, Number.POSITIVE_INFINITY].every((v) => normalizeBudget(v) === null), 'negative, above 10000, text and not finite are not');
check(budgetMessage(2.5).includes('spending limit of $2.50') && budgetMessage(2.5).includes('agent settings'), 'the limit message says the amount and where to raise it');

// ---- 3. fallback model ----
check(checkClaudeOptions('claude', 'opus', { fallback_model: 'sonnet' }) === null && checkClaudeOptions('claude', 'opus', { fallback_model: 'claude-sonnet-4-5[1m]' }) === null
  && checkClaudeOptions('claude', 'opus', { fallback_model: 'us.anthropic.claude-sonnet-4-5:0' }) === null && checkClaudeOptions('claude', 'opus', { fallback_model: '' }) === null, 'a model id (with [ ] . : / -) or empty is valid');
check(checkClaudeOptions('claude', 'sonnet', { fallback_model: 'sonnet' })?.includes('same as the main model') === true, 'the same model as the agent is refused');
check(['son net', 'a;b', 'x'.repeat(101), 'opus,sonnet', 'é'].every((v) => checkClaudeOptions('claude', 'opus', { fallback_model: v }) !== null), 'spaces, other characters, a list and more than 100 characters are refused');

// ---- 4. only Claude Code ----
for (const provider of ['opencode', 'kiro', 'cursor'] as const) {
  check(checkClaudeOptions(provider, '', { autocompact: 'auto' }) !== null && checkClaudeOptions(provider, '', { max_budget_usd: 1 }) !== null && checkClaudeOptions(provider, '', { fallback_model: 'x' }) !== null, `${provider}: any value is refused`);
  check(checkClaudeOptions(provider, '', { autocompact: '', max_budget_usd: 0, fallback_model: '' }) === null, `${provider}: empty ones are accepted`);
}

// ---- 5. the request shape (validate) ----
check(refused(() => validateAgentInput({ name: 'x', max_budget_usd: 'abc' }, true), /max_budget_usd/) && refused(() => validateAgentInput({ name: 'x', autocompact: {} }, true), /autocompact/)
  && refused(() => validateAgentInput({ name: 'x', fallback_model: 5 }, true), /fallback_model/), 'a request with the wrong types is refused');
check(!refused(() => validateAgentInput({ name: 'x', max_budget_usd: null, autocompact: null, fallback_model: null }, true)) && !refused(() => validateAgentInput({ name: 'x', max_budget_usd: '' }, true)), 'null and empty are accepted');

// ---- 6. the services: create, update, spawn ----
const a = createAgent({ name: 'cl', role: 'worker', provider: 'claude', model: 'opus', cwd, autocompact: 'AUTO', max_budget_usd: 2.5, fallback_model: 'sonnet' });
check(a.autocompact === 'auto' && a.max_budget_usd === 2.5 && a.fallback_model === 'sonnet', 'a Claude agent is created with the three, autocompact normalized');
check(refused(() => createAgent({ name: 'bad1', role: 'worker', provider: 'claude', model: 'opus', cwd, autocompact: '50000' }), /autocompact/) && !agents.byName('bad1'), 'creating with an invalid autocompact is refused');
check(refused(() => createAgent({ name: 'bad2', role: 'worker', provider: 'claude', model: 'opus', cwd, max_budget_usd: -1 }), /max_budget_usd/), 'a negative limit is refused');
check(refused(() => createAgent({ name: 'bad3', role: 'worker', provider: 'claude', model: 'opus', cwd, fallback_model: 'opus' }), /same as the main/), 'a fallback equal to the model is refused');
check(refused(() => createAgent({ name: 'bad4', role: 'worker', provider: 'opencode', model: '', cwd, max_budget_usd: 1 }), /Claude Code/), 'any value on an OpenCode agent is refused');
const oc = createAgent({ name: 'oc', role: 'worker', provider: 'opencode', model: '', cwd, autocompact: '', max_budget_usd: 0, fallback_model: '' });
check(oc.autocompact === '' && oc.max_budget_usd === 0 && oc.fallback_model === '', 'empty ones on an OpenCode agent are accepted');

check(updateAgent(a.id, { autocompact: '500000' })!.autocompact === '500000', 'updating sets a new autocompact');
check(refused(() => updateAgent(a.id, { autocompact: '10000001' })) && agents.get(a.id)!.autocompact === '500000', 'an invalid one is refused and nothing changes');
check(updateAgent(a.id, { model: 'small-model' })!.autocompact === '', 'a new model whose window is smaller clears the saved autocompact');
updateAgent(a.id, { model: 'opus', autocompact: 'auto' });
check(refused(() => updateAgent(a.id, { fallback_model: 'opus' }), /same as the main/), 'a fallback equal to the model is refused on update');
check(updateAgent(a.id, { model: 'sonnet' })!.fallback_model === '' && agents.get(a.id)!.max_budget_usd === 2.5, 'changing the model to the fallback clears the fallback (the rest stays)');
updateAgent(a.id, { fallback_model: 'haiku' });
check(refused(() => updateAgent(a.id, { provider: 'kiro', max_budget_usd: 3 }), /Claude Code/), 'sending a value together with another provider is refused');
const k = updateAgent(a.id, { provider: 'kiro' })!;
check(k.autocompact === '' && k.max_budget_usd === 0 && k.fallback_model === '', 'changing the provider to Kiro empties the three');
updateAgent(a.id, { provider: 'claude', model: 'opus', autocompact: 'auto', max_budget_usd: 1, fallback_model: 'sonnet' });
const cu = updateAgent(a.id, { provider: 'cursor', autocompact: '', max_budget_usd: 0, fallback_model: '' })!;
check(cu.autocompact === '' && cu.max_budget_usd === 0 && cu.fallback_model === '', 'and to Cursor, with the form sending them empty');

const t = types.create({ name: 'Coder', role: 'worker', provider: 'claude', model: 'opus' });
const sp = spawnFromType(t, { name: 'sp', cwd, max_budget_usd: 4, fallback_model: 'sonnet' });
check(sp.max_budget_usd === 4 && sp.fallback_model === 'sonnet' && sp.autocompact === '', 'spawning from a type takes the settings the request sends');
check(refused(() => spawnFromType(t, { name: 'sp2', cwd, autocompact: 'abc' }), /autocompact/) && !agents.byName('sp2'), 'and refuses invalid ones');
check(spawnFromType(t, { name: 'sp3', cwd }).max_budget_usd === 0, 'a type lends none of them');

// ---- 7. a clone copies them ----
const src = createAgent({ name: 'src', role: 'worker', provider: 'claude', model: 'opus', cwd, autocompact: '300000', max_budget_usd: 7.5, fallback_model: 'sonnet' });
const cl = cloneAgent(src.id, { name: 'src-clone' });
check(cl.autocompact === '300000' && cl.max_budget_usd === 7.5 && cl.fallback_model === 'sonnet', 'a clone copies autocompact, spending limit and fallback model');

// ---- 8. what a delegation stores ----
const limit = budgetMessage(2.5);
check(dispatchResult({ ok: false, text: 'half done', error: limit }) === `${limit}\n\nPartial output:\nhalf done`, 'a failed delegation keeps the error first, then the partial output');
check(dispatchResult({ ok: false, text: '', error: limit }) === limit, 'with no partial output, the error alone');
check(dispatchResult({ ok: true, text: 'all done' }) === 'all done', 'a finished one keeps its answer');
check(dispatchResult({ ok: false, text: 'so far', error: 'Stopped' }) === 'so far' && dispatchResult({ ok: false, text: '', error: 'Stopped' }) === 'Stopped', 'a stopped one keeps what it wrote, as before');

console.log(fail ? `\n${fail} FAILED` : '\nall passed');
process.exit(fail ? 1 : 0);
