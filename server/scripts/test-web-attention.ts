// Rules of the web's unread notices (web/lib/attentionRules.ts): when a turn leaves one, pruning, badge, title and dots. No model, no server.
// Usage: HIVE_AM_HOME=$(mktemp -d) npx tsx scripts/test-web-attention.ts
import './_guard.js';
import {
  MAX_AGE_MS, SNIPPET_MAX, addNotice, askedQuestion, attentionKind, attentionRank, badgeOf, dotState, markAll, markRead, needing, nextNeeding, orderedNotices, parseUnread,
  isSeen, pruneUnread, reasonOf, seenIds, shouldPrune, shouldRecord, snippetOf, statusLine, tabTitle, turnEnd,
  type StatusInput, type TurnLike, type Unread,
} from '../../web/lib/attentionRules.ts';
import { setCurrentLocale, translate } from '../../web/lib/i18n/core.ts';
import type { Dispatch } from '../../web/lib/types.ts';
let fail = 0;
const eq = (name: string, got: unknown, want: unknown) => { const ok = JSON.stringify(got) === JSON.stringify(want); console.log(ok ? 'PASS' : 'FAIL', name, ok ? '' : `got ${JSON.stringify(got)} want ${JSON.stringify(want)}`); if (!ok) fail++; };

const NOW = 1_800_000_000_000;
const turn = (over: Partial<TurnLike> = {}): TurnLike => ({ source: 'user', blocks: [{ type: 'text', text: 'All done.' }], ...over });

// turnEnd: the same condition that bumps `finished` in the store
eq('turnEnd: idle with a live turn is done', turnEnd('a', turn(), 'idle', false, NOW), { agentId: 'a', kind: 'done', source: 'user', at: NOW, snippet: 'All done.' });
eq('turnEnd: error with a live turn is error', turnEnd('a', turn({ error: 'boom' }), 'error', false, NOW)?.kind, 'error');
eq('turnEnd: no live turn, nothing', turnEnd('a', undefined, 'idle', false, NOW), null);
eq('turnEnd: running is not an end', turnEnd('a', turn(), 'running', false, NOW), null);
eq('turnEnd: silent (clearLive) is not an end', turnEnd('a', turn({ error: 'boom' }), 'idle', true, NOW), null);
eq('turnEnd: keeps the source', turnEnd('a', turn({ source: 'dispatch' }), 'idle', false, NOW)?.source, 'dispatch');
eq('turnEnd: an idle end does not use the error as excerpt', turnEnd('a', turn({ error: 'old' }), 'idle', false, NOW)?.snippet, 'All done.');

// shouldRecord
const end = (kind: 'done' | 'error', source: 'user' | 'dispatch', agentId = 'a') => ({ agentId, kind, source, at: NOW, snippet: '' });
eq('shouldRecord: seen, no', shouldRecord(end('done', 'user'), true), false);
eq('shouldRecord: seen error, no', shouldRecord(end('error', 'user'), true), false);
eq('shouldRecord: delegated and fine, no', shouldRecord(end('done', 'dispatch'), false), false);
eq('shouldRecord: delegated and failed, yes', shouldRecord(end('error', 'dispatch'), false), true);
eq('shouldRecord: own turn not seen, yes', shouldRecord(end('done', 'user'), false), true);

// seen: the route's agent, or the visible panels of the split view
eq('seenIds: the route only', seenIds('a', null), ['a']);
eq('seenIds: no agent route', seenIds(null, null), []);
eq('seenIds: the panels override the route', seenIds('a', ['a', 'b']), ['a', 'b']);
eq('seenIds: registered panels that do not hold the route agent', seenIds('x', ['a', 'b']), ['a', 'b']);
eq('seenIds: registered but empty (invitation): nobody', seenIds('a', []), []);
eq('isSeen: the non-active visible panel is seen', isSeen('b', seenIds('a', ['a', 'b']), true), true);
eq('isSeen: an agent in a hidden strip entry is not', isSeen('c', seenIds('a', ['a', 'b']), true), false);
eq('isSeen: the tab hidden, nobody', isSeen('a', seenIds('a', ['a', 'b']), false), false);
eq('isSeen: split view off, the route agent', [isSeen('a', seenIds('a', null), true), isSeen('b', seenIds('a', null), true)], [true, false]);
eq('turn end in the non-active visible panel: no notice', shouldRecord(end('done', 'user', 'b'), isSeen('b', seenIds('a', ['a', 'b']), true)), false);
eq('turn end in a hidden strip entry: a notice', shouldRecord(end('done', 'user', 'c'), isSeen('c', seenIds('a', ['a', 'b']), true)), true);
eq('turn end with the split view off on another agent: a notice', shouldRecord(end('done', 'user', 'b'), isSeen('b', seenIds('a', null), true)), true);

// addNotice: one per agent
let u: Unread = {};
u = addNotice(u, { ...end('done', 'user'), agentId: 'a', at: NOW - 10 });
u = addNotice(u, { ...end('error', 'user'), agentId: 'a', at: NOW, snippet: 'again' });
eq('addNotice: a second notice replaces the first', u, { a: { kind: 'error', at: NOW, snippet: 'again' } });
u = addNotice(addNotice(u, { ...end('done', 'user'), agentId: 'b' }), { ...end('done', 'user'), agentId: 'c' });
eq('addNotice: three agents, three notices', Object.keys(u).length, 3);
eq('markRead drops one', Object.keys(markRead(u, 'b')).sort(), ['a', 'c']);
eq('markRead of an unknown id keeps the same object', markRead(u, 'zz') === u, true);
eq('markAll empties', markAll(), {});
eq('orderedNotices: most recent first', orderedNotices({ x: { kind: 'done', at: 1, snippet: '' }, y: { kind: 'done', at: 3, snippet: '' }, z: { kind: 'done', at: 2, snippet: '' } }).map((n) => n.id), ['y', 'z', 'x']);

// pruneUnread
const ids = new Set(['a', 'b']);
eq('prune: an agent that no longer exists goes', Object.keys(pruneUnread({ a: { kind: 'done', at: NOW, snippet: '' }, gone: { kind: 'done', at: NOW, snippet: '' } }, ids, NOW)), ['a']);
eq('prune: exactly 7 days stays', Object.keys(pruneUnread({ a: { kind: 'done', at: NOW - MAX_AGE_MS, snippet: '' } }, ids, NOW)), ['a']);
eq('prune: 7 days and 1 ms goes', Object.keys(pruneUnread({ a: { kind: 'done', at: NOW - MAX_AGE_MS - 1, snippet: '' } }, ids, NOW)), []);
const many: Unread = {}; const all = new Set<string>();
for (let i = 0; i < 120; i++) { many[`g${i}`] = { kind: 'done', at: NOW - i * 1000, snippet: '' }; all.add(`g${i}`); }
const kept = pruneUnread(many, all, NOW);
eq('prune: 120 notices keep 100', Object.keys(kept).length, 100);
eq('prune: the 100 most recent are kept', Object.keys(kept).includes('g99') && !Object.keys(kept).includes('g100'), true);
eq('prune: nothing to drop keeps the same object', pruneUnread(kept, all, NOW) === kept, true);
eq('prune guard: not while the agents are loading', shouldPrune(false), false);
eq('prune guard: once they loaded', shouldPrune(true), true);

// snippetOf
eq('snippet: the last text block', snippetOf([{ type: 'text', text: 'first' }, { type: 'tool', id: '1', name: 'Read', input: {} }, { type: 'text', text: 'last' }]), 'last');
eq('snippet: whitespace collapsed', snippetOf([{ type: 'text', text: '  two\n\nlines\there  ' }]), 'two lines here');
const long = 'x'.repeat(SNIPPET_MAX + 1);
eq('snippet: 141 code points become 139 and an ellipsis', [Array.from(snippetOf([{ type: 'text', text: long }])).length, snippetOf([{ type: 'text', text: long }]).endsWith('…')], [SNIPPET_MAX, true]);
eq('snippet: exactly 140 stays whole', snippetOf([{ type: 'text', text: 'y'.repeat(SNIPPET_MAX) }]), 'y'.repeat(SNIPPET_MAX));
eq('snippet: an error uses its message', snippetOf([{ type: 'text', text: 'partial' }], 'The CLI failed'), 'The CLI failed');
eq('snippet: no text is empty', snippetOf([{ type: 'thinking', text: 'hmm' }]), '');
const emoji = '🐝'.repeat(SNIPPET_MAX + 5);
const cut = snippetOf([{ type: 'text', text: emoji }]);
eq('snippet: an emoji is never split', [Array.from(cut).length, Array.from(cut).slice(0, -1).every((c) => c === '🐝')], [SNIPPET_MAX, true]);

// badgeOf and tabTitle
const n = (k: number, kind: 'done' | 'error' = 'done'): Unread => Object.fromEntries(Array.from({ length: k }, (_, i) => [`n${i}`, { kind, at: NOW, snippet: '' }]));
eq('badge: none at 0', badgeOf({}), { count: 0, text: '0', tone: null });
eq('title: 0 is just hive-am', tabTitle(0), 'hive-am');
eq('title: 1', tabTitle(1), '(1) hive-am');
eq('badge: 99 says 99', badgeOf(n(99)).text, '99');
eq('badge: 100 says 99+', badgeOf(n(100)).text, '99+');
eq('title: 100 says 99+', tabTitle(100), '(99+) hive-am');
eq('badge: all done is ok', badgeOf(n(3)).tone, 'ok');
eq('badge: one error makes it err', badgeOf({ ...n(3), e: { kind: 'error', at: NOW, snippet: '' } }).tone, 'err');

// dotState
const done = { kind: 'done' as const, at: NOW, snippet: '' }, failed = { kind: 'error' as const, at: NOW, snippet: '' };
eq('dot: running beats an error notice', dotState('running', failed), 'running');
eq('dot: running beats an unread one', dotState('running', done), 'running');
eq('dot: error status beats unread', dotState('error', done), 'err');
eq('dot: error notice on an idle agent', dotState('idle', failed), 'err');
eq('dot: done and idle is unread', dotState('idle', done), 'unread');
eq('dot: nothing', dotState('idle'), null);

eq('dot: done with ask on an idle agent asks', dotState('idle', { ...done, ask: true }), 'ask');
eq('dot: running beats ask', dotState('running', { ...done, ask: true }), 'running');
eq('dot: error status beats ask', dotState('error', { ...done, ask: true }), 'err');
eq('dot: ask beats plain unread (same agent, newer notice)', [dotState('idle', { ...done, ask: true }), dotState('idle', done)], ['ask', 'unread']);

// askedQuestion: a heuristic, worded "seems to ask you something"
const txt = (text: string) => [{ type: 'text' as const, text }];
const tool = (name: string) => ({ type: 'tool' as const, id: 't', name, input: {} });
for (const q of ['¿Lo despliego?', 'Listo. ¿Procedo?', 'Do you want me to continue?', 'Shall I merge it?)', '**¿Lo subo?**', '¿Seguimos? 🙂', 'Hecho.\n\n¿Lo publico? ', '¿Sigo？', '"Ready?"'])
  eq(`asks: ${JSON.stringify(q)}`, askedQuestion(txt(q)), true);
for (const q of ['Listo.', 'Dime si quieres que continúe.', '¿Por qué falló? Porque faltaba la clave.', '¿Lo subo?\n\nYa quedó subido.', ''])
  eq(`does not ask: ${JSON.stringify(q)}`, askedQuestion(txt(q)), false);
eq('asks: a last AskUserQuestion call', askedQuestion([...txt('Necesito saber algo.'), tool('AskUserQuestion')]), true);
eq('asks: an MCP AskUserQuestion', askedQuestion([tool('mcp__x__AskUserQuestion')]), true);
eq('asks: AskUserQuestion not last, then a plain text', askedQuestion([tool('AskUserQuestion'), ...txt('Done.')]), false);
eq('asks: the last text counts even after a tool', askedQuestion([...txt('¿Lo corro?'), tool('Read')]), true);
eq('asks: no text at all', askedQuestion([tool('Read')]), false);
for (const q of ['Corre esto:\n\n```\nnpm test -- --grep "why?"\n```', 'Listo.\n\n```sql\nSELECT 1 WHERE a = ?\n```\n', '```\nfoo?\n\nbar?\n```', '¿Lo corro?\n\n~~~\nls\n~~~', 'Mira:\n\n```ts\nconst ok = a ?'])
  eq(`does not ask: ends with a code block ${JSON.stringify(q)}`, askedQuestion(txt(q)), false);
eq('asks: a question after a code block still asks', askedQuestion(txt('```\nls?\n```\n\n¿Lo corro?')), true);

// turnEnd and addNotice carry ask only when true, only for a done end
eq('turnEnd: a question marks ask', turnEnd('a', turn({ blocks: txt('¿Procedo?') }), 'idle', false, NOW), { agentId: 'a', kind: 'done', source: 'user', at: NOW, snippet: '¿Procedo?', ask: true });
eq('turnEnd: a failed end never asks', 'ask' in (turnEnd('a', turn({ blocks: txt('¿Procedo?'), error: 'boom' }), 'error', false, NOW) ?? {}), false);
eq('turnEnd: no question, no ask key', 'ask' in (turnEnd('a', turn(), 'idle', false, NOW) ?? {}), false);
eq('addNotice: ask stored when true', addNotice({}, { ...end('done', 'user'), ask: true }), { a: { kind: 'done', at: NOW, snippet: '', ask: true } });
eq('addNotice: without ask keeps the old shape exactly', JSON.stringify(addNotice({}, end('done', 'user'))), JSON.stringify({ a: { kind: 'done', at: NOW, snippet: '' } }));
eq('addNotice: an error end with ask does not keep it', addNotice({}, { ...end('error', 'user'), ask: true }), { a: { kind: 'error', at: NOW, snippet: '' } });

// parseUnread: what is stored, validated
eq('parse: an old notice without ask is valid', parseUnread({ a: { kind: 'done', at: 1, snippet: 'x' } }), { a: { kind: 'done', at: 1, snippet: 'x' } });
eq('parse: ask true stays', parseUnread({ a: { kind: 'done', at: 1, snippet: '', ask: true } }), { a: { kind: 'done', at: 1, snippet: '', ask: true } });
eq('parse: ask not exactly true is dropped', parseUnread({ a: { kind: 'done', at: 1, snippet: '', ask: 'yes' }, b: { kind: 'done', at: 1, snippet: '', ask: 1 }, c: { kind: 'done', at: 1, snippet: '', ask: false } }),
  { a: { kind: 'done', at: 1, snippet: '' }, b: { kind: 'done', at: 1, snippet: '' }, c: { kind: 'done', at: 1, snippet: '' } });
eq('parse: ask on an error is dropped', parseUnread({ a: { kind: 'error', at: 1, snippet: '', ask: true } }), { a: { kind: 'error', at: 1, snippet: '' } });
eq('parse: malformed entries are dropped, a missing snippet is empty', parseUnread({ a: null, b: { kind: 'other', at: 1 }, c: { kind: 'done' }, d: 'x', e: { kind: 'error', at: 2 } }), { e: { kind: 'error', at: 2, snippet: '' } });
eq('parse: not an object is empty', [parseUnread(null), parseUnread([1]), parseUnread('x'), parseUnread(3)], [{}, {}, {}, {}]);

// needing and nextNeeding: what Ctrl/⌘ . walks
eq('attention kinds and their order', [attentionKind('idle', failed), attentionKind('idle', { ...done, ask: true }), attentionKind('idle', done), attentionKind('error'), attentionKind('running', failed), attentionKind('idle')], ['failed', 'asks', 'done', 'failed', null, null]);
eq('attention rank: failed, asks, done', [attentionRank('failed'), attentionRank('asks'), attentionRank('done')], [0, 1, 2]);
eq('reasons: the shared words', [reasonOf('failed'), reasonOf('asks'), reasonOf('done')], ['attn.state.failed', 'attn.state.asks', 'attn.state.doneUnread']);
const ag = (id: string, status: 'idle' | 'running' | 'error' = 'idle', updated_at = 0) => ({ id, status, updated_at });
const crowd = [ag('d1'), ag('d2'), ag('q1'), ag('f1'), ag('e1', 'error', 50), ag('run', 'running'), ag('calm'), ag('f2')];
const notes: Unread = {
  d1: { kind: 'done', at: 10, snippet: '' }, d2: { kind: 'done', at: 30, snippet: '' }, q1: { kind: 'done', at: 5, snippet: '', ask: true },
  f1: { kind: 'error', at: 20, snippet: '' }, run: { kind: 'error', at: 99, snippet: '' }, f2: { kind: 'error', at: 70, snippet: '' },
};
const list = needing(crowd, notes);
eq('needing: failed, asks, done; most recent first in each; error status with no notice uses updated_at', list.map((n) => n.id), ['f2', 'e1', 'f1', 'q1', 'd2', 'd1']);
eq('needing: kinds', list.map((n) => n.kind), ['failed', 'failed', 'failed', 'asks', 'done', 'done']);
eq('needing: a running agent never needs you, nor one with nothing', list.some((n) => n.id === 'run' || n.id === 'calm'), false);
eq('needing: dismissed at its current updated_at is left out', needing(crowd, notes, { e1: 50 }).map((n) => n.id).includes('e1'), false);
eq('needing: back once updated_at changed', needing(crowd.map((a) => (a.id === 'e1' ? { ...a, updated_at: 51 } : a)), notes, { e1: 50 }).map((n) => n.id).includes('e1'), true);
eq('needing: nobody', needing([ag('a'), ag('b', 'running')], {}), []);
const L = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
eq('next: after the current one', nextNeeding(L, 'a'), 'b');
eq('next: wraps around', nextNeeding(L, 'c'), 'a');
eq('next: the first when the current is not listed', [nextNeeding(L, 'zz'), nextNeeding(L, null)], ['a', 'a']);
eq('next: null for an empty list', nextNeeding([], 'a'), null);
eq('next: null when the only one is the current', nextNeeding([{ id: 'a' }], 'a'), null);
eq('next: the only one when you are elsewhere', nextNeeding([{ id: 'a' }], 'b'), 'a');
eq('next: two errors alternate', [nextNeeding(L.slice(0, 2), 'a'), nextNeeding(L.slice(0, 2), 'b')], ['b', 'a']);
eq('next: on an agent that left the list, the one after its old place', nextNeeding([{ id: 'a' }, { id: 'c' }], 'b', ['a', 'b', 'c']), 'c');
eq('next: from the last old place it wraps to the first still listed', nextNeeding([{ id: 'b' }], 'c', ['a', 'b', 'c']), 'b');
eq('next: an old list that no longer matters, the first', [nextNeeding(L, 'zz', ['x', 'zz']), nextNeeding(L, 'zz', ['x', 'y'])], ['a', 'a']);
// The walk with two persistent errors and two done notices: opening a done agent clears its notice (it leaves the list).
{
  const agents = [ag('E1', 'error', 2), ag('E2', 'error', 1), ag('N1'), ag('N2')];
  let un: Unread = { N1: { kind: 'done', at: 20, snippet: '' }, N2: { kind: 'done', at: 10, snippet: '' } };
  let on: string | null = null, before: string[] = [];
  const seen: (string | null)[] = [];
  for (let i = 0; i < 6; i++) {
    const now = needing(agents, un);
    const next = nextNeeding(now, on, before);
    before = now.map((n) => n.id); on = next; seen.push(next);
    if (next) un = markRead(un, next);
  }
  eq('next: pressed again goes on, errors are not repeated in between', seen, ['E1', 'E2', 'N1', 'N2', 'E1', 'E2']);
}

// statusLine, with the real catalogues
const names: Record<string, string> = { w1: 'Reviewer', w2: 'Tester', w3: 'Docs' };
const disp = (id: string, to: string, at: number, status: Dispatch['status'] = 'running', task = 'Check the diff'): Dispatch => ({ id, from_id: 'o', to_id: to, task, status, result: null, created_at: at, finished_at: null });
const line = (over: Partial<StatusInput> = {}) => statusLine({ agent: { id: 'o', status: 'idle', description: 'Plans the work' }, dispatches: [], nameOf: (id) => names[id], activity: null, ...over }, translate);
setCurrentLocale('en');
eq('line: one delegation', line({ dispatches: [disp('d1', 'w1', 1)] }), { kind: 'deleg', text: 'Delegated to Reviewer: Check the diff' });
eq('line: one queued delegation says so', line({ dispatches: [disp('d1', 'w1', 1, 'queued')] }).text, 'Delegated to Reviewer: Check the diff (queued)');
eq('line: three, oldest first', line({ dispatches: [disp('d3', 'w3', 3), disp('d1', 'w1', 1), disp('d2', 'w2', 2)] }).text, 'Delegated 3 tasks: Reviewer, Tester, Docs');
eq('line: names are not repeated', line({ dispatches: [disp('d1', 'w1', 1), disp('d2', 'w1', 2), disp('d3', 'w2', 3)] }).text, 'Delegated 3 tasks: Reviewer, Tester');
eq('line: a task on several lines becomes one', line({ dispatches: [disp('d1', 'w1', 1, 'running', 'Review\n\n  the   diff\n')] }).text, 'Delegated to Reviewer: Review the diff');
eq('line: a target that no longer exists is left out', line({ dispatches: [disp('d1', 'gone', 1), disp('d2', 'w2', 2)] }).text, 'Delegated to Tester: Check the diff');
eq('line: finished and other agents\' delegations do not count', line({ dispatches: [disp('d1', 'w1', 1, 'done'), { ...disp('d2', 'w2', 2), from_id: 'x' }], agent: { id: 'o', status: 'running', description: 'x' }, activity: 'Running Read' }), { kind: 'live', text: 'Running Read' });
eq('line: an error with its live turn kept is the error, not Starting', line({ agent: { id: 'o', status: 'error', description: 'x' }, activity: 'Starting…' }), { kind: 'error', text: 'Needs attention' });
eq('line: idle with its live turn kept shows the unread result', line({ activity: 'Starting…', notice: { kind: 'done', at: NOW, snippet: 'Merged.' } }), { kind: 'done', text: 'Finished: Merged.' });
eq('line: idle with its live turn kept and nothing unread is the description', line({ activity: 'Running Read' }), { kind: 'desc', text: 'Plans the work' });
eq('line: unread with an excerpt', line({ notice: { kind: 'done', at: NOW, snippet: 'Merged.' } }), { kind: 'done', text: 'Finished: Merged.' });
eq('line: unread without an excerpt', line({ notice: { kind: 'done', at: NOW, snippet: '' } }).text, 'Finished');
eq('line: error status', line({ agent: { id: 'o', status: 'error', description: 'x' } }), { kind: 'error', text: 'Needs attention' });
eq('line: the description', line(), { kind: 'desc', text: 'Plans the work' });
eq('line: no description', line({ agent: { id: 'o', status: 'idle', description: '' } }).text, 'No description yet');
setCurrentLocale('es');
eq('line es: one delegation', line({ dispatches: [disp('d1', 'w1', 1, 'queued')] }).text, 'Delegó a Reviewer: Check the diff (en cola)');
eq('line es: several', line({ dispatches: [disp('d1', 'w1', 1), disp('d2', 'w2', 2)] }).text, 'Delegó 2 tareas: Reviewer, Tester');
eq('line es: unread', line({ notice: { kind: 'done', at: NOW, snippet: 'Listo.' } }).text, 'Terminó: Listo.');
setCurrentLocale('en');

console.log(fail ? `${fail} FAILED` : 'ALL PASSED'); process.exit(fail ? 1 : 0);
