export type Priority = 1 | 2 | 3 | 4; // 1 = P1 (Highest), 2 = P2 (High), 3 = P3 (Medium), 4 = P4 (Normal)

export type ViewLayout = "list" | "board" | "calendar";
export type CalendarLayoutMode = "month" | "week";
export type SortField = "default" | "date" | "priority" | "name" | "project" | "added";
export type SortDirection = "asc" | "desc";
export type GroupField = "none" | "date" | "priority" | "label" | "project";

export interface SavedFilter {
  id: string;
  name: string;
  query: string;
  color: string;
  favorite: boolean;
}

export type ViewDensity = "comfortable" | "compact";
export type FontScale = "compact" | "default" | "large";

export interface ViewPreferences {
  layout?: ViewLayout;
  calendarMode?: CalendarLayoutMode;
  density?: ViewDensity;
  sortBy?: SortField;
  sortDirection?: SortDirection;
  groupBy?: GroupField;
  filterPriority?: Priority | "all";
  filterLabel?: string | null;
  showCompleted?: boolean;
  collapsedSidebarSections?: string[];
}

export type ViewType =
  | { kind: "inbox" }
  | { kind: "today" }
  | { kind: "upcoming" }
  | { kind: "calendar" }
  | { kind: "filters" }
  | { kind: "completed" }
  | { kind: "productivity" }
  | { kind: "labels-manager" }
  | { kind: "templates" }
  | { kind: "custom-filter"; filterId: string }
  | { kind: "priority"; priority: Priority }
  | { kind: "label"; label: string }
  | { kind: "project"; filePath: string };

export type TimeFormat = "24h" | "12h";
export type SubtaskAutoCompleteBehavior = "ask" | "complete-all" | "parent-only";
export type ThemeAccent = "todoist" | "obsidian" | "blue" | "green" | "purple";

export interface ShortcutBindings {
  quickAdd: string;
  addTask: string;
  setToday: string;
  datePicker: string;
  edit: string;
  deleteTask: string;
  openDetail: string;
  nextTask: string;
  prevTask: string;
  toggleSelect: string;
  cheatSheet: string;
}

export const DEFAULT_SHORTCUTS: ShortcutBindings = {
  quickAdd: "q",
  addTask: "a",
  setToday: "t",
  datePicker: "d",
  edit: "e",
  deleteTask: "Delete",
  openDetail: "Enter",
  nextTask: "j",
  prevTask: "k",
  toggleSelect: "x",
  cheatSheet: "?",
};

export type ProjectDisplayMode = "list" | "board";

export type CalendarSourceKind = "url" | "local_path" | "vault_path";
export type CalendarProviderLabel = "google" | "microsoft" | "local" | "india";

export type HolidayCategory = "public" | "observance";

export interface HolidayCatalogItem {
  name: string;
  category: HolidayCategory;
  sampleDate?: string;
}

export interface IndiaHolidaysSettings {
  enabled: boolean;
  showPublicHolidays: boolean;
  showObservances: boolean;
  hiddenHolidays: string[];
  catalog: HolidayCatalogItem[];
}

export interface CalendarSourceConfig {
  id: string;
  name: string;
  kind: CalendarSourceKind;
  provider: CalendarProviderLabel;
  /** .ics URL (Google/Outlook secret iCal link or local server), local disk path, or vault path */
  location: string;
  color?: string;
  enabled: boolean;
}

export interface CalendarEvent {
  id: string;
  uid: string;
  sourceId: string;
  provider: CalendarProviderLabel;
  calendarName: string;
  title: string;
  startDate: string; // YYYY-MM-DD
  startTime: string | null; // HH:mm or null for all-day
  endDate: string; // YYYY-MM-DD
  endTime: string | null;
  isAllDay: boolean;
  location?: string;
  description?: string;
  htmlLink?: string;
  color?: string;
  holidayCategory?: HolidayCategory;
}

export interface CalendarTodo {
  id: string;
  uid: string;
  sourceId: string;
  provider: CalendarProviderLabel;
  calendarName: string;
  title: string;
  dueDate: string | null;
  dueTime: string | null;
  priority: Priority;
  completed: boolean;
  completedDate: string | null;
  labels: string[];
  description?: string;
  color?: string;
}

export interface CalendarSettings {
  sources: CalendarSourceConfig[];
  indiaHolidays: IndiaHolidaysSettings;
  autoSyncOnStartup: boolean;
  showCalendarTasksInViews: boolean;
  importedUids: Record<string, string>;
}

export interface TaskItem {
  /** Stable identifier: `^tf-xxxxxx` blockId if present, else `${filePath}:${lineNumber}` */
  id: string;
  /** Optional Obsidian block ID without leading `^` (e.g. `tf-a1b2c3`), added lazily when needed */
  blockId: string | null;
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
  /** Clean task description title */
  title: string;
  /** Indented non-task description lines directly below the task (newline-joined), or empty string */
  description: string;
  /** Checkbox state */
  completed: boolean;
  /** Status character inside [ ], e.g. ' ', 'x', 'X', '-' */
  statusChar: string;
  /** Priority 1 (highest) to 4 (default) */
  priority: Priority;
  /** Due date in YYYY-MM-DD format */
  dueDate: string | null;
  /** Optional due time in HH:mm format */
  dueTime: string | null;
  /** Optional hard deadline in YYYY-MM-DD format (separate from scheduled dueDate) */
  deadline: string | null;
  /** Optional planned duration in minutes (e.g. 45 -> ⏱ 45m) */
  durationMinutes: number | null;
  /** Optional reminder: relative offset ("-30m"), time ("09:00"), or "YYYY-MM-DD HH:mm" */
  reminder: string | null;
  /** Completion date in YYYY-MM-DD format */
  completedDate: string | null;
  /** Creation date in YYYY-MM-DD format (Obsidian Tasks ➕ marker) */
  createdDate: string | null;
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
  /** Line range of this task + its description + any nested subtasks */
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
  color: string | null;
  icon: string | null;
  favorite: boolean;
  archived: boolean;
  folderPath: string;
}

export type QuickAddTokenKind =
  | "date"
  | "time"
  | "priority"
  | "project"
  | "section"
  | "label"
  | "recurrence"
  | "duration"
  | "reminder"
  | "deadline";

export interface QuickAddTokenSpan {
  start: number;
  end: number;
  kind: QuickAddTokenKind;
  text: string;
}

export interface ParsedQuickAdd {
  title: string;
  dueDate: string | null;
  dueTime: string | null;
  deadline: string | null;
  durationMinutes: number | null;
  reminder: string | null;
  priority: Priority;
  labels: string[];
  projectQuery: string | null;
  sectionQuery: string | null;
  recurrence: string | null;
  tokens: QuickAddTokenSpan[];
}

export interface TaskflowSettings {
  inboxPath: string;
  projectsFolder: string;
  templatesFolder: string;
  excludedFolders: string[];
  showCompletedInViews: boolean;
  defaultProjectView: ProjectDisplayMode;
  weekStartsOnMonday: boolean;
  timeFormat: TimeFormat;
  defaultReminder: string | null;
  defaultPriority: Priority;
  smartDateRecognition: boolean;
  subtaskAutoComplete: SubtaskAutoCompleteBehavior;
  themeAccent: ThemeAccent;
  defaultDensity?: ViewDensity;
  fontScale?: FontScale;
  showTaskDescriptions?: boolean;
  dailyGoal: number;
  weeklyGoal: number;
  confirmBeforeDelete: boolean;
  /** Map of project filePath -> preferred display mode ('list' | 'board') */
  projectViewModes: Record<string, ProjectDisplayMode>;
  /** Saved custom Todoist-syntax filters */
  savedFilters: SavedFilter[];
  /** Label color overrides keyed by lowercase label name */
  labelColors: Record<string, string>;
  /** Keyboard shortcuts inside TodoFlow view */
  shortcuts: ShortcutBindings;
  /** Per-view layout, sort, group, filter & show-completed preferences */
  viewPrefs: Record<string, ViewPreferences>;
  calendar: CalendarSettings;
}

export const DEFAULT_SETTINGS: TaskflowSettings = {
  inboxPath: "Inbox.md",
  projectsFolder: "Projects",
  templatesFolder: "Templates/TodoFlow",
  excludedFolders: ["Templates", "Archive", ".trash"],
  showCompletedInViews: false,
  defaultProjectView: "list",
  weekStartsOnMonday: true,
  timeFormat: "24h",
  defaultReminder: null,
  defaultPriority: 4,
  smartDateRecognition: true,
  subtaskAutoComplete: "ask",
  themeAccent: "todoist",
  defaultDensity: "comfortable",
  fontScale: "default",
  showTaskDescriptions: true,
  dailyGoal: 5,
  weeklyGoal: 25,
  confirmBeforeDelete: true,
  projectViewModes: {},
  labelColors: {},
  shortcuts: DEFAULT_SHORTCUTS,
  savedFilters: [
    {
      id: "default-urgent-today",
      name: "Priority 1 & Overdue",
      query: "(today | overdue) & p1",
      color: "#dc4c3e",
      favorite: false,
    },
    {
      id: "default-next-7-days",
      name: "Next 7 days",
      query: "7 days",
      color: "#246fe0",
      favorite: false,
    },
  ],
  viewPrefs: {},
  calendar: {
    sources: [],
    indiaHolidays: {
      enabled: true,
      showPublicHolidays: true,
      showObservances: true,
      hiddenHolidays: [],
      catalog: [],
    },
    autoSyncOnStartup: true,
    showCalendarTasksInViews: true,
    importedUids: {},
  },
};
