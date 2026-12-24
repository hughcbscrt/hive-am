'use client';
import { useRef } from 'react';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { useI18n } from '@/lib/i18n';
import type { Agent } from '@/lib/types';
import { Hex } from '@/components/ui';

/**
 * An ordered list of agents with Up and Down buttons on each row, so the order can be changed by keyboard. The ends keep
 * their button focusable but `aria-disabled`, so the focus never jumps when an agent reaches the top or the bottom; after a
 * move the focus stays on the button just used (React may move its row in the DOM, which drops the focus).
 */
export function AgentOrderList({ agents, onMove, label }: { agents: Pick<Agent, 'id' | 'name' | 'provider' | 'role'>[]; onMove: (id: string, by: -1 | 1) => void; label: string }) {
  const { t } = useI18n();
  const list = useRef<HTMLOListElement>(null);
  const move = (id: string, by: -1 | 1) => {
    onMove(id, by);
    requestAnimationFrame(() => list.current?.querySelector<HTMLElement>(`[data-move="${CSS.escape(`${id}:${by}`)}"]`)?.focus());
  };
  return (
    <ol className="bd-order" aria-label={label} ref={list}>
      {agents.map((a, i) => {
        const first = i === 0, last = i === agents.length - 1;
        return (
          <li key={a.id}>
            <kbd aria-hidden>{i + 1}</kbd><Hex agent={a} size="sm" /><span className="grow">{a.name}</span>
            <button type="button" className="btn ghost icon sm" aria-label={t('pin.moveUp', { name: a.name })} title={t('pin.moveUp', { name: a.name })} data-move={`${a.id}:-1`} aria-disabled={first ? 'true' : undefined} onClick={() => { if (!first) move(a.id, -1); }}><ArrowUp size={14} aria-hidden /></button>
            <button type="button" className="btn ghost icon sm" aria-label={t('pin.moveDown', { name: a.name })} title={t('pin.moveDown', { name: a.name })} data-move={`${a.id}:1`} aria-disabled={last ? 'true' : undefined} onClick={() => { if (!last) move(a.id, 1); }}><ArrowDown size={14} aria-hidden /></button>
          </li>
        );
      })}
    </ol>
  );
}
