// What the web's command palette lists (web/lib/paletteRules.ts): order, filter without accents, the agent caps, hidden sections,
// "More sections" and the synonyms of web/lib/sections.ts in English and Spanish. No model, no browser.
// Usage: HIVE_AM_HOME=$(mktemp -d) npx tsx scripts/test-web-palette.ts
import './_guard.js';
import { EMPTY_AGENTS, EMPTY_RECENT, MAX_AGENTS, normalize, paletteSections, pinnedDigit, type GoTo, type PaletteAgent, type PaletteInput } from '../../web/lib/paletteRules.ts';
import { MAX_PINNED, MAX_RECENT, canPin, movePin, parseIds, prunePins, pruneRecent, pushRecent, togglePin } from '../../web/lib/pinRules.ts';
import { MENU_IDS, MORE_IDS, SECTIONS } from '../../web/lib/sections.ts';
import { en } from '../../web/lib/i18n/en.ts';
import { es } from '../../web/lib/i18n/es.ts';
let fail = 0;
const eq = (name: string, got: unknown, want: unknown) => { const ok = JSON.stringify(got) === JSON.stringify(want); console.log(ok ? 'PASS' : 'FAIL', name, ok ? '' : `got ${JSON.stringify(got)} want ${JSON.stringify(want)}`); if (!ok) fail++; };

const ag = (id: string, over: Partial<PaletteAgent> = {}): PaletteAgent => ({ id, name: id, role: 'worker', description: '', provider: 'claude', model: '', status: 'idle', colony_id: null, updated_at: 0, ...over });
// The screens as the palette builds them (components/CommandPalette.tsx), with the interface in English or in Spanish.
type Dict = Record<keyof typeof en, string>;
const goToIn = (dict: Dict): GoTo[] => SECTIONS.map((s) => ({ id: s.id, label: dict[s.labelKey as keyof Dict], href: s.href, keywords: s.keywords, more: s.more }));
const goTo = goToIn(en);
const actionsIn = (dict: Dict) => [{ id: 'activity', label: dict['cmd.act.activity'] }, { id: 'jumpNeeding', label: dict['cmd.act.jumpNeeding'], needsNeeding: true }, { id: 'markAll', label: dict['attn.markAll'], needsUnread: true }, { id: 'theme', label: dict['nav.switchTheme'] }, { id: 'shortcuts', label: dict['cmd.act.shortcuts'] }];
const actions = actionsIn(en);
const input = (over: Partial<PaletteInput> = {}): PaletteInput => ({ query: '', ready: true, agents: [], colonies: [], unread: {}, lastChat: '', goTo, actions, ...over });
const ids = (r: ReturnType<typeof paletteSections>, section: string) => r.sections.find((s) => s.id === section)?.items.map((i) => i.key) ?? null;

eq('normalize: accents and case', normalize('Ágil Ñandú'), 'agil nandu');
eq('normalize: "agil" finds "Ágil"', normalize('Revisor Ágil').includes(normalize('agil')), true);
eq('normalize: query with accents finds plain text', normalize('agil').includes(normalize('Ágil')), true);

// order with an empty query
const agents = [ag('old', { updated_at: 1 }), ag('new', { updated_at: 9 }), ag('mid', { updated_at: 5 }), ag('busy', { status: 'running', updated_at: 0 }), ag('last', { updated_at: 2 })];
const r = paletteSections(input({ agents, lastChat: 'last', anyNeeding: true, unread: { mid: { kind: 'done', at: 5, snippet: '' }, old: { kind: 'error', at: 9, snippet: '' }, gone: { kind: 'done', at: 10, snippet: '' } } }));
eq('sections in order', r.sections.map((s) => s.id), ['unread', 'more', 'agents', 'screens', 'actions']);
eq('unread: failed first, agents that no longer exist left out', ids(r, 'unread'), ['u:old', 'u:mid']);
eq('agents: working, then the last chat, then most recently active', ids(r, 'agents'), ['a:busy', 'a:last', 'a:new', 'a:mid', 'a:old']);
eq('flat list follows the sections', r.items.length, 2 + MORE_IDS.length + 5 + MENU_IDS.length + 5);
eq('with notices the unread actions show', ids(r, 'actions'), ['x:activity', 'x:jumpNeeding', 'x:markAll', 'x:theme', 'x:shortcuts']);
eq('empty query: More sections holds the five out of the menu, in order', ids(r, 'more'), MORE_IDS.map((id) => `s:${id}`));
eq('empty query: More sections is Relations, Connections, Agent types, Skills and Sessions', MORE_IDS, ['relations', 'connections', 'types', 'skills', 'sessions']);
eq('empty query: Go to lists only the menu screens, no repeats', ids(r, 'screens'), MENU_IDS.map((id) => `s:${id}`));
eq('Go to: Home first, Colony at /colony', [goTo[0].id, goTo.find((g) => g.id === 'colony')?.href], ['home', '/colony']);
eq('empty query: More sections comes before Agents', r.sections.findIndex((s) => s.id === 'more') < r.sections.findIndex((s) => s.id === 'agents'), true);

// no notices
const none = paletteSections(input({ agents }));
eq('no notices: no Unread section', none.sections.map((s) => s.id), ['more', 'agents', 'screens', 'actions']);
eq('no notices and nobody needing: jump and mark all are hidden', ids(none, 'actions'), ['x:activity', 'x:theme', 'x:shortcuts']);
eq('no notices but an agent in error: the jump shows, mark all does not', ids(paletteSections(input({ agents, anyNeeding: true })), 'actions'), ['x:activity', 'x:jumpNeeding', 'x:theme', 'x:shortcuts']);

// cap
const sixty = Array.from({ length: 60 }, (_, i) => ag(`a${i}`, { updated_at: i }));
const capped = paletteSections(input({ agents: sixty }));
eq('empty query, 60 agents: 5 rows', ids(capped, 'agents')?.length, EMPTY_AGENTS);
eq('empty query, 60 agents: more is set', capped.more, true);
eq('empty query, 6 agents: 5 rows and more', [ids(paletteSections(input({ agents: sixty.slice(0, 6) })), 'agents')?.length, paletteSections(input({ agents: sixty.slice(0, 6) })).more], [5, true]);
eq('empty query, 5 agents: no more', paletteSections(input({ agents: sixty.slice(0, 5) })).more, false);
eq('empty query, 27 agents: the 5 most recently active', ids(paletteSections(input({ agents: sixty.slice(0, 27) })), 'agents'), ['a:a26', 'a:a25', 'a:a24', 'a:a23', 'a:a22']);
const typed = paletteSections(input({ agents: sixty, query: 'a' }));
eq('query, 60 agents: 50 rows', ids(typed, 'agents')?.length, MAX_AGENTS);
eq('query, 60 agents: more is set', typed.more, true);
eq('query, 50 agents: no more', paletteSections(input({ agents: sixty.slice(0, 50), query: 'a' })).more, false);
eq('query: no More sections, the five go back to Go to', paletteSections(input({ query: 's' })).sections.some((s) => s.id === 'more'), false);
const many = Array.from({ length: 200 }, (_, i) => ag(`agent${i}`, { name: `Agent ${i}`, description: i % 2 ? 'reviews code' : 'writes docs' }));
const t0 = performance.now();
const filtered = paletteSections(input({ agents: many, query: 'Agent 19' }));
const ms = performance.now() - t0;
eq('200 agents filtered: Agent 19 and 190 to 199', ids(filtered, 'agents')?.length, 11);
eq('200 agents filtered: fast', ms < 50, true);
eq('200 agents, broad filter: still capped with more', [ids(paletteSections(input({ agents: many, query: 'docs' })), 'agents')?.length, paletteSections(input({ agents: many, query: 'docs' })).more], [50, true]);

// filter fields
const fields = [ag('r', { name: 'Revisor', colony_id: 'c1' }), ag('k', { name: 'Kiro helper', provider: 'kiro' }), ag('m', { name: 'Modeler', model: 'claude-sonnet-5-5' }), ag('d', { name: 'Docs', description: 'Escribe la documentación' })];
const cols = [{ id: 'c1', name: 'Equipo Ágil' }];
eq('filter: by colony, without accents', ids(paletteSections(input({ agents: fields, colonies: cols, query: 'agil' })), 'agents'), ['a:r']);
eq('filter: by provider id', ids(paletteSections(input({ agents: fields, query: 'kiro' })), 'agents'), ['a:k']);
eq('filter: by provider name', ids(paletteSections(input({ agents: fields, query: 'claude code', providerNames: { claude: 'Claude Code' } })), 'agents'), ['a:r', 'a:m', 'a:d']);
eq('filter: by model', ids(paletteSections(input({ agents: fields, query: 'sonnet' })), 'agents'), ['a:m']);
eq('filter: by description, without accents', ids(paletteSections(input({ agents: fields, query: 'documentacion' })), 'agents'), ['a:d']);
eq('filter: case does not matter', ids(paletteSections(input({ agents: fields, query: 'REVISOR' })), 'agents'), ['a:r']);
eq('filter: screens and actions too', [ids(paletteSections(input({ query: 'sess' })), 'screens'), ids(paletteSections(input({ query: 'theme' })), 'actions')], [['s:sessions'], ['x:theme']]);
eq('filter: empty sections are hidden', paletteSections(input({ agents: fields, query: 'revisor' })).sections.map((s) => s.id), ['agents']);
eq('filter: nothing matches', paletteSections(input({ agents: fields, query: 'zzz' })).items.length, 0);
eq('filter: unread follows the query', ids(paletteSections(input({ agents: fields, query: 'docs', unread: { d: { kind: 'done', at: 1, snippet: '' }, r: { kind: 'done', at: 2, snippet: '' } } })), 'unread'), ['u:d']);

// loading
const loading = paletteSections(input({ ready: false, agents: fields, unread: { r: { kind: 'done', at: 1, snippet: '' } } }));
eq('loading: no agents, only the screens and Actions', loading.sections.map((s) => s.id), ['more', 'screens', 'actions']);
eq('loading, with a query: no agents', paletteSections(input({ ready: false, agents: fields, query: 'revisor' })).items.length, 0);

// pinned, unread by urgency and recent, with an empty query
const team = ['p1', 'p2', 'p3', 'r1', 'r2', 'r3', 'r4', 'r5', 'r6', 'f', 'q', 'd', 'x1', 'x2', 'x3'].map((id, i) => ag(id, { updated_at: i, status: id === 'f' ? 'error' : 'idle' }));
const full = paletteSections(input({
  agents: team, pinned: ['p2', 'gone', 'p1', 'p3'], recent: ['p1', 'r1', 'gone', 'r2', 'r3', 'r4', 'r5', 'r6'],
  unread: { d: { kind: 'done', at: 30, snippet: '' }, q: { kind: 'done', at: 10, snippet: '', ask: true }, f: { kind: 'done', at: 1, snippet: '' }, x1: { kind: 'error', at: 5, snippet: '' } },
}));
eq('empty query: Pinned, Unread, Recent, More, Agents, Go to, Actions', full.sections.map((s) => s.id), ['pinned', 'unread', 'recent', 'more', 'agents', 'screens', 'actions']);
eq('pinned: in key order, a pinned id that no longer exists is skipped', ids(full, 'pinned'), ['p:p2', 'p:p1', 'p:p3']);
eq('pinned: each row carries its digit', full.sections[0].items.map((i) => (i.kind === 'pinned' ? i.digit : 0)), [1, 2, 3]);
eq('unread: failed (error status or error notice), then asks, then done; the most recent first in each', ids(full, 'unread'), ['u:x1', 'u:f', 'u:q', 'u:d']);
eq('recent: at most 5, newest first, no pinned agent and no deleted one', ids(full, 'recent'), ['r:r1', 'r:r2', 'r:r3', 'r:r4', 'r:r5']);
eq('recent: the cap', EMPTY_RECENT, 5);
eq('agents: none already in Pinned or Recent', ids(full, 'agents')?.some((k) => ['p1', 'p2', 'p3', 'r1', 'r2', 'r3', 'r4', 'r5'].includes(k.slice(2))), false);
eq('agents: the rest by recent activity', ids(full, 'agents'), ['a:x3', 'a:x2', 'a:x1', 'a:d', 'a:q']);
const before = paletteSections(input({ ready: false, agents: team, pinned: ['p1'], recent: ['r1'], unread: { d: { kind: 'done', at: 1, snippet: '' } } }));
eq('before ready: no Pinned, Unread, Recent or Agents', before.sections.map((s) => s.id), ['more', 'screens', 'actions']);
const withText = paletteSections(input({ agents: [ag('beta', { updated_at: 9 }), ag('bravo', { updated_at: 1 }), ag('bold', { updated_at: 5, status: 'running' })], pinned: ['bravo'], recent: ['beta'], query: 'b' }));
eq('with text: no Pinned or Recent section', withText.sections.some((s) => s.id === 'pinned' || s.id === 'recent'), false);
eq('with text: a pinned agent goes above an unpinned one of the same rank, working still first', ids(withText, 'agents'), ['a:bold', 'a:bravo', 'a:beta']);
eq('with text: pinned does not beat the last chat', ids(paletteSections(input({ agents: [ag('beta'), ag('bravo')], pinned: ['bravo'], lastChat: 'beta', query: 'b' })), 'agents'), ['a:beta', 'a:bravo']);

// pinnedDigit: 1 to 9 with the field empty
const no = { ctrlKey: false, metaKey: false, altKey: false, shiftKey: false };
const pins = ['a', 'b', 'c'];
eq('digit: 1, 2 and 3 open the pinned agents', ['1', '2', '3'].map((k) => pinnedDigit(k, no, false, '', pins)), ['a', 'b', 'c']);
eq('digit: 4 with 3 pinned is typed', pinnedDigit('4', no, false, '', pins), null);
eq('digit: 0 is typed', pinnedDigit('0', no, false, '', pins), null);
eq('digit: 9 with 9 pinned', pinnedDigit('9', no, false, '', 'abcdefghi'.split('')), 'i');
eq('digit: with text in the field it is typed', pinnedDigit('1', no, false, 'x', pins), null);
eq('digit: a space counts as text', pinnedDigit('1', no, false, ' ', pins), null);
for (const m of ['ctrlKey', 'metaKey', 'altKey', 'shiftKey'] as const) eq(`digit: with ${m} it is not a jump`, pinnedDigit('1', { ...no, [m]: true }, false, '', pins), null);
eq('digit: while composing it is not a jump', pinnedDigit('1', no, true, '', pins), null);
eq('digit: a letter is not a jump', pinnedDigit('a', no, false, '', pins), null);

// pin and recent rules
let pinned: string[] = [];
for (const id of 'abcdefghi') pinned = togglePin(pinned, id);
eq('pins: 9 fit', pinned.length, MAX_PINNED);
const tenth = togglePin(pinned, 'j');
eq('pins: a 10th is refused, same array', [canPin(pinned, 'j'), tenth === pinned], [false, true]);
eq('pins: with 9, a pinned one can still be unpinned', canPin(pinned, 'c'), true);
eq('pins: unpinning renumbers', togglePin(pinned, 'b').slice(0, 3), ['a', 'c', 'd']);
eq('pins: toggling twice is back', togglePin(togglePin(['a'], 'b'), 'b'), ['a']);
eq('pins: move up and down', [movePin(['a', 'b', 'c'], 'c', -1), movePin(['a', 'b', 'c'], 'a', 1)], [['a', 'c', 'b'], ['b', 'a', 'c']]);
const ends = ['a', 'b'];
eq('pins: moving past the ends or an unknown id keeps the same array', [movePin(ends, 'a', -1) === ends, movePin(ends, 'b', 1) === ends, movePin(ends, 'z', 1) === ends], [true, true, true]);
const live = new Set(['a', 'c', 'e']);
eq('pins: pruning keeps the order', prunePins(['e', 'b', 'a', 'd', 'c'], live, true), ['e', 'a', 'c']);
const stored = ['x', 'a'];
eq('pins: no pruning before ready', prunePins(stored, live, false) === stored, true);
eq('pins: nothing to prune keeps the same array', prunePins(['a', 'c'], live, true).length === 2 && (() => { const k = ['a', 'c']; return prunePins(k, live, true) === k; })(), true);
let rec: string[] = [];
for (const id of 'abcdefghij') rec = pushRecent(rec, id);
eq('recent: keeps 8, the newest first', rec, ['j', 'i', 'h', 'g', 'f', 'e', 'd', 'c']);
eq('recent: the cap', MAX_RECENT, 8);
eq('recent: a repeated id moves to the front', pushRecent(rec, 'f'), ['f', 'j', 'i', 'h', 'g', 'e', 'd', 'c']);
eq('recent: already first keeps the same array', pushRecent(rec, 'j') === rec, true);
eq('recent: pruning only when ready', [pruneRecent(['a', 'x'], live, false), pruneRecent(['a', 'x'], live, true)], [['a', 'x'], ['a']]);
eq('stored ids: only distinct strings, capped', [parseIds(['a', 1, 'a', '', null, 'b'], 9), parseIds('x', 9), parseIds(['a', 'b', 'c'], 2)], [['a', 'b'], [], ['a', 'b']]);

// synonyms: each of the five is the first screen for its Spanish name, its English name and its keywords, in either interface language
const label = (dict: Dict, id: string) => dict[SECTIONS.find((s) => s.id === id)!.labelKey as keyof Dict];
for (const [lang, dict] of [['en', en], ['es', es]] as const) {
  for (const id of MORE_IDS) {
    for (const query of [label(es, id), label(en, id), ...SECTIONS.find((s) => s.id === id)!.keywords]) {
      eq(`${lang} interface: "${query}" finds ${id} first`, ids(paletteSections(input({ query, goTo: goToIn(dict), actions: actionsIn(dict) })), 'screens')?.[0], `s:${id}`);
    }
  }
  for (const query of [label(es, 'home'), label(en, 'home'), ...SECTIONS.find((s) => s.id === 'home')!.keywords]) {
    eq(`${lang} interface: "${query}" finds home first`, ids(paletteSections(input({ query, goTo: goToIn(dict) })), 'screens')?.[0], 's:home');
  }
  // the searches of the design, with Enter on the first screen
  const searches: [string, string][] = [['skills', 'skills'], ['sesiones', 'sessions'], ['sessions', 'sessions'], ['conexiones', 'connections'], ['telegram', 'connections'], ['tipos', 'types'], ['types', 'types'], ['relaciones', 'relations'], ['grafo', 'relations'], ['habilidades', 'skills'], ['historial', 'sessions']];
  for (const [query, id] of searches) eq(`${lang} interface: design search "${query}" opens ${id}`, paletteSections(input({ query, goTo: goToIn(dict) })).sections.find((s) => s.id === 'screens')?.items[0]?.key, `s:${id}`);
  // with text, every screen is in Go to
  for (const s of SECTIONS) eq(`${lang} interface: its own name finds ${s.id}`, ids(paletteSections(input({ query: label(dict, s.id), goTo: goToIn(dict) })), 'screens')?.includes(`s:${s.id}`), true);
}
const via = (query: string, dict: Dict) => { const i = paletteSections(input({ query, goTo: goToIn(dict) })).sections.find((s) => s.id === 'screens')?.items[0]; return i?.kind === 'screen' ? i.via ?? null : 'none'; };
eq('via: the keyword that matched shows', via('telegram', es), 'telegram');
eq('via: a partial keyword shows whole', via('teleg', en), 'telegram');
eq('via: not when the label matched', [via('conexiones', es), via('connections', en)], [null, null]);
eq('via: the other language is a keyword', [via('conexiones', en), via('sessions', es)], ['conexiones', 'sessions']);
eq('via: a screen found by name goes before one found by keyword', ids(paletteSections(input({ query: 'tipos', goTo: goToIn(es) })), 'screens'), ['s:types']);
eq('via: never with an empty query', paletteSections(input({})).items.some((i) => i.kind === 'screen' && i.via !== undefined), false);
// the Keyboard shortcuts action, by its label in each language
for (const [query, dict] of [['shortcuts', en], ['keyboard', en], ['atajos', es], ['teclado', es]] as const) eq(`action: "${query}" finds Keyboard shortcuts`, ids(paletteSections(input({ query, actions: actionsIn(dict) })), 'actions'), ['x:shortcuts']);
// the split view action: only on an agent's chat, found by "split" or "dividida" in either language
const splitIn = (dict: Dict, on = false) => [...actionsIn(dict), { id: 'split', label: dict[on ? 'cmd.act.splitOff' : 'cmd.act.split'], needsAgentRoute: true, keywords: ['split', 'dividida', 'split view', 'vista dividida'] }];
eq('split: not offered off an agent route', ids(paletteSections(input({ actions: splitIn(en) })), 'actions')?.includes('x:split'), false);
eq('split: offered on an agent route', ids(paletteSections(input({ actions: splitIn(en), agentRoute: true })), 'actions')?.includes('x:split'), true);
for (const [lang, dict] of [['en', en], ['es', es]] as const) {
  for (const query of ['split', 'dividida', 'Split view', 'Vista dividida']) {
    eq(`split ${lang}: "${query}" finds it on an agent route`, ids(paletteSections(input({ query, actions: splitIn(dict), agentRoute: true })), 'actions'), ['x:split']);
    eq(`split ${lang}: "${query}" finds nothing off an agent route`, ids(paletteSections(input({ query, actions: splitIn(dict) })), 'actions'), null);
  }
  eq(`split ${lang}: with the mode on the label says turn off and still matches`, ids(paletteSections(input({ query: 'dividida', actions: splitIn(dict, true), agentRoute: true })), 'actions'), ['x:split']);
}
eq('split: keywords never add an action to an empty query twice', ids(paletteSections(input({ actions: splitIn(en), agentRoute: true })), 'actions')?.filter((k) => k === 'x:split').length, 1);
console.log(fail ? `${fail} FAILED` : 'ALL PASSED'); process.exit(fail ? 1 : 0);
