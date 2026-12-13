import { Notice, Plugin, TFile, WorkspaceLeaf } from "obsidian";
import { CalendarManager } from "./calendar/calendarManager";
import { QuickAddModal } from "./modals/QuickAddModal";
import { TaskDetailModal } from "./modals/TaskDetailModal";
import { TaskflowSettingTab } from "./settings/TaskflowSettingTab";
import { ReminderScheduler } from "./store/reminderScheduler";
import { TaskStore } from "./store/taskStore";
import {
  DEFAULT_SETTINGS,
  TaskflowSettings,
  TaskItem,
  ViewType,
} from "./types";
import { TASKFLOW_VIEW_TYPE, TaskflowItemView } from "./views/TaskflowItemView";

export default class TaskflowPlugin extends Plugin {
  settings: TaskflowSettings = DEFAULT_SETTINGS;
  store!: TaskStore;
  calendar!: CalendarManager;
  reminders!: ReminderScheduler;

  async onload(): Promise<void> {
    await this.loadSettings();

    this.store = new TaskStore(
      this.app,
      () => this.settings,
      () => this.saveSettings()
    );

    this.reminders = new ReminderScheduler(this.app, this.store);

    this.calendar = new CalendarManager(
      this.app,
      () => this.settings,
      () => this.saveSettings(),
      this.store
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
      id: "open-taskflow-calendar",
      name: "Open Calendar view",
      callback: () => void this.activateView({ kind: "calendar" }),
    });

    this.addCommand({
      id: "quick-add-task",
      name: "Quick Add Task",
      callback: () => {
        this.openQuickAdd();
      },
    });

    this.addCommand({
      id: "undo-task-action",
      name: "Undo last task action",
      callback: () => {
        void this.store.undo().then((ok) => {
          if (!ok) new Notice("Nothing to undo.");
        });
      },
    });

    this.addCommand({
      id: "redo-task-action",
      name: "Redo last task action",
      callback: () => {
        void this.store.redo().then((ok) => {
          if (!ok) new Notice("Nothing to redo.");
        });
      },
    });

    this.addCommand({
      id: "sync-calendars",
      name: "Refresh Google, Outlook & Local Calendars",
      callback: async () => {
        new Notice("Refreshing calendars...");
        await this.calendar.syncAll();
        const err = this.calendar.getSnapshot().lastError;
        if (err) {
          new Notice(`Calendar refresh warning: ${err}`);
        } else {
          new Notice("Calendars refreshed.");
        }
      },
    });

    this.addSettingTab(new TaskflowSettingTab(this.app, this));

    this.app.workspace.onLayoutReady(() => {
      void this.store.initialize().then(() => {
        this.reminders.start();
        if (this.settings.calendar.autoSyncOnStartup) {
          void this.calendar.syncAll();
        }
      });
    });

    this.registerEvent(
      this.app.vault.on("create", (file) => {
        if (file instanceof TFile) {
          void this.store.handleFileCreatedOrModified(file);
          if (
            file.extension === "ics" &&
            this.calendar.isVaultIcsSource(file.path)
          ) {
            void this.calendar.syncAll();
          }
        }
      })
    );

    this.registerEvent(
      this.app.vault.on("modify", (file) => {
        if (file instanceof TFile) {
          void this.store.handleFileCreatedOrModified(file);
          if (
            file.extension === "ics" &&
            this.calendar.isVaultIcsSource(file.path)
          ) {
            void this.calendar.syncAll();
          }
        }
      })
    );

    this.registerEvent(
      this.app.vault.on("delete", (file) => {
        this.store.handleFileDeleted(file.path);
        if (this.calendar.isVaultIcsSource(file.path)) {
          void this.calendar.syncAll();
        }
      })
    );

    this.registerEvent(
      this.app.vault.on("rename", (file, oldPath) => {
        if (file instanceof TFile) {
          void this.store.handleFileRenamed(file, oldPath);
          if (
            this.calendar.isVaultIcsSource(file.path) ||
            this.calendar.isVaultIcsSource(oldPath)
          ) {
            void this.calendar.syncAll();
          }
        }
      })
    );
  }

  onunload(): void {
    this.reminders?.dispose();
    this.store?.dispose();
  }

  openQuickAdd(defaultView?: ViewType, defaultSection?: string | null): void {
    new QuickAddModal(this.app, this.store, defaultView, defaultSection).open();
  }

  openTaskDetail(task: TaskItem): void {
    new TaskDetailModal(this.app, this.store, task, {
      inboxFile: this.settings.inboxPath,
      confirmBeforeDelete: this.settings.confirmBeforeDelete,
    }).open();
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
    this.settings = {
      ...DEFAULT_SETTINGS,
      ...(loaded ?? {}),
      projectViewModes: {
        ...DEFAULT_SETTINGS.projectViewModes,
        ...(loaded?.projectViewModes ?? {}),
      },
      calendar: {
        ...DEFAULT_SETTINGS.calendar,
        ...(loaded?.calendar ?? {}),
        sources: Array.isArray(loaded?.calendar?.sources)
          ? loaded.calendar.sources
          : DEFAULT_SETTINGS.calendar.sources,
        indiaHolidays: {
          ...DEFAULT_SETTINGS.calendar.indiaHolidays,
          ...(loaded?.calendar?.indiaHolidays ?? {}),
          hiddenHolidays: Array.isArray(
            loaded?.calendar?.indiaHolidays?.hiddenHolidays
          )
            ? loaded.calendar.indiaHolidays.hiddenHolidays
            : DEFAULT_SETTINGS.calendar.indiaHolidays.hiddenHolidays,
          catalog: Array.isArray(loaded?.calendar?.indiaHolidays?.catalog)
            ? loaded.calendar.indiaHolidays.catalog
            : DEFAULT_SETTINGS.calendar.indiaHolidays.catalog,
        },
        importedUids: {
          ...DEFAULT_SETTINGS.calendar.importedUids,
          ...(loaded?.calendar?.importedUids ?? {}),
        },
      },
    };
  }

  async saveSettings(): Promise<void> {
    await this.saveData(this.settings);
  }
}
