// The rules of the chat's tasks strip (and where it goes), context meter and "Interrupt and send" (web/lib/chat/plan.ts, tasks.ts, contextMeter.ts,
// sendNow.ts): the last to-do list of a run of blocks, the rows and the folded line of the strip, the meter's level, number, mark
// and text, and when the button shows.
// No model, no browser.
// Usage: HIVE_AM_HOME=$(mktemp -d) npx tsx scripts/test-web-chat.ts
import './_guard.js';
import { latestPlan, planFinished, planOf } from '../../web/lib/chat/plan.ts';
import { FINISHED_SHOWN, TASKS_SIDE_PX, THREAD_MIN_PX, servedBy, tasksOf, tasksPlacement, tasksSummary, type TasksInput } from '../../web/lib/chat/tasks.ts';
import { sendNowState } from '../../web/lib/chat/sendNow.ts';
import { meterLevel, meterMark, meterPct, meterText } from '../../web/lib/chat/contextMeter.ts';
import { setCurrentLocale, translate } from '../../web/lib/i18n/core.ts';
import type { Block, Dispatch } from '../../web/lib/types.ts';
let fail = 0;
const eq = (name: string, got: unknown, want: unknown) => { const ok = JSON.stringify(got) === JSON.stringify(want); console.log(ok ? 'PASS' : 'FAIL', name, ok ? '' : `got ${JSON.stringify(got)} want ${JSON.stringify(want)}`); if (!ok) fail++; };

const tool = (name: string, input: unknown, id = name): Block => ({ type: 'tool', id, name, input });
const todos = (...s: (string | undefined)[]) => ({ todos: s.map((status, i) => ({ content: `step ${i + 1}`, ...(status ? { status } : {}) })) });

// ---- latestPlan ----
eq('plan: none in text and other tools', latestPlan([{ type: 'text', text: 'hi' }, tool('Bash', { command: 'ls' })]), null);
eq('plan: empty blocks', latestPlan([]), null);
eq('plan: Claude TodoWrite', latestPlan([tool('TodoWrite', todos('completed', 'in_progress', 'pending'))]),
  { items: [{ content: 'step 1', status: 'completed' }, { content: 'step 2', status: 'in_progress' }, { content: 'step 3', status: 'pending' }], done: 1, total: 3, at: null });
eq('plan: OpenCode todowrite, the same', latestPlan([tool('todowrite', todos('completed'))])?.done, 1);
eq('plan: the last one wins', latestPlan([tool('TodoWrite', todos('pending'), 'a'), { type: 'text', text: 'x' }, tool('TodoWrite', todos('completed', 'completed'), 'b')])?.total, 2);
eq('plan: a malformed last one is skipped for the previous valid one', latestPlan([tool('TodoWrite', todos('completed'), 'a'), tool('TodoWrite', { todos: 'nope' }, 'b'), tool('TodoWrite', null, 'c')])?.total, 1);
eq('plan: only malformed ones is null', latestPlan([tool('TodoWrite', { todos: { a: 1 } }), tool('todowrite', 'text'), tool('TodoWrite', {})]), null);
eq('plan: items that are not objects are dropped, no status or an unknown one is pending, no content is empty',
  latestPlan([tool('TodoWrite', { todos: ['x', null, 3, { content: 'a' }, { content: 'b', status: 'weird' }, { status: 'completed' }] })]),
  { items: [{ content: 'a', status: 'pending' }, { content: 'b', status: 'pending' }, { content: '', status: 'completed' }], done: 1, total: 3, at: null });
eq('plan: the time it was written is kept', latestPlan([tool('TodoWrite', todos('pending'))], 1234)?.at, 1234);
eq('plan: finished when every item is completed or cancelled', [planFinished(latestPlan([tool('t', {})]) ?? { items: [], done: 0, total: 0, at: null }), planFinished(latestPlan([tool('TodoWrite', todos('completed', 'cancelled'))])!), planFinished(latestPlan([tool('TodoWrite', todos('completed', 'pending'))])!)], [true, true, false]);

// ---- planOf: the live turn first, else the newest one in the history ----
const msg = (role: 'user' | 'assistant', ts: number, blocks: Block[]) => ({ role, ts, blocks });
const hist = [msg('assistant', 100, [tool('TodoWrite', todos('pending'))]), msg('assistant', 200, [tool('TodoWrite', todos('completed', 'completed'))]), msg('user', 300, [tool('TodoWrite', todos('pending', 'pending', 'pending'))])];
eq('planOf: newest assistant message, with its time (user messages ignored)', [planOf(undefined, hist)?.total, planOf(undefined, hist)?.at], [2, 200]);
eq('planOf: the live turn wins, without a time', [planOf([tool('todowrite', todos('in_progress'))], hist)?.total, planOf([tool('todowrite', todos('in_progress'))], hist)?.at], [1, null]);
eq('planOf: a live turn without a plan falls back to the history', planOf([{ type: 'text', text: 'x' }], hist)?.at, 200);
eq('planOf: nothing anywhere', planOf(undefined, [msg('assistant', 1, [{ type: 'text', text: 'x' }])]), null);

// ---- tasksOf ----
const names: Record<string, string> = { o: 'Maggie', w1: 'Dani', w2: 'Vera', w3: 'Iris' };
let n = 0;
const d = (status: Dispatch['status'], to: string, created: number, finished: number | null = null, from = 'o'): Dispatch =>
  ({ id: `d${++n}`, from_id: from, to_id: to, task: `task ${n}\nsecond line`, status, result: null, created_at: created, finished_at: finished });
const input = (over: Partial<TasksInput> = {}): TasksInput => ({ agentId: 'o', dispatches: [], live: null, plan: null, nameOf: (id) => names[id], ...over });

eq('tasks: nothing to show is null (the strip is not drawn)', tasksOf(input()), null);
eq('tasks: delegations of others and to deleted agents do not count', tasksOf(input({ dispatches: [d('running', 'w1', 1, null, 'x'), d('running', 'gone', 2)] })), null);
eq('tasks: a user live turn alone is nothing', tasksOf(input({ live: { source: 'user', prompt: 'hi' } })), null);

const ds = [d('done', 'w1', 1, 50), d('running', 'w2', 5), d('failed', 'w3', 2, 40), d('queued', 'w1', 3), d('interrupted', 'w2', 4, 60), d('cancelled', 'w3', 6, 30), d('done', 'w1', 7, 20)];
const tk = tasksOf(input({ dispatches: ds }))!;
eq('tasks: open ones by creation, then the 3 latest finished newest first', tk.deleg.map((r) => [r.to, r.state]),
  [['Dani', 'queued'], ['Vera', 'running'], ['Vera', 'failed'], ['Dani', 'done'], ['Iris', 'failed']]);
eq('tasks: 3 finished at most', [FINISHED_SHOWN, tk.deleg.length - tk.open], [3, 3]);
eq('tasks: open count and active', [tk.open, tk.active], [2, true]);
eq('tasks: interrupted shows as failed', tk.deleg.find((r) => r.id === ds[4].id)?.state, 'failed');
eq('tasks: the task on one line and the worker id for the link', [tk.deleg[0].id, tk.deleg[0].task, tk.deleg[0].toId], [ds[3].id, `${ds[3].task.split('\n')[0]} second line`, 'w1']);
eq('tasks: cancelled state', tasksOf(input({ dispatches: [d('cancelled', 'w1', 1, 2)] }))!.deleg[0].state, 'cancelled');
eq('tasks: only finished ones is not active', tasksOf(input({ dispatches: [d('done', 'w1', 1, 2)] }))!.active, false);

const serving = tasksOf(input({ agentId: 'w1', live: { source: 'dispatch', from: 'o', prompt: 'Fix\nthe bug' } }))!;
eq('tasks: a worker serving a delegated task', [serving.serving, serving.active, serving.deleg.length], [{ from: 'Maggie', task: 'Fix the bug', state: 'running' }, true, 0]);
eq('tasks: served by a deleted orchestrator has no name', tasksOf(input({ agentId: 'w1', live: { source: 'dispatch', from: 'gone', prompt: 'x' } }))!.serving?.from, null);
// A page opened mid-turn may not know who the delegated turn is for: the delegation running on this worker says it.
const recovered = (over: Partial<TasksInput>) => tasksOf(input({ agentId: 'w1', live: { source: 'dispatch', prompt: 'x' }, ...over }))!.serving?.from;
eq('tasks: without from, the orchestrator of the delegation running on this worker', recovered({ dispatches: [d('done', 'w1', 1, 2, 'x'), d('running', 'w1', 3, null, 'o'), d('running', 'w2', 4, null, 'x')] }), 'Maggie');
eq('tasks: the turn\'s own from wins over the delegations', recovered({ live: { source: 'dispatch', from: 'w3', prompt: 'x' }, dispatches: [d('running', 'w1', 1, null, 'o')] }), 'Iris');
eq('tasks: no running delegation to this worker leaves it unnamed', recovered({ dispatches: [d('queued', 'w1', 1, null, 'o'), d('running', 'w2', 2, null, 'o')] }), null);
eq('servedBy: from first, else the running delegation, else undefined', [servedBy([], 'w1', 'o'), servedBy([d('running', 'w1', 1, null, 'o')], 'w1'), servedBy([], 'w1')], ['o', 'o', undefined]);
eq('tasks: a served turn kept after an error is failed and not active', [tasksOf(input({ agentId: 'w1', live: { source: 'dispatch', from: 'o', prompt: 'x', error: 'boom' } }))!.serving?.state, tasksOf(input({ agentId: 'w1', live: { source: 'dispatch', from: 'o', prompt: 'x', error: 'boom' } }))!.active], ['failed', false]);

const plan = latestPlan([tool('TodoWrite', todos('completed', 'in_progress', 'pending', 'cancelled'))], 1000)!;
const working = { source: 'user' as const, prompt: 'go' };
const withPlan = tasksOf(input({ agentId: 'w9', plan, live: working }))!;
eq('tasks: plan rows map pending, in progress, completed and cancelled', withPlan.plan?.rows.map((r) => r.state), ['done', 'running', 'queued', 'cancelled']);
eq('tasks: a plan in progress during a turn is active', [withPlan.plan?.finished, withPlan.active], [false, true]);
// A list a past turn left half done: nothing is working on it now, so no item reads "Working" and the strip does not start open.
const stale = tasksOf(input({ agentId: 'w9', plan }))!;
eq('tasks: without a live turn, in progress is not shown as working', stale.plan?.rows.map((r) => r.state), ['done', 'queued', 'queued', 'cancelled']);
eq('tasks: and the half-done list is not active', [stale.plan?.finished, stale.active], [false, false]);
eq('tasks: a turn that ended in an error is not working either', tasksOf(input({ agentId: 'w9', plan, live: { ...working, error: 'boom' } }))!.plan?.rows[1].state, 'queued');
const donePlan = tasksOf(input({ agentId: 'w9', plan: latestPlan([tool('TodoWrite', todos('completed', 'completed'))], 1000) }))!;
eq('tasks: a finished plan is not active', [donePlan.plan?.finished, donePlan.active], [true, false]);
eq('tasks: an empty plan alone is nothing', tasksOf(input({ agentId: 'w9', plan: latestPlan([tool('TodoWrite', { todos: [] })]) })), null);

// ---- tasksSummary ----
const ago = () => '2 d ago';
setCurrentLocale('en');
eq('summary en: delegations and plan', tasksSummary(tasksOf(input({ dispatches: ds, plan }))!, translate, ago), ['2 delegated in progress', '1/4 done']);
eq('summary en: one delegation', tasksSummary(tasksOf(input({ dispatches: [d('running', 'w1', 1)] }))!, translate, ago), ['1 delegated in progress']);
eq('summary en: only finished delegations has no part', tasksSummary(tasksOf(input({ dispatches: [d('done', 'w1', 1, 2)] }))!, translate, ago), []);
eq('summary en: the served task', tasksSummary(serving, translate, ago), ['Task from Maggie']);
eq('summary en: served by a deleted orchestrator', tasksSummary(tasksOf(input({ agentId: 'w1', live: { source: 'dispatch', prompt: 'x' } }))!, translate, ago), ['Task from an orchestrator']);
eq('summary en: a finished plan says how old it is', tasksSummary(donePlan, translate, ago), ['2/2 done', 'From 2 d ago']);
eq('summary en: a finished live plan has no age', tasksSummary(tasksOf(input({ agentId: 'w9', plan: latestPlan([tool('TodoWrite', todos('completed'))]) }))!, translate, ago), ['1/1 done']);
setCurrentLocale('es');
eq('summary es: plural and singular', [tasksSummary(tasksOf(input({ dispatches: ds, plan }))!, translate, () => 'hace 2 d'), tasksSummary(tasksOf(input({ dispatches: [d('queued', 'w1', 1)] }))!, translate, ago)], [['2 delegadas en curso', '1/4 hechas'], ['1 delegada en curso']]);
eq('summary es: served and stale', [tasksSummary(serving, translate, ago), tasksSummary(donePlan, translate, () => 'hace 2 d')], [['Tarea de Maggie'], ['2/2 hechas', 'De hace 2 d']]);
setCurrentLocale('en');

// ---- tasksPlacement: a column at the right only when the thread keeps its minimum beside it ----
eq('placement: the column is 280 px and the thread keeps 560 px', [TASKS_SIDE_PX, THREAD_MIN_PX], [280, 560]);
eq('placement: the chat area at 1440 px with the side bars open is wide enough', tasksPlacement(920, false), 'side');
eq('placement: exactly the thread minimum plus the column', [tasksPlacement(840, false), tasksPlacement(839, false)], ['side', 'band']);
eq('placement: a narrow area keeps the band', tasksPlacement(700, false), 'band');
eq('placement: a split view panel always keeps the band, however wide', [tasksPlacement(420, true), tasksPlacement(1600, true)], ['band', 'band']);
eq('placement: no width yet is the band', tasksPlacement(0, false), 'band');

// ---- meterLevel, meterPct ----
for (const [pct, want] of [[0, 'ok'], [69.9, 'ok'], [70, 'near'], [89.9, 'near'], [90, 'full'], [100, 'full'], [130, 'full']] as const) eq(`meter: ${pct}% is ${want}`, meterLevel(pct), want);
eq('meter: the number rounds down and is clamped', [meterPct(69.9), meterPct(70), meterPct(89.99), meterPct(-3), meterPct(140), meterPct(62.4)], [69, 70, 89, 0, 100, 62]);

// ---- meterMark ----
eq('mark: a token count with a known window', meterMark('150000', 200000), 75);
eq('mark: auto and empty draw none', [meterMark('auto', 200000), meterMark('', 200000), meterMark(undefined, 200000), meterMark(null, 200000)], [null, null, null, null]);
eq('mark: digits only', [meterMark('150k', 200000), meterMark('1.5e5', 200000), meterMark(' 150000', 200000), meterMark('-5', 200000)], [null, null, null, null]);
eq('mark: needs a window', [meterMark('150000', null), meterMark('150000', 0), meterMark('150000', undefined)], [null, null, null]);
eq('mark: clamped to 100', meterMark('500000', 200000), 100);
eq('mark: zero tokens is at 0', meterMark('0', 200000), 0);

// ---- meterText ----
eq('text en: ok, near, full', [meterText(62.4, translate), meterText(70, translate), meterText(95, translate)], [
  { text: '62% of context', spoken: '62% of context' },
  { text: '70% of context · near the limit', spoken: '70% of context, near the limit' },
  { text: '95% of context · almost full', spoken: '95% of context, almost full' }]);
eq('text en: 69.9 reads 69 without the near part', meterText(69.9, translate).text, '69% of context');
setCurrentLocale('es');
eq('text es: near and full', [meterText(75, translate).text, meterText(90, translate).spoken], ['75 % del contexto · se acerca al límite', '90 % del contexto, casi lleno']);
setCurrentLocale('en');

// ---- sendNowState ----
const sn = (running: boolean, source: 'user' | 'dispatch' | undefined, hasInput: boolean, readOnly = false) => sendNowState({ running, source, hasInput, readOnly });
eq('sendNow: hidden with the agent idle, or nothing typed', [sn(false, undefined, true), sn(true, 'user', false), sn(false, undefined, false)], ['hidden', 'hidden', 'hidden']);
eq('sendNow: enabled on its own turn with something typed', [sn(true, 'user', true), sn(true, undefined, true)], ['enabled', 'enabled']);
eq('sendNow: blocked on a delegated turn', sn(true, 'dispatch', true), 'blocked');
eq('sendNow: hidden in the read-only view of an old session', [sn(true, 'user', true, true), sn(true, 'dispatch', true, true)], ['hidden', 'hidden']);

console.log(fail ? `${fail} FAILED` : 'ALL PASSED'); process.exit(fail ? 1 : 0);
