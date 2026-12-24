'use client';
import { Star } from 'lucide-react';
import { useAttention } from '@/lib/attention';
import { canPin } from '@/lib/pinRules';
import { useI18n } from '@/lib/i18n';

/**
 * Pins or unpins an agent (its number in the palette is its place in the list). With 9 pinned the button of any other agent
 * stays focusable but `aria-disabled`, with the reason as tooltip, so it is never a silent no.
 */
export function PinButton({ agent, className = '' }: { agent: { id: string; name: string }; className?: string }) {
  const { t } = useI18n();
  const { pinned, togglePin } = useAttention();
  const on = pinned.includes(agent.id), full = !canPin(pinned, agent.id);
  const label = t(on ? 'pin.remove' : 'pin.add', { name: agent.name });
  return (
    <button type="button" className={`btn ghost icon sm pin-btn ${className}`} aria-pressed={on} aria-label={label} title={full ? t('pin.full') : label}
      aria-disabled={full ? 'true' : undefined} onClick={() => { if (!full) togglePin(agent.id); }}>
      <Star size={15} aria-hidden fill={on ? 'currentColor' : 'none'} />
    </button>
  );
}
