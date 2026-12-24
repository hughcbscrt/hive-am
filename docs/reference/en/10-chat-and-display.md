# 10. Chat and ways of displaying information

This document describes **what is shown** in the conversation with an agent, **where** each piece of data comes from and **how it is drawn**. Files: `web/components/chat/Chat.tsx`, `ToolCall.tsx`, `StatsBar.tsx`, `web/components/agents/AgentSwitcher.tsx` and `web/lib/format.ts`.

## 10.1 Layout of the agent screen

`app/agents/[id]/page.tsx` (inside `app/agents/layout.tsx`) arranges two columns inside the main area, and a settings panel that **floats on top**:

```
┌ sidebar ──────┬ agent switcher ─────┬ chat ─────────────────────────────────────┐
│ (navigation)  │ AgentSwitcher       │ header + StatsBar       ┌ settings (float)┤
│ 220 px        │ 290 px (or 68 px)   │ transcript              │ Configuration   │
│               │                     │ text box                │ Sessions        │
└───────────────┴─────────────────────┴─────────────────────────┴─────────────────┘
```

- The **settings** panel is hidden by default; the **Settings** button in the header shows it (a dot indicates unsaved changes). Its state is remembered in `localStorage` (`hive-cfg-open`).
- The panel is `position: fixed` on the right: it **does not shrink the chat**, it is drawn on top with a shadow. It is 400 px wide by default. The expand button (next to *Hide*) takes it to **half the screen** and back; its left edge can also be dragged (or double-click to toggle). Minimum 340 px, maximum screen width − 80 px. The width is remembered in `localStorage` (`hive-cfg-width`).
- The chat column (`Workspace`) is mounted with `key={id}`: when switching agent from the switcher all of its local state is reset (draft, tab, session being read). The switcher and the two-column grid come from `app/agents/layout.tsx`, above the `[id]` segment (the page itself is mounted again for every agent), so the switcher stays mounted and keeps its scroll position and its search text; on arrival (or reload) it scrolls just enough to show the current agent.

### Split view (`SplitView`)

A mode of the chat, not another screen: the URL stays `/agents/<id>` and `<id>` is the **active panel**. Files: `components/chat/SplitView.tsx`, `SplitPane.tsx`, `SplitStrip.tsx`, `SplitToggle.tsx`, `AgentPicker.tsx`, `lib/split.tsx` (state) and `lib/splitRules.ts` (pure rules, tested by `server/scripts/test-web-split.ts`).

- **State.** `hive-am.split` = `{ on: boolean, ids: string[] }` in `localStorage`, validated by `parseSplit` (distinct non-empty strings; anything else is `{ on: false, ids: [] }`), with no maximum on `ids`. `SplitProvider` (in `Shell`, inside `AttentionProvider`) loads it after mounting and syncs it between tabs with the `storage` event. Below 760 px of window width (`matchMedia`) the **Split view** button is not offered and a saved `on` is ignored, not erased.
- **Where it mounts.** `app/agents/layout.tsx` renders `<SplitView focusId={id}/>` in place of the page while the mode is on: the `[id]` page is mounted again for every agent, the layout is not, so changing the active panel never mounts the panels again. `AgentPage` renders nothing until the saved value is loaded (no flash of the plain chat, no history fetched for nothing).
- **Capacity.** A `ResizeObserver` on the view (the chat column of `.ws`, so the rail, the side list and the terminal dock count) gives `capacityOf(width) = clamp(floor(width / 420), 1, 4)`: 1 below 840 px, 2 from 840, 3 from 1260, 4 from 1680. Panels share one row with equal width (separators are an inset shadow, not a border) and the area never scrolls sideways. Visible panels are the first `capacity` ids (`visibleOf`); the others are entries of the strip and mount nothing (no history request). With capacity 1 the view shows `split.narrow`. Free slots are `+ Add an agent` placeholders; an empty selection shows an invitation with **Choose agents**; while `!ready`, as many skeletons as saved agents (up to the capacity) and nothing is pruned.
- **No remount.** Panels are keyed by agent id, rendered in a fixed DOM order (sorted by id) and placed with CSS `order`: moving a DOM node would reset its scroll and focus. Because of that, `Tab` follows the visual order through a `keydown` handler on the document (pure rules `tabStop` and `tabGap` in `lib/splitRules.ts`): inside the panels (then the free slots), entering them from the strip on the first panel and from what follows on the last one (`Shift+Tab`), and from a panel's thread focused with `[` or `]`; past either end it leaves the panels, with no focus trap. Each panel reads its agent with `useAgent(id)` and is memoised, so a streamed token of another agent re-renders no other panel (there is still one WebSocket).
- **Showing an agent** (`focusAgent(ids, capacity, previousActive, target)`, run when the URL's agent changes, once `ready` and the agent exists): already visible, nothing moves; in the strip, it swaps with the active panel; not chosen, it is appended when there is a free slot, otherwise it takes the active slot and the agent that was there goes to the end of `ids`. The side list, the palette, `Ctrl/⌘ .`, notices and Board cards are plain links to `/agents/<id>`, so they all go through it.
- **Panel.** A 36 px header (`.sp-head`: avatar with `StatePip`, name, `status.running` or `reasonOf` text, **Open full screen** and **Remove from view** named with the agent) over the existing `Chat` with `dense` (hint `chat.keysShort`, narrower paddings, `Enter` on the thread focuses the composer, `Esc` in the composer focuses the thread) and `announce` only on the active panel (only it keeps the `role="status"` line). The active panel has a 2 px honey border drawn by `::after`, a `--honey-soft` header and `aria-current="true"`. `focusin` or a click in a panel (not on its header buttons) makes it active with `router.replace('/agents/<id>', { scroll: false })`. **Open full screen** turns the mode off and opens that agent; **Remove from view** drops it from `ids`, and when it was the active one the panel that took its place becomes active (with none, the invitation).
- **Strip** (`.sp-strip`): the toggle, a list (`split.tabs`) of plain buttons, one per chosen agent with its dot and state (hidden ones dimmed, named `split.hidden`, `aria-current` on the active one), wrapping to two rows and then scrolling inside itself, and **Choose agents**, a `Modal` (`AgentPicker`) with the chosen agents in an `AgentOrderList` (Up, Down and Remove, with the `split.*` labels) and every agent grouped by colony like the side list (same `hive-am.switcher.folded`), with **Add** or `split.inView`.
- **Keys.** `[` and `]` (`panePrev`, `paneNext` in `lib/hotkeyRules.ts`) move to the previous or next visible panel, wrapping, and put the focus on its thread. The view registers `{ count, move }` in `SplitProvider.panes`; the Shell's `useHotkeys` matches them only with 2 or more panels.
- **Deleted agents.** Once `ready`, ids of agents that no longer exist leave `ids` (`pruneIds`) and `split.pruned` is announced and shown as a toast; if the URL's agent does not exist, the first panel becomes active. A draft left in `hive-am.draft.<id>` stays there.
- Only the active agent is written to `hive-am.lastChat` and to the recent agents.

### Agent switcher (`AgentSwitcher`)

It can be **collapsed** with the button in its header (panel icon): it goes from 290 px to 68 px and leaves only each agent's **avatar with the initial**, grouped by colony. Each group starts with a compact heading, a `<button>` with `aria-expanded` showing a chevron, the colony's initials (the first letters of its first two words, or its first two letters) over a bar of its color, and the count; its `aria-label` and tooltip carry the full name and the count. It folds the group exactly like the full list's heading and shares the saved state (`hive-am.switcher.folded`), with the same rules: orchestrators first, a folded group keeps the current agent and shows a pulsing dot when one of its agents is running, and every group with a match is open while the search has text. On hover, the *tooltip* shows the name and the provider; the current agent stays highlighted and those that are working keep their pulsing dot. Switching agent does not expand it and the choice is remembered (`hive-switcher-collapsed` in `localStorage`).

Side list grouped by colony (in the order of the colonies, then "No colony"; empty groups are hidden), with search. Inside each group orchestrators come first, then the rest in the order they arrive. Each group heading is a `<button>` with `aria-expanded` that folds the group; the folded groups are remembered (`hive-am.switcher.folded`, the colony ids and `free`; ids of deleted colonies are dropped on the next change). A folded group keeps the row of the current agent and shows a pulsing dot when one of its agents is running. While the search has text every group with a match is open, without touching what is saved. With no agents at all the list says "No agents yet". The collapsed (avatars) mode folds the same groups. Each agent shows:

| Element | Source |
|---|---|
| Hexagonal avatar with its state dot: pulsing disc if working, diamond if error, ring if finished unread, honey-filled ring if it seems to ask you something (`dotState`) | `status`, the unread notice |
| Star at the top right corner, on hover or focus (always visible when pinned): pins or unpins the agent (`PinButton`, `aria-pressed`; `aria-disabled` with the `pin.full` tooltip when 9 others are pinned). A sibling of the row's link, absolutely placed, so the row keeps its height | `hive-am.pinned` |
| Name and *Orchestrator* label | `name`, `role` |
| Subtitle | If in a turn: **live activity** (e.g. "Running Shell ls -la", "Thinking…", "Writing a reply…", prefixed "Delegated task ·" if it is a delegation). Otherwise: its description, "Needs attention" if there is an error, or "No description yet". |
| Bottom line | Provider · model, and "how long ago" (or "N queued") |

## 10.2 How information reaches the chat

The chat combines **two sources**:

| Source | What it is | When it is used |
|---|---|---|
| **Native history** (`GET /api/agents/:id/history`) | The transcript stored by the CLI, normalized | Always: it is the truth. Loaded on open and **re-read** when each turn finishes |
| **Live turn** (`LiveTurn` in the store) | What arrives over WebSocket during the turn | Only while the agent is working |

When the turn finishes, the live state is discarded and the history just read already contains the same messages. If you open the page in the middle of a turn, the store rebuilds the turn with the accumulated events (`GET /live`).

### Optimistic echo of the user's message

When sending, the text is shown immediately (`pending`). It is hidden once the history already contains a user message with that same text. If sending fails, the echo is removed, the text is restored in the box and a notice is shown.

### How a live event is folded (`foldEvent`, `lib/store.tsx`)

| Event | Effect on `LiveTurn.blocks` |
|---|---|
| `text` / `thinking` | Appended to the last block of the same type, or a new one is created |
| `tool` | New `tool` block with `startedAt = now` |
| `tool_result` | Completes the `tool` block with that `id` (`output`, `error`) and computes `durationMs = now − startedAt` |
| `usage` | **Accumulated** in `LiveTurn.usage` (tokens are summed; `credits` and `contextPct` take the last value); also `cost` and `model` |
| `error` | Stores `LiveTurn.error` |

## 10.3 Transcript

### User messages

Dark bubble aligned to the right, with the text as is (line breaks are respected).

### Assistant answers

Header with avatar, name and "how long ago", followed by **blocks** in order:

| Block | How it is shown |
|---|---|
| `text` | Markdown (`react-markdown` + `remark-gfm`: tables, lists, code, links). Raw HTML is not allowed. Each text block is memoized and only reprocessed if its text changes |
| `thinking` | Collapsible **"Thought process"** row (live and being the last block: "Thinking…") with the reasoning in italics |
| `tool` | Tool row (see 10.4) |
| *(summary)* | At the end of the answer, **"Files changed (N)"** (see 10.4) |

#### Grouping of answers (`coalesce`)

Claude stores one entry per tool call. So that the user sees **a single answer**, consecutive assistant messages are **merged** into one: blocks are concatenated, tokens and cost are summed, the last model and the end time are kept. The duration shown is `end of the last message − time of the previous user message`.

#### Footer of each answer (`ReplyMeta`)

A discreet line with (only what exists):

- **Model** (without the `claude-` prefix or the date suffix).
- **Tokens:** `X in · Y out`, where *in* = input + cache read + cache write. The exact detail appears in the *tooltip*.
- **Credits** (Kiro).
- **Cost** with `≈` if it is an estimate (tooltip: "Estimated from list prices" / "Reported by the CLI").
- **N tools** (number of tools used).
- **Duration.**

### Live turn

While the agent is working, after the history the following is shown:

- If it is a **delegation**: a "Delegated task from *X*" card with the task text and a note that it runs in its own session.
- If it is a user message that does not yet appear in the history: its bubble.
- The partial answer (same blocks), three animated "Working" dots and a `LiveMeta` line with **elapsed time** (updated every 0.5 s), tools used, accumulated tokens and % of context if the CLI reports it.
- If an error occurs: a red banner with the message and a **Dismiss** button.

## 10.4 Tools (`ToolCall.tsx`)

Each tool call is a collapsible `<details>` row:

```
[icon] Label  summary (mono)            [exit 1] [N lines] [duration] [●] ›
```

- **Label and summary** come from `describe(tool)`, which recognizes the names from the four providers.
- **Metadata on the right:** exit code (Shell only, if the result contains `Exit code N`; red if ≠ 0), "failed" if there is an error without a code, number of output lines, duration and, if in progress, a pulsing dot.
- **In progress:** honey-colored border and a live timer.
- **Error:** red border.

### Recognition table (`describe`)

The name is normalized to lowercase without symbols (e.g. `str_replace` → `strreplace`). For MCP tools (`mcp__server__tool`) the tool's name is used.

| Label | Recognized names | Summary in the row | Content when opened |
|---|---|---|---|
| **Shell** | `bash`, `shell`, `executebash`, `execute`, `run`, `runcommand`, `command` (or any tool with `command` whose name contains `bash`) | **The full command**, with `$` in honey, up to 3 lines (1 when open) | Terminal block with the command and a **Copy command** button; the agent's description; real tool name, working directory, *timeout*, *background* (if present); output with **Copy output** |
| **Read** | `read`, `fsread`, `view`, `cat` | Full path (with `~` if under your home folder) | Path, `offset`, `limit` |
| **Write** | `write`, `fswrite`, `create`, `writefile` | Path · N lines | Path and content (max. 4000 characters) |
| **Edit** | `edit`, `strreplace`, `strreplaceeditor`, `patch`, `replace` | Path | Path and **diff** (old lines in red with `−`, new in green with `+`) |
| **Edit** (several) | `multiedit` with `edits[]` | Path · N changes | One diff per change |
| **Grep / Glob / Search…** | `grep`, `glob`, `search`, `find`, `ls`, `list`, `codesearch` | Pattern, query or path | All parameters |
| **Web** | `webfetch`, `websearch`, `fetch`, `browser` | URL or query | All parameters |
| **Subagent** | `task`, `agent`, `subagent` | Description or type | Type, description and prompt (max. 1500 characters) |
| **Plan** | `todowrite` with `todos[]` | "N/M done" | Task list with status (done struck through, in progress highlighted) |
| **Delegate** | `mcp__hive__dispatch` | `agent — task` | Subagent and full task |
| **Team roster** | other `hive` tools (`list_agents`) | — | — |
| *Others* | any other | First parameter | JSON of the parameters |

**Output** (all): an *Output* section with the returned text, trimmed to 12,000 characters (with a "(truncated)" notice); maximum height with scroll; "(no output)" if empty.

### Files changed (`ChangedFiles`)

At the end of each answer (also live, while the agent is working) a collapsible **Files changed (N)** block is shown with a row per file the agent wrote or edited (`changedFiles()` in `ToolCall.tsx`). It is open if there are 5 files or fewer.

- It only counts calls **without error** of writing (`write`, `fswrite`, `create`, `writefile`) and editing (`edit`, `strreplace`, `strreplaceeditor`, `patch`, `replace`, `multiedit`); several edits of the same file are added into one row.
- Each row shows the path, the *written* mark if the agent wrote the whole file, and `+N` / `−N` lines added and removed.
- Each file **expands** to see its changes: a red/green block per edit (what was removed and what was added) or, if it was a full write, the content (max. 6000 characters).
- The data comes from the tool's parameters, not from `git diff`: it may differ from what the [changes explorer](13-changes-explorer-git.md) shows and it carries no context lines or line numbers.

### Expand and collapse

Next to the text box, the **Expand all tools / Collapse all tools** link opens or closes all rows at once (`ToolsOpen` context); each row can then be opened or closed individually.

### Normal and compact view (`lib/chat/chatPrefs.ts`, `Pills.tsx`)

The **Normal / Compact** switch (`.seg` with `aria-pressed`, in `.composer-meta` before the expand link) sets one view for every chat in the browser. It is stored in `localStorage` under `hive-am.chatView` (`'normal' | 'compact'`); a missing or unknown value is `'normal'`. `useChatView()` reads it through an external store (`useSyncExternalStore`, server snapshot `'normal'`), the same pattern as `lib/git/gitPrefs.ts`, so there is no hydration mismatch. `History` (also used by the **Sessions** page) and the live turn read it.

- **Normal** renders `Blocks` as before.
- **Compact** renders each reply with `PillReply` (`Chat.tsx`). `splitRuns` (`lib/chat/pills.ts`) cuts the blocks into text blocks and runs of steps: the first run goes into the `.who` row after the name and the time, later runs (steps after a text) into their own `.pillrow`. Each step is a `button.pill` with `aria-expanded`, `aria-controls` (when open) and a `title` with the full command or path; its detail is a full-width `.pill-detail` (`role="region"`) after the row, with the same `ToolDetail` as the card. Labels and tooltips come from `describe()` (`pill` and `tip` fields).
- **Folding**: every assistant reply except the latest renders a summary pill first (`SummaryPill`, `summarize()`: steps = reasoning + tools, tools, the reply's duration or else the sum of its tools' durations, zero parts left out) and hides its pills until clicked. While a turn is live (`History` gets `live`), every saved reply folds; the live turn never folds. Fold and open state is local to the reply.
- **States**: `err` when `tool.error` or a shell exit code other than 0 (`toolFailed`), with `exit N` / `failed` in red; a summary that hides a failure gets `err` and `N failed`. `running` keeps the honey border, the 500 ms timer (`useTick`) and the running dot.
- **Files changed** is a pill with the `+added −removed` totals (`ChangedFiles compact`), closed by default and outside the fold.
- **Expand all / Collapse all** (`ToolsOpen`) opens or closes every pill (including the ones that stream in later) and unfolds or folds every summary.
- A click on a pill outside the live turn unanchors the view (see 10.7), so opening a detail higher up does not move what you are reading.

## 10.5 Statistics bar and panel (`StatsBar.tsx`)

Below the header, a strip with the summary of the session shown (the current one, or the one you are reading). It is computed on the server (`GET …/stats`, see [document 8](08-sessions-and-history.md#86-session-statistics-statsts)) and requested again when each turn finishes. While a turn is in progress, its live numbers are **added**.

| Indicator | Meaning |
|---|---|
| **Context** | % of context reported by the CLI (Kiro); otherwise `last context / 200,000` is computed (fixed value in `StatsBar.tsx`, `CTX_WINDOW`) |
| **tokens** | Input + output + cache read + cache written (format `1.2k`, `45.3k`, `1.25M`) |
| **credits** | Credits (Kiro), if any |
| **cost** | Total in USD with `≈` if estimated |
| **turns** | User messages |
| **tool calls** | Tool calls, with "· N failed" if there were errors |
| **working** | Accumulated working time (sum of turns) |

Clicking expands a panel with:

1. **Token mix:** stacked bar (cache read, cache write, input, output) and a legend with figures; reasoning tokens are indicated separately. Below, the list of **models** used with messages and output tokens.
2. **Tools used:** up to 9 tools with a proportional bar, times, errors and average time.
3. **Tokens per turn:** mini chart of the last 40 turns; the *tooltip* shows the prompt, tokens, cost, tools and duration.

**One request, shared.** The stats come from `useSessionStats(agent, session)` (`web/lib/hooks/useContextUsage.ts`), which keeps a module-level cache with one entry per agent and session (the current session is keyed by its id, so a new conversation is not served the old totals): the last result and the request in flight. A request is made when `finished[agent.id]` changed since the last one, or when nobody was showing that entry (a page opened again reads it fresh); a component that mounts while another one's request is in flight waits for it. So `StatsBar` (in the page) and the context meter (inside `Chat`) make **one** `GET …/stats` per agent and finished turn.

### Tasks strip (`TasksStrip.tsx`)

Mounted **inside `Chat`**, so it also exists in a split view panel (which renders only `<Chat dense>`). `Chat` renders `.chat-body` (a row) with `.chat-main` (the band when there is one, `.thread-wrap`, the status line and the `Composer`) and, when the tasks go at the right, the column after it. Where they go is `tasksPlacement(width, dense)`: `'side'` when `.chat-body` is at least `THREAD_MIN_PX + TASKS_SIDE_PX` (560 + 280 px) wide and it is not a split view panel, else `'band'`. `Chat` measures `.chat-body` with a `ResizeObserver` (the area, not the window: the side bars and the split view take part of it); the column lives inside the measured box, so showing or folding it never changes the decision, and a hidden chat (the Changes tab, width 0) keeps the last placement. Only the tasks move between the two places: `.chat-main` keeps the thread and the composer at the same position in the tree, so the draft, the focus and the "latest" button (absolute inside `.thread-wrap`) are not remounted. It is not in the DOM when there is nothing to show (the column does not exist and the thread takes the whole width), and not drawn while reading an old session. The rules are pure (`web/lib/chat/plan.ts`, `web/lib/chat/tasks.ts`, tested in `server/scripts/test-web-chat.ts`):

- `latestPlan(blocks)`: the last tool block named `todowrite` (lower-cased: Claude's `TodoWrite`, OpenCode's `todowrite`) whose `input.todos` is an array; items that are not objects are dropped and an item without a known `status` is pending. `planOf(liveBlocks, msgs)` looks in the live turn first, then in the loaded history (keeping that message's time). Kiro and Cursor have no to-do mapping, so they never have one.
- `tasksOf({ agentId, dispatches, live, plan, nameOf })`: the delegations (`openDelegations` by creation, then the 3 latest finished by `finished_at`; `interrupted` shows as failed; delegations to an agent that no longer exists are left out, as in the status line), the served task when `live.source === 'dispatch'` (its orchestrator is `live.from`, else the one of the delegation running on this worker, `servedBy`, for a page opened mid-turn), and the plan's rows. An item `in_progress` shows as queued when no turn is running (a list left half done by a past turn is not being worked on). Null when there is nothing. `active` (something queued or running, or a plan not finished while a turn runs) decides the default open state.
- `tasksSummary(tasks, t, ago)`: the parts of the folded line (open delegations, the served task, `done/total` and, for a finished plan, its age).

In the band the header is a `<button aria-expanded aria-controls>` and the list shows up to 6 rows (`max-height`) and scrolls inside. In the column (`side`, an `<aside>` of 280 px) the list has no row limit and its own scroll, each row stacks state, worker and task (the task on up to two lines), and the head has the title, the summary and **Hide**; folded it is a 44 px strip with one `<button aria-expanded=false>` whose label carries the summary and a badge with the open delegations. The two buttons are different elements, so after a toggle the focus moves to the one now shown. A delegation row is a link to the worker's chat. Open or folded is saved per agent in `hive-am.tasks.<id>`, the same choice for the band and the column (`null` until chosen: open when `active`). With `dense` it starts folded and the choice is local to the panel. `Chat` passes it the live turn's fields and the plan through stable values (the plan is kept while its content is the same), so a streamed token does not re-render it.

## 10.6 Text box (`Composer`)

**Files and pictures.** Paste a picture or a copied file with **Ctrl+V** (⌘V on a Mac), drop any file on the box or use the clip button: each shows as a preview (pictures) or a chip (other files) with an × (up to 5 per message, 20 MB each; if the clipboard also has text, the text is what is pasted). On send, the server saves them in the agent's inbox (the same folder as the files that arrive from Telegram or Slack) and adds a note with their paths to the message, so the agent opens them with its file tools. Pictures are recognised by their bytes; any other file keeps its name (made safe) and is never run. The bubble shows pictures as thumbnails and other files as a chip that downloads.

- It is an **isolated, memoized** component that keeps its own text: typing does not re-render the history (in a test with 12 messages ≈2 ms per keystroke was measured in development mode).
- **Enter** sends; **Shift+Enter** inserts a line break; it does not send during IME composition. It grows automatically up to 200 px.
- While the agent is working, the placeholder changes to "Queue a follow-up…": the message is **queued** (see [document 9](09-orchestration-and-relations.md#94-per-agent-queue)); the **Stop** button appears.
- **Interrupt and send** (rules in `web/lib/chat/sendNow.ts`, tested in `test-web-chat.ts`): `sendNowState({ running, source, hasInput, readOnly })` is `hidden` (idle, nothing typed, or read-only), `blocked` (the live turn is delegated: the button stays, with `aria-disabled` and `chat.sendNowBlocked` as its tooltip, and only shows that reason as a toast) or `enabled`. It sits left of Send (icon only with `dense`) and shows a spinner while the request is in flight. **Ctrl/⌘+Shift+Enter** in the box does the same (checked before Shift+Enter, the line break); with the agent idle it is a normal send. `submit(…, now)` posts `priority: 'now'`, puts the waiting bubble **first** in the outbox, toasts `chat.sendNowDone` when a turn was interrupted, and on failure (a 409 shows `chat.sendNowBlocked`) gives the text and files back to the box, so the draft is not lost.
- When reading a session that is not the current one, the box is replaced by a read-only notice, and the header offers "Make this conversation current" (direct sessions only) and "Back to current".
- Below it, "N queued" is shown if there are queued messages.
- **Context meter** (`ContextMeter.tsx`, rules in `web/lib/chat/contextMeter.ts`): in `.composer-meta`, left of the key hint. Icon, an 88 × 6 px bar with a `1px solid var(--muted)` outline and the text "62% of context". `meterLevel(pct)`: under 70 `ok` (fill `--ink-2`), 70 to under 90 `near` (fill `--honey`, text adds "near the limit"), 90 or more `full` (fill `--err`, `TriangleAlert` icon, bold text adds "almost full"). The number is rounded **down** (`meterPct`), so 69.9 never reads 70 without the state. `meterMark(autocompact, contextWindow)` places a 2 px mark (ink with a halo of the background) when `autocompact` is digits only and the window is known, clamped to 0..100. `role="meter"` with `aria-valuemin/max/now`, `aria-valuetext` and `aria-label`. Data: `useContextUsage(agent, session, off)`, the live turn's `contextPct` (selected as a number, so it re-renders only when it changes) or the saved session's; null without a percentage, and `off` while reading an old session (nothing is requested). `Chat` passes primitives to the memoized `Composer`. Crossing into `full` from a lower level is announced once per turn through the chat's status region (`ctx.announce`), not when a chat opens already over it.
- **Draft per agent:** what you have typed and not sent is kept in the browser (`hive-am.draft.<agentId>`), so switching agent or reloading does not lose it; it is cleared on send.

## 10.7 Scroll behavior

The view stays anchored to the bottom **as long as you do not move away**:

- A `ResizeObserver` on the content **and on the thread itself** keeps the bottom in view while anchored: when something grows (markdown, tools, tables) and when the thread shrinks (a taller draft, a window resize, the terminal panel).
- Anything that moves you up **unanchors**, however little: the wheel, a touch drag, scrolling up, or the PageUp / ArrowUp / Home keys. It only counts when there is something to scroll. Being within 2 px of the bottom **re-anchors**; sending a message re-anchors. The old 40 px tolerance is gone: the layout clamp that follows a turn ending is told apart from a person's scroll by the absence of a recent gesture (700 ms), not by the distance.
- While unanchored **and** with at least 8 px of content out of view, a **Latest** (go to the end) button appears over the conversation; it jumps to the bottom and re-anchors. A conversation with nothing to scroll never shows it.
- The conversation is a `role="log"` region with a label: new messages are announced politely to screen readers (not word by word while a turn streams).
- `scroll-behavior: smooth` is not used (it caused the view not to reach the bottom).

## 10.8 Empty state and notices

- No conversation: a "Say hello to *name*" card with different text for an orchestrator (describe a goal) and a worker (give a task).
- Transient notices use *toasts* (`useToast`): errors in red are announced as alerts (`role="alert"`) and last longer (7 s plus the length of the text, up to 15 s); other notices last 3.5 s plus the length, up to 8 s. They have a close button, pause while the pointer is over them or they have focus, an identical notice is not repeated, and at most 5 show at once.
- API errors are shown with the server's exact message.

## 10.9 Number formatting (`lib/format.ts`)

| Function | Rules |
|---|---|
| `fmtTokens(n)` | `<1000` → integer; `≥1000` → `x.xxk`; `≥10,000` → `x.xk`; `≥1,000,000` → `x.xxM` |
| `fmtCost(c)` | `0` → `$0`; `<0.01` → `<$0.01`; `<1` → 3 decimals; otherwise 2 decimals |
| `fmtDur(ms)` | `<1 s` → `ms`; `<10 s` → 1 decimal; `<60 s` → seconds; then `Xm Ys`; then `Xh Ym` |
| `ago(ts)` (`lib/meta.ts`) | "just now", "N min ago", "N h ago", "N d ago", or local date |
