# TodoFlow UI Screenshot & Responsive Verification Checklist

Test every screen and state below in **Obsidian Light** and **Obsidian Dark** themes (plus at least one community theme) across three viewport widths:
- **Mobile (`360px`):** Obsidian mobile app or DevTools narrow pane (`<= 680px` drawer + bottom sheet breakpoints)
- **Tablet / Narrow Split (`768px`):** Two-pane Obsidian desktop split (`<= 820px` detail bottom sheet breakpoint)
- **Desktop (`1280px`):** Full Obsidian workspace (`> 820px` docked right detail panel + sidebar)

---

## 1. Navigation, Sidebar & Header
- [ ] **Desktop (`1280px`):** Docked sidebar with `Add task` + Command Search + Shortcuts quick-bar, active view left accent bar, collapsible `Favorites`, `Filters`, `Projects`, and `Labels` sections (refresh view to verify collapse persistence).
- [ ] **Nested Projects:** Open a subfolder project (e.g., `Projects/Work/Backend.md`) and verify the `Projects / Work` breadcrumb trail appears above the header title.
- [ ] **Header Search & View Popover:** Type a query in `Search tasks...` -> live result count badge appears, clear `X` button clears search; open `View` popover -> switch `List / Board / Calendar`, `Sort`, `Group`, `Show completed`, and `Comfortable / Compact` density.
- [ ] **Mobile (`360px`):** Sidebar starts collapsed; tapping the hamburger menu opens the slide-over drawer with `.tf-sidebar-backdrop`; tapping backdrop, pressing `Escape`, or picking a view closes it automatically.

## 2. Core Views
- [ ] **Inbox (List):** Empty state illustration + action when clear; `SkeletonTaskList` briefly on cold load; comfortable `760px` reading column centered on `1280px`.
- [ ] **Today:** Progress ring (`done/total`) in subtitle, sticky `Overdue` section with working `Reschedule` date popover, `Today` group + inline composer.
- [ ] **Upcoming:** Horizontal 7-day strip with task-count dots/badges, month jump picker, week prev/next arrows, click day to jump, drag a task onto a day pill or day section to reschedule.
- [ ] **Board View (Project & Grouped):** Colored column top borders, collapse/expand column header toggle (`ChevronDown/Right`), card hover lift, drag-over drop placeholder, horizontal scroll-snap on `360px`.
- [ ] **Calendar View (`Calendar` sidebar & project `Calendar` layout):** `Calendar grid` vs `Event agenda` toggle; `Month` / `Week` toggle; colored event + task pills; `+N more` overflow button opening the day popover; click a day number to filter to that day; `360px` horizontal grid scroll without squashed columns.
- [ ] **Filters & Labels Page:** Filter search bar (`Search filters and labels...`), inline `Create filter` flow with live query syntax validation and color swatches, cards displaying color accent bars and open counts.

## 3. Task Row, Detail Panel, Modals & Settings
- [ ] **Task Row:** Priority circular checkbox completion animation (instant under `prefers-reduced-motion: reduce`), 1-line truncated description preview (hidden when `Show task descriptions` is off or density is `Compact`), single-line truncating metadata, desktop hover icons + `...` menu (`ArrowUp/Down`, `Escape`, click-outside).
- [ ] **Mobile Touch (`pointer: coarse` / `360px`):** No hidden critical row actions (`...` menu always visible), tap targets `>= 40px` (`checkbox`, `...`, sidebar items, pills, settings swatches).
- [ ] **Task Detail Panel:** Opens as a docked `440px` right panel at `1280px`, and slides up as a bottom sheet with backdrop at `768px` and `360px`. Test inline title/description autosave (`Saving…` -> `Saved`), inline subtask add/toggle/indent, and every clickable metadata rail popover (`Project`, `Date`, `Priority`, `Deadline`, `Labels`, `Duration`, `Reminder`).
- [ ] **Multi-Select & Toast:** Select 2+ tasks -> bottom slide-up Bulk Action Bar appears with upward-opening `Reschedule`, `Priority`, `Label`, `Move` popovers; complete/delete a task -> Undo Toast appears cleanly above the bulk bar and `Undo` restores the Markdown note.
- [ ] **Quick Add & Inline Composer:** Minimal modal by default (`Date`, `Priority`, `Project` clickable pills + collapsed `▸ More details`), `#`/`@`/`/` token highlighting and arrow-key autocomplete, `Shift+Enter` add-another, `Ctrl/Cmd+Enter` & `Escape` in inline composer.
- [ ] **Settings Tab:** Collapsible sections (`General`, `Views & Layout`, `Appearance`, `Calendars`, `India Holidays`, `Shortcuts`, `Advanced`). Verify **Appearance** preset swatches, density, font scale (`Compact | Default | Large`), description toggle, and `Reset appearance`. Verify **Calendars** source cards show masked ICS URLs (`first 30 chars + ...`) with `Reveal`/`Hide` toggle, `password` masking on input, status badges, and 2-step delete confirm.
