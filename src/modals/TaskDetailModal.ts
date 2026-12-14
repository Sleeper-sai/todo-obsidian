import { App, Modal, Notice } from "obsidian";
import { TaskStore } from "../store/taskStore";
import { Priority, TaskItem } from "../types";
import {
  addDays,
  formatHumanDate,
  getTodayStr,
} from "../core/dateUtils";
import { isValidRecurrence } from "../core/recurrence";
import { ParentCompleteModal } from "./ParentCompleteModal";

export interface TaskDetailModalOptions {
  inboxFile?: string;
  confirmBeforeDelete?: boolean;
}

/**
 * Todoist-style Task Detail Modal for viewing and editing all metadata,
 * indented Markdown description, project/section placement, subtasks, and actions.
 */
export class TaskDetailModal extends Modal {
  private readonly store: TaskStore;
  private task: TaskItem;
  private readonly options: TaskDetailModalOptions;
  private unsubscribe: (() => void) | null = null;

  private titleVal: string;
  private descVal: string;
  private dueDateVal: string;
  private dueTimeVal: string;
  private deadlineVal: string;
  private durationVal: string;
  private reminderVal: string;
  private priorityVal: Priority;
  private labelsVal: string;
  private recurrenceVal: string;
  private targetFilePath: string;
  private targetSection: string;

  constructor(
    app: App,
    store: TaskStore,
    task: TaskItem,
    options: TaskDetailModalOptions = {}
  ) {
    super(app);
    this.store = store;
    this.task = task;
    this.options = options;

    this.titleVal = task.title;
    this.descVal = task.description || "";
    this.dueDateVal = task.dueDate || "";
    this.dueTimeVal = task.dueTime || "";
    this.deadlineVal = task.deadline || "";
    this.durationVal = task.durationMinutes ? String(task.durationMinutes) : "";
    this.reminderVal = task.reminder || "";
    this.priorityVal = task.priority;
    this.labelsVal = task.labels.join(", ");
    this.recurrenceVal = task.recurrence || "";
    this.targetFilePath = task.filePath;
    this.targetSection = task.section || "";
  }

  onOpen(): void {
    this.modalEl.addClass("tf-detail-modal-container");
    this.render();
    this.unsubscribe = this.store.subscribe(() => {
      const snap = this.store.getSnapshot();
      const updated = snap.tasks.find(
        (t) =>
          (this.task.blockId && t.blockId === this.task.blockId) ||
          t.id === this.task.id ||
          (t.filePath === this.task.filePath &&
            t.lineNumber === this.task.lineNumber)
      );
      if (updated) {
        this.task = updated;
      }
      this.renderSubtasksSection();
    });
  }

  onClose(): void {
    this.unsubscribe?.();
    this.unsubscribe = null;
    this.contentEl.empty();
  }

  private render(): void {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("tf-modal", "taskflow-modal", "tf-task-detail-modal");

    // Top bar: completion checkbox + project breadcrumb + quick tools
    const topBar = contentEl.createDiv({ cls: "tf-detail-topbar" });

    const checkBtn = topBar.createEl("button", {
      type: "button",
      cls: `tf-checkbox tf-priority-${this.task.priority} ${
        this.task.completed ? "is-checked" : ""
      }`,
      attr: {
        "aria-label": this.task.completed
          ? "Mark task incomplete"
          : "Complete task",
      },
    });
    if (this.task.completed) {
      checkBtn.createSpan({ text: "✓", cls: "tf-checkbox-tick" });
    }
    checkBtn.addEventListener("click", () => {
      void this.handleToggleCurrentTask();
    });

    const breadcrumb = topBar.createDiv({ cls: "tf-detail-breadcrumb" });
    const snap = this.store.getSnapshot();
    const project = snap.projects.find((p) => p.filePath === this.task.filePath);
    const projectLabel =
      project?.name ??
      (this.task.filePath === this.options.inboxFile
        ? "Inbox"
        : this.task.filePath.replace(/\.md$/i, ""));
    breadcrumb.setText(
      this.task.section ? `${projectLabel} / ${this.task.section}` : projectLabel
    );

    const topActions = topBar.createDiv({ cls: "tf-detail-top-actions" });

    const openNoteBtn = topActions.createEl("button", {
      type: "button",
      text: "Open note",
      cls: "tf-btn-ghost tf-btn-xs",
      attr: { title: "Open task in Markdown note" },
    });
    openNoteBtn.addEventListener("click", () => {
      void this.store.openTaskInNote(this.task);
      this.close();
    });

    const copyLinkBtn = topActions.createEl("button", {
      type: "button",
      text: "Copy link",
      cls: "tf-btn-ghost tf-btn-xs",
      attr: { title: "Copy [[note#^blockId]] wikilink" },
    });
    copyLinkBtn.addEventListener("click", () => {
      void this.store.copyTaskLink(this.task, "wikilink");
    });

    const copyUriBtn = topActions.createEl("button", {
      type: "button",
      text: "URI",
      cls: "tf-btn-ghost tf-btn-xs",
      attr: { title: "Copy obsidian:// URI link" },
    });
    copyUriBtn.addEventListener("click", () => {
      void this.store.copyTaskLink(this.task, "uri");
    });

    // Main split body: left = title + description + subtasks; right = metadata fields
    const body = contentEl.createDiv({ cls: "tf-detail-body" });
    const mainCol = body.createDiv({ cls: "tf-detail-main" });
    const metaCol = body.createDiv({ cls: "tf-detail-meta" });

    // Title input
    const titleInput = mainCol.createEl("input", {
      type: "text",
      value: this.titleVal,
      cls: "tf-detail-title-input",
      placeholder: "Task title",
    });
    titleInput.addEventListener("input", () => {
      this.titleVal = titleInput.value;
    });
    titleInput.addEventListener("keydown", (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
        e.preventDefault();
        void this.handleSave();
      }
    });

    // Description textarea (persisted as indented lines directly under task)
    mainCol.createEl("label", {
      text: "Description",
      cls: "tf-detail-field-label",
    });
    const descArea = mainCol.createEl("textarea", {
      cls: "tf-detail-desc-input",
      placeholder: "Add notes or details (saved as indented Markdown lines)...",
    });
    descArea.value = this.descVal;
    descArea.rows = 4;
    descArea.addEventListener("input", () => {
      this.descVal = descArea.value;
    });

    // Sub-tasks section placeholder (updated dynamically)
    mainCol.createDiv({ cls: "tf-detail-subtasks-host" });
    this.renderSubtasksSection();

    // Right column: Metadata fields
    // 1. Project & Section
    this.renderMetaProjectSection(metaCol);

    // 2. Due date + quick chips + time
    this.renderMetaDueDate(metaCol);

    // 3. Hard Deadline
    this.renderMetaDeadline(metaCol);

    // 4. Duration & Reminder
    this.renderMetaDurationAndReminder(metaCol);

    // 5. Priority
    this.renderMetaPriority(metaCol);

    // 4. Labels
    this.renderMetaLabels(metaCol);

    // 5. Recurrence
    this.renderMetaRecurrence(metaCol);

    // Footer: Duplicate, Delete, Cancel, Save
    const footer = contentEl.createDiv({ cls: "tf-detail-footer" });
    const leftFooter = footer.createDiv({ cls: "tf-detail-footer-left" });

    const dupBtn = leftFooter.createEl("button", {
      type: "button",
      text: "Duplicate",
      cls: "tf-btn-secondary tf-btn-sm",
    });
    dupBtn.addEventListener("click", () => {
      void this.store.duplicateTask(this.task).then(() => {
        new Notice("Task duplicated");
      });
    });

    const delBtn = leftFooter.createEl("button", {
      type: "button",
      text: "Delete",
      cls: "tf-btn-danger tf-btn-sm",
    });
    delBtn.addEventListener("click", () => {
      void this.store.deleteTask(this.task).then(() => {
        this.close();
      });
    });

    const rightFooter = footer.createDiv({ cls: "tf-detail-footer-right" });
    const cancelBtn = rightFooter.createEl("button", {
      type: "button",
      text: "Close",
      cls: "tf-btn-secondary tf-btn-sm",
    });
    cancelBtn.addEventListener("click", () => this.close());

    const saveBtn = rightFooter.createEl("button", {
      type: "button",
      text: "Save changes",
      cls: "tf-btn-primary tf-btn-sm",
    });
    saveBtn.addEventListener("click", () => {
      void this.handleSave();
    });

    window.setTimeout(() => titleInput.focus(), 10);
  }

  private renderSubtasksSection(): void {
    const host = this.contentEl.querySelector(".tf-detail-subtasks-host");
    if (!host) return;
    host.empty();

    const subtasks = this.store.getSubtasks(this.task);
    const doneCount = subtasks.filter((s) => s.completed).length;

    const header = host.createDiv({ cls: "tf-detail-subtasks-header" });
    header.createSpan({
      text:
        subtasks.length > 0
          ? `Sub-tasks (${doneCount}/${subtasks.length})`
          : "Sub-tasks",
      cls: "tf-detail-field-label",
    });

    const list = host.createDiv({ cls: "tf-detail-subtasks-list" });
    for (const sub of subtasks) {
      const row = list.createDiv({
        cls: `tf-detail-subtask-row ${sub.completed ? "is-completed" : ""}`,
      });

      const cb = row.createEl("button", {
        type: "button",
        cls: `tf-checkbox tf-priority-${sub.priority} ${
          sub.completed ? "is-checked" : ""
        }`,
      });
      if (sub.completed) {
        cb.createSpan({ text: "✓", cls: "tf-checkbox-tick" });
      }
      cb.addEventListener("click", () => {
        void this.store.toggleTask(sub);
      });

      const titleBtn = row.createEl("button", {
        type: "button",
        text: sub.title,
        cls: "tf-detail-subtask-title",
      });
      titleBtn.addEventListener("click", () => {
        this.close();
        new TaskDetailModal(this.app, this.store, sub, this.options).open();
      });

      if (sub.dueDate) {
        row.createSpan({
          text: formatHumanDate(sub.dueDate),
          cls: "tf-detail-subtask-date",
        });
      }

      const outdentBtn = row.createEl("button", {
        type: "button",
        text: "←",
        cls: "tf-btn-ghost tf-btn-xs",
        attr: { title: "Outdent subtask" },
      });
      outdentBtn.addEventListener("click", () => {
        void this.store.changeTaskIndent(sub, "outdent");
      });
    }

    const addForm = host.createEl("form", { cls: "tf-detail-subtask-add" });
    const addInput = addForm.createEl("input", {
      type: "text",
      placeholder: "+ Add sub-task and press Enter...",
      cls: "tf-detail-subtask-input",
    });
    const addBtn = addForm.createEl("button", {
      type: "submit",
      text: "Add",
      cls: "tf-btn-secondary tf-btn-xs",
    });
    addForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const val = addInput.value.trim();
      if (!val) return;
      addInput.disabled = true;
      addBtn.disabled = true;
      void this.store.addSubtask(this.task, val).then(() => {
        addInput.value = "";
        addInput.disabled = false;
        addBtn.disabled = false;
        addInput.focus();
      });
    });
  }

  private renderMetaProjectSection(metaCol: HTMLElement): void {
    const group = metaCol.createDiv({ cls: "tf-detail-meta-group" });
    group.createEl("label", { text: "Project", cls: "tf-detail-field-label" });

    const snap = this.store.getSnapshot();
    const projSelect = group.createEl("select", { cls: "tf-detail-select" });

    const fileOptions: { path: string; name: string }[] = [];
    if (this.options.inboxFile) {
      fileOptions.push({ path: this.options.inboxFile, name: "Inbox" });
    }
    for (const p of snap.projects) {
      if (!fileOptions.some((o) => o.path === p.filePath)) {
        fileOptions.push({ path: p.filePath, name: p.name });
      }
    }
    if (!fileOptions.some((o) => o.path === this.targetFilePath)) {
      fileOptions.push({
        path: this.targetFilePath,
        name: this.targetFilePath.replace(/\.md$/i, ""),
      });
    }

    for (const opt of fileOptions) {
      const optionEl = projSelect.createEl("option", {
        text: opt.name,
        value: opt.path,
      });
      if (opt.path === this.targetFilePath) {
        optionEl.selected = true;
      }
    }

    const sectionWrap = group.createDiv({ cls: "tf-detail-section-wrap" });
    sectionWrap.createEl("label", {
      text: "Section",
      cls: "tf-detail-field-label",
    });
    const sectionSelect = sectionWrap.createEl("select", {
      cls: "tf-detail-select",
    });

    const populateSections = (filePath: string, currentSec: string) => {
      sectionSelect.empty();
      sectionSelect.createEl("option", { text: "(No section)", value: "" });
      const proj = snap.projects.find((p) => p.filePath === filePath);
      const sectionNames = proj?.sections.map((s) => s.name) ?? [];
      for (const secName of sectionNames) {
        const op = sectionSelect.createEl("option", {
          text: secName,
          value: secName,
        });
        if (secName === currentSec) op.selected = true;
      }
      if (currentSec && !sectionNames.includes(currentSec)) {
        const op = sectionSelect.createEl("option", {
          text: currentSec,
          value: currentSec,
        });
        op.selected = true;
      }
    };

    populateSections(this.targetFilePath, this.targetSection);

    projSelect.addEventListener("change", () => {
      this.targetFilePath = projSelect.value;
      this.targetSection = "";
      populateSections(this.targetFilePath, "");
    });

    sectionSelect.addEventListener("change", () => {
      this.targetSection = sectionSelect.value;
    });
  }

  private renderMetaDueDate(metaCol: HTMLElement): void {
    const group = metaCol.createDiv({ cls: "tf-detail-meta-group" });
    group.createEl("label", {
      text: "Due date & time",
      cls: "tf-detail-field-label",
    });

    const dateInput = group.createEl("input", {
      type: "date",
      value: this.dueDateVal,
      cls: "tf-detail-input",
    });
    dateInput.addEventListener("change", () => {
      this.dueDateVal = dateInput.value;
    });

    const chips = group.createDiv({ cls: "tf-detail-quick-chips" });
    const today = getTodayStr();
    const tomorrow = addDays(today, 1);
    const nextWeek = addDays(today, 7);

    const presets: { label: string; value: string }[] = [
      { label: "Today", value: today },
      { label: "Tmrw", value: tomorrow },
      { label: "Next wk", value: nextWeek },
      { label: "Clear", value: "" },
    ];
    for (const preset of presets) {
      const btn = chips.createEl("button", {
        type: "button",
        text: preset.label,
        cls: "tf-btn-ghost tf-btn-xs",
      });
      btn.addEventListener("click", () => {
        this.dueDateVal = preset.value;
        dateInput.value = preset.value;
      });
    }

    const timeInput = group.createEl("input", {
      type: "time",
      value: this.dueTimeVal,
      cls: "tf-detail-input",
    });
    timeInput.addEventListener("change", () => {
      this.dueTimeVal = timeInput.value;
    });
  }

  private renderMetaDeadline(metaCol: HTMLElement): void {
    const group = metaCol.createDiv({ cls: "tf-detail-meta-group" });
    group.createEl("label", {
      text: "Deadline (hard cutoff)",
      cls: "tf-detail-field-label",
    });
    const row = group.createDiv({ cls: "tf-detail-inline-row" });
    const input = row.createEl("input", {
      type: "date",
      value: this.deadlineVal,
      cls: "tf-detail-input",
    });
    input.addEventListener("change", () => {
      this.deadlineVal = input.value;
    });
    const clearBtn = row.createEl("button", {
      type: "button",
      text: "Clear",
      cls: "tf-btn-ghost tf-btn-xs",
    });
    clearBtn.addEventListener("click", () => {
      this.deadlineVal = "";
      input.value = "";
    });
  }

  private renderMetaDurationAndReminder(metaCol: HTMLElement): void {
    const durGroup = metaCol.createDiv({ cls: "tf-detail-meta-group" });
    durGroup.createEl("label", {
      text: "Duration (minutes)",
      cls: "tf-detail-field-label",
    });
    const durInput = durGroup.createEl("input", {
      type: "number",
      value: this.durationVal,
      placeholder: "e.g. 45",
      cls: "tf-detail-input",
    });
    durInput.min = "1";
    durInput.addEventListener("input", () => {
      this.durationVal = durInput.value;
    });

    const remGroup = metaCol.createDiv({ cls: "tf-detail-meta-group" });
    remGroup.createEl("label", {
      text: "Reminder (-30m, 09:00, YYYY-MM-DD HH:mm)",
      cls: "tf-detail-field-label",
    });
    const remInput = remGroup.createEl("input", {
      type: "text",
      value: this.reminderVal,
      placeholder: "e.g. -30m or 09:00",
      cls: "tf-detail-input",
    });
    remInput.addEventListener("input", () => {
      this.reminderVal = remInput.value;
    });
  }

  private renderMetaPriority(metaCol: HTMLElement): void {
    const group = metaCol.createDiv({ cls: "tf-detail-meta-group" });
    group.createEl("label", { text: "Priority", cls: "tf-detail-field-label" });

    const pills = group.createDiv({ cls: "tf-detail-priority-pills" });
    const levels: Priority[] = [1, 2, 3, 4];
    const buttons: HTMLButtonElement[] = [];

    const syncActive = () => {
      buttons.forEach((btn, idx) => {
        btn.toggleClass("is-active", levels[idx] === this.priorityVal);
      });
    };

    for (const p of levels) {
      const btn = pills.createEl("button", {
        type: "button",
        text: `P${p}`,
        cls: `tf-priority-pill tf-p${p}`,
      });
      btn.addEventListener("click", () => {
        this.priorityVal = p;
        syncActive();
      });
      buttons.push(btn);
    }
    syncActive();
  }

  private renderMetaLabels(metaCol: HTMLElement): void {
    const group = metaCol.createDiv({ cls: "tf-detail-meta-group" });
    group.createEl("label", {
      text: "Labels (comma separated)",
      cls: "tf-detail-field-label",
    });
    const input = group.createEl("input", {
      type: "text",
      value: this.labelsVal,
      placeholder: "work, urgent",
      cls: "tf-detail-input",
    });
    input.addEventListener("input", () => {
      this.labelsVal = input.value;
    });
  }

  private renderMetaRecurrence(metaCol: HTMLElement): void {
    const group = metaCol.createDiv({ cls: "tf-detail-meta-group" });
    group.createEl("label", {
      text: "Recurrence",
      cls: "tf-detail-field-label",
    });
    const input = group.createEl("input", {
      type: "text",
      value: this.recurrenceVal,
      placeholder: "e.g. every day, every Monday",
      cls: "tf-detail-input",
    });
    input.addEventListener("input", () => {
      this.recurrenceVal = input.value;
    });
  }

  private async handleToggleCurrentTask(): Promise<void> {
    if (!this.task.completed) {
      const openChildren = this.store
        .getDescendantTasks(this.task)
        .filter((c) => !c.completed);
      if (openChildren.length > 0) {
        new ParentCompleteModal(
          this.app,
          this.task,
          openChildren.length,
          (choice) => {
            if (choice === "cancel") return;
            void this.store
              .toggleTask(this.task, { completeChildren: choice === "all" })
              .then(() => this.close());
          }
        ).open();
        return;
      }
    }
    await this.store.toggleTask(this.task);
    this.close();
  }

  private async handleSave(): Promise<void> {
    const cleanTitle = this.titleVal.trim();
    if (!cleanTitle) {
      new Notice("Task title cannot be empty.");
      return;
    }

    const cleanRecurrence = this.recurrenceVal.trim() || null;
    if (cleanRecurrence && !isValidRecurrence(cleanRecurrence)) {
      new Notice(`Unrecognized recurrence pattern: "${cleanRecurrence}"`);
      return;
    }

    const cleanLabels = this.labelsVal
      .split(/[,\s]+/)
      .map((s) => s.replace(/^#/, "").trim())
      .filter(Boolean);

    const parsedDuration = this.durationVal.trim()
      ? Math.max(1, parseInt(this.durationVal.trim(), 10))
      : null;

    await this.store.updateTask(this.task, {
      title: cleanTitle,
      description: this.descVal,
      priority: this.priorityVal,
      dueDate: this.dueDateVal || null,
      dueTime: this.dueTimeVal || null,
      deadline: this.deadlineVal || null,
      durationMinutes:
        parsedDuration !== null && Number.isFinite(parsedDuration)
          ? parsedDuration
          : null,
      reminder: this.reminderVal.trim() || null,
      labels: cleanLabels,
      recurrence: cleanRecurrence,
    });

    // If moved to another project or section, perform move after metadata update
    const currentSnap = this.store.getSnapshot();
    const refreshed =
      currentSnap.tasks.find(
        (t) =>
          (this.task.blockId && t.blockId === this.task.blockId) ||
          t.id === this.task.id ||
          (t.filePath === this.task.filePath &&
            t.lineNumber === this.task.lineNumber)
      ) ?? this.task;

    const targetSec = this.targetSection || null;
    if (this.targetFilePath !== refreshed.filePath) {
      await this.store.moveTaskToFile(refreshed, this.targetFilePath, targetSec);
    } else if (targetSec !== (refreshed.section || null)) {
      await this.store.moveTaskToSection(refreshed, targetSec);
    }

    this.close();
  }
}
