# TodoFlow

A 100% local-first, Todoist-style task manager plugin for Obsidian built directly on top of plain Markdown checkboxes across your vault. Every task, project, section, label, priority, and recurrence rule lives in standard Markdown files—no external server, no proprietary database, and full compatibility with Obsidian Tasks emoji conventions.

---

## Table of Contents

- [Core Philosophy](#core-philosophy)
- [Features & Views](#features--views)
  - [Inbox](#inbox)
  - [Today](#today)
  - [Upcoming](#upcoming)
  - [Calendar (Google, Microsoft & Local)](#calendar-google-microsoft--local)
  - [Filters & Labels](#filters--labels)
  - [Projects (List & Kanban Board)](#projects-list--kanban-board)
- [Natural-Language Quick Add](#natural-language-quick-add)
- [Markdown Task Format](#markdown-task-format)
- [Recurring Tasks](#recurring-tasks)
- [Task Actions & Editing](#task-actions--editing)
- [Settings](#settings)
- [Commands & Navigation](#commands--navigation)
- [Installation](#installation)
- [Development & Testing](#development--testing)
- [Architecture Overview](#architecture-overview)

---

## Core Philosophy

- **Plain Markdown First**: Your vault *is* the database. Checking off, editing, rescheduling, or dragging a task card in TodoFlow updates the exact line in your Markdown note in real time.
- **Vault-Wide Indexing**: TodoFlow incrementally watches `create`, `modify`, `delete`, and `rename` events across your vault (ignoring excluded folders and fenced code blocks) so changes made in Markdown notes or in the TodoFlow UI stay in sync immediately.
- **100% Local & Private**: Zero external APIs or telemetry.

---

## Features & Views

### Inbox

- Backed by your configured Inbox note (default: `Inbox.md`).
- Acts as the default destination for tasks added via Quick Add when no project is specified.
- Displays open task counts in the sidebar and allows inline task creation directly inside the view.

### Today

- Surfaces all open tasks due **today** (`📅 YYYY-MM-DD`) plus **overdue** tasks (`< today`).
- Includes an **Overdue** section with a one-click **Reschedule to Today** button to move all overdue tasks to today's date in-place.
- Inline **+ Add task** composer automatically defaults new tasks in this view to today's date.

### Upcoming

- Shows an **Overdue** section (with **Reschedule to Today**), followed by a **14-day day-by-day agenda** (`Dec 13 · Today · Sunday`, `Dec 14 · Tomorrow · Monday`, etc.), and a **Later** section for tasks scheduled further out.
- Each day includes an inline **+ Add task** button pre-filled with that day's date.

### Calendar (Google, Microsoft & Local)

- **Collapsible Sidebar Mini-Calendar & Date Filter**:
  - Expandable/collapsible monthly calendar at the bottom of the sidebar showing indicator dots for days with scheduled tasks (red) and calendar events/holidays (blue).
  - Click any date to filter tasks and calendar events to that day; click again or click the active date pill in the header to clear.
- **Built-in India Holidays & Festivals (Google Public Calendar)**:
  - Connects automatically (zero authentication) to Google Calendar's official public `Holidays in India` feed (`Public holidays` + `Festivals / Observances`) across the next 365 days.
  - Configure under **Settings → TodoFlow → India Holidays & Festivals**:
    - Master **Enable India Holidays & Festivals** toggle
    - Category toggles for **Show Public Holidays** and **Show Observances & Regional Festivals**
    - Searchable **per-holiday Show / Hide** checklist (with **Show all** and **Hide all observances** quick buttons)
- Pulls calendar **events (`VEVENT`)** and **tasks (`VTODO`)** into **Today**, **Upcoming**, and the dedicated **Calendar** view without requiring Google Cloud or Microsoft Entra ID app registration.
- Supports three custom source types under **Settings → TodoFlow**:
  - **ICS URL**: Google Calendar *Secret address in iCal format* (`.ics`), Microsoft Outlook *Published ICS link*, or a local ICS server (`http://localhost:...`).
  - **Local file or folder (Desktop)**: Local `.ics` file or directory of `.ics` files (e.g. Thunderbird or `vdirsyncer` sync folder).
  - **Vault file or folder**: `.ics` files inside your Obsidian vault (auto-refreshes when modified).
- Supports `RRULE` recurring event expansion, `EXDATE` exclusions, UTC & Windows/IANA timezones, and one-click **Import** into your Markdown tasks with duplicate tracking.

### Filters & Labels

- **Priority Filters**: Jump straight to **Priority 1 (Urgent)**, **Priority 2 (High)**, or **Priority 3 (Medium)** tasks with live open counts.
- **Labels**: Aggregates all `#tag` labels across your vault into a clickable directory in both the sidebar and the **Filters & Labels** view.
- **Global Search & Toolbar Filters**: Filter any view by keyword (matching task title, `#label`, or project name), priority (`All`, `P1`–`P4`), or completed task visibility.

### Projects (List & Kanban Board)

- **Automatic Project Discovery**: Every Markdown note containing at least one task (or any note inside your configured `Projects/` folder, even when empty) appears under **Projects** in the sidebar.
- **Create Projects Inline**: Click `+` next to **Projects** in the sidebar to create a new Markdown project note and choose its initial layout (**List** or **Board**).
- **Sections via Markdown Headings**: Markdown headings (`## To Do`, `## In Progress`, `## Done`, etc.) inside a project note act as **Sections**.
- **Per-Project List / Board Toggle**: Switch any project between **List** view and **Kanban Board** view from the header toolbar, or set the default in frontmatter:
  ```yaml
  ---
  taskflow-view: board
  ---
  ```
- **Kanban Drag-and-Drop**: Dragging a task card from one Kanban column to another physically moves the Markdown task line **along with its indented subtasks** under the target `## Section` heading in the note. You can also add tasks directly into any column or click **+ Add section** to append a new `## Section` heading.

---

## Natural-Language Quick Add & Structured Task Details

Open **Add Task** via the **+ Add task** sidebar button, the Command Palette (`TodoFlow: Quick Add Task`), or any inline **+ Add task** composer. You can enter tasks in **two ways** (or combine both):

1. **Natural-Language Quick Add**: Type dates, times, priorities, labels, projects, and recurrence right in the title box with live preview chips.
2. **Structured Task Details Form**: Use the **Task Details** fields directly in the **Add Task** modal (or click **Details** in the inline composer) to pick **Due Date** (`Today`, `Tmrw`, `+7d`, date picker), **Time**, **Priority**, **Project**, **Section**, **Labels** (with clickable existing-label suggestions), and **Repeat** presets/custom rules without memorizing syntax.

| Category | Supported Syntax Examples | Result |
| --- | --- | --- |
| **Dates** | `today`, `tod`, `tomorrow`, `tom`, `tmrw` | Resolves to today or tomorrow |
| **Weekdays** | `monday`, `fri`, `this friday`, `next monday`, `next week` | Resolves to the upcoming date |
| **Relative** | `in 3 days`, `in 2 weeks`, `in 1 month` | Adds relative offset from today |
| **Explicit** | `2026-12-25`, `dec 25`, `jan 15` | Resolves to exact or next upcoming date |
| **Time** | `at 2pm`, `at 2:30pm`, `9:30am`, `at 14:30` | Sets `⏰ HH:mm` |
| **Priority** | `p1`, `p2`, `p3`, `p4` (or `!p1`–`!p4`) | Sets priority `P1`–`P4` |
| **Labels** | `@errands`, `#urgent` | Adds `#label` tags |
| **Project / Section** | `+Work`, `+Work/Backend`, `//Backend`, or `#Work` (when matching a project) | Routes task into that project file & `## Section` |
| **Recurrence** | `every day`, `every weekday`, `every 2 weeks`, `every monday`, `monthly` | Sets `🔁` recurrence & initial due date |

Example input:
```text
Review Q4 architecture tomorrow at 2:30pm p1 #Work @architecture every week
```
Writes to `Projects/Work.md`:
```markdown
- [ ] Review Q4 architecture #architecture 🔺 🔁 every week 📅 2026-12-14 ⏰ 14:30
```

In the Quick Add modal, press **`Enter`** to add and close, or **`Shift+Enter`** (**Add & Another**) to rapidly queue multiple tasks.

---

## Markdown Task Format

TodoFlow supports both `- [ ]` and `* [ ]` task bullets, indented subtasks, and standard Obsidian Tasks emoji markers (tasks inside fenced code blocks ` ``` ` / `~~~ ` are ignored):

```markdown
- [ ] Prepare release notes #docs 🔺 🔁 every month 📅 2026-12-20 ⏰ 09:30
  - [ ] Collect changelog entries ⏫
- [x] Publish v1.0.0 ✅ 2026-12-13
```

| Metadata | Emoji / Syntax | Notes |
| --- | --- | --- |
| **Priority 1 (Urgent)** | `🔺` (or `[p1]`) | Red priority ring |
| **Priority 2 (High)** | `⏫` (or `[p2]`) | Orange priority ring |
| **Priority 3 (Medium)** | `🔼` (or `[p3]`) | Blue priority ring |
| **Priority 4 (Normal)** | *(none)* (or `[p4]`) | Default muted ring |
| **Due Date** | `📅 YYYY-MM-DD` | Local calendar date |
| **Due Time** | `⏰ HH:mm` | Optional 24-hour time |
| **Recurrence** | `🔁 <rule>` | Rollover rule on completion |
| **Completion Date** | `✅ YYYY-MM-DD` | Added automatically on check-off |
| **Labels** | `#tag` | Multi-tag support (`#work`, `#ops`) |

---

## Recurring Tasks

Supported recurrence rules (`🔁 <rule>`):
- `every day` / `daily`
- `every weekday` / `weekdays` / `every workday` (skips Saturday & Sunday)
- `every weekend`
- `every week` / `weekly` / `biweekly`
- `every month` / `monthly`
- `every year` / `yearly` / `annually`
- `every <N> days|weeks|months|years` (e.g., `every 3 days`, `every 2 weeks`)
- `every other day|week|month|year`
- `every <weekday>` (e.g., `every monday`, `every fri`)
- `every <N>th` (e.g., `every 15th`)

When you check off a recurring task, TodoFlow:
1. Marks the current line `[x]` and appends `✅ YYYY-MM-DD`.
2. Computes the next due date and inserts the next open `[ ]` occurrence directly above the completed line.

---

## Task Actions & Editing

Each task row provides:
- **Priority Checkbox**: Click to complete/reopen (with automatic recurrence rollover).
- **Inline Edit**: Double-click a task or click the edit icon to edit title, due date, priority, recurrence rule, and labels in-place.
- **Hover Quick Actions**:
  - **Today** / **Tmrw**: Reschedule in one click.
  - **Priority Flag**: Cycle through `P1` → `P2` → `P3` → `P4`.
  - **Open in Note**: Opens the underlying Markdown file and scrolls the editor directly to the task's line.
  - **Delete**: Removes the task block (and its indented subtasks) from the Markdown file, with two-click confirmation when enabled.

---

## Settings

Configure under **Settings → TodoFlow**:
- **Inbox file path**: Default `Inbox.md`.
- **Projects folder**: Default `Projects`.
- **Excluded folders**: Comma-separated list of folders skipped during vault scanning (default: `Templates, Archive, .trash`).
- **Default project display mode**: Choose `List view` or `Kanban Board view` for new/unconfigured projects.
- **Show completed tasks**: Toggle completed task visibility across views.
- **Confirm before deleting tasks**: Require a second click to confirm task deletion.

---

## Commands & Navigation

- **Ribbon Icon**: Click the checkbox icon (*Open TodoFlow*) in Obsidian's left ribbon.
- **Command Palette (`Ctrl+P` / `Cmd+P`)**:
  - `TodoFlow: Open Today view`
  - `TodoFlow: Open Inbox view`
  - `TodoFlow: Open Upcoming view`
  - `TodoFlow: Quick Add Task`

---

## Installation

### Option 1: Install via BRAT (Recommended for GitHub)

1. Install the **BRAT** plugin from **Settings → Community plugins → Browse** in Obsidian.
2. Open **Settings → BRAT → Add Beta plugin**.
3. Paste the repository URL:
   ```text
   https://github.com/Sleeper-sai/todo-obsidian
   ```
4. Click **Add Plugin**, then enable **TodoFlow** under **Settings → Community plugins**.

### Option 2: Direct Clone or Manual Copy

Because `main.js`, `manifest.json`, and `styles.css` are included in the repository and in each GitHub Release:

```bash
git clone https://github.com/Sleeper-sai/todo-obsidian.git <YourVault>/.obsidian/plugins/todo-flow
```

Or download `main.js`, `manifest.json`, and `styles.css` from the latest [GitHub Release](https://github.com/Sleeper-sai/todo-obsidian/releases) into `<YourVault>/.obsidian/plugins/todo-flow/`.

Then in Obsidian: **Settings → Community plugins → Turn on community plugins → Enable "TodoFlow"**.

---

## Development & Testing

```bash
npm install
npm test      # Runs Vitest unit tests (tests/core.test.ts)
npm run dev   # Watches src/ and rebuilds main.js
npm run build # Runs TypeScript typecheck + production esbuild bundle
```

---

## Architecture Overview

```text
src/
├── main.ts                       # Obsidian Plugin lifecycle, ribbon, commands, vault listeners
├── types.ts                      # Core TaskItem, ProjectInfo, ViewType, and settings types
├── core/
│   ├── dateUtils.ts              # Timezone-safe YYYY-MM-DD local calendar math
│   ├── recurrence.ts             # Recurrence rule parser & next-occurrence calculator
│   ├── markdownParser.ts         # Vault Markdown parser, serializer, and in-place mutators
│   └── quickAddParser.ts         # Natural-language Quick Add tokenizer
├── store/
│   └── taskStore.ts              # Incremental vault task/project index & mutation API
├── modals/
│   └── QuickAddModal.ts          # Quick Add modal with live parsed preview badges
├── settings/
│   └── TaskflowSettingTab.ts     # Plugin settings tab
├── views/
│   └── TaskflowItemView.tsx      # Obsidian ItemView mounting the React root
└── ui/
    ├── TaskflowApp.tsx           # Main workspace shell, routing, filters, and view logic
    └── components/
        ├── Sidebar.tsx           # Navigation, search, inline project creator, labels
        ├── TaskRow.tsx           # Task row, inline editor, hover actions
        ├── InlineTaskComposer.tsx# Inline NLP composer with date/priority/project controls
        ├── UpcomingView.tsx      # Overdue + 14-day agenda + Later view
        └── KanbanBoard.tsx       # Drag-and-drop Kanban columns synced to ## Headings
```
