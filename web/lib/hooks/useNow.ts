'use client';
import { useSyncExternalStore } from 'react';

/*
 * One clock for the whole page: a single interval while some component reads it, stopped while the tab is hidden (the time
 * is read again on return). Only the components that call `useNow` re-render on each tick, not their parents.
 */
const TICK = 1000;
const listeners = new Set<() => void>();
let now = Date.now();
let timer: ReturnType<typeof setInterval> | undefined;
const tick = () => { now = Date.now(); listeners.forEach((l) => l()); };
const run = () => { clearInterval(timer); timer = undefined; if (listeners.size && document.visibilityState !== 'hidden') { tick(); timer = setInterval(tick, TICK); } };
function subscribe(l: () => void) {
  listeners.add(l);
  if (listeners.size === 1) { document.addEventListener('visibilitychange', run); run(); }
  return () => {
    listeners.delete(l);
    if (!listeners.size) { document.removeEventListener('visibilitychange', run); run(); }
  };
}

/** The current time, updated every second. Usage: `const now = useNow(); … elapsed(now - startedAt)`. */
export const useNow = (): number => useSyncExternalStore(subscribe, () => now, () => now);
