# Agents

An agent is a coding assistant with a name of its own. It has a provider (Claude Code, OpenCode, Kiro or Cursor), a folder where it works, some instructions and some permissions. The **Agents** section is where you see them all, on a board or in a table, create new ones and open each one. You edit an agent's settings in a side panel that opens from its screen.

## The agent list

Open **Agents** in the menu on the left. Next to the filters, **Board | Table** picks how you see them; the browser remembers your choice, and the first time you see the **Board**. The search and the filters work the same in both.

## The Board

The Board answers "what needs me right now". Its height depends on the agents that are doing something, not on how many you have, so with dozens of agents it still fits in a screen or two.

- **The summary at the top:** how many need your attention, how many are working, how many are idle and the total. Each number takes you to its section. If the live connection to the server drops, it says **No live connection. The state may be out of date.** and the cards keep what they last showed.
- **Need your attention:** a card for each agent that failed, that seems to ask you something (its last reply ends with a question; it is a guess, so it is always worded "seems to") or that finished while you were elsewhere, in that order and the most recent first. Up to 12 cards; **Show n more** shows the rest. With nobody, a single line: **Nobody needs you right now.**
- **Working now:** a card for each agent that is working, orchestrators first and then the one that has been running the longest. With nobody, one line.
- **Idle:** everyone else, one group per colony, all folded. Click a colony to unfold it (the browser remembers it); while you search, the groups with matches open by themselves.

Each card shows the agent's name, role, colony, provider and model, its state with an icon (failed, seems to ask you something, finished unread or working), the same line the chat's side list shows, and:

- **While it works:** for how long (also after reloading the page), and its context use when the agent reports it.
- **Queue:** how many messages are waiting for it.
- **Folder:** `Folder: +120 −30 · 4 files`, the lines added and removed in its working folder. Several agents can work in the same folder, so this counts the **folder**, not the agent; when others share it the card says so ("shared with 3 other agents").
- **Mark as read** removes that agent's notice (and only that one).
- **Dismiss** appears on an agent left in error. It hides the card until that agent changes again (a new turn, for example); the agent keeps its red dot in the chat's side list. **Ctrl .** skips it too. It is only for this browser.
- **The star** pins or unpins the agent (see [chapter 1](01-getting-started.md)).

Click a card, or reach it with **Tab** and press **Enter**, to open its chat. There is no Stop button on the Board: stopping a turn loses work, so do it from the chat, where you see what you cut.

**Pinned (n)**, at the top right of the Board, lists your pinned agents in their order (their numbers **1** to **9** in the command palette). The up and down arrows of each row change that order, also with the keyboard.

## The Table

Choose **Table** to see all your agents in rows.

![Agent table with a search box, role and provider filters and the New agent button](img/agentes-lista.jpg)

*The "Online store" project list: five agents (Backend, Frontend, Guardian, QA and Queen). Note the filters above the table and the yellow **New agent** button at the top right.*

The columns are:

| Column | What it shows |
|---|---|
| **Agent** | Avatar, name and description (if it has none, it says whether it is an orchestrator or a worker) |
| **Provider · model** | The CLI it uses and its model ("CLI default" if you did not pick one) |
| **Colony** | The colony it belongs to, with its color |
| **Folder** | The folder it actually works in. If it inherits it from its colony, the table says so |
| **Status** | Its role (**Worker** or **Orchestrator**) and whether it is idle, working or needs attention |
| **Updated** | When it last had activity |

## Search and filter

- **Search:** type in the "Search by name, description or folder" field.
- **Role filter:** **All**, **Orchestrators** or **Workers**.
- **Provider filter:** **Any provider**, **Claude**, **OpenCode**, **Kiro** or **Cursor**.

They apply to the Board and to the Table. If nothing matches, you see "Nothing matches" and a button to clear the filters.

## Open an agent

Click a card of the Board or any row of the Table (or the name). The agent's screen opens, with its chat. That screen is explained in [Chat](04-chat.md).

## Create an agent

1. Go to **Agents** and click **New agent**. You can also create one from the colony screen. A panel opens on the right.
2. Choose how to start:
   - **A type:** fills in provider, model, prompt and skills with the values from a template. Types are explained in [Types and skills](06-types-and-skills.md).
   - **Blank agent:** "Configure everything yourself".
3. Fill in the form (the fields are described below).
4. Click **Create agent**. If you picked the wrong template, **Back** returns to step 1.

![New agent panel with the list of types and the Blank agent option](img/agente-nuevo-tipos.jpg)

*First step: the available types (Builder, Reviewer, Queen) and, at the end, **Blank agent**. Each type shows its provider on the right.*

> **Note:** creating from a type copies its values. After that the agent is independent: if you later edit the type, agents already created do not change.

## The form fields

The same form is used to create and to edit.

![New agent form with name, description, role, colony and provider](img/agente-nuevo-formulario.jpg)

*Second step, "From type Builder". At the top are **Name**, **What is it for?**, **Role**, **Colony** and **Provider**. The **Back** and **Create agent** buttons stay pinned at the bottom.*

### Name

It is required and cannot be repeated. Orchestrators address workers by name, so keep it short and distinct (for example `api-builder`).

### What is it for?

One line. Orchestrators read it to decide who gets each task, so describe it clearly ("Implements backend endpoints and their tests").

### Role

- **Worker:** does the work it is given, directly from you or from an orchestrator.
- **Orchestrator:** plans the work and delegates it to the workers assigned to it. When you choose it, the **Team** section appears, where you tick which workers it can send tasks to (you can also do this in Relations; see [Orchestration and relations](05-orchestration-and-relations.md)).

### Colony

Choose a colony or **No colony**. Agents in a colony can follow its folder, permissions, skills and shared context. The provider and the model are never inherited: they always belong to the agent. More in [The colony](02-the-colony.md).

If you choose a colony that shares something, a row appears for each inheritable value (permissions, folder, shared context, skills) with the **Following** mark. Click it to switch to **Own value** and set one just for this agent.

### Provider and model

Choose one of the four: **Claude Code**, **OpenCode**, **Kiro** or **Cursor**. Each card shows whether the CLI is installed on your machine. Cursor needs `cursor-agent` installed and signed in (`cursor-agent login`); a free Cursor plan only runs the `auto` model, which is what a new Cursor agent starts with.

The **Model** field is a searchable selector: "CLI default" (the CLI picks), the models the CLI lists, or any id you type by hand ("Use “id”"). For Claude Code the list is the one Claude Code itself keeps for your account, so new models appear on their own without updating hive-am: first the aliases (`opus`, `sonnet`, `haiku`, which always point to the latest), then the current models and then older ones. If Claude Code has not saved that list yet (for example, you never ran it on this machine), hive-am shows a fixed list instead. A model you already saved keeps working even if it is no longer listed.

### Reasoning effort

Under the model, **Reasoning effort** sets how hard the model thinks in **every** turn of this agent: the web chat, Telegram and Slack, schedules, wake-ups and delegated tasks. **Default** leaves the CLI's own, which is what every agent starts with. The field only offers what the chosen provider and model take: Claude Code and Kiro take **Low, Medium, High, Extra high** and **Max**; for OpenCode they are the variants the selected model has (read from OpenCode's own list: one model may offer Low, High and Max, another 0 to 5, another none, and then the field says so). Cursor has no such field: the level is part of the model you pick (`gpt-5.3-codex-high`, `claude-opus-5-5-max`). Changing the provider or the model sends it back to **Default** if the level no longer applies. A **type** carries it too, and a connection can override it for its own chat (see [Connections](09-telegram-connections.md)). A lower level answers faster and thinks less.

> **Note:** if you change the provider of an agent that already has a conversation, that conversation is discarded: a CLI's session id is of no use in another CLI. Earlier conversations are kept in the **Sessions** tab.

### Claude Code only: autocompact, spending limit and fallback model

With **Claude Code**, three more settings appear after the **Browser** switch. All of them start at **Default** (or empty), which leaves Claude Code as it is; they apply to every turn of the agent, like the effort. Agent types do not have them, clones copy them, and choosing another provider clears them.

- **Autocompact size**: how full the context gets before Claude Code compacts the conversation. **Auto** lets Claude Code decide; **200k**, **500k** and **1M** are sizes in tokens. A size larger than the model's context window cannot be saved.
- **Spending limit per turn (USD)**: Claude Code stops a turn once it has spent this much. Empty is no limit. A turn can stop halfway, and what it already did (edited files, commands it ran) stays done. The chat then shows *"This turn reached its spending limit of $X and was stopped. The conversation continues on the next message. Raise the limit in the agent settings."*, Telegram and Slack get the same message, and a delegated task ends as failed with that reason, so the orchestrator knows why. Your next message continues the same conversation.
- **Fallback model**: the model Claude Code uses when the main one is overloaded. The main model is tried again in every turn. It cannot be the same as the main model. The model shown under each answer in the chat is the one that answered.

### What can it do? (permissions)

Three levels: **Read-only**, **Edit files** and **Full access**. If you do not use a type, a new agent starts at **Edit files**. What each level means for each provider is in [Permissions and security](13-permissions-and-security.md).

OpenCode keeps the tools a conversation started with. If you change an OpenCode agent's permission (or its colony's) while a conversation is open, the chat shows a warning and an **Apply now** button, which starts a new conversation with the new permission. The current one stays in the Sessions tab. Conversations that were open before this warning existed are not detected: use **New conversation**.

> **Tip:** use **Full access** only in throwaway folders or folders you have a copy of.

### Working folder

The folder the agent runs in. You can type the path or use **Browse**. It must exist on disk. Each folder keeps its own sessions: if you change the effective folder (its own or inherited), the agent starts a new conversation.

### System prompt

The agent's own instructions, added to the CLI's own instructions on every turn. You write them in a Markdown editor with a toolbar (headings, bold, italic, code, lists, quote, link, line) and three views: **Write**, **Split** and **Preview**. At the bottom you see the word and character count. Shortcuts: Tab indents, Enter continues lists, and Ctrl+B, Ctrl+I and Ctrl+K give bold, italic and link.

If the agent follows its colony's context, that context is placed before your prompt.

### Skills

Skills are reusable blocks of instructions. Search in "Search skills to add" and pick them: each one becomes a tag with a button that switches between two modes.

![Skills section and Resources it looks after in the form, with the system prompt editor above](img/agente-nuevo-skills.jpg)

*Lower part of the form. Above, the system prompt editor. Below, the **Notebook** skill with the **always** mark, its estimated weight ("~577 tokens") and the resource search.*

- **always:** the full text goes into the instructions of every turn. Use it for short rules that must always apply.
- **on demand:** the agent sees only the name and description, and loads the text when the task calls for it. Use it for long or situational guides.

Click the tag to switch. Under the selector you see how much the "always" skills add to the prompt. If the colony also provides the skill and the agent has it too, the agent's choice wins.

### Resources it looks after

Servers, containers and clusters the agent can see, read the logs of, and start, stop or restart, and databases it can look inside and run SQL on, as far as its permission allows. A resource has a single manager: if you choose one that another agent already looks after, it moves to this agent (the selector shows "now: name"). The agent gets the "Colony resources" skill, or "Database management" for a database. Resources are explained in [Resources](10-resources.md).

### Connections

If the agent is linked to a connection (Telegram or Slack), a notice appears and the agent cannot be left at **Read-only**: a read-only agent cannot reply through a channel. See [Connections](09-telegram-connections.md).

## The agent settings panel

To edit an existing agent, open its screen and click **Settings** in the header. A panel opens on the right with three tabs: **Configuration**, **Notebook** and **Sessions**.

![Queen's settings panel, Configuration tab, with the form and the footer buttons](img/agente-ajustes-configuracion.jpg)

*The **Configuration** tab for Queen. The footer has **Delete agent**, **Clone**, **Discard** and **Save changes**, next to the text "All changes saved."*

- The **Configuration** tab has the same form as above.
- You can widen the panel with the button in the corner, or drag its left edge (double-click to toggle).
- While there are changes, the footer says "You have unsaved changes.", the **Settings** button shows a dot, and **Discard** and **Save changes** become active.
- **Save changes** applies the changes. If the agent is working, they apply from the next turn.
- **Discard** goes back to the saved values.

### Closing with unsaved changes

If you close the panel with unsaved changes, hive-am asks "Discard unsaved changes?". You have two options: **Keep editing** or **Discard changes** (your edits are lost).

## The notebook

The notebook is the agent's memory between conversations: what it decides to remember (preferences, project conventions, pending items). The agent writes it itself while it works. You can read it, correct it or wipe it.

![Backend's Notebook tab with Markdown notes and the character counter](img/agente-ajustes-cuaderno.jpg)

*Backend's notebook. At the top "Updated by you 7 min ago" and the **385 / 8000** counter. The notes are in `##` sections. At the bottom, **Clear all** and **Save notebook**.*

How it works:

- It is Markdown text with sections (`## Topic`) and notes (`- ...`).
- The limit is **8000 characters**, shown in the counter. It counts as prompt on every turn, so it is best to keep it short.
- Each note stores its origin (for example "source: conversation of October 9") so you can review it.
- Notes with credentials (keys, tokens, passwords) are rejected.
- It refreshes by itself while you are not typing. If you save an old version, it is rejected so it does not overwrite what the agent wrote later.

To edit it:

1. Open **Settings** > **Notebook**.
2. Change the text in the editor.
3. Click **Save notebook**.

**Clear all** asks for confirmation ("Clear the notebook?"): the agent will forget everything it noted, and this cannot be undone. **Reload** brings the latest version.

**Shared notebook.** An agent and its clones (see [The colony](02-the-colony.md#clone-an-agent)) read and write the same notebook. When it is shared, the tab says so ("Shared with Backend 2: what any of them writes, all of them read") and offers **Separate**. **Clear all** then empties it for all of them, and says so in its confirmation.

> **Note:** the notebook works thanks to the **Notebook** skill. If the agent does not have it, the tab warns you ("This agent doesn’t have the “Notebook” skill, so it doesn’t use its notebook.") and offers a **Turn on** button.

The **Sessions** tab is explained in [Sessions](07-sessions.md).

## Delete an agent

1. Open the agent's **Settings**, **Configuration** tab.
2. Click **Delete agent** in the footer.
3. Confirm in "Delete *name*?". **Keep agent** cancels.

The agent and its connections are removed. The files of its native sessions stay on disk, untouched. If its notebook is shared with other agents, it stays with them (the dialog says so); a notebook that nobody shares goes with its agent.

Next: [Chat](04-chat.md)
