# 5. Communication between backend and frontend

The browser talks to the server through **two channels**:

| Channel | What for | Direction |
|---|---|---|
| **HTTP REST** (`/api/*`) | Read and modify data; send messages; stop turns | Request/response |
| **WebSocket** (`/ws`) | Receive live what happens (tokens, tools, status changes) | Server → browser only |

The browser **sends nothing** over the WebSocket: all actions are HTTP requests.

## 5.1 Network path

```
Browser (localhost:4401)
   │  fetch('/api/...')            ← same origin as the page
   ▼
Next.js (4401)  ── rewrites() ──▶  http://127.0.0.1:4400/api/...   (hive-am server)

Browser ── direct WebSocket ──▶ ws://<hostname>:4400/ws
```

- `web/next.config.mjs` defines a `rewrites()` that forwards `/api/:path*` to `${HIVE_AM_API}/api/:path*` (`http://127.0.0.1:4400` by default). That is why the front end calls relative paths and there are no CORS problems in normal use.
- The WebSocket **does not go through the proxy**: `lib/store.tsx` opens `ws://${location.hostname}:${NEXT_PUBLIC_HIVE_WS_PORT ?? 4400}/ws` (`wss://` when the page is served over https; an empty port variable means the same host and port as the page, for a reverse proxy).
- The server answers `Access-Control-Allow-Origin: *` (and methods `GET,POST,PATCH,PUT,DELETE,OPTIONS`) and replies `204` to `OPTIONS`. It is meant for local use; see security in [document 12](12-operations-and-troubleshooting.md). Tightening it (Host/Origin checks on every route) is still pending and documented as a `TODO(security)` in `api.ts`: it has to be proven against the Next proxy and the MCP clients first.

## 5.2 REST API conventions

- All responses are JSON (`content-type: application/json`), error responses too.
- Success: **HTTP 200** with the resulting object (creations also return 200, not 201). Some routes return `null` when there is no data (e.g. `/live` with no turn).
- Validation error: **400** `{ "error": "message" }`. Not found: **404** `{ "error": "…" }`. Nonexistent route: **404** `{ "error": "No such route" }`. Internal failure: **500** `{ "error": "Unexpected server error" }`.
- The body must be valid JSON **and an object**; otherwise 400 `Request body is not valid JSON` or `Request body must be a JSON object`. A malformed `%` escape in the URL is a 400 `Malformed URL`.
- **Body size limit** (`http/body.ts`): 2 MiB for JSON; routes that receive files (chat attachments travel as base64 inside the JSON) accept about 135 MB (5 files of 20 MB, plus the base64 overhead). Over the limit the answer is **413** `The request is too big (limit N MB)` and the connection is closed after the answer.
- **Errors in one place** (`http/errors.ts`): handlers throw `HttpError` (400, 403, 404, 409, 413) or a domain error; `toHttpError` turns every `DomainError` (`server/src/errors.ts`, the base of `ObjectError`, `WakeError`, `ScheduleError`, `GitOpError`, etc.) into a status by its `kind`: `invalid` 400, `forbidden` 403, `not_found` 404, `conflict` 409, `unavailable` 503. So a refused action is a 400 on every route, with the message as before. Anything else is logged and answered as 500.
- Endpoints that act on the machine use one guard (`requireLocal`, `http/guards.ts`): a browser's `Origin` must be this machine (or the name the request was addressed to); terminals also pin the `Host` to a loopback name. Programs without an `Origin` (curl, the MCP) pass.
- The client (`web/lib/api.ts`) exposes `api.get/post/patch/put/del`; on a non-OK status it throws `ApiError` with the server's message, which the UI shows as is in a notice.
- `api.ts` is a facade over `http/`: the router (`http/router.ts`) turns `:param` into a regular-expression capture group and each domain registers its routes in `http/routes/<domain>.ts`, with the business rules that are not just HTTP in `services/` (agents, colonies, connections, notebook, schedules, providers). There are no middlewares.

## 5.3 Endpoint reference

### Health and providers

| Method and route | Response |
|---|---|
| `GET /api/health` | `{ ok: true }` |
| `GET /api/providers` | `[{ id, label, installed, version }]`. Runs `<cli> --version` (max. 8 s). 60 s cache. |
| `GET /api/providers/:p/models` | `[{ id, label }]`. 10-minute cache per provider. It may return `[]` if the CLI did not list models. Claude skips the cache: it reads Claude Code's model catalog again whenever the file changes, and falls back to a fixed list, so it is never `[]`. |

### Agents

| Method and route | Body | Response / notes |
|---|---|---|
| `GET /api/agents` | — | List of agents with `queued` (queued messages) and `live` (is there a turn in progress?). Each agent includes `effective` (values already resolved with the colony). |
| `POST /api/agents` | `name`, `role`, `provider`, `cwd`, and optionally `description`, `model`, `system_prompt`, `permission`, `skill_ids`, `skill_loads`, `worker_ids`, `type_id`, `colony_id`, `overrides` | The created agent. 400 if the name is missing, the provider/role is invalid, the folder does not exist, the name already exists or there is no effective folder. |
| `GET /api/agents/:id` | — | One agent. |
| `PATCH /api/agents/:id` | Any subset of the fields above | The updated agent. If the `provider` changes, the current session is discarded. |
| `DELETE /api/agents/:id` | — | Stops its turn in progress and deletes it. `{ ok: true }` |
| `POST /api/agents/:id/messages` | `{ prompt, images?, priority? }` | **Queues** the turn and answers immediately `{ accepted: true, prompt, interrupted }`. The result arrives over WebSocket. `priority`: absent or `queue` waits at the end of the queue; `now` (*Interrupt and send*, `runtime.interruptAndSend`) stops the agent's own turn in progress and goes ahead of everything queued (`interrupted` says a turn was stopped; with the agent idle it is a normal send); any other value is 400. While the live turn is a delegated one, `now` answers **409** and nothing is stopped or queued. `images` (up to 5, `{ name, data }` with base64 or a data URL; PNG, JPEG, GIF or WebP, 10 MB each, checked by their bytes) are saved in the agent's inbox and a note with their paths is added to the prompt (`prompt` in the answer is the text as the agent got it). |
| `GET /api/agents/:id/inbox?path=` | — | A file sent from the chat (thumbnail or download): only files inside that agent's inbox; pictures inline, anything else only as a download (`attachment`). |
| `POST /api/agents/:id/stop` | — | Aborts the turn in progress. `{ stopped: bool }` |
| `POST /api/agents/:id/new-session` | — | Stops the turn and clears the session pointer: the next message opens a new conversation. |
| `POST /api/agents/:id/resume-session` | `{ session_id }` | Makes a previous **direct** session of the agent the current one. 400 if it is not theirs or it is a delegation one. |
| `GET /api/agents/:id/history?session=<id>` | — | `{ session_id, messages: ChatMessage[] }`. Without `session`, uses the current one. 400 if the session does not belong to the agent. |
| `GET /api/agents/:id/stats?session=<id>` | — | `SessionStats` (see [document 10](10-chat-and-display.md)). |
| `GET /api/agents/:id/live` | — | Turn in progress `{ turnId, prompt, events[], source, startedAt }` or `null`. `startedAt` is when the turn started (epoch ms). |
| `GET /api/agents/:id/sessions` | — | Rows of `agent_sessions` (with `from_name` on delegations). |

### Sessions of all agents

| Method and route | Response |
|---|---|
| `GET /api/sessions` | All recorded sessions, plus `current`, `message_count`, `preview`, `usage`, `cost`, `tool_calls`, `model`. **Reads each session's history** on every call. |

### Changes explorer (git)

Reads: [document 13, §13.4](13-changes-explorer-git.md#134-read-api). History and actions that write (commit, pull, push, fetch, branches): [§13.8](13-changes-explorer-git.md#138-git-actions-and-history).

| Method and route | Response |
|---|---|
| `GET /api/agents/:id/git/status` | Branch, last commit and list of changes of the agent's effective folder |
| `GET /api/agents/:id/git/tree` | All files (tracked + new, without ignored) |
| `GET /api/agents/:id/git/diff?path=&old=` | Unified diff of a file against `HEAD` |
| `GET /api/agents/:id/git/file?path=` | Content of a file (or its `HEAD` version if it was deleted) |
| `GET /api/agents/:id/git/raw?path=` | Bytes of an image for the preview |

### Skills

| Method and route | Body | Response |
|---|---|---|
| `GET /api/skills` | — | List |
| `GET /api/skills/usage` | — | `{ [skillId]: { agents, types } }` (counts agents and types that use it; does **not** count colonies) |
| `POST /api/skills` | `{ name, description?, content?, load? }` | The skill (`load`: **suggested** mode when assigning it). 400 if the name exists. |
| `PATCH /api/skills/:id` | subset | The skill |
| `DELETE /api/skills/:id` | — | `{ ok: true }` |
| `POST /api/skills/read` | `{ from, name }` | Used by the `hive` MCP (`skill_read`): `{ name, content }` of a skill that agent `from` has; 400 with the list of its skills if the name does not exist |
| `POST /api/agents/:id/clone` | `{ name, colony_id? }` | A separate agent with the same configuration that reads the same notebook (see 7.3.2). 400 for a repeated name or an unknown colony, 404 for a missing agent. |
| `GET /api/agents/:id/notebook` | - | `{ content, version, size, max, updated_at, updated_by, enabled, skill_id, shared_with }` (`enabled`: the agent has the Notebook skill; `shared_with`: `{ id, name }[]`, the other agents that read the same notebook) |
| `POST /api/agents/:id/notebook/separate` | - | The agent keeps a copy of the current text as its own notebook and the shared one stays with the rest. Local origin only. |
| `PUT /api/agents/:id/notebook` | `{ content, version? }` | User edit. 400 if it exceeds 8000 characters or if `version` is no longer the current one (the agent wrote in the meantime). Local origin only. |
| `POST /api/notebook/read` · `/add` · `/rewrite` | `{ from, … }` | Used by the `hive` MCP (`notebook_read`, `notebook_add`, `notebook_rewrite`) |

### Agent types

| Method and route | Body | Response |
|---|---|---|
| `GET /api/types` | — | List (each type with `skill_ids` and `skill_loads`) |
| `POST /api/types` | `name`, `role`, `provider` and optionally `description`, `model`, `system_prompt`, `permission`, `skill_ids`, `skill_loads` | The type |
| `PATCH /api/types/:id` | subset | The type |
| `DELETE /api/types/:id` | — | `{ ok: true }` |
| `POST /api/types/:id/spawn` | `{ name, cwd?, description?, colony_id? }` | Creates an **agent** copying the type's values |

### Colonies

| Method and route | Body | Response |
|---|---|---|
| `GET /api/colonies` | — | List (with `skill_ids`, `skill_loads`, `agent_ids`, `inherit`) |
| `POST /api/colonies` | `name`, and optionally `color`, `cwd`, `permission`, `system_prompt`, `skill_ids`, `skill_loads`, `inherit`, `agent_ids` | The colony |
| `PATCH /api/colonies/:id` | subset; `agent_ids` **replaces** the membership | The colony |
| `DELETE /api/colonies/:id` | — | `{ ok: true }` |

### Orchestration

| Method and route | Body | Response |
|---|---|---|
| `GET /api/orchestrators/:id/workers` | — | `[{ name, role, description, provider, busy }]`: only the **direct** subagents (used by the `list_agents` tool) |
| `PUT /api/orchestrators/:id/workers` | `{ worker_ids }` | Replaces the orchestrator's connections. 400 if the agent is not an orchestrator. |
| `POST /api/dispatch` | `{ from, agent, task, background?, poll? }` | With `background: true` or `poll: true` it stores and queues the task and returns at once `{ id, agent, status, mode }` (`background` also announces the result to the orchestrator when it ends; 400 past 10 unfinished background tasks). With neither it **blocks** until the worker finishes and returns `{ ok, text, error? }` (kept for older callers). 400 if the agent does not exist, is not assigned, etc. |
| `POST /api/dispatch/status` | `{ from, id, wait_seconds? }` | `{ id, agent, status, mode, result?, note? }`: `result` once the task ended (`done`, `failed`, `interrupted`, `cancelled`). `wait_seconds` (0 to 60, more is capped and `note` says so) waits for the end. 403 if `from` did not start it, 404 for an unknown id |
| `POST /api/dispatch/list` | `{ from }` | `[{ id, agent, status, mode, task, age_s }]`: the tasks of `from` that have not finished, oldest first (the `dispatch_list` tool) |
| `POST /api/dispatch/cancel` | `{ from, id }` | `{ id, agent, status, mode, was, cancelled, result? }`: cancels a task of `from` (the `dispatch_cancel` tool). `cancelled` is false when it had already finished; `status` is then its state. 403 if `from` did not start it, 404 for an unknown id |
| `GET /api/dispatches` | — | Last 50 delegations, plus any older one that has not finished |
| `POST /api/dispatches/:id/cancel` | `{}` | The same cancel from the web: any task, by the person (the orchestrator is told). 404 for an unknown id |

### Utilities

| Method and route | Response |
|---|---|
| `GET /api/fs/dirs?path=<path>` | `{ path, parent, dirs: [{ name, path }] }` for the folder picker (hides folders starting with `.` and `node_modules`; without `path` it uses your home folder). |

## 5.4 WebSocket: `ws://<host>:4400/ws`

Each message is a JSON object with a `kind` field. They are produced by the runtime's `bus` (`runtime.ts`).

| `kind` | Fields | When it is emitted |
|---|---|---|
| `turn_start` | `agentId`, `turnId`, `prompt`, `source` (`user` \| `dispatch`), `from?` | When a turn starts running (not when it is queued). |
| `event` | `agentId`, `turnId`, `event` (a `StreamEvent`) | For each event the runner produces. |
| `status` | `agentId`, `status` (`idle` \| `running` \| `error` \| `queued`), `queued` | When queuing, when starting and when finishing a turn. |
| `agents_changed` | — | When the set of agents/colonies or a session changes (creation, edit, deletion, new session, etc.). |

### Turn events (`StreamEvent`)

They are common to the four providers (each runner translates its own format):

| `t` | Fields | Meaning |
|---|---|---|
| `session` | `sessionId` | The CLI reported its session id (stored as the pointer). |
| `text` | `delta` | Fragment of the answer text. |
| `thinking` | `delta` | Fragment of reasoning. |
| `tool` | `id`, `name`, `input` | The agent invokes a tool. |
| `tool_result` | `id`, `output`, `error?` | Result of that tool. |
| `usage` | `usage` (partial), `cost?`, `model?`, `durationMs?` | Token/credit usage and cost. |
| `done` | `ok`, `summary?` | Successful end. |
| `error` | `message` | End with an error. |

## 5.5 Full flow of a message

```mermaid
sequenceDiagram
  participant U as Browser
  participant A as API (api.ts)
  participant R as Runtime (runtime.ts)
  participant P as Runner (providers/*)
  participant C as CLI (claude/opencode/kiro)
  participant B as Bus → WebSocket

  U->>A: POST /api/agents/:id/messages {prompt}
  A->>R: sendTurn(id, prompt)  (queues)
  A-->>U: 200 {accepted:true}
  R->>B: status {queued/running}
  R->>R: resolved(agent), instructions, new session?
  R->>B: turn_start
  R->>P: runners[provider]({agent, prompt, instructions…})
  P->>C: spawn (cwd + PWD = effective folder)
  loop while the CLI emits JSON lines
    C-->>P: JSON line
    P-->>R: StreamEvent
    R->>B: event {…}
    B-->>U: (WebSocket) event
  end
  R->>R: saves session_id and instr_hash, status idle
  R->>B: status idle
  B-->>U: status idle
  U->>A: GET /api/agents/:id/history
  A-->>U: complete native transcript of the turn
```

> See also: [diagram 2, a turn inside an agent](../../diagrams/en/02-agent-turn.md), with the file and line behind each step.

Important points:

1. **The HTTP response of the POST does not contain the agent's answer**; it only confirms it was queued.
2. The browser paints the turn live from the WebSocket events. It is a temporary state (`LiveTurn`).
3. When `status: idle` (or `error`) arrives, the store increments a `finished[agentId]` counter. The chat reacts by reading `GET …/history`: the native transcript replaces the temporary state.
4. If the turn ends in `error`, the live state is **kept** so you can see the message, until you press *Dismiss*.

## 5.6 State in the browser (`lib/store.tsx`)

`HiveProvider` keeps in a reducer:

```
ready, error, connected,
agents[], types[], skills[], colonies[], providers[], dispatches[],
live: { [agentId]: LiveTurn },       // turn in progress
finished: { [agentId]: number }      // counter of finished turns
```

| Moment | What happens |
|---|---|
| Mount | `refresh()` loads agents, types, skills, colonies and the delegation log; providers are requested separately. `ready` becomes `true` only once the API has answered; if it fails, `error` holds the (translated) message and the store retries with a growing pause (2 s up to 15 s). `retry()` forces it, and the screens show an error banner with a *Retry* button instead of empty lists. |
| WebSocket open | `refresh(['agents'])`; then, for each agent with `live: true`, `GET /live` is requested and the turn is **rebuilt** with its accumulated events and its `startedAt`, so its running time is the real one (a server that does not send it leaves the turn marked `guessed`, with no running time on the Board). That way, reloading the page in the middle of a turn does not lose what was already shown. |
| `agents_changed` | `refresh(['agents','colonies','connections'])` and, debounced (400 ms), a reload of `dispatches`. |
| `turn_start` | Creates an empty `LiveTurn` for that agent. |
| `event` | Folds the event into the `LiveTurn` (see [document 10](10-chat-and-display.md)). Ignores events with a `turnId` different from the current one. |
| `status` | Updates the agent's status and queue. `queued` is shown as `running`. On `idle` it clears the `LiveTurn` and, if there was one, bumps `finished`; on `error` it keeps it. |
| `turn_start` of a delegation, `status` `idle` / `error` | Debounced reload of `dispatches`, so the *Recent* feed stays current without polling. |
| Socket close | `connected = false`; retries with exponential backoff: `min(8000, 800 · 2^n)` ms. |

A malformed frame is ignored (it does not break the socket handler). The connection status is shown at the bottom of the sidebar, next to the version ("Connected", with "Connected to server" as tooltip / "Server offline. Retrying…").

`useHive()` keeps its usual shape, but components that run hot read narrower slices so that every streamed token does not re-render them: `useHiveSelector(select)`, `useHiveData()` (everything except `live` and `finished`), `useLive(agentId)`, `useFinished(agentId)`, `useAgent(id)` and `useHiveActions()`. The client `api.ts` throws `ApiError` (with `status`), and each method accepts a last `{ signal, timeoutMs }` argument; `isAbort(e)` recognises a cancelled call.

## 5.7 How the interface stays fresh

- Changes made from this tab, or another one, arrive as `agents_changed` and force a `refresh`.
- *Recent delegations* in Colony no longer poll: the store holds `dispatches` and reloads them (debounced) when the WebSocket reports a change. Other screens that poll (e.g. schedules) use `usePolling`, which pauses while the tab is hidden, backs off on errors and warns once.
- The provider list is requested once; the server caches it for 60 s.
