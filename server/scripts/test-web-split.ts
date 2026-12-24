// The rules of the split view of the chat (web/lib/splitRules.ts): the saved state, how many panels fit, which agent shows where
// (`focusAgent`), adding, removing, moving and pruning the selection, `[` / `]` between panels and
// Tab in visual order (`tabStop`, `tabGap`). No model, no browser.
// Usage: HIVE_AM_HOME=$(mktemp -d) npx tsx scripts/test-web-split.ts
import './_guard.js';
import { EMPTY_SPLIT, MAX_VISIBLE, MIN_PANE, SPLIT_KEY, addAgent, capacityOf, fallbackActive, focusAgent, nextPane, parseSplit, removeAgent, tabGap, tabStop, visibleOf } from '../../web/lib/splitRules.ts';
import { movePin, pruneIds } from '../../web/lib/pinRules.ts';
let fail = 0;
const eq = (name: string, got: unknown, want: unknown) => { const ok = JSON.stringify(got) === JSON.stringify(want); console.log(ok ? 'PASS' : 'FAIL', name, ok ? '' : `got ${JSON.stringify(got)} want ${JSON.stringify(want)}`); if (!ok) fail++; };
const same = (name: string, got: unknown, want: unknown) => { const ok = got === want; console.log(ok ? 'PASS' : 'FAIL', name, ok ? '' : 'a new array where the same was expected'); if (!ok) fail++; };

// ---- constants ----
eq('constants: key, narrowest panel, most visible', [SPLIT_KEY, MIN_PANE, MAX_VISIBLE], ['hive-am.split', 420, 4]);

// ---- parseSplit ----
eq('parse: a valid value', parseSplit({ on: true, ids: ['a', 'b'] }), { on: true, ids: ['a', 'b'] });
eq('parse: off with ids keeps them', parseSplit({ on: false, ids: ['a'] }), { on: false, ids: ['a'] });
eq('parse: duplicates, empty strings and non-strings dropped', parseSplit({ on: true, ids: ['a', 'a', '', 3, null, 'b', { x: 1 }] }), { on: true, ids: ['a', 'b'] });
eq('parse: no maximum on the ids', parseSplit({ on: true, ids: Array.from({ length: 30 }, (_, i) => `a${i}`) }).ids.length, 30);
for (const [name, raw] of [['null', null], ['a string', 'on'], ['a number', 1], ['an array', ['a']], ['no on', { ids: ['a'] }], ['on not a boolean', { on: 'yes', ids: ['a'] }], ['ids not an array', { on: true, ids: 'a' }], ['undefined', undefined]] as const) {
  eq(`parse: ${name} is the empty state`, parseSplit(raw), EMPTY_SPLIT);
}

// ---- capacityOf ----
for (const [w, want] of [[0, 1], [NaN, 1], [-50, 1], [Infinity, 1], [419, 1], [420, 1], [839, 1], [840, 2], [1259, 2], [1260, 3], [1679, 3], [1680, 4], [5000, 4]] as const) {
  eq(`capacity: ${w} px holds ${want}`, capacityOf(w), want);
}
// the real layouts at 1440 and 1920 wide: rail 220 or 64, side list 290 or 68
eq('capacity: 1440 with the rail and the side list open (930) is 2', capacityOf(1440 - 220 - 290), 2);
eq('capacity: 1440 with both folded (1308) is 3', capacityOf(1440 - 64 - 68), 3);
eq('capacity: 1920 with both folded (1788) is 4', capacityOf(1920 - 64 - 68), 4);
eq('capacity: 1920 with only the side list folded (1632) is 3', capacityOf(1920 - 220 - 68), 3);
eq('capacity: no panel narrower than 420 at any width', Array.from({ length: 300 }, (_, i) => i * 20).every((w) => capacityOf(w) === 1 || w / capacityOf(w) >= MIN_PANE), true);

// ---- visibleOf ----
const seven = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
eq('visible: the first capacity ids', visibleOf(seven, 2), ['a', 'b']);
eq('visible: fewer chosen than capacity', visibleOf(['a'], 4), ['a']);
eq('visible: capacity 1', visibleOf(seven, 1), ['a']);
eq('visible: empty selection', visibleOf([], 3), []);

// ---- focusAgent ----
const ids = ['a', 'b', 'c', 'd'];
same('focus: already visible, nothing moves (same array)', focusAgent(ids, 2, 'a', 'b'), ids);
same('focus: the active one itself', focusAgent(ids, 2, 'a', 'a'), ids);
eq('focus: hidden swaps with the active panel', focusAgent(ids, 2, 'a', 'd'), ['d', 'b', 'c', 'a']);
eq('focus: hidden swaps with the active second panel', focusAgent(ids, 2, 'b', 'c'), ['a', 'c', 'b', 'd']);
eq('focus: hidden with no known active swaps with the last visible', focusAgent(ids, 2, null, 'd'), ['a', 'd', 'c', 'b']);
eq('focus: hidden with an active that is hidden itself swaps with the last visible', focusAgent(ids, 2, 'c', 'd'), ['a', 'd', 'c', 'b']);
eq('focus: not chosen with room is appended', focusAgent(['a'], 3, 'a', 'x'), ['a', 'x']);
eq('focus: not chosen with an empty selection', focusAgent([], 2, null, 'x'), ['x']);
eq('focus: not chosen and full takes the active slot, the displaced goes last', focusAgent(ids, 2, 'a', 'x'), ['x', 'b', 'c', 'd', 'a']);
eq('focus: not chosen, full, active second', focusAgent(['a', 'b'], 2, 'b', 'x'), ['a', 'x', 'b']);
eq('focus: not chosen, full, no known active: the last visible slot', focusAgent(['a', 'b', 'c'], 2, null, 'x'), ['a', 'x', 'c', 'b']);
eq('focus: capacity 1, hidden swaps with the only panel', focusAgent(['a', 'b'], 1, 'a', 'b'), ['b', 'a']);
eq('focus: capacity 1, not chosen, the old one goes to the strip', focusAgent(['a'], 1, 'a', 'x'), ['x', 'a']);
eq('focus: nothing is ever lost', (() => { const r = focusAgent(seven, 2, 'b', 'z'); return [r.length, new Set(r).size, seven.every((x) => r.includes(x)), r.includes('z')]; })(), [8, 8, true, true]);
eq('focus: no maximum (11 chosen, capacity 4)', focusAgent(Array.from({ length: 10 }, (_, i) => `a${i}`), 4, 'a0', 'new').length, 11);

// ---- add, remove, move ----
eq('add: appended', addAgent(['a'], 'b'), ['a', 'b']);
same('add: already chosen, same array', addAgent(ids, 'c'), ids);
eq('add: ten and more', Array.from({ length: 12 }, (_, i) => `a${i}`).reduce(addAgent, [] as string[]).length, 12);
eq('remove: only that one', removeAgent(ids, 'b'), ['a', 'c', 'd']);
same('remove: not chosen, same array', removeAgent(ids, 'x'), ids);
eq('move: up', movePin(ids, 'c', -1), ['a', 'c', 'b', 'd']);
eq('move: down', movePin(ids, 'a', 1), ['b', 'a', 'c', 'd']);
same('move: the first up, same array', movePin(ids, 'a', -1), ids);
same('move: the last down, same array', movePin(ids, 'd', 1), ids);

// ---- prune deleted agents (only once the agents loaded) ----
const exist = new Set(['a', 'c']);
same('prune: not ready, nothing removed', pruneIds(ids, new Set(), false), ids);
eq('prune: ready, the deleted ones go', pruneIds(ids, exist, true), ['a', 'c']);
const kept = ['a', 'c'];
same('prune: same array when nothing changes', pruneIds(kept, exist, true), kept);
eq('fallback: the first visible after the active one went', fallbackActive(['c', 'd'], 2), 'c');
eq('fallback: none left', fallbackActive([], 2), null);

// ---- nextPane ----
eq('next: right', nextPane(['a', 'b', 'c'], 'a', 1), 'b');
eq('next: right wraps', nextPane(['a', 'b', 'c'], 'c', 1), 'a');
eq('next: left wraps', nextPane(['a', 'b', 'c'], 'a', -1), 'c');
eq('next: left', nextPane(['a', 'b', 'c'], 'c', -1), 'b');
eq('next: unknown active, right is the first', nextPane(['a', 'b'], 'x', 1), 'a');
eq('next: unknown active, left is the last', nextPane(['a', 'b'], null, -1), 'b');
eq('next: one panel, nothing', nextPane(['a'], 'a', 1), null);
eq('next: no panel, nothing', nextPane([], null, -1), null);

// ---- tabStop (Tab in visual order, not DOM order) ----
// ids [A1, A2, A3] sit in the DOM sorted (A2, A1, A3) but show A1 | A2 | A3: `order` is the visual list, one control each here.
const visual = ['A1', 'A2', 'A3'];
const walk = (back: boolean) => { const seen: string[] = []; let at: number | null = null; for (;;) { const to = tabStop(visual.length, at, back); if (to === null || to === 'out') return [...seen, String(to)]; seen.push(visual[to]); at = to; } };
eq('tab: from outside forward enters on the first panel and visits all in visual order', walk(false), ['A1', 'A2', 'A3', 'out']);
eq('tab: from outside backward enters on the last panel and goes back to the first', walk(true), ['A3', 'A2', 'A1', 'out']);
eq('tab: entering forward is the first control', tabStop(5, null, false), 0);
eq('tab: entering backward is the last control', tabStop(5, null, true), 4);
eq('tab: next inside', tabStop(5, 1, false), 2);
eq('tab: previous inside', tabStop(5, 3, true), 2);
eq('tab: past the last leaves forward', tabStop(5, 4, false), 'out');
eq('tab: before the first leaves backward (no trap)', tabStop(5, 0, true), 'out');
eq('tab: no controls, the browser decides', tabStop(0, null, false), null);
eq('tab: a focus not in the list, the browser decides', tabStop(3, -1, false), null);
// from a panel's thread (not a stop): panel A2's thread sits before A2's control, so gap 1 among A1 | A2 | A3
eq('tab gap: forward from the second panel\'s thread is its first control', tabGap(3, 1, false), 1);
eq('tab gap: backward from there is the previous panel\'s last control', tabGap(3, 1, true), 0);
eq('tab gap: the first panel\'s thread backward leaves', tabGap(3, 0, true), 'out');
eq('tab gap: after the last control forward leaves', tabGap(3, 3, false), 'out');
eq('tab gap: after the last control backward is the last control', tabGap(3, 3, true), 2);
eq('tab gap: out of range, the browser decides', [tabGap(3, -1, false), tabGap(3, 4, true), tabGap(0, 0, false)], [null, null, null]);

console.log(fail ? `${fail} FAILED` : 'ALL PASSED'); process.exit(fail ? 1 : 0);
