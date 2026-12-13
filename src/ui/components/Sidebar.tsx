import React, { useState } from "react";
import {
  Calendar,
  CalendarDays,
  Check,
  Folder,
  Hash,
  Inbox,
  LayoutGrid,
  List,
  Plus,
  Search,
  Tag,
} from "lucide-react";
import { TaskStoreSnapshot } from "../../store/taskStore";
import {
  CalendarEvent,
  CalendarTodo,
  ProjectDisplayMode,
  ViewType,
} from "../../types";
import { MiniCalendar } from "./MiniCalendar";

interface SidebarProps {
  snapshot: TaskStoreSnapshot;
  calendarEvents?: CalendarEvent[];
  calendarTodos?: CalendarTodo[];
  calendarCount?: number;
  selectedDate: string | null;
  weekStartsOnMonday: boolean;
  activeView: ViewType;
  searchQuery: string;
  inboxFile?: string;
  isDraggingTask?: boolean;
  onSearchChange: (q: string) => void;
  onSelectDate: (dateStr: string | null) => void;
  onSelectView: (view: ViewType) => void;
  onOpenQuickAdd: () => void;
  onCreateProject: (name: string, mode: ProjectDisplayMode) => Promise<void>;
  onDropTaskToFile?: (targetFilePath: string) => Promise<void>;
}

export const Sidebar: React.FC<SidebarProps> = ({
  snapshot,
  calendarEvents = [],
  calendarTodos = [],
  calendarCount = 0,
  selectedDate,
  weekStartsOnMonday,
  activeView,
  searchQuery,
  inboxFile = "Inbox.md",
  isDraggingTask = false,
  onSearchChange,
  onSelectDate,
  onSelectView,
  onOpenQuickAdd,
  onCreateProject,
  onDropTaskToFile,
}) => {
  const [creatingProject, setCreatingProject] = useState(false);
  const [newProjectName, setNewProjectName] = useState("");
  const [newProjectMode, setNewProjectMode] =
    useState<ProjectDisplayMode>("list");
  const [dragOverFile, setDragOverFile] = useState<string | null>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newProjectName.trim();
    if (!trimmed) return;
    await onCreateProject(trimmed, newProjectMode);
    setNewProjectName("");
    setCreatingProject(false);
  };

  return (
    <aside className="tf-sidebar">
      <div className="tf-sidebar-top">
        <button
          className="tf-quick-add-btn"
          onClick={onOpenQuickAdd}
          type="button"
        >
          <span className="tf-quick-add-plus">
            <Plus size={15} />
          </span>
          <span>Add task</span>
        </button>

        <div className="tf-search-box">
          <Search size={14} className="tf-search-icon" />
          <input
            type="text"
            className="tf-search-input"
            placeholder="Search tasks..."
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
          />
        </div>
      </div>

      <nav className="tf-nav-group">
        <button
          type="button"
          className={`tf-nav-item ${
            activeView.kind === "inbox" ? "is-active" : ""
          } ${dragOverFile === inboxFile ? "is-drop-target" : ""}`}
          onClick={() => onSelectView({ kind: "inbox" })}
          onDragOver={(e) => {
            if (!isDraggingTask || !onDropTaskToFile) return;
            e.preventDefault();
            if (dragOverFile !== inboxFile) setDragOverFile(inboxFile);
          }}
          onDragLeave={() => {
            if (dragOverFile === inboxFile) setDragOverFile(null);
          }}
          onDrop={(e) => {
            if (!isDraggingTask || !onDropTaskToFile) return;
            e.preventDefault();
            setDragOverFile(null);
            void onDropTaskToFile(inboxFile);
          }}
        >
          <Inbox size={16} className="tf-nav-icon is-inbox" />
          <span className="tf-nav-label">Inbox</span>
          {snapshot.inboxCount > 0 && (
            <span className="tf-nav-count">{snapshot.inboxCount}</span>
          )}
        </button>

        <button
          type="button"
          className={`tf-nav-item ${activeView.kind === "today" ? "is-active" : ""}`}
          onClick={() => onSelectView({ kind: "today" })}
        >
          <Calendar size={16} className="tf-nav-icon is-today" />
          <span className="tf-nav-label">Today</span>
          {snapshot.todayCount > 0 && (
            <span
              className={`tf-nav-count ${
                snapshot.overdueCount > 0 ? "is-overdue" : ""
              }`}
            >
              {snapshot.todayCount}
            </span>
          )}
        </button>

        <button
          type="button"
          className={`tf-nav-item ${activeView.kind === "upcoming" ? "is-active" : ""}`}
          onClick={() => onSelectView({ kind: "upcoming" })}
        >
          <CalendarDays size={16} className="tf-nav-icon is-upcoming" />
          <span className="tf-nav-label">Upcoming</span>
        </button>

        <button
          type="button"
          className={`tf-nav-item ${activeView.kind === "calendar" ? "is-active" : ""}`}
          onClick={() => onSelectView({ kind: "calendar" })}
        >
          <Calendar size={16} className="tf-nav-icon is-inbox" />
          <span className="tf-nav-label">Calendar</span>
          {calendarCount > 0 && (
            <span className="tf-nav-count">{calendarCount}</span>
          )}
        </button>

        <button
          type="button"
          className={`tf-nav-item ${activeView.kind === "filters" ? "is-active" : ""}`}
          onClick={() => onSelectView({ kind: "filters" })}
        >
          <Tag size={16} className="tf-nav-icon is-filters" />
          <span className="tf-nav-label">Filters &amp; Labels</span>
        </button>
      </nav>

      <div className="tf-sidebar-section">
        <div className="tf-sidebar-section-header">
          <span>Projects</span>
          <button
            type="button"
            className="tf-icon-btn"
            title="New Project"
            onClick={() => setCreatingProject((v) => !v)}
          >
            <Plus size={14} />
          </button>
        </div>

        {creatingProject && (
          <form className="tf-new-project-form" onSubmit={(e) => void handleCreate(e)}>
            <input
              type="text"
              className="tf-new-project-input"
              placeholder="Project name..."
              value={newProjectName}
              onChange={(e) => setNewProjectName(e.target.value)}
              autoFocus
            />
            <div className="tf-new-project-actions">
              <div className="tf-mode-pills">
                <button
                  type="button"
                  className={`tf-mode-pill ${newProjectMode === "list" ? "is-selected" : ""}`}
                  onClick={() => setNewProjectMode("list")}
                  title="List view"
                >
                  <List size={12} /> List
                </button>
                <button
                  type="button"
                  className={`tf-mode-pill ${newProjectMode === "board" ? "is-selected" : ""}`}
                  onClick={() => setNewProjectMode("board")}
                  title="Kanban Board view"
                >
                  <LayoutGrid size={12} /> Board
                </button>
              </div>
              <button type="submit" className="tf-mini-confirm" title="Create project">
                <Check size={13} />
              </button>
            </div>
          </form>
        )}

        <div className="tf-nav-group">
          {snapshot.projects.length === 0 ? (
            <div className="tf-sidebar-empty">No projects yet</div>
          ) : (
            snapshot.projects.map((proj) => {
              const isActive =
                activeView.kind === "project" &&
                activeView.filePath === proj.filePath;
              const isDropTarget = dragOverFile === proj.filePath;
              return (
                <button
                  key={proj.filePath}
                  type="button"
                  className={`tf-nav-item ${isActive ? "is-active" : ""} ${
                    isDropTarget ? "is-drop-target" : ""
                  }`}
                  onClick={() =>
                    onSelectView({ kind: "project", filePath: proj.filePath })
                  }
                  onDragOver={(e) => {
                    if (!isDraggingTask || !onDropTaskToFile) return;
                    e.preventDefault();
                    if (dragOverFile !== proj.filePath) {
                      setDragOverFile(proj.filePath);
                    }
                  }}
                  onDragLeave={() => {
                    if (dragOverFile === proj.filePath) setDragOverFile(null);
                  }}
                  onDrop={(e) => {
                    if (!isDraggingTask || !onDropTaskToFile) return;
                    e.preventDefault();
                    setDragOverFile(null);
                    void onDropTaskToFile(proj.filePath);
                  }}
                >
                  {proj.defaultDisplayMode === "board" ? (
                    <LayoutGrid size={15} className="tf-nav-icon is-project" />
                  ) : (
                    <Folder size={15} className="tf-nav-icon is-project" />
                  )}
                  <span className="tf-nav-label">{proj.name}</span>
                  {proj.totalOpenCount > 0 && (
                    <span className="tf-nav-count">{proj.totalOpenCount}</span>
                  )}
                </button>
              );
            })
          )}
        </div>
      </div>

      {snapshot.labels.length > 0 && (
        <div className="tf-sidebar-section">
          <div className="tf-sidebar-section-header">
            <span>Labels</span>
          </div>
          <div className="tf-nav-group">
            {snapshot.labels.map((lbl) => {
              const isActive =
                activeView.kind === "label" && activeView.label === lbl.name;
              return (
                <button
                  key={lbl.name}
                  type="button"
                  className={`tf-nav-item ${isActive ? "is-active" : ""}`}
                  onClick={() =>
                    onSelectView({ kind: "label", label: lbl.name })
                  }
                >
                  <Hash size={15} className="tf-nav-icon is-label" />
                  <span className="tf-nav-label">{lbl.name}</span>
                  <span className="tf-nav-count">{lbl.openCount}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="tf-sidebar-spacer" />

      <MiniCalendar
        tasks={snapshot.tasks}
        calendarEvents={calendarEvents}
        calendarTodos={calendarTodos}
        selectedDate={selectedDate}
        weekStartsOnMonday={weekStartsOnMonday}
        onSelectDate={onSelectDate}
      />
    </aside>
  );
};
