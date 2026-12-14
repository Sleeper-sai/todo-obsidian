import { App, Modal } from "obsidian";
import { ShortcutBindings } from "../types";

/**
 * Keyboard shortcuts reference modal (`?`).
 */
export class ShortcutCheatSheetModal extends Modal {
  private readonly bindings: ShortcutBindings;

  constructor(app: App, bindings: ShortcutBindings) {
    super(app);
    this.bindings = bindings;
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("tf-modal", "taskflow-modal", "tf-shortcuts-modal");

    contentEl.createEl("h3", {
      text: "Keyboard Shortcuts",
      cls: "tf-modal-title",
    });

    const groups: { title: string; rows: [string, string][] }[] = [
      {
        title: "Navigation & Search",
        rows: [
          ["Ctrl/Cmd + K", "Global command search (tasks, projects, labels, actions)"],
          [this.bindings.nextTask, "Move focus to next task"],
          [this.bindings.prevTask, "Move focus to previous task"],
          ["g i", "Go to Inbox"],
          ["g t", "Go to Today"],
          ["g u", "Go to Upcoming"],
          [this.bindings.cheatSheet, "Open this shortcuts cheat-sheet"],
        ],
      },
      {
        title: "Quick Actions (Focused Task)",
        rows: [
          [this.bindings.quickAdd, "Open Quick Add modal"],
          [this.bindings.addTask, "Open / focus inline Add Task"],
          [this.bindings.openDetail, "Open Task Detail modal"],
          [this.bindings.edit, "Inline edit title & fields"],
          [this.bindings.setToday, "Schedule task for Today"],
          [this.bindings.datePicker, "Open Date Picker popover"],
          ["1 – 4", "Set priority P1–P4"],
          [this.bindings.toggleSelect, "Select / deselect task for bulk actions"],
          [`${this.bindings.deleteTask} / #`, "Delete focused task"],
          ["Ctrl/Cmd + Z", "Undo last action"],
          ["Ctrl/Cmd + Shift + Z", "Redo last action"],
        ],
      },
    ];

    for (const grp of groups) {
      const sec = contentEl.createDiv({ cls: "tf-shortcut-group" });
      sec.createEl("h4", { text: grp.title, cls: "tf-shortcut-group-title" });
      const table = sec.createDiv({ cls: "tf-shortcut-rows" });
      for (const [keyText, desc] of grp.rows) {
        const row = table.createDiv({ cls: "tf-shortcut-row" });
        row.createEl("kbd", { text: keyText, cls: "tf-kbd" });
        row.createSpan({ text: desc, cls: "tf-shortcut-desc" });
      }
    }

    const footer = contentEl.createDiv({ cls: "tf-modal-actions" });
    const closeBtn = footer.createEl("button", {
      type: "button",
      text: "Close",
      cls: "tf-btn-primary tf-btn-sm",
    });
    closeBtn.addEventListener("click", () => this.close());
    window.setTimeout(() => closeBtn.focus(), 10);
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
