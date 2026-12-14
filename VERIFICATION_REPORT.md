# TodoFlow v1.1.0-beta.9 Verification & Hardening Report

**Branch:** `chore/verify-and-harden` (branched from `feat/todoist-parity`)  
**Target Version:** `1.1.0-beta.9` (`minAppVersion: "1.7.2"`, `isDesktopOnly: false`)

---

## 1. Test Counts & Final Build Results

- **Pre-Phases baseline:** 10 tests (`tests/core.test.ts` before Phases 1–5)
- **Audit start baseline (Step 1):** 28 tests in 1 file (`tests/core.test.ts`), `28 passed`
- **Final suite (after all fixes & version bump):** **47 tests** across 4 test files, **47 passed (0 failed, 0 skipped)** in `1.52s`:
  - `tests/core.test.ts`: 28 tests passed
  - `tests/markdownSafety.test.ts`: 12 tests passed
  - `tests/features.test.ts`: 6 tests passed
  - `tests/benchmark.test.ts`: 1 synthetic 10k-task / 300-file benchmark passed
- **Final `npm run build` (`tsc -noEmit -skipLibCheck && node esbuild.config.mjs production`):** Exited `0` with `0` TypeScript errors.
- **Generated release assets:**
  - `main.js` (440,611 bytes)
  - `manifest.json` (374 bytes)
  - `styles.css` (73,090 bytes)

---

## 2. Bugs Found and Fixed

All Markdown safety bugs below were reproduced with failing Vitest tests in `tests/markdownSafety.test.ts` and `tests/features.test.ts` before fixing the source modules:

1. **Lazy block ID injection dropped metadata (`src/core/markdownParser.ts` — `ensureTaskBlockIdInContent`)**
   - *Bug:* Adding a `^tf-xxxxxx` block ID omitted `deadline` (`🎯`), `durationMinutes` (`⏱`), `reminder` (`🔔`), and `createdDate` (`➕`), wiping them from Markdown whenever `ensureBlockId` or `copyTaskLink` ran.
   - *Caught by:* `tests/markdownSafety.test.ts` → `"preserves unknown trailing text when updating recurrence or ensuring blockId"` and `"TaskStore full lifecycle..."`.
   - *Fix:* Passed all parsed metadata fields to `serializeTaskLine` inside `ensureTaskBlockIdInContent`.

2. **Recurrence parser swallowed unknown trailing text (`src/core/markdownParser.ts` — `RECURRENCE_REGEX`)**
   - *Bug:* `RECURRENCE_REGEX` matched until a narrow emoji/hash character set, capturing trailing prose or foreign Obsidian Tasks emojis (e.g., `🛫 2026-12-01` or `(office note)`) into `task.recurrence`, which broke recurrence advancement and dropped unknown text. Using literal astral emojis in `[...]` also risked surrogate-pair character class warnings.
   - *Caught by:* `tests/markdownSafety.test.ts` → `"preserves unknown trailing text when updating recurrence or ensuring blockId"` & `"parse(serialize(task)) is exact identity..."`.
   - *Fix:* Scoped `RECURRENCE_REGEX` to valid recurrence characters bounded by a clean alternation lookahead (`📅`, `✅`, ..., `🛫`, `⏳`, punctuation delimiters, or `\u{1F000}-\u{1FAFF}`).

3. **Multi-line descriptions with blank lines silently truncated on re-parse (`src/core/markdownParser.ts` — `formatDescriptionLines`)**
   - *Bug:* Emitting whitespace-only lines (`"  "`) for blank middle lines in edited descriptions caused `parseMarkdownFile` (which terminates task blocks on blank lines) to drop trailing paragraphs on the next parse.
   - *Caught by:* `tests/markdownSafety.test.ts` → `"round-trips multi-line description including blank middle lines without silent truncation"`.
   - *Fix:* Filtered empty lines in `formatDescriptionLines` so saved non-empty description lines stay contiguous under the task.

4. **Description updates left stale indented code fences (`src/core/markdownParser.ts` — `getDescriptionEndLine`)**
   - *Bug:* `parseMarkdownFile` supported indented fenced code blocks inside task descriptions, but `getDescriptionEndLine` broke on the opening fence line, leaving orphaned fence lines behind on `updateTaskInContent({ description })`.
   - *Caught by:* `tests/markdownSafety.test.ts` → `"handles updateTaskInContent description edits when description contains an indented code fence"`.
   - *Fix:* Tracked nested `innerFence` state in `getDescriptionEndLine` matching `parseMarkdownFile`.

5. **Tab vs. space column slicing corrupted nested bullets (`src/core/markdownParser.ts`, `src/store/taskStore.ts`)**
   - *Bug:* `reorderTaskInContent`, `moveTaskToFile`, `bulkMoveToProject`, and `instantiateTaskTemplate` used `line.slice(indent.length)` by JS string length instead of visual indent columns, which could strip `-` off `\t\t\t- [ ] Tabbed child` when parent indent was 4 spaces (`length === 4`).
   - *Caught by:* `tests/markdownSafety.test.ts` → `"reorderTaskInContent with mixed space parent and tab-indented child preserves child indent and bullet"`.
   - *Fix:* Added column-aware `stripIndentByColumns(line, targetCols)` and applied it across all block extraction and move helpers.

6. **Section moves left indented subtasks attached to wrong parent (`src/core/markdownParser.ts` — `moveTaskToSectionInContent`)**
   - *Bug:* Moving an indented subtask to another `## Section` kept its original indent, causing it to attach as a child of the last task in the destination section.
   - *Caught by:* `tests/markdownSafety.test.ts` → `"moveTaskToSectionInContent normalizes indented task to root inside target section"`.
   - *Fix:* Normalized moved task blocks with `stripIndentByColumns(l, task.indentLevel)`.

7. **Recurrence end conditions failed when combined (`src/core/recurrence.ts` — `parseRecurrenceSpec`)**
   - *Bug:* Combining `until YYYY-MM-DD` and `for N times` (e.g. `every day until 2026-12-31 for 3 times`) failed because `untilMatch` checked EOL `$` before `countMatch` stripped `for N times`.
   - *Caught by:* `tests/markdownSafety.test.ts` → `"recurrence handles month-end rollover, leap years, DST boundaries..."`.
   - *Fix:* Looped stripping trailing `when done`, `until YYYY-MM-DD`, and `for N times` clauses in any order.

8. **Bulk move flattened parent+subtask selection & project duplication cloned `^tf-` IDs (`src/store/taskStore.ts`)**
   - *Bug:* Selecting both parent and child in `bulkMoveToProject` extracted them separately and turned the child into an independent sibling; `duplicateProject` copied existing `^tf-` block IDs, creating duplicate IDs across notes; `undo()`/`redo()` relied on delayed `cachedRead` rather than synchronous cache update.
   - *Caught by:* `tests/markdownSafety.test.ts` → `"bulkMoveToProject keeps parent-child hierarchy intact..."` & `"TaskStore full lifecycle..."`.
   - *Fix:* Added `filterOutNestedDescendants` in `bulkMoveToProject` and `bulkDelete`, added `stripAllBlockIdsInContent` in `duplicateProject`, and updated `rawContentCache`/`fileCache` directly inside `undo()`/`redo()`.

9. **Bulk `Select all` selected entire vault & Bulk Delete / `#` ignored `confirmBeforeDelete` (`src/ui/TaskflowApp.tsx`)**
   - *Bug (code review):* `BulkActionBar` computed `totalVisibleCount` and `onSelectAll` from `snapshot.tasks` rather than the current view's tasks, and bulk/shortcut delete bypassed `confirmBeforeDelete`.
   - *Fix:* Added `visibleViewTasks` memo scoped to the active view and routed bulk/`Delete`/`#` deletions through `ConfirmActionModal` when `confirmBeforeDelete` is enabled.

10. **Touch/mobile hover-only actions, sub-32px tap targets & minor lifecycle/regex hygiene (`styles.css`, `src/store/reminderScheduler.ts`, `src/ui/components/TaskRow.tsx`, `src/core/quickAddParser.ts`, `src/core/quickAddAutocomplete.ts`)**
    - *Bug (code review):* Task row actions, Kanban tools, calendar cell `+`, and sidebar row actions used `opacity: 0` until `:hover`, blocking touch users; buttons were `< 32px` on touch; narrow viewports `< 680px` didn't overlay the sidebar; `ReminderScheduler` initial timeout and `TaskRow` confirm timeout weren't cleared on dispose/unmount; `\-` inside character classes triggered redundant escape warnings.
    - *Fix:* Added `@media (hover: none), (pointer: coarse)` and `.is-mobile` CSS rules keeping actions visible with `>= 32px` hit areas, mobile drawer sidebar overlay below `680px`, timer cleanup on unmount/dispose, and clean character classes.

---

## 3. Features Claimed vs. Reachability Gaps

Audit of `docs/TODOIST_PARITY.md` and `src/` found:
- **Kanban Board Section Actions (Partial / Missing in Board UI):** In `docs/TODOIST_PARITY.md` (and prior Phase 3 commit summary), section actions (collapse, rename, add above/below, drag-reorder) were described generally under Projects. Code inspection shows these are **fully wired in Project List view** (`src/ui/TaskflowApp.tsx`), while **Kanban Board view** (`src/ui/components/KanbanBoard.tsx`) currently only provides **`+ Add section`** on columns and lacks section collapse/rename/add-above-below/reorder UI. Updated `docs/TODOIST_PARITY.md` and `README.md` to reflect this accurately as **Partial**.
- **Board Column Empty State Filter:** In `KanbanBoard.tsx`, empty `"No Section"` columns are intentionally hidden once any `## Section` exists (`visibleSections` filter).
- **Custom Filters Storage:** `docs/TODOIST_PARITY.md` originally proposed a `TodoFlow/Filters.md` note; in code, saved filters live in plugin settings (`data.json` `savedFilters`) rather than a vault Markdown file, while task queries still evaluate solely against Markdown tasks. Updated `docs/TODOIST_PARITY.md` accordingly.
- **Accessibility Partial Coverage:** ARIA roles/labels, modal focus management, `prefers-reduced-motion`, and mobile `>= 32px` touch targets are implemented; multi-column Kanban Board / Calendar grids still rely on standard `Tab` navigation rather than full 2D arrow-key roving focus.
- **Desktop-Only Calendar Source Mode:** Local filesystem ICS paths (`local_path`) intentionally throw a clear message on mobile (`!Platform.isDesktopApp`), whereas `url` and `vault_path` ICS sources + Google public India holidays work cross-platform.

---

## 4. Performance Numbers vs. Thresholds

Measured in `tests/benchmark.test.ts` on a synthetic vault of **10,201 tasks across 300 Markdown files**:

| Metric | Threshold | Measured Result | Status |
| --- | --- | --- | --- |
| **Initial Vault Index (`store.initialize()`)** | `3,000 ms` | **179.65 ms** | ✅ Pass (16.7x under limit) |
| **Single-File Incremental Update + Rebuild** | `50 ms` | **17.41 ms** | ✅ Pass (2.9x under limit) |
| **Custom Filter Query Eval (`(today \| overdue \| 7 days) & p1 & @work`, 820 matches)** | `100 ms` | **39.23 ms** | ✅ Pass (2.5x under limit) |
| **View Switch Compute (filter + date sort + priority group across 10k tasks)** | `100 ms` | **34.38 ms** | ✅ Pass (2.9x under limit) |

*Note on UI virtualization:* `VirtualizedTaskList` windows lists exceeding 80 rows in `renderTaskList` (Inbox, Custom Filters, Priority, Label, Search, and grouped Project views). Ungrouped multi-section Project/Today views and Completed History render flat sections (only active if a single section or single day accumulates hundreds of rows).

---

## 5. Remaining Risks (Ordered by Severity)

1. **Medium — Flat Rendering in Very Large Single-Section / Completed Views:** While `renderTaskList` virtualizes >80 tasks via `VirtualizedTaskList`, a single ungrouped `## Section` with 1,000+ open tasks or `CompletedHistoryView` with "All Completed" across thousands of archived `[x]` lines renders unvirtualized DOM rows.
2. **Medium — Automated UI / DOM Integration Tests Missing for React Components & Modals:** Core parsing, Markdown mutators, `TaskStore`, filters, Quick Add, reminders, and bulk actions are tested under Vitest + `InMemoryVault`, but React UI interactions (`KanbanBoard`, `DatePickerPopover`, `CommandSearchModal`, `TaskDetailModal`, and HTML5 drag events) are verified by TypeScript compilation and manual review rather than rendered DOM/Obsidian e2e tests.
3. **Low — `TaskStore.undo()` Overwrites Full File Content Snapshot:** Undoing restores the exact `patch.before` bytes captured when the mutation ran. If a user externally edits unrelated lines in the same file *after* an action and *before* pressing Undo, `undo()` reverts the file to `patch.before`.
4. **Low — External Section Shifts Before `renameSection` / `insertSection` / `reorderSection`:** Task mutations resolve dynamically via `TaskLocator` (`^tf-id` / raw line), whereas section heading edits pass `headingLine` directly (safe against corrupting non-headings because `HEADING_REGEX` is checked, though two concurrently shifted headings in the same note between render and click are theoretically possible).
5. **Low — Obsidian Automated Scanner Notice on Gated `require("fs")`:** `src/calendar/calendarManager.ts` uses `require("fs")` and `require("path")` strictly behind `if (!Platform.isDesktopApp) throw ...`. Mobile runtime is unaffected, though static scanners that do not evaluate control-flow guards may flag the `require` lines as a review note.

---

## 6. Manual Testing Checklist Before Tagging `1.1.0-beta.9`

Perform on a **test/backup vault** on both **Obsidian Desktop** and **Obsidian Mobile (Android/iOS)**:

### Desktop Checks
1. **Plugin Load & Lifecycle:** Enable TodoFlow; inspect DevTools Console for zero uncaught errors on startup, ribbon open, switch views, and unload/disable plugin.
2. **Obsidian Tasks Coexistence:** Open an existing note containing tasks with foreign markers (`🛫`, `⏳`, `[owner:: name]`, fenced ```` ``` ```` code blocks, CRLF line endings, tabs). Complete, reschedule, and add `[[wikilink]]` (triggers lazy `^tf-`) via TodoFlow, then verify via `git diff` on the vault that unrelated lines/markers/indentation remain untouched.
3. **Drag-and-Drop & Multi-Select:**
   - Reorder a parent task that has an indented description and child subtasks inside a Project List view; confirm child + description move together in Markdown.
   - Drag cards between columns in Board view; drag a task onto a Project in the sidebar; drag a task onto a day pill in **Upcoming**.
   - Select 3 tasks in **Today** using checkboxes/`Shift+Click`, click **Select all** in `BulkActionBar` (verify count matches **Today**, not entire vault), test bulk Reschedule, Priority, Label, Move, and Delete confirmation + Undo (`Ctrl/Cmd+Z`).
4. **Dates, Recurrence & Reminders:**
   - Test Quick Add live highlighting + `#` / `@` / `/` dropdowns (`Review design tomorrow 3pm p1 #Work /ToDo @urgent !15m before for 45m`).
   - Test a recurring task (`every! 2 days` / `every 3rd friday until 2027-01-01`) complete and confirm the next occurrence appears above the `[x] ✅` line.
   - Set a reminder 1 minute from now (`🔔 HH:mm`) and verify Obsidian Notice appears with working `10m`, `1h`, `Tomorrow`, and `Open` buttons.
5. **Views, Filters, Shortcuts & Settings:**
   - Verify `Ctrl/Cmd+K` search, `?` cheat-sheet, `g i` / `g t` / `g u`, `j`/`k`, Karma/Productivity, Labels Manager vault-wide rename (check fenced code blocks aren't modified), and Templates instantiation.
   - Toggle dark/light Obsidian themes and Accent options (`Todoist`, `Obsidian`, `Blue`, `Green`, `Purple`).

### Mobile Checks (iOS / Android)
1. **Startup & Safe Guards:** Confirm plugin enables cleanly (`isDesktopOnly: false`), India Holidays & remote `.ics` URL / `vault_path` work, and adding a `local_path` calendar displays a friendly Desktop-only error without crashing.
2. **Touch & Narrow Screen Layout (`<= 680px`):**
   - Confirm task row action icons, Kanban card icons, sidebar filter edit/star icons, and calendar `+` buttons are visible **without hover**.
   - Confirm checkboxes, row action buttons, toolbar buttons, and sidebar toggles are comfortably tappable (`>= 32px` hit targets) and that the sidebar toggles as an overlay drawer without crushing the main task list.
3. **Modals & Virtual Keyboard:** Open Quick Add modal, DatePickerPopover, and Task Detail Modal on phone portrait mode; ensure inputs focus cleanly and action buttons aren't clipped off-screen.
