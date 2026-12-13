import {
  CalendarEvent,
  CalendarSourceConfig,
  HolidayCatalogItem,
  HolidayCategory,
  IndiaHolidaysSettings,
} from "../types";
import { parseIcsContent } from "./icsParser";

export const GOOGLE_INDIA_HOLIDAYS_ICS_URL =
  "https://calendar.google.com/calendar/ical/en.indian%23holiday%40group.v.calendar.google.com/public/basic.ics";

export const INDIA_HOLIDAYS_SOURCE: CalendarSourceConfig = {
  id: "google-india-holidays",
  name: "Holidays in India",
  kind: "url",
  provider: "india",
  location: GOOGLE_INDIA_HOLIDAYS_ICS_URL,
  color: "#ff9933",
  enabled: true,
};

export function classifyGoogleHoliday(
  description?: string
): HolidayCategory {
  const desc = (description ?? "").trim().toLowerCase();
  if (desc.startsWith("public holiday")) return "public";
  return "observance";
}

/**
 * Extracts a deduplicated catalog of all holiday/festival names from an ICS feed.
 */
export function buildIndiaHolidayCatalog(
  icsText: string
): HolidayCatalogItem[] {
  // Parse across a wide multi-year window to discover every holiday name
  const parsed = parseIcsContent(
    icsText,
    INDIA_HOLIDAYS_SOURCE,
    "2020-01-01",
    "2035-12-31"
  );

  const map = new Map<string, HolidayCatalogItem>();
  for (const ev of parsed.events) {
    const category = classifyGoogleHoliday(ev.description);
    const existing = map.get(ev.title);
    if (!existing) {
      map.set(ev.title, {
        name: ev.title,
        category,
        sampleDate: ev.startDate,
      });
    } else if (category === "public" && existing.category !== "public") {
      existing.category = "public";
    }
  }

  return Array.from(map.values()).sort((a, b) => {
    if (a.category !== b.category) {
      return a.category === "public" ? -1 : 1;
    }
    return a.name.localeCompare(b.name);
  });
}

/**
 * Filters parsed India holiday events according to the user's show/hide settings.
 */
export function filterIndiaHolidayEvents(
  events: CalendarEvent[],
  settings: IndiaHolidaysSettings
): CalendarEvent[] {
  if (!settings.enabled) return [];

  const hiddenSet = new Set(
    settings.hiddenHolidays.map((h) => h.trim().toLowerCase())
  );

  const result: CalendarEvent[] = [];
  for (const ev of events) {
    const category = classifyGoogleHoliday(ev.description);
    if (category === "public" && !settings.showPublicHolidays) continue;
    if (category === "observance" && !settings.showObservances) continue;
    if (hiddenSet.has(ev.title.trim().toLowerCase())) continue;

    result.push({
      ...ev,
      holidayCategory: category,
    });
  }
  return result;
}
