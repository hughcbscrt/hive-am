'use client';
import { Columns2 } from 'lucide-react';
import { useSplit } from '@/lib/split';
import { useI18n } from '@/lib/i18n';

/**
 * Turns the split view on or off, with its name in sight (never folded into a menu). In the chat header it turns it on for that
 * agent; pressed, it is the first control of the split view's strip. Not offered on a phone sized window.
 */
export function SplitToggle({ agentId }: { agentId: string }) {
  const { t } = useI18n();
  const split = useSplit();
  if (split.phone) return null;
  const on = split.active;
  return (
    <button type="button" className={`btn sm split-toggle ${on ? 'on' : ''}`} aria-pressed={on} title={on ? t('split.tipOn') : t('split.toggleTip')}
      onClick={() => (on ? split.setOn(false) : split.turnOn(agentId))}>
      <Columns2 size={14} aria-hidden />{t('split.toggle')}
    </button>
  );
}
