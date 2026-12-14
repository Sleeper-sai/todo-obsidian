import { App, Modal } from "obsidian";
import {
  CommandPaletteItem,
  searchCommandPalette,
} from "../core/fuzzySearch";
import { TaskStore } from "../store/taskStore";
import { TaskItem, ViewType } from "../types";

export interface CommandSearchCallbacks {
  onSelectView: (view: ViewType) => void;
  onOpenTaskDetail: (task: TaskItem) => void;
  onOpenQuickAdd: () => void;
  onOpenShortcuts: () => void;
}

/**
 * Global Command Palette Search (`Ctrl/Cmd+K`) with fuzzy matching across
 * tasks, projects, labels, saved filters, and TodoFlow actions.
 */
export class CommandSearchModal extends Modal {
  private readonly store: TaskStore;
  private readonly callbacks: CommandSearchCallbacks;
  private query = "";
  private activeIdx = 0;
  private results: CommandPaletteItem[] = [];

  constructor(
    app: App,
    store: TaskStore,
    callbacks: CommandSearchCallbacks
  ) {
    super(app);
    this.store = store;
    this.callbacks = callbacks;
  }

  onOpen(): void {
    const { contentEl } = this;
    this.modalEl.addClass("tf-cmd-modal-container");
    contentEl.empty();
    contentEl.addClass("tf-modal", "taskflow-modal", "tf-cmd-modal");

    const input = contentEl.createEl("input", {
      type: "text",
      placeholder:
        "Search tasks, projects, #labels, filters, or actions...",
      cls: "tf-cmd-input",
      attr: {
        role: "combobox",
        "aria-label": "Command palette search",
        "aria-expanded": "true",
      },
    });

    const listEl = contentEl.createDiv({
      cls: "tf-cmd-list",
      attr: { role: "listbox", "aria-label": "Search results" },
    });

    const renderList = () => {
      const snap = this.store.getSnapshot();
      const projectNameMap = new Map<string, string>();
      if (snap.inboxProject) {
        projectNameMap.set(snap.inboxProject.filePath, "Inbox");
      }
      for (const p of snap.projects) projectNameMap.set(p.filePath, p.name);

      this.results = searchCommandPalette(this.query, {
        tasks: snap.tasks,
        projects: snap.projects,
        filters: this.store.getSavedFilters(),
        labels: snap.labels,
        projectNameMap,
      });

      if (this.activeIdx >= this.results.length) {
        this.activeIdx = 0;
      }

      listEl.empty();
      if (this.results.length === 0) {
        listEl.createDiv({
          text: "No matching tasks, projects, filters, or actions.",
          cls: "tf-cmd-empty",
        });
        return;
      }

      this.results.forEach((item, idx) => {
        const btn = listEl.createEl("button", {
          type: "button",
          cls: `tf-cmd-item ${idx === this.activeIdx ? "is-active" : ""}`,
          attr: {
            role: "option",
            "aria-selected": idx === this.activeIdx ? "true" : "false",
          },
        });

        btn.createSpan({
          text: item.category.toUpperCase(),
          cls: `tf-cmd-badge is-${item.category}`,
        });

        const textWrap = btn.createDiv({ cls: "tf-cmd-text" });
        textWrap.createDiv({ text: item.title, cls: "tf-cmd-title" });
        if (item.subtitle) {
          textWrap.createDiv({ text: item.subtitle, cls: "tf-cmd-sub" });
        }

        btn.addEventListener("click", () => {
          this.executeItem(item);
        });
      });
    };

    input.addEventListener("input", () => {
      this.query = input.value;
      this.activeIdx = 0;
      renderList();
    });

    input.addEventListener("keydown", (e: KeyboardEvent) => {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        if (this.results.length > 0) {
          this.activeIdx = (this.activeIdx + 1) % this.results.length;
          renderList();
          listEl.querySelector(".is-active")?.scrollIntoView({ block: "nearest" });
        }
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        if (this.results.length > 0) {
          this.activeIdx =
            (this.activeIdx - 1 + this.results.length) % this.results.length;
          renderList();
          listEl.querySelector(".is-active")?.scrollIntoView({ block: "nearest" });
        }
      } else if (e.key === "Enter") {
        e.preventDefault();
        const chosen = this.results[this.activeIdx];
        if (chosen) this.executeItem(chosen);
      }
    });

    renderList();
    window.setTimeout(() => input.focus(), 10);
  }

  private executeItem(item: CommandPaletteItem): void {
    this.close();
    if (item.task) {
      this.callbacks.onOpenTaskDetail(item.task);
      return;
    }
    if (item.project) {
      this.callbacks.onSelectView({
        kind: "project",
        filePath: item.project.filePath,
      });
      return;
    }
    if (item.filter) {
      this.callbacks.onSelectView({
        kind: "custom-filter",
        filterId: item.filter.id,
      });
      return;
    }
    if (item.labelName) {
      this.callbacks.onSelectView({ kind: "label", label: item.labelName });
      return;
    }
    switch (item.actionId) {
      case "quick-add":
        this.callbacks.onOpenQuickAdd();
        break;
      case "go-inbox":
        this.callbacks.onSelectView({ kind: "inbox" });
        break;
      case "go-today":
        this.callbacks.onSelectView({ kind: "today" });
        break;
      case "go-upcoming":
        this.callbacks.onSelectView({ kind: "upcoming" });
        break;
      case "go-calendar":
        this.callbacks.onSelectView({ kind: "calendar" });
        break;
      case "go-history":
        this.callbacks.onSelectView({ kind: "completed" });
        break;
      case "go-productivity":
        this.callbacks.onSelectView({ kind: "productivity" });
        break;
      case "go-labels":
        this.callbacks.onSelectView({ kind: "labels-manager" });
        break;
      case "go-templates":
        this.callbacks.onSelectView({ kind: "templates" });
        break;
      case "undo":
        void this.store.undo();
        break;
      case "redo":
        void this.store.redo();
        break;
      case "shortcuts":
        this.callbacks.onOpenShortcuts();
        break;
    }
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
