import { Plugin, TFile, WorkspaceLeaf } from "obsidian";
import { QuickAddModal } from "./modals/QuickAddModal";
import { TaskflowSettingTab } from "./settings/TaskflowSettingTab";
import { TaskStore } from "./store/taskStore";
import { DEFAULT_SETTINGS, TaskflowSettings, ViewType } from "./types";
import { TASKFLOW_VIEW_TYPE, TaskflowItemView } from "./views/TaskflowItemView";

export default class TaskflowPlugin extends Plugin {
  settings: TaskflowSettings = DEFAULT_SETTINGS;
  store!: TaskStore;

  async onload(): Promise<void> {
    await this.loadSettings();

    this.store = new TaskStore(
      this.app,
      () => this.settings,
      () => this.saveSettings()
    );

    this.registerView(
      TASKFLOW_VIEW_TYPE,
      (leaf: WorkspaceLeaf) => new TaskflowItemView(leaf, this)
    );

    this.addRibbonIcon("check-square", "Open TodoFlow", () => {
      void this.activateView({ kind: "today" });
    });

    this.addCommand({
      id: "open-taskflow-today",
      name: "Open Today view",
      callback: () => void this.activateView({ kind: "today" }),
    });

    this.addCommand({
      id: "open-taskflow-inbox",
      name: "Open Inbox view",
      callback: () => void this.activateView({ kind: "inbox" }),
    });

    this.addCommand({
      id: "open-taskflow-upcoming",
      name: "Open Upcoming view",
      callback: () => void this.activateView({ kind: "upcoming" }),
    });

    this.addCommand({
      id: "quick-add-task",
      name: "Quick Add Task",
      callback: () => {
        this.openQuickAdd();
      },
    });

    this.addSettingTab(new TaskflowSettingTab(this.app, this));

    // Wait until workspace layout is ready so vault files are indexed
    this.app.workspace.onLayoutReady(() => {
      void this.store.initialize();
    });

    this.registerEvent(
      this.app.vault.on("create", (file) => {
        if (file instanceof TFile) {
          void this.store.handleFileCreatedOrModified(file);
        }
      })
    );

    this.registerEvent(
      this.app.vault.on("modify", (file) => {
        if (file instanceof TFile) {
          void this.store.handleFileCreatedOrModified(file);
        }
      })
    );

    this.registerEvent(
      this.app.vault.on("delete", (file) => {
        this.store.handleFileDeleted(file.path);
      })
    );

    this.registerEvent(
      this.app.vault.on("rename", (file, oldPath) => {
        if (file instanceof TFile) {
          void this.store.handleFileRenamed(file, oldPath);
        }
      })
    );
  }

  onunload(): void {
    // Obsidian detaches registered views automatically
  }

  openQuickAdd(defaultView?: ViewType, defaultSection?: string | null): void {
    new QuickAddModal(this.app, this.store, defaultView, defaultSection).open();
  }

  async activateView(view: ViewType = { kind: "today" }): Promise<void> {
    const { workspace } = this.app;
    let leaf = workspace.getLeavesOfType(TASKFLOW_VIEW_TYPE)[0];

    if (!leaf) {
      leaf = workspace.getLeaf("tab");
      await leaf.setViewState({
        type: TASKFLOW_VIEW_TYPE,
        active: true,
      });
    }

    await workspace.revealLeaf(leaf);
    if (leaf.view instanceof TaskflowItemView) {
      leaf.view.setActiveView(view);
    }
  }

  async loadSettings(): Promise<void> {
    const loaded = (await this.loadData()) as Partial<TaskflowSettings> | null;
    this.settings = Object.assign({}, DEFAULT_SETTINGS, loaded ?? {});
  }

  async saveSettings(): Promise<void> {
    await this.saveData(this.settings);
  }
}
