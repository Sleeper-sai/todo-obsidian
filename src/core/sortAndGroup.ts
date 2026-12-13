import {
  GroupField,
  SortDirection,
  SortField,
  TaskItem,
} from "../types";
import { addDays, formatHumanDate } from "./dateUtils";

export interface TaskGroup {
  key: string;
  label: string;
  tasks: TaskItem[];
  isOverdue?: boolean;
}

/**
 * Sorts tasks according to Todoist-style Sort preferences (`default`, `date`,
 * `priority`, `name`, `project`, `added`) while keeping completed tasks after open ones.
 */
export function sortTasksList(
  tasks: TaskItem[],
  sortBy: SortField = "default",
  direction: SortDirection = "asc",
  projectNameMap: Map<string, string> = new Map()
): TaskItem[] {
  const dir = direction === "desc" ? -1 : 1;

  return [...tasks].sort((a, b) => {
    if (a.completed !== b.completed) return a.completed ? 1 : -1;

    let cmp = 0;
    switch (sortBy) {
      case "priority":
        cmp = a.priority - b.priority;
        break;
      case "name":
        cmp = a.title.localeCompare(b.title);
        break;
      case "project": {
        const pa = projectNameMap.get(a.filePath) ?? a.filePath;
        const pb = projectNameMap.get(b.filePath) ?? b.filePath;
        cmp = pa.localeCompare(pb);
        break;
      }
      case "added": {
        const ca = a.createdDate ?? "9999-99-99";
        const cb = b.createdDate ?? "9999-99-99";
        cmp = ca.localeCompare(cb);
        break;
      }
      case "date":
      case "default":
      default: {
        if (a.dueDate && b.dueDate && a.dueDate !== b.dueDate) {
          cmp = a.dueDate.localeCompare(b.dueDate);
        } else if (a.dueDate && !b.dueDate) {
          cmp = -1;
        } else if (!a.dueDate && b.dueDate) {
          cmp = 1;
        } else if (sortBy === "default") {
          cmp = a.priority - b.priority;
        }
        break;
      }
    }

    if (cmp !== 0) return cmp * dir;
    if (a.priority !== b.priority) return a.priority - b.priority;
    return a.lineNumber - b.lineNumber;
  });
}

/**
 * Groups tasks into Todoist-style buckets (`none`, `date`, `priority`, `label`, `project`).
 */
export function groupTasksList(
  tasks: TaskItem[],
  groupBy: GroupField,
  todayStr: string,
  projectNameMap: Map<string, string> = new Map()
): TaskGroup[] {
  if (groupBy === "none") {
    return [{ key: "all", label: "Tasks", tasks }];
  }

  const buckets = new Map<string, TaskGroup>();

  const ensureBucket = (key: string, label: string, isOverdue = false) => {
    let g = buckets.get(key);
    if (!g) {
      g = { key, label, tasks: [], isOverdue };
      buckets.set(key, g);
    }
    return g;
  };

  if (groupBy === "date") {
    const tomorrow = addDays(todayStr, 1);
    for (const t of tasks) {
      if (!t.dueDate) {
        ensureBucket("no-date", "No date").tasks.push(t);
      } else if (!t.completed && t.dueDate < todayStr) {
        ensureBucket("overdue", "Overdue", true).tasks.push(t);
      } else if (t.dueDate === todayStr) {
        ensureBucket(`date:${t.dueDate}`, "Today").tasks.push(t);
      } else if (t.dueDate === tomorrow) {
        ensureBucket(`date:${t.dueDate}`, "Tomorrow").tasks.push(t);
      } else {
        ensureBucket(
          `date:${t.dueDate}`,
          `${formatHumanDate(t.dueDate, todayStr)} (${t.dueDate})`
        ).tasks.push(t);
      }
    }
    return Array.from(buckets.values()).sort((a, b) => {
      if (a.key === "overdue") return -1;
      if (b.key === "overdue") return 1;
      if (a.key === "no-date") return 1;
      if (b.key === "no-date") return -1;
      return a.key.localeCompare(b.key);
    });
  }

  if (groupBy === "priority") {
    const labels: Record<number, string> = {
      1: "Priority 1 (Urgent)",
      2: "Priority 2 (High)",
      3: "Priority 3 (Medium)",
      4: "Priority 4 (Normal)",
    };
    for (const t of tasks) {
      ensureBucket(`p${t.priority}`, labels[t.priority]).tasks.push(t);
    }
    return Array.from(buckets.values()).sort((a, b) =>
      a.key.localeCompare(b.key)
    );
  }

  if (groupBy === "label") {
    for (const t of tasks) {
      if (t.labels.length === 0) {
        ensureBucket("no-label", "No labels").tasks.push(t);
      } else {
        for (const lbl of t.labels) {
          ensureBucket(`#${lbl.toLowerCase()}`, `#${lbl}`).tasks.push(t);
        }
      }
    }
    return Array.from(buckets.values()).sort((a, b) => {
      if (a.key === "no-label") return 1;
      if (b.key === "no-label") return -1;
      return a.label.localeCompare(b.label);
    });
  }

  // project
  for (const t of tasks) {
    const pName =
      projectNameMap.get(t.filePath) ??
      (t.filePath.split("/").pop()?.replace(/\.md$/i, "") || "Inbox");
    ensureBucket(t.filePath, pName).tasks.push(t);
  }
  return Array.from(buckets.values()).sort((a, b) =>
    a.label.localeCompare(b.label)
  );
}
