'use client';
import { useEffect, useId, useMemo, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Search } from 'lucide-react';
import { useHiveData } from '@/lib/store';
import { useActivityPanel, useAttention } from '@/lib/attention';
import { attentionKind, dotState, reasonOf } from '@/lib/attentionRules';
import { paletteSections, pinnedDigit, type GoTo, type PaletteAction, type PaletteItem, type PaletteSection } from '@/lib/paletteRules';
import { HOTKEYS, keysText } from '@/lib/hotkeyRules';
import { usePersistentState } from '@/lib/hooks/usePersistentState';
import { LAST_CHAT, chatHref } from '@/lib/lastChat';
import { SECTIONS } from '@/lib/sections';
import { flipTheme } from '@/lib/theme';
import { useDock } from '@/lib/dock';
import { useSplit } from '@/lib/split';
import { useI18n } from '@/lib/i18n';
import { PROVIDERS, ago } from '@/lib/meta';
import type { MessageKey } from '@/lib/i18n';
import type { Notice } from '@/lib/attentionRules';
import type { Agent } from '@/lib/types';
import { Banner, Dialog, Hex, useCombobox } from './ui';
import { StatePip } from './agents/StatePip';
import { SECTION_ICON } from './sectionIcons';

const SECTION_LABEL: Record<PaletteSection['id'], MessageKey> = {
  pinned: 'cmd.group.pinned', unread: 'attn.unread.head', recent: 'cmd.group.recent', more: 'cmd.group.more', agents: 'nav.agents', screens: 'cmd.group.screens', actions: 'cmd.group.actions',
};
const ACTION_KEYS: Record<string, string> = { jumpNeeding: 'unread', rail: 'rail', terminal: 'terminal', shortcuts: 'help' };
// The split view action is found by its name in either language, whatever the interface's.
const SPLIT_WORDS = ['split', 'split view', 'dividida', 'vista dividida'];

/**
 * Ctrl/⌘ K: jump to an agent, a screen or an action from anywhere. A Dialog (focus trap, Escape, focus back to the opener)
 * with a combobox: the field keeps the focus and the highlighted option is announced. What it lists: lib/paletteRules.ts.
 */
export function CommandPalette({ onClose, collapsed, mac, onToggleRail, onShortcuts, onJumpNeeding }: { onClose: () => void; collapsed: boolean; mac: boolean; onToggleRail: () => void; onShortcuts: () => void; onJumpNeeding: () => void }) {
  const { t, locale, setLocale } = useI18n();
  const router = useRouter();
  const { agents, colonies, ready, error, retry } = useHiveData();
  const { unread, needing, pinned, recent, markAll } = useAttention();
  const { openActivity } = useActivityPanel();
  const dock = useDock();
  const split = useSplit();
  const routeAgent = /^\/agents\/([^/]+)/.exec(usePathname() ?? '')?.[1] ?? null;
  const [lastChat] = usePersistentState<string>(LAST_CHAT, '');
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const titleId = useId();

  const goTo: GoTo[] = SECTIONS.map((s) => ({ id: s.id, label: t(s.labelKey), href: s.id === 'chat' ? chatHref(agents, lastChat) : s.href, keywords: s.keywords, more: s.more }));
  const actions: PaletteAction[] = [
    { id: 'activity', label: t('cmd.act.activity') }, { id: 'jumpNeeding', label: t('cmd.act.jumpNeeding'), needsNeeding: true },
    { id: 'markAll', label: t('attn.markAll'), needsUnread: true }, { id: 'rail', label: collapsed ? t('nav.expand') : t('nav.collapse') },
    { id: 'theme', label: t('nav.switchTheme') }, { id: 'language', label: t('cmd.act.language') },
    { id: 'terminal', label: t('keys.terminal') }, { id: 'shortcuts', label: t('cmd.act.shortcuts') },
    ...(split.phone ? [] : [{ id: 'split', label: split.on ? t('cmd.act.splitOff') : t('cmd.act.split'), needsAgentRoute: true, keywords: SPLIT_WORDS }]),
  ];
  const providerNames = useMemo(() => Object.fromEntries(Object.entries(PROVIDERS).map(([k, v]) => [k, v.label])), []);
  const { sections, items, more } = paletteSections({ query, ready, agents, colonies, unread, lastChat, pinned, recent, anyNeeding: needing.length > 0, agentRoute: !!routeAgent, goTo, actions, providerNames });
  // The digits follow the Pinned rows on screen (deleted agents are already out of them).
  const pinRows = sections.find((s) => s.id === 'pinned')?.items.map((i) => (i.kind === 'pinned' ? i.agent.id : '')) ?? [];
  const cur = items.length ? Math.min(active, items.length - 1) : -1;
  const combo = useCombobox(true, cur, items.length);
  useEffect(() => setActive(0), [query]);
  // Keep the highlighted option in sight while moving with the arrows.
  useEffect(() => { if (cur >= 0) document.getElementById(combo.optionProps(cur).id)?.scrollIntoView({ block: 'nearest' }); }, [cur]); // eslint-disable-line react-hooks/exhaustive-deps

  const run = (item: PaletteItem) => {
    onClose();
    if (item.kind !== 'screen' && item.kind !== 'action') return router.push(`/agents/${item.agent.id}`);
    if (item.kind === 'screen') return router.push(item.goTo.href);
    switch (item.action.id) {
      case 'activity': return openActivity();
      case 'jumpNeeding': return onJumpNeeding();
      case 'markAll': return markAll();
      case 'rail': return onToggleRail();
      case 'theme': return flipTheme();
      case 'language': return setLocale(locale === 'en' ? 'es' : 'en');
      case 'terminal': return dock.toggle();
      case 'shortcuts': return onShortcuts();
      case 'split': return split.on ? split.setOn(false) : routeAgent && split.turnOn(routeAgent);
    }
  };
  const onKey = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return;
    // The field is an open combobox, which the Dialog leaves Escape to: it closes the palette here.
    if (e.key === 'Escape') { e.preventDefault(); onClose(); return; }
    // 1 to 9 with the field empty open that pinned agent; otherwise the digit is typed.
    const pin = pinnedDigit(e.key, e, e.nativeEvent.isComposing, query, pinRows);
    if (pin) { e.preventDefault(); onClose(); router.push(`/agents/${pin}`); return; }
    if (!items.length) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((cur + 1) % items.length); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((cur - 1 + items.length) % items.length); }
    else if (e.key === 'Home' && e.ctrlKey) { e.preventDefault(); setActive(0); }
    else if (e.key === 'End' && e.ctrlKey) { e.preventDefault(); setActive(items.length - 1); }
    else if (e.key === 'Enter') { e.preventDefault(); run(items[cur]); }
  };

  const colonyName = (id: string | null) => (id ? colonies.find((c) => c.id === id)?.name : undefined);
  const stateText = (a: Pick<Agent, 'id' | 'status'>) => {
    const kind = attentionKind(a.status, unread[a.id]);
    return a.status === 'running' ? t('status.running') : kind ? t(reasonOf(kind)) : '';
  };
  const noticeText = (n: Notice) => t(n.kind === 'error' ? 'attn.row.error' : n.ask ? 'attn.row.asks' : 'attn.row.done', { when: ago(n.at) });
  const row = (item: PaletteItem) => {
    if (item.kind !== 'screen' && item.kind !== 'action') {
      const a = item.agent, state = dotState(a.status, unread[a.id]), col = colonyName(a.colony_id);
      return (<>
        <span className="sw-av"><Hex agent={a} /><StatePip state={state} /></span>
        <span className="cmdk-txt"><b>{a.name}</b>{col && <small>{col}</small>}</span>
        <span className="cmdk-meta">{item.kind === 'unread' ? noticeText(item.notice) : stateText(a)}</span>
        {item.kind === 'pinned' && <kbd className="cmdk-key" aria-hidden>{item.digit}</kbd>}
      </>);
    }
    if (item.kind === 'screen') {
      const Icon = SECTION_ICON[item.goTo.id as keyof typeof SECTION_ICON];
      return (<>
        {Icon && <span className="cmdk-ico" aria-hidden><Icon size={17} /></span>}
        <span className="cmdk-txt"><b>{item.goTo.label}</b>{item.via && <small>· {item.via}</small>}</span>
      </>);
    }
    const def = HOTKEYS.find((h) => h.id === ACTION_KEYS[item.action.id]);
    return (<>
      <span className="cmdk-txt"><b>{item.action.label}</b></span>
      {def && <kbd className="cmdk-meta" aria-hidden>{keysText(def.keys, mac)}</kbd>}
    </>);
  };

  let index = -1;
  return (
    <Dialog onClose={onClose} labelId={titleId} className="cmdk">
      <h2 id={titleId} className="sr-only">{t('cmd.title')}</h2>
      <div className="cmdk-field">
        <Search size={17} aria-hidden />
        <input data-autofocus className="cmdk-input" value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={onKey} placeholder={t('cmd.placeholder')} aria-label={t('cmd.placeholder')} autoComplete="off" spellCheck={false} {...combo.input} />
      </div>
      {error && <div className="cmdk-err"><Banner kind="warn" action={<button type="button" className="btn sm" onClick={() => void retry()}>{t('cx.retry')}</button>}>{t('cx.loadFailed')} {error}</Banner></div>}
      <div className="cmdk-list" {...combo.listProps} aria-label={t('cmd.title')}>
        {sections.map((s) => (
          <div key={s.id} role="group" aria-labelledby={`${titleId}-${s.id}`}>
            <div id={`${titleId}-${s.id}`} className="cmdk-sec" role="presentation">{t(SECTION_LABEL[s.id])}</div>
            {s.items.map((item) => {
              const i = ++index;
              return (
                <div key={item.key} {...combo.optionProps(i)} {...(item.kind === 'pinned' ? { 'aria-keyshortcuts': String(item.digit) } : {})} className="cmdk-opt" onMouseMove={() => i !== cur && setActive(i)} onMouseDown={(e) => e.preventDefault()} onClick={() => run(item)}>{row(item)}</div>
              );
            })}
            {s.id === 'agents' && more && <p className="cmdk-more">{t('cmd.more')}</p>}
          </div>
        ))}
        {!items.length && <p className="cmdk-empty">{t('cmd.empty', { query })}</p>}
      </div>
      <div className="cmdk-foot" aria-hidden>{t('cmd.hint')} · {t('cmd.hint.digits')}</div>
      <div className="sr-only" aria-live="polite">{query.trim() ? t('cmd.results', { count: items.length }) : ''}</div>
    </Dialog>
  );
}
