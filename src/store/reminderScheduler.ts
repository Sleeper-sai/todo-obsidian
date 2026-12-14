import { App, Notice } from "obsidian";
import {
  computeSnoozedTimestamp,
  getDueReminders,
  SnoozeDuration,
} from "../core/reminders";
import { TaskItem } from "../types";
import { TaskStore } from "./taskStore";

/**
 * Polls open tasks while Obsidian is running and fires Obsidian Notice +
 * optional system Notification alerts with snooze controls.
 */
export class ReminderScheduler {
  private readonly app: App;
  private readonly store: TaskStore;
  private readonly firedKeys = new Set<string>();
  private readonly snoozedUntilMs: Record<string, number> = {};
  private intervalId: number | null = null;
  private initialTimerId: number | null = null;
  private unsubscribe: (() => void) | null = null;

  constructor(app: App, store: TaskStore) {
    this.app = app;
    this.store = store;
  }

  start(registerInterval?: (id: number) => number): void {
    if (this.intervalId !== null) return;
    this.unsubscribe = this.store.subscribe(() => {
      this.checkNow();
    });
    const id = window.setInterval(() => {
      this.checkNow();
    }, 30_000);
    this.intervalId = registerInterval ? registerInterval(id) : id;
    this.initialTimerId = window.setTimeout(() => {
      this.initialTimerId = null;
      this.checkNow();
    }, 2_000);
  }

  dispose(): void {
    if (this.initialTimerId !== null) {
      window.clearTimeout(this.initialTimerId);
      this.initialTimerId = null;
    }
    if (this.intervalId !== null) {
      window.clearInterval(this.intervalId);
      this.intervalId = null;
    }
    this.unsubscribe?.();
    this.unsubscribe = null;
  }

  checkNow(now: Date = new Date()): void {
    const snap = this.store.getSnapshot();
    if (!snap.isLoaded) return;

    const due = getDueReminders(
      snap.tasks,
      now,
      this.firedKeys,
      this.snoozedUntilMs
    );

    for (const item of due) {
      this.firedKeys.add(item.fireKey);
      const stableId =
        item.task.blockId ?? `${item.task.filePath}::${item.task.title}`;
      delete this.snoozedUntilMs[stableId];
      this.presentReminder(item.task, stableId);
    }
  }

  private presentReminder(task: TaskItem, stableId: string): void {
    if (typeof createFragment !== "function") {
      new Notice(`🔔 ${task.title}`);
      this.trySystemNotification(task);
      return;
    }
    const frag = createFragment();
    const wrap = frag.createDiv({
      cls: "tf-reminder-notice taskflow-reminder-notice",
    });
    wrap.createDiv({
      text: `🔔 ${task.title}`,
      cls: "tf-reminder-notice-title",
    });

    if (task.dueDate) {
      wrap.createDiv({
        text: `Due ${task.dueDate}${task.dueTime ? ` at ${task.dueTime}` : ""}`,
        cls: "tf-reminder-notice-sub",
      });
    }

    const actions = wrap.createDiv({ cls: "tf-reminder-notice-actions" });
    const notice = new Notice(frag, 15_000);

    const addSnooze = (label: string, mode: SnoozeDuration) => {
      const btn = actions.createEl("button", {
        type: "button",
        text: label,
        cls: "tf-reminder-notice-btn",
      });
      btn.addEventListener("click", () => {
        const until = computeSnoozedTimestamp(new Date(), mode);
        this.snoozedUntilMs[stableId] = until;
        notice.hide();
        new Notice(`Snoozed "${task.title}" (${label})`);
      });
    };

    addSnooze("10m", "10m");
    addSnooze("1h", "1h");
    addSnooze("Tomorrow", "tomorrow");

    const openBtn = actions.createEl("button", {
      type: "button",
      text: "Open",
      cls: "tf-reminder-notice-btn",
    });
    openBtn.addEventListener("click", () => {
      notice.hide();
      void this.store.openTaskInNote(task);
    });

    // Optional system notification where available (guarded for mobile environments)
    this.trySystemNotification(task);
  }

  private trySystemNotification(task: TaskItem): void {
    try {
      const NotifCtor = (
        window as unknown as {
          Notification?: typeof Notification;
        }
      ).Notification;
      if (!NotifCtor) return;

      const body = task.dueDate
        ? `Due ${task.dueDate}${task.dueTime ? ` at ${task.dueTime}` : ""}`
        : "Task reminder";

      if (NotifCtor.permission === "granted") {
        new NotifCtor(`TodoFlow: ${task.title}`, { body });
      } else if (NotifCtor.permission === "default") {
        void NotifCtor.requestPermission().then((perm) => {
          if (perm === "granted") {
            new NotifCtor(`TodoFlow: ${task.title}`, { body });
          }
        });
      }
    } catch {
      // System notifications are best-effort and may be unavailable on mobile
    }
  }
}
