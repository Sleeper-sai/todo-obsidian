import {
  addDays,
  addMonths,
  addWeeks,
  addYears,
  formatLocalDate,
  getEndOfMonthDate,
  getNthWeekdayOfMonth,
  getTodayStr,
  parseLocalDate,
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

const MONTH_MAP: Record<string, number> = {
  jan: 0,
  january: 0,
  feb: 1,
  february: 1,
  mar: 2,
  march: 2,
  apr: 3,
  april: 3,
  may: 4,
  jun: 5,
  june: 5,
  jul: 6,
  july: 6,
  aug: 7,
  august: 7,
  sep: 8,
  sept: 8,
  september: 8,
  oct: 9,
  october: 9,
  nov: 10,
  november: 10,
  dec: 11,
  december: 11,
};

const ORDINAL_MAP: Record<string, number> = {
  "1st": 1,
  first: 1,
  "2nd": 2,
  second: 2,
  "3rd": 3,
  third: 3,
  "4th": 4,
  fourth: 4,
  "5th": 5,
  fifth: 5,
  last: -1,
};

export interface ParsedRecurrenceSpec {
  coreRule: string;
  fromCompletion: boolean;
  untilDate: string | null;
  remainingCount: number | null;
}

export interface RecurrenceAdvanceResult {
  nextDueDate: string | null;
  nextRule: string | null;
}

/**
 * Parses completion-based markers ("every!" or trailing "when done") and
 * end conditions ("until YYYY-MM-DD", "for N times") from a recurrence string.
 */
export function parseRecurrenceSpec(ruleRaw: string): ParsedRecurrenceSpec {
  let working = ruleRaw.trim().toLowerCase().replace(/\s+/g, " ");
  let fromCompletion = false;
  let untilDate: string | null = null;
  let remainingCount: number | null = null;

  if (working.startsWith("every!")) {
    fromCompletion = true;
    working = "every" + working.slice("every!".length);
  }

  if (/\bwhen done$/.test(working)) {
    fromCompletion = true;
    working = working.replace(/\s*when done$/, "").trim();
  }

  const untilMatch = /\buntil\s+(\d{4}-\d{2}-\d{2})$/.exec(working);
  if (untilMatch && parseLocalDate(untilMatch[1])) {
    untilDate = untilMatch[1];
    working = working.slice(0, untilMatch.index).trim();
  }

  const countMatch = /\bfor\s+(\d+)\s+times?$/.exec(working);
  if (countMatch) {
    remainingCount = Math.max(0, parseInt(countMatch[1], 10));
    working = working.slice(0, countMatch.index).trim();
  }

  // Re-check trailing "when done" if it appeared before until/for
  if (/\bwhen done$/.test(working)) {
    fromCompletion = true;
    working = working.replace(/\s*when done$/, "").trim();
  }

  // Normalize shorthands
  if (working === "daily") working = "every day";
  else if (working === "weekly") working = "every week";
  else if (working === "biweekly") working = "every 2 weeks";
  else if (working === "monthly") working = "every month";
  else if (working === "yearly" || working === "annually") working = "every year";
  else if (working === "weekdays" || working === "every workday") {
    working = "every weekday";
  }

  return {
    coreRule: working,
    fromCompletion,
    untilDate,
    remainingCount,
  };
}

/**
 * Formats a recurrence rule canonically, mapping "every!" to Obsidian Tasks
 * compatible "... when done" syntax while preserving end conditions.
 */
export function normalizeRecurrence(rule: string): string {
  const spec = parseRecurrenceSpec(rule);
  const parts = [spec.coreRule];
  if (spec.fromCompletion) parts.push("when done");
  if (spec.untilDate) parts.push(`until ${spec.untilDate}`);
  if (spec.remainingCount !== null) {
    parts.push(`for ${spec.remainingCount} ${spec.remainingCount === 1 ? "time" : "times"}`);
  }
  return parts.join(" ").trim();
}

function parseWeekdayList(rawList: string): number[] | null {
  const tokens = rawList
    .split(/[\s,]+|\band\b/i)
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  if (tokens.length === 0) return null;
  const days: number[] = [];
  for (const tok of tokens) {
    if (!(tok in WEEKDAY_MAP)) return null;
    const wd = WEEKDAY_MAP[tok];
    if (!days.includes(wd)) days.push(wd);
  }
  return days.length > 0 ? days : null;
}

function computeCoreNextDate(rule: string, base: string): string | null {
  // "every weekday"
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

  // "every last day" or "every last day of month"
  if (/^every\s+last\s+day(?:\s+of\s+(?:the\s+)?month)?$/.test(rule)) {
    const currentEom = getEndOfMonthDate(base);
    if (currentEom > base) return currentEom;
    const d = parseLocalDate(base);
    if (!d) return null;
    const nextMonthFirst = formatLocalDate(
      new Date(d.getFullYear(), d.getMonth() + 1, 1)
    );
    return getEndOfMonthDate(nextMonthFirst);
  }

  // "every <ordinal> <weekday>" e.g. "every 3rd friday", "every last monday"
  const ordinalWdMatch =
    /^every\s+(1st|first|2nd|second|3rd|third|4th|fourth|5th|fifth|last)\s+([a-z]+)$/.exec(
      rule
    );
  if (ordinalWdMatch && ordinalWdMatch[2] in WEEKDAY_MAP) {
    const nth = ORDINAL_MAP[ordinalWdMatch[1]];
    const wd = WEEKDAY_MAP[ordinalWdMatch[2]];
    const d = parseLocalDate(base);
    if (!d) return null;
    for (let offset = 0; offset <= 12; offset++) {
      const probe = new Date(d.getFullYear(), d.getMonth() + offset, 1);
      const candidate = getNthWeekdayOfMonth(
        probe.getFullYear(),
        probe.getMonth(),
        wd,
        nth
      );
      if (candidate && candidate > base) {
        return candidate;
      }
    }
    return null;
  }

  // "every [N] week(s) on <wd1>, <wd2>" or "every <wd1>, <wd2>"
  const multiWdMatch =
    /^every\s+(?:(\d+)\s+weeks?\s+on|on)?\s*(.+)$/.exec(rule);
  if (multiWdMatch) {
    const intervalWeeks = multiWdMatch[1]
      ? Math.max(1, parseInt(multiWdMatch[1], 10))
      : 1;
    const listStr = multiWdMatch[2];
    const weekdays = parseWeekdayList(listStr);
    if (weekdays) {
      const d = parseLocalDate(base);
      if (!d) return null;
      const baseDay = d.getDay();
      // Single weekday without explicit week interval -> next occurrence after base
      if (weekdays.length === 1 && !multiWdMatch[1]) {
        let delta = (weekdays[0] - baseDay + 7) % 7;
        if (delta === 0) delta = 7;
        return addDays(base, delta);
      }

      // Check remaining weekdays later in the current Sunday-to-Saturday week
      const sortedMondayFirst = [...weekdays].sort((a, b) => {
        const ma = a === 0 ? 7 : a;
        const mb = b === 0 ? 7 : b;
        return ma - mb;
      });
      const baseIso = baseDay === 0 ? 7 : baseDay;
      for (const wd of sortedMondayFirst) {
        const wdIso = wd === 0 ? 7 : wd;
        if (wdIso > baseIso) {
          return addDays(base, wdIso - baseIso);
        }
      }
      // Jump intervalWeeks forward to Monday-week start + earliest selected weekday
      const currentMonday = addDays(base, -(baseIso - 1));
      const targetMonday = addWeeks(currentMonday, intervalWeeks);
      const firstWd = sortedMondayFirst[0];
      const firstIso = firstWd === 0 ? 7 : firstWd;
      return addDays(targetMonday, firstIso - 1);
    }
  }

  // "every <month> <day>" e.g. "every jan 15"
  const monthNamesPattern = Object.keys(MONTH_MAP).join("|");
  const annualDateMatch = new RegExp(
    `^every\\s+(${monthNamesPattern})\\s+(\\d{1,2})(?:st|nd|rd|th)?$`
  ).exec(rule);
  if (annualDateMatch) {
    const month0 = MONTH_MAP[annualDateMatch[1]];
    const day = Math.min(31, Math.max(1, parseInt(annualDateMatch[2], 10)));
    const d = parseLocalDate(base);
    if (!d) return null;
    for (let yOffset = 0; yOffset <= 4; yOffset++) {
      const year = d.getFullYear() + yOffset;
      const daysInTarget = new Date(year, month0 + 1, 0).getDate();
      const clampedDay = Math.min(day, daysInTarget);
      const candidate = formatLocalDate(new Date(year, month0, clampedDay));
      if (candidate > base) {
        return candidate;
      }
    }
    return null;
  }

  // "every N? (day|days|week|weeks|month|months|year|years)"
  const intervalMatch =
    /^every\s+(?:(\d+)\s+)?(day|days|week|weeks|month|months|year|years)$/.exec(
      rule
    );
  if (intervalMatch) {
    const count = intervalMatch[1]
      ? Math.max(1, parseInt(intervalMatch[1], 10))
      : 1;
    const unit = intervalMatch[2];
    if (unit.startsWith("day")) return addDays(base, count);
    if (unit.startsWith("week")) return addWeeks(base, count);
    if (unit.startsWith("month")) return addMonths(base, count);
    if (unit.startsWith("year")) return addYears(base, count);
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

  // "every <N>th" day of month e.g. "every 15th"
  const monthDayMatch = /^every\s+(\d{1,2})(?:st|nd|rd|th)$/.exec(rule);
  if (monthDayMatch) {
    const targetDay = Math.min(31, Math.max(1, parseInt(monthDayMatch[1], 10)));
    const d = parseLocalDate(base);
    if (!d) return null;
    for (let offset = 0; offset <= 2; offset++) {
      const monthStart = new Date(d.getFullYear(), d.getMonth() + offset, 1);
      const daysInTarget = new Date(
        monthStart.getFullYear(),
        monthStart.getMonth() + 1,
        0
      ).getDate();
      monthStart.setDate(Math.min(targetDay, daysInTarget));
      const candidate = formatLocalDate(monthStart);
      if (candidate > base) return candidate;
    }
  }

  return null;
}

/**
 * Advances a recurring rule, respecting completion-based scheduling ("every!" /
 * "when done"), "until YYYY-MM-DD", and "for N times" countdowns.
 */
export function advanceRecurrence(
  ruleRaw: string,
  currentDueDate: string | null,
  todayStr: string = getTodayStr()
): RecurrenceAdvanceResult {
  const spec = parseRecurrenceSpec(ruleRaw);
  if (spec.remainingCount !== null && spec.remainingCount <= 1) {
    return { nextDueDate: null, nextRule: null };
  }

  const base = spec.fromCompletion ? todayStr : currentDueDate ?? todayStr;
  const nextDue = computeCoreNextDate(spec.coreRule, base);
  if (!nextDue) {
    return { nextDueDate: null, nextRule: null };
  }

  if (spec.untilDate && nextDue > spec.untilDate) {
    return { nextDueDate: null, nextRule: null };
  }

  const parts = [spec.coreRule];
  if (spec.fromCompletion) parts.push("when done");
  if (spec.untilDate) parts.push(`until ${spec.untilDate}`);
  if (spec.remainingCount !== null) {
    const nextCount = spec.remainingCount - 1;
    parts.push(`for ${nextCount} ${nextCount === 1 ? "time" : "times"}`);
  }

  return {
    nextDueDate: nextDue,
    nextRule: parts.join(" ").trim(),
  };
}

/**
 * Calculates the next due date (YYYY-MM-DD) given a recurrence rule and current date.
 */
export function computeNextDueDate(
  ruleRaw: string,
  currentDueDate: string | null,
  todayStr: string = getTodayStr()
): string | null {
  return advanceRecurrence(ruleRaw, currentDueDate, todayStr).nextDueDate;
}

export function isValidRecurrence(rule: string): boolean {
  const spec = parseRecurrenceSpec(rule);
  if (spec.remainingCount === 0) return false;
  return computeCoreNextDate(spec.coreRule, "2026-01-01") !== null;
}
