import { App, Modal } from "obsidian";
import { TaskItem } from "../types";

export type ParentCompleteChoice = "all" | "parent-only" | "cancel";

/**
 * Confirmation modal shown when completing a parent task that still has open subtasks.
 */
export class ParentCompleteModal extends Modal {
  private readonly task: TaskItem;
  private readonly openChildCount: number;
  private readonly onChoice: (choice: ParentCompleteChoice) => void;
  private resolved = false;

  constructor(
    app: App,
    task: TaskItem,
    openChildCount: number,
    onChoice: (choice: ParentCompleteChoice) => void
  ) {
    super(app);
    this.task = task;
    this.openChildCount = openChildCount;
    this.onChoice = onChoice;
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("tf-modal", "taskflow-modal", "tf-parent-complete-modal");

    contentEl.createEl("h3", {
      text: "Complete subtasks too?",
      cls: "tf-modal-title",
    });

    contentEl.createEl("p", {
      text: `"${this.task.title}" has ${this.openChildCount} uncompleted ${
        this.openChildCount === 1 ? "subtask" : "subtasks"
      }.`,
      cls: "tf-modal-desc",
    });

    const actions = contentEl.createDiv({ cls: "tf-modal-actions" });

    const cancelBtn = actions.createEl("button", {
      text: "Cancel",
      cls: "tf-btn-secondary",
      type: "button",
    });
    cancelBtn.addEventListener("click", () => {
      this.resolved = true;
      this.onChoice("cancel");
      this.close();
    });

    const parentOnlyBtn = actions.createEl("button", {
      text: "Parent only",
      cls: "tf-btn-secondary",
      type: "button",
    });
    parentOnlyBtn.addEventListener("click", () => {
      this.resolved = true;
      this.onChoice("parent-only");
      this.close();
    });

    const allBtn = actions.createEl("button", {
      text: "Complete all",
      cls: "tf-btn-primary",
      type: "button",
    });
    allBtn.addEventListener("click", () => {
      this.resolved = true;
      this.onChoice("all");
      this.close();
    });
    allBtn.focus();
  }

  onClose(): void {
    if (!this.resolved) {
      this.onChoice("cancel");
    }
    this.contentEl.empty();
  }
}
