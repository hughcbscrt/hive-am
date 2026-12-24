'use client';
import { memo } from 'react';
import { Maximize2, X } from 'lucide-react';
import { useAgent } from '@/lib/store';
import { useI18n } from '@/lib/i18n';
import type { DotState } from '@/lib/attentionRules';
import { Hex } from '@/components/ui';
import { StatePip } from '@/components/agents/StatePip';
import { Chat } from './Chat';

/**
 * One panel of the split view: a one line header (avatar with its state dot, name, state, Open full screen, Remove) over the
 * agent's own chat. Keyed by agent id and placed with CSS `order` (`slot`), so moving panels never moves its DOM node: the scroll,
 * the focus and the draft stay. It reads its agent by id, so another agent's change or token never re-renders it.
 */
export const SplitPane = memo(function SplitPane({ id, slot, active, dot, state, onActivate, onMaximize, onRemove }: {
  id: string; slot: number; active: boolean; dot: DotState; state: string;
  onActivate: (id: string) => void; onMaximize: (id: string) => void; onRemove: (id: string) => void;
}) {
  const { t } = useI18n();
  const agent = useAgent(id);
  if (!agent) return null;
  // Focus or a click anywhere in the panel makes it the active one, except its own header buttons (Remove must not make the
  // agent it removes the active one first).
  const activate = (e: { target: EventTarget }) => { if (!active && !(e.target instanceof Element && e.target.closest('.sp-head button'))) onActivate(id); };
  return (
    <section className="sp-pane" style={{ order: slot }} aria-label={agent.name} aria-current={active ? 'true' : undefined} data-pane={id}
      onFocusCapture={activate} onPointerDown={activate}>
      <header className="sp-head" title={active ? t('split.active') : undefined}>
        <span className="sw-av sp-av"><Hex agent={agent} size="sm" /><StatePip state={dot} /></span>
        <b className="sp-name">{agent.name}</b>
        {state && <span className="sp-state">{state}</span>}
        <span className="grow" />
        <button type="button" className="btn ghost icon sm" onClick={() => onMaximize(id)} aria-label={t('split.maximize', { name: agent.name })} title={t('split.maximize', { name: agent.name })}><Maximize2 size={14} aria-hidden /></button>
        <button type="button" className="btn ghost icon sm" onClick={() => onRemove(id)} aria-label={t('split.remove', { name: agent.name })} title={t('split.remove', { name: agent.name })}><X size={15} aria-hidden /></button>
      </header>
      <div className="chat-pane"><Chat agent={agent} dense announce={active} /></div>
    </section>
  );
});
