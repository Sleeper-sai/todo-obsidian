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
| **Stable Task Identity** (`^tf-xxxxxx`) | **missing** (uses `filePath:lineNumber`) | Optional trailing Obsidian block ID `^tf-a1b2c3` appended lazily when needed | Phase 1 |
| **Task Detail Panel / Modal** | **missing** (only inline row title/date/priority/repeat/labels edit) | Edits task line + indented description lines & nested `- [ ]` subtasks in-place | Phase 1 |
| **Task Description / Notes** | **missing** (`blockEndLine` detects indented lines, but not parsed/displayed) | Indented non-task lines (`  Some note text`) directly beneath the task line | Phase 1 |
| **Sub-tasks** (inline add, collapse/expand, progress `2/5`, indent/outdent, parent completion prompt) | **partial** (indented tasks parsed with `parentId` and counted on Board cards only) | Nested indented Markdown tasks (`  - [ ] Subtask`) under parent task | Phase 1 |
| **Drag-and-Drop Reordering** (within list/section + across sections/projects) | **partial** (Board view moves between `## Sections` only) | Reorders/moves task block (line + description + subtasks) in Markdown file(s) | Phase 1 |
| **Undo / Redo** (complete, delete, move, reschedule + toast + `Ctrl/Cmd+Z`) | **missing** | Reversible in-memory mutation stack restoring exact Markdown file content via `vault.process` (attaching lazy `^tf-id` when needed) | Phase 1 |
| **Multi-Select & Bulk Actions** (complete, reschedule, move, priority, label, delete) | **missing** | Batch `vault.process` edits grouped per file | Phase 1 |
| **Duplicate Task, Move to Project, Copy Task Link** | **missing** (`openTaskInNote` only) | Duplicate block directly below; move block across notes; copy `[[note#^tf-id]]` or `obsidian://open?...` | Phase 1 |
| **Todoist-Style Date Picker Popover** (Today, Tomorrow, This weekend, Next week, No date, month grid, time, repeat, Reschedule from Overdue) | **partial** (native `<input type="date">` + `Today`/`Tmrw` buttons) | Writes `📅 YYYY-MM-DD`, `⏰ HH:mm`, `🔁 <rule>` | Phase 2 |
| **Extended Natural-Language Dates & Durations** (`next month`, `end of month`, `in 2 hours`, `mon 3pm`, `jan 15 2027`, `15th`, `tonight`, `this weekend`, ignore date ranges gracefully, `for 45min`) | **partial** (basic `today`, `tomorrow`, weekdays, `in N days`, `jan 15`) | `📅 YYYY-MM-DD`, `⏰ HH:mm`, duration stored as `⏱ 45m` | Phase 2 |
| **Advanced Recurrence** (`every 3rd friday`, `every last day`, `every 2 weeks on mon, wed`, `every jan 15`, `every!` completion-based, `until` / `for N times`, month-end & DST safe) | **partial** (basic `every day/weekday/weekend/N days/weeks/months/years/weekday`) | `🔁 <rule>` (e.g. `🔁 every! 2 weeks`, `🔁 every 3rd friday until 2027-12-31`, `🔁 every 2 weeks for 5 times` — decrements/tracks remaining count) | Phase 2 |
| **Hard Deadlines** (separate from scheduled due date) | **missing** | `🎯 YYYY-MM-DD` (separate marker that does not collide with `📅` in Obsidian Tasks) | Phase 2 |
| **Quick Add Token Highlighting & Autocomplete** (`#project`, `/section`, `@label`, `p1-p4`, `!30m before` reminders) | **partial** (preview chips below input, no inline highlighting or `#`/`@`/`/` dropdowns) | Strips parsed tokens and writes `#label`, priority emoji, `🔔`, target project/section | Phase 2 |
| **Reminders** (time-based & relative `!30m before`, Notice + System Notification while app open, snooze) | **missing** | `🔔 09:00` or `🔔 -30m` (snooze updates/defers reminder time) | Phase 2 |
| **Custom Filters Query Engine** (`today \| overdue`, `p1 & #Work`, `@waiting & !subtask`, `no date`, `7 days`, `due before: +14 days`, `search: invoice`, `(today \| overdue) & p1`, `created`, `!@label`) | **missing** (hardcoded priority + single-label views only) | Stored in configurable Markdown file (e.g. `TodoFlow/Filters.md` or frontmatter/codeblock list with name, query, color, favorite) + plugin settings mirror | Phase 3 |
| **View Layouts (List, Board, Calendar month/week) + Sort & Group + Per-View Filter/Completed** | **partial** (Projects have List/Board only; Inbox/Filters have List only; no Sort/Group) | Per-view state persisted in settings + optional frontmatter (`taskflow-view`, `taskflow-sort`, `taskflow-group`) | Phase 3 |
| **Upcoming Parity** (horizontal week/day strip, drag-to-reschedule between days, month jump, Overdue reschedule-all) | **partial** (vertical 14-day list + overdue reschedule-all) | Dragging a task card to another day updates `📅 YYYY-MM-DD` in Markdown | Phase 3 |
| **Today Parity** (Overdue + Today groups, Reschedule action, task count header) | **done** (polish with Reschedule popover & count in header) | `📅 YYYY-MM-DD` | Phase 3 |
| **Sub-Projects & Sidebar Tree** (nested folders `Projects/Work/Backend.md`, favorites, project color & icon) | **partial** (flat alphabetical project list) | Folder hierarchy in `Projects/` + frontmatter (`taskflow-color`, `taskflow-icon`, `taskflow-favorite`) | Phase 3 |
| **Project & Section Actions** (rename, archive, duplicate, delete project; add section above/below, collapse, rename, drag-reorder sections) | **partial** (create project & append section only) | File rename/move to Archive/copy/trash via `vault`; heading rename, insert above/below, and whole-section block move in Markdown | Phase 3 |
| **Global Command Palette Search (`Ctrl/Cmd+K`)** (fuzzy search tasks, projects, labels, filters, actions) | **missing** | Indexes vault tasks/projects/labels/filters in memory | Phase 4 |
| **Todoist Keyboard Shortcuts** (`q`, `a`, `t`, `d`, `1-4`, `e`, `Delete`/`#`, `Enter`, `j/k`, `x`, `g i/g t/g u`, `?` cheat-sheet, configurable) | **missing** | Keybindings stored in settings (`data.json`), acting on Markdown tasks | Phase 4 |
| **Completed-Task History & Activity Log** (today/this week grouped by date, uncomplete) | **partial** (inline show-completed toggle only) | Reads `✅ YYYY-MM-DD` dates from `[x]` tasks across vault | Phase 4 |
| **Productivity & Karma View** (daily/weekly goals, streaks, Karma score) | **missing** | Computed purely from `✅ YYYY-MM-DD` completion dates across vault Markdown | Phase 4 |
| **Labels Management Page** (rename/recolor/delete labels vault-wide with affected-task preview) | **partial** (read-only sidebar `#label` list + filter) | Batch `vault.process` tag rename/removal across notes + label color metadata | Phase 4 |
| **Task & Project Templates** (instantiate Markdown template with relative date offsets) | **missing** | Plain Markdown template notes in configured Templates folder | Phase 4 |
| **Extended Settings** (week start, time format, default reminder, default priority, smart date recognition toggle, subtask auto-complete, accent theme) | **partial** (`inboxPath`, `projectsFolder`, `excludedFolders`, `defaultProjectView`, `showCompletedInViews`, `confirmBeforeDelete`) | Stored in plugin `data.json` | Phase 4 |
| **Accessibility** (full keyboard nav, ARIA roles/labels, modal focus trapping, reduced motion) | **partial** (basic `aria-label` on checkbox & `aria-expanded` on mini-cal) | UI + CSS `prefers-reduced-motion` | Phase 4 |
| **10k+ Task Performance & Virtualized Lists** | **missing** (`50ms` full snapshot rebuild, non-virtualized DOM) | Incremental file cache, O(1) index maps, debounced rebuilds, windowed/virtualized list rendering | Phase 5 |
| **Conflict-Safe File Writes** (re-parse & retry if file changed between read and write) | **missing** (uses stale `task.lineNumber` inside `vault.process`) | `vault.process` locates task by `^tf-id` or fuzzy line match inside current content before mutating | Phase 5 |
| **Comprehensive Round-Trip & Hardening Tests** (CRLF, tabs, unknown trailing text, fenced code blocks, mobile/security audit) | **partial** (10 unit tests in `tests/core.test.ts`) | Vitest suite covering `parse(serialize(task))`, CRLF, tabs, fences, filter AST, recurrence | Phase 5 |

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
