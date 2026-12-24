'use client';
import { useRef } from 'react';
import { ArrowDown, ArrowUp, X } from 'lucide-react';
import { useI18n, type MessageKey } from '@/lib/i18n';
import type { Agent } from '@/lib/types';
import { Hex } from '@/components/ui';

/**
 * An ordered list of agents with Up and Down buttons on each row, so the order can be changed by keyboard. The ends keep
 * their button focusable but `aria-disabled`, so the focus never jumps when an agent reaches the top or the bottom; after a
 * move the focus stays on the button just used (React may move its row in the DOM, which drops the focus). With `onRemove`
 * each row also has a Remove button; after removing, the focus goes to the same button of the next row (or the previous one).
 * The button names default to the pinned agents' (`pin.*`); the split view passes its own.
 */
export function AgentOrderList({ agents, onMove, onRemove, label, labels }: {
  agents: Pick<Agent, 'id' | 'name' | 'provider' | 'role'>[]; onMove: (id: string, by: -1 | 1) => void; onRemove?: (id: string) => void; label: string;
  labels?: { up?: MessageKey; down?: MessageKey; remove?: MessageKey };
}) {
  const { t } = useI18n();
  const up = labels?.up ?? 'pin.moveUp', down = labels?.down ?? 'pin.moveDown', removeKey = labels?.remove ?? 'pin.remove';
  const list = useRef<HTMLOListElement>(null);
  const move = (id: string, by: -1 | 1) => {
    onMove(id, by);
    requestAnimationFrame(() => list.current?.querySelector<HTMLElement>(`[data-move="${CSS.escape(`${id}:${by}`)}"]`)?.focus());
  };
  const remove = (id: string, i: number) => {
    const next = agents[i + 1] ?? agents[i - 1];
    onRemove?.(id);
    // With no row left, the first field of the dialog around the list (the picker's search), or the dialog itself.
    const box = list.current?.closest<HTMLElement>('[role="dialog"]');
    requestAnimationFrame(() => (next ? list.current?.querySelector<HTMLElement>(`[data-remove="${CSS.escape(next.id)}"]`) : box?.querySelector<HTMLElement>('input') ?? box)?.focus());
  };
  return (
    <ol className="bd-order" aria-label={label} ref={list}>
      {agents.map((a, i) => {
        const first = i === 0, last = i === agents.length - 1;
        return (
          <li key={a.id}>
            <kbd aria-hidden>{i + 1}</kbd><Hex agent={a} size="sm" /><span className="grow">{a.name}</span>
            <button type="button" className="btn ghost icon sm" aria-label={t(up, { name: a.name })} title={t(up, { name: a.name })} data-move={`${a.id}:-1`} aria-disabled={first ? 'true' : undefined} onClick={() => { if (!first) move(a.id, -1); }}><ArrowUp size={14} aria-hidden /></button>
            <button type="button" className="btn ghost icon sm" aria-label={t(down, { name: a.name })} title={t(down, { name: a.name })} data-move={`${a.id}:1`} aria-disabled={last ? 'true' : undefined} onClick={() => { if (!last) move(a.id, 1); }}><ArrowDown size={14} aria-hidden /></button>
            {onRemove && <button type="button" className="btn ghost icon sm" aria-label={t(removeKey, { name: a.name })} title={t(removeKey, { name: a.name })} data-remove={a.id} onClick={() => remove(a.id, i)}><X size={14} aria-hidden /></button>}
          </li>
        );
      })}
    </ol>
  );
}
