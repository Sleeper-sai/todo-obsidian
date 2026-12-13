import { ProjectInfo, SavedFilter, TaskItem } from "../types";

export interface FuzzyMatchResult {
  matched: boolean;
  score: number;
  indices: number[];
}

export type CommandPaletteCategory =
  | "action"
  | "project"
  | "filter"
  | "label"
  | "task";

export interface CommandPaletteItem {
  id: string;
  category: CommandPaletteCategory;
  title: string;
  subtitle?: string;
  score: number;
  task?: TaskItem;
  project?: ProjectInfo;
  filter?: SavedFilter;
  labelName?: string;
  actionId?:
    | "quick-add"
    | "go-inbox"
    | "go-today"
    | "go-upcoming"
    | "go-calendar"
    | "go-history"
    | "go-productivity"
    | "go-labels"
    | "go-templates"
    | "undo"
    | "redo"
    | "shortcuts";
}

/**
 * Computes fuzzy subsequence match score between `query` and `target`.
 */
export function fuzzyMatch(queryRaw: string, target: string): FuzzyMatchResult {
  const query = queryRaw.trim().toLowerCase();
  if (!query) return { matched: true, score: 1, indices: [] };

  const targetLower = target.toLowerCase();
  const exactIdx = targetLower.indexOf(query);
  if (exactIdx !== -1) {
    const indices = Array.from({ length: query.length }, (_, i) => exactIdx + i);
    const boundaryBonus = exactIdx === 0 ? 50 : targetLower[exactIdx - 1] === " " ? 30 : 10;
    return { matched: true, score: 100 + boundaryBonus - exactIdx * 0.2, indices };
  }

  let qi = 0;
  let score = 0;
  let consecutive = 0;
  const indices: number[] = [];

  for (let ti = 0; ti < targetLower.length && qi < query.length; ti++) {
    if (targetLower[ti] === query[qi]) {
      indices.push(ti);
      consecutive++;
      const isBoundary = ti === 0 || /[\s/_#-]/.test(targetLower[ti - 1]);
      score += 10 + consecutive * 5 + (isBoundary ? 12 : 0);
      qi++;
    } else {
      consecutive = 0;
    }
  }

  if (qi < query.length) {
    return { matched: false, score: 0, indices: [] };
  }
  return { matched: true, score: Math.max(1, score - target.length * 0.05), indices };
}

const STATIC_ACTIONS: Omit<CommandPaletteItem, "score">[] = [
  { id: "act:quick-add", category: "action", title: "Quick Add Task", subtitle: "Open Quick Add modal", actionId: "quick-add" },
  { id: "act:inbox", category: "action", title: "Go to Inbox", subtitle: "g i", actionId: "go-inbox" },
  { id: "act:today", category: "action", title: "Go to Today", subtitle: "g t", actionId: "go-today" },
  { id: "act:upcoming", category: "action", title: "Go to Upcoming", subtitle: "g u", actionId: "go-upcoming" },
  { id: "act:calendar", category: "action", title: "Go to Calendar", subtitle: "Events & holidays", actionId: "go-calendar" },
  { id: "act:history", category: "action", title: "Completed Task History", subtitle: "Activity log & uncomplete", actionId: "go-history" },
  { id: "act:productivity", category: "action", title: "Productivity & Karma", subtitle: "Goals, streaks & Karma score", actionId: "go-productivity" },
  { id: "act:labels", category: "action", title: "Manage Labels", subtitle: "Rename, recolor & delete labels", actionId: "go-labels" },
  { id: "act:templates", category: "action", title: "Task & Project Templates", subtitle: "Instantiate Markdown templates", actionId: "go-templates" },
  { id: "act:undo", category: "action", title: "Undo last task action", subtitle: "Ctrl/Cmd+Z", actionId: "undo" },
  { id: "act:redo", category: "action", title: "Redo last task action", subtitle: "Ctrl/Cmd+Shift+Z", actionId: "redo" },
  { id: "act:shortcuts", category: "action", title: "Keyboard Shortcuts Cheat-Sheet", subtitle: "?", actionId: "shortcuts" },
];

/**
 * Searches across actions, projects, saved filters, labels, and tasks using fuzzy matching.
 */
export function searchCommandPalette(
  query: string,
  data: {
    tasks: TaskItem[];
    projects: ProjectInfo[];
    filters: SavedFilter[];
    labels: { name: string; openCount: number }[];
    projectNameMap: Map<string, string>;
  },
  limit = 30
): CommandPaletteItem[] {
  const results: CommandPaletteItem[] = [];
  const trimmed = query.trim();

  for (const act of STATIC_ACTIONS) {
    const m = fuzzyMatch(trimmed, `${act.title} ${act.subtitle ?? ""}`);
    if (m.matched) {
      results.push({ ...act, score: m.score + (trimmed ? 2 : 20) });
    }
  }

  for (const proj of data.projects) {
    if (proj.archived) continue;
    const m = fuzzyMatch(trimmed, proj.name);
    if (m.matched) {
      results.push({
        id: `proj:${proj.filePath}`,
        category: "project",
        title: `${proj.icon ? `${proj.icon} ` : ""}${proj.name}`,
        subtitle: `${proj.totalOpenCount} open`,
        score: m.score + 8,
        project: proj,
      });
    }
  }

  for (const f of data.filters) {
    const m = fuzzyMatch(trimmed, `${f.name} ${f.query}`);
    if (m.matched) {
      results.push({
        id: `filter:${f.id}`,
        category: "filter",
        title: f.name,
        subtitle: f.query,
        score: m.score + 6,
        filter: f,
      });
    }
  }

  for (const lbl of data.labels) {
    const m = fuzzyMatch(trimmed, `#${lbl.name}`);
    if (m.matched) {
      results.push({
        id: `label:${lbl.name}`,
        category: "label",
        title: `#${lbl.name}`,
        subtitle: `${lbl.openCount} open`,
        score: m.score + 4,
        labelName: lbl.name,
      });
    }
  }

  for (const t of data.tasks) {
    const projName = data.projectNameMap.get(t.filePath) ?? "";
    const searchable = `${t.title} ${t.labels.map((l) => `#${l}`).join(" ")} ${projName}`;
    const m = fuzzyMatch(trimmed, searchable);
    if (m.matched) {
      results.push({
        id: `task:${t.id}`,
        category: "task",
        title: t.title,
        subtitle: [
          projName,
          t.dueDate ? `📅 ${t.dueDate}` : "",
          t.completed ? "Completed" : "",
        ]
          .filter(Boolean)
          .join(" · "),
        score: m.score + (t.completed ? -25 : 0),
        task: t,
      });
    }
  }

  results.sort((a, b) => b.score - a.score || a.title.localeCompare(b.title));
  return results.slice(0, limit);
}
