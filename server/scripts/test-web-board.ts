// The rules of the Board view of /agents (web/lib/boardRules.ts) and of its dismissed cards (web/lib/attentionRules.ts): sections with
// no agent in two, the order and cap of the attention cards, dismissed agents, counts, folded colonies and folder changes. No model, no browser.
// Usage: HIVE_AM_HOME=$(mktemp -d) npx tsx scripts/test-web-board.ts
import './_guard.js';
import { ATTN_CAP, boardOf, elapsed, foldersOf, isFolded, parseFolded, parseStarts, sameChanges, sharedWith, startsKey, sumChanges, toggleFolded, type BoardAgent } from '../../web/lib/boardRules.ts';
import { dismiss, needing, parseDismissed, pruneDismissed, type Unread } from '../../web/lib/attentionRules.ts';
let fail = 0;
const eq = (name: string, got: unknown, want: unknown) => { const ok = JSON.stringify(got) === JSON.stringify(want); console.log(ok ? 'PASS' : 'FAIL', name, ok ? '' : `got ${JSON.stringify(got)} want ${JSON.stringify(want)}`); if (!ok) fail++; };

const ag = (id: string, over: Partial<BoardAgent> = {}): BoardAgent => ({ id, status: 'idle', updated_at: 0, role: 'worker', colony_id: null, ...over });
const colonies = [{ id: 'c1', name: 'One', color: '#111' }, { id: 'c2', name: 'Two', color: '' }];
const ids = (xs: { id: string }[]) => xs.map((x) => x.id);

// ---- sections: attention, working, idle, with no agent in two ----
const agents = [
  ag('f1', { status: 'error', updated_at: 40, colony_id: 'c1' }), ag('d1', { colony_id: 'c1' }), ag('q1', { colony_id: 'c2' }),
  ag('run1', { status: 'running', colony_id: 'c1' }), ag('run2', { status: 'running', role: 'orchestrator' }), ag('run3', { status: 'running' }),
  ag('i1', { colony_id: 'c1' }), ag('i2', { colony_id: 'c2', role: 'orchestrator' }), ag('i3', { colony_id: 'c2' }), ag('i4', { colony_id: 'gone' }), ag('i5'),
];
const unread: Unread = {
  d1: { kind: 'done', at: 30, snippet: '' }, q1: { kind: 'done', at: 10, snippet: '', ask: true },
  run1: { kind: 'error', at: 99, snippet: '' }, f9: { kind: 'error', at: 1, snippet: '' },
};
const b = boardOf(agents, unread, {}, colonies, 'No colony', { run1: 100, run3: 50 });
eq('attention: failed, asks, done', b.attention.map((c) => [c.agent.id, c.kind]), [['f1', 'failed'], ['q1', 'asks'], ['d1', 'done']]);
eq('working: orchestrators first, then the longest running, an unknown start last', ids(b.working), ['run2', 'run3', 'run1']);
eq('working: a running agent with a notice is working, not attention', b.attention.some((c) => c.agent.id === 'run1'), false);
eq('idle: one group per colony in order, then the agents with none (a deleted colony counts as none)', b.idle.map((g) => [g.key, ids(g.items)]),
  [['c1', ['i1']], ['c2', ['i2', 'i3']], ['free', ['i4', 'i5']]]);
eq('idle: a colony with no color gets the honey one, the free group none', b.idle.map((g) => g.color), ['#111', 'var(--honey)', null]);
const placed = [...b.attention.map((c) => c.agent.id), ...ids(b.working), ...b.idle.flatMap((g) => ids(g.items))];
eq('sections: every agent once', [placed.length, new Set(placed).size, agents.every((a) => placed.includes(a.id))], [agents.length, agents.length, true]);
eq('counts: add up to the total', [b.counts, b.counts.attention + b.counts.working + b.counts.idle === b.counts.total], [{ attention: 3, working: 3, idle: 5, total: 11 }, true]);
eq('attention: in the same order as Ctrl/⌘ . walks', b.attention.map((c) => c.agent.id), ids(needing(agents, unread)));
eq('empty board', boardOf([], {}, {}, colonies, 'No colony'), { attention: [], more: 0, working: [], idle: [], counts: { attention: 0, working: 0, idle: 0, total: 0 } });

// ---- cap of 12 with Show n more ----
const many = Array.from({ length: 15 }, (_, i) => ag(`n${i}`));
const notes: Unread = Object.fromEntries(many.map((a, i) => [a.id, { kind: 'done' as const, at: i, snippet: '' }]));
const capped = boardOf(many, notes, {}, [], 'No colony');
eq('cap: 12 cards, the most recent first, and the rest counted', [capped.attention.length, capped.more, capped.attention[0].agent.id, capped.attention[11].agent.id], [ATTN_CAP, 3, 'n14', 'n3']);
eq('cap: the counts still say all of them', capped.counts.attention, 15);
const all = boardOf(many, notes, {}, [], 'No colony', {}, true);
eq('cap: Show more shows them all', [all.attention.length, all.more], [15, 0]);
eq('cap: 12 or fewer, nothing more', boardOf(many.slice(0, 12), notes, {}, [], 'No colony').more, 0);

// ---- dismissed ----
const dis = boardOf(agents, unread, dismiss({}, 'f1', 40), colonies, 'No colony');
eq('dismissed: the failed card is hidden', dis.attention.some((c) => c.agent.id === 'f1'), false);
eq('dismissed: it is idle in its colony, and the counts still add up', [ids(dis.idle[0].items), dis.counts.attention + dis.counts.working + dis.counts.idle], [['f1', 'i1'], 11]);
const changed = agents.map((a) => (a.id === 'f1' ? { ...a, updated_at: 41 } : a));
eq('dismissed: back once updated_at changes', boardOf(changed, unread, { f1: 40 }, colonies, 'No colony').attention[0].agent.id, 'f1');
eq('dismiss: stores the updated_at it had', dismiss({ a: 1 }, 'b', 7), { a: 1, b: 7 });
eq('parseDismissed: only ids with a number', [parseDismissed({ a: 1, b: 'x', c: null }), parseDismissed([1]), parseDismissed(null)], [{ a: 1 }, {}, {}]);
const keep = { f1: 40 };
eq('pruneDismissed: same object when all still hide something', pruneDismissed(keep, agents, true) === keep, true);
eq('pruneDismissed: drops deleted agents and those that changed', pruneDismissed({ f1: 40, gone: 3, d1: 5 }, agents, true), { f1: 40 });
const early = { gone: 3 };
eq('pruneDismissed: nothing before ready', pruneDismissed(early, [], false) === early, true);

// ---- folded colonies: all folded by default, open while searching, pruned like the side list ----
eq('folded: every group by default', [isFolded({}, 'c1', false), isFolded({}, 'free', false)], [true, true]);
eq('folded: unfolded by hand', isFolded({ c1: false }, 'c1', false), false);
eq('folded: open while searching', isFolded({}, 'c1', true), false);
const known = new Set(['c1', 'c2']);
eq('toggle: unfolds, then folds again', [toggleFolded({}, 'c1', known), toggleFolded({ c1: false }, 'c1', known)], [{ c1: false }, { c1: true }]);
eq('toggle: drops colonies that no longer exist, keeps free', toggleFolded({ gone: false, free: false }, 'c2', known), { free: false, c2: false });
eq('parseFolded: only booleans', [parseFolded({ a: false, b: 1, c: true }), parseFolded('x')], [{ a: false, c: true }, {}]);

// ---- folders: one per distinct cwd among the cards, shared counts, null as 0 ----
const fa = (id: string, cwd: string) => ({ id, effective: { cwd } });
const crowd = [fa('a', '/r/one'), fa('b', '/r/one'), fa('c', '/r/two'), fa('d', '/r/one'), fa('e', ''), fa('f', '/r/three')];
const folders = foldersOf(crowd, ['b', 'c', 'a', 'e']);
eq('folders: one per distinct cwd among the cards, asked through the first card', folders.map((f) => [f.cwd, f.askId]), [['/r/one', 'b'], ['/r/two', 'c']]);
eq('folders: every agent of the list using it, cards or not', folders[0].agentIds, ['a', 'b', 'd']);
eq('folders: an agent with no folder asks nothing', folders.some((f) => f.agentIds.includes('e')), false);
eq('shared: how many others use it', [sharedWith(folders[0], 'a'), sharedWith(folders[1], 'c')], [2, 0]);
eq('folders: nine agents on one folder, one request', foldersOf(Array.from({ length: 9 }, (_, i) => fa(`x${i}`, '/same')), Array.from({ length: 9 }, (_, i) => `x${i}`)).length, 1);
eq('changes: sums, null counts as 0, every file counted', sumChanges([{ additions: 10, deletions: 2 }, { additions: null, deletions: null }, { additions: 3, deletions: null }]), { added: 13, removed: 2, files: 3 });
eq('changes: a clean folder', sumChanges([]), { added: 0, removed: 0, files: 0 });
const ch = { '/a': { added: 1, removed: 2, files: 1 }, '/b': { added: 0, removed: 0, files: 0 } };
eq('changes: same values in new objects are the same', sameChanges(ch, { '/b': { added: 0, removed: 0, files: 0 }, '/a': { added: 1, removed: 2, files: 1 } }), true);
eq('changes: two empty maps (the server down twice) are the same', sameChanges({}, {}), true);
eq('changes: a count, a missing folder or another folder differ', [
  sameChanges(ch, { ...ch, '/a': { added: 1, removed: 2, files: 2 } }), sameChanges(ch, { '/a': ch['/a'] }), sameChanges({ '/a': ch['/a'] }, ch),
  sameChanges(ch, { '/a': ch['/a'], '/c': ch['/b'] }), sameChanges(ch, {})], [false, false, false, false, false]);

// ---- the timer and the running starts ----
eq('elapsed: seconds, minutes, hours', [elapsed(0), elapsed(59_900), elapsed(134_000), elapsed(3_725_000), elapsed(-5)], ['0 s', '59 s', '2 min 14 s', '1 h 2 min', '0 s']);
const live = { b: { startedAt: 20 }, a: { startedAt: 10 }, g: { startedAt: 5, guessed: true as const } };
eq('starts: one stable string, a guessed start left out', startsKey(live), 'a:10,b:20');
eq('starts: the same string for the same turns', startsKey({ a: { startedAt: 10 }, b: { startedAt: 20 } }) === startsKey(live), true);
eq('starts: parsed back', [parseStarts(startsKey(live)), parseStarts('')], [{ a: 10, b: 20 }, {}]);

console.log(fail ? `${fail} FAILED` : 'ALL PASSED'); process.exit(fail ? 1 : 0);
