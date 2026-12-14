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
- [Todoist Parity Checklist](#todoist-parity-checklist)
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

- Shows today's date and live task count in the header (`Today · N tasks`).
- Surfaces all open tasks due **today** (`📅 YYYY-MM-DD`) plus **overdue** tasks (`< today`).
- Includes an **Overdue** section with a **Reschedule** popover (`Today`, `Tomorrow`, `This weekend`, `Next week`, `No date`, or month calendar) to move all overdue tasks at once.
- Inline **+ Add task** composer automatically defaults new tasks in this view to today's date.

### Upcoming

- Features a **horizontal week/day strip** with **month jump**, `‹` / `›` week navigation, per-day task counts, and **drag-to-reschedule** directly onto any day pill or day section.
- Shows an **Overdue** section (with **Reschedule** popover), followed by a **14-day day-by-day agenda** (`Dec 13 · Today · Sunday`, `Dec 14 · Tomorrow · Monday`, etc.), and a **Later** section for tasks scheduled further out.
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

### Filters, Labels & View Layouts

- **Custom Todoist-Syntax Filters**: Create saved filters in the sidebar (with color, favorite star, edit/delete, and live syntax validation) supporting boolean `&`, `|`, `!`, `( )`, `today`, `overdue`, `no date`, `7 days`, `due before: +14 days`, `p1`-`p4`, `#Project` (`##Project` for sub-projects), `@label`, `!@label`, `subtask` / `!subtask`, `search: text`, and `created` (`➕ YYYY-MM-DD`).
- **Priority & Label Directories**: Jump to **Priority 1–3** or any `#label` from the sidebar or **Filters & Labels** view.
- **Per-View Layouts, Sort & Group**: Click **View** in any view's header to switch between **List**, **Board**, and **Calendar (Month / Week)** layouts, **Sort** by (`date`, `priority`, `name`, `project`, `added`), **Group** by (`date`, `priority`, `label`, `project`), **Filter by** priority/label, and toggle **Show completed** — persisted per view.

### Projects, Sub-Projects & Section Actions

- **Nested Sub-Projects Tree & Favorites**: Folder hierarchies inside `Projects/` (e.g., `Projects/Work/Backend.md`) render as a collapsible project tree in the sidebar, alongside a **Favorites** section and per-project frontmatter metadata (`taskflow-view`, `taskflow-color`, `taskflow-icon`, `taskflow-favorite`, `taskflow-archived`).
- **Project Actions**: Rename, color/icon customize, favorite, archive/unarchive, duplicate, or trash projects directly from the project header or sidebar menu.
- **Section Actions (`## Headings`)**: Collapse/expand sections, rename headings, **Add section above/below**, and **drag-reorder whole sections** (moving the `## Heading` along with all its tasks, descriptions, and subtasks).
- **Per-Project List / Board / Calendar Toggle**: Switch any project between **List**, **Kanban Board**, and **Calendar (Month / Week)** view from the header toolbar, or set the default in frontmatter:
  ```yaml
  ---
  taskflow-view: board
  taskflow-color: "#dc4c3e"
  taskflow-icon: "🚀"
  taskflow-favorite: true
  ---
  ```
- **Kanban Drag-and-Drop**: Dragging a task card from one Kanban column to another physically moves the Markdown task line **along with its indented description & subtasks** under the target `## Section` heading in the note.

---

## Natural-Language Quick Add & Structured Task Details

Open **Add Task** via the **+ Add task** sidebar button, the Command Palette (`TodoFlow: Quick Add Task`), or any inline **+ Add task** composer. You can enter tasks in **two ways** (or combine both):

1. **Natural-Language Quick Add**: Type dates, times, priorities, labels, projects, sections, durations, deadlines, reminders, and recurrence with **live token highlighting** inside the input, **`#` / `@` / `/` autocomplete dropdowns**, and preview chips. Date ranges (e.g., `Dec 15-18`) are preserved untouched in the task title.
2. **Structured Task Details Form**: Use the **Task Details** fields directly in the **Add Task** modal (or click **Details** in the inline composer) to pick **Due Date** (`Today`, `Tmrw`, `+7d`, date picker), **Time**, **Deadline**, **Duration**, **Reminder**, **Priority**, **Project**, **Section**, **Labels** (with clickable existing-label suggestions), and **Repeat** presets/custom rules without memorizing syntax.

| Category | Supported Syntax Examples | Result |
| --- | --- | --- |
| **Dates** | `today`, `tod`, `tomorrow`, `tom`, `tmrw`, `tonight`, `this weekend` | Resolves date (`tonight` defaults to `20:00`) |
| **Weekdays** | `monday`, `fri`, `this friday`, `next monday`, `next week`, `next month`, `end of month` | Resolves to the upcoming or period-end date |
| **Relative** | `in 2 hours`, `in 3 days`, `in 2 weeks`, `in 1 month` | Adds relative offset from current time/date |
| **Explicit** | `2026-12-25`, `dec 25`, `jan 15 2027`, `15 jan 2027`, `15th`, `on the 15th` | Resolves to exact or next occurrence |
| **Time** | `at 2pm`, `mon 3pm`, `at 2:30pm`, `9:30am`, `at 14:30` | Sets `⏰ HH:mm` |
| **Duration** | `for 45min`, `for 1h 30m`, `for 2 hours` | Stored as `⏱ 45m` / `⏱ 1h30m` |
| **Deadline** | `{2027-01-15}`, `{tomorrow}`, `deadline 2027-01-15` | Hard deadline stored as `🎯 YYYY-MM-DD` |
| **Reminder** | `!30m before`, `!2 hours before`, `!at 3pm`, `!tomorrow 9am` | Reminder stored as `🔔 -30m` / `🔔 HH:mm` / `🔔 YYYY-MM-DD HH:mm` |
| **Priority** | `p1`, `p2`, `p3`, `p4` (or `!p1`–`!p4`) | Sets priority `P1`–`P4` |
| **Labels** | `@errands`, `#urgent` | Adds `#label` tags |
| **Project / Section** | `#Work`, `/Backend`, `#Work/Backend`, `+Work/Backend`, `//Backend` | Routes task into that project file & `## Section` |
| **Recurrence** | `every day`, `every 3rd friday`, `every last day`, `every 2 weeks on mon, wed`, `every jan 15`, `every! 2 weeks`, `until YYYY-MM-DD`, `for N times` | Sets `🔁` recurrence & initial due date (`every!` maps to Obsidian Tasks `when done`) |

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

TodoFlow supports both `- [ ]` and `* [ ]` task bullets, indented descriptions & subtasks, lazy `^tf-` block IDs, and standard Obsidian Tasks emoji markers (tasks inside fenced code blocks ` ``` ` / `~~~ ` are ignored):

```markdown
- [ ] Prepare release notes #docs 🔺 🔁 every month 📅 2026-12-20 ⏰ 09:30 ^tf-a1b2c3
  Include Phase 1 highlights and breaking-change notes.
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
| **Hard Deadline** | `🎯 YYYY-MM-DD` | Separate hard cutoff date (`Deadline` flag chip) |
| **Duration** | `⏱ 45m` / `⏱ 1h30m` | Planned task duration |
| **Reminder** | `🔔 -30m` / `🔔 09:00` / `🔔 YYYY-MM-DD HH:mm` | Relative or absolute alert trigger |
| **Recurrence** | `🔁 <rule>` | Rollover rule on completion (supports `when done`, `until`, `for N times`) |
| **Completion Date** | `✅ YYYY-MM-DD` | Added automatically on check-off |
| **Labels** | `#tag` | Multi-tag support (`#work`, `#ops`) |
| **Description** | Indented non-task lines directly under task | Preserved on edit, move, duplicate & recurrence |
| **Block ID** | `^tf-xxxxxx` | Added lazily on undo, links, etc. for stable identity |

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
- `every [N weeks on] <wd1>, <wd2>` (e.g., `every 2 weeks on mon, wed`)
- `every <ordinal> <weekday>` (e.g., `every 3rd friday`, `every last monday`)
- `every last day` (last day of every month, month-end safe)
- `every <month> <day>` (e.g., `every jan 15`)
- `every <N>th` (e.g., `every 15th`)
- Completion-based mode: `every! <rule>` (maps to Obsidian Tasks `<rule> when done`)
- End conditions: `until YYYY-MM-DD` or `for <N> times` (counts down remaining repeats automatically)

When you check off a recurring task, TodoFlow:
1. Marks the current line `[x]` and appends `✅ YYYY-MM-DD`.
2. Computes the next due date (across month-ends and DST safely) and inserts the next open `[ ]` occurrence directly above the completed line until `until` or `for N times` completes.

---

## Task Actions & Editing

Each task row provides:
- **Date Picker & Reschedule Popover**: Click any task's date pill or calendar icon (or **Reschedule** on the Overdue header) for a Todoist-style schedule popover with Today, Tomorrow, This weekend, Next week, No date, monthly grid, time input, and repeat selector.
- **Reminders & Snooze**: Relative (`🔔 -30m`) and timed (`🔔 09:00` / `🔔 YYYY-MM-DD HH:mm`) reminders fire via interactive Obsidian Notices (with **10m**, **1h**, **Tomorrow**, and **Open** buttons) and desktop `Notification` alerts where supported.
- **Task Detail Modal**: Click any task title (or Kanban card) to edit title, multiline indented description, due date & time, hard deadline, duration, reminder, priority, project/section placement, labels, recurrence, subtasks, or jump to the note.
- **Sub-tasks**: Add sub-tasks inline (`+ Subtask`), collapse/expand child lists with progress counts (`2/5`), indent/outdent from the menu, and choose whether to complete open child tasks when completing a parent.
- **Drag-and-Drop Reorder & Move**: Drag tasks within a list (`before` / `after` insertion indicator), across `## Section` groups, or onto **Inbox** / any **Project** in the sidebar (moves the task along with its description and subtasks).
- **Undo / Redo**: In-view toast (*"Task completed. Undo"*) plus `Ctrl/Cmd+Z` / `Ctrl/Cmd+Shift+Z` and Command Palette commands for complete, delete, move, reschedule, and bulk actions.
- **Multi-Select & Bulk Actions**: Click selection boxes (`Shift+Click` for range select) to complete, reschedule, change priority, add a label, move to a project, or delete in bulk.
- **More Menu (`...`)**: Duplicate task, copy `[[note#^tf-id]]` wikilink, copy `obsidian://` URI, move to project, indent/outdent, inline edit, and open in note.
- **Priority Checkbox**: Click to complete/reopen (with automatic recurrence rollover).
- **Delete**: Removes the task block (and its indented description & subtasks) from the Markdown file, with two-click confirmation when enabled.

---

## Todoist Parity Checklist

See [`docs/TODOIST_PARITY.md`](docs/TODOIST_PARITY.md) for the full technical design.

| Area | Status | Notes |
| --- | --- | --- |
| Core task experience (Detail modal, indented descriptions, sub-tasks, DnD reorder/move, Undo/Redo, multi-select bulk actions, duplicate, copy link) | ✅ Done (Phase 1) | Persists to plain Markdown + lazy `^tf-` block IDs |
| Advanced dates, `every!` / Nth-weekday recurrence, deadlines, Quick Add autocomplete, reminders | ✅ Done (Phase 2) | `DatePickerPopover`, `⏱` durations, `🎯` deadlines, `🔔` reminders + snooze, `#`/`@`/`/` autocomplete & highlighting |
| Custom query filters, sort/group controls, sub-projects, section actions | 🟡 Partial (Core & List Done; Board Section Ops Missing) | `filterQuery.ts` AST engine, List/Board/Calendar layouts, Sort & Group, Upcoming week strip, collapsible sub-projects; Project actions + List-view section collapse/rename/add above-below/drag-reorder (`KanbanBoard` columns support `+ Add section` only) |
| `Ctrl/Cmd+K` search, single-key shortcuts, completed history, Karma/goals, templates | ✅ Done (Phase 4) | Fuzzy Command Palette (`Ctrl/Cmd+K`), configurable Todoist shortcuts & `?` cheat-sheet, Completed activity log, Karma/goals/streaks, vault-wide Label manager, Markdown task/project templates, extended settings & ARIA |
| Virtualization for 10k+ tasks, conflict-retry hardening, full round-trip fuzz tests | ✅ Done (Phase 5) | `VirtualizedTaskList` windowing (>80 rows in list views), conflict-safe `vault.process` re-parse & `-1` abort guard, `registerDomEvent` / `registerInterval` cleanup, mobile touch targets (`>= 32px`), CRLF/tab/fence round-trip & 10k-task benchmark tests |
| Multi-user assignees, cloud sync, Todoist API sync, email-to-task, mobile home widgets | ⛔ Out of Scope | Deliberately excluded (100% local Markdown) |

---

## Settings

Configure under **Settings → TodoFlow**:
- **Inbox file path**: Default `Inbox.md`.
- **Projects folder**: Default `Projects`.
- **Templates folder**: Default `Templates/TodoFlow`.
- **Excluded folders**: Comma-separated list of folders skipped during vault scanning (default: `Templates, Archive, .trash`).
- **Default project display mode**: Choose `List view` or `Kanban Board view` for new/unconfigured projects.
- **Show completed tasks**: Toggle completed task visibility across views.
- **Confirm before deleting tasks**: Require a second click to confirm task deletion.
- **Week starts on Monday**, **Time format** (`24h` / `12h`), **Default priority** (`P1`–`P4`), **Default reminder** (e.g. `-30m` or `09:00`), **Smart date recognition toggle**, **Sub-task auto-complete behavior** (`ask` / `complete-all` / `parent-only`), **Theme accent** (`Todoist Red`, `Obsidian`, `Blue`, `Green`, `Purple`), **Daily/Weekly goals**, and **Configurable keyboard shortcuts**.

---

## Commands & Navigation

- **Ribbon Icon**: Click the checkbox icon (*Open TodoFlow*) in Obsidian's left ribbon.
- **Command Palette Search (`Ctrl+K` / `Cmd+K`)**: Fuzzy search tasks, projects, labels, saved filters, and actions from anywhere in TodoFlow.
- **Todoist Keyboard Shortcuts (`?` for cheat-sheet)**: `q` quick add, `a` add task, `j`/`k` navigate, `Enter` open details, `e` inline edit, `t` schedule Today, `d` date picker, `1`–`4` set priority, `x` multi-select, `Delete`/`#` delete, `g i` / `g t` / `g u` go to Inbox/Today/Upcoming, `Ctrl/Cmd+Z` undo.
- **Obsidian Command Palette (`Ctrl+P` / `Cmd+P`)**:
  - `TodoFlow: Open Today view`
  - `TodoFlow: Open Inbox view`
  - `TodoFlow: Open Upcoming view`
  - `TodoFlow: Open Calendar view`
  - `TodoFlow: Open Completed History view`
  - `TodoFlow: Open Productivity & Karma view`
  - `TodoFlow: Open Labels Management view`
  - `TodoFlow: Open Templates view`
  - `TodoFlow: Command Palette Search`
  - `TodoFlow: Quick Add Task`
  - `TodoFlow: Refresh Google, Outlook & Local Calendars`
  - `TodoFlow: Undo last task action`
  - `TodoFlow: Redo last task action`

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
npm test      # Runs Vitest test suites (tests/core, markdownSafety, features, benchmark)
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
│   ├── markdownParser.ts         # Vault Markdown parser, descriptions, ^tf- block IDs & mutators
│   ├── quickAddParser.ts         # Natural-language Quick Add tokenizer + highlight spans
│   ├── quickAddAutocomplete.ts   # #, @, / autocomplete triggers & highlight segment builder
│   ├── filterQuery.ts            # Todoist filter query tokenizer, AST parser & evaluator
│   ├── sortAndGroup.ts           # View sort & group bucketing (date, priority, label, project, added)
│   ├── fuzzySearch.ts            # Fuzzy matcher & global command palette search
│   ├── productivity.ts           # Daily/weekly goals, streaks & Karma calculator
│   ├── templates.ts              # Task & project Markdown template instantiator
│   └── reminders.ts              # Reminder trigger resolution & snooze calculation
├── calendar/
│   ├── calendarManager.ts        # ICS & Google public India holiday sync manager
│   ├── icsParser.ts              # RFC 5545 VEVENT/VTODO parser with RRULE expansion
│   └── indiaHolidays.ts          # Google public India holiday catalog & visibility filters
├── store/
│   ├── taskStore.ts              # Incremental vault task/project index, undo & mutation API
│   ├── undoManager.ts            # Snapshot-based undo/redo stack & toast notifications
│   └── reminderScheduler.ts      # Background reminder polling, Obsidian Notices & snooze actions
├── modals/
│   ├── QuickAddModal.ts          # Quick Add modal with live parsed preview + details form
│   ├── TaskDetailModal.ts        # Full task detail editor (description, subtasks, metadata)
│   ├── ParentCompleteModal.ts    # Prompt when completing a parent with open subtasks
│   ├── FilterModal.ts            # Custom filter editor with live syntax validation
│   ├── ProjectModal.ts           # Project settings (rename/color/icon/archive/duplicate/delete) & prompts
│   ├── CommandSearchModal.ts     # Global Ctrl/Cmd+K fuzzy search modal
│   └── ShortcutCheatSheetModal.ts# Keyboard shortcuts reference modal (?)
├── settings/
│   └── TaskflowSettingTab.ts     # Plugin settings tab
├── views/
│   └── TaskflowItemView.tsx      # Obsidian ItemView mounting the React root
└── ui/
    ├── TaskflowApp.tsx           # Main workspace shell, DnD, multi-select, undo, view logic
    └── components/
        ├── Sidebar.tsx           # Navigation, search, mini-calendar, drop-to-project sidebar
        ├── MiniCalendar.tsx      # Collapsible monthly mini-calendar with date filter
        ├── CalendarEventStrip.tsx# Calendar event/VTODO banner & one-click task import
        ├── TaskRow.tsx           # Task row, subtasks, drag handle, overflow menu, selection
        ├── BulkActionBar.tsx     # Multi-select bulk actions toolbar
        ├── UndoToast.tsx         # Floating undo toast notification
        ├── DatePickerPopover.tsx # Todoist-style date, time, repeat & overdue reschedule popover
        ├── ViewOptionsPopover.tsx# Per-view Layout, Sort, Group, Filter & Completed popover
        ├── TaskCalendarLayout.tsx# Month/Week drag-to-reschedule calendar layout for projects & filters
        ├── GroupedBoard.tsx      # Dynamic Group-by Kanban board for filters & grouped views
        ├── InlineTaskComposer.tsx# Inline NLP composer with highlighting, autocomplete & details row
        ├── UpcomingView.tsx      # Horizontal week strip + Overdue + 14-day agenda + Later view
        ├── CompletedHistoryView.tsx # Completed tasks activity log & uncomplete
        ├── ProductivityView.tsx  # Karma rank, daily/weekly goals, streaks & 7-day chart
        ├── LabelsManagerView.tsx # Vault-wide label rename, recolor & delete with task preview
        ├── TemplatesView.tsx     # Task & project Markdown templates with date offsets
        ├── VirtualizedTaskList.tsx # Windowed list renderer for 10k+ task vaults
        └── KanbanBoard.tsx       # Drag-and-drop Kanban columns synced to ## Headings
```
