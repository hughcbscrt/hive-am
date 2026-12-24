'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api } from './api';
import { usePolling } from './hooks/usePolling';
import { useHiveSelector } from './store';
import { sameChanges, sumChanges, type FolderChanges, type FolderUse } from './boardRules';
import type { GitStatus } from './types';

const EVERY = 15_000;

/**
 * The changes of each folder (`+A −R · N files`), keyed by folder: one `git/status` per distinct folder (asked through one of
 * its agents), on mount, when any of `folders`' agents finishes a turn and every 15 s while the tab is visible. A folder that is
 * not a repository, that failed or that is still loading is simply absent.
 */
export function useFolderChanges(folders: FolderUse[]): Record<string, FolderChanges> {
  const [got, setGot] = useState<Record<string, FolderChanges>>({});
  // Strings, so a new array with the same folders does not ask again.
  const key = folders.map((f) => `${f.cwd}\n${f.askId}`).join('\n\n');
  const whoKey = [...new Set(folders.flatMap((f) => f.agentIds))].join(',');
  const who = useMemo(() => (whoKey ? whoKey.split(',') : []), [whoKey]);
  // Any agent of those folders finishing a turn (the cards' agents and the others sharing their folders) asks again.
  const finished = useHiveSelector((s) => who.map((id) => s.finished[id] ?? 0).join(','));
  const list = useRef(folders); list.current = folders;
  const seq = useRef(0);

  const load = useCallback(async () => {
    const my = ++seq.current, now = list.current;
    const pairs = await Promise.all(now.map(async (f) => {
      try {
        const s = await api.get<GitStatus>(`/agents/${f.askId}/git/status`);
        return s.isRepo ? [f.cwd, sumChanges(s.changes)] as const : null;
      } catch { return null; }
    }));
    if (my !== seq.current) return;
    const next: Record<string, FolderChanges> = Object.fromEntries(pairs.filter((p): p is readonly [string, FolderChanges] => !!p));
    // A poll that found the same changes (or the same failures, with the server down) keeps the old object: no card renders again.
    setGot((prev) => (sameChanges(prev, next) ? prev : next));
  }, []);

  useEffect(() => { if (key) void load(); else setGot((prev) => (Object.keys(prev).length ? {} : prev)); }, [key, finished, load]);
  usePolling(load, EVERY, { enabled: !!key, immediate: false });
  return got;
}
