'use client';
import { useEffect, useRef, useState } from 'react';
import { ChevronDown, FileText, FolderOpen, Plus, SquareTerminal, X } from 'lucide-react';
import { useDock } from '@/lib/dock';
import { useI18n } from '@/lib/i18n';
import { FolderPicker, Modal, useToast } from '@/components/ui';
import { LogView } from '@/components/objects/LogView';
import { XTerm } from './XTerm';

const tabDomId = (key: string) => `dock-tab-${key}`;

/**
 * A terminal's name being edited, in place of its tab (not inside the button). Enter or leaving the field saves, Esc cancels. Its keys stay
 * here: the tab arrows, Delete, the page's shortcuts and dialogs do not see them (Ctrl+` still does, it listens in the capture phase).
 */
function RenameInput({ value, label, onDone }: { value: string; label: string; onDone: (title: string | null, refocus: boolean) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const done = useRef(false);
  const [v, setV] = useState(value);
  useEffect(() => { ref.current?.focus(); ref.current?.select(); }, []);
  const finish = (title: string | null, refocus: boolean) => { if (done.current) return; done.current = true; onDone(title, refocus); };
  return (
    <input ref={ref} className="dock-rename" value={v} maxLength={60} aria-label={label} spellCheck={false} onChange={(e) => setV(e.target.value)} onBlur={() => finish(v, false)}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.nativeEvent.isComposing || e.keyCode === 229) return;      // Enter and Esc that close an IME composition belong to it
        if (e.key === 'Enter') { e.preventDefault(); finish(v, true); }
        else if (e.key === 'Escape') { e.preventDefault(); finish(null, true); }
      }} />
  );
}

/** The bottom panel: terminals and object logs in tabs, resizable by its top edge, opened with Ctrl+`. Hiding it keeps the terminals mounted, so a full screen app keeps its modes and scroll. */
export function TerminalDock() {
  const { t } = useI18n();
  const d = useDock();
  const toast = useToast();
  const [editing, setEditing] = useState<string | null>(null);
  const [picking, setPicking] = useState<string | null>(null);
  const drag = useRef<{ y: number; h: number } | null>(null);

  useEffect(() => {
    const move = (e: PointerEvent) => { if (drag.current) d.setHeight(drag.current.h + (drag.current.y - e.clientY)); };
    const up = () => { drag.current = null; document.body.style.userSelect = ''; };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
    return () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
  }, [d]);

  const activeKnown = d.tabs.some((x) => x.key === d.active);
  /** Only terminals are renamed: double click or F2. Logs keep the object's name. */
  const startEdit = (key: string) => { if (d.tabs.find((x) => x.key === key)?.kind !== 'term') return; d.setActive(key); setEditing(key); };
  /** A blank or unchanged name sends nothing. Enter and Esc give the focus back to the tab; leaving the field leaves it where it went. */
  const endEdit = (key: string, before: string, title: string | null, refocus: boolean) => {
    setEditing(null);
    if (refocus) requestAnimationFrame(() => document.getElementById(tabDomId(key))?.focus());
    const next = title?.trim();
    if (!next || next === before) return;
    d.renameTab(key, next).catch((e) => toast(t('dock.rename.failed', { error: e instanceof Error ? e.message : String(e) }), 'err'));
  };
  /** Arrows/Home/End move between tabs, Delete closes the focused one, F2 renames it. */
  const tabKey = (e: React.KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement) return;
    const keys = d.tabs.map((x) => x.key); const i = keys.indexOf(d.active ?? ''); let n: number | null = null;
    if (e.key === 'F2' && i >= 0) { e.preventDefault(); startEdit(keys[i]); return; }
    if (e.key === 'ArrowRight') n = (i + 1) % keys.length; else if (e.key === 'ArrowLeft') n = (i - 1 + keys.length) % keys.length;
    else if (e.key === 'Home') n = 0; else if (e.key === 'End') n = keys.length - 1;
    else if (e.key === 'Delete' && i >= 0) { e.preventDefault(); d.closeTab(keys[i]); return; }
    if (n === null || !keys.length) return;
    e.preventDefault(); d.setActive(keys[n]); requestAnimationFrame(() => document.getElementById(tabDomId(keys[n!]))?.focus());
  };
  const lastCwd = [...d.tabs].reverse().find((x) => x.kind === 'term')?.cwd;
  return (
    <section className="dock" style={{ height: d.height, display: d.open ? undefined : 'none' }} aria-hidden={!d.open} aria-label={t('dock.title')}>
      <div className="dock-grip" onPointerDown={(e) => { drag.current = { y: e.clientY, h: d.height }; document.body.style.userSelect = 'none'; e.preventDefault(); }} role="separator" aria-orientation="horizontal" />
      <div className="dock-bar">
        <div className="dock-tabs" role="tablist" aria-label={t('dock.title')} onKeyDown={tabKey}>
          {d.tabs.map((x) => {
            const on = d.active === x.key; const id = tabDomId(x.key);
            // The close button is a sibling of the tab, not inside it: a button must not contain another control.
            return (
              <div key={x.key} className={`dock-tabwrap ${on ? 'on' : ''}`}>
                {editing === x.key && x.kind === 'term' ? (
                  <RenameInput value={x.title} label={t('dock.rename.label')} onDone={(title, refocus) => endEdit(x.key, x.title, title, refocus)} />
                ) : (
                  <button id={id} type="button" role="tab" aria-selected={on} aria-controls={`${id}-panel`} tabIndex={on || (!activeKnown && x === d.tabs[0]) ? 0 : -1} className="dock-tab-btn" onClick={() => d.setActive(x.key)} onDoubleClick={() => startEdit(x.key)} title={x.kind === 'term' ? `${x.cwd} · ${t('dock.rename.hint')}` : t('obj.logs')}>
                    {x.kind === 'term' ? <SquareTerminal size={14} /> : <FileText size={14} />}
                    <span className="nm">{x.title}</span>
                    {x.kind === 'term' && x.ended !== undefined && <i className="odot off" title={t('dock.ended', { code: x.ended ?? '' })} />}
                  </button>
                )}
                <button type="button" className="dock-x" tabIndex={-1} onClick={() => d.closeTab(x.key)} aria-label={`${t('common.close')}: ${x.title}`}><X size={12} /></button>
              </div>
            );
          })}
        </div>
        {d.enabled && <button className="btn ghost icon sm" onClick={() => void d.openTerminal(lastCwd ? { cwd: lastCwd } : {})} aria-label={t('dock.new')} title={t('dock.new')}><Plus size={15} /></button>}
        {d.enabled && <button className="btn ghost icon sm" onClick={() => setPicking(lastCwd ?? '')} aria-label={t('dock.inFolder')} title={t('dock.inFolder')}><FolderOpen size={15} /></button>}
        <span className="grow" />
        <button className="btn ghost icon sm" onClick={() => d.setOpen(false)} aria-label={t('dock.hide')} title={`${t('dock.hide')} (Ctrl+\`)`}><ChevronDown size={15} /></button>
      </div>
      <div className="dock-body">
        {d.error && <p className="gx-note err gx-hint-row" role="alert">{d.error}</p>}
        {!d.enabled && !d.tabs.length && <p className="gx-note">{t('dock.disabled')}</p>}
        {d.enabled && !d.tabs.length && !d.error && <p className="gx-note">{t('dock.empty')}</p>}
        {d.tabs.map((x) => (
          <div key={x.key} id={`${tabDomId(x.key)}-panel`} role="tabpanel" aria-labelledby={tabDomId(x.key)} className="dock-pane" hidden={d.active !== x.key}>
            {x.kind === 'term' ? <XTerm id={x.id} visible={d.open && d.active === x.key} onEnded={(code) => d.markEnded(x.key, code)} /> : d.open && <div className="dock-logpane"><LogView id={x.objectId} height="100%" /></div>}
          </div>
        ))}
      </div>
      {picking !== null && (
        <Modal title={t('dock.inFolder')} onClose={() => setPicking(null)}>
          <FolderPicker value={picking} onChange={setPicking} label={t('obj.f.folder')} hint={t('dock.folder.hint')} />
          <div className="row confirm-actions">
            <button className="btn ghost" onClick={() => setPicking(null)}>{t('common.cancel')}</button>
            <button className="btn primary" disabled={!picking.startsWith('/')} onClick={() => { const cwd = picking; setPicking(null); void d.openTerminal({ cwd }); }}>{t('dock.open')}</button>
          </div>
        </Modal>
      )}
    </section>
  );
}
