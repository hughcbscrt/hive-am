'use client';
import { useId, useMemo, useState } from 'react';
import { ChevronRight, Columns2, Rows2, Search } from 'lucide-react';
import { useHiveData } from '@/lib/store';
import { usePersistentState } from '@/lib/hooks/usePersistentState';
import { normalize } from '@/lib/paletteRules';
import { useI18n } from '@/lib/i18n';
import type { Agent } from '@/lib/types';
import { Hex, Modal } from '@/components/ui';
import type { Dir } from '@/lib/splitRules';

/**
 * Add an agent to the split view: where it goes (to the right of or below a panel, or at the edge of the whole view), with a
 * sentence that says it (read out when it changes), then every agent grouped by colony like the side list (orchestrators first,
 * the same folded groups). Add adds it and closes; an agent already in the view offers Go to panel instead. With no panel yet
 * there is nowhere to choose: the first agent fills the view. Escape closes it and the focus goes back to the button that opened
 * it (Dialog).
 */
export function AgentPicker({ order, activeId, dir: dir0, targetId, onAdd, onGo, onClose }: {
  /** The agents in the view, in reading order. */ order: string[]; activeId: string | null;
  /** Where it opens: the direction and the panel (null: the whole view). */ dir: Dir; targetId: string | null;
  onAdd: (id: string, dir: Dir, targetId: string | null) => void; onGo: (id: string) => void; onClose: () => void;
}) {
  const { t } = useI18n();
  const { agents, colonies } = useHiveData();
  const [q, setQ] = useState('');
  const [dir, setDir] = useState<Dir>(dir0);
  const [target, setTarget] = useState<string>(targetId !== null && order.includes(targetId) ? targetId : '');
  const radio = useId();
  // Shared with the side list (components/agents/AgentSwitcher.tsx): a group folded there is folded here.
  const [foldedRaw, setFolded] = usePersistentState<string[]>('hive-am.switcher.folded', []);
  const folded = Array.isArray(foldedRaw) ? foldedRaw : [];
  const toggleGroup = (key: string) => setFolded((f) => {
    const kept = (Array.isArray(f) ? f : []).filter((k) => k === 'free' || colonies.some((c) => c.id === k));
    return kept.includes(key) ? kept.filter((k) => k !== key) : [...kept, key];
  });

  const byId = useMemo(() => new Map(agents.map((a) => [a.id, a])), [agents]);
  const nameOf = (id: string) => byId.get(id)?.name ?? id;
  const inView = new Set(order);
  const preview = !target ? t(dir === 'right' ? 'split.preview.wholeRight' : 'split.preview.wholeBelow')
    : t(dir === 'right' ? 'split.preview.right' : 'split.preview.below', { name: nameOf(target) });
  const groups = useMemo(() => {
    const nq = normalize(q.trim());
    const match = (a: Agent) => !nq || normalize(`${a.name} ${a.description} ${a.provider} ${a.model}`).includes(nq);
    const out: { key: string; name: string; color: string | null; items: Agent[] }[] = colonies.map((c) => ({ key: c.id, name: c.name, color: c.color || 'var(--honey)', items: agents.filter((a) => a.colony_id === c.id && match(a)) }));
    out.push({ key: 'free', name: t('common.noColony'), color: null, items: agents.filter((a) => (!a.colony_id || !colonies.some((c) => c.id === a.colony_id)) && match(a)) });
    for (const g of out) g.items.sort((a, b) => Number(b.role === 'orchestrator') - Number(a.role === 'orchestrator'));
    return out.filter((g) => g.items.length);
  }, [agents, colonies, q, t]);
  const isOpen = (key: string) => !!q || !folded.includes(key);

  return (
    <Modal title={t('split.addTitle')} onClose={onClose}>
      <div className="sp-pick">
        {order.length > 0 && (<>
          <fieldset className="sp-where">
            <legend className="eyebrow">{t('split.where')}</legend>
            {(['right', 'below'] as const).map((d) => (
              <label key={d} className="sp-opt">
                <input type="radio" name={radio} value={d} checked={dir === d} onChange={() => setDir(d)} />
                <span className="sp-dot" aria-hidden />{d === 'right' ? <Columns2 size={15} aria-hidden /> : <Rows2 size={15} aria-hidden />}{t(d === 'right' ? 'split.dir.right' : 'split.dir.below')}
              </label>
            ))}
          </fieldset>
          <label className="sp-beside">
            <span className="eyebrow">{t('split.beside')}</span>
            <select className="select" value={target} onChange={(e) => setTarget(e.target.value)}>
              {order.map((id) => <option key={id} value={id}>{id === activeId ? t('split.besideActive', { name: nameOf(id) }) : nameOf(id)}</option>)}
              <option value="">{t('split.whole')}</option>
            </select>
          </label>
          <p className="sp-preview small" aria-live="polite">{preview}</p>
        </>)}
        <div className="search"><Search size={15} aria-hidden /><input className="input" data-autofocus placeholder={t('split.search')} aria-label={t('split.search')} value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <div className="sp-pick-list">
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
                        {inView.has(a.id) ? (<>
                          <span className="chip">{t('split.inView')}</span>
                          <button type="button" className="btn sm" aria-label={t('split.goToName', { name: a.name })} onClick={() => onGo(a.id)}>{t('split.goTo')}</button>
                        </>) : <button type="button" className="btn sm" aria-label={t('split.addName', { name: a.name })} onClick={() => onAdd(a.id, dir, order.length ? target || null : null)}>{t('split.add')}</button>}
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
