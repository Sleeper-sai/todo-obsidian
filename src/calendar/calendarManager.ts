import {
  App,
  Notice,
  Platform,
  TFile,
  TFolder,
  normalizePath,
  requestUrl,
} from "obsidian";
import { addDays, getTodayStr } from "../core/dateUtils";
import { TaskStore } from "../store/taskStore";
import {
  CalendarEvent,
  CalendarProviderLabel,
  CalendarSourceConfig,
  CalendarSourceKind,
  CalendarTodo,
  TaskflowSettings,
} from "../types";
import { parseIcsContent } from "./icsParser";
import {
  buildIndiaHolidayCatalog,
  filterIndiaHolidayEvents,
  GOOGLE_INDIA_HOLIDAYS_ICS_URL,
  INDIA_HOLIDAYS_SOURCE,
} from "./indiaHolidays";

export interface CalendarSnapshot {
  events: CalendarEvent[];
  todos: CalendarTodo[];
  isSyncing: boolean;
  lastSyncedAt: number | null;
  lastError: string | null;
  activeSourceCount: number;
}

type CalendarListener = (snapshot: CalendarSnapshot) => void;

const PROVIDER_COLORS: Record<CalendarProviderLabel, string> = {
  google: "#4285f4",
  microsoft: "#0078d4",
  local: "#8b5cf6",
  india: "#ff9933",
};

function normalizeCalendarUrl(rawUrl: string): string {
  let cleaned = rawUrl.trim().replace(/^webcals?:\/\//i, "https://");
  // Convert Outlook published HTML link (/calendar.html) -> .ics feed
  if (/outlook\.(live|office|office365)\.com\/.*\/calendar\.html$/i.test(cleaned)) {
    cleaned = cleaned.replace(/\.html$/i, ".ics");
  }
  return cleaned;
}

export class CalendarManager {
  private app: App;
  private getSettings: () => TaskflowSettings;
  private saveSettings: () => Promise<void>;
  private store: TaskStore;
  private listeners = new Set<CalendarListener>();

  private customEvents: CalendarEvent[] = [];
  private rawIndiaEvents: CalendarEvent[] = [];

  private snapshot: CalendarSnapshot = {
    events: [],
    todos: [],
    isSyncing: false,
    lastSyncedAt: null,
    lastError: null,
    activeSourceCount: 0,
  };

  constructor(
    app: App,
    getSettings: () => TaskflowSettings,
    saveSettings: () => Promise<void>,
    store: TaskStore
  ) {
    this.app = app;
    this.getSettings = getSettings;
    this.saveSettings = saveSettings;
    this.store = store;
    this.refreshSourceCount();
  }

  subscribe(listener: CalendarListener): () => void {
    this.listeners.add(listener);
    listener(this.snapshot);
    return () => {
      this.listeners.delete(listener);
    };
  }

  getSnapshot(): CalendarSnapshot {
    return this.snapshot;
  }

  private getActiveSourceCount(): number {
    const cal = this.getSettings().calendar;
    const customCount = cal.sources.filter((s) => s.enabled).length;
    return customCount + (cal.indiaHolidays.enabled ? 1 : 0);
  }

  refreshSourceCount(): void {
    this.snapshot = {
      ...this.snapshot,
      activeSourceCount: this.getActiveSourceCount(),
    };
    this.emit();
  }

  private emit(): void {
    for (const l of this.listeners) {
      l(this.snapshot);
    }
  }

  private rebuildCombinedEvents(): void {
    const indiaSettings = this.getSettings().calendar.indiaHolidays;
    const filteredIndia = filterIndiaHolidayEvents(
      this.rawIndiaEvents,
      indiaSettings
    );
    const combined = [...this.customEvents, ...filteredIndia].sort(
      (a, b) =>
        a.startDate.localeCompare(b.startDate) ||
        (a.startTime ?? "").localeCompare(b.startTime ?? "") ||
        a.title.localeCompare(b.title)
    );
    this.snapshot = {
      ...this.snapshot,
      events: combined,
      activeSourceCount: this.getActiveSourceCount(),
    };
    this.emit();
  }

  reapplyIndiaFilters(): void {
    this.rebuildCombinedEvents();
  }

  async addSource(params: {
    name: string;
    kind: CalendarSourceKind;
    provider: CalendarProviderLabel;
    location: string;
  }): Promise<CalendarSourceConfig> {
    const cleanLocation =
      params.kind === "url"
        ? normalizeCalendarUrl(params.location)
        : params.kind === "vault_path"
          ? normalizePath(params.location.trim())
          : params.location.trim();

    const defaultName =
      params.provider === "google"
        ? "Google Calendar"
        : params.provider === "microsoft"
          ? "Outlook Calendar"
          : params.provider === "india"
            ? "Holidays in India"
            : "Local Calendar";

    const source: CalendarSourceConfig = {
      id: `src-${Date.now().toString(36)}`,
      name: params.name.trim() || defaultName,
      kind: params.kind,
      provider: params.provider,
      location: cleanLocation,
      color: PROVIDER_COLORS[params.provider],
      enabled: true,
    };

    this.getSettings().calendar.sources.push(source);
    await this.saveSettings();
    this.refreshSourceCount();
    await this.syncAll();
    return source;
  }

  async removeSource(sourceId: string): Promise<void> {
    const cal = this.getSettings().calendar;
    cal.sources = cal.sources.filter((s) => s.id !== sourceId);
    await this.saveSettings();
    this.refreshSourceCount();
    await this.syncAll();
  }

  private async readSourceIcsTexts(
    source: CalendarSourceConfig
  ): Promise<string[]> {
    if (source.kind === "url") {
      const resp = await requestUrl({
        url: source.location,
        method: "GET",
        throw: false,
      });
      if (resp.status === 401 || resp.status === 403) {
        throw new Error(
          `HTTP ${resp.status} (URL requires login — use Google 'Secret address in iCal format' or Outlook 'Publish a calendar' ICS link)`
        );
      }
      if (resp.status < 200 || resp.status >= 300) {
        throw new Error(`HTTP ${resp.status}`);
      }
      return [resp.text];
    }

    if (source.kind === "vault_path") {
      const target = this.app.vault.getAbstractFileByPath(
        normalizePath(source.location)
      );
      if (!target) {
        throw new Error(`Vault path not found: ${source.location}`);
      }
      if (target instanceof TFile) {
        return [await this.app.vault.cachedRead(target)];
      }
      if (target instanceof TFolder) {
        const files: TFile[] = [];
        const walk = (folder: TFolder) => {
          for (const child of folder.children) {
            if (child instanceof TFile && child.extension === "ics") {
              files.push(child);
            } else if (child instanceof TFolder) {
              walk(child);
            }
          }
        };
        walk(target);
        return await Promise.all(
          files.map((f) => this.app.vault.cachedRead(f))
        );
      }
      return [];
    }

    if (!Platform.isDesktopApp) {
      throw new Error("Local filesystem paths are only supported on Desktop.");
    }
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const fs = require("fs") as typeof import("fs");
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const path = require("path") as typeof import("path");

    const stat = await fs.promises.stat(source.location);
    if (stat.isFile()) {
      const text = await fs.promises.readFile(source.location, "utf8");
      return [text];
    }

    if (stat.isDirectory()) {
      const icsFiles: string[] = [];
      const walkDir = async (dir: string, depth: number) => {
        if (depth > 3) return;
        const entries = await fs.promises.readdir(dir, {
          withFileTypes: true,
        });
        for (const entry of entries) {
          const full = path.join(dir, entry.name);
          if (entry.isFile() && entry.name.toLowerCase().endsWith(".ics")) {
            icsFiles.push(full);
          } else if (entry.isDirectory()) {
            await walkDir(full, depth + 1);
          }
        }
      };
      await walkDir(source.location, 0);
      return await Promise.all(
        icsFiles.map((f) => fs.promises.readFile(f, "utf8"))
      );
    }

    return [];
  }

  async syncAll(): Promise<void> {
    const calSettings = this.getSettings().calendar;
    const enabledSources = calSettings.sources.filter((s) => s.enabled);
    const indiaEnabled = calSettings.indiaHolidays.enabled;

    if (enabledSources.length === 0 && !indiaEnabled) {
      this.customEvents = [];
      this.rawIndiaEvents = [];
      this.snapshot = {
        ...this.snapshot,
        events: [],
        todos: [],
        isSyncing: false,
        lastError: null,
        activeSourceCount: 0,
      };
      this.emit();
      return;
    }

    this.snapshot = { ...this.snapshot, isSyncing: true, lastError: null };
    this.emit();

    const today = getTodayStr();
    const rangeStartDate = addDays(today, -7);
    const rangeEndDate = addDays(today, 30);
    const holidayRangeEndDate = addDays(today, 365);

    const nextCustomEvents: CalendarEvent[] = [];
    const nextTodos: CalendarTodo[] = [];
    const nextRawIndiaEvents: CalendarEvent[] = [];
    const errors: string[] = [];

    for (const source of enabledSources) {
      try {
        const texts = await this.readSourceIcsTexts(source);
        for (const text of texts) {
          const parsed = parseIcsContent(
            text,
            source,
            rangeStartDate,
            rangeEndDate
          );
          nextCustomEvents.push(...parsed.events);
          nextTodos.push(...parsed.todos);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        errors.push(`${source.name}: ${msg}`);
      }
    }

    if (indiaEnabled) {
      try {
        const resp = await requestUrl({
          url: GOOGLE_INDIA_HOLIDAYS_ICS_URL,
          method: "GET",
          throw: false,
        });
        if (resp.status < 200 || resp.status >= 300) {
          errors.push(`Holidays in India: HTTP ${resp.status}`);
        } else {
          const parsed = parseIcsContent(
            resp.text,
            INDIA_HOLIDAYS_SOURCE,
            rangeStartDate,
            holidayRangeEndDate
          );
          nextRawIndiaEvents.push(...parsed.events);

          const catalog = buildIndiaHolidayCatalog(resp.text);
          if (catalog.length > 0) {
            calSettings.indiaHolidays.catalog = catalog;
            await this.saveSettings();
          }
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        errors.push(`Holidays in India: ${msg}`);
      }
    }

    nextTodos.sort((a, b) => {
      if (a.completed !== b.completed) return a.completed ? 1 : -1;
      if (a.dueDate && b.dueDate && a.dueDate !== b.dueDate) {
        return a.dueDate.localeCompare(b.dueDate);
      }
      if (a.dueDate && !b.dueDate) return -1;
      if (!a.dueDate && b.dueDate) return 1;
      return a.priority - b.priority || a.title.localeCompare(b.title);
    });

    this.customEvents = nextCustomEvents;
    this.rawIndiaEvents = nextRawIndiaEvents;

    this.snapshot = {
      ...this.snapshot,
      todos: nextTodos,
      isSyncing: false,
      lastSyncedAt: Date.now(),
      lastError: errors.length > 0 ? errors.join(" | ") : null,
    };
    this.rebuildCombinedEvents();
  }

  isVaultIcsSource(filePath: string): boolean {
    const normalized = normalizePath(filePath);
    return this.getSettings().calendar.sources.some((s) => {
      if (!s.enabled || s.kind !== "vault_path") return false;
      const loc = normalizePath(s.location);
      return normalized === loc || normalized.startsWith(loc + "/");
    });
  }

  async importEventAsTask(
    event: CalendarEvent,
    filePath?: string | null
  ): Promise<void> {
    const targetPath = filePath ?? this.getSettings().inboxPath;
    const tag =
      event.provider === "local"
        ? "calendar"
        : event.provider === "india"
          ? "holiday"
          : event.provider;
    await this.store.addTask({
      title: event.title,
      dueDate: event.startDate,
      dueTime: event.startTime,
      priority: 4,
      labels: [tag],
      filePath: targetPath,
    });

    this.getSettings().calendar.importedUids[event.uid] = targetPath;
    await this.saveSettings();
    this.emit();
    new Notice(`Imported event "${event.title}" into ${targetPath}`);
  }

  async importTodoAsTask(
    todo: CalendarTodo,
    filePath?: string | null
  ): Promise<void> {
    const targetPath = filePath ?? this.getSettings().inboxPath;
    await this.store.addTask({
      title: todo.title,
      dueDate: todo.dueDate,
      dueTime: todo.dueTime,
      priority: todo.priority,
      labels: todo.labels.length > 0 ? todo.labels : ["calendar"],
      filePath: targetPath,
    });

    this.getSettings().calendar.importedUids[todo.uid] = targetPath;
    await this.saveSettings();
    this.emit();
    new Notice(`Imported task "${todo.title}" into ${targetPath}`);
  }
}
