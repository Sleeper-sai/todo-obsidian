import { App, Modal, Notice } from "obsidian";
import { formatHumanDate } from "../core/dateUtils";
import { parseQuickAdd } from "../core/quickAddParser";
import { TaskStore } from "../store/taskStore";
import { ViewType } from "../types";

export class QuickAddModal extends Modal {
  private store: TaskStore;
  private defaultView?: ViewType;
  private defaultSection?: string | null;

  constructor(
    app: App,
    store: TaskStore,
    defaultView?: ViewType,
    defaultSection?: string | null
  ) {
    super(app);
    this.store = store;
    this.defaultView = defaultView;
    this.defaultSection = defaultSection ?? null;
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("taskflow-quickadd-modal");

    const header = contentEl.createDiv({ cls: "taskflow-quickadd-header" });
    header.createEl("h3", { text: "Quick Add Task" });

    const inputEl = contentEl.createEl("input", {
      type: "text",
      cls: "taskflow-quickadd-input",
      placeholder:
        'e.g. "Review design tomorrow at 3pm p1 #Work @review every week"',
    });

    const previewEl = contentEl.createDiv({ cls: "taskflow-quickadd-preview" });

    const controlsRow = contentEl.createDiv({
      cls: "taskflow-quickadd-controls",
    });

    const projectSelect = controlsRow.createEl("select", {
      cls: "taskflow-quickadd-select",
    });
    const snapshot = this.store.getSnapshot();
    const inboxOption = projectSelect.createEl("option", {
      value: "",
      text: "Inbox (Auto)",
    });
    if (
      this.defaultView?.kind === "project" &&
      this.defaultView.filePath
    ) {
      inboxOption.selected = false;
    }

    for (const proj of snapshot.projects) {
      const opt = projectSelect.createEl("option", {
        value: proj.filePath,
        text: proj.name,
      });
      if (
        this.defaultView?.kind === "project" &&
        this.defaultView.filePath === proj.filePath
      ) {
        opt.selected = true;
      }
    }

    const buttonGroup = controlsRow.createDiv({
      cls: "taskflow-quickadd-buttons",
    });
    const cancelBtn = buttonGroup.createEl("button", {
      text: "Cancel",
      cls: "taskflow-btn-secondary",
    });
    const addAnotherBtn = buttonGroup.createEl("button", {
      text: "Add & Another",
      cls: "taskflow-btn-secondary",
    });
    const submitBtn = buttonGroup.createEl("button", {
      text: "Add Task",
      cls: "taskflow-btn-primary mod-cta",
    });

    const hintEl = contentEl.createDiv({ cls: "taskflow-quickadd-hint" });
    hintEl.setText(
      "Tips: today, tomorrow, monday, in 3 days, at 2pm | p1–p4 | #project or +Project/Section | @label | every day/week/weekday"
    );

    const renderPreview = () => {
      previewEl.empty();
      const raw = inputEl.value;
      const knownNames = snapshot.projects.map((p) => p.name);
      const parsed = parseQuickAdd(raw, { knownProjectNames: knownNames });

      if (!raw.trim()) {
        const emptyChip = previewEl.createSpan({
          cls: "taskflow-preview-empty",
        });
        emptyChip.setText("Start typing to see parsed task details...");
        return;
      }

      const titleChip = previewEl.createSpan({
        cls: "taskflow-preview-title",
      });
      titleChip.setText(parsed.title || "(Untitled)");

      // Effective due date (if user is in Today view and didn't specify a date, hint Today)
      const effectiveDueDate =
        parsed.dueDate ??
        (this.defaultView?.kind === "today"
          ? new Date().toISOString().slice(0, 10)
          : null);

      if (effectiveDueDate) {
        const dueChip = previewEl.createSpan({
          cls: "taskflow-preview-chip is-date",
        });
        dueChip.setText(
          `📅 ${formatHumanDate(effectiveDueDate)}${
            parsed.dueTime ? ` ${parsed.dueTime}` : ""
          }`
        );
      }

      if (parsed.priority < 4) {
        const pChip = previewEl.createSpan({
          cls: `taskflow-preview-chip is-p${parsed.priority}`,
        });
        pChip.setText(`P${parsed.priority}`);
      }

      if (parsed.recurrence) {
        const rChip = previewEl.createSpan({
          cls: "taskflow-preview-chip is-recurrence",
        });
        rChip.setText(`🔁 ${parsed.recurrence}`);
      }

      const selectedPath = projectSelect.value;
      const targetProj = parsed.projectQuery
        ? parsed.projectQuery
        : selectedPath
          ? snapshot.projects.find((p) => p.filePath === selectedPath)?.name ??
            "Project"
          : "Inbox";
      const projChip = previewEl.createSpan({
        cls: "taskflow-preview-chip is-project",
      });
      const sec = parsed.sectionQuery ?? this.defaultSection;
      projChip.setText(`📁 ${targetProj}${sec ? ` / ${sec}` : ""}`);

      const effectiveLabels = [...parsed.labels];
      if (this.defaultView?.kind === "label") {
        const defaultLbl = this.defaultView.label;
        if (
          !effectiveLabels.some(
            (l) => l.toLowerCase() === defaultLbl.toLowerCase()
          )
        ) {
          effectiveLabels.push(defaultLbl);
        }
      }

      for (const lbl of effectiveLabels) {
        const lChip = previewEl.createSpan({
          cls: "taskflow-preview-chip is-label",
        });
        lChip.setText(`#${lbl}`);
      }
    };

    const submitTask = async (keepOpen: boolean) => {
      const raw = inputEl.value.trim();
      if (!raw) {
        new Notice("Please enter a task description.");
        return;
      }

      const knownNames = this.store
        .getSnapshot()
        .projects.map((p) => p.name);
      const parsed = parseQuickAdd(raw, { knownProjectNames: knownNames });

      if (!parsed.title) {
        new Notice("Task title cannot be empty.");
        return;
      }

      let targetFilePath: string | null = null;
      if (parsed.projectQuery) {
        targetFilePath = this.store.resolveProjectPath(parsed.projectQuery);
      } else if (projectSelect.value) {
        targetFilePath = projectSelect.value;
      }

      const labels = [...parsed.labels];
      if (this.defaultView?.kind === "label") {
        const defaultLbl = this.defaultView.label;
        if (!labels.some((l) => l.toLowerCase() === defaultLbl.toLowerCase())) {
          labels.push(defaultLbl);
        }
      }

      let dueDate = parsed.dueDate;
      if (!dueDate && this.defaultView?.kind === "today") {
        const now = new Date();
        const y = now.getFullYear();
        const m = String(now.getMonth() + 1).padStart(2, "0");
        const d = String(now.getDate()).padStart(2, "0");
        dueDate = `${y}-${m}-${d}`;
      }

      await this.store.addTask({
        title: parsed.title,
        dueDate,
        dueTime: parsed.dueTime,
        priority: parsed.priority,
        labels,
        recurrence: parsed.recurrence,
        filePath: targetFilePath,
        section: parsed.sectionQuery ?? this.defaultSection,
      });

      new Notice(`Added "${parsed.title}"`);
      if (keepOpen) {
        inputEl.value = "";
        renderPreview();
        inputEl.focus();
      } else {
        this.close();
      }
    };

    inputEl.addEventListener("input", renderPreview);
    inputEl.addEventListener("keydown", (e: KeyboardEvent) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        void submitTask(false);
      } else if (e.key === "Enter" && e.shiftKey) {
        e.preventDefault();
        void submitTask(true);
      }
    });

    projectSelect.addEventListener("change", renderPreview);
    cancelBtn.addEventListener("click", () => this.close());
    addAnotherBtn.addEventListener("click", () => void submitTask(true));
    submitBtn.addEventListener("click", () => void submitTask(false));

    renderPreview();
    window.setTimeout(() => inputEl.focus(), 10);
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
