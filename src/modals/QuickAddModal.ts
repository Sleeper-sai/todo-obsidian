import { App, Modal, Notice } from "obsidian";
import {
  addDays,
  formatDuration,
  formatHumanDate,
  getTodayStr,
} from "../core/dateUtils";
import {
  AutocompleteSuggestion,
  AutocompleteTrigger,
  buildHighlightedSegments,
  getAutocompleteTrigger,
} from "../core/quickAddAutocomplete";
import { parseQuickAdd } from "../core/quickAddParser";
import { TaskStore } from "../store/taskStore";
import { Priority, ViewType } from "../types";

const RECURRENCE_PRESETS = [
  { label: "No repeat", value: "" },
  { label: "Every day", value: "every day" },
  { label: "Every weekday", value: "every weekday" },
  { label: "Every week", value: "every week" },
  { label: "Every 2 weeks", value: "every 2 weeks" },
  { label: "Every month", value: "every month" },
  { label: "Every year", value: "every year" },
  { label: "Custom...", value: "__custom__" },
];

export interface QuickAddModalOptions {
  weekStartsOnMonday?: boolean;
  smartDateRecognition?: boolean;
  defaultPriority?: Priority;
}

export class QuickAddModal extends Modal {
  private store: TaskStore;
  private defaultView?: ViewType;
  private defaultSection?: string | null;
  private options: QuickAddModalOptions;

  private focusTimer: number | null = null;

  constructor(
    app: App,
    store: TaskStore,
    defaultView?: ViewType,
    defaultSection?: string | null,
    options: QuickAddModalOptions = {}
  ) {
    super(app);
    this.store = store;
    this.defaultView = defaultView;
    this.defaultSection = defaultSection ?? null;
    this.options = options;
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("taskflow-quickadd-modal");

    const snapshot = this.store.getSnapshot();
    const today = getTodayStr();
    const tomorrow = addDays(today, 1);
    const nextWeek = addDays(today, 7);

    const header = contentEl.createDiv({ cls: "taskflow-quickadd-header" });
    header.createEl("h3", { text: "Add Task" });

    const inputWrap = contentEl.createDiv({ cls: "tf-hl-input-wrap" });
    const backdropEl = inputWrap.createDiv({
      cls: "tf-hl-backdrop",
      attr: { "aria-hidden": "true" },
    });
    const inputEl = inputWrap.createEl("input", {
      type: "text",
      cls: "taskflow-quickadd-input tf-hl-input",
      placeholder:
        'Task title or Quick Add (e.g. "Review design mon 3pm p1 #Work /ToDo @urgent !30m before for 45m")',
      attr: { spellcheck: "false" },
    });
    const acDropdown = inputWrap.createDiv({
      cls: "tf-ac-dropdown",
    });
    acDropdown.style.display = "none";

    const previewEl = contentEl.createDiv({ cls: "taskflow-quickadd-preview" });

    // Clickable Quick Pills Row (Project / Date / Priority) + "More details" toggle
    const quickPillsRow = contentEl.createDiv({
      cls: "tf-modal-quick-pills",
    });
    const pillDateBtn = quickPillsRow.createEl("button", {
      type: "button",
      cls: "tf-qa-pill",
      text: "📅 Today",
    });
    const pillPrioBtn = quickPillsRow.createEl("button", {
      type: "button",
      cls: "tf-qa-pill",
      text: "⚑ Priority 4",
    });
    const pillProjBtn = quickPillsRow.createEl("button", {
      type: "button",
      cls: "tf-qa-pill",
      text: "📁 Inbox",
    });

    // Structured Task Details Form (collapsed by default; expands with "More details")
    const detailsToggleRow = contentEl.createDiv({
      cls: "tf-modal-details-header",
    });
    const detailsToggleBtn = detailsToggleRow.createEl("button", {
      type: "button",
      cls: "tf-modal-details-toggle",
      text: "▸ More details",
      attr: { "aria-expanded": "false" },
    });

    const detailsGrid = contentEl.createDiv({ cls: "tf-modal-details-grid" });
    detailsGrid.style.display = "none";

    // 1. Due Date + Quick Chips
    const dateField = detailsGrid.createDiv({ cls: "tf-modal-field" });
    dateField.createEl("label", { text: "Due Date" });
    const dateRow = dateField.createDiv({ cls: "tf-modal-date-row" });
    const dateInput = dateRow.createEl("input", {
      type: "date",
      cls: "tf-modal-input",
    });
    if (this.defaultView?.kind === "today") {
      dateInput.value = today;
    }

    const dateQuickBtns = dateRow.createDiv({ cls: "tf-modal-quick-dates" });
    const todayBtn = dateQuickBtns.createEl("button", {
      type: "button",
      text: "Today",
      cls: "tf-mini-btn",
    });
    const tmrwBtn = dateQuickBtns.createEl("button", {
      type: "button",
      text: "Tmrw",
      cls: "tf-mini-btn",
    });
    const nextWkBtn = dateQuickBtns.createEl("button", {
      type: "button",
      text: "+7d",
      cls: "tf-mini-btn",
    });
    const clearDateBtn = dateQuickBtns.createEl("button", {
      type: "button",
      text: "Clear",
      cls: "tf-mini-btn",
    });

    // 2. Due Time
    const timeField = detailsGrid.createDiv({ cls: "tf-modal-field" });
    timeField.createEl("label", { text: "Time (optional)" });
    const timeInput = timeField.createEl("input", {
      type: "time",
      cls: "tf-modal-input",
    });

    // 3. Priority
    const priorityField = detailsGrid.createDiv({ cls: "tf-modal-field" });
    priorityField.createEl("label", { text: "Priority" });
    const prioritySelect = priorityField.createEl("select", {
      cls: "tf-modal-input",
    });
    prioritySelect.createEl("option", { value: "", text: "Auto (or P4 Normal)" });
    prioritySelect.createEl("option", { value: "1", text: "P1 — Urgent" });
    prioritySelect.createEl("option", { value: "2", text: "P2 — High" });
    prioritySelect.createEl("option", { value: "3", text: "P3 — Medium" });
    prioritySelect.createEl("option", { value: "4", text: "P4 — Normal" });

    // 4. Project
    const projectField = detailsGrid.createDiv({ cls: "tf-modal-field" });
    projectField.createEl("label", { text: "Project" });
    const projectSelect = projectField.createEl("select", {
      cls: "tf-modal-input",
    });
    projectSelect.createEl("option", { value: "", text: "Inbox (Default)" });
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

    // 5. Section
    const sectionField = detailsGrid.createDiv({ cls: "tf-modal-field" });
    sectionField.createEl("label", { text: "Section (optional)" });
    const sectionSelect = sectionField.createEl("select", {
      cls: "tf-modal-input",
    });

    const populateSections = () => {
      sectionSelect.empty();
      sectionSelect.createEl("option", { value: "", text: "(No Section)" });
      const selectedProj = snapshot.projects.find(
        (p) => p.filePath === projectSelect.value
      );
      if (selectedProj) {
        for (const sec of selectedProj.sections) {
          if (sec.headingLine === null) continue;
          const opt = sectionSelect.createEl("option", {
            value: sec.name,
            text: sec.name,
          });
          if (
            this.defaultSection &&
            sec.name.toLowerCase() === this.defaultSection.toLowerCase()
          ) {
            opt.selected = true;
          }
        }
      }
    };
    populateSections();

    // 6. Recurrence
    const recurrenceField = detailsGrid.createDiv({ cls: "tf-modal-field" });
    recurrenceField.createEl("label", { text: "Repeat" });
    const recurrenceSelect = recurrenceField.createEl("select", {
      cls: "tf-modal-input",
    });
    for (const preset of RECURRENCE_PRESETS) {
      recurrenceSelect.createEl("option", {
        value: preset.value,
        text: preset.label,
      });
    }
    const customRecurrenceInput = recurrenceField.createEl("input", {
      type: "text",
      cls: "tf-modal-input tf-modal-custom-repeat",
      placeholder: "e.g. every 3rd friday, every! 2 weeks",
    });
    customRecurrenceInput.style.display = "none";

    // 7. Deadline, Duration & Reminder
    const deadlineField = detailsGrid.createDiv({ cls: "tf-modal-field" });
    deadlineField.createEl("label", { text: "Deadline (cutoff)" });
    const deadlineInput = deadlineField.createEl("input", {
      type: "date",
      cls: "tf-modal-input",
    });

    const durationReminderField = detailsGrid.createDiv({
      cls: "tf-modal-field",
    });
    durationReminderField.createEl("label", { text: "Duration (min) & Reminder" });
    const drRow = durationReminderField.createDiv({
      cls: "tf-detail-inline-row",
    });
    const durationInput = drRow.createEl("input", {
      type: "number",
      cls: "tf-modal-input",
      placeholder: "45m",
    });
    durationInput.min = "1";
    const reminderInput = drRow.createEl("input", {
      type: "text",
      cls: "tf-modal-input",
      placeholder: "-30m or 09:00",
    });

    // 8. Labels (spans full width)
    const labelsField = detailsGrid.createDiv({
      cls: "tf-modal-field tf-modal-field-wide",
    });
    labelsField.createEl("label", {
      text: "Labels (comma or space separated)",
    });
    const labelsInput = labelsField.createEl("input", {
      type: "text",
      cls: "tf-modal-input",
      placeholder: "e.g. work, urgent",
    });
    if (this.defaultView?.kind === "label") {
      labelsInput.value = this.defaultView.label;
    }

    if (snapshot.labels.length > 0) {
      const labelChipsRow = labelsField.createDiv({
        cls: "tf-modal-label-suggestions",
      });
      for (const lbl of snapshot.labels.slice(0, 10)) {
        const chip = labelChipsRow.createEl("button", {
          type: "button",
          cls: "tf-mini-btn",
          text: `#${lbl.name}`,
        });
        chip.addEventListener("click", () => {
          const existing = labelsInput.value
            .split(/[,\s]+/)
            .map((s) => s.replace(/^#/, "").trim())
            .filter(Boolean);
          if (!existing.some((x) => x.toLowerCase() === lbl.name.toLowerCase())) {
            existing.push(lbl.name);
            labelsInput.value = existing.join(", ");
            renderPreview();
          }
        });
      }
    }

    // Bottom Actions & Hints
    const controlsRow = contentEl.createDiv({
      cls: "taskflow-quickadd-controls",
    });

    const hintEl = controlsRow.createDiv({ cls: "taskflow-quickadd-hint" });
    hintEl.setText("Enter: Add · Shift+Enter: Add & Another · Esc: Cancel");

    const buttonGroup = controlsRow.createDiv({
      cls: "taskflow-quickadd-buttons",
    });
    const cancelBtn = buttonGroup.createEl("button", {
      text: "Cancel",
      type: "button",
      cls: "tf-btn tf-btn-secondary tf-btn-sm taskflow-btn-secondary",
    });
    const addAnotherBtn = buttonGroup.createEl("button", {
      text: "Add & Another",
      type: "button",
      cls: "tf-btn tf-btn-secondary tf-btn-sm taskflow-btn-secondary",
    });
    const submitBtn = buttonGroup.createEl("button", {
      text: "Add Task",
      type: "button",
      cls: "tf-btn tf-btn-primary tf-btn-sm taskflow-btn-primary mod-cta",
    });

    let detailsVisible = false;
    detailsToggleBtn.addEventListener("click", () => {
      detailsVisible = !detailsVisible;
      detailsGrid.style.display = detailsVisible ? "grid" : "none";
      detailsToggleBtn.setAttribute("aria-expanded", String(detailsVisible));
      detailsToggleBtn.setText(
        detailsVisible ? "▾ Less details" : "▸ More details"
      );
    });

    const resolveEffectiveFields = () => {
      const raw = inputEl.value;
      const knownNames = snapshot.projects.map((p) => p.name);
      const parsed = parseQuickAdd(raw, {
        knownProjectNames: knownNames,
        weekStartsOnMonday: this.options.weekStartsOnMonday ?? true,
        smartDateRecognition: this.options.smartDateRecognition ?? true,
        defaultPriority: this.options.defaultPriority ?? 4,
      });

      const effectiveDueDate = dateInput.value || parsed.dueDate || null;
      const effectiveDueTime = timeInput.value || parsed.dueTime || null;
      const effectiveDeadline = deadlineInput.value || parsed.deadline || null;
      const manualDur = durationInput.value.trim()
        ? Math.max(1, parseInt(durationInput.value.trim(), 10))
        : null;
      const effectiveDuration =
        manualDur && Number.isFinite(manualDur)
          ? manualDur
          : parsed.durationMinutes;
      const effectiveReminder =
        reminderInput.value.trim() || parsed.reminder || null;
      const effectivePriority: Priority = prioritySelect.value
        ? (parseInt(prioritySelect.value, 10) as Priority)
        : parsed.priority;

      const explicitRecurrence =
        recurrenceSelect.value === "__custom__"
          ? customRecurrenceInput.value.trim() || null
          : recurrenceSelect.value || null;
      const effectiveRecurrence = explicitRecurrence ?? parsed.recurrence;

      const formLabels = labelsInput.value
        .split(/[,\s]+/)
        .map((s) => s.replace(/^#/, "").trim())
        .filter(Boolean);
      const mergedLabels = [...parsed.labels];
      for (const fl of formLabels) {
        if (!mergedLabels.some((l) => l.toLowerCase() === fl.toLowerCase())) {
          mergedLabels.push(fl);
        }
      }

      const targetProjectPath = parsed.projectQuery
        ? this.store.resolveProjectPath(parsed.projectQuery)
        : projectSelect.value || null;

      const targetSection =
        sectionSelect.value || parsed.sectionQuery || this.defaultSection || null;

      return {
        parsed,
        title: parsed.title,
        dueDate: effectiveDueDate,
        dueTime: effectiveDueTime,
        deadline: effectiveDeadline,
        durationMinutes: effectiveDuration,
        reminder: effectiveReminder,
        priority: effectivePriority,
        recurrence: effectiveRecurrence,
        labels: mergedLabels,
        projectQuery: parsed.projectQuery,
        targetProjectPath,
        targetSection,
      };
    };

    let activeTrigger: AutocompleteTrigger | null = null;
    let activeAcIndex = 0;

    const renderHighlightBackdrop = (tokens = resolveEffectiveFields().parsed.tokens) => {
      backdropEl.empty();
      const raw = inputEl.value;
      const segments = buildHighlightedSegments(raw, tokens);
      for (const seg of segments) {
        if (seg.kind) {
          backdropEl.createSpan({
            text: seg.text,
            cls: `tf-hl-tok is-${seg.kind}`,
          });
        } else {
          backdropEl.createSpan({ text: seg.text });
        }
      }
      backdropEl.scrollLeft = inputEl.scrollLeft;
    };

    const applyAutocomplete = (sug: AutocompleteSuggestion) => {
      if (!activeTrigger) return;
      const val = inputEl.value;
      const nextVal =
        val.slice(0, activeTrigger.start) +
        sug.insertText +
        val.slice(activeTrigger.end);
      const nextCursor = activeTrigger.start + sug.insertText.length;
      inputEl.value = nextVal;
      inputEl.setSelectionRange(nextCursor, nextCursor);
      activeTrigger = null;
      acDropdown.style.display = "none";
      renderPreview();
      inputEl.focus();
    };

    const updateAutocomplete = () => {
      const cursor = inputEl.selectionStart ?? inputEl.value.length;
      activeTrigger = getAutocompleteTrigger(inputEl.value, cursor, {
        projects: snapshot.projects,
        labels: snapshot.labels,
        selectedProjectPath: projectSelect.value || null,
      });
      acDropdown.empty();
      if (!activeTrigger) {
        acDropdown.style.display = "none";
        return;
      }
      if (activeAcIndex >= activeTrigger.suggestions.length) {
        activeAcIndex = 0;
      }
      acDropdown.style.display = "flex";
      activeTrigger.suggestions.forEach((sug, idx) => {
        const itemBtn = acDropdown.createEl("button", {
          type: "button",
          cls: `tf-ac-item ${idx === activeAcIndex ? "is-active" : ""}`,
        });
        itemBtn.createSpan({
          text: sug.kind === "project" ? "📁" : sug.kind === "section" ? "/" : "#",
          cls: "tf-ac-icon",
        });
        itemBtn.createSpan({ text: sug.label, cls: "tf-ac-label" });
        if (sug.detail) {
          itemBtn.createSpan({ text: sug.detail, cls: "tf-ac-detail" });
        }
        itemBtn.addEventListener("mousedown", (e) => {
          e.preventDefault();
          applyAutocomplete(sug);
        });
        if (idx === activeAcIndex) {
          itemBtn.scrollIntoView({ block: "nearest" });
        }
      });
    };

    const syncQuickPills = (resolved: ReturnType<typeof resolveEffectiveFields>) => {
      pillDateBtn.setText(
        resolved.dueDate
          ? `📅 ${formatHumanDate(resolved.dueDate)}`
          : "📅 Schedule"
      );
      pillDateBtn.toggleClass("is-active", Boolean(resolved.dueDate));

      pillPrioBtn.setText(`⚑ P${resolved.priority}`);
      pillPrioBtn.toggleClass("is-active", resolved.priority < 4);

      const pName = resolved.projectQuery
        ? resolved.projectQuery
        : resolved.targetProjectPath
          ? snapshot.projects.find(
              (p) => p.filePath === resolved.targetProjectPath
            )?.name ?? "Project"
          : "Inbox";
      pillProjBtn.setText(
        `📁 ${pName}${resolved.targetSection ? ` / ${resolved.targetSection}` : ""}`
      );
      pillProjBtn.toggleClass("is-active", Boolean(resolved.targetProjectPath));
    };

    const renderPreview = () => {
      previewEl.empty();
      const raw = inputEl.value;
      const resolved = resolveEffectiveFields();
      syncQuickPills(resolved);
      renderHighlightBackdrop(resolved.parsed.tokens);
      updateAutocomplete();

      if (
        !raw.trim() &&
        !resolved.dueDate &&
        !resolved.deadline &&
        !resolved.durationMinutes &&
        !resolved.reminder &&
        resolved.priority === 4 &&
        !resolved.recurrence &&
        resolved.labels.length === 0
      ) {
        const emptyChip = previewEl.createSpan({
          cls: "taskflow-preview-empty",
        });
        emptyChip.setText(
          "Type naturally above (#project, /section, @label, p1-p4, !30m before, for 45m, {2027-01-15})..."
        );
        return;
      }

      const titleChip = previewEl.createSpan({
        cls: "taskflow-preview-title",
      });
      titleChip.setText(resolved.title || "(Untitled)");

      if (resolved.dueDate) {
        const dueChip = previewEl.createSpan({
          cls: "taskflow-preview-chip is-date",
        });
        dueChip.setText(
          `📅 ${formatHumanDate(resolved.dueDate)}${
            resolved.dueTime ? ` ${resolved.dueTime}` : ""
          }`
        );
      }

      if (resolved.deadline) {
        const dlChip = previewEl.createSpan({
          cls: "taskflow-preview-chip is-deadline",
        });
        dlChip.setText(`🎯 ${formatHumanDate(resolved.deadline)}`);
      }

      if (resolved.durationMinutes) {
        const durChip = previewEl.createSpan({
          cls: "taskflow-preview-chip is-duration",
        });
        durChip.setText(`⏱ ${formatDuration(resolved.durationMinutes)}`);
      }

      if (resolved.reminder) {
        const remChip = previewEl.createSpan({
          cls: "taskflow-preview-chip is-reminder",
        });
        remChip.setText(`🔔 ${resolved.reminder}`);
      }

      if (resolved.priority < 4) {
        const pChip = previewEl.createSpan({
          cls: `taskflow-preview-chip is-p${resolved.priority}`,
        });
        pChip.setText(`P${resolved.priority}`);
      }

      if (resolved.recurrence) {
        const rChip = previewEl.createSpan({
          cls: "taskflow-preview-chip is-recurrence",
        });
        rChip.setText(`🔁 ${resolved.recurrence}`);
      }

      const targetProjName = resolved.projectQuery
        ? resolved.projectQuery
        : resolved.targetProjectPath
          ? snapshot.projects.find(
              (p) => p.filePath === resolved.targetProjectPath
            )?.name ?? "Project"
          : "Inbox";
      const projChip = previewEl.createSpan({
        cls: "taskflow-preview-chip is-project",
      });
      projChip.setText(
        `📁 ${targetProjName}${
          resolved.targetSection ? ` / ${resolved.targetSection}` : ""
        }`
      );

      for (const lbl of resolved.labels) {
        const lChip = previewEl.createSpan({
          cls: "taskflow-preview-chip is-label",
        });
        lChip.setText(`#${lbl}`);
      }
    };

    const submitTask = async (keepOpen: boolean) => {
      const raw = inputEl.value.trim();
      if (!raw) {
        new Notice("Please enter a task title.");
        return;
      }

      const resolved = resolveEffectiveFields();
      if (!resolved.title) {
        new Notice("Task title cannot be empty.");
        return;
      }

      await this.store.addTask({
        title: resolved.title,
        dueDate: resolved.dueDate,
        dueTime: resolved.dueTime,
        deadline: resolved.deadline,
        durationMinutes: resolved.durationMinutes,
        reminder: resolved.reminder,
        priority: resolved.priority,
        labels: resolved.labels,
        recurrence: resolved.recurrence,
        filePath: resolved.targetProjectPath,
        section: resolved.targetSection,
      });

      new Notice(`Added "${resolved.title}"`);
      if (keepOpen) {
        inputEl.value = "";
        timeInput.value = "";
        deadlineInput.value = "";
        durationInput.value = "";
        reminderInput.value = "";
        prioritySelect.value = "";
        recurrenceSelect.value = "";
        customRecurrenceInput.value = "";
        customRecurrenceInput.style.display = "none";
        if (this.defaultView?.kind !== "label") {
          labelsInput.value = "";
        }
        renderPreview();
        inputEl.focus();
      } else {
        this.close();
      }
    };

    pillDateBtn.addEventListener("click", () => {
      if (!dateInput.value) dateInput.value = today;
      else if (dateInput.value === today) dateInput.value = tomorrow;
      else if (dateInput.value === tomorrow) dateInput.value = nextWeek;
      else dateInput.value = "";
      renderPreview();
      inputEl.focus();
    });

    pillPrioBtn.addEventListener("click", () => {
      const curr = prioritySelect.value
        ? parseInt(prioritySelect.value, 10)
        : 4;
      const next = curr === 4 ? 1 : curr === 1 ? 2 : curr === 2 ? 3 : 4;
      prioritySelect.value = next === 4 ? "" : String(next);
      renderPreview();
      inputEl.focus();
    });

    pillProjBtn.addEventListener("click", () => {
      const opts = ["", ...snapshot.projects.map((p) => p.filePath)];
      const curIdx = opts.indexOf(projectSelect.value);
      projectSelect.value = opts[(curIdx + 1) % opts.length] ?? "";
      populateSections();
      renderPreview();
      inputEl.focus();
    });

    todayBtn.addEventListener("click", () => {
      dateInput.value = today;
      renderPreview();
    });
    tmrwBtn.addEventListener("click", () => {
      dateInput.value = tomorrow;
      renderPreview();
    });
    nextWkBtn.addEventListener("click", () => {
      dateInput.value = nextWeek;
      renderPreview();
    });
    clearDateBtn.addEventListener("click", () => {
      dateInput.value = "";
      timeInput.value = "";
      renderPreview();
    });

    projectSelect.addEventListener("change", () => {
      populateSections();
      renderPreview();
    });
    sectionSelect.addEventListener("change", renderPreview);
    dateInput.addEventListener("change", renderPreview);
    timeInput.addEventListener("change", renderPreview);
    prioritySelect.addEventListener("change", renderPreview);
    labelsInput.addEventListener("input", renderPreview);
    recurrenceSelect.addEventListener("change", () => {
      customRecurrenceInput.style.display =
        recurrenceSelect.value === "__custom__" ? "block" : "none";
      renderPreview();
    });
    customRecurrenceInput.addEventListener("input", renderPreview);

    deadlineInput.addEventListener("change", renderPreview);
    durationInput.addEventListener("input", renderPreview);
    reminderInput.addEventListener("input", renderPreview);
    inputEl.addEventListener("scroll", () => {
      backdropEl.scrollLeft = inputEl.scrollLeft;
    });
    inputEl.addEventListener("click", updateAutocomplete);
    inputEl.addEventListener("input", renderPreview);
    inputEl.addEventListener("keydown", (e: KeyboardEvent) => {
      if (activeTrigger && activeTrigger.suggestions.length > 0) {
        if (e.key === "ArrowDown") {
          e.preventDefault();
          activeAcIndex =
            (activeAcIndex + 1) % activeTrigger.suggestions.length;
          updateAutocomplete();
          return;
        }
        if (e.key === "ArrowUp") {
          e.preventDefault();
          activeAcIndex =
            (activeAcIndex - 1 + activeTrigger.suggestions.length) %
            activeTrigger.suggestions.length;
          updateAutocomplete();
          return;
        }
        if (e.key === "Tab" || (e.key === "Enter" && !e.shiftKey)) {
          e.preventDefault();
          applyAutocomplete(activeTrigger.suggestions[activeAcIndex]);
          return;
        }
        if (e.key === "Escape") {
          e.preventDefault();
          activeTrigger = null;
          acDropdown.style.display = "none";
          return;
        }
      }

      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        void submitTask(false);
      } else if (e.key === "Enter" && e.shiftKey) {
        e.preventDefault();
        void submitTask(true);
      }
    });

    cancelBtn.addEventListener("click", () => this.close());
    addAnotherBtn.addEventListener("click", () => void submitTask(true));
    submitBtn.addEventListener("click", () => void submitTask(false));

    renderPreview();
    if (this.focusTimer !== null) {
      window.clearTimeout(this.focusTimer);
    }
    this.focusTimer = window.setTimeout(() => {
      this.focusTimer = null;
      inputEl.focus();
    }, 10);
  }

  onClose(): void {
    if (this.focusTimer !== null) {
      window.clearTimeout(this.focusTimer);
      this.focusTimer = null;
    }
    this.contentEl.empty();
  }
}
