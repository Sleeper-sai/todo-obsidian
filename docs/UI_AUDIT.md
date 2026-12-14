# TodoFlow UI/UX Audit & Design System Proposal

**Branch:** `feat/ui-overhaul` (branched from `feat/calendar-integration` at `e3a18c5` / `v1.1.0-beta.9`)  
**Scope:** Strictly presentation layer (`src/ui/`, `src/modals/`, `src/views/`, `src/settings/`, `styles.css`). Zero changes to Markdown storage, parser/serializer, `TaskStore` mutations, or recurrence logic.

---

## Part 1: Cross-Cutting Issues Found in Source & CSS

1. **No Token Layer & Hardcoded Accent Bypass:**
   - Although `.tf-shell[data-tf-accent="todoist|blue|green|purple"]` sets `--interactive-accent`, 20+ CSS rules hardcode `#dc4c3e` directly (`.tf-quick-add-btn`, `.tf-nav-item.is-active`, `.tf-board-col.is-drag-over`, `.tf-add-section-btn:hover`, `.tf-mini-cal-day.is-selected`, `.tf-filter-card:hover`, etc.). Choosing Blue, Green, or Purple accents in Settings leaves most highlights red.
2. **Dark/Light Theme Contrast Failures (WCAG AA < 4.5:1):**
   - Foreground semantic hex values (`#058527` today/success green, `#692ec2` upcoming purple, `#ad6200` / `#e67e22` tomorrow/deadline, `#246fe0` P3 blue, `#d1453b` P1/overdue red) are dark-on-light pigments used unmodified on Obsidian dark themes (`--background-primary` ≈ `#1e1e1e`), falling below `4.5:1` contrast (e.g., `#058527` on `#1e1e1e` ≈ `3.1:1`; `#692ec2` on `#1e1e1e` ≈ `2.4:1`).
   - `.tf-undo-toast` uses `background: var(--background-secondary-alt, #1f1f1f)` with `--text-normal`, which can lose contrast or blend in custom dark themes without calibrated border/elevation tokens.
3. **Zero `:focus-visible` Keyboard Rings:**
   - `styles.css` defines zero `:focus-visible` styles; keyboard navigation relies only on browser defaults or `.is-keyboard-focused` outline on task rows.
4. **Fragmented Duplicated Styles & Ad-Hoc Elements:**
   - Competing button classes exist in parallel: `.tf-btn-primary/secondary/danger/ghost`, `.taskflow-btn-primary/secondary`, `.tf-btn-save/cancel`, `.tf-mini-btn`, `.tf-action-btn`, `.tf-icon-btn`, `.tf-icon-btn-sm`, `.tf-switch-btn`, `.tf-view-pill`, `.tf-mode-chip`, `.tf-reschedule-btn`.
   - Badge/chip classes are similarly fragmented across `.tf-chip`, `.taskflow-preview-chip`, `.tf-meta-deadline`, `.tf-meta-duration`, `.tf-meta-reminder`, `.tf-meta-recurrence`, `.tf-cal-provider-pill`, `.tf-cal-synced-pill`, `.tf-goal-badge`.
5. **CSS Scoping Inconsistency & Modal Class Naming:**
   - Most classes use `.tf-*` inside `.tf-shell`, while modals created directly under Obsidian's `.modal-container` (`.taskflow-quickadd-modal`, `.tf-modal`, `.tf-date-popover`, `.tf-ac-dropdown`) must be explicitly scoped under `.tf-shell`, `.taskflow-*`, or `.modal-container .taskflow-*` / `.modal .tf-modal` so nothing leaks into Obsidian core UI.
6. **Missing `aria-label` on Icon-Only Controls & Popover Focus Trap / Keyboard Navigation:**
   - Multiple icon-only buttons (`Sidebar` expand/edit/new-project, `TaskRow` quick actions, `MiniCalendar` prev/next, `KanbanBoard` open note/delete) use `title` without `aria-label`.
   - `ViewOptionsPopover`, `DatePickerPopover`, and `TaskRow` overflow menu lack unified click-outside + `Escape` + arrow-key menu navigation + focus return.
7. **Touch Targets Below 40px Recommendation:**
   - Current `@media (pointer: coarse)` sets `min-width/height: 32px` on several controls, below the `>= 40px` touch comfort target; icon-only buttons in header (`32px`) and sub-controls (`min-cal`, date picker days, row `...` button) need `>= 40px` hit targets under `@media (pointer: coarse)`.

---

## Part 2: Screen-by-Screen UI/UX Audit

### 1. Sidebar (`src/ui/components/Sidebar.tsx`)
- **Hierarchy & State Loss:** Section collapse is only implemented for folder tree nodes (`collapsedFolders`); top-level groups (**Favorites**, **Filters**, **My Projects**, **Labels**) cannot collapse/expand cleanly or persist collapsed state.
- **Density & Truncation:** Adding a task, searching, filters, projects, labels, AND the expanded 42-day MiniCalendar all live inside one vertically scrolling `256px` column (`min-width: 220px`). On average laptops, MiniCalendar pushes Labels/Projects below fold or compresses navigation.
- **Resizing & Mobile Drawer:** Fixed `256px` width cannot be resized by dragging its border. On `<= 680px` (`styles.css`), `.tf-sidebar` becomes `position: absolute` drawer *without a backdrop scrim*, tap-outside-to-close behavior, or slide transition; additionally `sidebarOpen` initializes to `true`, so on phone load the drawer immediately covers the view!
- **Hidden/Cluttered Actions:** Project `MoreHorizontal` and Filter `Star`/`Edit3` sit outside `.tf-nav-item` in `.tf-nav-item-wrap` with uneven padding, and project folder `aria-label` is missing on icon-only `+` / `MoreHorizontal` buttons.
- **Search Placement:** Filter search box is buried inside the sidebar top instead of the main header, forcing users to keep the sidebar open just to filter current view tasks.

### 2. Main Header (`src/ui/TaskflowApp.tsx`)
- **Scattered Controls:** `.tf-header-right` currently shows up to 4 separate control clusters simultaneously (`Calendar Refresh` + `View` popover button + separate `Completed` toggle button + separate `List | Board | Calendar` segmented switch), wrapping awkwardly at `768px` and `360px` widths.
- **Duplicated Toggle:** `Show completed` appears both as a header button and again inside `ViewOptionsPopover`.
- **Missing Search & Breadcrumb:** Nested projects (`Projects/Work/Backend.md`) display only `"Backend"` in `.tf-header-title` with no folder breadcrumb (`Work / Backend`); no header search input with clear button & live result count exists.
- **Missing Density Switch:** No `Compact | Comfortable` density setting in View options.

### 3. Content Container (`src/ui/TaskflowApp.tsx` + `styles.css`)
- **Mixed Column Widths:** `.tf-content` hardcodes `max-width: 900px` for *all* views — slightly wide/loose for calm Todoist-style reading lists (target `~760px`), yet too narrow (`900px`) for multi-column **Board** and **Calendar** layouts unless `.is-board-content` overrides it (Board overrides to `max-width: none`, Calendar layout does not!).

### 4. Inbox View (`src/ui/TaskflowApp.tsx`)
- **Header & Sections:** Flat list header only shows `"Inbox"` without task count badge or sticky section behavior during scroll.
- **Over-wide / Plain Empty State:** Empty Inbox shows only an icon and plain sentence without a quick `+ Add task` action button.

### 5. Today View (`src/ui/TaskflowApp.tsx`)
- **Header & Progress:** Subtitle prints raw JS `toLocaleDateString` + count, missing a Todoist-style **Today progress indicator/ring** (`completed / total today`) and sticky `Overdue` / `Today` section headers while scrolling.
- **Overdue Affordance:** `Overdue` header has a `Reschedule` button, which renders an un-anchored `.tf-date-popover` that can clip at the right edge on narrow viewports because there is no boundary-aware alignment or backdrop close.

### 6. Upcoming View (`src/ui/components/UpcomingView.tsx`)
- **Strip Density & Scroll:** `.tf-upcoming-strip-days` uses a 7-column grid with numeric badge count `.tf-strip-count`; past days in the current week look disabled-ish (`opacity: 0.65`) without clear cursor/affordance differentiation, and drag-to-reschedule highlights the card border in hardcoded `#dc4c3e` rather than accent token.
- **Composer Repetition:** Renders 14 separate `<InlineTaskComposer compact />` triggers — acceptable functionally, though visual spacing between day sections needs sticky headers and cleaner dividers so empty future days don't look visually noisy.
- **Header Alignment:** View-level `Month` input uses native `<input type="month">`, which renders inconsistently across Windows WebView / iOS / Android and has minimal styling (`tf-upcoming-month-input`).

### 7. Calendar Views (`TaskflowApp.tsx` calendar view + `TaskCalendarLayout.tsx` + `MiniCalendar.tsx`)
- **Dedicated Calendar View (`activeView.kind === "calendar"`):** Currently renders a plain chronological list of date headings (`CalendarEventStrip`) instead of the rich **Month / Week** calendar grid (`TaskCalendarLayout` only appears inside Project/Filter layouts!). Users clicking **Calendar** in the sidebar get no grid!
- **`TaskCalendarLayout.tsx` Overflow:** Day cells (`.tf-cal-cell`, `min-height: 92px`) render *all* tasks unconditionally without capping or a `+N more` overflow popover — a day with 8 tasks blows out row height across the entire week row. Hover-only `+` button (`tf-cal-cell-add`) lacks `aria-label` and arrow-key day navigation.
- **`MiniCalendar.tsx`:** Uses a separate styling dialect from `DatePickerPopover` (`tf-mini-cal-*` vs `tf-date-cal-*`), fixed `42` cells even when compact, and `<= 28px` day cells without `40px` touch sizing.

### 8. Filters & Labels Page (`TaskflowApp.tsx` + `LabelsManagerView.tsx` + `FilterModal.ts`)
- **Two Split Pages:** Sidebar **Filters & Labels** (`filters`) shows read-only cards for saved filters, priority 1–3, and labels, while renaming/recoloring/deleting labels is separated into **Manage Labels** (`labels-manager`, only reachable via a tiny gear icon next to Sidebar Labels). Also, Filters & Labels page has no inline search bar and opens a modal for "+ New Filter" instead of offering an optional smooth inline creation flow.
- **Card Grid Polish:** `.tf-filter-cards` lacks color swatch/bar accents, filter delete/edit quick actions on cards, and keyboard focus rings.

### 9. Project List View (`TaskflowApp.tsx` + `VirtualizedTaskList.tsx`)
- **Section Controls:** Hover/focus reveal for `.tf-section-drag-handle` and `.tf-section-menu-wrap` relies on `openSectionMenu` without click-outside / Escape closing! Clicking anywhere else leaves the section dropdown open until you click `...` again!
- **Breadcrumb Missing:** Child notes under `Projects/Work/Backend.md` show `Backend` instead of `Projects / Work / Backend`.

### 10. Project Board View (`src/ui/components/KanbanBoard.tsx` + `GroupedBoard.tsx`)
- **Missing Column Collapse & Color Accents:** Columns (`tf-board-col`) look visually flat (`--background-secondary` with uniform border), lack top/header accent bars or section collapse toggles, and use native browser drag-ghosts with no drop placeholder.
- **Mobile Scroll:** Horizontal board columns (`min-width: 285px`) scroll without `scroll-snap-type: x mandatory` on narrow screens, making swipe-between-columns imprecise on phones.
- **No Click-to-Filter / Empty Column Clarity:** `KanbanBoard.tsx` still duplicates card JSX instead of reusing shared badge/checkbox primitives, and board card `aria-label`s are missing on check/open-note/delete icon buttons.

### 11. Task Row (`src/ui/components/TaskRow.tsx`)
- **Button Overload:** Hovering a task row exposes up to **9 buttons simultaneously** (`Date`, `Today`, `Tmrw`, `Flag`, `Subtask`, `Edit`, `Open Note`, `Delete`, `More ...`) in `.tf-task-actions`, causing horizontal wrapping or crowding against long titles on medium panes (`768px`).
- **Meta Line Wrapping & Truncation:** Meta items (`.tf-task-meta`) wrap across 2–3 jagged lines when dates, deadlines, duration, reminder, recurrence, subtask counts, multiple labels, and project badge are all present instead of a calm single line with clean truncation (`text-overflow: ellipsis`) + description 1-line clamp.
- **Indentation & Subtasks:** Subtasks use raw `marginLeft: indentPx` with no vertical indent-guide hairline connecting parent to children.
- **Completion Feel:** Checkbox switches immediately with zero check-draw or fade/collapse completion transition (and no `prefers-reduced-motion` guard for completion animation).
- **Menu Bugs:** `.tf-task-menu` stays open on outside click / `Escape`, has no arrow-key navigation, and can clip off the bottom of the scroll viewport. Multi-select `.tf-select-box` (`15x15px`) is hard to target cleanly.

### 12. Task Detail View (`src/modals/TaskDetailModal.ts`)
- **Modal vs Todoist Workspace Panel / Mobile Sheet:** Currently implemented only as a centered Obsidian `Modal` (`tf-detail-modal-container`), disconnecting users from the active list and requiring an explicit **"Save changes"** button click (changes are lost on `Escape` / backdrop click!).
- **No Popover-Row Metadata Pattern:** Right column uses raw `<select>`, `<input type="date">`, `<input type="time">`, `<input type="number">`, and plain comma-separated text inputs for Labels and Recurrence instead of clickable Todoist-style rows opening clean popovers with visual chips and autosave-on-blur + `"Saved"` indicator.
- **Subtask Navigation:** Clicking a subtask closes the modal and opens another centered modal instead of smoothly transitioning within the detail panel/sheet.

### 13. Date Picker Popover (`src/ui/components/DatePickerPopover.tsx`)
- **Keyboard & Dismissal Gaps:** No `Escape` to close, no click-outside dismissal, no arrow-key navigation inside the calendar grid or quick list.
- **Layout & Contrast:** Time input & repeat `<select>` sit inside raw stacked rows; `Today` green (`#058527`) and `Tomorrow` amber (`#ad6200`) fail contrast in dark mode; positioning uses static CSS without flipping upward if near bottom edge of scroll view.

### 14. Quick Add Modal (`src/modals/QuickAddModal.ts`)
- **Visual Overload on Open:** `detailsVisible` defaults to **`true`** (`line 317: let detailsVisible = true;`), immediately expanding an 8-field grid of native `<input type="date">`, `<select>`, and raw text inputs under the NLP input—defeating Quick Add's focused Todoist minimal flow!
- **Divergent Styling:** Uses legacy `.taskflow-quickadd-*`, `.taskflow-btn-*`, `.tf-modal-input`, and `.tf-mini-btn` classes separate from React UI primitives.
- **Token Highlighting Backdrop Alignment:** `.tf-hl-backdrop` and `.tf-hl-input` rely on identical font metrics; any font-size change desyncs highlight spans unless locked to shared CSS tokens.
- **Clickable Preview Chips:** Preview chips below input are non-interactive (`<span>`), rather than clickable pills for quick adjustment of Project / Date / Priority.

### 15. Inline Composer (`src/ui/components/InlineTaskComposer.tsx`)
- **Toolbar Visual Noise:** Shows native `<input type="date">`, `Today`, `Tomorrow`, `<select>` priority, `<select>` project, `Details`, `Cancel`, and `Add task` all at once in small raw controls.
- **Shortcut Parity:** `Escape` closes only when autocomplete is not open; `Ctrl/Cmd+Enter` is not wired when details inputs are focused, and uses legacy `.tf-btn-save` / `.tf-btn-cancel` instead of `Button` primitive.

### 16. Settings Tab (`src/settings/TaskflowSettingTab.ts`)
- **Flat Wall of Settings (~660 lines):** Every section (**General**, **Views & Layout**, **Dates/Defaults/Theme**, **Productivity Goals**, **Keyboard Shortcuts**, **Calendars**, **India Holidays**) renders expanded simultaneously in a single huge page — forcing massive scrolling (especially once India Holidays catalog expands 50+ holiday toggles).
- **Missing Appearance Controls:** Only exposes `Theme accent`; lacks **Density** (`Compact` / `Comfortable`), **Font size scale**, **Show/hide task descriptions**, and **Reset appearance** button.
- **Secret ICS URL Security Exposure:** `setting.setDesc(src.location)` displays users' **Google Calendar secret iCal URLs and Outlook private ICS links in plain text**! Must be masked (`first 30 chars + "..."`) with an explicit eye/Reveal toggle button.
- **Calendar Source Rows:** Rendered as plain text `Setting` rows without provider icon badge, status pill (`OK` / `Error: ...`), last-synced timestamp, or delete confirmation.

### 17. Empty States & Loading States (`src/ui/TaskflowApp.tsx` & views)
- **Plain Empty States:** Views use bare `<div className="tf-empty-state"><Icon /><p>...</p></div>` with muted text only and zero action buttons (e.g., `+ Add task`, `Configure calendar`, `Clear filter`).
- **Plain Text Loader:** Initial index shows raw `<div className="tf-loading">Scanning vault tasks...</div>` with no skeleton rows or visual structure, causing a harsh layout pop when tasks appear.

---

## Part 3: Proposed Design System (for Step 1)

### A. Single Token Layer (`styles.css`, scoped under `.tf-shell`, `.taskflow-quickadd-modal`, and `.tf-modal`)

1. **Spacing Scale:** `--tf-space-1: 4px`, `--tf-space-2: 8px`, `--tf-space-3: 12px`, `--tf-space-4: 16px`, `--tf-space-6: 24px`, `--tf-space-8: 32px`
2. **Radius Scale:** `--tf-radius-sm: 4px`, `--tf-radius-md: 6px`, `--tf-radius-lg: 8px`, `--tf-radius-xl: 12px`, `--tf-radius-pill: 999px`
3. **Typography Scale (with line heights):**
   - `--tf-text-xs: 12px` (`16px`), `--tf-text-sm: 13px` (`18px`), `--tf-text-base: 14px` (`20px`), `--tf-text-md: 16px` (`24px`), `--tf-text-lg: 20px` (`28px`), `--tf-text-xl: 24px` (`32px`)
4. **Elevation (Light & Dark aware):**
   - `--tf-shadow-sm`, `--tf-shadow-md`, `--tf-shadow-lg` (subtle soft shadows on `.theme-light`, deeper shadows + hairline border contrast on `.theme-dark`)
5. **Transitions & Easing:** `--tf-dur-fast: 120ms`, `--tf-dur-normal: 200ms`, `--tf-ease: cubic-bezier(0.2, 0.8, 0.2, 1)`
6. **Z-Index Scale:** `--tf-z-sticky: 10`, `--tf-z-drawer: 40`, `--tf-z-popover: 50`, `--tf-z-toast: 60`, `--tf-z-sheet: 70`
7. **Theme-Calibrated Semantic Colors (Light & Dark `.theme-light` / `.theme-dark` variants checked for `>= 4.5:1` AA contrast):**
   - Accent: `--tf-accent` / `--tf-accent-hover` / `--tf-accent-soft` / `--tf-on-accent` (default Todoist red; overrides cleanly via `data-tf-accent="todoist|obsidian|blue|green|purple"`)
   - Priorities: `--tf-p1`, `--tf-p2`, `--tf-p3`, `--tf-p4` (+ soft tint variants)
   - Status: `--tf-overdue`, `--tf-today`, `--tf-upcoming`, `--tf-success`, `--tf-warning`
   - Calendar providers: `--tf-cal-google`, `--tf-cal-microsoft`, `--tf-cal-local`, `--tf-cal-india`
   - Surfaces & Text: strictly mapped to `--background-primary`, `--background-secondary`, `--background-modifier-hover`, `--background-modifier-border`, `--text-normal`, `--text-muted`, `--text-faint`

### B. Reusable Primitives (`src/ui/components/primitives/`)
All React components + matching `.tf-shell` / `.tf-modal` CSS classes:
1. **`Button`**: `variant` (`"primary" | "secondary" | "ghost" | "danger"`), `size` (`"xs" | "sm" | "md"`), `loading` state with spinner, full `disabled` & `:focus-visible` ring.
2. **`IconButton`**: Required `ariaLabel`, optional `active`/`danger`/`size`, enforces `>= 40px` tap target on `@media (pointer: coarse)`.
3. **`Badge` / `Chip`**: Semantic tones (`neutral`, `accent`, `p1`–`p4`, `today`, `overdue`, `upcoming`, `deadline`, `duration`, `reminder`, `recurrence`, provider tones), optional `onRemove` or click action.
4. **`Popover` / `Menu`**: Click-outside dismissal, `Escape` close + focus restoration, `Tab` focus containment for dialog popovers, arrow-key (`ArrowDown` / `ArrowUp` / `Home` / `End`) item navigation for menus.
5. **`Tooltip`**: Accessible CSS/React tooltip wrapper (`title` fallback + visual hint on hover/focus without blocking clicks).
6. **`Toast`**: Elevated semantic notification bar supporting `Undo` CTA and dismiss button (`role="status"`).
7. **`ModalShell`**: Shared header/body/footer layout wrapper for React dialogs & slide-over panels.
8. **`EmptyState`**: Lightweight inline SVG / `lucide-react` visual mark + title + description + primary action `Button`.
9. **`Skeleton`**: Reusable animated (reduced-motion safe) loading row & card placeholders (`SkeletonTaskList`).
10. **`SegmentedControl`**: Keyboard-accessible (`role="radiogroup"` / Arrow navigation) switcher replacing `.tf-view-switch` & `.tf-view-layout-pills`.
11. **`Checkbox`**: Semantic priority ring / check-draw animation (`P1`–`P4`) + compact square multi-select variant (`variant="priority" | "select"`), `>= 40px` touch hit area via `::after` under `@media (pointer: coarse)`.

### C. Incremental Rollout Plan
- **Step 1:** Token layer + primitives + replace duplicated one-off button/chip/toast/empty/skeleton/checkbox styles cleanly across existing components; verify 47 tests & build pass; pause for user approval.
- **Step 2:** Layout & Navigation (collapsible/resizable sidebar with persisted state, mobile slide-over drawer + backdrop, unified header search + single View popover + density + project breadcrumbs).
- **Step 3:** Task Row calm single meta line, check-draw complete animation, indent guides, auto-scroll drag, slide-up BulkActionBar, right-side Task Detail panel / mobile bottom sheet with autosave + popover rows, enhanced DatePickerPopover.
- **Step 4:** Inbox/Today/Upcoming headers & Today progress ring, EmptyState illustrations + Skeleton loader, Board polish + collapse + snap scroll, Calendar view grid + `+N more` popover, Filters & Labels grid + inline create.
- **Step 5:** Minimal Quick Add modal ("More details" toggle, clickable chips) & polished Inline Composer.
- **Step 6:** Settings tab collapsible groups, masked ICS URLs with reveal, calendar status cards, Appearance controls (density, font scale, descriptions toggle, reset).
- **Step 7:** `@testing-library/react` + `jsdom` primitive tests, `>= 4.5:1` contrast verification in light & dark themes, responsive verification at `360px`/`768px`/`1280px`, `docs/UI_SCREENSHOT_CHECKLIST.md`, bundle size check, and `UI_CHANGELOG.md`.
