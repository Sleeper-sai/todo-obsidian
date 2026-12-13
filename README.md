# Taskflow for Obsidian

A 100% local-first, Todoist-inspired task manager inside Obsidian built on plain Markdown checkboxes across your vault.

## Features

- **Vault-wide Markdown Sync**: Scans `- [ ]` and `* [ ]` tasks across your vault in real time and writes edits back to the exact line in your Markdown notes.
- **Inbox, Today, Upcoming & Filters**:
  - **Inbox**: Tasks in your configured `Inbox.md` file.
  - **Today**: Overdue tasks (with one-click *Reschedule to Today*) plus tasks due today.
  - **Upcoming**: 14-day agenda plus future tasks with inline adding per day.
  - **Filters & Labels**: Filter by priority (`P1`–`P4`) or `#tag` labels.
- **Projects & Sections (List + Kanban Board)**:
  - Each note containing tasks (or inside your `Projects/` folder) acts as a Project, and Markdown `## Headings` act as Sections.
  - Toggle any project between **List** view and **Kanban Board** view.
  - Drag and drop cards between Kanban columns to move tasks (and their indented subtasks) between `## Heading` sections in the Markdown file.
- **Natural-Language Quick Add**:
  - Open via Ribbon icon, Command Palette (`Taskflow: Quick Add Task`), or inline `+ Add task` buttons.
  - Supports dates (`today`, `tomorrow`, `monday`, `in 3 days`, `jan 15`, `2026-12-25`, `at 2:30pm`), priorities (`p1`–`p4`), labels (`@label` / `#tag`), project/section routing (`#ProjectName` or `+Project/Section`), and recurrence (`every day`, `every weekday`, `every 2 weeks`, `every month`, `every monday`).
- **Recurring Tasks**:
  - Completing a recurring task marks the current occurrence `[x]` with `✅ YYYY-MM-DD` and inserts the next scheduled occurrence directly above it.

## Markdown Format

Compatible with standard Obsidian Tasks emoji conventions:

```markdown
- [ ] Review quarterly goals #work 🔺 🔁 every month 📅 2026-12-15 ⏰ 10:00
```

- Priorities: `🔺` (P1), `⏫` (P2), `🔼` (P3), none (P4)
- Due date: `📅 YYYY-MM-DD`
- Time: `⏰ HH:mm`
- Recurrence: `🔁 every week`
- Completed: `✅ YYYY-MM-DD`

## Development

```bash
npm install
npm test
npm run build
```

To install into an Obsidian vault manually: copy `main.js`, `manifest.json`, and `styles.css` into `<YourVault>/.obsidian/plugins/todoist-obsidian/`, then enable **Taskflow for Obsidian** in **Settings → Community plugins**.
