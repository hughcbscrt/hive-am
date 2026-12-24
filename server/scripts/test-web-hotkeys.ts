// When the web's global shortcuts fire (web/lib/hotkeyRules.ts): Mod K / B / . and `?`, on Linux and on a Mac, and `[` / `]` between
// the panels of the split view (also typed with AltGr). No model, no browser.
// Usage: HIVE_AM_HOME=$(mktemp -d) npx tsx scripts/test-web-hotkeys.ts
import './_guard.js';
import { HOTKEYS, isMacPlatform, keysText, matchHotkey, type KeyEnv, type KeyInfo } from '../../web/lib/hotkeyRules.ts';
let fail = 0;
const eq = (name: string, got: unknown, want: unknown) => { const ok = JSON.stringify(got) === JSON.stringify(want); console.log(ok ? 'PASS' : 'FAIL', name, ok ? '' : `got ${JSON.stringify(got)} want ${JSON.stringify(want)}`); if (!ok) fail++; };

const key = (k: string, over: Partial<KeyInfo> = {}): KeyInfo => ({ key: k, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, repeat: false, isComposing: false, defaultPrevented: false, ...over });
const env = (over: Partial<KeyEnv> = {}): KeyEnv => ({ mac: false, inField: false, inOwn: false, layers: 0, paletteOpen: false, menuOpen: false, ...over });
const ctrl = (k: string, over: Partial<KeyInfo> = {}) => key(k, { ctrlKey: true, ...over });
const meta = (k: string, over: Partial<KeyInfo> = {}) => key(k, { metaKey: true, ...over });

// Linux and Windows: Ctrl
eq('linux: Ctrl+K opens the palette', matchHotkey(ctrl('k'), env()), 'palette');
eq('linux: Ctrl+B folds the rail', matchHotkey(ctrl('b'), env()), 'rail');
eq('linux: Ctrl+. jumps to the latest unread', matchHotkey(ctrl('.'), env()), 'unread');
eq('linux: Ctrl+K with caps lock (K)', matchHotkey(ctrl('K'), env()), 'palette');
eq('linux: another layout, physical key K', matchHotkey(ctrl('л', { code: 'KeyK' }), env()), 'palette');
eq('linux: Russian, Ctrl+B on the physical B (и)', matchHotkey(ctrl('и', { code: 'KeyB' }), env()), 'rail');
eq('linux: Greek, Ctrl+. on the physical period', matchHotkey(ctrl('ά', { code: 'Period' }), env()), 'unread');
eq('linux: Dvorak, Ctrl+X on the physical B is cut', matchHotkey(ctrl('x', { code: 'KeyB' }), env()), null);
eq('linux: Dvorak, Ctrl+V on the physical period is paste', matchHotkey(ctrl('v', { code: 'Period' }), env()), null);
eq('linux: Dvorak, Ctrl+T on the physical K is not ours', matchHotkey(ctrl('t', { code: 'KeyK' }), env()), null);
eq('linux: Dvorak, Ctrl+B where it is typed', matchHotkey(ctrl('b', { code: 'KeyN' }), env()), 'rail');
eq('linux: Dvorak, Ctrl+. where it is typed', matchHotkey(ctrl('.', { code: 'KeyE' }), env()), 'unread');
eq('linux: Colemak, Ctrl+K on the physical N', matchHotkey(ctrl('k', { code: 'KeyN' }), env()), 'palette');
eq('linux: Colemak, Ctrl+E on the physical K is not ours', matchHotkey(ctrl('e', { code: 'KeyK' }), env()), null);
eq('mac: Russian, ⌘K on the physical K', matchHotkey(meta('л', { code: 'KeyK' }), env({ mac: true })), 'palette');
eq('mac: Dvorak, ⌘X on the physical B is cut', matchHotkey(meta('x', { code: 'KeyB' }), env({ mac: true })), null);
eq('linux: Meta+K is nothing', matchHotkey(meta('k'), env()), null);
eq('linux: Ctrl+Meta+K is nothing', matchHotkey(ctrl('k', { metaKey: true }), env()), null);
eq('linux: Ctrl+Shift+K is nothing (Firefox console)', matchHotkey(ctrl('K', { shiftKey: true }), env()), null);
eq('linux: Ctrl+J is not ours', matchHotkey(ctrl('j'), env()), null);
eq('linux: plain K is nothing', matchHotkey(key('k'), env()), null);
// Mac: only ⌘
eq('mac: ⌘K opens the palette', matchHotkey(meta('k'), env({ mac: true })), 'palette');
eq('mac: ⌘B folds the rail', matchHotkey(meta('b'), env({ mac: true })), 'rail');
eq('mac: ⌘. jumps to the latest unread', matchHotkey(meta('.'), env({ mac: true })), 'unread');
eq('mac: Ctrl+K is nothing', matchHotkey(ctrl('k'), env({ mac: true })), null);
eq('mac: Ctrl+⌘+K is nothing', matchHotkey(meta('k', { ctrlKey: true }), env({ mac: true })), null);
eq('mac: ⌘⇧K is nothing', matchHotkey(meta('K', { shiftKey: true }), env({ mac: true })), null);
// `?`
eq('?: with Shift opens the sheet', matchHotkey(key('?', { shiftKey: true }), env()), 'help');
eq('?: without Shift (a layout with its own key) too', matchHotkey(key('?'), env()), 'help');
eq('?: with Ctrl is nothing', matchHotkey(ctrl('?', { shiftKey: true }), env()), null);
eq('?: with Meta is nothing', matchHotkey(meta('?', { shiftKey: true }), env({ mac: true })), null);
// always ignored
for (const [name, over] of [['isComposing', { isComposing: true }], ['repeat', { repeat: true }], ['altKey', { altKey: true }], ['defaultPrevented', { defaultPrevented: true }]] as const) {
  eq(`ignored with ${name}: Mod K`, matchHotkey(ctrl('k', over), env()), null);
  eq(`ignored with ${name}: ?`, matchHotkey(key('?', { shiftKey: true, ...over }), env()), null);
}
// where the focus is
eq('own (xterm, editors): Mod K is theirs', matchHotkey(ctrl('k'), env({ inOwn: true, inField: true })), null);
eq('own: Mod B is theirs', matchHotkey(ctrl('b'), env({ inOwn: true, inField: true })), null);
eq('own: Mod . is theirs', matchHotkey(ctrl('.'), env({ inOwn: true })), null);
eq('own: ? is typed', matchHotkey(key('?', { shiftKey: true }), env({ inOwn: true })), null);
eq('text field: Mod K works', matchHotkey(ctrl('k'), env({ inField: true })), 'palette');
eq('text field: Mod B works', matchHotkey(ctrl('b'), env({ inField: true })), 'rail');
eq('text field: Mod . works', matchHotkey(ctrl('.'), env({ inField: true })), 'unread');
eq('text field: ? is typed', matchHotkey(key('?', { shiftKey: true }), env({ inField: true })), null);
eq('combobox: ? is typed', matchHotkey(key('?', { shiftKey: true }), env({ inField: true })), null);
// layers and menus
eq('a dialog open: Mod B does nothing', matchHotkey(ctrl('b'), env({ layers: 1 })), null);
eq('a dialog open: Mod . does nothing', matchHotkey(ctrl('.'), env({ layers: 1 })), null);
eq('a dialog open: Mod K does nothing', matchHotkey(ctrl('k'), env({ layers: 1 })), null);
eq('the palette open: Mod K closes it', matchHotkey(ctrl('k'), env({ layers: 1, paletteOpen: true, inField: true })), 'palette');
eq('the palette open: Mod B does nothing', matchHotkey(ctrl('b'), env({ layers: 1, paletteOpen: true, inField: true })), null);
eq('a dialog open: ? does nothing', matchHotkey(key('?', { shiftKey: true }), env({ layers: 1 })), null);
eq('a menu open: ? does nothing', matchHotkey(key('?', { shiftKey: true }), env({ menuOpen: true })), null);
// `[` and `]`: the panels of the split view
const panes = (over: Partial<KeyEnv> = {}) => env({ panes: true, ...over });
eq('panes: [ is the previous panel', matchHotkey(key('['), panes()), 'panePrev');
eq('panes: ] is the next panel', matchHotkey(key(']'), panes()), 'paneNext');
eq('panes: on a Mac too', [matchHotkey(key('['), panes({ mac: true })), matchHotkey(key(']'), panes({ mac: true }))], ['panePrev', 'paneNext']);
eq('panes: by the character, not the key (Latin American ] is on another key)', matchHotkey(key(']', { code: 'Backslash' }), panes()), 'paneNext');
eq('panes: the split view off or with 1 panel, nothing', [matchHotkey(key('['), env()), matchHotkey(key(']'), env({ panes: false }))], [null, null]);
eq('panes: in a text field the key is typed', [matchHotkey(key('['), panes({ inField: true })), matchHotkey(key(']'), panes({ inField: true }))], [null, null]);
eq('panes: in the terminal or an editor, theirs', matchHotkey(key(']'), panes({ inOwn: true })), null);
eq('panes: a layer open (palette, picker), nothing', [matchHotkey(key(']'), panes({ layers: 1 })), matchHotkey(key('['), panes({ layers: 1, paletteOpen: true, inField: true }))], [null, null]);
eq('panes: a menu open, nothing', matchHotkey(key(']'), panes({ menuOpen: true })), null);
eq('panes: Ctrl or ⌘ held, nothing', [matchHotkey(ctrl('['), panes()), matchHotkey(meta(']'), panes()), matchHotkey(meta('[', { ctrlKey: true }), panes({ mac: true }))], [null, null, null]);
eq('panes: composing or repeated, nothing', [matchHotkey(key('[', { isComposing: true }), panes()), matchHotkey(key(']', { repeat: true }), panes())], [null, null]);
eq('panes: already handled, nothing', matchHotkey(key(']', { defaultPrevented: true }), panes()), null);
eq('panes: a plain Alt is never ours', [matchHotkey(key('[', { altKey: true }), panes()), matchHotkey(key(']', { altKey: true }), panes())], [null, null]);
eq('panes: AltGr on Linux (AltGraph only)', matchHotkey(key('[', { altGraph: true }), panes()), 'panePrev');
eq('panes: AltGr on Linux or macOS reported with Alt', matchHotkey(key(']', { altKey: true, altGraph: true }), panes()), 'paneNext');
eq('panes: AltGr on Windows (Ctrl and Alt with AltGraph)', matchHotkey(key('[', { ctrlKey: true, altKey: true, altGraph: true }), panes()), 'panePrev');
eq('panes: AltGr with ⌘, nothing', matchHotkey(key('[', { altKey: true, altGraph: true, metaKey: true }), panes()), null);
eq('panes: AltGr in a text field is typed', matchHotkey(key('[', { ctrlKey: true, altKey: true, altGraph: true }), panes({ inField: true })), null);
eq('panes: AltGr with the split view off, nothing', matchHotkey(key(']', { altKey: true, altGraph: true }), env()), null);
eq('panes: AltGr does not open other shortcuts (Alt still rejects Ctrl+K)', matchHotkey(ctrl('k', { altKey: true, altGraph: true }), env()), null);
eq('panes: { and } are not ours', [matchHotkey(key('{', { shiftKey: true }), panes()), matchHotkey(key('}', { shiftKey: true }), panes())], [null, null]);
eq('panes: the other shortcuts still work with the split view on', [matchHotkey(ctrl('k'), panes()), matchHotkey(key('?', { shiftKey: true }), panes())], ['palette', 'help']);
// `/` stays free for the git explorer
eq('/ is never ours', matchHotkey(key('/'), env()), null);
eq('Ctrl+/ is never ours', matchHotkey(ctrl('/'), env()), null);
eq('Ctrl+` is the dock\'s, not ours', matchHotkey(ctrl('`'), env()), null);
// platform and labels
eq('platform: MacIntel is a Mac', isMacPlatform('MacIntel'), true);
eq('platform: macOS (userAgentData) is a Mac', isMacPlatform('macOS'), true);
eq('platform: iPad is a Mac', isMacPlatform('iPad'), true);
eq('platform: Linux x86_64 is not', isMacPlatform('Linux x86_64'), false);
eq('platform: Win32 is not', isMacPlatform('Win32'), false);
eq('platform: unknown is not', isMacPlatform(undefined), false);
eq('label: Ctrl K', keysText(['Mod', 'K'], false), 'Ctrl K');
eq('label: ⌘ K', keysText(['Mod', 'K'], true), '⌘ K');
// the sheet's list
const def = (id: string) => HOTKEYS.find((h) => h.id === id);
eq('HOTKEYS: Mod . keeps the id unread and says "the next agent that needs you"', [def('unread')?.keys, def('unread')?.label], [['Mod', '.'], 'keys.needing']);
eq('HOTKEYS: a row explains 1 to 9 in the palette', [def('pinned')?.keys, def('pinned')?.label], [['1-9'], 'keys.pinned']);
eq('digits are never a global shortcut', ['1', '5', '9'].map((d) => [matchHotkey(key(d), env()), matchHotkey(ctrl(d), env()), matchHotkey(key(d), env({ layers: 1, paletteOpen: true, inField: true }))]), [[null, null, null], [null, null, null], [null, null, null]]);
eq('HOTKEYS: the split view rows ([, ], Esc, Enter) in their own group', HOTKEYS.filter((h) => h.group === 'split').map((h) => [h.id, h.keys, h.label]),
  [['panePrev', ['['], 'keys.panePrev'], ['paneNext', [']'], 'keys.paneNext'], ['paneLeave', ['Esc'], 'keys.paneLeave'], ['paneEnter', ['Enter'], 'keys.paneEnter']]);
console.log(fail ? `${fail} FAILED` : 'ALL PASSED'); process.exit(fail ? 1 : 0);
