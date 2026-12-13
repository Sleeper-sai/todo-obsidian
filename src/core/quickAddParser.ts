import { ParsedQuickAdd, Priority } from "../types";
import {
  addDays,
  addMonths,
  addWeeks,
  formatLocalDate,
  getTodayStr,
  parseLocalDate,
} from "./dateUtils";
import { computeNextDueDate, normalizeRecurrence } from "./recurrence";

const WEEKDAYS: Record<string, number> = {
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

const MONTHS: Record<string, number> = {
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

export interface QuickAddContext {
  today?: Date;
  knownProjectNames?: string[];
}

function getNextWeekdayDate(
  todayStr: string,
  targetWeekday: number,
  forceNextWeek: boolean
): string {
  const base = parseLocalDate(todayStr)!;
  const current = base.getDay();
  let diff = (targetWeekday - current + 7) % 7;
  if (diff === 0) diff = 7;
  if (forceNextWeek && diff <= 7) {
    // "next monday" when today is Sunday -> Monday of next week vs tomorrow
    if (diff < 7 && current !== 0) {
      diff += 7;
    }
  }
  return addDays(todayStr, diff);
}

function parseTimeString(rawHour: string, rawMin: string | undefined, ampm: string | undefined): string | null {
  let hour = parseInt(rawHour, 10);
  const min = rawMin ? parseInt(rawMin, 10) : 0;
  if (min < 0 || min > 59) return null;

  if (ampm) {
    const suffix = ampm.toLowerCase();
    if (hour < 1 || hour > 12) return null;
    if (suffix === "pm" && hour !== 12) hour += 12;
    if (suffix === "am" && hour === 12) hour = 0;
  } else {
    if (hour < 0 || hour > 23) return null;
  }

  return `${String(hour).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
}

export function parseQuickAdd(
  input: string,
  context: QuickAddContext = {}
): ParsedQuickAdd {
  const now = context.today ?? new Date();
  const todayStr = getTodayStr(now);
  const knownProjects = (context.knownProjectNames ?? []).map((n) =>
    n.toLowerCase()
  );

  let working = input.trim();
  let priority: Priority = 4;
  let dueDate: string | null = null;
  let dueTime: string | null = null;
  let recurrence: string | null = null;
  let projectQuery: string | null = null;
  let sectionQuery: string | null = null;
  const labels: string[] = [];
  const labelSet = new Set<string>();

  const addLabel = (raw: string) => {
    const clean = raw.replace(/^[#@]/, "").trim();
    if (clean && !labelSet.has(clean.toLowerCase())) {
      labelSet.add(clean.toLowerCase());
      labels.push(clean);
    }
  };

  // 1. Extract Priority: p1..p4 or !p1..!p4
  working = working.replace(/(?:^|\s)!?p([1-4])(?=\s|$)/gi, (_m, digit: string) => {
    priority = parseInt(digit, 10) as Priority;
    return " ";
  });

  // 2. Extract explicit +Project/Section or +Project or //Section
  working = working.replace(
    /(?:^|\s)\+([a-zA-Z0-9_\- ]+?)(?:\/([a-zA-Z0-9_\- ]+?))?(?=\s+[#@+!]|(?:\s+(?:today|tomorrow|every|p[1-4]|at\s+\d))|$)/gi,
    (_m, proj: string, sec?: string) => {
      // Only take single-word unless matched; actually keep regex tight below
      projectQuery = proj.trim();
      if (sec) sectionQuery = sec.trim();
      return " ";
    }
  );

  // Simpler reliable single-token +Project or +Project/Section or /Section
  if (!projectQuery) {
    working = working.replace(
      /(?:^|\s)\+([a-zA-Z0-9_-]+)(?:\/([a-zA-Z0-9_-]+))?(?=\s|$)/g,
      (_m, proj: string, sec?: string) => {
        projectQuery = proj;
        if (sec) sectionQuery = sec;
        return " ";
      }
    );
  }

  working = working.replace(
    /(?:^|\s)\/\/([a-zA-Z0-9_-]+)(?=\s|$)/g,
    (_m, sec: string) => {
      sectionQuery = sec;
      return " ";
    }
  );

  // 3. Extract @labels
  working = working.replace(
    /(?:^|\s)@([a-zA-Z0-9_\-/]+)(?=\s|$)/g,
    (_m, tag: string) => {
      addLabel(tag);
      return " ";
    }
  );

  // 4. Extract #tags (if matches a known project and no projectQuery yet, route to project!)
  working = working.replace(
    /(?:^|\s)#([a-zA-Z0-9_\-/]+)(?=\s|$)/g,
    (_m, tag: string) => {
      const [first, second] = tag.split("/");
      if (!projectQuery && knownProjects.includes(first.toLowerCase())) {
        projectQuery = first;
        if (second) sectionQuery = second;
      } else {
        addLabel(tag);
      }
      return " ";
    }
  );

  // 5. Extract recurrence phrases BEFORE single date words
  const recurrencePatterns: RegExp[] = [
    /(?:^|\s)(every\s+other\s+(?:day|week|month|year))(?=\s|$)/i,
    /(?:^|\s)(every\s+\d+\s+(?:day|days|week|weeks|month|months|year|years))(?=\s|$)/i,
    /(?:^|\s)(every\s+(?:weekday|weekdays|weekend|workday))(?=\s|$)/i,
    /(?:^|\s)(every\s+(?:day|week|month|year|sunday|sun|monday|mon|tuesday|tue|tues|wednesday|wed|thursday|thu|thur|thurs|friday|fri|saturday|sat))(?=\s|$)/i,
    /(?:^|\s)(every\s+\d{1,2}(?:st|nd|rd|th))(?=\s|$)/i,
    /(?:^|\s)(daily|weekly|biweekly|monthly|yearly|annually)(?=\s|$)/i,
  ];

  for (const regex of recurrencePatterns) {
    const match = regex.exec(working);
    if (match) {
      recurrence = normalizeRecurrence(match[1]);
      working = working.replace(match[0], " ");
      break;
    }
  }

  // 6. Extract Time ("at 2pm", "at 14:30", "9:30am")
  working = working.replace(
    /(?:^|\s)(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)(?=\s|$)/gi,
    (_m, h: string, min: string | undefined, ampm: string) => {
      const parsed = parseTimeString(h, min, ampm);
      if (parsed) {
        dueTime = parsed;
        return " ";
      }
      return _m;
    }
  );

  if (!dueTime) {
    working = working.replace(
      /(?:^|\s)at\s+(\d{1,2}):(\d{2})(?=\s|$)/gi,
      (_m, h: string, min: string) => {
        const parsed = parseTimeString(h, min, undefined);
        if (parsed) {
          dueTime = parsed;
          return " ";
        }
        return _m;
      }
    );
  }

  // 7. Extract Dates
  // YYYY-MM-DD
  working = working.replace(
    /(?:^|\s)(\d{4}-\d{2}-\d{2})(?=\s|$)/,
    (m, iso: string) => {
      if (parseLocalDate(iso)) {
        dueDate = iso;
        return " ";
      }
      return m;
    }
  );

  // in N days/weeks/months
  if (!dueDate) {
    working = working.replace(
      /(?:^|\s)in\s+(\d+)\s+(day|days|week|weeks|month|months)(?=\s|$)/i,
      (_m, nStr: string, unit: string) => {
        const n = parseInt(nStr, 10);
        if (unit.toLowerCase().startsWith("day")) dueDate = addDays(todayStr, n);
        else if (unit.toLowerCase().startsWith("week")) dueDate = addWeeks(todayStr, n);
        else dueDate = addMonths(todayStr, n);
        return " ";
      }
    );
  }

  // today / tomorrow / next week
  if (!dueDate) {
    working = working.replace(
      /(?:^|\s)(today|tod)(?=\s|$)/i,
      () => {
        dueDate = todayStr;
        return " ";
      }
    );
  }
  if (!dueDate) {
    working = working.replace(
      /(?:^|\s)(tomorrow|tom|tmrw)(?=\s|$)/i,
      () => {
        dueDate = addDays(todayStr, 1);
        return " ";
      }
    );
  }
  if (!dueDate) {
    working = working.replace(
      /(?:^|\s)next\s+week(?=\s|$)/i,
      () => {
        dueDate = getNextWeekdayDate(todayStr, 1, false);
        return " ";
      }
    );
  }

  // next <weekday> / this <weekday> / <weekday>
  if (!dueDate) {
    const weekdayNames = Object.keys(WEEKDAYS).join("|");
    const wdRegex = new RegExp(
      `(?:^|\\s)(?:(next|this)\\s+)?(${weekdayNames})(?=\\s|$)`,
      "i"
    );
    const wdMatch = wdRegex.exec(working);
    if (wdMatch) {
      const modifier = wdMatch[1]?.toLowerCase();
      const target = WEEKDAYS[wdMatch[2].toLowerCase()];
      dueDate = getNextWeekdayDate(todayStr, target, modifier === "next");
      working = working.replace(wdMatch[0], " ");
    }
  }

  // Month Day (e.g. "jan 15", "december 25") or Day Month ("15 jan")
  if (!dueDate) {
    const monthNames = Object.keys(MONTHS).join("|");
    const mdyRegex = new RegExp(
      `(?:^|\\s)(${monthNames})\\s+(\\d{1,2})(?:st|nd|rd|th)?(?=\\s|$)`,
      "i"
    );
    const mdyMatch = mdyRegex.exec(working);
    if (mdyMatch) {
      const month = MONTHS[mdyMatch[1].toLowerCase()];
      const day = parseInt(mdyMatch[2], 10);
      let year = now.getFullYear();
      let candidate = new Date(year, month, day);
      if (candidate.getMonth() === month && candidate.getDate() === day) {
        let iso = formatLocalDate(candidate);
        if (iso < todayStr) {
          year += 1;
          candidate = new Date(year, month, day);
          iso = formatLocalDate(candidate);
        }
        dueDate = iso;
        working = working.replace(mdyMatch[0], " ");
      }
    }
  }

  // If recurrence was specified without an explicit due date, compute an initial due date
  if (recurrence && !dueDate) {
    if (recurrence === "every day") {
      dueDate = todayStr;
    } else if (recurrence === "every weekday") {
      const dayOfWeek = now.getDay();
      if (dayOfWeek >= 1 && dayOfWeek <= 5) {
        dueDate = todayStr;
      } else {
        dueDate = computeNextDueDate(recurrence, todayStr, todayStr);
      }
    } else {
      // e.g. "every monday" -> upcoming monday; "every week" -> today
      const isSpecificWeekday = /^every\s+(sunday|sun|monday|mon|tuesday|tue|tues|wednesday|wed|thursday|thu|thur|thurs|friday|fri|saturday|sat)$/.test(
        recurrence
      );
      if (isSpecificWeekday) {
        const word = recurrence.replace("every ", "");
        const targetDay = WEEKDAYS[word];
        dueDate =
          now.getDay() === targetDay
            ? todayStr
            : computeNextDueDate(recurrence, todayStr, todayStr);
      } else {
        dueDate = todayStr;
      }
    }
  }

  const title = working.replace(/\s+/g, " ").trim();

  return {
    title,
    dueDate,
    dueTime,
    priority,
    labels,
    projectQuery,
    sectionQuery,
    recurrence,
  };
}
