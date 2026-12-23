// Claude's model list without a model or a server: the catalog Claude Code keeps in `$CLAUDE_CONFIG_DIR/cache/model-catalog/` is written to a temporary
// folder and `listModels('claude')` is checked: aliases first, labels from the catalog, deprecated and disabled models left out, the fixed fallback when the
// file is missing or broken, the newest `*-cc.json` winning and the file parsed again only when its mtime changes. Usage:
//   HIVE_AM_HOME=$(mktemp -d) npx tsx scripts/test-claude-models.ts
import './_guard.js';
import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CLAUDE_FALLBACK, claudeCatalogParses, listModels, parseClaudeCatalog } from '../src/models.js';

let fail = 0;
const check = (ok: boolean, what: string) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) fail++; };
const eq = (what: string, got: unknown, want: unknown) => { const ok = JSON.stringify(got) === JSON.stringify(want); check(ok, ok ? what : `${what}: got ${JSON.stringify(got)} want ${JSON.stringify(want)}`); };
const ids = (l: { id: string }[]) => l.map((m) => m.id);

const root = mkdtempSync(join(tmpdir(), 'claude-models-'));
process.env.CLAUDE_CONFIG_DIR = root;
const dir = join(root, 'cache', 'model-catalog');
// A trimmed copy of a real catalog (version 2): the fields hive-am reads plus a few it ignores.
const model = (id: string, name: string, section: string, extra: Record<string, unknown> = {}) => ({ id, name, short_name: name.split(' ')[0], section, runtime: { family: name.split(' ')[0].toLowerCase(), max_input_tokens: 1_000_000 }, ...extra });
const catalog = (models: unknown[], aliases: Record<string, unknown> = { opus: { default: 'claude-opus-5-6' }, sonnet: { default: 'claude-sonnet-5-6' }, haiku: { default: 'claude-haiku-5-5' }, fable: { default: 'claude-fable-5-2' } }) =>
  JSON.stringify({ version: 2, fetchedAt: '2026-12-20T10:00:00Z', staleAt: '2026-12-21T10:00:00Z', catalog: { surface: 'cc', config: { id: 'cfg', models, provider_alias_targets: aliases, settings_vocabulary: {} }, state: {} } });
const FOUR = [model('claude-opus-5-6', 'Opus 5.6', 'main'), model('claude-fable-5-2', 'Fable 5.2', 'main'), model('claude-sonnet-5-6', 'Sonnet 5.6', 'main'), model('claude-haiku-5-5', 'Haiku 5.5', 'main')];
let clock = 1_800_000_000;
/** Writes a catalog file with an mtime later than every earlier write, so the order does not depend on the file system's resolution. */
const put = (name: string, body: string, at = (clock += 10)) => { mkdirSync(dir, { recursive: true }); const p = join(dir, name); writeFileSync(p, body); utimesSync(p, at, at); return p; };
const FILE = 'acc-1234-cc.json';

// ---- the fallback with no catalog at all ----
let list = await listModels('claude');
check(list === CLAUDE_FALLBACK, 'with no model-catalog folder the fixed fallback is returned');
eq('the fallback starts with the aliases and has the current models', ids(list).slice(0, 7), ['opus', 'sonnet', 'haiku', 'claude-fable-5-2', 'claude-opus-5-6', 'claude-sonnet-5-6', 'claude-haiku-5-5']);
check(['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-haiku-4-5-20251001'].every((id) => ids(list).includes(id)), 'and keeps the previous generation');
mkdirSync(dir, { recursive: true });
check(await listModels('claude') === CLAUDE_FALLBACK, 'an empty folder also gives the fallback');
put('acc-1234-cc.badges.json', catalog(FOUR));
check(await listModels('claude') === CLAUDE_FALLBACK, 'and so does a folder with only a badges file');

// ---- a valid catalog (criteria 1 and 2) ----
put(FILE, catalog(FOUR));
list = await listModels('claude');
eq('the aliases come first, fable included because the catalog maps it, then the models in file order', ids(list), ['opus', 'sonnet', 'haiku', 'fable', 'claude-opus-5-6', 'claude-fable-5-2', 'claude-sonnet-5-6', 'claude-haiku-5-5']);
eq('labels come from name, aliases say latest', list.map((m) => m.label), ['Opus (latest)', 'Sonnet (latest)', 'Haiku (latest)', 'Fable (latest)', 'Opus 5.6', 'Fable 5.2', 'Sonnet 5.6', 'Haiku 5.5']);
const noFable = parseClaudeCatalog(JSON.parse(catalog(FOUR, { opus: { default: 'claude-opus-5-6' }, sonnet: {}, haiku: {} })));
eq('without a fable alias target only opus, sonnet and haiku lead', ids(noFable ?? []).slice(0, 4), ['opus', 'sonnet', 'haiku', 'claude-opus-5-6']);

// ---- filtering, order and duplicates (criterion 3) ----
const mixed = parseClaudeCatalog(JSON.parse(catalog([
  model('claude-opus-4-8', 'Opus 4.8', 'overflow'), model('claude-opus-5-6', 'Opus 5.6', 'main'), model('claude-sonnet-4-6', 'Sonnet 4.6', 'deprecated', { disabled: true }),
  model('claude-sonnet-4-5', 'Sonnet 4.5', 'deprecated'), model('claude-haiku-4-0', 'Haiku 4.0', 'overflow', { disabled: true }), model('claude-haiku-5-5', 'Haiku 5.5', 'main'),
  model('claude-opus-5-6', 'Opus 5.6 again', 'overflow'), model('opus', 'Opus alias as a model', 'main'), { id: '', name: 'empty' }, { name: 'no id' }, 'junk', null,
  { id: 'claude-x-1', section: 'main' },
]))) ?? [];
eq('deprecated and disabled are dropped, main before overflow, no repeated ids', ids(mixed), ['opus', 'sonnet', 'haiku', 'fable', 'claude-opus-5-6', 'claude-haiku-5-5', 'claude-x-1', 'claude-opus-4-8']);
check(new Set(ids(mixed)).size === mixed.length, 'every id is unique');
eq('a model with no name is labelled with its id', mixed.find((m) => m.id === 'claude-x-1')?.label, 'claude-x-1');

// ---- broken catalogs give the fallback (criterion 4) ----
for (const [what, body] of [['invalid JSON', '{"catalog": '], ['no catalog.config.models', JSON.stringify({ version: 2, catalog: { config: {} } })], ['an empty models list', catalog([])],
  ['only deprecated models', catalog([model('claude-sonnet-4-6', 'Sonnet 4.6', 'deprecated')])], ['models that is not a list', JSON.stringify({ catalog: { config: { models: {} } } })], ['a JSON array', '[]']] as const) {
  put(FILE, body);
  let got: unknown = null, threw = false;
  try { got = await listModels('claude'); } catch { threw = true; }
  check(!threw && got === CLAUDE_FALLBACK, `${what}: the fallback, without throwing`);
}
for (const v of [null, 1, 'x', [], {}, { catalog: null }, { catalog: { config: [] } }]) check(parseClaudeCatalog(v) === null, `parseClaudeCatalog(${JSON.stringify(v)}) is null`);
rmSync(root, { recursive: true, force: true });
check(await listModels('claude') === CLAUDE_FALLBACK, 'and the fallback again once the folder is gone');

// ---- the newest *-cc.json wins, badges are ignored (criterion 5) ----
put('old-cc.json', catalog([model('claude-old-1', 'Old 1', 'main')]));
put(FILE, catalog([model('claude-new-1', 'New 1', 'main')]));
put('acc-1234-cc.badges.json', catalog([model('claude-badge-1', 'Badge 1', 'main')]));
put('published-floor.json', catalog([model('claude-floor-1', 'Floor 1', 'main')]));
eq('the most recently modified -cc.json is read, not the badges or other files', ids(await listModels('claude')).slice(4), ['claude-new-1']);
put('old-cc.json', catalog([model('claude-old-2', 'Old 2', 'main')]));
eq('when the other -cc.json becomes the newest, it is the one read', ids(await listModels('claude')).slice(4), ['claude-old-2']);
rmSync(join(dir, 'old-cc.json'));

// ---- parsed again only when the mtime changes (criterion 6) ----
put(FILE, catalog(FOUR));
const first = await listModels('claude');
const parses = claudeCatalogParses();
const again = await listModels('claude');
check(again === first && claudeCatalogParses() === parses, 'an unchanged file is not parsed again');
check(await listModels('claude') === first && claudeCatalogParses() === parses, 'not even on a third call');
put(FILE, catalog([...FOUR, model('claude-opus-5-7', 'Opus 5.7', 'main')]));
const fresh = await listModels('claude');
check(claudeCatalogParses() === parses + 1, 'a new mtime makes the next call parse it again');
eq('and it returns the new content right away', ids(fresh).slice(4), ['claude-opus-5-6', 'claude-fable-5-2', 'claude-sonnet-5-6', 'claude-haiku-5-5', 'claude-opus-5-7']);
put(FILE, '{ broken');
check(await listModels('claude') === CLAUDE_FALLBACK, 'a file broken while running falls back');
const broken = claudeCatalogParses();
check(await listModels('claude') === CLAUDE_FALLBACK && claudeCatalogParses() === broken, 'and the broken file is not parsed again until it changes');
put(FILE, catalog(FOUR));
eq('once it is fixed the catalog is back', ids(await listModels('claude')).length, 8);

// ---- the list keeps its shape (criterion 7) ----
check((await listModels('claude')).every((m) => Object.keys(m).join() === 'id,label' && typeof m.id === 'string' && typeof m.label === 'string'), 'every entry is { id, label }, as the route and the form expect');

rmSync(root, { recursive: true, force: true });
console.log(fail ? `\n${fail} FAILED` : '\nALL PASSED');
process.exit(fail ? 1 : 0);
