# TodoFlow — Todoist Parity Gap Analysis & Implementation Plan

**Branch:** `feat/todoist-parity` (branched from `feat/calendar-integration`)  
**Baseline:** `todo-flow@1.1.0-beta.3` (10/10 unit tests passing, clean TypeScript + esbuild build)

---

## Non-Negotiable Architecture Rules

1. **Markdown is the database**: Every task, description, subtask, deadline, duration, reminder, project, section, saved filter, and template persists to plain Markdown in the vault via `app.vault.process(...)`.
2. **Obsidian Tasks emoji compatibility**: Preserve `📅 YYYY-MM-DD`, `⏰ HH:mm`, `🔁 <rule>`, `✅ YYYY-MM-DD`, `➕ YYYY-MM-DD`, `🔺`/`⏫`/`🔼`/`🔽`, and `#tags`. Round-trip unknown text/links without data loss.
3. **Mobile-first safety**: `isDesktopOnly: false`; zero Node `fs`/`path` imports in any new code path; touch-friendly controls; zero `innerHTML`.
4. **Stable Task Identity**: Replace line-number-only identity with a stable `^tf-xxxxxx` Obsidian block ID added lazily only when needed (undo, reminders, deep links, or cross-note references), paired with content/position re-resolution inside `vault.process` for conflict safety.
5. **Theme & Accessibility**: Todoist visual language (`#dc4c3e` accent, circular priority checkboxes, clean spacing) using Obsidian CSS variables for light & dark themes, full keyboard operability, ARIA labels, and `prefers-reduced-motion` support.

---

## Gap Analysis Table

| Todoist Feature | Current Status | Planned Markdown Representation | Phase |
| --- | --- | --- | --- |
| **Stable Task Identity** (`^tf-xxxxxx`) | **done** | Optional trailing Obsidian block ID `^tf-a1b2c3` appended lazily when needed (`ensureBlockId` / Copy Link) | Phase 1 |
| **Task Detail Panel / Modal** | **done** | `TaskDetailModal` edits task line + indented description lines & nested `- [ ]` subtasks in-place | Phase 1 |
| **Task Description / Notes** | **done** | Indented non-task lines (`  Some note text`) directly beneath the task line, preserved across edits/moves/recurrence | Phase 1 |
| **Sub-tasks** (inline add, collapse/expand, progress `2/5`, indent/outdent, parent completion prompt) | **done** | Nested indented Markdown tasks (`  - [ ] Subtask`) under parent task (`ParentCompleteModal` + `subtaskAutoComplete` setting) | Phase 1 |
| **Drag-and-Drop Reordering** (within list/section + across sections/projects) | **done** | Reorders/moves task block (line + description + subtasks) in Markdown file(s) across List, Board, and Sidebar targets | Phase 1 |
| **Undo / Redo** (complete, delete, move, reschedule + toast + `Ctrl/Cmd+Z`) | **done** | `UndoManager` snapshot stack restoring exact Markdown file content via `vault.process` + toast & `Ctrl/Cmd+Z`/`Y` | Phase 1 |
| **Multi-Select & Bulk Actions** (complete, reschedule, move, priority, label, delete) | **done** | Batch `vault.process` edits grouped per file via `BulkActionBar` (scoped to current view, honoring `confirmBeforeDelete`) | Phase 1 |
| **Duplicate Task, Move to Project, Copy Task Link** | **done** | Duplicate block directly below (stripping `^tf-` ID); move block across notes; copy `[[note#^tf-id]]` or `obsidian://open?...` | Phase 1 |
| **Todoist-Style Date Picker Popover** (Today, Tomorrow, This weekend, Next week, No date, month grid, time, repeat, Reschedule from Overdue) | **done** | `DatePickerPopover` writes `📅 YYYY-MM-DD`, `⏰ HH:mm`, `🔁 <rule>` | Phase 2 |
| **Extended Natural-Language Dates & Durations** (`next month`, `end of month`, `in 2 hours`, `mon 3pm`, `jan 15 2027`, `15th`, `tonight`, `this weekend`, ignore date ranges gracefully, `for 45min`) | **done** | `📅 YYYY-MM-DD`, `⏰ HH:mm`, duration stored as `⏱ 45m` (`quickAddParser.ts`) | Phase 2 |
| **Advanced Recurrence** (`every 3rd friday`, `every last day`, `every 2 weeks on mon, wed`, `every jan 15`, `every!` completion-based, `until` / `for N times`, month-end & DST safe) | **done** | `🔁 <rule>` (`when done`, `until YYYY-MM-DD`, `for N times` countdown) | Phase 2 |
| **Hard Deadlines** (separate from scheduled due date) | **done** | `🎯 YYYY-MM-DD` (separate marker that does not collide with `📅` in Obsidian Tasks) | Phase 2 |
| **Quick Add Token Highlighting & Autocomplete** (`#project`, `/section`, `@label`, `p1-p4`, `!30m before` reminders) | **done** | Live backdrop token spans + `#`/`@`/`/` autocomplete dropdowns in `QuickAddModal` & `InlineTaskComposer` | Phase 2 |
| **Reminders** (time-based & relative `!30m before`, Notice + System Notification while app open, snooze) | **done** | `🔔 09:00` or `🔔 -30m` via `ReminderScheduler` + Obsidian `Notice` snooze (`10m` / `1h` / `Tomorrow`) | Phase 2 |
| **Custom Filters Query Engine** (`today \| overdue`, `p1 & #Work`, `@waiting & !subtask`, `no date`, `7 days`, `due before: +14 days`, `search: invoice`, `(today \| overdue) & p1`, `created`, `!@label`) | **done** | Stored in plugin settings (`data.json` `savedFilters` with name, query, color, favorite) and evaluated by `filterQuery.ts` AST engine against Markdown tasks | Phase 3 |
| **View Layouts (List, Board, Calendar month/week) + Sort & Group + Per-View Filter/Completed** | **done** | `ViewOptionsPopover`, `GroupedBoard`, `TaskCalendarLayout`, persisted per view in settings + project frontmatter (`taskflow-view`) | Phase 3 |
| **Upcoming Parity** (horizontal week/day strip, drag-to-reschedule between days, month jump, Overdue reschedule-all) | **done** | `UpcomingView` updates `📅 YYYY-MM-DD` on drop or bulk overdue reschedule | Phase 3 |
| **Today Parity** (Overdue + Today groups, Reschedule action, task count header) | **done** | `📅 YYYY-MM-DD` + `Overdue` Reschedule popover + `Today · N tasks` header | Phase 3 |
| **Sub-Projects & Sidebar Tree** (nested folders `Projects/Work/Backend.md`, favorites, project color & icon) | **done** | Folder hierarchy in `Projects/` + frontmatter (`taskflow-color`, `taskflow-icon`, `taskflow-favorite`, `taskflow-archived`) | Phase 3 |
| **Project & Section Actions** (rename, archive, duplicate, delete project; add section above/below, collapse, rename, drag-reorder sections) | **partial** | Project actions and List-view section actions (collapse, rename, add above/below, drag-reorder) are **done**; Kanban **Board view** columns currently only support `+ Add section` (no column collapse/rename/reorder UI) | Phase 3 |
| **Global Command Palette Search (`Ctrl/Cmd+K`)** (fuzzy search tasks, projects, labels, filters, actions) | **done** | `CommandSearchModal` + `fuzzySearch.ts` | Phase 4 |
| **Todoist Keyboard Shortcuts** (`q`, `a`, `t`, `d`, `1-4`, `e`, `Delete`/`#`, `Enter`, `j/k`, `x`, `g i/g t/g u`, `?` cheat-sheet, configurable) | **done** | Keybindings stored in settings (`data.json`), acting on Markdown tasks; `?` opens `ShortcutCheatSheetModal` | Phase 4 |
| **Completed-Task History & Activity Log** (today/this week grouped by date, uncomplete) | **done** | `CompletedHistoryView` reads `✅ YYYY-MM-DD` dates from `[x]` tasks across vault | Phase 4 |
| **Productivity & Karma View** (daily/weekly goals, streaks, Karma score) | **done** | `ProductivityView` computed from `✅ YYYY-MM-DD` completion dates across vault Markdown | Phase 4 |
| **Labels Management Page** (rename/recolor/delete labels vault-wide with affected-task preview) | **done** | `LabelsManagerView` batch `vault.process` tag rename/removal across notes + `labelColors` metadata | Phase 4 |
| **Task & Project Templates** (instantiate Markdown template with relative date offsets) | **done** | `TemplatesView` reads plain Markdown templates in `templatesFolder` (`{{today+Nd}}` & literal date offsets) | Phase 4 |
| **Extended Settings** (week start, time format, default reminder, default priority, smart date recognition toggle, subtask auto-complete, accent theme) | **done** | `TaskflowSettingTab` stored in plugin `data.json` | Phase 4 |
| **Accessibility** (full keyboard nav, ARIA roles/labels, modal focus trapping, reduced motion) | **partial** | ARIA roles/labels, modal focus, `prefers-reduced-motion`, touch action visibility & `>= 32px` touch targets are **done**; keyboard roving navigation inside Kanban Board / Calendar grids uses standard Tab order | Phase 4 |
| **10k+ Task Performance & Virtualized Lists** | **done** | Incremental file cache, debounced rebuilds (`50ms`/`150ms`), `VirtualizedTaskList` windowing (>80 rows in `renderTaskList`), verified <=210ms index / <=16ms incremental update at 10,201 tasks across 300 files | Phase 5 |
| **Conflict-Safe File Writes** (re-parse & retry if file changed between read and write) | **done** | `processFileWithSnapshot` + `resolveTaskLineNumber` re-parses and locates tasks by `^tf-id`/line match inside current disk content | Phase 5 |
| **Comprehensive Round-Trip & Hardening Tests** (CRLF, tabs, unknown trailing text, fenced code blocks, mobile/security audit) | **done** | 47 Vitest tests across 4 files covering `parse(serialize(task))`, CRLF, tabs, fences, unknown trailing text, filter AST, recurrence, Quick Add, reminders, bulk ops, 10k perf | Phase 5 |

---

## Explicitly Out of Scope

Per project constraints, the following Todoist features will **not** be built:
- Multi-user collaboration, shared workspaces, and task assignees
- Cloud sync / backend servers / telemetry / proprietary databases
- Todoist account OAuth/API sync (optional future one-way CSV/Todoist backup import only)
- Email-to-task forwarding
- Native mobile OS home-screen widgets

---

## Planned Markdown Format Additions (Backwards-Compatible)

All new metadata markers use standard or non-colliding inline tokens so existing Obsidian Tasks notes continue to parse cleanly:

```markdown
- [ ] Prepare Q4 launch deck #Work #slides 🔺 ⏱ 45m 🔁 every! 2 weeks 📅 2026-12-20 ⏰ 09:30 🎯 2026-12-24 🔔 -30m ➕ 2026-12-14 ^tf-8k2m9p
  Need to include revenue breakdown and customer quotes.
  - [ ] Draft executive summary ⏫ 📅 2026-12-18
  - [x] Collect metrics ✅ 2026-12-14
```

- **Description lines**: Strictly indented non-task lines immediately below the task line.
- **Stable Block ID**: Optional trailing `^tf-xxxxxx` (valid Obsidian block ID syntax, added lazily only when referenced by undo, links, reminders, or conflict resolution).
- **Duration**: `⏱ 45m` / `⏱ 1h30m`
- **Hard Deadline**: `🎯 YYYY-MM-DD`
- **Reminder**: `🔔 HH:mm` (absolute) or `🔔 -30m` (relative offset before due time)
- **Created Date**: `➕ YYYY-MM-DD` (Obsidian Tasks standard)
- **Completion-based recurrence**: `🔁 every! ...` (and optional `until YYYY-MM-DD` / `for N times`)
- **Project Frontmatter**:
  ```yaml
  ---
  taskflow-view: list | board | calendar
  taskflow-color: "#dc4c3e"
  taskflow-icon: "🚀"
  taskflow-favorite: true
  taskflow-archived: false
  ---
  ```

---

## Phased Rollout Schedule

- **Phase 1 (`1.1.0-beta.4`) — Core Task Experience**: Stable `^tf-` IDs & conflict-safe resolution, Task Detail modal (title, indented descriptions, all fields, subtasks), subtask collapse/expand/indent/outdent/parent-completion prompt, drag-and-drop reordering & cross-project/section moves, Undo/Redo stack + toast + `Ctrl/Cmd+Z`, multi-select + bulk actions, duplicate/move/copy link.
- **Phase 2 (`1.1.0-beta.5`) — Dates, Recurrence, Deadlines, Reminders & Quick Add**: Todoist-style Date Picker popover, extended NLP (`next month`, `end of month`, `in 2 hours`, `tonight`, `this weekend`, `for 45min`), advanced recurrence (`every 3rd friday`, `every last day`, `every 2 weeks on mon, wed`, `every!`, `until`/`for N times`), hard deadlines (`🎯`), Quick Add token highlighting + `#`/`@`/`/` autocomplete, Notice + system notification reminders with snooze.
- **Phase 3 (`1.1.0-beta.6`) — Filters, Layouts & Project Hierarchy**: Tokenizer/parser/evaluator for Todoist filter queries, saved filters in Markdown + sidebar, Calendar layout (month/week) + Sort & Group + per-view settings, Upcoming drag-to-reschedule week strip, nested sub-projects folder tree + favorites + color/icon, project & section management (rename/archive/duplicate/delete/collapse/reorder).
- **Phase 4 (`1.1.0-beta.7`) — Navigation, Productivity & Polish**: `Ctrl/Cmd+K` global fuzzy command palette, configurable Todoist keyboard shortcuts + `?` cheat-sheet, Completed history & Activity Log, Productivity/Goals/Streaks/Karma view, Labels management page, Task & Project templates, extended settings, full accessibility & reduced motion.
- **Phase 5 (`1.1.0-beta.8`) — Hardening**: Virtualized long lists & O(1) incremental indexing for 10k+ tasks, conflict-safe retry inside `vault.process`, exhaustive round-trip test suite, mobile/security/review audit.
