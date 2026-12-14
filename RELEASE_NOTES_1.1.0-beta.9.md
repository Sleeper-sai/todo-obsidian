# TodoFlow v1.1.0-beta.9 Release Notes

> [!WARNING]
> **Back up your vault before installing!**
> TodoFlow directly reads and rewrites plain Markdown files in your vault (`vault.process`). While this beta has undergone extensive automated round-trip and conflict-safety verification, always create a full backup (or commit your vault to Git) before testing any beta release on active notes.

---

## What's New in 1.1.0-beta.9 (Todoist-Parity + Hardening Beta)

### Core Task Experience & Markdown Safety
- **Task Detail Modal**: Click any task to edit title, indented multiline descriptions, due date & time, hard deadline (`🎯`), planned duration (`⏱`), reminders (`🔔`), priority (`P1`–`P4`), labels, recurrence, subtasks, or jump directly to the note.
- **Sub-tasks**: Inline sub-task creation, collapse/expand with progress counts (`2/5`), indent/outdent controls, and configurable parent-completion behavior (`ask` / `complete-all` / `parent-only`).
- **Drag-and-Drop & Multi-Select**: Drag tasks to reorder within lists, move across `## Sections` or Kanban columns, and drop onto Inbox/Projects in the sidebar. Multi-select (`Shift+Click` supported) for bulk complete, reschedule, priority, label, move, or delete (scoped to the active view and respecting deletion confirmation).
- **Undo / Redo & Stable Identity**: Snapshot-based `Ctrl/Cmd+Z` / `Ctrl/Cmd+Y` undo/redo with toast prompts, lazy `^tf-xxxxxx` block IDs (`Copy [[wikilink]]` / `Copy obsidian:// URI`), duplicate task, and duplicate project (without duplicating `^tf-` IDs).
- **Conflict-Safe File Writes**: Re-parses current file content before mutating via `vault.process` and aborts cleanly if a task was removed externally.

### Dates, Recurrence, Quick Add & Reminders
- **Todoist-Style Date Picker Popover & Overdue Reschedule**: Quick chips (`Today`, `Tomorrow`, `This weekend`, `Next week`, `No date`), month calendar, time input, and recurrence selector.
- **Extended Natural-Language Quick Add**: Supports `next month`, `end of month`, `in 2 hours`, `mon 3pm`, `jan 15 2027`, `15th`, `tonight`, `this weekend`, durations (`for 45min` → `⏱ 45m`), deadlines (`{2027-01-15}` → `🎯 2027-01-15`), reminders (`!30m before` → `🔔 -30m`), `#Project`, `/Section`, `@label`, `p1`–`p4`, live token highlighting, and `#`/`@`/`/` autocomplete dropdowns, while ignoring date ranges cleanly.
- **Advanced Recurrence**: `every weekday`, `every weekend`, `every 3rd friday`, `every last day`, `every 2 weeks on mon, wed`, `every jan 15`, `every!` / `when done`, plus `until YYYY-MM-DD` and `for N times` end conditions across month-ends, leap years, and DST transitions.
- **Local Reminders**: Interactive Obsidian Notices (with `10m`, `1h`, `Tomorrow` snooze & `Open` button) and optional desktop Notification alerts while Obsidian is running.

### Filters, Layouts, Navigation & Productivity
- **Custom Todoist-Syntax Filters**: Supports `&`, `|`, `!`, `( )`, `today`, `overdue`, `no date`, `7 days`, `due before: +14 days`, `search:`, `p1`–`p4`, `#Project`, `##Subproject`, `@label`, `subtask`, `recurring`, `created`.
- **View Layouts, Sort & Group**: Per-view List / Board / Calendar (Month & Week) layouts with Sort (`date`, `priority`, `name`, `project`, `added`), Group (`date`, `priority`, `label`, `project`), Priority/Label filters, and `Show completed` toggles.
- **Upcoming & Today Parity**: Overdue reschedule-all, horizontal Upcoming week strip with month jump & drag-to-reschedule.
- **Sub-Projects, Section Actions, Shortcuts & Productivity**: Nested folder project tree, favorites, project colors/icons/archive/duplicate/delete, List-view section collapse/rename/add above-below/drag-reorder, `Ctrl/Cmd+K` fuzzy command search, configurable Todoist keyboard shortcuts (`?` cheat-sheet), Completed History view, Karma & Streaks view, vault-wide Labels Manager, Markdown Templates with `{{today+Nd}}` offsets, mobile touch action visibility & `>= 32px` tap targets, and windowed rendering for large lists (`> 80` tasks).

---

## Markdown Format Additions

| Marker / Frontmatter | Purpose | Example |
| --- | --- | --- |
| `^tf-xxxxxx` | Lazy stable task block ID (added on link copy/lookup) | `- [ ] Ship v1 ^tf-a1b2c3` |
| `⏱ <duration>` | Planned duration | `⏱ 45m`, `⏱ 1h30m` |
| `🎯 YYYY-MM-DD` | Hard deadline separate from due date | `🎯 2026-12-24` |
| `🔔 <spec>` | Reminder (`-Nm`, `-Nh`, `HH:mm`, `YYYY-MM-DD HH:mm`) | `🔔 -30m` |
| `➕ YYYY-MM-DD` | Task creation date | `➕ 2026-12-10` |
| Indented non-task lines | Task description / notes | `  Details under parent` |
| `when done` / `until` / `for N times` | Completion-based recurrence & end conditions | `🔁 every 2 weeks when done until 2027-06-30` |
| Project frontmatter | Per-project layout/appearance metadata | `taskflow-view`, `taskflow-color`, `taskflow-icon`, `taskflow-favorite`, `taskflow-archived` |

---

## Known Limitations

- **Kanban Board Section Actions**: In Project **Board** layout (`KanbanBoard`), columns only support adding a new section (`+ Add section`); section collapse, rename, add above/below, and drag-reorder are available in Project **List** layout only.
- **Desktop-Only Local `.ics` Paths**: Remote `.ics` URLs and in-vault `.ics` files work on both Desktop and Mobile, while local OS filesystem `.ics` paths (`local_path` in calendar settings) are gated to Desktop (`Platform.isDesktopApp`).
- **List Virtualization Scope**: Windowed rendering (`VirtualizedTaskList`, threshold 80 rows) applies inside `renderTaskList` views (Inbox, Custom Filters, Priorities, Labels, Search, and grouped Project views); ungrouped multi-section Today/Project views and Completed History render flat sections.
- **Explicitly Out of Scope**: Multi-user collaboration/assignees, external cloud sync, Todoist account API sync, email-to-task, and OS home-screen widgets.
