import { ItemView, WorkspaceLeaf } from "obsidian";
import React from "react";
import { createRoot, Root } from "react-dom/client";
import type TaskflowPlugin from "../main";
import { TaskflowApp } from "../ui/TaskflowApp";
import { ViewType } from "../types";

export const TASKFLOW_VIEW_TYPE = "taskflow-main-view";

export class TaskflowItemView extends ItemView {
  private plugin: TaskflowPlugin;
  private root: Root | null = null;
  private initialView: ViewType;
  private keyDownHandler: ((e: KeyboardEvent) => void) | null = null;

  constructor(
    leaf: WorkspaceLeaf,
    plugin: TaskflowPlugin,
    initialView: ViewType = { kind: "today" }
  ) {
    super(leaf);
    this.plugin = plugin;
    this.initialView = initialView;
  }

  getViewType(): string {
    return TASKFLOW_VIEW_TYPE;
  }

  getDisplayText(): string {
    return "TodoFlow";
  }

  getIcon(): string {
    return "check-square";
  }

  setActiveView(view: ViewType): void {
    this.initialView = view;
    this.render();
  }

  async onOpen(): Promise<void> {
    this.registerDomEvent(window, "keydown", (e: KeyboardEvent) => {
      this.keyDownHandler?.(e);
    });
    this.render();
  }

  private render(): void {
    const container = this.containerEl.children[1] as HTMLElement | undefined;
    if (!container) return;

    if (!this.root) {
      container.empty();
      container.addClass("taskflow-view-container");
      this.root = createRoot(container);
    }

    this.root.render(
      React.createElement(TaskflowApp, {
        plugin: this.plugin,
        initialView: this.initialView,
        registerKeyHandler: (fn: ((e: KeyboardEvent) => void) | null) => {
          this.keyDownHandler = fn;
        },
      })
    );
  }

  async onClose(): Promise<void> {
    this.keyDownHandler = null;
    if (this.root) {
      this.root.unmount();
      this.root = null;
    }
  }
}
