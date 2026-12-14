import { App, Modal, Notice } from "obsidian";
import { getTodayStr } from "../core/dateUtils";
import {
  evaluateFilterNode,
  validateFilterQuery,
} from "../core/filterQuery";
import { TaskStore } from "../store/taskStore";
import { ProjectInfo, SavedFilter } from "../types";

const FILTER_COLORS = [
  "#dc4c3e",
  "#eb8909",
  "#246fe0",
  "#058527",
  "#692ec2",
  "#14aaf5",
  "#808080",
];

/**
 * Modal for creating or editing a saved custom filter with live Todoist query validation.
 */
export class FilterModal extends Modal {
  private readonly store: TaskStore;
  private readonly existing: SavedFilter | null;
  private readonly onSaved?: (filter: SavedFilter) => void;

  private nameVal: string;
  private queryVal: string;
  private colorVal: string;
  private favoriteVal: boolean;

  constructor(
    app: App,
    store: TaskStore,
    existing: SavedFilter | null = null,
    onSaved?: (filter: SavedFilter) => void
  ) {
    super(app);
    this.store = store;
    this.existing = existing;
    this.onSaved = onSaved;

    this.nameVal = existing?.name ?? "";
    this.queryVal = existing?.query ?? "";
    this.colorVal = existing?.color ?? "#dc4c3e";
    this.favoriteVal = existing?.favorite ?? false;
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("tf-modal", "taskflow-modal", "tf-filter-modal");

    contentEl.createEl("h3", {
      text: this.existing ? "Edit Filter" : "Add Filter",
      cls: "tf-modal-title",
    });

    const form = contentEl.createDiv({ cls: "tf-filter-form" });

    form.createEl("label", { text: "Filter name", cls: "tf-detail-field-label" });
    const nameInput = form.createEl("input", {
      type: "text",
      value: this.nameVal,
      placeholder: "e.g. Urgent Work",
      cls: "tf-detail-input",
    });
    nameInput.addEventListener("input", () => {
      this.nameVal = nameInput.value;
    });

    form.createEl("label", {
      text: "Filter query",
      cls: "tf-detail-field-label",
    });
    const queryInput = form.createEl("input", {
      type: "text",
      value: this.queryVal,
      placeholder: 'e.g. (today | overdue) & p1 & #Work',
      cls: "tf-detail-input",
    });

    const statusEl = form.createDiv({ cls: "tf-filter-status" });
    form.createDiv({
      text: "Supports: today, overdue, no date, 7 days, due before: +14 days, p1-p4, #Project, @label, !@label, !subtask, search: text, created, &, |, !, ( )",
      cls: "tf-filter-syntax-help",
    });

    // Color swatches
    form.createEl("label", { text: "Color", cls: "tf-detail-field-label" });
    const colorRow = form.createDiv({ cls: "tf-color-swatches" });
    const swatchBtns: HTMLButtonElement[] = [];
    const syncSwatches = () => {
      swatchBtns.forEach((b, i) => {
        b.toggleClass("is-active", FILTER_COLORS[i] === this.colorVal);
      });
    };
    for (const col of FILTER_COLORS) {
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
    favCheck.checked = this.favoriteVal;
    favCheck.addEventListener("change", () => {
      this.favoriteVal = favCheck.checked;
    });
    favRow.createSpan({ text: "Add to Favorites" });

    const updateStatus = () => {
      const q = queryInput.value.trim();
      if (!q) {
        statusEl.setText("");
        statusEl.removeClass("is-error", "is-valid");
        return;
      }
      const res = validateFilterQuery(q);
      if (!res.valid || !res.ast) {
        statusEl.setText(`Syntax error: ${res.error ?? "Invalid query"}`);
        statusEl.addClass("is-error");
        statusEl.removeClass("is-valid");
        return;
      }
      const snap = this.store.getSnapshot();
      const projectsByPath = new Map<string, ProjectInfo>();
      if (snap.inboxProject) {
        projectsByPath.set(snap.inboxProject.filePath, snap.inboxProject);
      }
      for (const p of snap.projects) projectsByPath.set(p.filePath, p);
      const ast = res.ast;
      const matches = snap.tasks.filter(
        (t) =>
          !t.completed &&
          evaluateFilterNode(ast, t, {
            todayStr: getTodayStr(),
            projectsByPath,
            inboxPath: snap.inboxProject?.filePath ?? "Inbox.md",
          })
      );
      statusEl.setText(`Valid query — ${matches.length} matching open task(s)`);
      statusEl.addClass("is-valid");
      statusEl.removeClass("is-error");
    };

    queryInput.addEventListener("input", () => {
      this.queryVal = queryInput.value;
      updateStatus();
    });

    const footer = contentEl.createDiv({ cls: "tf-detail-footer" });
    const leftFooter = footer.createDiv({ cls: "tf-detail-footer-left" });
    if (this.existing) {
      const delBtn = leftFooter.createEl("button", {
        type: "button",
        text: "Delete",
        cls: "tf-btn-danger tf-btn-sm",
      });
      delBtn.addEventListener("click", () => {
        if (!this.existing) return;
        void this.store.deleteCustomFilter(this.existing.id).then(() => {
          this.close();
        });
      });
    }

    const rightFooter = footer.createDiv({ cls: "tf-detail-footer-right" });
    const cancelBtn = rightFooter.createEl("button", {
      type: "button",
      text: "Cancel",
      cls: "tf-btn-secondary tf-btn-sm",
    });
    cancelBtn.addEventListener("click", () => this.close());

    const saveBtn = rightFooter.createEl("button", {
      type: "button",
      text: this.existing ? "Save Filter" : "Create Filter",
      cls: "tf-btn-primary tf-btn-sm",
    });
    saveBtn.addEventListener("click", () => {
      const name = this.nameVal.trim();
      const query = this.queryVal.trim();
      if (!name) {
        new Notice("Filter name is required.");
        return;
      }
      const check = validateFilterQuery(query);
      if (!check.valid) {
        new Notice(check.error ?? "Invalid filter query.");
        return;
      }
      const saved: SavedFilter = {
        id: this.existing?.id ?? `filter-${Date.now()}`,
        name,
        query,
        color: this.colorVal,
        favorite: this.favoriteVal,
      };
      void this.store.saveCustomFilter(saved).then(() => {
        this.onSaved?.(saved);
        this.close();
      });
    });

    updateStatus();
    window.setTimeout(() => nameInput.focus(), 10);
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
