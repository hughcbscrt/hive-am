// The rules of the split view of the chat (web/lib/splitRules.ts): the tiling tree (insert, remove, replace, swap, neighbours,
// equal shares, the size it needs), which agent shows where (`focusAgent`), the saved state and its migration from `{on, ids}`,
// `[` / `]` between panels and Tab in reading order (`tabStop`, `tabGap`). No model, no browser.
// Usage: HIVE_AM_HOME=$(mktemp -d) npx tsx scripts/test-web-split.ts
import './_guard.js';
import {
  EMPTY_SPLIT, MIN_H, MIN_W, SPLIT_KEY, afterRemove, focusAgent, insertBeside, isLeaf, layout, leaves, minSize, neighbor, nextPane,
  normalize, parseSplit, removeLeaf, replaceLeaf, swapLeaves, tabGap, tabStop, type Node, type Tree,
} from '../../web/lib/splitRules.ts';
let fail = 0;
const eq = (name: string, got: unknown, want: unknown) => { const ok = JSON.stringify(got) === JSON.stringify(want); console.log(ok ? 'PASS' : 'FAIL', name, ok ? '' : `got ${JSON.stringify(got)} want ${JSON.stringify(want)}`); if (!ok) fail++; };
const same = (name: string, got: unknown, want: unknown) => { const ok = got === want; console.log(ok ? 'PASS' : 'FAIL', name, ok ? '' : 'a new value where the same was expected'); if (!ok) fail++; };
const check = (name: string, ok: boolean, detail = '') => { console.log(ok ? 'PASS' : 'FAIL', name, ok ? '' : detail); if (!ok) fail++; };

// Short builders: L('a') a leaf, R(...) a row, C(...) a column.
const L = (id: string): Node => ({ id });
const R = (...c: Node[]): Node => ({ d: 'r', c });
const C = (...c: Node[]): Node => ({ d: 'c', c });
/** The tree as text, `r(a,c(b,c))`, so a failure reads well. */
const show = (t: Tree): string => (!t ? 'null' : isLeaf(t) ? t.id : `${t.d}(${t.c.map(show).join(',')})`);
const shape = (name: string, got: Tree, want: Tree) => eq(name, show(got), show(want));
/** The invariants: no container with fewer than 2 children or a child with its own direction, every agent once. */
const valid = (t: Tree): boolean => {
  const ids = leaves(t);
  if (new Set(ids).size !== ids.length) return false;
  const walk = (n: Node, parent: 'r' | 'c' | null): boolean => isLeaf(n) ? !!n.id : n.c.length >= 2 && n.d !== parent && n.c.every((ch) => walk(ch, n.d));
  return !t || walk(t, null);
};
// A seeded random generator, so a failure repeats.
let seed = 95;
const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
const pick = <T,>(xs: T[]): T => xs[Math.floor(rnd() * xs.length)];

// ---- constants ----
eq('constants: key and the smallest panel', [SPLIT_KEY, MIN_W, MIN_H], ['hive-am.split', 360, 320]);

// ---- insertBeside (criteria 1 to 4) ----
shape('insert: right of a leaf is a row', insertBeside(L('a'), 'a', 'right', 'b'), R(L('a'), L('b')));
shape('insert: below a leaf is a column', insertBeside(L('a'), 'a', 'below', 'b'), C(L('a'), L('b')));
const ab = R(L('a'), L('b'));
shape('insert: right of a in a row goes right after it', insertBeside(ab, 'a', 'right', 'n'), R(L('a'), L('n'), L('b')));
shape('insert: below a in a row makes a column there', insertBeside(ab, 'a', 'below', 'n'), R(C(L('a'), L('n')), L('b')));
shape('insert: right of the last of a row is appended', insertBeside(ab, 'b', 'right', 'n'), R(L('a'), L('b'), L('n')));
const abc = R(L('a'), C(L('b'), L('c')));
shape('insert: right of b in row(a, column(b, c))', insertBeside(abc, 'b', 'right', 'n'), R(L('a'), C(R(L('b'), L('n')), L('c'))));
shape('insert: below b in row(a, column(b, c)) joins the column', insertBeside(abc, 'b', 'below', 'n'), R(L('a'), C(L('b'), L('n'), L('c'))));
shape('insert: whole view right on a row appends', insertBeside(ab, null, 'right', 'n'), R(L('a'), L('b'), L('n')));
shape('insert: whole view right on a column wraps it in a row', insertBeside(C(L('a'), L('b')), null, 'right', 'n'), R(C(L('a'), L('b')), L('n')));
shape('insert: whole view below on a column appends', insertBeside(C(L('a'), L('b')), null, 'below', 'n'), C(L('a'), L('b'), L('n')));
shape('insert: whole view below on a row wraps it in a column', insertBeside(ab, null, 'below', 'n'), C(R(L('a'), L('b')), L('n')));
shape('insert: whole view on a leaf', insertBeside(L('a'), null, 'below', 'n'), C(L('a'), L('n')));
shape('insert: an empty tree makes the new one the root', insertBeside(null, null, 'right', 'n'), L('n'));
shape('insert: an empty tree with a target too', insertBeside(null, 'x', 'below', 'n'), L('n'));
shape('insert: a target not in the tree counts as the whole view', insertBeside(ab, 'zz', 'right', 'n'), R(L('a'), L('b'), L('n')));
same('insert: an agent already in the tree, same tree', insertBeside(abc, 'a', 'right', 'c'), abc);

// ---- removeLeaf (criterion 6) ----
shape('remove: c from row(a, column(b, c))', removeLeaf(abc, 'c'), R(L('a'), L('b')));
shape('remove: b from row(a, column(b, row(c, d))) flattens', removeLeaf(R(L('a'), C(L('b'), R(L('c'), L('d')))), 'b'), R(L('a'), L('c'), L('d')));
shape('remove: the middle of a row of 3', removeLeaf(R(L('a'), L('b'), L('c')), 'b'), R(L('a'), L('c')));
shape('remove: a from row(a, column(b, c)) leaves the column', removeLeaf(abc, 'a'), C(L('b'), L('c')));
eq('remove: the only agent is null', removeLeaf(L('a'), 'a'), null);
same('remove: not in the tree, same tree', removeLeaf(abc, 'x'), abc);
same('remove: from an empty tree', removeLeaf(null, 'x'), null);

// ---- random sequences keep the invariants (criterion 5) ----
{
  let bad = '';
  for (let run = 0; run < 200 && !bad; run++) {
    let t: Tree = null;
    let n = 0;
    for (let step = 0; step < 30 && !bad; step++) {
      const ids = leaves(t);
      const before = t;
      if (!ids.length || rnd() < 0.65) t = insertBeside(t, rnd() < 0.15 || !ids.length ? null : pick(ids), rnd() < 0.5 ? 'right' : 'below', `x${n++}`);
      else t = removeLeaf(t, pick(ids));
      if (!valid(t)) bad = `run ${run} step ${step}: ${show(before)} -> ${show(t)}`;
      else if (rnd() < 0.2 && leaves(t).length >= 2) {
        const [a, b] = [pick(leaves(t)), pick(leaves(t))];
        const sw = swapLeaves(t, a, b);
        if (show(sw).replace(/[^rc(),]/g, '') !== show(t).replace(/[^rc(),]/g, '') || !valid(sw)) bad = `swap changed the shape: ${show(t)} -> ${show(sw)}`;
        t = sw;
      }
    }
  }
  check('invariants: 200 random sequences of insert, remove and swap', !bad, bad);
}

// ---- normalize ----
shape('normalize: a container of one is its child', normalize(R(L('a'))), L('a'));
shape('normalize: same direction is flattened', normalize(R(L('a'), R(L('b'), L('c')))), R(L('a'), L('b'), L('c')));
shape('normalize: repeated agents keep the first', normalize(R(L('a'), C(L('a'), L('b')))), R(L('a'), L('b')));
eq('normalize: an empty container is null', normalize(R()), null);
same('normalize: a valid tree, same tree', normalize(abc), abc);

// ---- layout (criterion 7) ----
{
  const r = layout(abc);
  eq('layout: row(a, column(b, c)) halves, then halves', [r.get('a'), r.get('b'), r.get('c')], [{ x: 0, y: 0, w: 0.5, h: 1 }, { x: 0.5, y: 0, w: 0.5, h: 0.5 }, { x: 0.5, y: 0.5, w: 0.5, h: 0.5 }]);
  const three = layout(R(L('a'), L('b'), L('c')));
  check('layout: a row of 3 in thirds', [...three.values()].every((x, i) => Math.abs(x.w - 1 / 3) < 1e-12 && Math.abs(x.x - i / 3) < 1e-12));
  eq('layout: an empty tree has no rectangles', layout(null).size, 0);
  let bad = '';
  for (let k = 0; k < 20 && !bad; k++) {
    let t: Tree = null;
    const size = 2 + Math.floor(rnd() * 12);
    for (let i = 0; i < size; i++) t = insertBeside(t, rnd() < 0.2 ? null : pick([...leaves(t), 'none']), rnd() < 0.5 ? 'right' : 'below', `t${i}`);
    const rects = [...layout(t).entries()];
    const area = rects.reduce((s, [, x]) => s + x.w * x.h, 0);
    if (Math.abs(area - 1) > 1e-9) bad = `tree ${k} ${show(t)}: area ${area}`;
    for (let i = 0; i < rects.length && !bad; i++) for (let j = i + 1; j < rects.length && !bad; j++) {
      const [, p] = rects[i], [, q] = rects[j];
      const ox = Math.min(p.x + p.w, q.x + q.w) - Math.max(p.x, q.x), oy = Math.min(p.y + p.h, q.y + q.h) - Math.max(p.y, q.y);
      if (ox > 1e-9 && oy > 1e-9) bad = `tree ${k} ${show(t)}: ${rects[i][0]} overlaps ${rects[j][0]}`;
    }
  }
  check('layout: 20 random trees fill the area exactly with no overlap', !bad, bad);
}

// ---- minSize (criterion 8) ----
eq('min size: a leaf', minSize(L('a')), [360, 320]);
eq('min size: row(a, column(b, c))', minSize(abc), [720, 640]);
eq('min size: row(a, column(b, row(c, d)))', minSize(R(L('a'), C(L('b'), R(L('c'), L('d'))))), [1440, 640]);
eq('min size: a column of 3', minSize(C(L('a'), L('b'), L('c'))), [360, 960]);
eq('min size: a row of 3', minSize(R(L('a'), L('b'), L('c'))), [1080, 320]);
eq('min size: a narrow area lowers the minimum', minSize(ab, 340, 320), [680, 320]);
eq('min size: an empty tree', minSize(null), [0, 0]);

// ---- leaves, replaceLeaf, afterRemove (criterion 9) ----
eq('leaves: reading order', leaves(R(L('a'), C(L('b'), R(L('c'), L('d'))), L('e'))), ['a', 'b', 'c', 'd', 'e']);
eq('leaves: an empty tree', leaves(null), []);
shape('replace: same place, same shape', replaceLeaf(abc, 'b', 'x'), R(L('a'), C(L('x'), L('c'))));
same('replace: by itself, same tree', replaceLeaf(abc, 'b', 'b'), abc);
same('replace: not in the tree, same tree', replaceLeaf(abc, 'zz', 'x'), abc);
same('replace: by one already in the tree, same tree', replaceLeaf(abc, 'b', 'a'), abc);
eq('after remove: the previous leaf', afterRemove(abc, 'c'), 'b');
eq('after remove: the first one gives the next', afterRemove(abc, 'a'), 'b');
eq('after remove: the only one gives none', afterRemove(L('a'), 'a'), null);
eq('after remove: not in the tree gives none', afterRemove(abc, 'x'), null);

// ---- swapLeaves and neighbor (reorder: "Swap with...") ----
shape('swap: a and c trade places', swapLeaves(abc, 'a', 'c'), R(L('c'), C(L('b'), L('a'))));
same('swap: with itself, same tree', swapLeaves(abc, 'a', 'a'), abc);
same('swap: one not in the tree, same tree', swapLeaves(abc, 'a', 'x'), abc);
eq('neighbor: row(a, column(b, c)) in the 4 sides of each', ['a', 'b', 'c'].map((id) => (['left', 'right', 'up', 'down'] as const).map((s) => neighbor(abc, id, s))),
  [[null, 'b', null, null], ['a', null, null, 'c'], ['a', null, 'b', null]]);
eq('neighbor: ties go to the first in reading order', neighbor(R(C(L('a'), L('b')), L('c')), 'c', 'left'), 'a');
eq('neighbor: the longest shared edge wins', neighbor(R(C(L('a'), L('b'), L('c')), C(L('d'), L('e'))), 'd', 'left'), 'a');
eq('neighbor: of the shorter stretch below', neighbor(R(C(L('a'), L('b'), L('c')), C(L('d'), L('e'))), 'b', 'right'), 'd');
eq('neighbor: not in the tree', neighbor(abc, 'x', 'left'), null);
eq('neighbor: a single panel has none', neighbor(L('a'), 'a', 'right'), null);

// ---- focusAgent (criterion 10) ----
same('focus: in the tree, same tree', focusAgent(abc, 'a', 'c'), abc);
same('focus: the active one itself, same tree', focusAgent(abc, 'b', 'b'), abc);
shape('focus: not in the tree replaces the active panel', focusAgent(abc, 'b', 'x'), R(L('a'), C(L('x'), L('c'))));
shape('focus: with no active panel, the first leaf', focusAgent(abc, null, 'x'), R(L('x'), C(L('b'), L('c'))));
shape('focus: an active one not in the tree counts as none', focusAgent(abc, 'zz', 'x'), R(L('x'), C(L('b'), L('c'))));
shape('focus: an empty tree, the root', focusAgent(null, null, 'x'), L('x'));

// ---- parseSplit and the migration (criterion 11) ----
const row3 = parseSplit({ on: true, ids: ['a', 'b', 'c'] });
eq('parse: old {on, ids} becomes one row in the same order', [row3.on, show(row3.tree)], [true, 'r(a,b,c)']);
eq('parse: old with one id is a leaf', parseSplit({ on: false, ids: ['a'] }), { on: false, tree: { id: 'a' } });
eq('parse: old with no ids is empty', parseSplit({ on: true, ids: [] }), { on: true, tree: null });
eq('parse: old with repeated, empty and odd ids', show(parseSplit({ on: true, ids: ['a', 'a', '', 3, null, 'b', { x: 1 }] }).tree), 'r(a,b)');
eq('parse: old with many ids keeps them all (no maximum)', leaves(parseSplit({ on: true, ids: Array.from({ length: 30 }, (_, i) => `a${i}`) }).tree).length, 30);
const saved = { v: 2, on: true, tree: { d: 'r', c: [{ id: 'a' }, { d: 'c', c: [{ id: 'b' }, { id: 'c' }] }] } };
eq('parse: a valid v2 tree is used as is', parseSplit(saved), { on: true, tree: saved.tree });
eq('parse: v2 with an empty tree', parseSplit({ v: 2, on: false, tree: null }), { on: false, tree: null });
eq('parse: v2 with a tree that only needs tidying', show(parseSplit({ v: 2, on: true, tree: { d: 'r', c: [{ id: 'a' }, { d: 'r', c: [{ id: 'b' }] }] } }).tree), 'r(a,b)');
for (const [name, tree] of [
  ['a repeated agent', { d: 'r', c: [{ id: 'a' }, { id: 'a' }] }], ['a bad direction', { d: 'x', c: [{ id: 'a' }] }], ['an empty id', { id: '' }],
  ['a number', 5], ['children not an array', { d: 'r', c: 'a' }], ['a bad child', { d: 'c', c: [{ id: 'a' }, 'b'] }],
  ['too deep', Array.from({ length: 40 }).reduce<unknown>((n, _, i) => ({ d: i % 2 ? 'r' : 'c', c: [n, { id: `z${i}` }] }), { id: 'root' })],
] as const) {
  eq(`parse: v2 with ${name} falls back to ids`, show(parseSplit({ v: 2, on: true, tree, ids: ['p', 'q'] }).tree), 'r(p,q)');
  eq(`parse: v2 with ${name} and no ids is empty`, parseSplit({ v: 2, on: true, tree }), EMPTY_SPLIT);
}
eq('parse: v2 with no tree at all falls back to ids', show(parseSplit({ v: 2, on: true, ids: ['p'] }).tree), 'p');
for (const [name, raw] of [['null', null], ['a string', 'on'], ['a number', 1], ['an array', ['a']], ['no on', { ids: ['a'] }], ['on not a boolean', { on: 'yes', ids: ['a'] }], ['ids not an array', { on: true, ids: 'a' }], ['undefined', undefined], ['v2 with on not a boolean', { v: 2, on: 1, tree: { id: 'a' } }]] as const) {
  eq(`parse: ${name} is the empty state`, parseSplit(raw), EMPTY_SPLIT);
}
{
  const raw = { on: true, ids: ['a', 'b'] }, copy = JSON.stringify(raw);
  parseSplit(raw);
  eq('parse: reading does not change the stored value', JSON.stringify(raw), copy);
}

// ---- same reference when nothing changes (criterion 12) ----
{
  const t = R(L('a'), C(L('b'), L('c')));
  const results = [insertBeside(t, 'a', 'right', 'b'), removeLeaf(t, 'x'), replaceLeaf(t, 'a', 'a'), swapLeaves(t, 'b', 'b'), focusAgent(t, 'a', 'c'), normalize(t)];
  check('same tree: insert of one already there, remove of a missing one, replace by itself, swap with itself, focus, normalize', results.every((x) => x === t));
}

// ---- nextPane ----
eq('next: right', nextPane(['a', 'b', 'c'], 'a', 1), 'b');
eq('next: right wraps', nextPane(['a', 'b', 'c'], 'c', 1), 'a');
eq('next: left wraps', nextPane(['a', 'b', 'c'], 'a', -1), 'c');
eq('next: left', nextPane(['a', 'b', 'c'], 'c', -1), 'b');
eq('next: unknown active, right is the first', nextPane(['a', 'b'], 'x', 1), 'a');
eq('next: unknown active, left is the last', nextPane(['a', 'b'], null, -1), 'b');
eq('next: one panel, nothing', nextPane(['a'], 'a', 1), null);
eq('next: no panel, nothing', nextPane([], null, -1), null);
eq('next: walks the reading order of a tree', (() => { const order = leaves(R(L('a'), C(L('b'), L('c')))); const seen = []; let at: string | null = 'a'; for (let i = 0; i < 3; i++) { at = nextPane(order, at, 1); seen.push(at); } return seen; })(), ['b', 'c', 'a']);

// ---- tabStop (Tab in reading order, not DOM order) ----
// ids [A1, A2, A3] sit in the DOM sorted (A2, A1, A3) but read A1 | A2 | A3: `order` is the reading list, one control each here.
const visual = ['A1', 'A2', 'A3'];
const walk = (back: boolean) => { const seen: string[] = []; let at: number | null = null; for (;;) { const to = tabStop(visual.length, at, back); if (to === null || to === 'out') return [...seen, String(to)]; seen.push(visual[to]); at = to; } };
eq('tab: from outside forward enters on the first panel and visits all in reading order', walk(false), ['A1', 'A2', 'A3', 'out']);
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
