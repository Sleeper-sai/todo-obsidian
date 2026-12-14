import { App, Modal, Notice } from "obsidian";
import { TaskStore } from "../store/taskStore";
import { ProjectInfo } from "../types";

const PROJECT_COLORS = [
  "#dc4c3e",
  "#eb8909",
  "#246fe0",
  "#058527",
  "#692ec2",
  "#14aaf5",
  "#808080",
];

/**
 * Simple prompt modal (since window.prompt is unsupported in Obsidian/Electron).
 */
export class TextPromptModal extends Modal {
  private readonly titleText: string;
  private readonly placeholder: string;
  private readonly submitLabel: string;
  private value: string;
  private readonly onSubmit: (value: string) => void;

  constructor(
    app: App,
    options: {
      title: string;
      placeholder?: string;
      initialValue?: string;
      submitLabel?: string;
      onSubmit: (value: string) => void;
    }
  ) {
    super(app);
    this.titleText = options.title;
    this.placeholder = options.placeholder ?? "";
    this.value = options.initialValue ?? "";
    this.submitLabel = options.submitLabel ?? "Save";
    this.onSubmit = options.onSubmit;
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("tf-modal", "taskflow-modal", "tf-prompt-modal");

    contentEl.createEl("h3", { text: this.titleText, cls: "tf-modal-title" });
    const form = contentEl.createEl("form", { cls: "tf-prompt-form" });
    const input = form.createEl("input", {
      type: "text",
      value: this.value,
      placeholder: this.placeholder,
      cls: "tf-detail-input",
    });
    input.addEventListener("input", () => {
      this.value = input.value;
    });

    const actions = form.createDiv({ cls: "tf-modal-actions" });
    const cancelBtn = actions.createEl("button", {
      type: "button",
      text: "Cancel",
      cls: "tf-btn-secondary tf-btn-sm",
    });
    cancelBtn.addEventListener("click", () => this.close());

    actions.createEl("button", {
      type: "submit",
      text: this.submitLabel,
      cls: "tf-btn-primary tf-btn-sm",
    });

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const cleaned = this.value.trim();
      if (!cleaned) return;
      this.close();
      this.onSubmit(cleaned);
    });

    window.setTimeout(() => {
      input.focus();
      input.select();
    }, 10);
  }

  onClose(): void {
    this.contentEl.empty();
  }
}

/**
 * Confirmation modal (since window.confirm should not be relied upon in Obsidian).
 */
export class ConfirmActionModal extends Modal {
  private readonly titleText: string;
  private readonly bodyText: string;
  private readonly confirmLabel: string;
  private readonly onConfirm: () => void;

  constructor(
    app: App,
    options: {
      title: string;
      body: string;
      confirmLabel?: string;
      onConfirm: () => void;
    }
  ) {
    super(app);
    this.titleText = options.title;
    this.bodyText = options.body;
    this.confirmLabel = options.confirmLabel ?? "Delete";
    this.onConfirm = options.onConfirm;
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("tf-modal", "taskflow-modal", "tf-parent-complete-modal");

    contentEl.createEl("h3", { text: this.titleText, cls: "tf-modal-title" });
    contentEl.createEl("p", { text: this.bodyText, cls: "tf-modal-desc" });

    const actions = contentEl.createDiv({ cls: "tf-modal-actions" });
    const cancelBtn = actions.createEl("button", {
      type: "button",
      text: "Cancel",
      cls: "tf-btn-secondary tf-btn-sm",
    });
    cancelBtn.addEventListener("click", () => this.close());

    const okBtn = actions.createEl("button", {
      type: "button",
      text: this.confirmLabel,
      cls: "tf-btn-danger tf-btn-sm",
    });
    okBtn.addEventListener("click", () => {
      this.close();
      this.onConfirm();
    });
  }

  onClose(): void {
    this.contentEl.empty();
  }
}

/**
 * Modal for editing project settings (rename, color, icon, favorite, archive, duplicate, delete).
 */
export class ProjectSettingsModal extends Modal {
  private readonly store: TaskStore;
  private readonly project: ProjectInfo;
  private readonly onProjectDeleted?: () => void;
  private readonly onProjectChanged?: (newFilePath: string) => void;

  private nameVal: string;
  private iconVal: string;
  private colorVal: string | null;
  private favVal: boolean;

  constructor(
    app: App,
    store: TaskStore,
    project: ProjectInfo,
    callbacks: {
      onProjectDeleted?: () => void;
      onProjectChanged?: (newFilePath: string) => void;
    } = {}
  ) {
    super(app);
    this.store = store;
    this.project = project;
    this.onProjectDeleted = callbacks.onProjectDeleted;
    this.onProjectChanged = callbacks.onProjectChanged;

    this.nameVal = project.name;
    this.iconVal = project.icon ?? "";
    this.colorVal = project.color;
    this.favVal = project.favorite;
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("tf-modal", "tf-project-modal");

    contentEl.createEl("h3", {
      text: `Project Settings — ${this.project.name}`,
      cls: "tf-modal-title",
    });

    const form = contentEl.createDiv({ cls: "tf-filter-form" });

    form.createEl("label", {
      text: "Project name",
      cls: "tf-detail-field-label",
    });
    const nameInput = form.createEl("input", {
      type: "text",
      value: this.nameVal,
      cls: "tf-detail-input",
    });
    nameInput.addEventListener("input", () => {
      this.nameVal = nameInput.value;
    });

    form.createEl("label", {
      text: "Icon (optional emoji, e.g. 🚀)",
      cls: "tf-detail-field-label",
    });
    const iconInput = form.createEl("input", {
      type: "text",
      value: this.iconVal,
      placeholder: "🚀",
      cls: "tf-detail-input",
    });
    iconInput.addEventListener("input", () => {
      this.iconVal = iconInput.value;
    });

    form.createEl("label", { text: "Color", cls: "tf-detail-field-label" });
    const colorRow = form.createDiv({ cls: "tf-color-swatches" });
    const swatchBtns: HTMLButtonElement[] = [];
    const clearColorBtn = colorRow.createEl("button", {
      type: "button",
      text: "None",
      cls: "tf-btn-ghost tf-btn-xs",
    });
    const syncSwatches = () => {
      swatchBtns.forEach((b, i) => {
        b.toggleClass("is-active", PROJECT_COLORS[i] === this.colorVal);
      });
    };
    clearColorBtn.addEventListener("click", () => {
      this.colorVal = null;
      syncSwatches();
    });
    for (const col of PROJECT_COLORS) {
      const sw = colorRow.createEl("button", {
        type: "button",
        cls: "tf-color-swatch",
        attr: { "aria-label": col },
      });
      sw.setCssProps({ backgroundColor: col });
      sw.addEventListener("click", () => {
        this.colorVal = col;
        syncSwatches();
      });
      swatchBtns.push(sw);
    }
    syncSwatches();

    const favRow = form.createEl("label", { cls: "tf-view-checkbox-row" });
    const favCheck = favRow.createEl("input", { type: "checkbox" });
    favCheck.checked = this.favVal;
    favCheck.addEventListener("change", () => {
      this.favVal = favCheck.checked;
    });
    favRow.createSpan({ text: "Add to Favorites" });

    // Project lifecycle actions
    const actionsBar = form.createDiv({ cls: "tf-project-actions-bar" });
    const dupBtn = actionsBar.createEl("button", {
      type: "button",
      text: "Duplicate project",
      cls: "tf-btn-secondary tf-btn-xs",
    });
    dupBtn.addEventListener("click", () => {
      void this.store.duplicateProject(this.project.filePath).then((created) => {
        if (created) {
          new Notice(`Duplicated as "${created.name}"`);
          this.onProjectChanged?.(created.filePath);
        }
        this.close();
      });
    });

    const archBtn = actionsBar.createEl("button", {
      type: "button",
      text: this.project.archived ? "Unarchive project" : "Archive project",
      cls: "tf-btn-secondary tf-btn-xs",
    });
    archBtn.addEventListener("click", () => {
      void this.store
        .updateProjectMeta(this.project.filePath, {
          archived: !this.project.archived,
        })
        .then(() => {
          new Notice(
            this.project.archived
              ? `Unarchived "${this.project.name}"`
              : `Archived "${this.project.name}"`
          );
          this.close();
        });
    });

    const delBtn = actionsBar.createEl("button", {
      type: "button",
      text: "Delete project",
      cls: "tf-btn-danger tf-btn-xs",
    });
    delBtn.addEventListener("click", () => {
      this.close();
      new ConfirmActionModal(this.app, {
        title: `Delete "${this.project.name}"?`,
        body: `This will move "${this.project.filePath}" and all its tasks to the trash.`,
        confirmLabel: "Move to Trash",
        onConfirm: () => {
          void this.store.deleteProject(this.project.filePath).then(() => {
            this.onProjectDeleted?.();
          });
        },
      }).open();
    });

    const footer = contentEl.createDiv({ cls: "tf-detail-footer" });
    footer.createDiv({ cls: "tf-detail-footer-left" });
    const rightFooter = footer.createDiv({ cls: "tf-detail-footer-right" });

    const cancelBtn = rightFooter.createEl("button", {
      type: "button",
      text: "Cancel",
      cls: "tf-btn-secondary tf-btn-sm",
    });
    cancelBtn.addEventListener("click", () => this.close());

    const saveBtn = rightFooter.createEl("button", {
      type: "button",
      text: "Save",
      cls: "tf-btn-primary tf-btn-sm",
    });
    saveBtn.addEventListener("click", () => {
      void this.handleSave();
    });

    window.setTimeout(() => nameInput.focus(), 10);
  }

  private async handleSave(): Promise<void> {
    await this.store.updateProjectMeta(this.project.filePath, {
      color: this.colorVal,
      icon: this.iconVal.trim() || null,
      favorite: this.favVal,
    });

    let activePath = this.project.filePath;
    const trimmedName = this.nameVal.trim();
    if (trimmedName && trimmedName !== this.project.name) {
      const renamed = await this.store.renameProject(
        this.project.filePath,
        trimmedName
      );
      if (renamed) activePath = renamed;
    }
    this.onProjectChanged?.(activePath);
    this.close();
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
