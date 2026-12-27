'use client';
import { memo, type ReactNode } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Columns2, EllipsisVertical, Maximize2, Rows2, X } from 'lucide-react';
import { useAgent } from '@/lib/store';
import { useI18n } from '@/lib/i18n';
import type { DotState } from '@/lib/attentionRules';
import type { Dir, Side } from '@/lib/splitRules';
import { Hex } from '@/components/ui';
import { Menu, MenuItem, MenuSep } from '@/components/Menu';
import { StatePip } from '@/components/agents/StatePip';
import { Chat } from './Chat';

const SIDES: { side: Side; key: 'split.swap.left' | 'split.swap.right' | 'split.swap.up' | 'split.swap.down'; icon: ReactNode }[] = [
  { side: 'left', key: 'split.swap.left', icon: <ArrowLeft size={15} /> },
  { side: 'right', key: 'split.swap.right', icon: <ArrowRight size={15} /> },
  { side: 'up', key: 'split.swap.up', icon: <ArrowUp size={15} /> },
  { side: 'down', key: 'split.swap.down', icon: <ArrowDown size={15} /> },
];

/** "Swap with the panel on the left", with the agent there named under it; disabled at the edge of the view. */
function SwapItem({ side, label, icon, otherId, onPick }: { side: Side; label: string; icon: ReactNode; otherId: string | null; onPick: (side: Side) => void }) {
  const { t } = useI18n();
  const other = useAgent(otherId ?? undefined);
  return <MenuItem icon={icon} disabled={!otherId} hint={other ? t('split.swapWith', { name: other.name }) : undefined} onClick={() => onPick(side)}>{label}</MenuItem>;
}

/**
 * One panel of the split view: a one line header (avatar with its state dot, name, state, Add to the right, Add below, More
 * actions, Remove) over the agent's own chat. Placed by its rectangle (fractions of the canvas, as numbers so `memo` skips a
 * panel whose place did not change) and keyed by agent id in a flat list, so reshaping the tree never moves its DOM node: the
 * scroll, the focus, the draft and a reply that is streaming stay. The chat mounts only once `mounted` (near the visible zone)
 * and then stays. It reads its agent by id, so another agent's change or token never re-renders it.
 */
export const SplitPane = memo(function SplitPane({ id, x, y, w, h, active, mounted, dot, state, left, right, up, down, onActivate, onMaximize, onRemove, onAddBeside, onSwap }: {
  id: string; x: number; y: number; w: number; h: number; active: boolean; mounted: boolean; dot: DotState; state: string;
  /** The agents of the neighbouring panels, for "Swap with..." (null at the edge of the view). */
  left: string | null; right: string | null; up: string | null; down: string | null;
  onActivate: (id: string) => void; onMaximize: (id: string) => void; onRemove: (id: string) => void;
  onAddBeside: (id: string, dir: Dir) => void; onSwap: (id: string, side: Side) => void;
}) {
  const { t } = useI18n();
  const agent = useAgent(id);
  if (!agent) return null;
  const name = agent.name;
  const near = { left, right, up, down };
  // Focus or a click anywhere in the panel makes it the active one, except its own header buttons and menu (Remove must not
  // make the agent it removes the active one first, and adding beside a panel does not activate it).
  const activate = (e: { target: EventTarget }) => { if (!active && !(e.target instanceof Element && e.target.closest('.sp-head button'))) onActivate(id); };
  return (
    <section className="sp-pane" style={{ left: `${x * 100}%`, top: `${y * 100}%`, width: `${w * 100}%`, height: `${h * 100}%` }}
      aria-label={[name, state].filter(Boolean).join(', ')} aria-current={active ? 'true' : undefined} data-pane={id}
      onFocusCapture={activate} onPointerDown={activate}>
      <header className="sp-head" title={active ? t('split.active') : undefined}>
        <span className="sw-av sp-av"><Hex agent={agent} size="sm" /><StatePip state={dot} /></span>
        <b className="sp-name" title={name}>{name}</b>
        {state && <span className="sp-state">{state}</span>}
        <span className="grow" />
        <button type="button" className="btn ghost icon sm" aria-haspopup="dialog" onClick={() => onAddBeside(id, 'right')} aria-label={t('split.addRight', { name })} title={t('split.addRight', { name })}><Columns2 size={14} aria-hidden /></button>
        <button type="button" className="btn ghost icon sm" aria-haspopup="dialog" onClick={() => onAddBeside(id, 'below')} aria-label={t('split.addBelow', { name })} title={t('split.addBelow', { name })}><Rows2 size={14} aria-hidden /></button>
        <Menu label={t('split.more', { name })} icon={<EllipsisVertical size={15} aria-hidden />} iconOnly>
          {(close) => (<>
            <MenuItem icon={<Maximize2 size={15} />} onClick={() => { close(); onMaximize(id); }}>{t('split.maximize', { name })}</MenuItem>
            <MenuSep />
            {SIDES.map((s) => <SwapItem key={s.side} side={s.side} label={t(s.key)} icon={s.icon} otherId={near[s.side]} onPick={(side) => { close(); onSwap(id, side); }} />)}
          </>)}
        </Menu>
        <button type="button" className="btn ghost icon sm sp-remove" onClick={() => onRemove(id)} aria-label={t('split.remove', { name })} title={t('split.remove', { name })}><X size={15} aria-hidden /></button>
      </header>
      {mounted ? <div className="chat-pane"><Chat agent={agent} dense announce={active} /></div> : <div className="sp-wait" aria-hidden><div className="skel" /></div>}
    </section>
  );
});
