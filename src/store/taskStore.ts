import { App, MarkdownView, Notice, TFile, TFolder, normalizePath } from "obsidian";
import {
  addSectionToContent,
  appendTaskToContent,
  deleteTaskInContent,
  moveTaskToSectionInContent,
  ParsedFileResult,
  parseMarkdownFile,
  serializeTaskLine,
  toggleTaskInContent,
  updateTaskInContent,
} from "../core/markdownParser";
import { getTodayStr } from "../core/dateUtils";
import {
  Priority,
  ProjectDisplayMode,
  ProjectInfo,
  TaskflowSettings,
  TaskItem,
} from "../types";

export interface LabelSummary {
  name: string;
  openCount: number;
}

export interface TaskStoreSnapshot {
  tasks: TaskItem[];
  projects: ProjectInfo[];
  labels: LabelSummary[];
  inboxProject: ProjectInfo | null;
  todayCount: number;
  overdueCount: number;
  inboxCount: number;
  isLoaded: boolean;
}

type Listener = (snapshot: TaskStoreSnapshot) => void;

export class TaskStore {
  private app: App;
  private getSettings: () => TaskflowSettings;
  private saveSettings: () => Promise<void>;
  private fileCache = new Map<string, ParsedFileResult>();
  private listeners = new Set<Listener>();
  private snapshot: TaskStoreSnapshot = {
    tasks: [],
    projects: [],
    labels: [],
    inboxProject: null,
    todayCount: 0,
    overdueCount: 0,
    inboxCount: 0,
    isLoaded: false,
  };
  private rebuildTimer: number | null = null;

  constructor(
    app: App,
    getSettings: () => TaskflowSettings,
    saveSettings: () => Promise<void>
  ) {
    this.app = app;
    this.getSettings = getSettings;
    this.saveSettings = saveSettings;
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    listener(this.snapshot);
    return () => {
      this.listeners.delete(listener);
    };
  }

  getSnapshot(): TaskStoreSnapshot {
    return this.snapshot;
  }

  private emit(): void {
    for (const listener of this.listeners) {
      listener(this.snapshot);
    }
  }

  private isExcluded(filePath: string): boolean {
    const normalized = normalizePath(filePath);
    const settings = this.getSettings();
    for (const folder of settings.excludedFolders) {
      const cleanFolder = normalizePath(folder.trim());
      if (!cleanFolder) continue;
      if (
        normalized === cleanFolder ||
        normalized.startsWith(cleanFolder + "/")
      ) {
        return true;
      }
    }
    return false;
  }

  private isInProjectsFolder(filePath: string): boolean {
    const folder = normalizePath(this.getSettings().projectsFolder.trim());
    if (!folder) return false;
    return filePath.startsWith(folder + "/");
  }

  async initialize(): Promise<void> {
    this.fileCache.clear();
    const files = this.app.vault.getMarkdownFiles();
    await Promise.all(
      files.map(async (file) => {
        if (!this.isExcluded(file.path)) {
          await this.parseAndCacheFile(file);
        }
      })
    );
    this.rebuildSnapshot(true);
  }

  private async parseAndCacheFile(file: TFile): Promise<void> {
    if (this.isExcluded(file.path)) {
      this.fileCache.delete(file.path);
      return;
    }
    try {
      const content = await this.app.vault.cachedRead(file);
      const parsed = parseMarkdownFile(file.path, content);
      this.fileCache.set(file.path, parsed);
    } catch (err) {
      console.error(`Taskflow: failed to parse ${file.path}`, err);
    }
  }

  async handleFileCreatedOrModified(file: TFile): Promise<void> {
    if (file.extension !== "md") return;
    await this.parseAndCacheFile(file);
    this.scheduleRebuild();
  }

  handleFileDeleted(path: string): void {
    if (this.fileCache.delete(path)) {
      this.scheduleRebuild();
    }
  }

  async handleFileRenamed(file: TFile, oldPath: string): Promise<void> {
    this.fileCache.delete(oldPath);
    if (file.extension === "md") {
      await this.parseAndCacheFile(file);
    }
    this.scheduleRebuild();
  }

  refreshFromSettings(): void {
    void this.initialize();
  }

  private scheduleRebuild(): void {
    if (this.rebuildTimer !== null) {
      window.clearTimeout(this.rebuildTimer);
    }
    this.rebuildTimer = window.setTimeout(() => {
      this.rebuildTimer = null;
      this.rebuildSnapshot(true);
    }, 50);
  }

  private rebuildSnapshot(isLoaded: boolean): void {
    const settings = this.getSettings();
    const inboxPath = normalizePath(settings.inboxPath || "Inbox.md");
    const todayStr = getTodayStr();

    const allTasks: TaskItem[] = [];
    const projects: ProjectInfo[] = [];
    let inboxProject: ProjectInfo | null = null;
    const labelMap = new Map<string, number>();

    for (const [filePath, parsed] of this.fileCache.entries()) {
      const isInbox = normalizePath(filePath) === inboxPath;
      const inProjectsDir = this.isInProjectsFolder(filePath);
      const hasTasks = parsed.tasks.length > 0;

      if (!isInbox && !inProjectsDir && !hasTasks) {
        continue;
      }

      allTasks.push(...parsed.tasks);

      for (const task of parsed.tasks) {
        if (!task.completed) {
          for (const label of task.labels) {
            labelMap.set(label, (labelMap.get(label) ?? 0) + 1);
          }
        }
      }

      const fileName = filePath.split("/").pop()?.replace(/\.md$/i, "") ?? filePath;
      const name = parsed.frontmatterProjectName ?? (isInbox ? "Inbox" : fileName);
      const openCount = parsed.tasks.filter((t) => !t.completed).length;
      const compCount = parsed.tasks.filter((t) => t.completed).length;

      const defaultDisplayMode: ProjectDisplayMode =
        settings.projectViewModes[filePath] ??
        parsed.frontmatterDisplayMode ??
        settings.defaultProjectView;

      const info: ProjectInfo = {
        filePath,
        name,
        isInbox,
        sections: parsed.sections,
        totalOpenCount: openCount,
        totalCompletedCount: compCount,
        defaultDisplayMode,
      };

      if (isInbox) {
        inboxProject = info;
      } else {
        projects.push(info);
      }
    }

    projects.sort((a, b) => a.name.localeCompare(b.name));

    const labels: LabelSummary[] = Array.from(labelMap.entries())
      .map(([name, openCount]) => ({ name, openCount }))
      .sort((a, b) => a.name.localeCompare(b.name));

    const openTasks = allTasks.filter((t) => !t.completed);
    const overdueCount = openTasks.filter(
      (t) => t.dueDate !== null && t.dueDate < todayStr
    ).length;
    const todayCount = openTasks.filter(
      (t) => t.dueDate !== null && t.dueDate <= todayStr
    ).length;
    const inboxCount = inboxProject ? inboxProject.totalOpenCount : 0;

    this.snapshot = {
      tasks: allTasks,
      projects,
      labels,
      inboxProject,
      todayCount,
      overdueCount,
      inboxCount,
      isLoaded,
    };
    this.emit();
  }

  private async ensureFile(
    filePath: string,
    initialContent = ""
  ): Promise<TFile> {
    const normalized = normalizePath(filePath);
    const existing = this.app.vault.getAbstractFileByPath(normalized);
    if (existing instanceof TFile) return existing;

    const parts = normalized.split("/");
    if (parts.length > 1) {
      const folderPath = parts.slice(0, -1).join("/");
      const folder = this.app.vault.getAbstractFileByPath(folderPath);
      if (!(folder instanceof TFolder)) {
        await this.app.vault.createFolder(folderPath);
      }
    }
    return await this.app.vault.create(normalized, initialContent);
  }

  resolveProjectPath(projectQuery: string | null): string {
    const settings = this.getSettings();
    const inboxPath = normalizePath(settings.inboxPath || "Inbox.md");
    if (!projectQuery) return inboxPath;

    const q = projectQuery.toLowerCase();
    if (q === "inbox") return inboxPath;

    const match = this.snapshot.projects.find(
      (p) =>
        p.name.toLowerCase() === q ||
        p.filePath.toLowerCase().endsWith(`/${q}.md`) ||
        p.filePath.toLowerCase() === `${q}.md`
    );
    if (match) return match.filePath;

    // Create under projectsFolder if user explicitly targeted a new project
    const folder = normalizePath(settings.projectsFolder || "Projects");
    const safeName = projectQuery.replace(/[\\/:*?"<>|]/g, "-").trim();
    return normalizePath(`${folder}/${safeName}.md`);
  }

  async addTask(params: {
    title: string;
    dueDate?: string | null;
    dueTime?: string | null;
    priority?: Priority;
    labels?: string[];
    recurrence?: string | null;
    filePath?: string | null;
    section?: string | null;
  }): Promise<void> {
    const targetPath = params.filePath
      ? normalizePath(params.filePath)
      : normalizePath(this.getSettings().inboxPath || "Inbox.md");

    const file = await this.ensureFile(targetPath, "");
    const taskLine = serializeTaskLine({
      completed: false,
      title: params.title,
      priority: params.priority ?? 4,
      dueDate: params.dueDate ?? null,
      dueTime: params.dueTime ?? null,
      recurrence: params.recurrence ?? null,
      labels: params.labels ?? [],
    });

    await this.app.vault.process(file, (content) =>
      appendTaskToContent(content, taskLine, params.section ?? null)
    );
    await this.handleFileCreatedOrModified(file);
  }

  async toggleTask(task: TaskItem): Promise<void> {
    const file = this.app.vault.getAbstractFileByPath(task.filePath);
    if (!(file instanceof TFile)) {
      new Notice(`File not found: ${task.filePath}`);
      return;
    }
    const todayStr = getTodayStr();
    await this.app.vault.process(file, (content) =>
      toggleTaskInContent(content, task.lineNumber, todayStr)
    );
    await this.handleFileCreatedOrModified(file);
  }

  async updateTask(
    task: TaskItem,
    updates: Partial<{
      title: string;
      priority: Priority;
      dueDate: string | null;
      dueTime: string | null;
      recurrence: string | null;
      labels: string[];
      completed: boolean;
    }>
  ): Promise<void> {
    const file = this.app.vault.getAbstractFileByPath(task.filePath);
    if (!(file instanceof TFile)) return;
    const todayStr = getTodayStr();
    await this.app.vault.process(file, (content) =>
      updateTaskInContent(content, task.lineNumber, updates, todayStr)
    );
    await this.handleFileCreatedOrModified(file);
  }

  async deleteTask(task: TaskItem): Promise<void> {
    const file = this.app.vault.getAbstractFileByPath(task.filePath);
    if (!(file instanceof TFile)) return;
    await this.app.vault.process(file, (content) =>
      deleteTaskInContent(content, task.lineNumber)
    );
    await this.handleFileCreatedOrModified(file);
  }

  async moveTaskToSection(
    task: TaskItem,
    targetSectionName: string | null
  ): Promise<void> {
    const file = this.app.vault.getAbstractFileByPath(task.filePath);
    if (!(file instanceof TFile)) return;
    await this.app.vault.process(file, (content) =>
      moveTaskToSectionInContent(content, task.lineNumber, targetSectionName)
    );
    await this.handleFileCreatedOrModified(file);
  }

  async addSection(filePath: string, sectionName: string): Promise<void> {
    const file = this.app.vault.getAbstractFileByPath(filePath);
    if (!(file instanceof TFile)) return;
    await this.app.vault.process(file, (content) =>
      addSectionToContent(content, sectionName)
    );
    await this.handleFileCreatedOrModified(file);
  }

  async createProject(
    name: string,
    displayMode: ProjectDisplayMode = "list"
  ): Promise<ProjectInfo | null> {
    const clean = name.replace(/[\\/:*?"<>|]/g, "-").trim();
    if (!clean) return null;

    const folder = normalizePath(this.getSettings().projectsFolder || "Projects");
    const filePath = normalizePath(`${folder}/${clean}.md`);

    const initialContent =
      displayMode === "board"
        ? `---\ntaskflow-view: board\n---\n\n## To Do\n\n## In Progress\n\n## Done\n`
        : `# ${clean}\n\n## To Do\n`;

    const file = await this.ensureFile(filePath, initialContent);
    await this.setProjectDisplayMode(filePath, displayMode);
    await this.handleFileCreatedOrModified(file);
    this.rebuildSnapshot(true);

    return (
      this.snapshot.projects.find((p) => p.filePath === filePath) ?? null
    );
  }

  async setProjectDisplayMode(
    filePath: string,
    mode: ProjectDisplayMode
  ): Promise<void> {
    const settings = this.getSettings();
    settings.projectViewModes[filePath] = mode;
    await this.saveSettings();
    this.rebuildSnapshot(this.snapshot.isLoaded);
  }

  async openTaskInNote(task: TaskItem): Promise<void> {
    const file = this.app.vault.getAbstractFileByPath(task.filePath);
    if (!(file instanceof TFile)) {
      new Notice(`Could not find note: ${task.filePath}`);
      return;
    }
    const leaf = this.app.workspace.getLeaf(false);
    await leaf.openFile(file);
    const view = leaf.view;
    if (view instanceof MarkdownView) {
      view.editor.setCursor({ line: task.lineNumber, ch: 0 });
      view.editor.scrollIntoView(
        {
          from: { line: Math.max(0, task.lineNumber - 2), ch: 0 },
          to: { line: task.lineNumber + 2, ch: 0 },
        },
        true
      );
    }
  }
}
