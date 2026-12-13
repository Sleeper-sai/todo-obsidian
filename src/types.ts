export type Priority = 1 | 2 | 3 | 4; // 1 = P1 (Highest), 2 = P2 (High), 3 = P3 (Medium), 4 = P4 (Normal)

export type ViewType =
  | { kind: "inbox" }
  | { kind: "today" }
  | { kind: "upcoming" }
  | { kind: "filters" }
  | { kind: "priority"; priority: Priority }
  | { kind: "label"; label: string }
  | { kind: "project"; filePath: string };

export type ProjectDisplayMode = "list" | "board";

export interface TaskItem {
  /** Stable identifier derived from filePath + lineNumber (for React keys / selection) */
  id: string;
  /** Vault-relative file path */
  filePath: string;
  /** 0-based line index in the file */
  lineNumber: number;
  /** Original raw line text */
  rawLine: string;
  /** Bullet character ('-' or '*') */
  bullet: "-" | "*";
  /** Leading indentation string */
  indent: string;
  /** Indentation depth in spaces (tabs normalized to 2 spaces) */
  indentLevel: number;
  /** Clean task description without metadata emojis/tags or with tags kept cleanly */
  title: string;
  /** Checkbox state */
  completed: boolean;
  /** Status character inside [ ], e.g. ' ', 'x', 'X' */
  statusChar: string;
  /** Priority 1 (highest) to 4 (default) */
  priority: Priority;
  /** Due date in YYYY-MM-DD format */
  dueDate: string | null;
  /** Optional due time in HH:mm format */
  dueTime: string | null;
  /** Completion date in YYYY-MM-DD format */
  completedDate: string | null;
  /** Recurrence rule string (e.g. "every day", "every 2 weeks") */
  recurrence: string | null;
  /** Labels / tags without leading '#' */
  labels: string[];
  /** Nearest preceding Markdown heading name (section), or null */
  section: string | null;
  /** Heading line number for the section, if any */
  sectionLine: number | null;
  /** Parent task id if indented under another task */
  parentId: string | null;
  /** Line range of this task + any nested subtasks/notes if moved together */
  blockEndLine: number;
}

export interface ProjectSection {
  name: string;
  headingLine: number | null; // null for unsectioned top tasks
  headingLevel: number;
  tasks: TaskItem[];
}

export interface ProjectInfo {
  filePath: string;
  name: string;
  isInbox: boolean;
  sections: ProjectSection[];
  totalOpenCount: number;
  totalCompletedCount: number;
  defaultDisplayMode: ProjectDisplayMode;
}

export interface ParsedQuickAdd {
  title: string;
  dueDate: string | null;
  dueTime: string | null;
  priority: Priority;
  labels: string[];
  projectQuery: string | null;
  sectionQuery: string | null;
  recurrence: string | null;
}

export interface TaskflowSettings {
  inboxPath: string;
  projectsFolder: string;
  excludedFolders: string[];
  showCompletedInViews: boolean;
  defaultProjectView: ProjectDisplayMode;
  weekStartsOnMonday: boolean;
  confirmBeforeDelete: boolean;
  /** Map of project filePath -> preferred display mode ('list' | 'board') */
  projectViewModes: Record<string, ProjectDisplayMode>;
}

export const DEFAULT_SETTINGS: TaskflowSettings = {
  inboxPath: "Inbox.md",
  projectsFolder: "Projects",
  excludedFolders: ["Templates", "Archive", ".trash"],
  showCompletedInViews: false,
  defaultProjectView: "list",
  weekStartsOnMonday: true,
  confirmBeforeDelete: true,
  projectViewModes: {},
};
