import { TaskItem } from "../types";
import { getTodayStr, parseLocalDate } from "./dateUtils";

export type SnoozeDuration = "10m" | "1h" | "tomorrow";

export interface DueReminder {
  task: TaskItem;
  triggerMs: number;
  fireKey: string;
}

const MAX_RETROACTIVE_WINDOW_MS = 12 * 60 * 60 * 1000;

/**
 * Resolves the local trigger Date for a task's reminder marker.
 * Supports:
 * - "YYYY-MM-DD HH:mm" (explicit date & time)
 * - "HH:mm" (at that time on task.dueDate, or today if undated)
 * - "-30m" / "-2h" (relative offset before dueDate + dueTime, defaulting to 09:00 if no dueTime)
 */
export function resolveReminderTriggerTime(
  task: Pick<TaskItem, "dueDate" | "dueTime" | "reminder">,
  now: Date = new Date()
): Date | null {
  if (!task.reminder) return null;
  const rem = task.reminder.trim();
  const todayStr = getTodayStr(now);

  // Absolute date + time: YYYY-MM-DD HH:mm
  const absMatch = /^(\d{4}-\d{2}-\d{2})\s+(\d{2}):(\d{2})$/.exec(rem);
  if (absMatch) {
    const d = parseLocalDate(absMatch[1]);
    if (!d) return null;
    const hh = parseInt(absMatch[2], 10);
    const mm = parseInt(absMatch[3], 10);
    if (hh > 23 || mm > 59) return null;
    return new Date(d.getFullYear(), d.getMonth(), d.getDate(), hh, mm, 0, 0);
  }

  // Time only: HH:mm
  const timeMatch = /^(\d{2}):(\d{2})$/.exec(rem);
  if (timeMatch) {
    const hh = parseInt(timeMatch[1], 10);
    const mm = parseInt(timeMatch[2], 10);
    if (hh > 23 || mm > 59) return null;
    const baseStr = task.dueDate ?? todayStr;
    const d = parseLocalDate(baseStr);
    if (!d) return null;
    return new Date(d.getFullYear(), d.getMonth(), d.getDate(), hh, mm, 0, 0);
  }

  // Relative offset: -30m, -2h
  const relMatch = /^-(\d+)(m|h)$/i.exec(rem);
  if (relMatch) {
    if (!task.dueDate) return null;
    const d = parseLocalDate(task.dueDate);
    if (!d) return null;
    let hh = 9;
    let mm = 0;
    if (task.dueTime) {
      const tm = /^(\d{2}):(\d{2})$/.exec(task.dueTime);
      if (tm) {
        hh = parseInt(tm[1], 10);
        mm = parseInt(tm[2], 10);
      }
    }
    const baseMs = new Date(
      d.getFullYear(),
      d.getMonth(),
      d.getDate(),
      hh,
      mm,
      0,
      0
    ).getTime();
    const amount = parseInt(relMatch[1], 10);
    const offsetMs =
      relMatch[2].toLowerCase() === "h" ? amount * 3600_000 : amount * 60_000;
    return new Date(baseMs - offsetMs);
  }

  return null;
}

/**
 * Computes the target snooze timestamp in epoch milliseconds.
 */
export function computeSnoozedTimestamp(
  now: Date,
  duration: SnoozeDuration
): number {
  if (duration === "10m") {
    return now.getTime() + 10 * 60_000;
  }
  if (duration === "1h") {
    return now.getTime() + 60 * 60_000;
  }
  return new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + 1,
    9,
    0,
    0,
    0
  ).getTime();
}

/**
 * Computes tasks whose reminders are due to fire at `now`.
 */
export function getDueReminders(
  tasks: TaskItem[],
  now: Date,
  firedKeys: Set<string>,
  snoozedUntilMs: Record<string, number>
): DueReminder[] {
  const nowMs = now.getTime();
  const due: DueReminder[] = [];

  for (const task of tasks) {
    if (task.completed) continue;
    const stableId = task.blockId ?? `${task.filePath}::${task.title}`;

    // Check active snooze first
    const snoozeTarget = snoozedUntilMs[stableId];
    if (snoozeTarget !== undefined) {
      if (nowMs >= snoozeTarget) {
        const key = `${stableId}@snooze:${snoozeTarget}`;
        if (!firedKeys.has(key)) {
          due.push({ task, triggerMs: snoozeTarget, fireKey: key });
        }
      }
      continue;
    }

    if (!task.reminder) continue;
    const triggerDate = resolveReminderTriggerTime(task, now);
    if (!triggerDate) continue;
    const triggerMs = triggerDate.getTime();

    if (
      triggerMs <= nowMs &&
      nowMs - triggerMs <= MAX_RETROACTIVE_WINDOW_MS
    ) {
      const key = `${stableId}@${triggerMs}`;
      if (!firedKeys.has(key)) {
        due.push({ task, triggerMs, fireKey: key });
      }
    }
  }

  return due;
}
