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
