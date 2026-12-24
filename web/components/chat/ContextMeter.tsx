'use client';
import { Gauge, TriangleAlert } from 'lucide-react';
import { meterLevel, meterMark, meterPct, meterText } from '@/lib/chat/contextMeter';
import { fmtTokens } from '@/lib/format';
import { useI18n } from '@/lib/i18n/index';

/**
 * The share of the context window in use, in the composer's meta row: icon, an 88 x 6 px bar and a text. The state is in the
 * text and the icon (alert at 90% or more), not only in the fill colour. A 2 px mark shows where Claude compacts when
 * `autocompact` is a token count. Not drawn without a percentage (the caller passes null).
 */
export function ContextMeter({ pct, used, window, autocompact }: { pct: number; used: number; window: number | null; autocompact?: string }) {
  const { t } = useI18n();
  const level = meterLevel(pct);
  const n = meterPct(pct);
  const mark = meterMark(autocompact, window);
  const { text, spoken } = meterText(pct, t);
  const tip = [window ? t('ctx.tip', { used: fmtTokens(used), window: fmtTokens(window) }) : '', mark !== null ? t('ctx.compactAt', { tokens: fmtTokens(Number(autocompact)) }) : ''].filter(Boolean).join('\n');
  const Icon = level === 'full' ? TriangleAlert : Gauge;
  return (
    <span className={`ctx-meter ${level}`} role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={n} aria-valuetext={spoken} aria-label={t('ctx.label')} title={tip || undefined}>
      <Icon size={14} aria-hidden />
      <span className="ctx-bar" aria-hidden><i style={{ width: `${n}%` }} />{mark !== null && <b className="ctx-mark" style={{ left: `${mark}%` }} />}</span>
      <span className="ctx-text">{text}</span>
    </span>
  );
}
