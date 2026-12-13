import { App, Notice, PluginSettingTab, Setting } from "obsidian";
import type TaskflowPlugin from "../main";
import {
  CalendarProviderLabel,
  CalendarSourceKind,
  ProjectDisplayMode,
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
      .setDesc("Automatically read configured calendar sources when Obsidian opens.")
      .addToggle((toggle) =>
        toggle
          .setValue(this.plugin.settings.calendar.autoSyncOnStartup)
          .onChange(async (val) => {
            this.plugin.settings.calendar.autoSyncOnStartup = val;
            await this.plugin.saveSettings();
          })
      );
  }
}
