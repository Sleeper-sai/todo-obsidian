import { App, PluginSettingTab, Setting } from "obsidian";
import type TaskflowPlugin from "../main";
import { ProjectDisplayMode } from "../types";

export class TaskflowSettingTab extends PluginSettingTab {
  private plugin: TaskflowPlugin;

  constructor(app: App, plugin: TaskflowPlugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();

    containerEl.createEl("h2", { text: "Taskflow for Obsidian — Settings" });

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
      .setDesc("Choose whether projects open in List view or Kanban Board view by default.")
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
      .setDesc("Display completed tasks inside Inbox, Today, Labels, and Project views.")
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
      .setDesc("Ask for confirmation before removing a task from its Markdown file.")
      .addToggle((toggle) =>
        toggle
          .setValue(this.plugin.settings.confirmBeforeDelete)
          .onChange(async (value) => {
            this.plugin.settings.confirmBeforeDelete = value;
            await this.plugin.saveSettings();
          })
      );
  }
}
