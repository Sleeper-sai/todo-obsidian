# TodoFlow UI/UX Overhaul Changelog (`feat/ui-overhaul`)

This overhaul updates only the presentation layer, UI components, modals, settings UI, and scoped stylesheets. **Markdown syntax, task parsing/serialization, store mutations, undo/redo, and recurrence logic are unchanged.**

---

## Changes by Screen & Area

### Design System & UI Primitives (Steps 1 & 7)
- Added scoped design tokens in [styles.css](file:///d:/Project/todoist-obsidian/styles.css) under `.tf-shell`, `.taskflow-quickadd-modal`, `.taskflow-modal`, `.taskflow-settings`, and `.taskflow-reminder-notice`: spacing (`4..32px`), radii (`4..12px`, pill), type scale (`12..24px` with line heights), light/dark elevation shadows, motion durations (`120ms`/`200ms`), z-index layers, and WCAG AA semantic palettes.
- Created reusable primitives in `src/ui/components/primitives/`: `Button` / `IconButton`, `Badge`, `Popover` / `Menu` / `MenuItem` (click-outside, Escape, focus trap, ArrowUp/ArrowDown/Home/End navigation), `Tooltip`, `Toast`, `ModalShell`, `EmptyState`, `SkeletonTaskList`, `SegmentedControl`, and `Checkbox`.
- Removed duplicated ad-hoc controls across modals, board cards, calendar views, bulk bar, completed history, and header toolbars.

### Layout, Navigation & Header (Step 2)
- **Sidebar (`src/ui/components/Sidebar.tsx`):** Replaced sidebar search box with a compact top quick-bar (`Add task`, Command Search icon button, Shortcuts icon button), added left active-item bar, colored project dots, and collapsible `Favorites`, `Filters`, `Projects`, and `Labels` sections persisted per workspace.
- **Mobile Drawer:** At `<= 680px`, sidebar collapses by default and slides over as an accessible drawer with backdrop dismissal and Escape support.
- **Unified Header (`src/ui/TaskflowApp.tsx`):** Added folder breadcrumbs for nested projects, visible header search bar with live result count badge and clear button, and consolidated layout/sort/group/completed/density (`Comfortable | Compact`) into one **View** popover ([ViewOptionsPopover.tsx](file:///d:/Project/todoist-obsidian/src/ui/components/ViewOptionsPopover.tsx)).
- **Content Column:** Constrained list views to a centered `760px` column; expanded Board and Calendar views via `.is-wide-content`.

### Task Row, Detail Panel, Date Picker & Multi-Select (Step 3)
- **Calm Task Row (`src/ui/components/TaskRow.tsx`):** Added completion check animation (`prefers-reduced-motion` aware), subtask indent hairline (`--tf-indent-px`), single-line truncating metadata row, hover/focus drag handle, desktop-only secondary hover actions, and an always-reachable `...` `<Menu>` for desktop & touch parity.
- **Task Detail Panel (`src/ui/components/TaskDetailPanel.tsx`):** Replaced modal-only task editing on row click / `Enter` with a docked `440px` right-side panel on desktop (`> 820px`) and a slide-up bottom sheet on mobile/narrow splits (`<= 820px`), featuring inline autosaving title/description (`Saving…` / `Saved`), inline subtasks, and clickable metadata rail popovers (`Project`, `Date`, `Priority`, `Deadline`, `Labels`, `Duration`, `Reminder`).
- **Date Picker (`src/ui/components/DatePickerPopover.tsx`):** Added `Next week` weekday hints, Arrow-key day navigation crossing month boundaries, and timer cleanup on unmount.
- **Multi-Select Bulk Bar (`src/ui/components/BulkActionBar.tsx`):** Moved to a sticky slide-up bar at the bottom with upward-opening `<Popover>`/`<Menu>` controls (`tf-popover-up`), paired with drag-edge auto-scroll.

### Views Polish (Step 4)
- **Inbox / Today / Upcoming:** Sticky section headers, Today header SVG progress ring (`done/total`), Upcoming horizontal day-strip task dots and cleaned-up scroll timer, and `<EmptyState>` illustrations with primary actions across empty/missing states.
- **Board (`KanbanBoard.tsx`, `GroupedBoard.tsx`):** Colored top-border column accents, column collapse/expand toggles, card hover lift, smooth drag placeholder, and horizontal scroll-snap below `680px`.
- **Calendar (`TaskCalendarLayout.tsx`, `TaskflowApp.tsx`):** `Calendar grid` / `Event agenda` toggle on Calendar view, colored event & task pills, `+N more` overflow popover in month cells, click-a-day filtering, and horizontal grid scroll on `<= 680px`.
- **Filters & Labels:** Filter/label search bar, open count badges, label color accents, and inline `Create filter` builder with live query validation and color swatches.

### Quick Add & Inline Composer (Step 5)
- **Quick Add (`src/modals/QuickAddModal.ts`):** Minimal single-input modal by default with clickable `Date`, `Priority`, and `Project` quick pills, collapsed `▸ More details` drawer, live token highlighting, and autocomplete scroll tracking.
- **Inline Composer (`src/ui/components/InlineTaskComposer.tsx`):** Unified clickable quick pills (`Due date`, `Priority`, `Project`, `More details`), focus preservation on submit, `Ctrl/Cmd+Enter` submit, and `Escape` collapse.

### Settings & Privacy (Step 6)
- **Collapsible Sections (`src/settings/TaskflowSettingTab.ts`):** Grouped into `General`, `Views & Layout`, `Appearance`, `Calendars`, `India Holidays`, `Shortcuts`, and `Advanced`.
- **Appearance Controls:** Added clickable accent color swatches (Todoist Red default + 4 presets), default list density (`Comfortable | Compact`), font size scale (`Compact | Default | Large`), `Show task descriptions in lists` toggle, and `Reset appearance`.
- **Calendar Cards & ICS Privacy:** Displayed sources as cards with provider badges, OK/Error status badges, last-synced time, enable toggle, and 2-step delete confirmation. **Secret ICS URLs are masked by default** (showing at most the first 30 chars + `...`, with `type="password"` on the add input) behind explicit `Reveal` / `Hide` controls.

---

## Quality Gates & Verification (Step 7)

### Data & Store Integrity
- Verified via `git diff --stat e3a18c5..HEAD -- src/core src/store`:
  - `src/core/`: **0 files modified**
  - `src/store/`: only `src/store/reminderScheduler.ts` (`+1/-1` line adding `"taskflow-reminder-notice"` CSS class for styling scope; `taskStore.ts` and `undoManager.ts` unchanged).

### Automated Tests & Build
- `npm test`: **5 test files passed, 55 passed (55)** (`47` core/audit/benchmark tests + `8` jsdom UI/settings tests in [tests/primitives.test.tsx](file:///d:/Project/todoist-obsidian/tests/primitives.test.tsx)).
- `npm run build` (`tsc -noEmit -skipLibCheck && node esbuild.config.mjs production`): **0 TypeScript or esbuild errors**.
- Bundle size (`main.js`):
  - Before UI overhaul (`e3a18c5`): `440,611` bytes
  - After UI overhaul (`8ee37db` + Step 7): `479,419` bytes (`+38,808` bytes / `+8.8%`)

### WCAG AA Contrast Verification (`>= 4.5:1`)
Computed programmatic WCAG 2.1 relative-luminance ratios against Obsidian default light (`#ffffff`) and dark (`#1e1e1e`) backgrounds for every semantic token in `styles.css`:
- **Light (`#ffffff`):** `--tf-accent` (`#c93b2e`, **5.06:1**), `--tf-on-accent` on `--tf-accent-solid` (**5.06:1**), `--tf-p1` (**5.30:1**), `--tf-p2` (**4.83:1**), `--tf-p3` (**6.09:1**), `--tf-today` (**5.50:1**), `--tf-tomorrow` (**5.58:1**), `--tf-upcoming` (**8.14:1**), calendar provider tokens (**5.36:1–8.14:1**), body text (`#222222` **15.91:1**, `#5c5c5c` **6.69:1**).
- **Dark (`#1e1e1e`):** `--tf-accent` (`#ff6b5b`, **5.96:1**), `--tf-p1` (**5.96:1**), `--tf-p2` (**7.87:1**), `--tf-p3` (**6.58:1**), `--tf-today` (**7.41:1**), `--tf-tomorrow` (**7.87:1**), `--tf-upcoming` (**6.90:1**), calendar provider tokens (**6.90:1–9.00:1**), body text (`#dadada` **11.93:1**, `#9e9e9e` **6.22:1**).

### Responsive & Obsidian Compliance
- Checked CSS breakpoints at `360px` (`@media (max-width: 680px)` drawer + snapped board + horizontal calendar scroll), `768px` (`@media (max-width: 820px)` bottom-sheet task detail panel so main column stays wide), and `1280px` (docked sidebar + 760px list or wide board + 440px docked detail panel).
- Verified `0` instances of `!important` or `innerHTML`/`outerHTML`/`insertAdjacentHTML` in `git diff e3a18c5..HEAD -- src/ styles.css`; `manifest.json` keeps `"isDesktopOnly": false`.

---

## Known Limitations & Manual Checks
- Automated tests run in Node/jsdom rather than a live Obsidian Electron/Capacitor shell, so real drag-and-drop feel, Android/iOS touch scrolling, and community theme variable overrides require manual visual checks in Obsidian.
- Use [docs/UI_SCREENSHOT_CHECKLIST.md](file:///d:/Project/todoist-obsidian/docs/UI_SCREENSHOT_CHECKLIST.md) for your desktop (`1280px`, `768px`) and mobile (`360px`) pass before tagging the final release.
