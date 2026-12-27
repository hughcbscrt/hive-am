'use client';
import { memo } from 'react';
import { Plus } from 'lucide-react';
import { useI18n } from '@/lib/i18n';
import type { Agent } from '@/lib/types';
import type { DotState } from '@/lib/attentionRules';
import { Hex } from '@/components/ui';
import { StatePip } from '@/components/agents/StatePip';
import { SplitToggle } from './SplitToggle';

export interface StripEntry { agent: Pick<Agent, 'id' | 'name' | 'provider' | 'role'>; /** Half of its panel or more is in the visible area. */ visible: boolean; dot: DotState; state: string }

/**
 * Above the panels: the split toggle, one entry per panel in reading order (with its dot and state, so one that failed among many
 * is in sight), and Add agent. Plain buttons, not tabs: an entry makes its panel active and scrolls it into view; one whose panel
 * is mostly out of sight is dashed and says so. It wraps to two rows and then scrolls inside itself.
 */
export const SplitStrip = memo(function SplitStrip({ entries, activeId, focusId, onPick, onAdd }: {
  entries: StripEntry[]; activeId: string | null; /** The URL's agent, for the toggle. */ focusId: string; onPick: (id: string) => void; onAdd: () => void;
}) {
  const { t } = useI18n();
  return (
    <div className="sp-strip">
      <SplitToggle agentId={focusId} />
      <ul className="sp-tabs" aria-label={t('split.tabs')}>
        {entries.map(({ agent: a, visible, dot, state }) => (
          <li key={a.id}>
            <button type="button" className={`sp-tab ${visible ? 'on' : 'off'}`} aria-current={a.id === activeId ? 'true' : undefined} onClick={() => onPick(a.id)}
              aria-label={[visible ? a.name : t('split.hidden', { name: a.name }), state].filter(Boolean).join(', ')}>
              <span className="sw-av sp-av"><Hex agent={a} size="sm" /><StatePip state={dot} /></span>
              <span className="sp-tab-name">{a.name}</span>
              {state && <span className="sp-state" aria-hidden>{state}</span>}
            </button>
          </li>
        ))}
      </ul>
      <button type="button" className="btn primary sm" aria-haspopup="dialog" onClick={onAdd}><Plus size={14} aria-hidden />{t('split.addAgent')}</button>
    </div>
  );
});
