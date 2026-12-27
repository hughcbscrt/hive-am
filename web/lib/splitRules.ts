import { parseIds } from './pinRules';

/*
 * The split view of the chat as a tiling, with no React or DOM, so `server/scripts/test-web-split.ts` checks it. The layout is a
 * tree: a leaf is an agent's panel, a container is a row (`r`, children left to right) or a column (`c`, top to bottom), and the
 * children of a container share its space in equal parts. There is no maximum of panels: when they do not fit at `MIN_W` x
 * `MIN_H` each, the area scrolls. Every function returns the same tree when nothing changes, so nothing is written.
 */

export const SPLIT_KEY = 'hive-am.split';
/** Narrowest and lowest a panel may be, in px (unless the area itself is smaller). */
export const MIN_W = 360;
export const MIN_H = 320;
/** Deepest tree read from storage; anything deeper is taken as corrupt. */
const MAX_DEPTH = 32;

export interface Leaf { id: string }
export interface Box { d: 'r' | 'c'; c: Node[] }
export type Node = Leaf | Box;
export type Tree = Node | null;
export type Dir = 'right' | 'below';
export type Side = 'left' | 'right' | 'up' | 'down';
/** A leaf's place, as fractions of the whole area (0 to 1). */
export interface Rect { x: number; y: number; w: number; h: number }

export interface SplitState { on: boolean; tree: Tree }
export const EMPTY_SPLIT: SplitState = { on: false, tree: null };

export const isLeaf = (n: Node): n is Leaf => 'id' in n;
const dirOf = (dir: Dir): 'r' | 'c' => (dir === 'right' ? 'r' : 'c');

/**
 * The invariants, enforced after every operation: a container has 2 or more children, never a child with its own direction
 * (flattened into it), and each agent appears once (the first one in reading order stays). An empty result is null.
 */
export function normalize(tree: Tree): Tree {
  if (!tree) return null;
  const seen = new Set<string>();
  const walk = (n: Node): Node | null => {
    if (isLeaf(n)) { if (seen.has(n.id)) return null; seen.add(n.id); return n; }
    let changed = false;
    const out: Node[] = [];
    for (const ch of n.c) {
      const k = walk(ch);
      if (k !== ch) changed = true;
      if (!k) continue;
      if (!isLeaf(k) && k.d === n.d) { out.push(...k.c); changed = true; } else out.push(k);
    }
    if (!out.length) return null;
    if (out.length === 1) return out[0];
    return changed ? { d: n.d, c: out } : n;
  };
  return walk(tree);
}

/** The agents in reading order (depth first: left to right, top to bottom): the order of `[`, `]`, Tab and the strip. */
export function leaves(tree: Tree): string[] {
  const out: string[] = [];
  const walk = (n: Node) => { if (isLeaf(n)) out.push(n.id); else n.c.forEach(walk); };
  if (tree) walk(tree);
  return out;
}

/** Each leaf's rectangle: every child of a container gets `1/n` of its space (a nested container counts as one child). */
export function layout(tree: Tree): Map<string, Rect> {
  const out = new Map<string, Rect>();
  const walk = (n: Node, r: Rect) => {
    if (isLeaf(n)) { out.set(n.id, r); return; }
    const k = n.c.length;
    n.c.forEach((ch, i) => walk(ch, n.d === 'r'
      ? { x: r.x + (r.w * i) / k, y: r.y, w: r.w / k, h: r.h }
      : { x: r.x, y: r.y + (r.h * i) / k, w: r.w, h: r.h / k }));
  };
  if (tree) walk(tree, { x: 0, y: 0, w: 1, h: 1 });
  return out;
}

/**
 * The size the whole tree needs so no panel is smaller than `minW` x `minH`: a row needs `n` times its widest child and its
 * tallest one; a column, its widest child and `n` times its tallest one. [0, 0] for an empty tree.
 */
export function minSize(tree: Tree, minW = MIN_W, minH = MIN_H): [number, number] {
  const walk = (n: Node): [number, number] => {
    if (isLeaf(n)) return [minW, minH];
    const s = n.c.map(walk);
    const w = Math.max(...s.map((x) => x[0])), h = Math.max(...s.map((x) => x[1]));
    return n.d === 'r' ? [n.c.length * w, h] : [w, n.c.length * h];
  };
  return tree ? walk(tree) : [0, 0];
}

const has = (tree: Tree, id: string) => leaves(tree).includes(id);

/**
 * Adds `newId` next to `targetId` (null = the whole view). Next to a leaf: in its parent right after it when the parent already
 * goes that way, otherwise the leaf becomes a container `[target, new]`. The whole view: appended when the root goes that way,
 * otherwise the root becomes a container `[root, new]`. An empty tree makes the new leaf the root; a target that is not in the
 * tree counts as the whole view. Same tree when the agent is already in it.
 */
export function insertBeside(tree: Tree, targetId: string | null, dir: Dir, newId: string): Tree {
  if (!newId || has(tree, newId)) return tree;
  const leaf: Leaf = { id: newId };
  if (!tree) return leaf;
  const d = dirOf(dir);
  if (targetId === null || !has(tree, targetId)) {
    return !isLeaf(tree) && tree.d === d ? { d, c: [...tree.c, leaf] } : { d, c: [tree, leaf] };
  }
  const walk = (n: Node): Node => {
    if (isLeaf(n)) return n.id === targetId ? { d, c: [n, leaf] } : n;
    const at = n.c.findIndex((ch) => isLeaf(ch) && ch.id === targetId);
    if (at >= 0 && n.d === d) return { d, c: [...n.c.slice(0, at + 1), leaf, ...n.c.slice(at + 1)] };
    return { d: n.d, c: n.c.map(walk) };
  };
  return normalize(walk(tree));
}

/** Takes a leaf out; a container left with one child is replaced by it (and flattened into its parent when they go the same way). */
export function removeLeaf(tree: Tree, id: string): Tree {
  if (!tree || !has(tree, id)) return tree;
  const walk = (n: Node): Node | null => (isLeaf(n) ? (n.id === id ? null : n) : { d: n.d, c: n.c.map(walk).filter((x): x is Node => !!x) });
  return normalize(walk(tree));
}

/** Another agent in the same place; same tree when `id` is not in it, or `newId` already is. */
export function replaceLeaf(tree: Tree, id: string, newId: string): Tree {
  if (!tree || id === newId || !newId || !has(tree, id) || has(tree, newId)) return tree;
  const walk = (n: Node): Node => (isLeaf(n) ? (n.id === id ? { id: newId } : n) : { d: n.d, c: n.c.map(walk) });
  return walk(tree);
}

/** Two agents trade places; the shape does not change. Same tree unless both are in it and differ. */
export function swapLeaves(tree: Tree, a: string, b: string): Tree {
  if (!tree || a === b || !has(tree, a) || !has(tree, b)) return tree;
  const walk = (n: Node): Node => (isLeaf(n) ? (n.id === a ? { id: b } : n.id === b ? { id: a } : n) : { d: n.d, c: n.c.map(walk) });
  return walk(tree);
}

const EPS = 1e-9;
/**
 * The panel touching `id` on that side: of the leaves whose opposite edge lies on that edge, the one sharing the longest stretch
 * of it (a tie goes to the first in reading order). Null at the edge of the view.
 */
export function neighbor(tree: Tree, id: string, side: Side): string | null {
  const rects = layout(tree), r = rects.get(id);
  if (!r) return null;
  const horizontal = side === 'left' || side === 'right';
  let best: string | null = null, bestLen = EPS;
  for (const other of leaves(tree)) {
    if (other === id) continue;
    const o = rects.get(other)!;
    const touches = side === 'left' ? Math.abs(o.x + o.w - r.x) < EPS : side === 'right' ? Math.abs(r.x + r.w - o.x) < EPS
      : side === 'up' ? Math.abs(o.y + o.h - r.y) < EPS : Math.abs(r.y + r.h - o.y) < EPS;
    if (!touches) continue;
    const len = horizontal ? Math.min(r.y + r.h, o.y + o.h) - Math.max(r.y, o.y) : Math.min(r.x + r.w, o.x + o.w) - Math.max(r.x, o.x);
    if (len > bestLen + EPS) { best = other; bestLen = len; }
  }
  return best;
}

/** The active panel after removing `id`: the previous leaf in reading order, else the next, else none. */
export function afterRemove(tree: Tree, id: string): string | null {
  const order = leaves(tree), at = order.indexOf(id);
  if (at < 0) return null;
  return order[at - 1] ?? order[at + 1] ?? null;
}

/**
 * Showing `targetId` (a link, the side list, the palette, `Ctrl/⌘ .`, a notice) while the split view is on: already in the tree,
 * nothing moves (it just becomes the active panel); not in it, it takes the place of the active panel (of the first one with no
 * active panel; the root of an empty tree). The agent it replaces leaves the view; nothing is lost (its draft is kept).
 */
export function focusAgent(tree: Tree, activeId: string | null, targetId: string): Tree {
  if (!tree) return { id: targetId };
  if (has(tree, targetId)) return tree;
  const order = leaves(tree);
  return replaceLeaf(tree, activeId && order.includes(activeId) ? activeId : order[0], targetId);
}

/** A stored tree as it is, or undefined when it is not a well formed one (bad nodes, repeated agents, too deep). */
function parseTree(raw: unknown): Tree | undefined {
  if (raw === null) return null;
  const seen = new Set<string>();
  const walk = (n: unknown, depth: number): Node | undefined => {
    if (depth > MAX_DEPTH || !n || typeof n !== 'object' || Array.isArray(n)) return undefined;
    const o = n as { id?: unknown; d?: unknown; c?: unknown };
    if ('id' in o) {
      if (typeof o.id !== 'string' || !o.id || seen.has(o.id)) return undefined;
      seen.add(o.id);
      return { id: o.id };
    }
    if ((o.d !== 'r' && o.d !== 'c') || !Array.isArray(o.c)) return undefined;
    const c: Node[] = [];
    for (const ch of o.c) { const k = walk(ch, depth + 1); if (!k) return undefined; c.push(k); }
    return { d: o.d, c };
  };
  const t = walk(raw, 1);
  return t === undefined ? undefined : normalize(t);
}

/**
 * Whatever was stored, as a valid state. The current format is `{ v: 2, on, tree }`. An older `{ on, ids }` (or a v2 value whose
 * tree is corrupt but still has `ids`) becomes one row with all of them in the same order; anything else, the empty state.
 * Reading never writes: the new format is saved on the first change.
 */
export function parseSplit(raw: unknown): SplitState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return EMPTY_SPLIT;
  const r = raw as { v?: unknown; on?: unknown; tree?: unknown; ids?: unknown };
  if (typeof r.on !== 'boolean') return EMPTY_SPLIT;
  if (r.v === 2 && 'tree' in r) {
    const tree = parseTree(r.tree);
    if (tree !== undefined) return { on: r.on, tree };
  }
  if (!Array.isArray(r.ids)) return EMPTY_SPLIT;
  const ids = parseIds(r.ids, Infinity);
  return { on: r.on, tree: ids.length === 0 ? null : ids.length === 1 ? { id: ids[0] } : { d: 'r', c: ids.map((id) => ({ id })) } };
}

/** The panel `by` places from the active one in reading order, wrapping; null with fewer than 2 panels. */
export function nextPane(order: string[], activeId: string | null, by: -1 | 1): string | null {
  if (order.length < 2) return null;
  const at = activeId ? order.indexOf(activeId) : -1;
  if (at < 0) return order[by > 0 ? 0 : order.length - 1];
  return order[(at + by + order.length) % order.length];
}

/**
 * Tab among the panels' controls, which sit in DOM order by id while the screen shows them in reading order. `order` holds `count`
 * controls in reading order (panel after panel); `at` is the focused one, or null when the focus is outside and the browser's
 * next stop in that direction would land inside the panels. Returns the index to focus (entering forward is the first one,
 * backward the last one), or 'out' when the key leaves the panels on that side; null leaves it to the browser.
 */
export function tabStop(count: number, at: number | null, back: boolean): number | 'out' | null {
  if (count <= 0) return null;
  if (at === null) return tabGap(count, back ? count : 0, back);
  if (at < 0 || at >= count) return null;
  const to = at + (back ? -1 : 1);
  return to >= 0 && to < count ? to : 'out';
}

/** Like `tabStop` from a focus that is not a stop (a panel's thread): `gap` is its place, between stops `gap - 1` and `gap`. */
export function tabGap(count: number, gap: number, back: boolean): number | 'out' | null {
  if (count <= 0 || gap < 0 || gap > count) return null;
  const to = back ? gap - 1 : gap;
  return to >= 0 && to < count ? to : 'out';
}
