import { App, MarkdownView, Notice, TFile, TFolder, normalizePath } from "obsidian";
import {
  addSectionToContent,
  addSubtaskToContent,
  appendTaskToContent,
  changeTaskIndentInContent,
  deleteLabelInContent,
  deleteTaskInContent,
  duplicateTaskInContent,
  ensureTaskBlockIdInContent,
  extractTaskBlockLines,
  insertSectionInContent,
  moveTaskToSectionInContent,
  ParsedFileResult,
  parseMarkdownFile,
  renameLabelInContent,
  renameSectionInContent,
  reorderSectionInContent,
  reorderTaskInContent,
  resolveTaskLineNumber,
  serializeTaskLine,
  stripAllBlockIdsInContent,
  stripIndentByColumns,
  TaskLocator,
  toggleTaskInContent,
  updateFrontmatterInContent,
  updateTaskInContent,
} from "../core/markdownParser";
import { getTodayStr } from "../core/dateUtils";
import { instantiateTemplateContent } from "../core/templates";
import {
  Priority,
  ProjectDisplayMode,
  ProjectInfo,
  SavedFilter,
  TaskflowSettings,
  TaskItem,
  ViewPreferences,
} from "../types";
import { FilePatchSnapshot, UndoManager } from "./undoManager";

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

function toLocator(task: TaskItem): TaskLocator {
  return {
    blockId: task.blockId,
    lineNumber: task.lineNumber,
    rawLine: task.rawLine,
    title: task.title,
  };
}

export class TaskStore {
  private app: App;
  private getSettings: () => TaskflowSettings;
  private saveSettings: () => Promise<void>;
  private fileCache = new Map<string, ParsedFileResult>();
  private rawContentCache = new Map<string, string>();
  private listeners = new Set<Listener>();
  readonly undoManager = new UndoManager();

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

  dispose(): void {
    if (this.rebuildTimer !== null) {
      window.clearTimeout(this.rebuildTimer);
      this.rebuildTimer = null;
    }
    this.fileCache.clear();
    this.rawContentCache.clear();
    this.undoManager.dispose();
    this.listeners.clear();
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
    this.rawContentCache.clear();
    const files = this.app.vault.getMarkdownFiles();
    const batchSize = 50;
    for (let i = 0; i < files.length; i += batchSize) {
      const slice = files.slice(i, i + batchSize);
      await Promise.all(
        slice.map(async (file) => {
          if (!this.isExcluded(file.path)) {
            await this.parseAndCacheFile(file);
          }
        })
      );
    }
    this.rebuildSnapshot(true);
  }

  private async parseAndCacheFile(file: TFile): Promise<boolean> {
    if (this.isExcluded(file.path)) {
      const had = this.fileCache.delete(file.path);
      this.rawContentCache.delete(file.path);
      return had;
    }
    try {
      const content = await this.app.vault.cachedRead(file);
      if (this.rawContentCache.get(file.path) === content) {
        return false;
      }
      const parsed = parseMarkdownFile(file.path, content);
      this.rawContentCache.set(file.path, content);
      this.fileCache.set(file.path, parsed);
      return true;
    } catch (err) {
      console.error(`TodoFlow: failed to parse ${file.path}`, err);
      return false;
    }
  }

  async handleFileCreatedOrModified(file: TFile): Promise<void> {
    if (file.extension !== "md") return;
    const changed = await this.parseAndCacheFile(file);
    if (changed) {
      this.scheduleRebuild();
    }
  }

  handleFileDeleted(path: string): void {
    this.rawContentCache.delete(path);
    if (this.fileCache.delete(path)) {
      this.scheduleRebuild();
    }
  }

  async handleFileRenamed(file: TFile, oldPath: string): Promise<void> {
    this.fileCache.delete(oldPath);
    this.rawContentCache.delete(oldPath);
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
    const delay = this.fileCache.size > 400 ? 150 : 50;
    this.rebuildTimer = window.setTimeout(() => {
      this.rebuildTimer = null;
      this.rebuildSnapshot(true);
    }, delay);
  }

  private rebuildSnapshot(isLoaded: boolean): void {
    const settings = this.getSettings();
    const inboxPath = normalizePath(settings.inboxPath || "Inbox.md");
    const todayStr = getTodayStr();

    const allTasks: TaskItem[] = [];
    const projects: ProjectInfo[] = [];
    let inboxProject: ProjectInfo | null = null;
    const labelMap = new Map<string, number>();
    let overdueCount = 0;
    let todayCount = 0;

    for (const [filePath, parsed] of this.fileCache.entries()) {
      const isInbox = normalizePath(filePath) === inboxPath;
      const inProjectsDir = this.isInProjectsFolder(filePath);
      const hasTasks = parsed.tasks.length > 0;

      if (!isInbox && !inProjectsDir && !hasTasks) {
        continue;
      }

      let openCount = 0;
      let compCount = 0;

      for (const task of parsed.tasks) {
        allTasks.push(task);
        if (task.completed) {
          compCount++;
        } else {
          openCount++;
          for (const label of task.labels) {
            labelMap.set(label, (labelMap.get(label) ?? 0) + 1);
          }
          if (task.dueDate !== null) {
            if (task.dueDate < todayStr) overdueCount++;
            if (task.dueDate <= todayStr) todayCount++;
          }
        }
      }

      const fileName = filePath.split("/").pop()?.replace(/\.md$/i, "") ?? filePath;
      const name = parsed.frontmatterProjectName ?? (isInbox ? "Inbox" : fileName);

      const defaultDisplayMode: ProjectDisplayMode =
        settings.projectViewModes[filePath] ??
        parsed.frontmatterDisplayMode ??
        settings.defaultProjectView;

      const folderPath = filePath.includes("/")
        ? filePath.slice(0, filePath.lastIndexOf("/"))
        : "";

      const info: ProjectInfo = {
        filePath,
        name,
        isInbox,
        sections: parsed.sections,
        totalOpenCount: openCount,
        totalCompletedCount: compCount,
        defaultDisplayMode,
        color: parsed.frontmatterColor,
        icon: parsed.frontmatterIcon,
        favorite: parsed.frontmatterFavorite,
        archived: parsed.frontmatterArchived,
        folderPath,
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
      let acc = "";
      for (let i = 0; i < parts.length - 1; i++) {
        acc = acc ? `${acc}/${parts[i]}` : parts[i];
        const folder = this.app.vault.getAbstractFileByPath(acc);
        if (!(folder instanceof TFolder)) {
          await this.app.vault.createFolder(acc);
        }
      }
    }
    return await this.app.vault.create(normalized, initialContent);
  }

  private async processFileWithSnapshot(
    file: TFile,
    transform: (content: string) => string
  ): Promise<FilePatchSnapshot | null> {
    let before = "";
    let after = "";
    await this.app.vault.process(file, (content) => {
      // Conflict guard: if file changed externally since last cache read, re-parse fresh state before transforming
      if (this.rawContentCache.get(file.path) !== content) {
        const reparsed = parseMarkdownFile(file.path, content);
        this.rawContentCache.set(file.path, content);
        this.fileCache.set(file.path, reparsed);
      }
      before = content;
      after = transform(content);
      if (after !== before) {
        this.rawContentCache.set(file.path, after);
        this.fileCache.set(file.path, parseMarkdownFile(file.path, after));
      }
      return after;
    });
    this.scheduleRebuild();
    if (before === after) return null;
    return { filePath: file.path, before, after };
  }

  resolveProjectPath(projectQuery: string | null): string {
    const settings = this.getSettings();
    const inboxPath = normalizePath(settings.inboxPath || "Inbox.md");
    if (!projectQuery) return inboxPath;

    const q = projectQuery.toLowerCase();
    const qNorm = q.replace(/-/g, " ");
    if (q === "inbox") return inboxPath;

    const match = this.snapshot.projects.find(
      (p) =>
        p.name.toLowerCase() === q ||
        p.name.replace(/-/g, " ").toLowerCase() === qNorm ||
        p.filePath.toLowerCase().endsWith(`/${q}.md`) ||
        p.filePath.toLowerCase() === `${q}.md`
    );
    if (match) return match.filePath;

    const folder = normalizePath(settings.projectsFolder || "Projects");
    const safeName = projectQuery.replace(/[\\/:*?"<>|]/g, "-").trim();
    return normalizePath(`${folder}/${safeName}.md`);
  }

  getSubtasks(parentTask: TaskItem): TaskItem[] {
    return this.snapshot.tasks.filter(
      (t) => t.filePath === parentTask.filePath && t.parentId === parentTask.id
    );
  }

  getDescendantTasks(parentTask: TaskItem): TaskItem[] {
    return this.snapshot.tasks.filter(
      (t) =>
        t.filePath === parentTask.filePath &&
        t.lineNumber > parentTask.lineNumber &&
        t.lineNumber <= parentTask.blockEndLine
    );
  }

  async undo(): Promise<boolean> {
    const entry = this.undoManager.popUndo();
    if (!entry) return false;

    for (const patch of [...entry.patches].reverse()) {
      const file = this.app.vault.getAbstractFileByPath(patch.filePath);
      if (file instanceof TFile) {
        await this.app.vault.process(file, () => patch.before);
        this.rawContentCache.set(file.path, patch.before);
        this.fileCache.set(file.path, parseMarkdownFile(file.path, patch.before));
      }
    }
    this.rebuildSnapshot(true);
    this.undoManager.showToast(`Undid: ${entry.label}`, false);
    return true;
  }

  async redo(): Promise<boolean> {
    const entry = this.undoManager.popRedo();
    if (!entry) return false;

    for (const patch of entry.patches) {
      const file = this.app.vault.getAbstractFileByPath(patch.filePath);
      if (file instanceof TFile) {
        await this.app.vault.process(file, () => patch.after);
        this.rawContentCache.set(file.path, patch.after);
        this.fileCache.set(file.path, parseMarkdownFile(file.path, patch.after));
      }
    }
    this.rebuildSnapshot(true);
    this.undoManager.showToast(`Redid: ${entry.label}`, false);
    return true;
  }

  async addTask(params: {
    title: string;
    description?: string;
    dueDate?: string | null;
    dueTime?: string | null;
    deadline?: string | null;
    durationMinutes?: number | null;
    reminder?: string | null;
    priority?: Priority;
    labels?: string[];
    recurrence?: string | null;
    filePath?: string | null;
    section?: string | null;
  }): Promise<void> {
    const targetPath = params.filePath
      ? normalizePath(params.filePath)
      : normalizePath(this.getSettings().inboxPath || "Inbox.md");

    const settings = this.getSettings();
    const effectiveReminder =
      params.reminder !== undefined
        ? params.reminder
        : params.dueDate && settings.defaultReminder
          ? settings.defaultReminder
          : null;

    const file = await this.ensureFile(targetPath, "");
    const taskLine = serializeTaskLine({
      completed: false,
      title: params.title,
      priority: params.priority ?? settings.defaultPriority ?? 4,
      dueDate: params.dueDate ?? null,
      dueTime: params.dueTime ?? null,
      deadline: params.deadline ?? null,
      durationMinutes: params.durationMinutes ?? null,
      reminder: effectiveReminder,
      createdDate: getTodayStr(),
      recurrence: params.recurrence ?? null,
      labels: params.labels ?? [],
    });

    const descLines =
      params.description && params.description.trim()
        ? params.description
            .split(/\r?\n/)
            .map((l) => `  ${l.trimEnd()}`)
            .join("\n")
        : "";
    const block = descLines ? `${taskLine}\n${descLines}` : taskLine;

    const patch = await this.processFileWithSnapshot(file, (content) =>
      appendTaskToContent(content, block, params.section ?? null)
    );
    if (patch) {
      this.undoManager.push(`Added "${params.title}"`, [patch]);
    }
  }

  async toggleTask(
    task: TaskItem,
    options: { completeChildren?: boolean } = {}
  ): Promise<void> {
    const file = this.app.vault.getAbstractFileByPath(task.filePath);
    if (!(file instanceof TFile)) {
      new Notice(`File not found: ${task.filePath}`);
      return;
    }
    const todayStr = getTodayStr();
    const locator = toLocator(task);
    const patch = await this.processFileWithSnapshot(file, (content) =>
      toggleTaskInContent(content, locator, todayStr, options)
    );
    if (patch) {
      const verb = task.completed ? "Reopened" : "Completed";
      this.undoManager.push(`${verb} "${task.title}"`, [patch]);
    }
  }

  async updateTask(
    task: TaskItem,
    updates: Partial<{
      title: string;
      description: string;
      priority: Priority;
      dueDate: string | null;
      dueTime: string | null;
      deadline: string | null;
      durationMinutes: number | null;
      reminder: string | null;
      recurrence: string | null;
      labels: string[];
      completed: boolean;
    }>
  ): Promise<void> {
    const file = this.app.vault.getAbstractFileByPath(task.filePath);
    if (!(file instanceof TFile)) return;
    const todayStr = getTodayStr();
    const locator = toLocator(task);
    const patch = await this.processFileWithSnapshot(file, (content) =>
      updateTaskInContent(content, locator, updates, todayStr)
    );
    if (patch) {
      const label =
        updates.dueDate !== undefined
          ? `Rescheduled "${task.title}"`
          : `Updated "${task.title}"`;
      this.undoManager.push(label, [patch]);
    }
  }

  async deleteTask(task: TaskItem): Promise<void> {
    const file = this.app.vault.getAbstractFileByPath(task.filePath);
    if (!(file instanceof TFile)) return;
    const locator = toLocator(task);
    const patch = await this.processFileWithSnapshot(file, (content) =>
      deleteTaskInContent(content, locator)
    );
    if (patch) {
      this.undoManager.push(`Deleted "${task.title}"`, [patch]);
    }
  }

  async duplicateTask(task: TaskItem): Promise<void> {
    const file = this.app.vault.getAbstractFileByPath(task.filePath);
    if (!(file instanceof TFile)) return;
    const locator = toLocator(task);
    const patch = await this.processFileWithSnapshot(file, (content) =>
      duplicateTaskInContent(content, locator)
    );
    if (patch) {
      this.undoManager.push(`Duplicated "${task.title}"`, [patch]);
    }
  }

  async addSubtask(parentTask: TaskItem, title: string): Promise<void> {
    const clean = title.trim();
    if (!clean) return;
    const file = this.app.vault.getAbstractFileByPath(parentTask.filePath);
    if (!(file instanceof TFile)) return;
    const locator = toLocator(parentTask);
    const patch = await this.processFileWithSnapshot(file, (content) =>
      addSubtaskToContent(content, locator, clean)
    );
    if (patch) {
      this.undoManager.push(`Added subtask "${clean}"`, [patch]);
    }
  }

  async changeTaskIndent(
    task: TaskItem,
    direction: "indent" | "outdent"
  ): Promise<void> {
    const file = this.app.vault.getAbstractFileByPath(task.filePath);
    if (!(file instanceof TFile)) return;
    const locator = toLocator(task);
    const patch = await this.processFileWithSnapshot(file, (content) =>
      changeTaskIndentInContent(content, locator, direction)
    );
    if (patch) {
      this.undoManager.push(
        `${direction === "indent" ? "Indented" : "Outdented"} "${task.title}"`,
        [patch]
      );
    }
  }

  async moveTaskToSection(
    task: TaskItem,
    targetSectionName: string | null
  ): Promise<void> {
    const file = this.app.vault.getAbstractFileByPath(task.filePath);
    if (!(file instanceof TFile)) return;
    const locator = toLocator(task);
    const patch = await this.processFileWithSnapshot(file, (content) =>
      moveTaskToSectionInContent(content, locator, targetSectionName)
    );
    if (patch) {
      this.undoManager.push(`Moved "${task.title}"`, [patch]);
    }
  }

  async moveTaskToFile(
    task: TaskItem,
    targetFilePath: string,
    targetSectionName: string | null = null
  ): Promise<void> {
    const normTarget = normalizePath(targetFilePath);
    if (normTarget === normalizePath(task.filePath)) {
      if (targetSectionName !== undefined) {
        await this.moveTaskToSection(task, targetSectionName);
      }
      return;
    }

    const sourceFile = this.app.vault.getAbstractFileByPath(task.filePath);
    if (!(sourceFile instanceof TFile)) return;
    const targetFile = await this.ensureFile(normTarget, "");

    const locator = toLocator(task);
    let extractedBlock: string[] | null = null;

    const patch1 = await this.processFileWithSnapshot(sourceFile, (content) => {
      extractedBlock = extractTaskBlockLines(content, locator);
      if (!extractedBlock) return content;
      return deleteTaskInContent(content, locator);
    });

    if (!extractedBlock || !patch1) return;

    // Normalize base indent to 0 when moving to another file
    const normalizedBlock = (extractedBlock as string[])
      .map((l) => stripIndentByColumns(l, task.indentLevel))
      .join("\n");

    const patch2 = await this.processFileWithSnapshot(targetFile, (content) =>
      appendTaskToContent(content, normalizedBlock, targetSectionName)
    );

    const patches = [patch1, ...(patch2 ? [patch2] : [])];
    this.undoManager.push(`Moved "${task.title}"`, patches);
  }

  async reorderTask(
    sourceTask: TaskItem,
    targetTask: TaskItem,
    position: "before" | "after"
  ): Promise<void> {
    if (sourceTask.filePath !== targetTask.filePath) {
      await this.moveTaskToFile(
        sourceTask,
        targetTask.filePath,
        targetTask.section
      );
      return;
    }
    const file = this.app.vault.getAbstractFileByPath(sourceTask.filePath);
    if (!(file instanceof TFile)) return;
    const srcLoc = toLocator(sourceTask);
    const tgtLoc = toLocator(targetTask);
    const patch = await this.processFileWithSnapshot(file, (content) =>
      reorderTaskInContent(content, srcLoc, tgtLoc, position)
    );
    if (patch) {
      this.undoManager.push(`Reordered "${sourceTask.title}"`, [patch]);
    }
  }

  async ensureBlockId(task: TaskItem): Promise<string | null> {
    if (task.blockId) return task.blockId;
    const file = this.app.vault.getAbstractFileByPath(task.filePath);
    if (!(file instanceof TFile)) return null;
    const locator = toLocator(task);
    let generatedId: string | null = null;
    await this.processFileWithSnapshot(file, (content) => {
      const res = ensureTaskBlockIdInContent(content, locator);
      generatedId = res.blockId;
      return res.content;
    });
    return generatedId;
  }

  async copyTaskLink(
    task: TaskItem,
    format: "wikilink" | "uri" = "wikilink"
  ): Promise<void> {
    const blockId = await this.ensureBlockId(task);
    if (!blockId) {
      new Notice("Could not generate task link.");
      return;
    }
    const baseName = task.filePath.replace(/\.md$/i, "");
    let text: string;
    if (format === "wikilink") {
      text = `[[${baseName}#^${blockId}]]`;
    } else {
      const vaultName = encodeURIComponent(this.app.vault.getName());
      const fileParam = encodeURIComponent(`${baseName}#^${blockId}`);
      text = `obsidian://open?vault=${vaultName}&file=${fileParam}`;
    }

    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      new Notice(`Copied ${format === "wikilink" ? "wiki link" : "Obsidian URI"}`);
    } else {
      new Notice(text);
    }
  }

  // ---------------- Bulk Actions ----------------

  private groupTasksByFile(tasks: TaskItem[]): Map<string, TaskItem[]> {
    const byFile = new Map<string, TaskItem[]>();
    for (const t of tasks) {
      const list = byFile.get(t.filePath) ?? [];
      list.push(t);
      byFile.set(t.filePath, list);
    }
    return byFile;
  }

  async bulkComplete(tasks: TaskItem[]): Promise<void> {
    const todayStr = getTodayStr();
    const patches: FilePatchSnapshot[] = [];
    for (const [filePath, list] of this.groupTasksByFile(tasks)) {
      const file = this.app.vault.getAbstractFileByPath(filePath);
      if (!(file instanceof TFile)) continue;
      // Sort descending so recurring insertions don't shift earlier line numbers
      const locators = list
        .filter((t) => !t.completed)
        .sort((a, b) => b.lineNumber - a.lineNumber)
        .map(toLocator);
      const patch = await this.processFileWithSnapshot(file, (content) => {
        let next = content;
        for (const loc of locators) {
          next = toggleTaskInContent(next, loc, todayStr);
        }
        return next;
      });
      if (patch) patches.push(patch);
    }
    if (patches.length > 0) {
      this.undoManager.push(`Completed ${tasks.length} tasks`, patches);
    }
  }

  private filterOutNestedDescendants(list: TaskItem[]): TaskItem[] {
    return list.filter(
      (t) =>
        !list.some(
          (other) =>
            other !== t &&
            other.filePath === t.filePath &&
            t.lineNumber > other.lineNumber &&
            t.lineNumber <= other.blockEndLine
        )
    );
  }

  async bulkDelete(tasks: TaskItem[]): Promise<void> {
    const patches: FilePatchSnapshot[] = [];
    for (const [filePath, list] of this.groupTasksByFile(tasks)) {
      const file = this.app.vault.getAbstractFileByPath(filePath);
      if (!(file instanceof TFile)) continue;
      const topLevel = this.filterOutNestedDescendants(list);
      const locators = [...topLevel]
        .sort((a, b) => b.lineNumber - a.lineNumber)
        .map(toLocator);
      const patch = await this.processFileWithSnapshot(file, (content) => {
        let next = content;
        for (const loc of locators) {
          next = deleteTaskInContent(next, loc);
        }
        return next;
      });
      if (patch) patches.push(patch);
    }
    if (patches.length > 0) {
      this.undoManager.push(`Deleted ${tasks.length} tasks`, patches);
    }
  }

  async bulkUpdate(
    tasks: TaskItem[],
    updates: Partial<{
      priority: Priority;
      dueDate: string | null;
      addLabel: string;
    }>,
    label: string
  ): Promise<void> {
    const todayStr = getTodayStr();
    const patches: FilePatchSnapshot[] = [];
    for (const [filePath, list] of this.groupTasksByFile(tasks)) {
      const file = this.app.vault.getAbstractFileByPath(filePath);
      if (!(file instanceof TFile)) continue;
      const locators = list.map(toLocator);
      const patch = await this.processFileWithSnapshot(file, (content) => {
        let next = content;
        for (const loc of locators) {
          if (updates.addLabel) {
            const lineNum = resolveTaskLineNumber(next, loc);
            const parsed = parseMarkdownFile("tmp.md", next).tasks.find(
              (t) => t.lineNumber === lineNum
            );
            if (parsed) {
              const clean = updates.addLabel.replace(/^#/, "").trim();
              const nextLabels = parsed.labels.some(
                (l) => l.toLowerCase() === clean.toLowerCase()
              )
                ? parsed.labels
                : [...parsed.labels, clean];
              next = updateTaskInContent(
                next,
                loc,
                { labels: nextLabels },
                todayStr
              );
            }
          } else {
            next = updateTaskInContent(
              next,
              loc,
              {
                priority: updates.priority,
                dueDate: updates.dueDate,
              },
              todayStr
            );
          }
        }
        return next;
      });
      if (patch) patches.push(patch);
    }
    if (patches.length > 0) {
      this.undoManager.push(label, patches);
    }
  }

  async bulkMoveToProject(
    tasks: TaskItem[],
    targetFilePath: string
  ): Promise<void> {
    const normTarget = normalizePath(targetFilePath);
    const targetFile = await this.ensureFile(normTarget, "");
    const patches: FilePatchSnapshot[] = [];
    const blocksToAppend: string[] = [];

    for (const [filePath, list] of this.groupTasksByFile(tasks)) {
      if (normalizePath(filePath) === normTarget) continue;
      const sourceFile = this.app.vault.getAbstractFileByPath(filePath);
      if (!(sourceFile instanceof TFile)) continue;

      const topLevel = this.filterOutNestedDescendants(list);
      const sortedDesc = [...topLevel].sort((a, b) => b.lineNumber - a.lineNumber);
      const extractedForFile: string[] = [];

      const patch = await this.processFileWithSnapshot(sourceFile, (content) => {
        let next = content;
        for (const t of sortedDesc) {
          const loc = toLocator(t);
          const block = extractTaskBlockLines(next, loc);
          if (block) {
            extractedForFile.unshift(
              block.map((l) => stripIndentByColumns(l, t.indentLevel)).join("\n")
            );
            next = deleteTaskInContent(next, loc);
          }
        }
        return next;
      });
      if (patch) patches.push(patch);
      blocksToAppend.push(...extractedForFile);
    }

    if (blocksToAppend.length > 0) {
      const targetPatch = await this.processFileWithSnapshot(
        targetFile,
        (content) => {
          let next = content;
          for (const b of blocksToAppend) {
            next = appendTaskToContent(next, b, null);
          }
          return next;
        }
      );
      if (targetPatch) patches.push(targetPatch);
    }

    if (patches.length > 0) {
      this.undoManager.push(`Moved ${tasks.length} tasks`, patches);
    }
  }

  async addSection(filePath: string, sectionName: string): Promise<void> {
    const file = this.app.vault.getAbstractFileByPath(filePath);
    if (!(file instanceof TFile)) return;
    await this.processFileWithSnapshot(file, (content) =>
      addSectionToContent(content, sectionName)
    );
  }

  async insertSection(
    filePath: string,
    anchorHeadingLine: number | null,
    sectionName: string,
    position: "above" | "below"
  ): Promise<void> {
    const file = this.app.vault.getAbstractFileByPath(filePath);
    if (!(file instanceof TFile)) return;
    await this.processFileWithSnapshot(file, (content) =>
      insertSectionInContent(content, anchorHeadingLine, sectionName, position)
    );
  }

  async renameSection(
    filePath: string,
    headingLine: number,
    newName: string
  ): Promise<void> {
    const file = this.app.vault.getAbstractFileByPath(filePath);
    if (!(file instanceof TFile)) return;
    await this.processFileWithSnapshot(file, (content) =>
      renameSectionInContent(content, headingLine, newName)
    );
  }

  async reorderSection(
    filePath: string,
    sourceHeadingLine: number,
    targetHeadingLine: number,
    position: "before" | "after"
  ): Promise<void> {
    const file = this.app.vault.getAbstractFileByPath(filePath);
    if (!(file instanceof TFile)) return;
    const patch = await this.processFileWithSnapshot(file, (content) =>
      reorderSectionInContent(
        content,
        sourceHeadingLine,
        targetHeadingLine,
        position
      )
    );
    if (patch) {
      this.undoManager.push("Reordered section", [patch]);
    }
  }

  async createProject(
    name: string,
    displayMode: ProjectDisplayMode = "list",
    parentFolder?: string | null
  ): Promise<ProjectInfo | null> {
    const clean = name.replace(/[\\/:*?"<>|]/g, "-").trim();
    if (!clean) return null;

    const baseFolder = parentFolder
      ? normalizePath(parentFolder)
      : normalizePath(this.getSettings().projectsFolder || "Projects");
    const filePath = normalizePath(`${baseFolder}/${clean}.md`);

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

  async updateProjectMeta(
    filePath: string,
    updates: Partial<{
      color: string | null;
      icon: string | null;
      favorite: boolean;
      archived: boolean;
      displayMode: ProjectDisplayMode;
    }>
  ): Promise<void> {
    const file = this.app.vault.getAbstractFileByPath(filePath);
    if (!(file instanceof TFile)) return;

    const fmUpdates: Record<string, string | boolean | null> = {};
    if (updates.color !== undefined) fmUpdates["taskflow-color"] = updates.color;
    if (updates.icon !== undefined) fmUpdates["taskflow-icon"] = updates.icon;
    if (updates.favorite !== undefined) {
      fmUpdates["taskflow-favorite"] = updates.favorite ? true : null;
    }
    if (updates.archived !== undefined) {
      fmUpdates["taskflow-archived"] = updates.archived ? true : null;
    }
    if (updates.displayMode !== undefined) {
      fmUpdates["taskflow-view"] = updates.displayMode;
    }

    await this.processFileWithSnapshot(file, (content) =>
      updateFrontmatterInContent(content, fmUpdates)
    );
  }

  async renameProject(
    filePath: string,
    newName: string
  ): Promise<string | null> {
    const file = this.app.vault.getAbstractFileByPath(filePath);
    const clean = newName.replace(/[\\/:*?"<>|]/g, "-").trim();
    if (!(file instanceof TFile) || !clean) return null;

    const dir = file.parent?.path && file.parent.path !== "/"
      ? file.parent.path
      : "";
    const nextPath = normalizePath(dir ? `${dir}/${clean}.md` : `${clean}.md`);
    if (nextPath === file.path) return file.path;

    await this.app.fileManager.renameFile(file, nextPath);

    // Migrate per-project settings keys if any
    const settings = this.getSettings();
    if (settings.projectViewModes[filePath]) {
      settings.projectViewModes[nextPath] = settings.projectViewModes[filePath];
      delete settings.projectViewModes[filePath];
    }
    const oldViewKey = `project:${filePath}`;
    const newViewKey = `project:${nextPath}`;
    if (settings.viewPrefs[oldViewKey]) {
      settings.viewPrefs[newViewKey] = settings.viewPrefs[oldViewKey];
      delete settings.viewPrefs[oldViewKey];
    }
    await this.saveSettings();
    return nextPath;
  }

  async duplicateProject(filePath: string): Promise<ProjectInfo | null> {
    const file = this.app.vault.getAbstractFileByPath(filePath);
    if (!(file instanceof TFile)) return null;
    const raw = stripAllBlockIdsInContent(await this.app.vault.cachedRead(file));
    const dir = file.parent?.path && file.parent.path !== "/"
      ? file.parent.path
      : "";
    const baseName = file.basename;
    let candidate = normalizePath(
      dir ? `${dir}/${baseName} Copy.md` : `${baseName} Copy.md`
    );
    let idx = 2;
    while (this.app.vault.getAbstractFileByPath(candidate)) {
      candidate = normalizePath(
        dir
          ? `${dir}/${baseName} Copy ${idx}.md`
          : `${baseName} Copy ${idx}.md`
      );
      idx++;
    }
    const created = await this.ensureFile(candidate, raw);
    await this.handleFileCreatedOrModified(created);
    this.rebuildSnapshot(true);
    return (
      this.snapshot.projects.find((p) => p.filePath === created.path) ?? null
    );
  }

  async deleteProject(filePath: string): Promise<void> {
    const file = this.app.vault.getAbstractFileByPath(filePath);
    if (!(file instanceof TFile)) return;
    await this.app.fileManager.trashFile(file);
    this.handleFileDeleted(filePath);
  }

  getSavedFilters(): SavedFilter[] {
    return this.getSettings().savedFilters ?? [];
  }

  async saveCustomFilter(filter: SavedFilter): Promise<void> {
    const settings = this.getSettings();
    if (!settings.savedFilters) settings.savedFilters = [];
    const idx = settings.savedFilters.findIndex((f) => f.id === filter.id);
    if (idx >= 0) {
      settings.savedFilters[idx] = filter;
    } else {
      settings.savedFilters.push(filter);
    }
    await this.saveSettings();
    this.emit();
  }

  async deleteCustomFilter(filterId: string): Promise<void> {
    const settings = this.getSettings();
    settings.savedFilters = (settings.savedFilters ?? []).filter(
      (f) => f.id !== filterId
    );
    await this.saveSettings();
    this.emit();
  }

  async toggleFilterFavorite(filterId: string): Promise<void> {
    const settings = this.getSettings();
    const target = (settings.savedFilters ?? []).find((f) => f.id === filterId);
    if (!target) return;
    target.favorite = !target.favorite;
    await this.saveSettings();
    this.emit();
  }

  getViewPreferences(viewKey: string): ViewPreferences {
    const all = this.getSettings().viewPrefs ?? {};
    return all[viewKey] ?? {};
  }

  async setViewPreferences(
    viewKey: string,
    patch: Partial<ViewPreferences>
  ): Promise<void> {
    const settings = this.getSettings();
    if (!settings.viewPrefs) settings.viewPrefs = {};
    settings.viewPrefs[viewKey] = {
      ...(settings.viewPrefs[viewKey] ?? {}),
      ...patch,
    };
    await this.saveSettings();
    this.emit();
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

  getTasksWithLabel(label: string): TaskItem[] {
    const target = label.replace(/^#/, "").trim().toLowerCase();
    return this.snapshot.tasks.filter((t) =>
      t.labels.some((l) => l.toLowerCase() === target)
    );
  }

  getLabelColor(label: string): string | null {
    const colors = this.getSettings().labelColors ?? {};
    return colors[label.toLowerCase()] ?? null;
  }

  async setLabelColor(label: string, color: string | null): Promise<void> {
    const settings = this.getSettings();
    if (!settings.labelColors) settings.labelColors = {};
    const key = label.replace(/^#/, "").trim().toLowerCase();
    if (color) {
      settings.labelColors[key] = color;
    } else {
      delete settings.labelColors[key];
    }
    await this.saveSettings();
    this.emit();
  }

  async renameLabelVaultWide(
    oldLabel: string,
    newLabel: string
  ): Promise<number> {
    const cleanOld = oldLabel.replace(/^#/, "").trim();
    const cleanNew = newLabel.replace(/^#/, "").trim();
    if (!cleanOld || !cleanNew) return 0;

    const affected = this.getTasksWithLabel(cleanOld);
    const filePaths = Array.from(new Set(affected.map((t) => t.filePath)));
    const patches: FilePatchSnapshot[] = [];

    for (const fp of filePaths) {
      const file = this.app.vault.getAbstractFileByPath(fp);
      if (!(file instanceof TFile)) continue;
      const patch = await this.processFileWithSnapshot(file, (content) =>
        renameLabelInContent(content, cleanOld, cleanNew)
      );
      if (patch) patches.push(patch);
    }

    const settings = this.getSettings();
    const oldColor = settings.labelColors?.[cleanOld.toLowerCase()];
    if (oldColor) {
      delete settings.labelColors[cleanOld.toLowerCase()];
      settings.labelColors[cleanNew.toLowerCase()] = oldColor;
      await this.saveSettings();
    }

    if (patches.length > 0) {
      this.undoManager.push(`Renamed #${cleanOld} to #${cleanNew}`, patches);
    }
    return affected.length;
  }

  async deleteLabelVaultWide(label: string): Promise<number> {
    const clean = label.replace(/^#/, "").trim();
    if (!clean) return 0;

    const affected = this.getTasksWithLabel(clean);
    const filePaths = Array.from(new Set(affected.map((t) => t.filePath)));
    const patches: FilePatchSnapshot[] = [];

    for (const fp of filePaths) {
      const file = this.app.vault.getAbstractFileByPath(fp);
      if (!(file instanceof TFile)) continue;
      const patch = await this.processFileWithSnapshot(file, (content) =>
        deleteLabelInContent(content, clean)
      );
      if (patch) patches.push(patch);
    }

    const settings = this.getSettings();
    if (settings.labelColors?.[clean.toLowerCase()]) {
      delete settings.labelColors[clean.toLowerCase()];
      await this.saveSettings();
    }

    if (patches.length > 0) {
      this.undoManager.push(`Deleted label #${clean}`, patches);
    }
    return affected.length;
  }

  listTemplateFiles(): TFile[] {
    const folder = normalizePath(
      this.getSettings().templatesFolder || "Templates/TodoFlow"
    );
    const prefix = `${folder}/`;
    return this.app.vault
      .getMarkdownFiles()
      .filter((f) => f.path.startsWith(prefix))
      .sort((a, b) => a.path.localeCompare(b.path));
  }

  async readTemplateContent(file: TFile): Promise<string> {
    return await this.app.vault.cachedRead(file);
  }

  async instantiateProjectTemplate(
    templateFile: TFile,
    projectName: string,
    dayOffset = 0
  ): Promise<ProjectInfo | null> {
    const clean = projectName.replace(/[\\/:*?"<>|]/g, "-").trim();
    if (!clean) return null;

    const raw = await this.app.vault.cachedRead(templateFile);
    const rendered = instantiateTemplateContent(raw, {
      baseDate: getTodayStr(),
      dayOffset,
      projectTitle: clean,
    });

    const folder = normalizePath(this.getSettings().projectsFolder || "Projects");
    const filePath = normalizePath(`${folder}/${clean}.md`);
    const created = await this.ensureFile(filePath, rendered);
    await this.handleFileCreatedOrModified(created);
    this.rebuildSnapshot(true);
    return (
      this.snapshot.projects.find((p) => p.filePath === filePath) ?? null
    );
  }

  async instantiateTaskTemplate(
    templateFile: TFile,
    targetFilePath: string,
    targetSection: string | null,
    dayOffset = 0
  ): Promise<number> {
    const raw = await this.app.vault.cachedRead(templateFile);
    const rendered = instantiateTemplateContent(raw, {
      baseDate: getTodayStr(),
      dayOffset,
    });
    const parsed = parseMarkdownFile(templateFile.path, rendered);
    const rootTasks = parsed.tasks.filter((t) => t.parentId === null);
    if (rootTasks.length === 0) return 0;

    const lines = rendered.split(/\r?\n/);
    const normTarget = normalizePath(targetFilePath);
    const file = await this.ensureFile(normTarget, "");

    const patch = await this.processFileWithSnapshot(file, (content) => {
      let next = content;
      for (const t of rootTasks) {
        const block = lines
          .slice(t.lineNumber, t.blockEndLine + 1)
          .map((l) => stripIndentByColumns(l, t.indentLevel))
          .join("\n");
        next = appendTaskToContent(next, block, targetSection);
      }
      return next;
    });

    if (patch) {
      this.undoManager.push(
        `Applied template "${templateFile.basename}"`,
        [patch]
      );
    }
    return parsed.tasks.length;
  }

  async openTaskInNote(task: TaskItem): Promise<void> {
    const file = this.app.vault.getAbstractFileByPath(task.filePath);
    if (!(file instanceof TFile)) {
      new Notice(`Could not find note: ${task.filePath}`);
      return;
    }
    const content = await this.app.vault.cachedRead(file);
    const actualLine = resolveTaskLineNumber(content, toLocator(task));

    const leaf = this.app.workspace.getLeaf(false);
    await leaf.openFile(file);
    const view = leaf.view;
    if (view instanceof MarkdownView) {
      view.editor.setCursor({ line: actualLine, ch: 0 });
      view.editor.scrollIntoView(
        {
          from: { line: Math.max(0, actualLine - 2), ch: 0 },
          to: { line: actualLine + 2, ch: 0 },
        },
        true
      );
    }
  }
}
