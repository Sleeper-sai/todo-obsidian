/**
 * Date helpers operating purely in local calendar dates (YYYY-MM-DD)
 * so timezone offsets never shift a user's due dates.
 */

export function formatLocalDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function parseLocalDate(dateStr: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const d = new Date(year, month, day);
  if (
    d.getFullYear() !== year ||
    d.getMonth() !== month ||
    d.getDate() !== day
  ) {
    return null;
  }
  return d;
}

export function getTodayStr(now: Date = new Date()): string {
  return formatLocalDate(now);
}

export function addDays(dateStr: string, days: number): string {
  const d = parseLocalDate(dateStr);
  if (!d) return dateStr;
  d.setDate(d.getDate() + days);
  return formatLocalDate(d);
}

export function addWeeks(dateStr: string, weeks: number): string {
  return addDays(dateStr, weeks * 7);
}

export function addMonths(dateStr: string, months: number): string {
  const d = parseLocalDate(dateStr);
  if (!d) return dateStr;
  const targetDay = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + months);
  const daysInTargetMonth = new Date(
    d.getFullYear(),
    d.getMonth() + 1,
    0
  ).getDate();
  d.setDate(Math.min(targetDay, daysInTargetMonth));
  return formatLocalDate(d);
}

export function addYears(dateStr: string, years: number): string {
  const d = parseLocalDate(dateStr);
  if (!d) return dateStr;
  const targetMonth = d.getMonth();
  const targetDay = d.getDate();
  d.setDate(1);
  d.setFullYear(d.getFullYear() + years);
  d.setMonth(targetMonth);
  const daysInTargetMonth = new Date(
    d.getFullYear(),
    d.getMonth() + 1,
    0
  ).getDate();
  d.setDate(Math.min(targetDay, daysInTargetMonth));
  return formatLocalDate(d);
}

export function compareDateStrings(a: string, b: string): number {
  return a.localeCompare(b);
}

export function formatHumanDate(
  dateStr: string,
  todayStr: string = getTodayStr()
): string {
  if (dateStr === todayStr) return "Today";
  if (dateStr === addDays(todayStr, 1)) return "Tomorrow";
  if (dateStr === addDays(todayStr, -1)) return "Yesterday";

  const d = parseLocalDate(dateStr);
  const today = parseLocalDate(todayStr);
  if (!d || !today) return dateStr;

  const diffDays = Math.round(
    (d.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)
  );
  if (diffDays > 1 && diffDays < 7) {
    return d.toLocaleDateString(undefined, { weekday: "long" });
  }

  const sameYear = d.getFullYear() === today.getFullYear();
  return d.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    ...(sameYear ? {} : { year: "numeric" }),
  });
}

export function getDateBadgeStatus(
  dateStr: string | null,
  todayStr: string = getTodayStr()
): "overdue" | "today" | "tomorrow" | "upcoming" | "none" {
  if (!dateStr) return "none";
  if (dateStr < todayStr) return "overdue";
  if (dateStr === todayStr) return "today";
  if (dateStr === addDays(todayStr, 1)) return "tomorrow";
  return "upcoming";
}

/**
 * Returns the upcoming Saturday (or today if today is Saturday).
 */
export function getThisWeekendDate(todayStr: string): string {
  const d = parseLocalDate(todayStr);
  if (!d) return todayStr;
  const day = d.getDay(); // 0=Sun..6=Sat
  if (day === 6) return todayStr;
  const diff = day === 0 ? 6 : 6 - day;
  return addDays(todayStr, diff);
}

/**
 * Returns Monday of next week (or Sunday if weekStartsOnMonday is false).
 */
export function getNextWeekDate(
  todayStr: string,
  weekStartsOnMonday = true
): string {
  const d = parseLocalDate(todayStr);
  if (!d) return addDays(todayStr, 7);
  const current = d.getDay();
  const target = weekStartsOnMonday ? 1 : 0;
  let diff = (target - current + 7) % 7;
  if (diff === 0) diff = 7;
  return addDays(todayStr, diff);
}

/**
 * Returns the last calendar day of the given date's month (YYYY-MM-DD).
 */
export function getEndOfMonthDate(dateStr: string): string {
  const d = parseLocalDate(dateStr);
  if (!d) return dateStr;
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0);
  return formatLocalDate(last);
}

/**
 * Returns the first day of next month (YYYY-MM-DD).
 */
export function getNextMonthStartDate(dateStr: string): string {
  const d = parseLocalDate(dateStr);
  if (!d) return dateStr;
  const first = new Date(d.getFullYear(), d.getMonth() + 1, 1);
  return formatLocalDate(first);
}

/**
 * Returns the Nth weekday (1..5, or -1 for last) in a given (year, month0).
 */
export function getNthWeekdayOfMonth(
  year: number,
  month0: number,
  weekday: number,
  nth: number
): string | null {
  if (nth === -1) {
    const lastDay = new Date(year, month0 + 1, 0);
    const diff = (lastDay.getDay() - weekday + 7) % 7;
    lastDay.setDate(lastDay.getDate() - diff);
    return formatLocalDate(lastDay);
  }
  if (nth < 1 || nth > 5) return null;
  const firstDay = new Date(year, month0, 1);
  const offset = (weekday - firstDay.getDay() + 7) % 7;
  const targetDate = 1 + offset + (nth - 1) * 7;
  const candidate = new Date(year, month0, targetDate);
  if (candidate.getMonth() !== month0) return null;
  return formatLocalDate(candidate);
}

/**
 * Formats duration minutes into compact string like "45m" or "1h30m".
 */
export function formatDuration(minutes: number): string {
  const total = Math.max(1, Math.round(minutes));
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h > 0 && m > 0) return `${h}h${m}m`;
  if (h > 0) return `${h}h`;
  return `${m}m`;
}

/**
 * Parses compact duration strings like "45m", "1h30m", "2h" into minutes.
 */
export function parseDurationText(raw: string): number | null {
  const cleaned = raw.trim().toLowerCase();
  const full = /^(?:(\d+)\s*(?:h|hr|hrs|hour|hours))?\s*(?:(\d+)\s*(?:m|min|mins|minute|minutes))?$/.exec(
    cleaned
  );
  if (!full || (!full[1] && !full[2])) return null;
  const hours = full[1] ? parseInt(full[1], 10) : 0;
  const mins = full[2] ? parseInt(full[2], 10) : 0;
  const total = hours * 60 + mins;
  return total > 0 ? total : null;
}

/**
 * Formats an "HH:mm" 24-hour time string in either 24h or 12h AM/PM display format.
 */
export function formatDisplayTime(
  hhmm: string | null,
  format: "24h" | "12h" = "24h"
): string {
  if (!hhmm) return "";
  if (format === "24h") return hhmm;
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!m) return hhmm;
  let hour = parseInt(m[1], 10);
  const min = m[2];
  const suffix = hour >= 12 ? "PM" : "AM";
  if (hour === 0) hour = 12;
  else if (hour > 12) hour -= 12;
  return `${hour}:${min} ${suffix}`;
}
