import {
  addDays,
  addMonths,
  addWeeks,
  addYears,
  getTodayStr,
  parseLocalDate,
  formatLocalDate,
} from "./dateUtils";

const WEEKDAY_MAP: Record<string, number> = {
  sunday: 0,
  sun: 0,
  monday: 1,
  mon: 1,
  tuesday: 2,
  tue: 2,
  tues: 2,
  wednesday: 3,
  wed: 3,
  thursday: 4,
  thu: 4,
  thur: 4,
  thurs: 4,
  friday: 5,
  fri: 5,
  saturday: 6,
  sat: 6,
};

/**
 * Normalizes shorthand recurrence strings like "daily" -> "every day".
 */
export function normalizeRecurrence(rule: string): string {
  const cleaned = rule.trim().toLowerCase().replace(/\s+/g, " ");
  if (cleaned === "daily") return "every day";
  if (cleaned === "weekly") return "every week";
  if (cleaned === "biweekly") return "every 2 weeks";
  if (cleaned === "monthly") return "every month";
  if (cleaned === "yearly" || cleaned === "annually") return "every year";
  if (cleaned === "weekdays" || cleaned === "every workday") {
    return "every weekday";
  }
  return cleaned;
}

/**
 * Calculates the next due date (YYYY-MM-DD) given a recurrence rule and a base date.
 * If the current due date is in the past, steps forward from either the base due date
 * or today (whichever makes sense; for standard Todoist-like behavior, "every!"
 * or completion-based steps from today when overdue, or steps from dueDate).
 * By default we step from `baseDate` (falling back to today), and if the result is
 * still <= today for "every!" or overdue daily tasks, we ensure it lands after `baseDate`.
 */
export function computeNextDueDate(
  ruleRaw: string,
  currentDueDate: string | null,
  todayStr: string = getTodayStr()
): string | null {
  const rule = normalizeRecurrence(ruleRaw);
  const base = currentDueDate ?? todayStr;

  // "every weekday" / "every mon-fri"
  if (rule === "every weekday" || rule === "every weekdays") {
    let next = addDays(base, 1);
    let d = parseLocalDate(next);
    while (d && (d.getDay() === 0 || d.getDay() === 6)) {
      next = addDays(next, 1);
      d = parseLocalDate(next);
    }
    return next;
  }

  // "every weekend"
  if (rule === "every weekend") {
    let next = addDays(base, 1);
    let d = parseLocalDate(next);
    while (d && d.getDay() !== 0 && d.getDay() !== 6) {
      next = addDays(next, 1);
      d = parseLocalDate(next);
    }
    return next;
  }

  // "every <weekday>" (e.g. "every monday", "every fri")
  const weekdayMatch = /^every\s+([a-z]+)$/.exec(rule);
  if (weekdayMatch && weekdayMatch[1] in WEEKDAY_MAP) {
    const targetDay = WEEKDAY_MAP[weekdayMatch[1]];
    const d = parseLocalDate(base);
    if (!d) return null;
    const currentDay = d.getDay();
    let delta = (targetDay - currentDay + 7) % 7;
    if (delta === 0) delta = 7;
    return addDays(base, delta);
  }

  // "every N? (day|days|week|weeks|month|months|year|years)"
  const intervalMatch =
    /^every\s+(?:(\d+)\s+)?(day|days|week|weeks|month|months|year|years)$/.exec(
      rule
    );
  if (intervalMatch) {
    const count = intervalMatch[1] ? Math.max(1, parseInt(intervalMatch[1], 10)) : 1;
    const unit = intervalMatch[2];
    if (unit.startsWith("day")) {
      return addDays(base, count);
    }
    if (unit.startsWith("week")) {
      return addWeeks(base, count);
    }
    if (unit.startsWith("month")) {
      return addMonths(base, count);
    }
    if (unit.startsWith("year")) {
      return addYears(base, count);
    }
  }

  // "every other (day|week|month|year)"
  const otherMatch = /^every\s+other\s+(day|week|month|year)$/.exec(rule);
  if (otherMatch) {
    const unit = otherMatch[1];
    if (unit === "day") return addDays(base, 2);
    if (unit === "week") return addWeeks(base, 2);
    if (unit === "month") return addMonths(base, 2);
    if (unit === "year") return addYears(base, 2);
  }

  // Fallback for "every <n>th" day of month e.g. "every 15th"
  const monthDayMatch = /^every\s+(\d{1,2})(?:st|nd|rd|th)$/.exec(rule);
  if (monthDayMatch) {
    const targetDay = Math.min(31, Math.max(1, parseInt(monthDayMatch[1], 10)));
    const d = parseLocalDate(base);
    if (!d) return null;
    const nextMonth = new Date(d.getFullYear(), d.getMonth() + 1, 1);
    const daysInNext = new Date(
      nextMonth.getFullYear(),
      nextMonth.getMonth() + 1,
      0
    ).getDate();
    nextMonth.setDate(Math.min(targetDay, daysInNext));
    return formatLocalDate(nextMonth);
  }

  return null;
}

export function isValidRecurrence(rule: string): boolean {
  return computeNextDueDate(rule, "2026-01-01", "2026-01-01") !== null;
}
