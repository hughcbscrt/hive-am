# Changelog

All notable changes to hive-am are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and this project follows [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [1.20.1] - 2026-12-29

### Fixed

- **Tool calls no longer show raw JSON.** Claude Code's Skill tool and any other tool without its own view show their request in the same box as the output, one field per line, so long text wraps instead of being cut.

## [1.20.0] - 2026-12-27

### Changed

- **The resources bar is shown only where you want it.** It used to appear on every agent's chat. It is now off until you press **Resources** in that agent's header; the choice is per agent and kept in this browser (`hive-am.chat.resources.agents`).
- **The split view is a tiling.** It was one row of up to 4 panels (each at least 420 px) with the rest of the chosen agents waiting in the strip; now it is a tree of rows and columns with an agent at each leaf. **Add to the right** and **Add below** in each panel header, and **Add agent** in the strip, open the picker with **Where** (to the right or below), **Next to** (a panel, or the whole view) and a sentence that says where the panel will go; panels in a row or a column share the space in equal parts at every level and always fill the area. There is no maximum: below 360 x 320 px a panel the area scrolls, with native bars. Removing a panel collapses the tree, and **More actions** in the header has **Open full screen** and **Swap with the panel on the left / right / above / below**, which replaces the old move up and down of the picker. Panels are a flat list keyed by agent, placed by their rectangle, so adding, removing or swapping never mounts a chat again (its scroll, draft, focus and a reply that is streaming stay); a chat mounts only once its panel is near the visible zone, and a panel counts as seen for notices only with half of it in sight (its strip entry is dashed otherwise). Opening an agent that is not in the view takes the active panel's place without changing the layout. `hive-am.split` is now `{ v: 2, on, tree }`; an older `{ on, ids }` opens as one row of all of them in the same order and is rewritten only on the first change. The narrow window notice is gone. Rules in `lib/splitRules.ts`, tested in `test-web-split.ts` (no model).

## [1.19.0] - 2026-12-24

### Added

- **Interrupt and send.** While the agent works and something is typed, a secondary button left of Send (and **Ctrl/⌘+Shift+Enter** in the box) stops the turn in progress and sends the message **before** everything already queued, which keeps its order behind it. What was in flight (the running tool, the half-written answer) is lost, and the label and tooltip say so; **Enter** still queues. It is refused while the agent serves a delegated task (the button is dimmed with the reason and the server answers 409), because stopping it would fail the orchestrator's task. `POST /api/agents/:id/messages` takes `priority: 'now'` (absent or `'queue'` as before, anything else is 400) and answers `interrupted`. Tested in the new `test-runtime-sendnow.ts` and in `test-web-chat.ts` (no model).

### Changed

- **The tasks go at the right of the chat.** With room for it (the chat area, not the window, at least 840 px: the conversation keeps 560 px beside a 280 px column), the tasks are a column at the right of the conversation with the whole list and its own scroll, instead of the band above it; the composer stays under the conversation. **Hide** folds it into a narrow strip with one button that says what it hides; open or folded is still kept per agent (`hive-am.tasks.<id>`). In a split view panel or a narrow area the band above stays as before, and with nothing to show there is no column. The rule is `tasksPlacement`, tested in `test-web-chat.ts` (no model).
- **The per-agent queue is an explicit list.** It was a promise chain with a counter; now turns wait in a list run by one loop, so a message can go first. A queued delegation that is cancelled leaves the list and settles at once instead of when its turn came. The order of turns, the `status` events and the queue count right after a send are as before (`test-dispatch-cancel.ts`, `test-runtime-recovery.ts` and `test-schedules.ts` pass unchanged). The unused `clearQueue` parameter of `stopAgent` is gone; **Stop** still leaves queued messages.

### Fixed

- **A worker's delegated task names its orchestrator after a reload.** A page opened mid-turn said "Task from an orchestrator": the live turn (`GET /api/agents/:id/live`) now carries `from`, and the delegation running on the worker is the fallback.
- **A to-do list left half done no longer looks like work in progress.** With no turn running, its step in progress shows as queued, without the spinner, and the tasks strip does not start open for it.

## [1.18.0] - 2026-12-24

### Added

- **Tasks strip in the chat.** A band between the statistics bar and the conversation says what the agent is doing, in terms every provider has: the tasks an orchestrator delegated that are queued or running plus the 3 latest finished (worker, task on one line and state with icon and word; each row opens the worker's chat), the delegated task a worker is serving ("Task from *name*"), and the agent's own to-do list only when it wrote one (Claude's `TodoWrite`, OpenCode's `todowrite`; a finished list says how old it is). Folded it is one line ("Tasks · 2 delegated in progress · 3/7 done"); open it shows up to 6 rows and scrolls inside. Open or folded is kept per agent (`hive-am.tasks.<id>`), open by default while something is in progress; in a split view panel it starts folded. With nothing to show (a new agent, Kiro or Cursor) the band does not exist. Tested in the new `test-web-chat.ts` (no model).
- **Context meter in the composer.** Left of the key hint, a bar and a text say how much of the context window is used ("62% of context"); from 70% it adds "near the limit" and from 90% "almost full" in bold with an alert icon, so the state does not depend on color. For Claude with **autocompact** set to a token count, a mark shows where it compacts. It is a `role="meter"`, crossing 90% is announced once per turn, and it is not drawn without data or while reading an old session. Tested in `test-web-chat.ts` (no model).

### Changed

- **One stats request per finished turn.** The statistics bar and the context meter share the session stats through one cache (`useSessionStats`), so the agent page asks `GET /api/agents/:id/stats` once per agent and finished turn instead of once per component.

## [1.17.0] - 2026-12-24

### Added

- **Split view of the chat.** The new **Split view** button in the chat header shows several agents' chats side by side, so you can follow and answer more than one at once. As many panels as fit the width are shown (up to 4, each at least 420 px; 2 at 1440 px with the side bars open, 3 or 4 with them folded); the rest of the chosen agents wait in a strip above with their state dot and a short state, and clicking one swaps it with the active panel. There is no limit on how many you choose: **Choose agents** adds, removes and reorders them, also by keyboard, and the choice is kept in this browser (`hive-am.split`). The address stays `/agents/<id>` (the active panel), so the side list, the palette, Ctrl/⌘ ., notices and the Board open an agent into the view; each panel has its own text box and draft, and what you type goes to that panel's agent. Outside a text field **[** and **]** move between panels (also when typed with AltGr), **Enter** goes to write and **Esc** back. Agents in visible panels count as seen, so they leave no notice. Not offered below 760 px. Tested in the new `test-web-split.ts` and in `test-web-attention.ts`, `test-web-hotkeys.ts` and `test-web-palette.ts` (no model).

## [1.16.0] - 2026-12-24

### Added

- **Rename terminals.** Double-click a terminal's tab in the bottom panel, or press F2 while it has the focus, to give it a name: Enter or leaving the field saves it, Esc cancels, and an empty or unchanged name is not sent. The name is kept by the server (`PATCH /api/terminals/:id` with `{ title }`, trimmed, without control characters, up to 60 characters), so it survives a reload and goes away with the terminal; it also works on a terminal that has ended. Logs tabs keep the resource's name. Tested in `test-terminals.ts` (no model).
- **Board view of the Agents screen.** With dozens of agents the table grows with the total. The new **Board**, the default view (**Board | Table** next to the filters, remembered), shows first the agents that **need your attention** (failed, seem to ask you something, finished unread; up to 12 cards and **Show n more**), then the ones **working now** with how long they have been running, and folds the rest by colony. Each card shows the same line as the chat's side list, the queue, its context use while working and the changes of its **folder** (`Folder: +A −R · N files`, saying how many other agents share it, since lines cannot be told apart per agent), with **Mark as read**, **Dismiss** for an agent left in error (hidden in this browser until it changes again; Ctrl/⌘ . skips it too) and the pin star. **Pinned (n)** reorders your pinned agents with the keyboard. The table is unchanged and the filters apply to both. Tested in the new `test-web-board.ts` (no model).
- **`GET /api/agents/:id/live` says when the turn started** (`startedAt`, epoch ms), so a running time survives reloading the page. Tested in `test-dispatch-cancel.ts`.
- **Pinned and recent agents in the command palette.** Pin up to 9 agents with the star of their row in the chat's side list or in their chat header. With the palette open and its field empty, **1** to **9** open the pinned agent with that number; with text in the field the digit is typed as usual. With nothing typed the palette now lists **Pinned** (with their keys), **Unread** ordered by urgency, **Recent** (the last chats you opened) and then the rest; with text, a pinned agent goes first among equally good matches. Both lists live in this browser (`hive-am.pinned`, `hive-am.recent`). Tested in `test-web-palette.ts` (no model).

### Changed

- **Ctrl/⌘ . goes to the next agent that needs you.** It used to open the agent with the most recent notice. It now walks the agents that need you, the most urgent first: failed (also an agent in error with no notice), then the ones whose last reply **seems to ask you something** (it ends with a question, a guess that is always worded that way), then those that finished unread; press it again to go to the next one, also after opening an agent cleared its notice. With nobody it says **Nobody needs you right now.** aloud and as a toast. The palette action does the same. Tested in `test-web-attention.ts` and `test-web-hotkeys.ts` (no model).
- **The status dot has a shape for each state.** Failed and finished looked almost the same to red-green color blindness (1.10:1). Now working is a pulsing disc, failed a diamond, finished unread a hollow ring and seems to ask you something the same ring filled with honey, in the side list, the palette, the Activity panel and the Colony map. Notices stored by an earlier version keep working.

### Fixed

- **A reply that ends with a code block no longer seems to ask you something**, even when the code's last line ends with `?` (a SQL placeholder or a pattern).

## [1.15.0] - 2026-12-23

### Added

- **Autocompact size, spending limit and fallback model for Claude Code agents.** The agent form (and the `colony_agent_*` tools) has three optional settings for Claude Code that become flags of `claude -p`: **Autocompact size** (`--autocompact`: Auto, or a size in tokens from 100k up to the model's context window), **Spending limit per turn** (`--max-budget-usd`, in USD) and **Fallback model** (`--fallback-model`, one model, not the same as the main one). Left at Default they pass nothing, so existing agents run exactly as before (migration 10). They are refused on other providers, cleared when the provider changes, not part of agent types and copied by clones. A turn stopped by its spending limit now says so, with the amount, instead of a generic error, and the conversation continues on the next message. The model shown for a turn is the one with the most tokens, so a fallback shows the model that did the work. Tested in `test-claude-args.ts` and the new `test-claude-options.ts` (no model).

### Changed

- **A failed delegated task keeps its reason first.** The result of a task that ended as failed used to be the worker's partial text when it had any, so the orchestrator never saw why it stopped. Now the error comes first and the partial text follows after `Partial output:`, for every provider. A task stopped by the person keeps its partial text as before.

## [1.14.0] - 2026-12-23

### Changed

- **Claude models come from Claude Code's own list.** The model selector for Claude Code agents used to offer a fixed list that went stale with every new release. hive-am now reads the catalog Claude Code keeps for your account (the newest `*-cc.json` in `~/.claude/cache/model-catalog/`, or under `$CLAUDE_CONFIG_DIR`): the aliases `opus`, `sonnet` and `haiku` first (and `fable` when the catalog defines it), then the current models and then older ones, with their own names, leaving out deprecated and disabled ones. The file is checked on every request and parsed again only when it changes, so new models show up without restarting hive-am or waiting for the 10-minute cache. When the file is missing or cannot be read, a refreshed fixed list is used (now with `claude-fable-5-2`, `claude-opus-5-6`, `claude-sonnet-5-6` and `claude-haiku-5-5`). Models already saved on agents are not touched and keep working. Tested in the new `test-claude-models.ts` (no model).

## [1.13.0] - 2026-10-26

### Added

- **Agents can build and manage colonies.** The new default skill **Colony builder** (`default-colonies`, loaded on demand) gives an agent eighteen `colony_*` MCP tools to create, read, change and delete colonies, agents and resources of any colony, with the same checks as the web app (unique names, existing folders, providers, effort levels, Plan mode and chat connections). Arguments use names, and the skill teaches the recipe: ask first, a colony prompt and one prompt per role, skills per role, `Role - Name - ACRONYM` names, linking workers, resources, changing only what was asked and checking the result. The server enforces the limits (an agent in Plan mode on OpenCode, Kiro or Cursor can use all of them too, and can give Full access, so the skill tells it to ask the person first; Claude Code blocks every hive tool in Plan mode); no password, secret variable or `env` value is shown, and no password or secret can be written from a chat (a saved secret HTTP variable is kept on update and cannot be removed or made plain from there); Telegram and Slack connections are out of reach; an agent cannot delete itself, its orchestrator, an agent it has a task open with or its own colony, and a change that would take away its own access is rolled back whole; deleting needs `confirm` with the exact name, and without it the answer only says what would go. API: `POST /api/agent-colonies/:op`, local app only like the writes of resources; tested in `test-colony-tools.ts` (no model). It gives full control: assign it only to an agent you trust with everything (manual, Permissions and security).

### Fixed

- **Claude no longer receives the instructions twice in a new session.** A new Claude Code conversation (and every delegated task, which always starts one) got the instructions as its system prompt and again as an `<instructions>` block in front of the first message, one extra copy that stayed in the context for the whole session. Now a new session gets them only as the system prompt; a resumed one still gets the `update` block when they changed, since Claude ignores the system prompt on `--resume`. OpenCode, Kiro and Cursor are unchanged. Claude's arguments and stdin are tested in the new `test-claude-args.ts` (no model).

## [1.12.1] - 2026-10-24

### Added

- **Diagrams of how hive-am works inside.** `docs/diagrams/`, in English and Spanish, has ten pages that each follow a real path through the code: a chat message, a turn, the effective prompt, a delegation, wake-ups and schedules, processes and ports, a source map of `server/src`, the data model, the life cycle of an agent and the providers. Each has a Mermaid diagram, a table that maps every step to a file, a function and a line, the test scripts that cover it and its edge cases. The README and the reference index link to them.

### Changed

- **New hive-am logos.** The README uses the full logo (isotype plus wordmark), and the app logo, favicon and icons use the new isotype. The editable sources and exports are in `docs/brand/`.

### Fixed

- **Cards no longer touch in a resource's Settings.** In the two-column Settings form, a full-width card (such as **Volumes**) sat 2 px under the last card of a column instead of the usual 14 px, so the two looked glued together. The gap is now the same everywhere.

## [1.12.0] - 2026-10-23

### Added

- **Inspect a Docker resource in every mode.** Inspect is now also in **More** for an existing container (it was only there for a container hive-am creates), and it shows the container's **Labels**, grouped as hive-am's, compose's and the rest. It has two panels: **Configured in hive-am**, always there (the settings of a container hive-am creates, the name of an existing one, or what the compose file says about a service), and **What Docker says**, the live detail. A stopped container is inspected as before, without the shell button.
- **Raw `docker inspect`.** Inspect has a **Raw JSON** tab with the whole `docker inspect`, highlighted like the code explorer (same themes and whitespace setting, a Web Worker for big ones), with line numbers, a search box that jumps from match to match and **Copy JSON**, which copies exactly what is shown. The server hides the value of variables whose name looks like a secret, and the password of a URL with credentials in any other variable (`postgres://user:••••••••@host/db`), until you press **Reveal**; labels and the command are not hidden. Each compose service has it from its own Inspect. New routes: `GET /api/objects/:id/inspect/raw` and `GET /api/docker/inspect?kind=container|image|volume|network&ref=`, open like the other reads of resources (the app is also opened through other names on the network); the hiding above is done by the server, but it is for the screen, not a security boundary: any page can ask for `reveal=1`, and `GET /api/objects/:id/inspect` already carries the variables in the clear.
- **Pick networks and volumes from Docker.** In **Create a container**, the **Network** is a picker with the networks of this machine and the **Volumes** are rows: a volume of this machine (picked or typed; a new name is created by Docker on the first start, and the row says so, unless Docker is not answering) or a folder, the path in the container and **Read only**. Images, networks and volumes say how many containers use them. A volume row needs both sides: one with only a source or only a path says so, and the server refuses `data:` or `:/data`, which used to fail only in `docker run`. The rows keep the same saved format, so resources saved before show as they were. New routes `GET /api/docker/volumes` and `GET /api/docker/networks`; `GET /api/docker/containers` gives each container's `mounts` and `networks`, and `GET /api/docker/images` each image's `inUse`. Everything here only reads Docker.
- **Create and delete networks and volumes from the Docker form.** A network that is not on the machine says the container will not start without it and offers **Create network**; a new volume name offers **Create it now**. Each is an immediate action with a notice, labelled `hive-am.created=1` and marked *created by hive-am*; asking again for one that exists changes nothing. A network or a volume hive-am created that no container uses (running or stopped) can be deleted from the suggestions after a confirmation; the server checks the label and the use again against Docker and refuses another's, Docker's own networks, anonymous volumes and anything in use. New routes, local app only: `POST /api/docker/networks`, `POST /api/docker/volumes`, `DELETE /api/docker/networks/:name`, `DELETE /api/docker/volumes/:name`.
- **Build an image from a Dockerfile.** Under the image of **Create a container**, **Build from a Dockerfile** takes the file, the build folder (its own by default) and the image name (suggested from the folder), runs `docker build` with the label `hive-am.created=1` and picks the image when it ends; only a regular file named like a Dockerfile (`Dockerfile`, `Containerfile`, `Dockerfile.<suffix>`, `<name>.Dockerfile`, its real name too) is built, because a failure shows the last lines of the output. It waits up to 15 minutes, runs the Dockerfile's steps on this machine and may download base images. The folder picker can now list Dockerfiles (`files=dockerfile,containerfile`). New route, local app only: `POST /api/docker/images/build`.
- **Edit or copy the compose file and a Dockerfile (server).** New routes, local app only (reading included), to read, save and copy the compose file of a compose resource (always the path saved in it, never one from the page) and a Dockerfile (a regular file named like one, its real name too, up to 512 KB). A save is atomic (a temporary file in the same folder, then a rename: the original survives a failed write) and carries the etag read with the file, so a file changed on disk since is a 409 instead of being overwritten. A copy goes next to the original and never replaces a file without `overwrite`; a compose copy can become the resource's file. Saving the compose file does not touch Docker: it answers whether `docker compose config` reads it (an invalid file is saved and marked) and whether services are running.
- **Edit or copy the compose file and a Dockerfile.** A compose resource has a **File** tab with its compose file in the code editor: **Save** (after a confirmation that names the file), **Save as copy** next to it (the resource can use the copy, on by default) and **Discard**. If the file changed on disk since it was opened you choose to reload it or overwrite it; if services are running, a notice offers **Create again**; a file Docker cannot read is saved and its error shown. In **Build from a Dockerfile**, **Edit** and **Save as copy** open the Dockerfile in the same editor, and a copy becomes the file to build; saving builds nothing. Windows line endings (`\r\n`) and the file's mode are kept when saving. Going to another resource from the list does not ask about unsaved edits. An existing container offers no file editing.
- **Additional networks and more options of `docker run`.** A container hive-am creates can be connected to **additional networks** besides its main one; they are connected and disconnected in place (`docker network connect / disconnect`, running or stopped, same container), never by creating it again. **More options of docker run** adds a fixed, checked list: labels, user, working folder, entrypoint and hostname; any other option in the settings (such as `privileged`) is refused instead of ignored. The settings of a container saved before give the same `hive-am.cfg` hash as before, so updating does not create any container again.
- **Create a managed copy of an existing container.** hive-am still never changes a container it did not create; **Create a managed copy** (in **More** and in its Settings) reads its `docker inspect` and opens the form of a new container hive-am creates, filled in with its image, ports, named volumes and folders, its own variables, networks, limits and options, and lists what could not be copied (anonymous volumes, random ports). The original is only read. New route, local app only: `GET /api/objects/:id/docker/managed-copy`.
- **Relations map of a Docker resource.** A new **Relations** tab (every Docker mode) maps the resource's neighbourhood only: its containers (for compose, those of its project), their image, the volumes and the folders of this machine they mount (shown as different kinds of node), their networks and the other containers that share one of those, at most 12 per shared node with *and N more*, while Docker's own networks only count their users. Choosing a node lights what it is joined to and shows its detail below, where **Inspect** (Summary and Raw JSON for hive-am's containers, the raw `docker inspect` for the rest) opens in the same panel; a container of a hive-am resource offers **Edit settings**. Read only, no search and no whole-machine view. `GET /api/docker/containers` now gives each container's `object`, `project` and `service`.

### Changed

- **Save and apply, with a confirmation before a container is created again.** In the Settings of a container hive-am creates, *Save and restart* becomes **Save and apply**, for a running or a stopped container. It first asks what would change: additional networks are applied in place without asking; anything else needs the container to be created again, and a confirmation lists each change and its kind, what is lost (files written inside, logs, restart count, id and IP), the anonymous volumes left behind unmounted and the commands that will run, with secrets hidden. Nothing in Docker changes until it is confirmed, and the server refuses an unconfirmed recreate. **Save** alone still never touches Docker. Containers created from now on carry the label `hive-am.networks=1`, and hive-am keeps their networks as configured: a network connected by hand is disconnected on the next start. New routes, local app only: `POST /api/objects/:id/docker/plan` and `POST /api/objects/:id/docker/apply`.
- **Inspect explains instead of failing.** A container hive-am has not created yet, an existing container Docker cannot find, a compose service with no container and Docker not installed or not running no longer show a bare error: Inspect shows what is configured and says why Docker has nothing. When the settings changed since hive-am created the container, it says the container will be created again on the next start.
- **`GET /api/objects/:id/inspect` changed shape.** It answers `{ exists, configured, ... }`: with `exists: true` the detail of `docker inspect` and `cfgStale`, with `exists: false` a `reason` (`not-created`, `not-found`, `no-service`, `no-docker`).

### Removed

- **App templates for Docker resources.** Creating a Docker resource no longer offers **From a template** (the ready-made Redis, PostgreSQL, MySQL and other services), so hive-am shows no predefined catalog of services or images and depends on no registry for one; the form opens in **Create a container**, and the other modes are unchanged. `GET /api/object-templates` and `POST /api/objects/from-template` are gone. A compose resource made from a template keeps working as before: its file stays in the data folder (`stacks/<name>/`) and is shown, started and edited (**File** tab) like any other compose file; nothing is moved or deleted.

## [1.11.0] - 2026-10-23

### Added

- **Cancel a delegated task.** A task sent by mistake or no longer needed can be taken back, queued or running. In **Recent delegations** (Colony and Home) each unfinished task has a **×** button: a queued one is cancelled at once and never starts, a running one asks first and is stopped. The orchestrator is told once, in the place where it delegated. Orchestrators get two new tools, `dispatch_cancel` (only for their own tasks; they get no extra message for a task they cancel) and `dispatch_list` (their tasks that have not finished). A cancelled task shows as **cancelled** with a grey dot, frees its place in the limit of 10, and what the worker already changed stays in the folder. Unfinished tasks now come first in the list and are never hidden by its limit. Stop on a worker still stops only its current turn and marks that delegation failed.

### Fixed

- **Lists follow the language at once.** Changing the language with the app open left some names in the old language until a reload: the **No colony** group in the chat's agent list and in **Resources**, and the colony hints in the agent form and the resource manager field. They now change right away.
- **Collapsing the agent list clears its search.** A search typed in the chat's agent list kept filtering the collapsed list, which has no search box, so agents and groups seemed to vanish and the group headings stayed disabled. Collapsing now clears the search, and expanding shows the full list with an empty box.
- **More of the interface follows the language.** The **Entrypoint**, **Gateway** and **Aliases** labels of a service's details, and the names screen readers hear for the method picker of a new HTTP request and for the sideways scroll bar of the diff view, were always in English; a request that failed in an HTTP file showed `error` in English too. They now come from the dictionaries. Empty cells and values show a plain hyphen instead of a long dash, and a service's empty lists (health log, variables, ports, mounts, networks) say **none**.

## [1.10.1] - 2026-10-23

### Fixed

- **Long prompts no longer cover the editor's footer.** In **Preview** and **Split**, a long system prompt was drawn over the word count and tips line under the editor. Each pane now scrolls on its own inside the editor and the footer stays visible below it.
- **`hive-am update` no longer cuts the install off after 2 minutes.** The install now has its own limit of 15 minutes (`HIVE_AM_INSTALL_TIMEOUT`, in seconds, `0` for none) and says beforehand that it can take a few minutes. When npm runs past the limit or is stopped by a signal, the message says so, warns the install may be incomplete and gives the command to run by hand, instead of `exit null` and a permissions hint; that hint now only shows when npm reports `EACCES` or `EPERM`.

## [1.10.0] - 2026-10-22

### Added

- **Cursor as a fourth provider.** Pick **Cursor** (`cursor-agent`) for an agent, chat with it and see its text, thinking and tool calls live; the conversation continues between messages (`--resume`) and after a restart, and is read back from Cursor's own transcripts (text and tool calls; Cursor does not store tool output, thinking or usage, which are only shown live). Models come from `cursor-agent --list-models`, and a new Cursor agent starts on `auto`, the only model a free plan runs; Cursor has no effort selector because the level is part of the model id. Agents with hive tools get them over MCP under every permission: hive-am adds a `hive` entry to the folder's `.cursor/mcp.json`, keeps your other servers there and hides the file from `git status`. Permissions are Cursor's own rules in a config folder per agent: **Read-only** writes nothing and runs no shell, **Edit files** edits the project but never `.git` or keys and runs no shell, **Full access** runs everything. With Cursor, **Edit files** cannot stop the file tool from writing outside the agent's folder. It needs `cursor-agent` installed and signed in (`cursor-agent login`).

## [1.9.1] - 2026-10-21

### Changed

- **Diff comments are drawn as a card in the chat.** The message sent from the Changes tab shows a heading with the count and, per comment, the `path:line` (with its marks), your text and the quoted code in a monospaced block with added and removed lines colored. What the agent receives is unchanged, and any other message stays plain text.

### Fixed

- **OpenCode received every message twice.** The `--` added before the prompt in 1.9.0 made OpenCode 2.x pass it on twice, so the model saw each message duplicated (the instructions too on the first turn) and the chat showed both copies. The prompt now goes last with no `--`, and a message that begins with a dash gets a space in front. Conversations already stored with a duplicate are shown once.

## [1.9.0] - 2026-10-21

### Added

- **Unread notices and the Activity panel.** When an agent finishes a reply while you are not looking at its chat, it leaves a notice: a green dot on its avatar (red when it needs attention) in the chat's side list and on the Colony map, a badge on the new **Activity** button at the bottom of the menu (right above **Terminal**, green or red, `99+` from 100) and the count in the tab title (`(3) hive-am`). The Activity panel lists the unread notices (colony, result, how long ago and an excerpt of the reply) with **Mark all as read** and a **×** per row, and a **Now** section with the agents working and the orchestrators waiting for a delegation. Opening the agent's chat with the tab visible clears its notice. One notice per agent, kept in this browser (`hive-am.unread`, with excerpts of up to 140 characters) and shared between tabs; older than 7 days or of deleted agents, they go. Optional browser notifications (off by default, permission asked only when switched on) fire while the tab is in the background. A worker that finishes a delegation fine leaves no notice; a failed one does. Only turns that end while a hive-am tab is open are noticed.
- **What each agent is doing, in the chat's side list.** The line under an agent's name now says whom an orchestrator is waiting for ("Delegated to Reviewer: check the diff", "(queued)" while it has not started; "Delegated 3 tasks: Reviewer, Tester, Docs"), what it is doing live, "Finished: …" with the start of an unread reply, or "Needs attention". Colony headings show how many agents have something unread, folded or not, and the collapsed list carries the same dots, with the state in each avatar's accessible name.
- **Command palette and keyboard shortcuts.** **Jump to…** at the top of the menu, or **Ctrl K** (**⌘ K** on a Mac) from anywhere, opens a palette that lists the unread agents, every agent (working first, then your last chat), the screens and actions (show activity, jump to the latest unread, mark all as read, fold the menu, theme, language, terminal, shortcuts). It filters by name, colony, description, provider and model, ignoring capitals and accents. New shortcuts: **Ctrl B** folds the menu, **Ctrl .** opens the latest unread agent and **?** lists every shortcut. On a Mac only **⌘** counts. They keep away from terminals and the Markdown, code and query editors, which keep their own keys, and from text fields for **?**.
- **Comment on diff lines and send them to the agent.** In the Changes tab, in the Unified diff of the current changes, click a line number (drag or Shift+click for several lines, or use the keyboard: arrows, Shift, C) to write a comment in a small editor under the lines. Comments pile up per agent across files, marked in the margin with a bubble, and a bar at the bottom counts them, lists them (**Review**, with the exact message and a copy button) and sends them all as one chat message ("3 comments on your changes:", each as `path:line: comment` with up to three quoted lines of code), queued if the agent is working. They are deleted only once the server accepted the message. When the agent edits the file a comment follows its lines, or is marked **Outdated** and still sent with the code you saw. Up to 25 comments of 1000 characters per agent, kept in this browser (`hive-am.diffc.<agentId>`, 30 days). The Changes tab shows how many are pending.
- **Home page.** `/` is now **Home**: a search button that opens the command palette and a **Keyboard shortcuts** button, a row with what is happening now (agents working, unread notices, delegations in progress, connections with an error; only what is not zero), the ten screens as cards in three groups (Work; Operate; Library and history) with the numbers hive-am already has, and the three latest delegations with **View all** (the Colony screen keeps six). It fits a 1366x768 window with data. With no agents it offers to create one; if loading fails, the cards still open their screens. The hive-am logo and the new **Home** menu entry lead there.
- **More ways to reach every screen.** With nothing typed, the command palette lists **More sections** (Relations, Connections, Agent types, Skills, Sessions) before the first five agents. Screens are also found by English and Spanish words ("telegram", "slack", "history", "sesiones", "templates"…), the matching word shown next to the name, and every row carries the screen's menu icon. Relations, Connections, Agent types, Skills and Sessions show a **‹ Home** link above their title.
- **Keyboard shortcuts in sight.** Besides **?** and the palette action, the shortcuts sheet opens from a keyboard icon next to **EN** / **ES** at the top of the menu and from the **Keyboard shortcuts** button of Home.

### Changed

- **The colony map moves to `/colony`.** The map, its statistics and recent delegations are unchanged; **Back to the colony** in an agent or a resource goes there. A bookmark to `/` now opens Home, one click away from the map.
- **A shorter menu.** The menu keeps six entries (Home, Chat, Colony, Resources, Agents, Schedules) so it fits a 1366x768 window again. Relations, Connections, Agent types, Skills and Sessions move to Home and the palette, a line under the entries says so, and the Library and History labels go. The connection status reads **Connected** (the whole sentence as tooltip) and shares a row with the version, which no longer hides on short windows; the tagline under the name hides on windows up to 800 px tall. The manual's screenshots still show the old menu and will be retaken separately.
- **Denser, steadier side list.** Every row of the chat's agent list has the same height (about 72 px instead of 94): the provider and model stay on one line and a long model name is cut before the time. The live line is drawn in the text color in bold (4.5:1 or more in both themes) instead of a honey tint that was too faint, and rows are never reordered by state.
- **The bottom of the main menu stays in sight.** Activity, Terminal, the connection indicator and the theme button are pinned to the bottom of the menu while the entries scroll under them. On narrow screens Activity sticks to the right end of the top bar. **Colony** names what its number counts (`2 working`) also when the menu is open. The honey dot of a working agent has a dark outline so it stands out against the menu.

## [1.8.0] - 2026-10-21

### Added

- **Version in the sidebar.** The installed hive-am version (`v1.7.0`) shows under **Switch theme** at the bottom of the main menu, also when it is folded to icons, with the full name as tooltip. It is hidden on narrow screens.
- **Publish to npm from a GitHub release.** Publishing a release on GitHub now builds and publishes that version to npm through GitHub Actions (`.github/workflows/npm-publish.yml`), with provenance. Pre-releases go out with the npm tag `next`. The tag must match the version in `package.json`, and a version already on npm is skipped.

## [1.7.0] - 2026-10-21

### Added

- **Compact chat view.** A **Normal / Compact** switch under the chat box, next to **Expand all tools**, is remembered in the browser for every agent's chat (Normal stays the default and unchanged). In Compact each reasoning block and tool call is a small pill with a grey icon on the agent's row, with a short label and the full command or path as tooltip; clicking it opens the usual detail (command and output with copy buttons, diffs) under the row, and several can be open at once. Earlier replies fold into one summary pill (`3 steps · 1 tool · 4.9s`) that shows their pills on click; failed steps and the summaries that hide them are tinted red with the failed count; a running tool keeps the honey border and live timer and is never folded; **Files changed** is a pill with the `+added −removed` totals that stays visible. **Expand all tools** also opens every pill and unfolds every summary. Opening a pill higher up no longer moves the view.

## [1.6.0] - 2026-10-20

### Added

- **Fold the main menu to icons.** A button next to the hive-am name folds the sidebar from 220 px to a 64 px column of icons, giving the chat and every other screen more room. Each icon keeps its name as a tooltip and for screen readers, counts stay as small badges and the EN/ES switch stays at hand. The choice is remembered and applied before the page paints, so a reload never flashes the wide menu. On narrow screens (under 760 px) the menu stays the top bar with its labels.
- **Fold the colony groups of the chat's agent list.** Each colony heading in the side list of the chat is now a button that folds or unfolds its group (mouse or keyboard), and the folded groups are remembered. A folded group still shows the agent you are on and a pulsing dot when one of its agents is working; while searching every group with a match is open. The collapsed list (avatars only) keeps the groups apart with a compact heading per colony (its initials in its color and the count, the full name on hover) that folds the same groups. Orchestrators come first in each group in both modes, the headings are larger and easier to read, and a hive with no agents says "No agents yet" instead of an empty search message.
- **Slack connections.** A connection can now link an agent to a Slack app, with everything Telegram does: DMs and channels, the allow list (Slack member and channel ids), files in and out, reactions (by Slack name) and the shared single conversation. It runs over **Socket Mode**, so no public URL is needed and hive-am can stay on a laptop; the socket is refreshed and reconnected on its own, and a wrong token says which one. The agent answers **in a thread opened on the message** and keeps answering there; scheduled messages, reminders and the `wake_when_done` notice go to the channel. Replies are sent as `mrkdwn`. The connection form has a working platform selector, the two tokens and Slack's own words; the manual explains how to create the app. Tested against a fake Slack (`sim-slack.ts`).
- **`/help` and `/id` commands, and `/clear` and `/reset` as other names for `/new`**, on Telegram and Slack alike. `/id` answers the sender's id and the chat's, so an admin can add them. On Slack they come as slash commands (`/hive status`, `/hive-status` or `/status`).
- **Limit who can talk inside an authorized group or channel.** Each allowed Telegram group or Slack channel now has a mode in the connection form: **Everyone in it** (the default, and what every saved chat keeps, with no migration) or **Only these people**, with its own list of person ids (Telegram user ids, Slack member ids `U…` or `W…`). In a restricted chat only those people can talk, in every topic and thread of it; a member is an admin (`/new`) only if they are also on the connection's people list with **Admin**. Anyone else is ignored, and if they call the agent they are told that the chat only admits its list, with their id and the chat's. With "Listens and chimes in" their messages do not reach the agent even as context. DMs are unchanged. The server refuses an unknown mode, more than 50 members per chat and ids that do not look like the platform's. Tested in `test-chat-access.ts` (no model).
- **Delegate in the background.** `dispatch` now returns at once with a task id by default (`background` is true unless you pass `background: false` to wait for the answer), the orchestrator can keep answering the person or delegate to other subagents, and when the subagent finishes the orchestrator receives a message with the task id, the subagent and the result, in the place where it was asked (its web conversation, or the same Telegram or Slack thread). The new `dispatch_status` tool reads the state of a task (queued, running, done, failed or interrupted) and its result, and can wait up to 60 seconds for the end. The result lives in hive-am, not in the call: it is announced exactly once, even across a restart; a task left running by a restart is marked interrupted and its orchestrator is told to check the work and send it again; pruning keeps a result nobody has had yet. An orchestrator can have up to 10 unfinished background tasks. The orchestrator's instructions tell it to wait with `background: false` only for a very short task whose answer it needs right now. Tested in `test-dispatch-background.ts` (no model).

### Changed

- **The agent and agent-type forms are one component.** The types screen now renders the agent form (`AgentForm`) in type mode instead of its own copy of the fields, so a new agent field is written once. Nothing visible changes, and saving a type sends only the fields a type stores.
- **The connection's people list is for direct messages, and each authorized group follows its own rule.** In the form it is now **People (direct messages)**, apart from **Groups** and **Allowed groups** (**Allowed channels** on Slack), each with its own help. The people list still talks in DMs and in groups that are not listed, but no longer opens a group limited to **Only these people**: only that group's members get in, and an empty member list admits nobody. If you already limited a group and someone on the people list talked there, add them to the group's list too. Rows wrap in a narrow drawer.
- **Someone without access is told at every message aimed at the agent**, not only the first time, so the bot no longer looks dead. To keep a stranger from flooding a chat, it sends at most 5 notices per person and chat and 20 per chat in a minute, then stays silent. The notice of a limited chat now only points to the chat's members ("channel" on Slack).

### Fixed

- **Picking an agent in the chat's side list no longer sends the list back to the top.** The whole agent page was remounted for each agent, list included, so after scrolling down and choosing an agent the list jumped to the start and the chosen agent went out of view. The list now stays mounted (it keeps its scroll and its search text) while the chat still resets its draft, tab and viewed session, and opening or reloading an agent further down scrolls the list just enough to show it.
- **A long answer from a delegated task, a wake-up or a schedule is no longer refused in a chat.** These notices went through the 8000 character limit of incoming messages, so a subagent's answer longer than that came back as "Message too long." and never reached the orchestrator in its Telegram or Slack thread (it stayed readable with `dispatch_status`). The limit now applies only to what people write.
- **A delegation longer than five minutes no longer fails with `fetch failed` and loses the answer.** The synchronous `dispatch` held one HTTP request until the subagent finished, and Node's `fetch` gives up after 300 seconds without an answer. It now starts the task and waits with short `dispatch_status` calls (25 seconds each), so it returns the subagent's answer however long it takes. The orchestrator's own CLI is still cut after 10 minutes of silence while it waits on a tool, which is why `dispatch` goes in the background by default. The Recent delegations list shows a task waiting behind a busy subagent as queued (it used to look failed), and its status on hover.

## [1.5.0] - 2026-10-19

### Added

- **Reasoning effort per agent**, in the agent form (and in agent types), right under the model, and used by **every** turn: web chat, channels, schedules, wake-ups and delegations (before, only a Telegram or Slack connection could set it). The field offers only what the provider and model take: `low`, `medium`, `high`, `xhigh` and `max` for Claude Code and Kiro (the last two could not be chosen anywhere before), and for OpenCode the variants the selected model really has, read from its catalog. Changing the provider or the model clears a level that no longer applies, and an agent left at **Default** keeps behaving as before. A connection's effort is now an override of the agent's, takes the same five levels, and an OpenCode level name becomes the variant the model has for it, so the old warning about models without that variant is gone.
- **Clone an agent**, from its card on the Colony map or the footer of its settings. A clone is a separate agent with the same configuration (prompt, skills, permissions, model, folder and, for an orchestrator, its team) that **runs in parallel** with the original, so two conversations can happen at the same time, and that **shares its notebook**: one notebook, several readers, each note saying which agent wrote it. It does not bring the connections, schedules, wake-ups or resource management of the original. A clone always shows which agent it was cloned from, with a tag on its hexagon in the Colony map, in the Agents list, in the chat header and the list beside it and in the Relations screen, and the original shows how many clones it has. A notebook is now an object of its own: deleting an agent keeps it for the others that share it (and it goes with the last one), **Clear all** says it empties it for everybody, and **Separate** gives an agent its own copy. Existing notebooks are moved without losing a row.
- **Database management** skill: an agent can use a database resource through twenty `object_db_*` tools: look at the structure (`schema`, `columns`, `describe`, `search`, `ddl`, `sample`, `explain`), run SQL (`query`, and `exec` for several statements in one transaction), keep saved queries and read the history, export a result to a file in its own folder, look at sessions and cancel one, and, with Full access, change how a resource connects, create one and delete one. What an agent may do follows its effective permission (read-only reads, Edit files also writes, `DROP` and `TRUNCATE` need Full access) and the read-only setting of the resource does not bind it. Passwords can be set but never read back: they never appear in an answer, the history, the log or a chat reply. Choosing an agent as the manager of a database gives it the skill. Tried against MariaDB, PostgreSQL, SQL Server and SQLite.
- The launcher can run hive-am in the background and manage it: `hive-am start --background` (detached, with its output in `run/hive-am.log` in the data folder), `hive-am status`, `hive-am logs [-f] [-n N]`, `hive-am stop` and `hive-am restart`. A second start refuses and names the run that is already there, and a record whose process is gone or was reused by another one is reported as stale and never signalled. Plain `hive-am` behaves as before.
- Every run of the launcher opens with a welcome that shows the version, the addresses and where the data and the log are. `hive-am version` prints the version, and `hive-am status` shows the version of the run.
- `hive-am update` looks for a newer version on npm and installs it (`--check` only reports, `--restart` also restarts a run in the background), so updating no longer needs `npm install -g` by hand. It only installs when hive-am was installed globally with npm.

### Changed

- What hive-am keeps of its own record no longer grows for ever. Every six hours (and at start) it forgets: the messages of a channel conversation past the newest 500 once they are 30 days old, the delegations past the newest 200, the delegated conversations of an agent past the newest 50 once they have not been used for 90 days, and the conversations in the list that the CLI no longer has once they have not been used for 90 days (never an agent's current one). The record of a received file is emptied together with the file, so an agent is no longer handed a path that was deleted. The conversations themselves, in each CLI, are never touched.
- Settings → Sessions of an agent, and the header of the Sessions screen, show the full session id, with a button to copy it.

### Fixed

- The server took the full 5 seconds to shut down and left its database unclosed, because it waited for its HTTP server to finish before dropping the WebSocket connections that were holding it open. It now drops them first and shuts down in a fraction of a second, with the write-ahead log merged.
- Changes explorer: coming back to the tab now opens the file you were reading, with the folders that lead to it open, and the tab (History, Tags, Compare or Stashes) with what it had selected. Before, a folder with changes always replaced the remembered file with the first changed one, and in a clean folder of more than 40 files the file came back with every folder closed.
- Chat: the **Jump to latest** button is no longer offered when there is nothing to scroll, and it appears for any scroll up with content out of view (a 25 px scroll up used to leave the last line cut with no button, and a streaming reply pulled the view back down). A taller draft or a resized window keeps the last message in view when you had not scrolled away.
- OpenCode: changing an agent's permission did not apply to its existing conversation, so an agent switched to Full access kept saying it had no shell. The chat now warns that the permission changed after the conversation started and offers **Apply now**, which starts a new conversation (the current one stays in Sessions). Conversations recorded before this change are not detected.
- A turn whose tool stops answering no longer holds the agent's queue forever: after 10 minutes of silence it is stopped, reported as failed, and the messages behind it run. A failure while a turn starts is now reported as that turn's error instead of losing the message.
- A message that begins with a dash (`- something`, a bullet list, `--word`) is no longer read as an option by OpenCode and Kiro, which ended the turn with no answer or an error. The prompt now goes after `--`.
- A turn that produces no events is reported as a failure, with the first line the tool printed, instead of passing as an empty answer.

## [1.4.0] - 2026-10-15

### Added

- **Chat** item in the side rail, above Colony. It opens the last conversation you had open (or the first agent if that one no longer exists). With no agents yet, it shows an empty state with a button to create the first one.
- **Resources strip** above each chat, folded by default. Closed, it is one line that counts the resources running, stopped or failing (failures in red). Open, it shows a card per resource with start or stop, restart and a link to its own screen. It shows the agent's resources and those of its colony, with a switch to see all of them; the choice and whether it is open are remembered.
- The README now has screenshots of the colony, chat, resources, clusters, changes explorer and HTTP requests.

### Changed

- Servers: **Keeping it healthy** is split into **If it goes down** (restart policy and maximum restarts) and **Health check** (kind, target and restart when unhealthy). The check timing (every, wait, failures in a row) and the stop and log settings are folded, and the defaults are visible.
- Servers: a restart waits for the port to be free before starting again, so a stop command that does not really stop the service is reported instead of leaving a failed start behind.
- Servers: the first health check comes one interval after a start instead of right away.

### Fixed

- Entering a chat no longer flashes the default layout first: saved choices (the agent list collapsed, the resources strip open) apply before the first paint, the side panel only animates when you toggle it, and the conversation fades in when its history arrives.

## [1.3.0] - 2026-10-14

### Added

- Claude agents can drive your Chrome through the Claude in Chrome extension. Turn on **Browser (Chrome)** in the agent's settings (it is off by default and adds nothing to the prompt). The chat shows each browser action (open page, read, click, run script) with its own icon and label. Chrome and the extension must be open on the machine where hive-am runs.
- Kiro: agents get an instruction to fully detach long-running processes (`setsid nohup … > log 2>&1 < /dev/null &`) so the shell tool returns at once and the turn and chat keep going, instead of waiting for the command and everything it started to finish.

### Fixed

- Claude: after **/compact** the chat no longer shows the CLI's summary as if you had written it; a "Conversation compacted" divider with the size before and after appears instead.
- Claude: the context percentage drops after a compact, using the size the CLI reports, instead of keeping the old value until the next reply.
- Context gauge: it uses each model's real window instead of a fixed 200k, so a 1M model no longer shows 100% at 200k tokens. The window is learned from the CLIs and kept in `context-windows.json`: Claude reports it in every turn, Kiro lists it with its models and OpenCode has it in its model catalog (read once an hour with a short-lived server when a model is unknown). When no window is known the chat shows tokens instead of a made-up percentage. The gauge also counts the last reply, ignores synthetic entries (errors) that used to reset it, and its tooltip shows tokens used and window.

## [1.2.2] - 2026-10-13

### Fixed

- OpenCode 1.x: the conversation is now read from its `message` and `part` tables, so the history no longer empties after sending a message.

## [1.2.1] - 2026-10-13

### Added

- OpenCode 2.x: when a turn fails (for example a full conversation) the error offers **Compact conversation**. Other versions only suggest starting a new conversation.
- Terminals: selecting text copies it, and Ctrl+Shift+C copies too (Ctrl+C only copies while text is selected).

### Fixed

- Minimizing the terminal panel no longer breaks the scroll of a full screen program (OpenCode, Claude Code): the terminals stay mounted, and the server remembers the screen and mouse modes a program switched on so a reload restores them.
- A turn that failed (conversation full, provider blocked, timeout) no longer looks like it is still running: the timer stops, "Stop" goes away and the composer sends normally. The error now says what to do.
- OpenCode failures now show their real reason ("Go usage limit exceeded", insufficient funds, blocked response) instead of "opencode exited with code 1".
- OpenCode 1.x works again: the flags `opencode run` accepts are read from its help and unsupported ones (`--standalone`, `--server`) are not passed.
- A new conversation no longer shows "Show earlier messages" with the count of the previous one.
- The tokens per turn chart in the stats panel was drawn downwards.

## [1.2.0] - 2026-10-13

### Added

- **User manual** in English and Spanish (`docs/manual`): fourteen chapters per language, from the first steps to resources, the git explorer, terminals, permissions and troubleshooting, with screenshots of every screen. The README links it.
- Interface accessibility: **dialogs and drawers** share one mechanism (the rest of the page is inert while one is open, only the topmost reacts to Esc, focus is trapped and given back, `data-autofocus` picks the first control), **tabs** have ARIA roles and arrow keys, **toasts** announce errors as alerts, can be closed, pause under the pointer and never repeat, the chat is a `role="log"`, table rows that open something work with the keyboard, form labels are tied to their fields, and the contrast of muted and success text meets 4.5:1.
- Theme and language are applied **before the first paint** (no flash of the light theme with a saved dark one), and the theme button reports its state.
- Colony and agents: one **New** menu (agent, colony, resource), statistics that link to their lists, a *Recent* feed with links to the agent and the session that updates from the WebSocket, **arrow keys to move** colonies and free hexagons, a skeleton while loading and an **error banner with Retry** when the API does not answer (instead of an empty colony). The agent list keeps its search and filters and scrolls sideways on a phone.
- Chat and sessions: a **Jump to latest** button when you scroll away from the end (the chat follows the reply by itself until you scroll away yourself), an unsent **draft per agent** that survives switching agent or reloading, the agent's settings panel and tab in the URL (`?tab=`), and Sessions open from a link (`?session=`) and show the same blocks as the chat (tool calls and thinking included). Resources keep their open tab in the URL too.
- **Confirmations and unsaved-change guards**: recreating a resource, clearing an HTTP history, forgetting an HTTP session, switching skill, and closing a drawer or leaving the tab with changes not saved now ask first.
- **Schema versioning**: the database records its version (`PRAGMA user_version`) and applies idempotent migrations, each in a transaction, from one place (`db/migrations.ts`); a database from any earlier build opens without losing a row.
- A **request body limit**: 2 MiB for JSON and about 135 MB for chat attachments; above that the answer is 413 and the connection is closed. Invalid bodies (not an object) and malformed URLs answer 400.
- **Orderly shutdown**: Ctrl+C or a service stop closes the server, the WebSockets, the terminals, the channel connections and the database (5 s at most); a taken port gives a clear message. Servers and containers kept as resources keep running.
- Settings that can be changed with environment variables: `HIVE_AM_KILL_GRACE_MS` (grace before a CLI is killed), `HIVE_AM_TELEGRAM_TIMEOUT_MS` and `HIVE_AM_WAKE_RETRY_MS`.
- New test scripts that need no model: migrations, runtime recovery, shared provider code, Telegram timeouts, connection lifecycle and the HTTP core (21 `test-*.ts` in all).
- Connections: agents can **react to messages** with an emoji (`channel_react`) instead of writing, only with the emoji the platform allows (on Telegram its fixed list; the tool lists the valid ones when one is refused). The "Chat channels" skill explains when to react and which emoji to use; existing libraries get the section added once.
- Agents, types and connections: the **model** field is now a selector: it shows the model in use (or "CLI default"), opens a searchable list of what the CLI offers and still accepts any model id typed by hand.
- Chat: **send files and pictures to an agent**: paste a picture or a copied file (Ctrl+V, ⌘V on a Mac), drop files on the text box or use the clip. Pictures show as previews and appear as thumbnails in the conversation; other files show as a chip that downloads. Up to 5 per message, 20 MB each, saved in the agent's inbox (with a note of where, so the agent opens them with its file tools); a picture is recognised by its bytes, anything else keeps its name and is never run.
- Colony map: **drag** a colony (by its name) or a free agent / resource to place it where you want (kept in this browser, with a button to put everything back), and **zoom** (− / +, Ctrl/⌘ + wheel).
- Database resources: **driver properties** (a table of the options the Node driver of the engine really takes — `charset`, `application_name`, `search_path`, `appName`, `instanceName`, `foreign_keys`, `timeout`… — each with its description in English and Spanish and the right control, and none that could override what hive-am decides), **SSL files** (CA, client certificate and key) with a clear error when one is missing, and a **connection URL** that fills the form (`postgresql://…?sslmode=require`, `mysql://`, `mssql://`, `sqlite:///`). The creation drawer is redesigned: engine tiles, URL, connection with its test, safety and an *Advanced* section; the name can stay empty. `GET /api/object-db/props`.
- **Database resources** (MySQL / MariaDB, PostgreSQL, SQLite and SQL Server): create one with a connection that can be tested before saving (the password stays on the server), see its state (version and latency), write and run queries in an editor with the file explorer's themes (Ctrl/⌘+Enter, a selection runs alone), browse databases, tables, views and columns, copy or download a result as CSV/JSON, save queries and keep a history. A result is cut at 1000 rows without reading the rest, a slow query is stopped (SQLite runs in a process of its own that is killed at the timeout), and by default only reads are accepted — checked in the text and, where the engine allows it, by the connection itself. It has its own card on the colony map, settings and tests (`scripts/test-object-database.ts`, with real servers). Needs `mysql2`, `pg`, `pg-cursor` and `mssql`. The SQL editor **suggests** tables, schemas, columns (by table or alias) and keywords and has a **Format** button (Alt+Shift+F); picking a query from the History or the saved ones **adds** it at the end of the editor instead of replacing what was written; saved queries can be renamed, replaced and deleted from the History tab; password fields have an **eye** to show what is typed.
- Colony map: clicking an agent or a resource opens a card beside its hex with its details and actions (open chat, settings, change colony, delete; for resources start/stop/restart, terminal, logs, who looks after it, *Create manager agent* / *Add manager agent*). It follows the hex when the canvas scrolls, closes with Esc, the X or a click outside, and becomes a sheet at the bottom on narrow screens. The links of orchestrators, clusters and managers (agent ↔ resource) are drawn only for what is under the cursor or selected, and tags on the hexagons say who is connected (⚙ the manager of a resource, ⚙ N what an agent looks after).
- Docker logs are read from the end of the file (25 ms on a 200 MB log) and the containers hive-am creates get a default log limit (10 MB x 3). The server settings explain that restarts and health checks only work while hive-am runs.
- App templates for Docker resources: when creating one, **From a template** offers Redis, Valkey, PostgreSQL, MariaDB, MySQL, MongoDB, RabbitMQ, MinIO, Nginx, Mailpit and Adminer; you fill a few values (version, ports, user, password — each password starts random) and hive-am writes the compose file under its data folder (`stacks/`) and creates the resource (it is not started: the first run downloads the images). Values are checked before anything is written. API: `GET /api/object-templates`, `POST /api/objects/from-template`.
- Per service of a compose project (and for a container): **Inspect** (how it runs, variables with secrets hidden until shown, ports, mounts, networks, health checks), a **shell** inside it, **create again** (`--force-recreate`) and **build again** (`--build`); and **create again** / **build again** for the whole Docker resource. API: `GET /api/objects/:id/inspect?service=`, `POST /api/objects/:id/service` with `recreate` / `rebuild`, `POST /api/objects/:id/action` with `recreate` / `rebuild`, and terminals take a `service`.
- Compose projects and clusters in the style of Docker Desktop: a compose resource lists its services with state, image, ports that open in the browser, CPU and memory, and start / stop / restart / logs for each service on its own (`POST /api/objects/:id/service`); a cluster shows its members as a tree (state, what each runs, CPU and memory, the services of a compose member under it) with the same actions and the start order.
- The `.http` file editor of the HTTP runner is the code explorer’s editor: syntax highlighting for `.http` / `.rest` files (also in the explorer), line numbers, the same themes (Hive, GitLab, Solarized, Monokai, Dracula), visible whitespace and tab width, and the theme picker next to the editor (one setting for both places). The suggestions keep working on top of it.
- Run an HTTP file with data: a CSV (names in the first line) or a JSON array of objects; the file runs once per row with the columns as variables for that row, and a table shows how each request went in each row (up to 200 rows; the values are forgotten at the end).
- HTTP answers can be filtered (text, or a JSONPath such as `$.items[*].id`, `$..id`, `$.a[?(@.price > 10)]`), and the requests of a file (or all of them) can be exported as Markdown documentation (with an example answer taken from the history) or as a Postman v2.1 collection. API: `GET /api/objects/:id/http/docs?format=markdown|postman&file=`.
- HTTP requests without code: an **Authentication** tab (Bearer, Basic, API key; for one request or all of a file) writes the header the request needs, and **Checks** in the Tests tab (status, time, header, JSON value, text) are saved in the file as a response handler and reported on each run. Handlers can read `response.time` and `response.text`.
- HTTP history that lasts: the last 100 runs of each HTTP resource are kept on disk (request, answer, tests), so they survive a restart; and **compare** any run with the previous one of the same request, or with another, as status, time, size, changed headers and a line diff of the answer. API: `GET|DELETE /api/objects/:id/http/history`.
- Suggestions while editing a `.http` file: variables inside `{{ }}` (with their value), answers of named requests and generated values, methods at the start of a request, header names and the values of Content-Type / Accept, and `# @name`. Ctrl+Space opens them, arrows and Enter or Tab accept.
- New HTTP requests from the screen: a **+** next to the environment opens a form (file, name, method, URL, headers, body) or takes a pasted **cURL** command, and adds the request to an existing `.http` file or to a new one (`POST /api/objects/:id/http/file` creates files, never over an existing one). `Authorization: Basic user password` is sent encoded.
- HTTP requests can be copied as cURL, wget, HTTPie, PowerShell, JavaScript (fetch), Node (axios), Python, Go, PHP, Java, C#, Ruby, Rust or a raw HTTP message, with the values in effect now (what has no value stays as `{{name}}`; credential headers can be hidden). API: `GET /api/objects/:id/http/export`.
- HTTP **History** tab (replaces the Session panel): every run (request, status, time, tests, answer as a tree), plus the values and remembered answers the session keeps, with the option to set or forget them.
- HTTP runner that shows real values: a **Variables** tab per file and per request (current value, where it comes from — session, `@` in the file, env file, hive-am, answer of another request, generated, missing —, what it hides, and how many times it is used), the request **as it will be sent** (secrets masked, missing values marked), the `.http` file as text with a ▶ per request and `{{variables}}` that show their value on hover (with editing and saving), JSON answers as a foldable tree that copies references (`{{login.response.body.$.token}}`), and remembered answers in the Session panel with their data. A value can be set for the session from any of them. The selected environment (env files, then hive-am's) wins over an `@name` line of the file; the value of the session wins over everything.
- Chaining HTTP requests: response handlers (`> {% … %}`) keep values for the next requests (`client.global.set`) and check the answer (`client.test` / `client.assert`), requests with a name can be used by the next ones (`{{login.response.body.token}}`), and a session per HTTP resource (values and answers, visible and editable) lasts until hive-am stops. Handlers run in a small safe interpreter, not as JavaScript: no `require`, `process`, loops or prototypes. The runner shows tests, console, what was kept, a request that needs another one's answer offers to run it first, and running a file can stop at the first failure.
- Suggestions in the resource forms: images and containers from Docker (read-only), the services of a compose file as chips to pick (and a project name from the folder), and, for HTTP variables, the names the requests use (with a panel that shows which ones still have no value).
- Resources screen: **Resources** in the rail opens a screen like an agent's, with a collapsible list at the left and, for each resource, tabs: Summary (state, uptime, CPU and memory with history, Docker network and disk, details, latest output), Logs on a whole screen (search, only matches, follow, wrap, text size, pause, copy, download, error and warning colours, per-member colours for clusters) and Settings in place (unsaved-changes bar, save and restart, delete). The Colony map links to it.
- HTTP requests as a screen: pick the `.http` file you want, see its requests, run one or the whole file; and **Variables** of its own per environment (for when there is no env file; env files win), with **secrets** that are hidden once saved and never returned by the API (stored unencrypted on this machine).
- Keeping servers healthy: restart after a failure or always, with a growing wait and a limit (then it says it gave up); health checks (HTTP, port, command) that mark it unhealthy and can restart it; stop timeout; log rotation while it runs. Docker containers: memory, CPU, network, log size and stop timeout (the container is created again when one of them changes).
- Terminals: a bottom panel (Ctrl+`) with real shells (a pty each, kept by the server, replayed when a page attaches) and the logs of resources in tabs; from an agent, a server resource or a container. Only this machine can reach them (loopback host and origin), `HIVE_AM_TERMINALS=0` turns them off, `node-pty` is an optional dependency.
- HTTP-requests resources: a folder of `.http` / `.rest` files with environments (`http-client.env.json` and the private one), file and generated variables, bodies from a file and a runner to send the requests and read the answers; nothing is sent while a variable is missing, and credentials are hidden in the echoed request.
- Cluster resources: group servers and containers of a colony to start them in order, stop them in reverse, see one state and read their logs together with the name of each member; a table of members with one-by-one actions and a start order you can change.
- Agents that look after resources: the "Colony resources" skill gives an agent `object_list`, `object_logs` and `object_action` (start, stop, restart) for the servers, containers and clusters it looks after; read-only agents cannot act, an agent cannot create or change resources, and the log says who asked. A resource has **one manager agent**, chosen by searching: in the resource's form (creating and editing), from its card on the colony map (*Create manager agent* / *Add manager agent*) and from the agent's form (*Resources it looks after*, which takes several). With a manager only that agent looks after it (any colony); with none, the agents of its colony that have the skill do. An agent without the skill gets it when chosen.
- Colony resources: servers (a command hive-am keeps running, with its own process group and log file, found again after a restart) and Docker (a container hive-am creates, a compose project, or an existing container that is never removed) as hexagons on the Colony map, with state, start / stop / restart and live logs. API under `/api/objects`; changes only from the local app.
- Git explorer: a Compare tab (two branches, tags or commits: files, commits in between and diffs, pictures before and after), history search by message, author or content, by branch or tag, and by hash; history of a single file; "View at…" to read a file as it was at any ref; search inside the files; creating a branch from a tag (without switching) and deleting local branches; `/` and `Alt+1…5` shortcuts and the last open file remembered per agent.
- Tags in the git explorer: a Tags tab lists the repository's tags; each one can be browsed read-only (its files as they were at that tag, with Markdown preview, and the changes of its commit). The working folder is never touched.

### Changed

- Agent settings: the panel of an agent is now a **drawer over the page** (dimmed background, Escape and focus handled like the New agent and New colony panels) instead of a fixed side panel that covered the header and the message box of the chat. It opens with the Settings button or with `?tab=config|notebook|sessions` in the address, closing it with unsaved changes asks first, and reading or resuming a session closes it so the chat is in view.
- Markdown (chat, sessions, skill preview, changes preview): headings with a visible hierarchy, quotes with a bar, tables that scroll instead of overflowing, tidier lists and task lists.
- **Code structure, same behaviour**: `api.ts` is now a small facade over `http/` (router, errors, one local-only guard, body reading, validation and one file of routes per domain) and `services/` (agents, colonies, connections, notebook, schedules, providers); domain errors share one base (`DomainError`) that maps to a status in a single place, so a refused action is a 400 on every route; providers and history readers are registered behind an interface and share their JSON-line, text and process helpers; the database caches its prepared statements and creating or updating an agent, a type or a colony is one transaction. Routes and responses are the same. Pinning Origin/Host on every route is still pending (a `TODO(security)` in `api.ts`).
- **Frontend building blocks**: dialogs, confirmations, tabs, empty states, banners, search boxes, checkbox rows and the workspace header (whose secondary actions fold into a menu when it is narrow) are shared components; the interface keeps its state in narrow store hooks (a streamed token no longer re-renders the navigation or the colony), and polling, saved preferences, unsaved-change guards, drag-resizable widths and URL state are hooks. Styles use tokens for layers, font sizes and meaning colours, and there is one dark block instead of two.
- The HTTP and database resource screens are split into smaller parts (the HTTP runner keeps its state in one hook and each pane is its own component) and share one list-and-detail layout.
- The git explorer is split into smaller parts (tabs, file tree, viewer, preview, history, branches, commit and discard confirmations), and its file tree supports the keyboard and screen readers.
- The path picker shows loading and errors, and dates and times follow the app's language.
- The two example skills `concise-reports` and `careful-reviewer` are no longer created, and are removed on start where they are still as they were made.
- One path picker for every folder or file field (agent, colony and server folders, the compose file, Docker volumes), including a file mode.
- Your messages in the web chat (and in Sessions) are no longer inverted bubbles: light with a thin border in the light theme and dark in the dark theme.
- Tooltips: every `title` in the interface now shows a styled tooltip (after a short pause, or on keyboard focus) instead of the browser's own, in both themes. Icon-only elements keep the text as their accessible name.
- Git explorer, less crowded: one toolbar row (Fetch, Pull and Push are icons with a tooltip and their counts), icon tabs where only the open one shows its name, a single filter row (name/content toggle and a "changes only" button) and a two-row file header with the secondary actions as icons.
- Sessions screen: a sidebar like the Skills one, a transcript that opens on its latest 100 messages (with a button for earlier ones) and long messages folded behind "show all".
- The sessions list no longer reads every conversation to answer: sizes and costs are cached by conversation fingerprint and filled in the background, so the list appears at once even with very long sessions.
- Thinner scrollbars with no track, tinted with the theme colour and darker while hovered, in light and dark themes.
- The test scripts refuse to run against the real data folder: `HIVE_AM_HOME` must point to a temporary one.

### Fixed

- Pressing Esc in a confirmation opened over a panel (deleting a colony, a connection or a type) also closed the panel and lost what you were editing, and the panel was not dimmed behind the confirmation. Only the topmost layer reacts to Esc now.
- Schedules: the list stops refreshing while the tab is hidden, a server that does not answer shows one notice instead of one every 10 seconds, and opening the history of a schedule no longer reloads it on every refresh.
- Skills: **Discard** on a skill that already existed did nothing; it now brings back the saved text.
- An agent no longer stays "running" when the preparation of its turn fails.
- A wake-up whose delivery failed no longer stays orphaned: it is retried 12 times and then dropped.
- Starting the same connection twice no longer leaves an adapter polling with no owner.
- Telegram calls, uploads and downloads have a timeout, so a half-open connection no longer hangs a conversation.
- A CLI that ignores the stop request is killed after a grace period, and a Docker command killed by a signal or by its output limit counts as a failure.
- Deleting a skill or a type that fails now shows an error, and a failed API load shows a retry instead of empty lists.
- The WebSocket uses `wss:` when the page is https and ignores a malformed frame.

## [1.1.0] - 2026-10-10

### Added

- Markdown preview in the file explorer: `.md` files open rendered, with a Preview tab next to the source (File) and the diff.
- Chat channels skill: how an agent behaves in Telegram and Slack (answering, files, pictures, groups, keeping quiet, secrets). It is assigned automatically to agents answered through a connection and is editable.
- Secrets never leave through an external chat: a rule in the skill and a server-side filter on channel replies, captions and text files (known tokens, private keys, JWTs, connection strings, NAME=value assignments).
- Wake-ups skill with the wake_me tool: an agent can ask to be woken after some minutes, in the same chat thread or web conversation, instead of promising a notice it cannot send. The person who asked in a group is mentioned.
- wake_when_done: an agent starts a command in the background and is woken the moment its process ends or a marker file appears; hive-am sends an immediate notice and the agent reports the result.
- Recurring schedules (schedule_create, schedule_list, schedule_cancel) with cron expressions evaluated in a time zone (daylight saving handled), a 15-minute minimum interval, a per-agent limit, skipped-not-replayed missed runs and a run history.
- Schedules screen: lists recurring schedules, one-time wake-ups and pending process waits, with next run, last result and history; pause, resume and delete.
- Reasoning effort per connection (Claude and Kiro --effort, OpenCode model variant).
- Queued messages in the web chat are shown as queued instead of disappearing until the model reads them.
- Scripts: bench-latency, bench-burst and simulations/tests for secrets, wake-ups, schedules, process watching, cron, text formatting, group addressing and rate limits.

### Changed

- OpenCode agents answering an external chat use a long-lived opencode serve per agent (at most 2 alive, stopped after 5 idle minutes, cleaned up on exit): replies went from 6-9 s to 2-4 s and the first hive tool call no longer fails.
- Group chats: a name counts as a call only when it speaks to the agent (not as a noun inside a sentence), messages for another person are marked To: and only a verified correction or a danger is worth a reply, and unaddressed chatter wakes the agent at most 10 times per minute per thread (chatter_per_minute).
- Channel messages carry the current time (Now:), so agents no longer run date; pictures described by an image model are talked about naturally.

### Fixed

- Long conversations no longer freeze the browser: the chat loads the newest 60 messages with a "Show earlier" button, the history endpoint accepts `limit`, and parsed Claude transcripts are cached while the file is unchanged.
- Telegram forum topics: the implicit reply to the topic's first message is no longer read as a message aimed at someone else, so the agent is not left thinking people talk to another person.
- A long turn on group chatter that ends without `channel_reply` now gets one reminder, so a finished job is not lost as plain text nobody sees.
- The Telegram typing indicator is refreshed after the agent's own messages, no longer stops early when two turns overlap, logs failures and has a safety cap.
- An agent that ends a turn aimed at it without answering is reminded once to answer.
- Emoji such as the alarm clock are sent to Telegram with the emoji selector so they render.

## [1.0.0] - 2026-10-09

### Added

- Agent manager over Claude Code, OpenCode and Kiro, resuming each CLI's native session.
- Orchestrators and subagents: explicit delegation, with a new subagent session for every task.
- Colonies with optional inheritance of folder, permissions, skills and context; honeycomb map, agent types and relations canvas.
- Skills loaded always or on demand (per assignment), with seven skills included.
- Agent notebook: its own memory, readable and editable from the interface.
- Telegram connection: private chats, groups and topics, per-thread silence, files and images in both directions and an optional image model.
- Three permission levels (read-only, edit files and full access) enforced by the CLI itself in all three providers.
- Git changes explorer: tree, diffs, history, commit, pull, push, branches, conflicts, stashes, blame and discarding changes.
- Interface in English and Spanish, with light and dark themes.
- Complete documentation in English and Spanish.
- npm package with the `hive-am` command.

[Unreleased]: https://github.com/hughcbscrt/hive-am/compare/v1.20.1...HEAD
[1.20.1]: https://github.com/hughcbscrt/hive-am/compare/v1.20.0...v1.20.1
[1.20.0]: https://github.com/hughcbscrt/hive-am/compare/v1.19.0...v1.20.0
[1.19.0]: https://github.com/hughcbscrt/hive-am/compare/v1.18.0...v1.19.0
[1.18.0]: https://github.com/hughcbscrt/hive-am/compare/v1.17.0...v1.18.0
[1.17.0]: https://github.com/hughcbscrt/hive-am/compare/v1.16.0...v1.17.0
[1.16.0]: https://github.com/hughcbscrt/hive-am/compare/v1.15.0...v1.16.0
[1.15.0]: https://github.com/hughcbscrt/hive-am/compare/v1.14.0...v1.15.0
[1.14.0]: https://github.com/hughcbscrt/hive-am/compare/v1.13.0...v1.14.0
[1.13.0]: https://github.com/hughcbscrt/hive-am/compare/v1.12.1...v1.13.0
[1.12.1]: https://github.com/hughcbscrt/hive-am/compare/v1.12.0...v1.12.1
[1.12.0]: https://github.com/hughcbscrt/hive-am/compare/v1.11.0...v1.12.0
[1.11.0]: https://github.com/hughcbscrt/hive-am/compare/v1.10.1...v1.11.0
[1.10.1]: https://github.com/hughcbscrt/hive-am/compare/v1.10.0...v1.10.1
[1.10.0]: https://github.com/hughcbscrt/hive-am/compare/v1.9.1...v1.10.0
[1.9.1]: https://github.com/hughcbscrt/hive-am/compare/v1.9.0...v1.9.1
[1.9.0]: https://github.com/hughcbscrt/hive-am/compare/v1.8.0...v1.9.0
[1.8.0]: https://github.com/hughcbscrt/hive-am/compare/v1.7.0...v1.8.0
[1.7.0]: https://github.com/hughcbscrt/hive-am/compare/v1.6.0...v1.7.0
[1.6.0]: https://github.com/hughcbscrt/hive-am/compare/v1.5.0...v1.6.0
[1.5.0]: https://github.com/hughcbscrt/hive-am/compare/v1.4.0...v1.5.0
[1.4.0]: https://github.com/hughcbscrt/hive-am/compare/v1.3.0...v1.4.0
[1.3.0]: https://github.com/hughcbscrt/hive-am/compare/v1.2.2...v1.3.0
[1.2.2]: https://github.com/hughcbscrt/hive-am/compare/v1.2.1...v1.2.2
[1.2.1]: https://github.com/hughcbscrt/hive-am/compare/v1.2.0...v1.2.1
[1.2.0]: https://github.com/hughcbscrt/hive-am/compare/v1.1.0...v1.2.0
[1.1.0]: https://github.com/hughcbscrt/hive-am/compare/v1.0.0...v1.1.0
[1.0.0]: https://github.com/hughcbscrt/hive-am/releases/tag/v1.0.0
