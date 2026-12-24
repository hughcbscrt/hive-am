'use client';
import { useMemo, useRef, useState } from 'react';
import { ChevronRight, Search } from 'lucide-react';
import { useHiveData } from '@/lib/store';
import { usePersistentState } from '@/lib/hooks/usePersistentState';
import { normalize } from '@/lib/paletteRules';
import { useI18n } from '@/lib/i18n';
import type { Agent } from '@/lib/types';
import { Hex, Modal } from '@/components/ui';
import { AgentOrderList } from '@/components/agents/AgentOrderList';

/**
 * Choose agents of the split view: the chosen ones in order (Up, Down and Remove, named with the agent), then every agent grouped
 * by colony like the side list (orchestrators first, the same folded groups), with Add. No maximum; a chosen agent says so instead
 * of offering Add. Escape closes it and the focus goes back to the button that opened it (Dialog).
 */
export function AgentPicker({ ids, onAdd, onRemove, onMove, onClose }: {
  ids: string[]; onAdd: (id: string) => void; onRemove: (id: string) => void; onMove: (id: string, by: -1 | 1) => void; onClose: () => void;
}) {
  const { t } = useI18n();
  const { agents, colonies } = useHiveData();
  const [q, setQ] = useState('');
  const list = useRef<HTMLDivElement>(null);
  // Shared with the side list (components/agents/AgentSwitcher.tsx): a group folded there is folded here.
  const [foldedRaw, setFolded] = usePersistentState<string[]>('hive-am.switcher.folded', []);
  const folded = Array.isArray(foldedRaw) ? foldedRaw : [];
  const toggleGroup = (key: string) => setFolded((f) => {
    const kept = (Array.isArray(f) ? f : []).filter((k) => k === 'free' || colonies.some((c) => c.id === k));
    return kept.includes(key) ? kept.filter((k) => k !== key) : [...kept, key];
  });

  const byId = useMemo(() => new Map(agents.map((a) => [a.id, a])), [agents]);
  const chosen = ids.map((id) => byId.get(id)).filter((a): a is Agent => !!a);
  const groups = useMemo(() => {
    const nq = normalize(q.trim());
    const match = (a: Agent) => !nq || normalize(`${a.name} ${a.description} ${a.provider} ${a.model}`).includes(nq);
    const out: { key: string; name: string; color: string | null; items: Agent[] }[] = colonies.map((c) => ({ key: c.id, name: c.name, color: c.color || 'var(--honey)', items: agents.filter((a) => a.colony_id === c.id && match(a)) }));
    out.push({ key: 'free', name: t('common.noColony'), color: null, items: agents.filter((a) => (!a.colony_id || !colonies.some((c) => c.id === a.colony_id)) && match(a)) });
    for (const g of out) g.items.sort((a, b) => Number(b.role === 'orchestrator') - Number(a.role === 'orchestrator'));
    return out.filter((g) => g.items.length);
  }, [agents, colonies, q, t]);
  const isOpen = (key: string) => !!q || !folded.includes(key);

  // Add replaces the button with "In the view": the focus goes to the next Add of the list, or back to the search field.
  const add = (id: string) => {
    const buttons = [...(list.current?.querySelectorAll<HTMLElement>('[data-add]') ?? [])];
    const at = buttons.findIndex((b) => b.dataset.add === id);
    const next = buttons[at + 1] ?? buttons[at - 1];
    onAdd(id);
    requestAnimationFrame(() => (next?.isConnected ? next : list.current?.closest<HTMLElement>('[role="dialog"]')?.querySelector<HTMLElement>('input'))?.focus());
  };

  return (
    <Modal title={t('split.editTitle')} onClose={onClose}>
      <div className="sp-pick">
        <section>
          <h4 className="eyebrow">{t('split.listLabel')}</h4>
          {chosen.length ? <AgentOrderList agents={chosen} onMove={onMove} onRemove={onRemove} label={t('split.listLabel')} labels={{ up: 'split.moveUp', down: 'split.moveDown', remove: 'split.remove' }} />
            : <p className="muted small m0">{t('split.listEmpty')}</p>}
        </section>
        <div className="search"><Search size={15} aria-hidden /><input className="input" data-autofocus placeholder={t('split.search')} aria-label={t('split.search')} value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <div className="sp-pick-list" ref={list}>
          {groups.length === 0 && <p className="muted small m0">{t('split.noMatch', { query: q })}</p>}
          {groups.map((g) => {
            const open = isOpen(g.key);
            return (
              <div key={g.key}>
                <button type="button" className="switcher-group" aria-expanded={open} disabled={!!q} onClick={() => toggleGroup(g.key)} title={open ? t('switcher.groupFold', { name: g.name }) : t('switcher.groupUnfold', { name: g.name })}>
                  <ChevronRight size={13} className="chev" aria-hidden />{g.color && <i className="cdot" style={{ background: g.color }} />}<span className="sg-name">{g.name}</span><span className="sg-count">{g.items.length}</span>
                </button>
                {open && (
                  <ul className="sp-pick-rows">
                    {g.items.map((a) => (
                      <li key={a.id}>
                        <Hex agent={a} size="sm" /><span className="grow">{a.name}{a.role === 'orchestrator' && <em>{t('role.orchestrator')}</em>}</span>
                        {ids.includes(a.id) ? <span className="chip">{t('split.inView')}</span>
                          : <button type="button" className="btn sm" data-add={a.id} aria-label={t('split.addName', { name: a.name })} onClick={() => add(a.id)}>{t('split.add')}</button>}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </Modal>
  );
}
