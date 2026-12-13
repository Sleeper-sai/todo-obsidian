import {
  ParsedQuickAdd,
  Priority,
  QuickAddTokenKind,
  QuickAddTokenSpan,
} from "../types";
import {
  addDays,
  addMonths,
  addWeeks,
  formatLocalDate,
  getEndOfMonthDate,
  getNextMonthStartDate,
  getNextWeekDate,
  getThisWeekendDate,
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
  weekStartsOnMonday?: boolean;
  smartDateRecognition?: boolean;
  defaultPriority?: Priority;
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
  if (forceNextWeek && diff < 7 && current !== 0) {
    diff += 7;
  }
  return addDays(todayStr, diff);
}

function parseTimeString(
  rawHour: string,
  rawMin: string | undefined,
  ampm: string | undefined
): string | null {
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

function resolveSimpleDatePhrase(
  phrase: string,
  now: Date,
  todayStr: string
): string | null {
  const clean = phrase.trim().toLowerCase();
  if (clean === "today" || clean === "tod") return todayStr;
  if (clean === "tomorrow" || clean === "tom" || clean === "tmrw") {
    return addDays(todayStr, 1);
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(clean) && parseLocalDate(clean)) return clean;

  if (clean in WEEKDAYS) {
    return getNextWeekdayDate(todayStr, WEEKDAYS[clean], false);
  }

  const monthNames = Object.keys(MONTHS).join("|");
  const mdy = new RegExp(
    `^(${monthNames})\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(\\d{4}))?$`,
    "i"
  ).exec(clean);
  if (mdy) {
    const m = MONTHS[mdy[1].toLowerCase()];
    const d = parseInt(mdy[2], 10);
    let y = mdy[3] ? parseInt(mdy[3], 10) : now.getFullYear();
    let cand = new Date(y, m, d);
    if (cand.getMonth() === m && cand.getDate() === d) {
      let iso = formatLocalDate(cand);
      if (!mdy[3] && iso < todayStr) {
        y += 1;
        cand = new Date(y, m, d);
        iso = formatLocalDate(cand);
      }
      return iso;
    }
  }
  return null;
}

function maskRange(str: string, start: number, end: number): string {
  return str.slice(0, start) + " ".repeat(end - start) + str.slice(end);
}

/**
 * Parses Todoist-style Quick Add natural language while preserving exact
 * character token spans for live input highlighting.
 */
export function parseQuickAdd(
  input: string,
  context: QuickAddContext = {}
): ParsedQuickAdd {
  const now = context.today ?? new Date();
  const todayStr = getTodayStr(now);
  const weekStartsOnMonday = context.weekStartsOnMonday ?? true;
  const smartDateRecognition = context.smartDateRecognition ?? true;
  const knownProjects = (context.knownProjectNames ?? []).map((n) =>
    n.toLowerCase()
  );

  // `working` preserves exact character indices of `input` by replacing consumed tokens with spaces.
  let working = input;
  const tokens: QuickAddTokenSpan[] = [];

  const claim = (start: number, end: number, kind: QuickAddTokenKind) => {
    if (start < 0 || end <= start) return;
    tokens.push({
      start,
      end,
      kind,
      text: input.slice(start, end),
    });
    working = maskRange(working, start, end);
  };

  let priority: Priority = context.defaultPriority ?? 4;
  let dueDate: string | null = null;
  let dueTime: string | null = null;
  let deadline: string | null = null;
  let durationMinutes: number | null = null;
  let reminder: string | null = null;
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

  const monthPattern = Object.keys(MONTHS).join("|");
  const weekdayPattern = Object.keys(WEEKDAYS).join("|");

  // 0. Ignore date/time ranges gracefully (mask in `working` ONLY, do not strip from title!)
  const rangePatterns: RegExp[] = [
    new RegExp(
      `(?:^|\\s)(${monthPattern})\\s+\\d{1,2}(?:st|nd|rd|th)?\\s*(?:-|–|to)\\s*(?:(?:${monthPattern})\\s+)?\\d{1,2}(?:st|nd|rd|th)?(?=\\s|$)`,
      "gi"
    ),
    new RegExp(
      `(?:^|\\s)(${weekdayPattern})\\s*(?:-|–|to)\\s*(${weekdayPattern})(?=\\s|$)`,
      "gi"
    ),
    /(?:^|\s)\d{4}-\d{2}-\d{2}\s*(?:-|–|to)\s*\d{4}-\d{2}-\d{2}(?=\s|$)/gi,
    /(?:^|\s)(?:from\s+)?\d{1,2}(?::\d{2})?\s*(?:am|pm)?\s*(?:-|–|to)\s*\d{1,2}(?::\d{2})?\s*(?:am|pm)(?=\s|$)/gi,
  ];
  for (const rRegex of rangePatterns) {
    let rm: RegExpExecArray | null;
    while ((rm = rRegex.exec(working)) !== null) {
      const lead = /^\s/.test(rm[0]) ? 1 : 0;
      working = maskRange(working, rm.index + lead, rm.index + rm[0].length);
    }
  }

  // 1. Priority: p1..p4 or !p1..!p4
  {
    const prioRegex = /(?:^|\s)(!?p([1-4]))(?=\s|$)/gi;
    let pm: RegExpExecArray | null;
    while ((pm = prioRegex.exec(working)) !== null) {
      priority = parseInt(pm[2], 10) as Priority;
      const start = pm.index + pm[0].indexOf(pm[1]);
      claim(start, start + pm[1].length, "priority");
    }
  }

  // 2. Reminders (`!`): `!30m before`, `!2 hours before`, `!at 3pm`, `!tomorrow 9am`, `!2027-01-15 09:00`
  {
    const relRem =
      /(?:^|\s)(!(\d+)\s*(m|min|mins|minute|minutes|h|hr|hrs|hour|hours)\s+before)(?=\s|$)/i.exec(
        working
      );
    if (relRem) {
      const n = parseInt(relRem[2], 10);
      const mins = relRem[3].toLowerCase().startsWith("h") ? n * 60 : n;
      reminder = `-${mins}m`;
      const start = relRem.index + relRem[0].indexOf(relRem[1]);
      claim(start, start + relRem[1].length, "reminder");
    } else {
      const dateTimeRem =
        /(?:^|\s)(!(?:(today|tomorrow|\d{4}-\d{2}-\d{2})\s+)?(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)?)(?=\s|$)/i.exec(
          working
        );
      if (dateTimeRem) {
        const parsedTime = parseTimeString(
          dateTimeRem[3],
          dateTimeRem[4],
          dateTimeRem[5]
        );
        if (parsedTime && (dateTimeRem[4] || dateTimeRem[5] || dateTimeRem[2])) {
          if (dateTimeRem[2]) {
            const resolvedDay =
              resolveSimpleDatePhrase(dateTimeRem[2], now, todayStr) ?? todayStr;
            reminder = `${resolvedDay} ${parsedTime}`;
          } else {
            reminder = parsedTime;
          }
          const start = dateTimeRem.index + dateTimeRem[0].indexOf(dateTimeRem[1]);
          claim(start, start + dateTimeRem[1].length, "reminder");
        }
      }
    }
  }

  // 3. Explicit Deadline (`{deadline}` or `deadline <date>`)
  {
    const braceMatch = /(?:^|\s)\{(?:deadline:?\s*)?([^}]+)\}(?=\s|$)/i.exec(
      working
    );
    if (braceMatch) {
      const resolved = resolveSimpleDatePhrase(braceMatch[1], now, todayStr);
      if (resolved) {
        deadline = resolved;
        const tok = braceMatch[0].trim();
        const start = braceMatch.index + braceMatch[0].indexOf(tok);
        claim(start, start + tok.length, "deadline");
      }
    } else {
      const kwMatch =
        /(?:^|\s)(deadline:?\s+(\d{4}-\d{2}-\d{2}|today|tomorrow|tmrw|[a-z]+\s+\d{1,2}(?:st|nd|rd|th)?(?:\s+\d{4})?))(?=\s|$)/i.exec(
          working
        );
      if (kwMatch) {
        const resolved = resolveSimpleDatePhrase(kwMatch[2], now, todayStr);
        if (resolved) {
          deadline = resolved;
          const start = kwMatch.index + kwMatch[0].indexOf(kwMatch[1]);
          claim(start, start + kwMatch[1].length, "deadline");
        }
      }
    }
  }

  // 4. Projects & Sections: +Project/Section, //Section, #Project(/Section), /Section
  {
    const plusRegex =
      /(?:^|\s)(\+([a-zA-Z0-9_-]+)(?:\/([a-zA-Z0-9_-]+))?)(?=\s|$)/g;
    let m: RegExpExecArray | null;
    while ((m = plusRegex.exec(working)) !== null) {
      if (!projectQuery) {
        projectQuery = m[2];
        if (m[3]) sectionQuery = m[3];
      }
      const start = m.index + m[0].indexOf(m[1]);
      claim(start, start + m[1].length, "project");
    }

    const secRegex = /(?:^|\s)(\/\/?([a-zA-Z0-9_-]+))(?=\s|$)/g;
    while ((m = secRegex.exec(working)) !== null) {
      if (!sectionQuery) {
        sectionQuery = m[2];
      }
      const start = m.index + m[0].indexOf(m[1]);
      claim(start, start + m[1].length, "section");
    }
  }

  // 5. @labels and #project / #label tokens
  {
    const atRegex = /(?:^|\s)(@([a-zA-Z0-9_\-/]+))(?=\s|$)/g;
    let m: RegExpExecArray | null;
    while ((m = atRegex.exec(working)) !== null) {
      addLabel(m[2]);
      const start = m.index + m[0].indexOf(m[1]);
      claim(start, start + m[1].length, "label");
    }

    // Match multi-word or single-word `#KnownProject` first if exact project matches
    const hashRegex = /(?:^|\s)(#([a-zA-Z0-9_\-/]+))(?=\s|$)/g;
    while ((m = hashRegex.exec(working)) !== null) {
      const [first, second] = m[2].split("/");
      const matchesProject =
        !projectQuery &&
        (knownProjects.includes(first.toLowerCase()) ||
          knownProjects.includes(first.replace(/-/g, " ").toLowerCase()));
      const start = m.index + m[0].indexOf(m[1]);
      if (matchesProject) {
        const matchedIdx = knownProjects.findIndex(
          (kp) => kp === first.toLowerCase() || kp === first.replace(/-/g, " ").toLowerCase()
        );
        projectQuery = context.knownProjectNames?.[matchedIdx] ?? first;
        if (second && !sectionQuery) sectionQuery = second;
        claim(start, start + m[1].length, "project");
      } else {
        addLabel(m[2]);
        claim(start, start + m[1].length, "label");
      }
    }
  }

  // 6. Recurrence phrases BEFORE durations ("for 5 times") & single date words
  if (smartDateRecognition) {
    const tailCond = `(?:\\s+until\\s+\\d{4}-\\d{2}-\\d{2}|\\s+for\\s+\\d+\\s+times?|\\s+when\\s+done)*`;
    const recurrencePatterns: RegExp[] = [
      new RegExp(
        `(?:^|\\s)(every!?\\s+(?:1st|first|2nd|second|3rd|third|4th|fourth|5th|fifth|last)\\s+(?:${weekdayPattern})${tailCond})(?=\\s|$)`,
        "i"
      ),
      new RegExp(
        `(?:^|\\s)(every!?\\s+last\\s+day(?:\\s+of\\s+(?:the\\s+)?month)?${tailCond})(?=\\s|$)`,
        "i"
      ),
      new RegExp(
        `(?:^|\\s)(every!?\\s+(?:\\d+\\s+weeks?\\s+on|on)?\\s*(?:${weekdayPattern})(?:\\s*(?:,|and)\\s*(?:${weekdayPattern}))+${tailCond})(?=\\s|$)`,
        "i"
      ),
      new RegExp(
        `(?:^|\\s)(every!?\\s+(?:${monthPattern})\\s+\\d{1,2}(?:st|nd|rd|th)?${tailCond})(?=\\s|$)`,
        "i"
      ),
      new RegExp(
        `(?:^|\\s)(every!?\\s+other\\s+(?:day|week|month|year)${tailCond})(?=\\s|$)`,
        "i"
      ),
      new RegExp(
        `(?:^|\\s)(every!?\\s+\\d+\\s+(?:day|days|week|weeks|month|months|year|years)${tailCond})(?=\\s|$)`,
        "i"
      ),
      new RegExp(
        `(?:^|\\s)(every!?\\s+(?:weekday|weekdays|weekend|workday)${tailCond})(?=\\s|$)`,
        "i"
      ),
      new RegExp(
        `(?:^|\\s)(every!?\\s+(?:day|week|month|year|${weekdayPattern})${tailCond})(?=\\s|$)`,
        "i"
      ),
      new RegExp(
        `(?:^|\\s)(every!?\\s+\\d{1,2}(?:st|nd|rd|th)${tailCond})(?=\\s|$)`,
        "i"
      ),
      new RegExp(
        `(?:^|\\s)((?:daily|weekly|biweekly|monthly|yearly|annually)${tailCond})(?=\\s|$)`,
        "i"
      ),
    ];

    for (const regex of recurrencePatterns) {
      const match = regex.exec(working);
      if (match) {
        recurrence = normalizeRecurrence(match[1]);
        const start = match.index + match[0].indexOf(match[1]);
        claim(start, start + match[1].length, "recurrence");
        break;
      }
    }
  }

  // 7. Duration ("for 45min", "for 2 hours", "for 1h 30m", "for 1h30m")
  {
    const durRegex =
      /(?:^|\s)(for\s+(?:(\d+)\s*(?:h|hr|hrs|hour|hours)\s*(?:(\d+)\s*(?:m|min|mins|minute|minutes))?|(\d+)\s*(?:m|min|mins|minute|minutes)))(?=\s|$)/i;
    const dm = durRegex.exec(working);
    if (dm) {
      const h = dm[2] ? parseInt(dm[2], 10) : 0;
      const m = dm[3] ? parseInt(dm[3], 10) : dm[4] ? parseInt(dm[4], 10) : 0;
      const total = h * 60 + m;
      if (total > 0) {
        durationMinutes = total;
        const start = dm.index + dm[0].indexOf(dm[1]);
        claim(start, start + dm[1].length, "duration");
      }
    }
  }

  // 8. Relative "in N hours/minutes" (sets both date & time!)
  if (smartDateRecognition) {
    const inHoursMatch =
      /(?:^|\s)(in\s+(\d+)\s*(h|hr|hrs|hour|hours|m|min|mins|minute|minutes))(?=\s|$)/i.exec(
        working
      );
    if (inHoursMatch) {
      const n = parseInt(inHoursMatch[2], 10);
      const isHour = inHoursMatch[3].toLowerCase().startsWith("h");
      const target = new Date(now.getTime() + n * (isHour ? 3600000 : 60000));
      dueDate = formatLocalDate(target);
      dueTime = `${String(target.getHours()).padStart(2, "0")}:${String(
        target.getMinutes()
      ).padStart(2, "0")}`;
      const start = inHoursMatch.index + inHoursMatch[0].indexOf(inHoursMatch[1]);
      claim(start, start + inHoursMatch[1].length, "date");
    }
  }

  // 9. Explicit Times ("at 2pm", "3pm", "at 14:30", "9:30am")
  if (smartDateRecognition && !dueTime) {
    const ampmMatch =
      /(?:^|\s)((?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm))(?=\s|$)/i.exec(
        working
      );
    if (ampmMatch) {
      const parsed = parseTimeString(ampmMatch[2], ampmMatch[3], ampmMatch[4]);
      if (parsed) {
        dueTime = parsed;
        const start = ampmMatch.index + ampmMatch[0].indexOf(ampmMatch[1]);
        claim(start, start + ampmMatch[1].length, "time");
      }
    }
  }
  if (smartDateRecognition && !dueTime) {
    const t24Match = /(?:^|\s)(at\s+(\d{1,2}):(\d{2}))(?=\s|$)/i.exec(working);
    if (t24Match) {
      const parsed = parseTimeString(t24Match[2], t24Match[3], undefined);
      if (parsed) {
        dueTime = parsed;
        const start = t24Match.index + t24Match[0].indexOf(t24Match[1]);
        claim(start, start + t24Match[1].length, "time");
      }
    }
  }

  // 10. Dates
  // YYYY-MM-DD
  if (smartDateRecognition && !dueDate) {
    const isoMatch = /(?:^|\s)(\d{4}-\d{2}-\d{2})(?=\s|$)/.exec(working);
    if (isoMatch && parseLocalDate(isoMatch[1])) {
      dueDate = isoMatch[1];
      const start = isoMatch.index + isoMatch[0].indexOf(isoMatch[1]);
      claim(start, start + isoMatch[1].length, "date");
    }
  }

  // in N days/weeks/months
  if (smartDateRecognition && !dueDate) {
    const relMatch =
      /(?:^|\s)(in\s+(\d+)\s+(day|days|week|weeks|month|months))(?=\s|$)/i.exec(
        working
      );
    if (relMatch) {
      const n = parseInt(relMatch[2], 10);
      const unit = relMatch[3].toLowerCase();
      if (unit.startsWith("day")) dueDate = addDays(todayStr, n);
      else if (unit.startsWith("week")) dueDate = addWeeks(todayStr, n);
      else dueDate = addMonths(todayStr, n);
      const start = relMatch.index + relMatch[0].indexOf(relMatch[1]);
      claim(start, start + relMatch[1].length, "date");
    }
  }

  // tonight
  if (smartDateRecognition && !dueDate) {
    const m = /(?:^|\s)(tonight)(?=\s|$)/i.exec(working);
    if (m) {
      dueDate = todayStr;
      if (!dueTime) dueTime = "20:00";
      const start = m.index + m[0].indexOf(m[1]);
      claim(start, start + m[1].length, "date");
    }
  }

  // today / tomorrow
  if (smartDateRecognition && !dueDate) {
    const m = /(?:^|\s)(today|tod)(?=\s|$)/i.exec(working);
    if (m) {
      dueDate = todayStr;
      const start = m.index + m[0].indexOf(m[1]);
      claim(start, start + m[1].length, "date");
    }
  }
  if (smartDateRecognition && !dueDate) {
    const m = /(?:^|\s)(tomorrow|tom|tmrw)(?=\s|$)/i.exec(working);
    if (m) {
      dueDate = addDays(todayStr, 1);
      const start = m.index + m[0].indexOf(m[1]);
      claim(start, start + m[1].length, "date");
    }
  }

  // this weekend
  if (smartDateRecognition && !dueDate) {
    const m = /(?:^|\s)(this\s+weekend)(?=\s|$)/i.exec(working);
    if (m) {
      dueDate = getThisWeekendDate(todayStr);
      const start = m.index + m[0].indexOf(m[1]);
      claim(start, start + m[1].length, "date");
    }
  }

  // next week / next month / end of month
  if (smartDateRecognition && !dueDate) {
    const m = /(?:^|\s)(next\s+week)(?=\s|$)/i.exec(working);
    if (m) {
      dueDate = getNextWeekDate(todayStr, weekStartsOnMonday);
      const start = m.index + m[0].indexOf(m[1]);
      claim(start, start + m[1].length, "date");
    }
  }
  if (smartDateRecognition && !dueDate) {
    const m = /(?:^|\s)(next\s+month)(?=\s|$)/i.exec(working);
    if (m) {
      dueDate = getNextMonthStartDate(todayStr);
      const start = m.index + m[0].indexOf(m[1]);
      claim(start, start + m[1].length, "date");
    }
  }
  if (smartDateRecognition && !dueDate) {
    const m = /(?:^|\s)(end\s+of\s+(?:the\s+)?month|eom)(?=\s|$)/i.exec(working);
    if (m) {
      dueDate = getEndOfMonthDate(todayStr);
      const start = m.index + m[0].indexOf(m[1]);
      claim(start, start + m[1].length, "date");
    }
  }

  // next/this <weekday> / <weekday>
  if (smartDateRecognition && !dueDate) {
    const wdRegex = new RegExp(
      `(?:^|\\s)((?:(next|this)\\s+)?(${weekdayPattern}))(?=\\s|$)`,
      "i"
    );
    const wdMatch = wdRegex.exec(working);
    if (wdMatch) {
      const modifier = wdMatch[2]?.toLowerCase();
      const target = WEEKDAYS[wdMatch[3].toLowerCase()];
      dueDate = getNextWeekdayDate(todayStr, target, modifier === "next");
      const start = wdMatch.index + wdMatch[0].indexOf(wdMatch[1]);
      claim(start, start + wdMatch[1].length, "date");
    }
  }

  // Month Day [Year] ("jan 15", "jan 15 2027") or Day Month [Year] ("15 jan 2027")
  if (smartDateRecognition && !dueDate) {
    const mdyRegex = new RegExp(
      `(?:^|\\s)((${monthPattern})\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(\\d{4}))?)(?=\\s|$)`,
      "i"
    );
    const mdyMatch = mdyRegex.exec(working);
    if (mdyMatch) {
      const month = MONTHS[mdyMatch[2].toLowerCase()];
      const day = parseInt(mdyMatch[3], 10);
      let year = mdyMatch[4] ? parseInt(mdyMatch[4], 10) : now.getFullYear();
      let candidate = new Date(year, month, day);
      if (candidate.getMonth() === month && candidate.getDate() === day) {
        let iso = formatLocalDate(candidate);
        if (!mdyMatch[4] && iso < todayStr) {
          year += 1;
          candidate = new Date(year, month, day);
          iso = formatLocalDate(candidate);
        }
        dueDate = iso;
        const start = mdyMatch.index + mdyMatch[0].indexOf(mdyMatch[1]);
        claim(start, start + mdyMatch[1].length, "date");
      }
    }
  }

  if (smartDateRecognition && !dueDate) {
    const dmyRegex = new RegExp(
      `(?:^|\\s)((\\d{1,2})(?:st|nd|rd|th)?\\s+(${monthPattern})(?:,?\\s+(\\d{4}))?)(?=\\s|$)`,
      "i"
    );
    const dmyMatch = dmyRegex.exec(working);
    if (dmyMatch) {
      const day = parseInt(dmyMatch[2], 10);
      const month = MONTHS[dmyMatch[3].toLowerCase()];
      let year = dmyMatch[4] ? parseInt(dmyMatch[4], 10) : now.getFullYear();
      let candidate = new Date(year, month, day);
      if (candidate.getMonth() === month && candidate.getDate() === day) {
        let iso = formatLocalDate(candidate);
        if (!dmyMatch[4] && iso < todayStr) {
          year += 1;
          candidate = new Date(year, month, day);
          iso = formatLocalDate(candidate);
        }
        dueDate = iso;
        const start = dmyMatch.index + dmyMatch[0].indexOf(dmyMatch[1]);
        claim(start, start + dmyMatch[1].length, "date");
      }
    }
  }

  // Ordinal day of month: "(on the) 15th", "1st", "22nd"
  if (smartDateRecognition && !dueDate) {
    const ordMatch =
      /(?:^|\s)((?:on\s+(?:the\s+)?)?(\d{1,2})(?:st|nd|rd|th))(?=\s|$)/i.exec(
        working
      );
    if (ordMatch) {
      const targetDay = parseInt(ordMatch[2], 10);
      if (targetDay >= 1 && targetDay <= 31) {
        const y = now.getFullYear();
        const m = now.getMonth();
        const daysThisMonth = new Date(y, m + 1, 0).getDate();
        const candidateThis = formatLocalDate(
          new Date(y, m, Math.min(targetDay, daysThisMonth))
        );
        if (candidateThis >= todayStr) {
          dueDate = candidateThis;
        } else {
          const nextFirst = new Date(y, m + 1, 1);
          const daysNextMonth = new Date(
            nextFirst.getFullYear(),
            nextFirst.getMonth() + 1,
            0
          ).getDate();
          dueDate = formatLocalDate(
            new Date(
              nextFirst.getFullYear(),
              nextFirst.getMonth(),
              Math.min(targetDay, daysNextMonth)
            )
          );
        }
        const start = ordMatch.index + ordMatch[0].indexOf(ordMatch[1]);
        claim(start, start + ordMatch[1].length, "date");
      }
    }
  }

  // If recurrence was specified without an explicit due date, compute initial due date
  if (recurrence && !dueDate) {
    if (recurrence === "every day") {
      dueDate = todayStr;
    } else if (recurrence === "every weekday") {
      const dow = now.getDay();
      dueDate =
        dow >= 1 && dow <= 5
          ? todayStr
          : computeNextDueDate(recurrence, todayStr, todayStr);
    } else {
      const simpleWd = new RegExp(
        `^every\\s+(${weekdayPattern})$`,
        "i"
      ).exec(recurrence);
      if (simpleWd) {
        const targetDay = WEEKDAYS[simpleWd[1].toLowerCase()];
        dueDate =
          now.getDay() === targetDay
            ? todayStr
            : computeNextDueDate(recurrence, todayStr, todayStr);
      } else {
        dueDate = todayStr;
      }
    }
  }

  // Reconstruct clean title by omitting claimed token spans while keeping non-claimed text (including ignored date ranges)
  tokens.sort((a, b) => a.start - b.start);
  let rawTitle = "";
  let cursor = 0;
  for (const tok of tokens) {
    if (tok.start > cursor) {
      rawTitle += input.slice(cursor, tok.start);
    }
    cursor = Math.max(cursor, tok.end);
  }
  if (cursor < input.length) {
    rawTitle += input.slice(cursor);
  }
  const title = rawTitle.replace(/\s+/g, " ").trim();

  return {
    title,
    dueDate,
    dueTime,
    deadline,
    durationMinutes,
    reminder,
    priority,
    labels,
    projectQuery,
    sectionQuery,
    recurrence,
    tokens,
  };
}
