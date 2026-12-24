'use client';
import { memo } from 'react';
import { Users } from 'lucide-react';
import { useI18n } from '@/lib/i18n';
import type { Agent } from '@/lib/types';
import type { DotState } from '@/lib/attentionRules';
import { Hex } from '@/components/ui';
import { StatePip } from '@/components/agents/StatePip';
import { SplitToggle } from './SplitToggle';

export interface StripEntry { agent: Pick<Agent, 'id' | 'name' | 'provider' | 'role'>; visible: boolean; dot: DotState; state: string }

/**
 * Above the panels: the split toggle, one entry per chosen agent in order (with its dot and state, so one that failed among
 * many is in sight), and Choose agents. Plain buttons, not tabs: a visible entry makes its panel active, a hidden one (dimmed)
 * swaps places with the active panel. It wraps to two rows and then scrolls inside itself.
 */
export const SplitStrip = memo(function SplitStrip({ entries, activeId, focusId, onPick, onEdit }: {
  entries: StripEntry[]; activeId: string | null; /** The URL's agent, for the toggle. */ focusId: string; onPick: (id: string) => void; onEdit: () => void;
}) {
  const { t } = useI18n();
  return (
    <div className="sp-strip">
      <SplitToggle agentId={focusId} />
      <ul className="sp-tabs" aria-label={t('split.tabs')}>
        {entries.map(({ agent: a, visible, dot, state }) => (
          <li key={a.id}>
            <button type="button" className={`sp-tab ${visible ? 'on' : 'off'}`} aria-current={a.id === activeId ? 'true' : undefined} onClick={() => onPick(a.id)}
              aria-label={visible ? [a.name, state].filter(Boolean).join(', ') : [t('split.hidden', { name: a.name }), state].filter(Boolean).join(', ')}>
              <span className="sw-av sp-av"><Hex agent={a} size="sm" /><StatePip state={dot} /></span>
              <span className="sp-tab-name">{a.name}</span>
              {state && <span className="sp-state" aria-hidden>{state}</span>}
            </button>
          </li>
        ))}
      </ul>
      <button type="button" className="btn sm" aria-haspopup="dialog" onClick={onEdit}><Users size={14} aria-hidden />{t('split.edit')}</button>
    </div>
  );
});
