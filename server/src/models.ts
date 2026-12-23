import { execFile } from 'node:child_process';
import { readFile, readdir, stat } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import type { Provider } from './types.js';
import { learnWindows } from './context.js';

const run = promisify(execFile);
const cache = new Map<Provider, { at: number; models: ModelInfo[] }>();
export interface ModelInfo { id: string; label: string }

const CLAUDE_ALIASES: ModelInfo[] = [
  { id: 'opus', label: 'Opus (latest)' },
  { id: 'sonnet', label: 'Sonnet (latest)' },
  { id: 'haiku', label: 'Haiku (latest)' },
];
const FABLE_ALIAS: ModelInfo = { id: 'fable', label: 'Fable (latest)' };

/** Used when Claude Code's own catalog cannot be read: no file yet, another user or HOME, or a shape this code does not know. */
export const CLAUDE_FALLBACK: ModelInfo[] = [
  ...CLAUDE_ALIASES,
  { id: 'claude-fable-5-2', label: 'Fable 5.2' },
  { id: 'claude-opus-5-6', label: 'Opus 5.6' },
  { id: 'claude-sonnet-5-6', label: 'Sonnet 5.6' },
  { id: 'claude-haiku-5-5', label: 'Haiku 5.5' },
  { id: 'claude-opus-5-5', label: 'Opus 5.5' },
  { id: 'claude-sonnet-5-5', label: 'Sonnet 5.5' },
  { id: 'claude-haiku-4-5-20251001', label: 'Haiku 4.5' },
];

const record = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : null);

/**
 * The models in the catalog Claude Code keeps in `<config dir>/cache/model-catalog/<account>-cc.json` (internal and undocumented, so read defensively):
 * the aliases first (`fable` only when the catalog maps it), then `main` models, then the rest, without `deprecated` or `disabled` ones.
 * Null when it has no usable model.
 */
export function parseClaudeCatalog(json: unknown): ModelInfo[] | null {
  const config = record(record(record(json)?.catalog)?.config);
  if (!config || !Array.isArray(config.models)) return null;
  const main: ModelInfo[] = [], rest: ModelInfo[] = [];
  for (const m of config.models.map(record)) {
    if (!m || typeof m.id !== 'string' || !m.id.trim() || m.disabled === true || m.section === 'deprecated') continue;
    const name = typeof m.name === 'string' && m.name.trim() ? m.name.trim() : m.id.trim();
    (m.section === 'main' ? main : rest).push({ id: m.id.trim(), label: name });
  }
  if (!main.length && !rest.length) return null;
  const aliases = record(config.provider_alias_targets)?.fable ? [...CLAUDE_ALIASES, FABLE_ALIAS] : CLAUDE_ALIASES;
  const seen = new Set<string>();
  return [...aliases, ...main, ...rest].filter((m) => !seen.has(m.id) && !!seen.add(m.id));
}

let claudeRead: { path: string; mtimeMs: number; models: ModelInfo[] } | null = null;
let claudeParses = 0;
/** How many times the catalog file has been parsed (for the tests: an unchanged file is not parsed again). */
export const claudeCatalogParses = () => claudeParses;

/** Claude's models, read from the newest catalog file and parsed again only when the file or its mtime changes; never throws nor returns []. */
async function claudeModels(): Promise<ModelInfo[]> {
  try {
    const dir = join(process.env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude'), 'cache', 'model-catalog');
    const files = await Promise.all((await readdir(dir)).filter((f) => f.endsWith('-cc.json'))
      .map(async (f) => ({ path: join(dir, f), mtimeMs: (await stat(join(dir, f))).mtimeMs })));
    const newest = files.sort((a, b) => b.mtimeMs - a.mtimeMs || a.path.localeCompare(b.path))[0];
    if (!newest) return CLAUDE_FALLBACK;
    if (claudeRead?.path === newest.path && claudeRead.mtimeMs === newest.mtimeMs) return claudeRead.models;
    claudeParses++;
    const models = await readFile(newest.path, 'utf8').then((t) => parseClaudeCatalog(JSON.parse(t))).catch(() => null);
    claudeRead = { ...newest, models: models ?? CLAUDE_FALLBACK };
    return claudeRead.models;
  } catch {
    return CLAUDE_FALLBACK;
  }
}

/** The models `cursor-agent --list-models` prints. */
export function parseCursorModels(stdout: string): ModelInfo[] {
  return stdout.replace(/\x1b\[[0-9;]*m/g, '').split('\n').map((l) => /^([\w.\-\[\]=,]+) - (.+)$/.exec(l.trim())).filter((m): m is RegExpExecArray => !!m)
    .map((m) => ({ id: m[1], label: m[2].replace(/\s*\((?:current|default)[^)]*\)\s*$/, '').replace(/[\u200b\u200c\u200d\ufeff]/g, '').trim() }));
}

async function discover(p: Provider): Promise<ModelInfo[]> {
  try {
    if (p === 'opencode') {
      const { stdout } = await run('opencode', ['models'], { timeout: 20000, maxBuffer: 4e6 });
      return stdout.split('\n').map((s) => s.trim()).filter((s) => /^[\w.-]+\/\S+/.test(s)).map((id) => ({ id, label: id }));
    }
    if (p === 'cursor') {
      // `id - Label`, one per line, with a "(current, default)" note on the one in use.
      const { stdout } = await run('cursor-agent', ['--list-models'], { timeout: 20000, maxBuffer: 4e6 });
      return parseCursorModels(stdout);
    }
    const { stdout } = await run('kiro-cli', ['chat', '--list-models', '--format', 'json'], { timeout: 20000, maxBuffer: 4e6 });
    const j = JSON.parse(stdout);
    const list: any[] = Array.isArray(j) ? j : j.models ?? [];
    learnWindows('kiro', Object.fromEntries(list.map((m) => [m.model_id ?? m.id ?? m.name, Number(m.context_window_tokens)])));
    return list.map((m) => ({ id: m.model_id ?? m.id ?? m.name, label: m.model_name ?? m.name ?? m.model_id ?? m.id })).filter((m) => m.id);
  } catch {
    return [];
  }
}

export async function listModels(p: Provider): Promise<ModelInfo[]> {
  // Claude's list is a local file the CLI keeps current, cheap to check on every call, so it skips the 10-minute cache.
  if (p === 'claude') return claudeModels();
  const hit = cache.get(p);
  if (hit && Date.now() - hit.at < 10 * 60_000) return hit.models;
  const models = await discover(p);
  if (models.length) cache.set(p, { at: Date.now(), models });
  return models;
}
