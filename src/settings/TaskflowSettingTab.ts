import { App, Notice, PluginSettingTab, Setting } from "obsidian";
import type TaskflowPlugin from "../main";
import {
  CalendarProviderLabel,
  CalendarSourceKind,
  DEFAULT_SHORTCUTS,
  Priority,
  ProjectDisplayMode,
  ShortcutBindings,
  SubtaskAutoCompleteBehavior,
  ThemeAccent,
  TimeFormat,
} from "../types";

export class TaskflowSettingTab extends PluginSettingTab {
  private plugin: TaskflowPlugin;

  constructor(app: App, plugin: TaskflowPlugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();
    containerEl.addClass("taskflow-settings");

    new Setting(containerEl).setName("TodoFlow").setHeading();

    new Setting(containerEl)
      .setName("Inbox file path")
      .setDesc(
        "Markdown note used as your default Inbox for tasks added without a project."
      )
      .addText((text) =>
        text
          .setPlaceholder("Inbox.md")
          .setValue(this.plugin.settings.inboxPath)
          .onChange(async (value) => {
            this.plugin.settings.inboxPath = value.trim() || "Inbox.md";
            await this.plugin.saveSettings();
            this.plugin.store.refreshFromSettings();
          })
      );

    new Setting(containerEl)
      .setName("Projects folder")
      .setDesc(
        "Folder where newly created Project notes live. Notes in this folder appear in your sidebar even when empty."
      )
      .addText((text) =>
        text
          .setPlaceholder("Projects")
          .setValue(this.plugin.settings.projectsFolder)
          .onChange(async (value) => {
            this.plugin.settings.projectsFolder = value.trim() || "Projects";
            await this.plugin.saveSettings();
            this.plugin.store.refreshFromSettings();
          })
      );

    new Setting(containerEl)
      .setName("Excluded folders")
      .setDesc(
        "Comma-separated list of folders to exclude from task scanning (e.g. Templates, Archive)."
      )
      .addText((text) =>
        text
          .setPlaceholder("Templates, Archive")
          .setValue(this.plugin.settings.excludedFolders.join(", "))
          .onChange(async (value) => {
            this.plugin.settings.excludedFolders = value
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean);
            await this.plugin.saveSettings();
            this.plugin.store.refreshFromSettings();
          })
      );

    new Setting(containerEl)
      .setName("Default project display mode")
      .setDesc(
        "Choose whether projects open in List view or Kanban Board view by default."
      )
      .addDropdown((dropdown) =>
        dropdown
          .addOption("list", "List view")
          .addOption("board", "Kanban Board view")
          .setValue(this.plugin.settings.defaultProjectView)
          .onChange(async (value) => {
            this.plugin.settings.defaultProjectView = value as ProjectDisplayMode;
            await this.plugin.saveSettings();
            this.plugin.store.refreshFromSettings();
          })
      );

    new Setting(containerEl)
      .setName("Show completed tasks")
      .setDesc(
        "Display completed tasks inside Inbox, Today, Labels, and Project views."
      )
      .addToggle((toggle) =>
        toggle
          .setValue(this.plugin.settings.showCompletedInViews)
          .onChange(async (value) => {
            this.plugin.settings.showCompletedInViews = value;
            await this.plugin.saveSettings();
            this.plugin.store.refreshFromSettings();
          })
      );

    new Setting(containerEl)
      .setName("Confirm before deleting tasks")
      .setDesc(
        "Ask for confirmation before removing a task from its Markdown file."
      )
      .addToggle((toggle) =>
        toggle
          .setValue(this.plugin.settings.confirmBeforeDelete)
          .onChange(async (value) => {
            this.plugin.settings.confirmBeforeDelete = value;
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName("Templates folder")
      .setDesc(
        "Vault folder scanned for Markdown task and project templates."
      )
      .addText((text) =>
        text
          .setPlaceholder("Templates/TodoFlow")
          .setValue(this.plugin.settings.templatesFolder)
          .onChange(async (value) => {
            this.plugin.settings.templatesFolder =
              value.trim() || "Templates/TodoFlow";
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl).setName("Dates, Defaults & Theme").setHeading();

    new Setting(containerEl)
      .setName("Week starts on Monday")
      .setDesc("Use Monday instead of Sunday as the first day of the week.")
      .addToggle((toggle) =>
        toggle
          .setValue(this.plugin.settings.weekStartsOnMonday)
          .onChange(async (value) => {
            this.plugin.settings.weekStartsOnMonday = value;
            await this.plugin.saveSettings();
            this.plugin.store.refreshFromSettings();
          })
      );

    new Setting(containerEl)
      .setName("Time format")
      .setDesc("Display task times in 24-hour or 12-hour AM/PM format.")
      .addDropdown((dd) =>
        dd
          .addOption("24h", "24-hour (14:30)")
          .addOption("12h", "12-hour (2:30 PM)")
          .setValue(this.plugin.settings.timeFormat ?? "24h")
          .onChange(async (val) => {
            this.plugin.settings.timeFormat = val as TimeFormat;
            await this.plugin.saveSettings();
            this.plugin.store.refreshFromSettings();
          })
      );

    new Setting(containerEl)
      .setName("Default priority")
      .setDesc("Priority assigned when Quick Add does not specify p1–p4.")
      .addDropdown((dd) =>
        dd
          .addOption("4", "P4 (Normal)")
          .addOption("3", "P3 (Medium)")
          .addOption("2", "P2 (High)")
          .addOption("1", "P1 (Urgent)")
          .setValue(String(this.plugin.settings.defaultPriority ?? 4))
          .onChange(async (val) => {
            this.plugin.settings.defaultPriority = parseInt(val, 10) as Priority;
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName("Default reminder")
      .setDesc(
        "Optional default reminder applied when creating dated tasks without an explicit ! reminder (e.g. -30m or 09:00)."
      )
      .addText((text) =>
        text
          .setPlaceholder("-30m or 09:00")
          .setValue(this.plugin.settings.defaultReminder ?? "")
          .onChange(async (val) => {
            this.plugin.settings.defaultReminder = val.trim() || null;
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName("Smart date recognition in Quick Add")
      .setDesc(
        "Automatically parse natural-language dates, times, and recurrence phrases while typing."
      )
      .addToggle((toggle) =>
        toggle
          .setValue(this.plugin.settings.smartDateRecognition ?? true)
          .onChange(async (value) => {
            this.plugin.settings.smartDateRecognition = value;
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName("Sub-task completion behavior")
      .setDesc(
        "What happens when completing a parent task that still has uncompleted subtasks."
      )
      .addDropdown((dd) =>
        dd
          .addOption("ask", "Ask every time")
          .addOption("complete-all", "Always complete subtasks too")
          .addOption("parent-only", "Complete parent task only")
          .setValue(this.plugin.settings.subtaskAutoComplete ?? "ask")
          .onChange(async (val) => {
            this.plugin.settings.subtaskAutoComplete =
              val as SubtaskAutoCompleteBehavior;
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName("Theme accent")
      .setDesc("Accent palette used inside TodoFlow views.")
      .addDropdown((dd) =>
        dd
          .addOption("todoist", "Todoist Red (#dc4c3e)")
          .addOption("obsidian", "Obsidian Vault Accent")
          .addOption("blue", "Ocean Blue (#246fe0)")
          .addOption("green", "Forest Green (#058527)")
          .addOption("purple", "Royal Purple (#692ec2)")
          .setValue(this.plugin.settings.themeAccent ?? "todoist")
          .onChange(async (val) => {
            this.plugin.settings.themeAccent = val as ThemeAccent;
            await this.plugin.saveSettings();
            this.plugin.store.refreshFromSettings();
          })
      );

    new Setting(containerEl).setName("Productivity Goals").setHeading();

    new Setting(containerEl)
      .setName("Daily task goal")
      .setDesc("Target completed tasks per day for streaks and Karma.")
      .addText((text) =>
        text
          .setValue(String(this.plugin.settings.dailyGoal ?? 5))
          .onChange(async (val) => {
            const n = parseInt(val, 10);
            if (Number.isFinite(n) && n >= 1) {
              this.plugin.settings.dailyGoal = n;
              await this.plugin.saveSettings();
            }
          })
      );

    new Setting(containerEl)
      .setName("Weekly task goal")
      .setDesc("Target completed tasks per week.")
      .addText((text) =>
        text
          .setValue(String(this.plugin.settings.weeklyGoal ?? 25))
          .onChange(async (val) => {
            const n = parseInt(val, 10);
            if (Number.isFinite(n) && n >= 1) {
              this.plugin.settings.weeklyGoal = n;
              await this.plugin.saveSettings();
            }
          })
      );

    new Setting(containerEl).setName("Keyboard Shortcuts").setHeading();

    const shortcuts: ShortcutBindings = {
      ...DEFAULT_SHORTCUTS,
      ...(this.plugin.settings.shortcuts ?? {}),
    };
    const shortcutLabels: { key: keyof ShortcutBindings; name: string }[] = [
      { key: "quickAdd", name: "Open Quick Add modal" },
      { key: "addTask", name: "Focus inline Add Task" },
      { key: "nextTask", name: "Navigate next task" },
      { key: "prevTask", name: "Navigate previous task" },
      { key: "openDetail", name: "Open task details" },
      { key: "edit", name: "Edit focused task inline" },
      { key: "setToday", name: "Schedule focused task Today" },
      { key: "datePicker", name: "Open Date Picker on focused task" },
      { key: "toggleSelect", name: "Toggle select on focused task" },
      { key: "deleteTask", name: "Delete focused task" },
      { key: "cheatSheet", name: "Show keyboard shortcuts cheat-sheet" },
    ];

    for (const item of shortcutLabels) {
      new Setting(containerEl)
        .setName(item.name)
        .addText((text) =>
          text
            .setValue(shortcuts[item.key])
            .onChange(async (val) => {
              const cleaned = val.trim();
              if (!cleaned) return;
              this.plugin.settings.shortcuts = {
                ...DEFAULT_SHORTCUTS,
                ...(this.plugin.settings.shortcuts ?? {}),
                [item.key]: cleaned,
              };
              await this.plugin.saveSettings();
            })
        );
    }

    new Setting(containerEl)
      .setName("Reset keyboard shortcuts")
      .setDesc("Restore Todoist default single-key bindings.")
      .addButton((btn) =>
        btn.setButtonText("Reset defaults").onClick(async () => {
          this.plugin.settings.shortcuts = { ...DEFAULT_SHORTCUTS };
          await this.plugin.saveSettings();
          this.display();
        })
      );

    new Setting(containerEl)
      .setName("Google, Microsoft & Local Calendars")
      .setHeading();

    const guide = containerEl.createDiv({ cls: "tf-settings-guide" });
    guide.createEl("p", {
      text: "Pull calendar events (VEVENT) and calendar tasks (VTODO) with no Google Cloud or Microsoft Entra ID app registration:",
    });
    const list = guide.createEl("ul");
    list.createEl("li", {
      text: "Google Calendar: Settings → Integrate calendar → Secret address in iCal format (.ics URL).",
    });
    list.createEl("li", {
      text: "Microsoft Outlook: Settings → Calendar → Shared calendars → Publish a calendar → Copy ICS link.",
    });
    list.createEl("li", {
      text: "Local / Vault .ics: Point to a local .ics file, a local folder of .ics files, or a folder inside your vault.",
    });

    let newKind: CalendarSourceKind = "url";
    let newProvider: CalendarProviderLabel = "google";
    let newName = "";
    let newLocation = "";

    new Setting(containerEl)
      .setName("Calendar source type & provider badge")
      .setDesc("Choose an ICS URL (Google/Outlook) or a local/vault .ics path.")
      .addDropdown((dd) =>
        dd
          .addOption("url", "ICS URL (Google / Outlook / localhost)")
          .addOption("local_path", "Local file or folder (Desktop)")
          .addOption("vault_path", "Vault file or folder")
          .setValue(newKind)
          .onChange((val) => {
            newKind = val as CalendarSourceKind;
          })
      )
      .addDropdown((dd) =>
        dd
          .addOption("google", "Google")
          .addOption("microsoft", "Outlook")
          .addOption("local", "Local")
          .setValue(newProvider)
          .onChange((val) => {
            newProvider = val as CalendarProviderLabel;
          })
      );

    new Setting(containerEl)
      .setName("Add calendar source")
      .setDesc("Enter a display label and the .ics URL or file/folder path.")
      .addText((text) =>
        text.setPlaceholder("Label (e.g. Work)").onChange((val) => {
          newName = val;
        })
      )
      .addText((text) =>
        text
          .setPlaceholder("https://... .ics or C:\\Calendars\\ or Calendars/")
          .onChange((val) => {
            newLocation = val;
          })
      )
      .addButton((btn) =>
        btn
          .setButtonText("Add Source")
          .setCta()
          .onClick(async () => {
            if (!newLocation.trim()) {
              new Notice("Please enter an .ics URL or path.");
              return;
            }
            btn.setDisabled(true);
            btn.setButtonText("Loading...");
            try {
              await this.plugin.calendar.addSource({
                name: newName,
                kind: newKind,
                provider: newProvider,
                location: newLocation,
              });
              const snap = this.plugin.calendar.getSnapshot();
              if (snap.lastError) {
                new Notice(`Added with warning: ${snap.lastError}`);
              } else {
                new Notice(
                  `Loaded ${snap.events.length} events and ${snap.todos.length} calendar tasks.`
                );
              }
              this.display();
            } catch (err) {
              new Notice(
                `Failed to add source: ${
                  err instanceof Error ? err.message : String(err)
                }`
              );
              btn.setDisabled(false);
              btn.setButtonText("Add Source");
            }
          })
      );

    for (const src of this.plugin.settings.calendar.sources) {
      const kindLabel =
        src.kind === "local_path"
          ? "Local Path"
          : src.kind === "vault_path"
            ? "Vault Path"
            : "ICS URL";
      new Setting(containerEl)
        .setName(`${src.name} (${kindLabel} · ${src.provider})`)
        .setDesc(src.location)
        .addToggle((toggle) =>
          toggle.setValue(src.enabled).onChange(async (val) => {
            src.enabled = val;
            await this.plugin.saveSettings();
            this.plugin.calendar.refreshSourceCount();
            void this.plugin.calendar.syncAll();
          })
        )
        .addButton((btn) =>
          btn
            .setButtonText("Remove")
            .setWarning()
            .onClick(async () => {
              await this.plugin.calendar.removeSource(src.id);
              new Notice(`Removed ${src.name}`);
              this.display();
            })
        );
    }

    new Setting(containerEl)
      .setName("Show calendar tasks (VTODO) in Today & Upcoming")
      .setDesc(
        "Display tasks parsed from .ics calendars alongside your Obsidian tasks."
      )
      .addToggle((toggle) =>
        toggle
          .setValue(this.plugin.settings.calendar.showCalendarTasksInViews)
          .onChange(async (val) => {
            this.plugin.settings.calendar.showCalendarTasksInViews = val;
            await this.plugin.saveSettings();
          })
      );

      new Setting(containerEl)
        .setName("Refresh calendars on startup")
        .setDesc(
          "Automatically read configured calendar sources when Obsidian opens."
        )
        .addToggle((toggle) =>
          toggle
            .setValue(this.plugin.settings.calendar.autoSyncOnStartup)
            .onChange(async (val) => {
              this.plugin.settings.calendar.autoSyncOnStartup = val;
              await this.plugin.saveSettings();
            })
        );

    // ---------------- India Holidays & Festivals ----------------
    this.renderIndiaHolidaysSection(containerEl);
  }

  private renderIndiaHolidaysSection(containerEl: HTMLElement): void {
    const india = this.plugin.settings.calendar.indiaHolidays;

    new Setting(containerEl)
      .setName("India Holidays & Festivals (Google Public Calendar)")
      .setHeading();

    new Setting(containerEl)
      .setName("Enable India Holidays & Festivals")
      .setDesc(
        "Connects to Google Calendar's official public 'Holidays in India' feed with zero authentication."
      )
      .addToggle((toggle) =>
        toggle.setValue(india.enabled).onChange(async (val) => {
          india.enabled = val;
          await this.plugin.saveSettings();
          this.plugin.calendar.refreshSourceCount();
          if (val) {
            await this.plugin.calendar.syncAll();
            this.display();
          } else {
            this.plugin.calendar.reapplyIndiaFilters();
            this.display();
          }
        })
      )
      .addButton((btn) =>
        btn.setButtonText("Refresh list").onClick(async () => {
          btn.setDisabled(true);
          btn.setButtonText("Fetching...");
          await this.plugin.calendar.syncAll();
          const snap = this.plugin.calendar.getSnapshot();
          if (snap.lastError) {
            new Notice(`India Holidays warning: ${snap.lastError}`);
          } else {
            new Notice(
              `Loaded ${india.catalog.length} Indian holidays & festivals.`
            );
          }
          this.display();
        })
      );

    if (!india.enabled) return;

    new Setting(containerEl)
      .setName("Show Public Holidays")
      .setDesc(
        "Show national & gazetted holidays (Republic Day, Independence Day, Holi, Diwali, Eid, Good Friday, Christmas, etc.)."
      )
      .addToggle((toggle) =>
        toggle.setValue(india.showPublicHolidays).onChange(async (val) => {
          india.showPublicHolidays = val;
          await this.plugin.saveSettings();
          this.plugin.calendar.reapplyIndiaFilters();
        })
      );

    new Setting(containerEl)
      .setName("Show Observances & Regional Festivals")
      .setDesc(
        "Show cultural observances and regional festivals (Pongal, Ugadi, Raksha Bandhan, Ganesh Chaturthi, Onam, etc.)."
      )
      .addToggle((toggle) =>
        toggle.setValue(india.showObservances).onChange(async (val) => {
          india.showObservances = val;
          await this.plugin.saveSettings();
          this.plugin.calendar.reapplyIndiaFilters();
        })
      );

    if (india.catalog.length === 0) {
      const emptyNote = containerEl.createDiv({ cls: "tf-settings-guide" });
      emptyNote.createEl("p", {
        text: "Click 'Refresh list' above to load all Indian holidays and festivals so you can configure each one individually.",
      });
      return;
    }

    let searchTerm = "";
    const listContainer = containerEl.createDiv({ cls: "tf-holiday-list" });

    const renderCatalogRows = () => {
      listContainer.empty();
      const hiddenSet = new Set(
        india.hiddenHolidays.map((h) => h.toLowerCase())
      );
      const filtered = india.catalog.filter(
        (item) =>
          !searchTerm.trim() ||
          item.name.toLowerCase().includes(searchTerm.trim().toLowerCase())
      );

      if (filtered.length === 0) {
        const none = listContainer.createDiv({ cls: "tf-settings-guide" });
        none.setText("No matching holidays found.");
        return;
      }

      for (const item of filtered) {
        const isShown = !hiddenSet.has(item.name.toLowerCase());
        new Setting(listContainer)
          .setName(item.name)
          .setDesc(
            item.category === "public"
              ? "Public Holiday"
              : "Festival / Observance"
          )
          .addToggle((toggle) =>
            toggle.setValue(isShown).onChange(async (val) => {
              const lower = item.name.toLowerCase();
              india.hiddenHolidays = india.hiddenHolidays.filter(
                (h) => h.toLowerCase() !== lower
              );
              if (!val) {
                india.hiddenHolidays.push(item.name);
              }
              await this.plugin.saveSettings();
              this.plugin.calendar.reapplyIndiaFilters();
            })
          );
      }
    };

    new Setting(containerEl)
      .setName(`Configure individual holidays (${india.catalog.length})`)
      .setDesc("Toggle individual holidays or festivals shown vs hidden.")
      .addText((text) =>
        text.setPlaceholder("Filter holidays...").onChange((val) => {
          searchTerm = val;
          renderCatalogRows();
        })
      )
      .addButton((btn) =>
        btn.setButtonText("Show all").onClick(async () => {
          india.hiddenHolidays = [];
          await this.plugin.saveSettings();
          this.plugin.calendar.reapplyIndiaFilters();
          renderCatalogRows();
        })
      )
      .addButton((btn) =>
        btn.setButtonText("Hide all observances").onClick(async () => {
          const obsNames = india.catalog
            .filter((c) => c.category === "observance")
            .map((c) => c.name);
          const merged = new Set([
            ...india.hiddenHolidays,
            ...obsNames,
          ]);
          india.hiddenHolidays = Array.from(merged);
          await this.plugin.saveSettings();
          this.plugin.calendar.reapplyIndiaFilters();
          renderCatalogRows();
        })
      );

    containerEl.appendChild(listContainer);
    renderCatalogRows();
  }
}
