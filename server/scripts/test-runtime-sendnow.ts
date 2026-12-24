// "Interrupt and send": a message with `priority: 'now'` stops the agent's own turn and runs ahead of everything queued, which keeps its
// order; it is refused (409) while the agent serves a delegated task. No model: the runner is a stub that honours the abort signal.
//   HIVE_AM_HOME=$(mktemp -d) HIVE_AM_PORT=4482 npx tsx scripts/test-runtime-sendnow.ts
import './_guard.js';
import { createServer } from 'node:http';
const { agents, dispatches } = await import('../src/db.js');
const { DelegatedTurnError, bus, interruptAndSend, liveTurn, queueDepth, sendTurn, startDispatch } = await import('../src/runtime.js');
const { runners } = await import('../src/providers/index.js');
const { cancelTask } = await import('../src/dispatches.js');
const { handle } = await import('../src/api.js');

let fail = 0;
const check = (ok: boolean, what: string) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) fail++; };
const eq = (got: unknown, want: unknown, what: string) => check(JSON.stringify(got) === JSON.stringify(want), `${what} (${JSON.stringify(got)})`);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const until = async (f: () => boolean, ms = 5000) => { const end = Date.now() + ms; while (!f() && Date.now() < end) await sleep(10); return f(); };

const a = agents.create({ name: 'sn-a', role: 'worker', provider: 'claude', model: '', cwd: '/tmp', permission: 'acceptEdits' });
const o = agents.create({ name: 'sn-o', role: 'orchestrator', provider: 'claude', model: '', cwd: '/tmp', permission: 'acceptEdits', worker_ids: [a.id] });

const server = createServer((req, res) => { void handle(req, res); });
const port = Number(process.env.HIVE_AM_PORT) || 4482;
await new Promise<void>((done) => server.listen(port, '127.0.0.1', done));
const post = async (path: string, b: unknown) => {
  const r = await fetch(`http://127.0.0.1:${port}${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) });
  return { status: r.status, json: await r.json() as any };
};

// `hold:<name>` writes a little and waits for release(name) or the abort; anything else answers at once. `started` is the order turns began.
const started: string[] = [];
const aborted = new Set<string>();
const gates = new Map<string, () => void>();
const release = (name: string) => gates.get(name)?.();
runners.claude = async function* (opts: any) {
  const prompt = String(opts.prompt);
  started.push(prompt);
  const [kind, name] = prompt.split(':');
  if (kind === 'hold') {
    yield { t: 'text', delta: `partial ${name}` };
    await new Promise<void>((ok) => { gates.set(name, ok); opts.signal.addEventListener('abort', () => { aborted.add(name); ok(); }, { once: true }); });
    if (opts.signal.aborted) return;
  }
  yield { t: 'text', delta: `${name} done` };
  yield { t: 'done', ok: true };
};
const statuses: { status: string; queued: number }[] = [];
bus.on('msg', (m: any) => { if (m.kind === 'status' && m.agentId === a.id) statuses.push({ status: m.status, queued: m.queued }); });
const idle = () => until(() => !liveTurn(a.id) && queueDepth(a.id) === 0 && agents.get(a.id)?.status === 'idle');
const holding = (name: string) => until(() => gates.has(name) && liveTurn(a.id)?.prompt === `hold:${name}`);

// ---- 1: a live user turn and 2 queued; interrupting stops it, runs first, and the 2 follow in their order ----
const live = sendTurn(a.id, 'hold:L');
eq(queueDepth(a.id), 1, 'right after a send to an idle agent its message is still counted, as before');
await holding('L');
const q1 = sendTurn(a.id, 'say:Q1'), q2 = sendTurn(a.id, 'say:Q2');
eq(queueDepth(a.id), 2, 'two messages wait behind the live turn');
const now = interruptAndSend(a.id, 'hold:N');
check(now.interrupted, 'interruptAndSend says it stopped a turn');
eq(queueDepth(a.id), 3, 'the interrupting message is counted at once, ahead of the other two');
const liveRes = await live;
eq(liveRes, { ok: false, text: 'partial L', error: 'Stopped' }, 'the aborted turn resolves as stopped, keeping what it wrote');
check(aborted.has('L'), 'the runner saw the abort signal');
await holding('N');
eq(queueDepth(a.id), 2, 'with the new message running, the two queued ones still wait');
eq(started.slice(-2), ['hold:L', 'hold:N'], 'the interrupting message runs right after the stopped turn');
release('N');
const [nRes, r1, r2] = await Promise.all([now.done, q1, q2]);
check(nRes.ok && r1.ok && r2.ok, 'the new message and both queued ones finish');
eq(started.slice(-3), ['hold:N', 'say:Q1', 'say:Q2'], 'and the queued ones run after it, in their original order');
check(await idle(), 'the agent ends idle with an empty queue');
eq(statuses.at(-1), { status: 'idle', queued: 0 }, 'the last status event says idle and 0 queued');

// ---- 2: idle, `now` is a normal send; with a live turn and nothing queued, it replaces nothing else ----
const before2 = started.length;
const idleNow = interruptAndSend(a.id, 'say:I');
check(!idleNow.interrupted, 'with the agent idle nothing is interrupted');
eq(queueDepth(a.id), 1, 'and it is queued like a normal send');
check((await idleNow.done).ok && started[before2] === 'say:I', 'it runs as a normal turn');
await idle();
const only = sendTurn(a.id, 'hold:O');
await holding('O');
const alone = interruptAndSend(a.id, 'say:A');
eq(queueDepth(a.id), 1, 'with nothing queued, interrupting leaves only the new message waiting');
eq((await only).error, 'Stopped', 'the live turn is stopped');
check((await alone.done).ok, 'the new message runs');
await idle();
eq(started.slice(-2), ['hold:O', 'say:A'], 'and nothing else ran');

// ---- 3: a live delegated turn: 409, nothing aborted or queued, the delegation finishes done ----
const d = startDispatch(o.id, 'sn-a', 'hold:D', 'background');
await holding('D');
const before3 = started.length;
const refused = await post(`/api/agents/${a.id}/messages`, { prompt: 'say:X', priority: 'now' });
check(refused.status === 409 && /delegated task/.test(refused.json.error), `the route answers 409 while a delegated task runs (${refused.status} ${refused.json.error})`);
eq(queueDepth(a.id), 0, 'nothing was queued');
check(!aborted.has('D') && liveTurn(a.id)?.source === 'dispatch', 'and the delegated turn keeps running');
let thrown: unknown = null;
try { interruptAndSend(a.id, 'say:X'); } catch (e) { thrown = e; }
check(thrown instanceof DelegatedTurnError && queueDepth(a.id) === 0, 'interruptAndSend itself refuses it too, queueing nothing');
release('D');
await d.done;
check(dispatches.get(d.id)?.status === 'done' && started.length === before3, 'the delegation finishes done, and nothing else ran');
await idle();

// ---- 4: an unknown priority is 400; without priority the message queues at the end as before ----
const bad = await post(`/api/agents/${a.id}/messages`, { prompt: 'say:Y', priority: 'later' });
check(bad.status === 400 && /priority/.test(bad.json.error) && queueDepth(a.id) === 0, `priority "later" is 400 and queues nothing (${bad.json.error})`);
const ok4 = sendTurn(a.id, 'hold:P');
await holding('P');
const plain = await post(`/api/agents/${a.id}/messages`, { prompt: 'say:Z' });
const queuedP = await post(`/api/agents/${a.id}/messages`, { prompt: 'say:Z2', priority: 'queue' });
eq([plain.status, plain.json.interrupted, queuedP.status, queuedP.json.interrupted], [200, false, 200, false], 'without priority, or with "queue", it is accepted without interrupting');
check(!aborted.has('P') && queueDepth(a.id) === 2, 'the live turn goes on and both wait at the end');
release('P');
await ok4;
await idle();
eq(started.slice(-3), ['hold:P', 'say:Z', 'say:Z2'], 'and they run after it, in order');

// ---- 5: two `now` in a row leave the second first; a `now` goes ahead of a queued delegation, which can still be cancelled ----
const first5 = sendTurn(a.id, 'hold:F');
await holding('F');
const queued5 = sendTurn(a.id, 'say:K');
const n1 = await post(`/api/agents/${a.id}/messages`, { prompt: 'hold:N1', priority: 'now' });
check(n1.status === 200 && n1.json.interrupted === true, 'the first `now` interrupts the live turn');
await holding('N1');
const n2 = await post(`/api/agents/${a.id}/messages`, { prompt: 'say:N2', priority: 'now' });
check(n2.json.interrupted === true && aborted.has('N1'), 'a second `now` interrupts the first one, which was running');
eq((await first5).error, 'Stopped', 'the first live turn ended stopped');
await idle();
await queued5;
eq(started.slice(-4), ['hold:F', 'hold:N1', 'say:N2', 'say:K'], 'the second `now` ran right after, then what was queued');

const live5 = sendTurn(a.id, 'hold:V');
await holding('V');
const t1 = interruptAndSend(a.id, 'say:T1'), t2 = interruptAndSend(a.id, 'say:T2');
check(t1.interrupted && !t2.interrupted, 'two `now` in the same moment: the first stops the turn, the second finds it already stopping');
await Promise.all([live5, t1.done, t2.done]);
await idle();
eq(started.slice(-3), ['hold:V', 'say:T2', 'say:T1'], 'and the second one goes first');

const hold6 = sendTurn(a.id, 'hold:G');
await holding('G');
const queuedTask = startDispatch(o.id, 'sn-a', 'say:T', 'background');
const later6 = sendTurn(a.id, 'say:U');
const ahead = interruptAndSend(a.id, 'hold:M');
eq(queueDepth(a.id), 3, 'the `now` waits ahead of the queued delegation and the message behind it');
await holding('M');
const cancel = cancelTask(o.id, queuedTask.id);
check(cancel.cancelled && cancel.was === 'queued' && dispatches.get(queuedTask.id)?.status === 'cancelled', 'the queued delegation can still be cancelled afterwards');
eq(queueDepth(a.id), 1, 'and it leaves the queue at once');
eq((await queuedTask.done).error, 'Cancelled', 'its sender hears it was cancelled without waiting for the queue');
release('M');
await Promise.all([hold6, ahead.done, later6]);
await idle();
eq(started.slice(-3), ['hold:G', 'hold:M', 'say:U'], 'the cancelled delegation never ran, and the rest kept its order');
eq(dispatches.get(queuedTask.id)?.status, 'cancelled', 'its row stays cancelled');

// ---- a turn that throws while it is being prepared does not stop the queue ----
const getAgent = agents.get;
let breakOnce = true;
(agents as any).get = (id: string) => { if (breakOnce && id === a.id) { breakOnce = false; throw new Error('broken row'); } return getAgent(id); };
const broken = sendTurn(a.id, 'say:B'), after = sendTurn(a.id, 'say:C');
eq((await broken).error, 'broken row', 'a failing turn is that turn\'s error');
check((await after).ok, 'and the next one still runs');
(agents as any).get = getAgent;
await idle();

server.close();
console.log(fail ? `\n${fail} FAILED` : '\nALL PASSED');
process.exit(fail ? 1 : 0);
