import type { Translate } from '../attentionRules';

/** Under 70%: neutral. 70 to under 90: near the limit. 90 or more: almost full. */
export type MeterLevel = 'ok' | 'near' | 'full';
export const NEAR_PCT = 70, FULL_PCT = 90;

export const meterLevel = (pct: number): MeterLevel => (pct >= FULL_PCT ? 'full' : pct >= NEAR_PCT ? 'near' : 'ok');

/** The whole percent shown, rounded down so the number never reads 70 while the state still says it is not near (69.9). */
export const meterPct = (pct: number): number => Math.floor(Math.min(100, Math.max(0, pct)));

/**
 * Where the autocompact mark goes, in percent of the bar: only when `autocompact` is a token count (digits only, Claude) and
 * the context window is known; clamped to 0..100. Null otherwise (`'auto'`, `''`, no window).
 */
export function meterMark(autocompact: string | null | undefined, window: number | null | undefined): number | null {
  if (!autocompact || !/^\d+$/.test(autocompact) || !window || !(window > 0)) return null;
  return Math.min(100, Math.max(0, (Number(autocompact) / window) * 100));
}

/** The visible text ("62% of context · near the limit") and the spoken one ("62% of context, near the limit"). */
export function meterText(pct: number, t: Translate): { text: string; spoken: string } {
  const level = meterLevel(pct);
  const head = t('ctx.pct', { pct: meterPct(pct) });
  const tail = level === 'full' ? t('ctx.full') : level === 'near' ? t('ctx.near') : '';
  return { text: tail ? `${head} · ${tail}` : head, spoken: tail ? `${head}, ${tail}` : head };
}
