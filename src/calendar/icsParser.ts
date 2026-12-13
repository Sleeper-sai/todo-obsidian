import {
  addDays,
  addMonths,
  addYears,
  formatLocalDate,
  parseLocalDate,
} from "../core/dateUtils";
import {
  CalendarEvent,
  CalendarSourceConfig,
  CalendarTodo,
  Priority,
} from "../types";
import { isoToLocalDateAndTime } from "./types";

const WINDOWS_TO_IANA: Record<string, string> = {
  UTC: "UTC",
  "Coordinated Universal Time": "UTC",
  "GMT Standard Time": "Europe/London",
  "W. Europe Standard Time": "Europe/Berlin",
  "Central Europe Standard Time": "Europe/Budapest",
  "Romance Standard Time": "Europe/Paris",
  "Eastern Standard Time": "America/New_York",
  "Central Standard Time": "America/Chicago",
  "Mountain Standard Time": "America/Denver",
  "Pacific Standard Time": "America/Los_Angeles",
  "India Standard Time": "Asia/Kolkata",
  "China Standard Time": "Asia/Shanghai",
  "Tokyo Standard Time": "Asia/Tokyo",
  "AUS Eastern Standard Time": "Australia/Sydney",
  "Singapore Standard Time": "Asia/Singapore",
};

const ICS_BYDAY_TO_JS: Record<string, number> = {
  SU: 0,
  MO: 1,
  TU: 2,
  WE: 3,
  TH: 4,
  FR: 5,
  SA: 6,
};

function unfoldIcsLines(raw: string): string[] {
  const normalized = raw.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const rawLines = normalized.split("\n");
  const unfolded: string[] = [];
  for (const line of rawLines) {
    if ((line.startsWith(" ") || line.startsWith("\t")) && unfolded.length > 0) {
      unfolded[unfolded.length - 1] += line.slice(1);
    } else {
      unfolded.push(line);
    }
  }
  return unfolded;
}

function unescapeIcsText(val: string): string {
  return val
    .replace(/\\n/gi, "\n")
    .replace(/\\,/g, ",")
    .replace(/\\;/g, ";")
    .replace(/\\\\/g, "\\")
    .trim();
}

interface ParsedIcsDateTime {
  isAllDay: boolean;
  date: string;
  time: string | null;
  epochMs: number;
}

function resolveZoneToLocal(
  year: number,
  month: number,
  day: number,
  hour: number,
  min: number,
  sec: number,
  tzid: string
): { date: string; time: string; epochMs: number } {
  const mappedZone = WINDOWS_TO_IANA[tzid] ?? tzid;
  try {
    const utcGuess = Date.UTC(year, month - 1, day, hour, min, sec);
    const fmt = new Intl.DateTimeFormat("en-CA", {
      timeZone: mappedZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    });
    const parts = Object.fromEntries(
      fmt.formatToParts(new Date(utcGuess)).map((p) => [p.type, p.value])
    );
    const zonedWallAsUtc = Date.UTC(
      Number(parts.year),
      Number(parts.month) - 1,
      Number(parts.day),
      Number(parts.hour === "24" ? "0" : parts.hour),
      Number(parts.minute),
      Number(parts.second)
    );
    const offsetMs = zonedWallAsUtc - utcGuess;
    const trueUtcMs = utcGuess - offsetMs;
    const local = isoToLocalDateAndTime(new Date(trueUtcMs).toISOString());
    return { date: local.date, time: local.time, epochMs: trueUtcMs };
  } catch {
    const localDate = new Date(year, month - 1, day, hour, min, sec);
    return {
      date: formatLocalDate(localDate),
      time: `${String(hour).padStart(2, "0")}:${String(min).padStart(2, "0")}`,
      epochMs: localDate.getTime(),
    };
  }
}

export function parseIcsDateValue(
  rawValue: string,
  params: Record<string, string>
): ParsedIcsDateTime | null {
  const clean = rawValue.trim();

  const dateOnlyMatch = /^(\d{4})(\d{2})(\d{2})$/.exec(clean);
  if (dateOnlyMatch || params.VALUE === "DATE") {
    if (!dateOnlyMatch) return null;
    const date = `${dateOnlyMatch[1]}-${dateOnlyMatch[2]}-${dateOnlyMatch[3]}`;
    const d = parseLocalDate(date);
    if (!d) return null;
    return {
      isAllDay: true,
      date,
      time: null,
      epochMs: d.getTime(),
    };
  }

  const dtMatch = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z)?$/i.exec(
    clean
  );
  if (!dtMatch) return null;

  const year = Number(dtMatch[1]);
  const month = Number(dtMatch[2]);
  const day = Number(dtMatch[3]);
  const hour = Number(dtMatch[4]);
  const min = Number(dtMatch[5]);
  const sec = Number(dtMatch[6]);
  const isUtc = Boolean(dtMatch[7]);

  if (isUtc) {
    const iso = `${dtMatch[1]}-${dtMatch[2]}-${dtMatch[3]}T${dtMatch[4]}:${dtMatch[5]}:${dtMatch[6]}Z`;
    const local = isoToLocalDateAndTime(iso);
    return {
      isAllDay: false,
      date: local.date,
      time: local.time,
      epochMs: Date.parse(iso),
    };
  }

  if (params.TZID) {
    const resolved = resolveZoneToLocal(
      year,
      month,
      day,
      hour,
      min,
      sec,
      params.TZID
    );
    return {
      isAllDay: false,
      ...resolved,
    };
  }

  const localDate = new Date(year, month - 1, day, hour, min, sec);
  return {
    isAllDay: false,
    date: formatLocalDate(localDate),
    time: `${String(hour).padStart(2, "0")}:${String(min).padStart(2, "0")}`,
    epochMs: localDate.getTime(),
  };
}

interface RawVEvent {
  uid: string;
  summary: string;
  description?: string;
  location?: string;
  url?: string;
  status?: string;
  dtstart?: ParsedIcsDateTime;
  dtend?: ParsedIcsDateTime;
  rrule?: string;
  exdates: Set<string>;
}

interface RawVTodo {
  uid: string;
  summary: string;
  description?: string;
  status?: string;
  priorityNum?: number;
  percentComplete?: number;
  due?: ParsedIcsDateTime;
  dtstart?: ParsedIcsDateTime;
  completed?: ParsedIcsDateTime;
  categories: string[];
}

function mapIcsPriority(num: number | undefined): Priority {
  if (!num || num <= 0) return 4;
  if (num <= 3) return 1;
  if (num <= 5) return 2;
  if (num <= 7) return 3;
  return 4;
}

function parsePropLine(line: string): {
  name: string;
  params: Record<string, string>;
  value: string;
} | null {
  const colonIdx = line.indexOf(":");
  if (colonIdx === -1) return null;
  const left = line.slice(0, colonIdx);
  const value = line.slice(colonIdx + 1);
  const segments = left.split(";");
  const name = segments[0].toUpperCase();
  const params: Record<string, string> = {};
  for (let i = 1; i < segments.length; i++) {
    const eqIdx = segments[i].indexOf("=");
    if (eqIdx !== -1) {
      const k = segments[i].slice(0, eqIdx).toUpperCase();
      const v = segments[i].slice(eqIdx + 1).replace(/^"|"$/g, "");
      params[k] = v;
    }
  }
  return { name, params, value };
}

function expandOccurrenceDates(
  ev: RawVEvent,
  rangeStartDate: string,
  rangeEndDate: string
): string[] {
  const start = ev.dtstart!;
  if (!ev.rrule) {
    if (start.date <= rangeEndDate && start.date >= rangeStartDate) {
      return [start.date];
    }
    const endDateRaw = ev.dtend?.date ?? start.date;
    const inclusiveEnd =
      start.isAllDay && endDateRaw > start.date
        ? addDays(endDateRaw, -1)
        : endDateRaw;
    if (start.date <= rangeEndDate && inclusiveEnd >= rangeStartDate) {
      return [start.date];
    }
    return [];
  }

  const ruleParts: Record<string, string> = {};
  for (const part of ev.rrule.split(";")) {
    const [k, v] = part.split("=");
    if (k && v) ruleParts[k.toUpperCase()] = v.toUpperCase();
  }

  const freq = ruleParts.FREQ;
  const interval = Math.max(1, parseInt(ruleParts.INTERVAL ?? "1", 10) || 1);
  const count = ruleParts.COUNT ? parseInt(ruleParts.COUNT, 10) : Infinity;
  let untilDate: string | null = null;
  if (ruleParts.UNTIL) {
    const parsedUntil = parseIcsDateValue(ruleParts.UNTIL, {});
    if (parsedUntil) untilDate = parsedUntil.date;
  }

  const byDays = ruleParts.BYDAY
    ? ruleParts.BYDAY.split(",")
        .map((d) => d.replace(/^[+-]?\d+/, ""))
        .filter((d) => d in ICS_BYDAY_TO_JS)
        .map((d) => ICS_BYDAY_TO_JS[d])
    : null;

  const effectiveMax =
    untilDate && untilDate < rangeEndDate ? untilDate : rangeEndDate;

  const results: string[] = [];
  let produced = 0;
  let cursor = start.date;
  let safety = 0;

  while (cursor <= effectiveMax && produced < count && safety < 1500) {
    safety++;

    if (freq === "WEEKLY" && byDays && byDays.length > 0) {
      const weekBase = parseLocalDate(cursor)!;
      const startDow = weekBase.getDay();
      for (let offset = 0; offset < 7; offset++) {
        const candidate = addDays(cursor, offset - startDow);
        if (candidate < start.date) continue;
        if (candidate > effectiveMax) break;
        const dObj = parseLocalDate(candidate)!;
        if (byDays.includes(dObj.getDay())) {
          produced++;
          if (produced > count) break;
          if (candidate >= rangeStartDate && !ev.exdates.has(candidate)) {
            results.push(candidate);
          }
        }
      }
      cursor = addDays(cursor, 7 * interval);
      continue;
    }

    produced++;
    if (cursor >= rangeStartDate && !ev.exdates.has(cursor)) {
      results.push(cursor);
    }

    if (freq === "DAILY") cursor = addDays(cursor, interval);
    else if (freq === "WEEKLY") cursor = addDays(cursor, 7 * interval);
    else if (freq === "MONTHLY") cursor = addMonths(cursor, interval);
    else if (freq === "YEARLY") cursor = addYears(cursor, interval);
    else break;
  }

  return results;
}

export interface ParsedIcsResult {
  events: CalendarEvent[];
  todos: CalendarTodo[];
}

export function parseIcsContent(
  icsText: string,
  source: CalendarSourceConfig,
  rangeStartDate: string,
  rangeEndDate: string
): ParsedIcsResult {
  const lines = unfoldIcsLines(icsText);
  const events: CalendarEvent[] = [];
  const todos: CalendarTodo[] = [];

  let currentEvent: RawVEvent | null = null;
  let currentTodo: RawVTodo | null = null;
  let componentType: "VEVENT" | "VTODO" | null = null;
  let depth = 0;

  for (const line of lines) {
    const upper = line.trim().toUpperCase();
    if (upper === "BEGIN:VEVENT") {
      currentEvent = { uid: "", summary: "", exdates: new Set<string>() };
      componentType = "VEVENT";
      depth = 1;
      continue;
    }
    if (upper === "BEGIN:VTODO") {
      currentTodo = { uid: "", summary: "", categories: [] };
      componentType = "VTODO";
      depth = 1;
      continue;
    }

    if (!componentType) continue;

    if (upper.startsWith("BEGIN:")) {
      depth++;
      continue;
    }

    if (upper.startsWith("END:")) {
      if (upper === "END:VEVENT" && componentType === "VEVENT" && depth === 1) {
        if (
          currentEvent &&
          currentEvent.status?.toUpperCase() !== "CANCELLED" &&
          currentEvent.dtstart
        ) {
          const dtstart = currentEvent.dtstart;
          const dtend = currentEvent.dtend;

          let spanDays = 0;
          if (dtend) {
            const d1 = parseLocalDate(dtstart.date);
            const d2 = parseLocalDate(dtend.date);
            if (d1 && d2) {
              const rawSpan = Math.round(
                (d2.getTime() - d1.getTime()) / (1000 * 60 * 60 * 24)
              );
              spanDays = dtstart.isAllDay
                ? Math.max(0, rawSpan - 1)
                : Math.max(0, rawSpan);
            }
          }

          const occurrenceDates = expandOccurrenceDates(
            currentEvent,
            rangeStartDate,
            rangeEndDate
          );

          for (const occDate of occurrenceDates) {
            const uid =
              currentEvent.uid ||
              `${currentEvent.summary}:${dtstart.date}`;
            events.push({
              id: `${source.id}:${uid}:${occDate}`,
              uid: `${uid}:${occDate}`,
              sourceId: source.id,
              provider: source.provider,
              calendarName: source.name,
              title: currentEvent.summary || "(No title)",
              startDate: occDate,
              startTime: dtstart.isAllDay ? null : dtstart.time,
              endDate: spanDays > 0 ? addDays(occDate, spanDays) : occDate,
              endTime: dtstart.isAllDay ? null : dtend?.time ?? dtstart.time,
              isAllDay: dtstart.isAllDay,
              location: currentEvent.location,
              description: currentEvent.description,
              htmlLink: currentEvent.url,
              color: source.color,
            });
          }
        }
        currentEvent = null;
        componentType = null;
        depth = 0;
      } else if (
        upper === "END:VTODO" &&
        componentType === "VTODO" &&
        depth === 1
      ) {
        if (currentTodo && currentTodo.status?.toUpperCase() !== "CANCELLED") {
          const effectiveDue = currentTodo.due ?? currentTodo.dtstart;
          const isCompleted =
            currentTodo.status?.toUpperCase() === "COMPLETED" ||
            currentTodo.percentComplete === 100 ||
            Boolean(currentTodo.completed);
          const uid =
            currentTodo.uid ||
            `todo:${currentTodo.summary}:${effectiveDue?.date ?? "nodate"}`;

          todos.push({
            id: `${source.id}:${uid}`,
            uid,
            sourceId: source.id,
            provider: source.provider,
            calendarName: source.name,
            title: currentTodo.summary || "(Untitled task)",
            dueDate: effectiveDue ? effectiveDue.date : null,
            dueTime:
              effectiveDue && !effectiveDue.isAllDay ? effectiveDue.time : null,
            priority: mapIcsPriority(currentTodo.priorityNum),
            completed: isCompleted,
            completedDate: currentTodo.completed?.date ?? null,
            labels: currentTodo.categories,
            description: currentTodo.description,
            color: source.color,
          });
        }
        currentTodo = null;
        componentType = null;
        depth = 0;
      } else {
        depth = Math.max(0, depth - 1);
      }
      continue;
    }

    if (depth !== 1) continue;

    const prop = parsePropLine(line);
    if (!prop) continue;

    if (componentType === "VEVENT" && currentEvent) {
      switch (prop.name) {
        case "UID":
          currentEvent.uid = prop.value.trim();
          break;
        case "SUMMARY":
          currentEvent.summary = unescapeIcsText(prop.value);
          break;
        case "DESCRIPTION":
          currentEvent.description = unescapeIcsText(prop.value);
          break;
        case "LOCATION":
          currentEvent.location = unescapeIcsText(prop.value);
          break;
        case "URL":
          currentEvent.url = prop.value.trim();
          break;
        case "STATUS":
          currentEvent.status = prop.value.trim();
          break;
        case "DTSTART":
          currentEvent.dtstart =
            parseIcsDateValue(prop.value, prop.params) ?? undefined;
          break;
        case "DTEND":
          currentEvent.dtend =
            parseIcsDateValue(prop.value, prop.params) ?? undefined;
          break;
        case "RRULE":
          currentEvent.rrule = prop.value.trim();
          break;
        case "EXDATE":
          for (const item of prop.value.split(",")) {
            const parsed = parseIcsDateValue(item, prop.params);
            if (parsed) currentEvent.exdates.add(parsed.date);
          }
          break;
      }
    } else if (componentType === "VTODO" && currentTodo) {
      switch (prop.name) {
        case "UID":
          currentTodo.uid = prop.value.trim();
          break;
        case "SUMMARY":
          currentTodo.summary = unescapeIcsText(prop.value);
          break;
        case "DESCRIPTION":
          currentTodo.description = unescapeIcsText(prop.value);
          break;
        case "STATUS":
          currentTodo.status = prop.value.trim();
          break;
        case "PRIORITY":
          currentTodo.priorityNum = parseInt(prop.value.trim(), 10) || 0;
          break;
        case "PERCENT-COMPLETE":
          currentTodo.percentComplete = parseInt(prop.value.trim(), 10) || 0;
          break;
        case "DUE":
          currentTodo.due =
            parseIcsDateValue(prop.value, prop.params) ?? undefined;
          break;
        case "DTSTART":
          currentTodo.dtstart =
            parseIcsDateValue(prop.value, prop.params) ?? undefined;
          break;
        case "COMPLETED":
          currentTodo.completed =
            parseIcsDateValue(prop.value, prop.params) ?? undefined;
          break;
        case "CATEGORIES":
          for (const cat of prop.value.split(",")) {
            const clean = unescapeIcsText(cat).replace(/\s+/g, "-");
            if (clean && !currentTodo.categories.includes(clean)) {
              currentTodo.categories.push(clean);
            }
          }
          break;
      }
    }
  }

  return { events, todos };
}
