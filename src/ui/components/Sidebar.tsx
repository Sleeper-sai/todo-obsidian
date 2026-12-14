import React, { useMemo, useState } from "react";
import {
  Archive,
  Award,
  Calendar,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronRight,
  Edit3,
  Filter,
  Folder,
  Hash,
  History,
  Inbox,
  Keyboard,
  LayoutGrid,
  LayoutTemplate,
  List,
  MoreHorizontal,
  Plus,
  Search,
  Settings,
  Star,
  Tag,
} from "lucide-react";
import { getTodayStr } from "../../core/dateUtils";
import { evaluateFilterNode, validateFilterQuery } from "../../core/filterQuery";
import { TaskStoreSnapshot } from "../../store/taskStore";
import {
  CalendarEvent,
  CalendarTodo,
  ProjectDisplayMode,
  ProjectInfo,
  SavedFilter,
  ViewType,
} from "../../types";
import { MiniCalendar } from "./MiniCalendar";
import { IconButton } from "./primitives";

export type SidebarSectionKey = "favorites" | "filters" | "projects" | "labels";

interface SidebarProps {
  snapshot: TaskStoreSnapshot;
  savedFilters: SavedFilter[];
  projectsFolder: string;
  labelColors?: Record<string, string>;
  dailyGoal?: number;
  completedTodayCount?: number;
  calendarEvents?: CalendarEvent[];
  calendarTodos?: CalendarTodo[];
  calendarCount?: number;
  selectedDate: string | null;
  weekStartsOnMonday: boolean;
  activeView: ViewType;
  collapsedSections: string[];
  inboxFile?: string;
  isDraggingTask?: boolean;
  onToggleSection: (sectionKey: SidebarSectionKey) => void;
  onSelectDate: (dateStr: string | null) => void;
  onSelectView: (view: ViewType) => void;
  onOpenQuickAdd: () => void;
  onOpenCommandSearch: () => void;
  onOpenShortcuts: () => void;
  onCreateProject: (
    name: string,
    mode: ProjectDisplayMode,
    parentFolder?: string | null
  ) => Promise<void>;
  onEditProject: (project: ProjectInfo) => void;
  onCreateFilter: () => void;
  onEditFilter: (filter: SavedFilter) => void;
  onToggleFilterFavorite: (filterId: string) => Promise<void>;
  onDropTaskToFile?: (targetFilePath: string) => Promise<void>;
}

interface FolderNode {
  name: string;
  fullPath: string;
  folders: FolderNode[];
  projects: ProjectInfo[];
}

function buildProjectTree(
  projects: ProjectInfo[],
  projectsFolder: string
): FolderNode {
  const root: FolderNode = {
    name: "",
    fullPath: projectsFolder,
    folders: [],
    projects: [],
  };

  const prefix = projectsFolder ? `${projectsFolder.replace(/\/+$/, "")}/` : "";

  for (const proj of projects) {
    let rel = proj.filePath;
    if (prefix && rel.startsWith(prefix)) {
      rel = rel.slice(prefix.length);
    }
    const parts = rel.split("/");
    let curr = root;
    let currPath = projectsFolder.replace(/\/+$/, "");

    for (let i = 0; i < parts.length - 1; i++) {
      const seg = parts[i];
      currPath = currPath ? `${currPath}/${seg}` : seg;
      let child = curr.folders.find(
        (f) => f.name.toLowerCase() === seg.toLowerCase()
      );
      if (!child) {
        child = {
          name: seg,
          fullPath: currPath,
          folders: [],
          projects: [],
        };
        curr.folders.push(child);
      }
      curr = child;
    }
    curr.projects.push(proj);
  }

  const sortNode = (node: FolderNode) => {
    node.folders.sort((a, b) => a.name.localeCompare(b.name));
    node.projects.sort((a, b) => a.name.localeCompare(b.name));
    node.folders.forEach(sortNode);
  };
  sortNode(root);
  return root;
}

export const Sidebar: React.FC<SidebarProps> = ({
  snapshot,
  savedFilters,
  projectsFolder,
  labelColors = {},
  dailyGoal = 5,
  completedTodayCount = 0,
  calendarEvents = [],
  calendarTodos = [],
  calendarCount = 0,
  selectedDate,
  weekStartsOnMonday,
  activeView,
  collapsedSections,
  inboxFile = "Inbox.md",
  isDraggingTask = false,
  onToggleSection,
  onSelectDate,
  onSelectView,
  onOpenQuickAdd,
  onOpenCommandSearch,
  onOpenShortcuts,
  onCreateProject,
  onEditProject,
  onCreateFilter,
  onEditFilter,
  onToggleFilterFavorite,
  onDropTaskToFile,
}) => {
  const [creatingProject, setCreatingProject] = useState(false);
  const [creatingInFolder, setCreatingInFolder] = useState<string | null>(null);
  const [newProjectName, setNewProjectName] = useState("");
  const [newProjectMode, setNewProjectMode] =
    useState<ProjectDisplayMode>("list");
  const [dragOverFile, setDragOverFile] = useState<string | null>(null);
  const [collapsedFolders, setCollapsedFolders] = useState<Set<string>>(
    () => new Set()
  );
  const [showArchived, setShowArchived] = useState(false);

  const isSectionCollapsed = (key: SidebarSectionKey) =>
    collapsedSections.includes(key);

  const activeProjects = useMemo(
    () => snapshot.projects.filter((p) => !p.archived),
    [snapshot.projects]
  );
  const archivedProjects = useMemo(
    () => snapshot.projects.filter((p) => p.archived),
    [snapshot.projects]
  );

  const favoriteProjects = useMemo(
    () => activeProjects.filter((p) => p.favorite),
    [activeProjects]
  );
  const favoriteFilters = useMemo(
    () => savedFilters.filter((f) => f.favorite),
    [savedFilters]
  );

  const projectTree = useMemo(
    () => buildProjectTree(activeProjects, projectsFolder),
    [activeProjects, projectsFolder]
  );

  const filterMatchCounts = useMemo(() => {
    const todayStr = getTodayStr();
    const projectsByPath = new Map<string, ProjectInfo>();
    if (snapshot.inboxProject) {
      projectsByPath.set(snapshot.inboxProject.filePath, snapshot.inboxProject);
    }
    for (const p of snapshot.projects) {
      projectsByPath.set(p.filePath, p);
    }
    const ctx = {
      todayStr,
      projectsByPath,
      inboxPath: inboxFile,
    };

    const counts = new Map<string, number>();
    for (const f of savedFilters) {
      const check = validateFilterQuery(f.query);
      if (!check.valid || !check.ast) {
        counts.set(f.id, 0);
        continue;
      }
      const ast = check.ast;
      const n = snapshot.tasks.filter(
        (t) => !t.completed && evaluateFilterNode(ast, t, ctx)
      ).length;
      counts.set(f.id, n);
    }
    return counts;
  }, [savedFilters, snapshot, inboxFile]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newProjectName.trim();
    if (!trimmed) return;
    await onCreateProject(trimmed, newProjectMode, creatingInFolder);
    setNewProjectName("");
    setCreatingProject(false);
    setCreatingInFolder(null);
  };

  const toggleFolder = (fullPath: string) => {
    setCollapsedFolders((prev) => {
      const next = new Set(prev);
      if (next.has(fullPath)) next.delete(fullPath);
      else next.add(fullPath);
      return next;
    });
  };

  const renderProjectRow = (proj: ProjectInfo, depth: number) => {
    const isActive =
      activeView.kind === "project" && activeView.filePath === proj.filePath;
    const isDropTarget = dragOverFile === proj.filePath;

    return (
      <div
        key={proj.filePath}
        className="tf-nav-item-wrap"
        style={{ paddingLeft: depth > 0 ? `${depth * 14}px` : undefined }}
      >
        <button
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
          {proj.icon ? (
            <span className="tf-nav-emoji">{proj.icon}</span>
          ) : proj.color ? (
            <span
              className="tf-nav-color-dot"
              style={{ backgroundColor: proj.color }}
            />
          ) : proj.defaultDisplayMode === "board" ? (
            <LayoutGrid size={15} className="tf-nav-icon is-project" />
          ) : (
            <Folder size={15} className="tf-nav-icon is-project" />
          )}
          <span className="tf-nav-label">{proj.name}</span>
          {proj.totalOpenCount > 0 && (
            <span className="tf-nav-count">{proj.totalOpenCount}</span>
          )}
        </button>
        <IconButton
          size="xs"
          className="tf-nav-row-action"
          ariaLabel={`Project actions for ${proj.name}`}
          onClick={(e) => {
            e.stopPropagation();
            onEditProject(proj);
          }}
        >
          <MoreHorizontal size={13} />
        </IconButton>
      </div>
    );
  };

  const renderFolderTree = (node: FolderNode, depth: number): React.ReactNode => {
    return (
      <>
        {node.folders.map((folder) => {
          const isCollapsed = collapsedFolders.has(folder.fullPath);
          return (
            <div key={folder.fullPath} className="tf-tree-folder">
              <div
                className="tf-tree-folder-row"
                style={{ paddingLeft: `${depth * 14 + 6}px` }}
              >
                <button
                  type="button"
                  className="tf-tree-folder-toggle"
                  aria-expanded={!isCollapsed}
                  aria-label={`${isCollapsed ? "Expand" : "Collapse"} folder ${folder.name}`}
                  onClick={() => toggleFolder(folder.fullPath)}
                >
                  {isCollapsed ? (
                    <ChevronRight size={13} />
                  ) : (
                    <ChevronDown size={13} />
                  )}
                  <Folder size={13} className="tf-nav-icon is-project" />
                  <span className="tf-nav-label">{folder.name}</span>
                </button>
                <IconButton
                  size="xs"
                  className="tf-nav-row-action"
                  ariaLabel={`New sub-project in ${folder.name}`}
                  onClick={() => {
                    setCreatingInFolder(folder.fullPath);
                    setCreatingProject(true);
                  }}
                >
                  <Plus size={12} />
                </IconButton>
              </div>
              {!isCollapsed && renderFolderTree(folder, depth + 1)}
            </div>
          );
        })}
        {node.projects.map((p) => renderProjectRow(p, depth))}
      </>
    );
  };

  const renderSectionHeader = (
    key: SidebarSectionKey,
    title: string,
    rightControl?: React.ReactNode
  ) => {
    const collapsed = isSectionCollapsed(key);
    return (
      <div className="tf-sidebar-section-header">
        <button
          type="button"
          className="tf-sidebar-section-toggle"
          aria-expanded={!collapsed}
          onClick={() => onToggleSection(key)}
        >
          {collapsed ? <ChevronRight size={12} /> : <ChevronDown size={12} />}
          <span>{title}</span>
        </button>
        {rightControl}
      </div>
    );
  };

  return (
    <aside className="tf-sidebar" aria-label="TodoFlow navigation">
      <div className="tf-sidebar-top">
        <div className="tf-sidebar-quick-bar">
          <button
            className="tf-quick-add-btn"
            onClick={onOpenQuickAdd}
            type="button"
          >
            <span className="tf-quick-add-plus">
              <Plus size={14} />
            </span>
            <span>Add task</span>
          </button>

          <IconButton
            size="sm"
            ariaLabel="Command Palette Search (Ctrl/Cmd+K)"
            onClick={onOpenCommandSearch}
          >
            <Search size={15} />
          </IconButton>
          <IconButton
            size="sm"
            ariaLabel="Keyboard shortcuts (?)"
            onClick={onOpenShortcuts}
          >
            <Keyboard size={14} />
          </IconButton>
        </div>
      </div>

      <nav className="tf-nav-group" aria-label="Primary views">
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
          className={`tf-nav-item ${
            activeView.kind === "upcoming" ? "is-active" : ""
          }`}
          onClick={() => onSelectView({ kind: "upcoming" })}
        >
          <CalendarDays size={16} className="tf-nav-icon is-upcoming" />
          <span className="tf-nav-label">Upcoming</span>
        </button>

        <button
          type="button"
          className={`tf-nav-item ${
            activeView.kind === "calendar" ? "is-active" : ""
          }`}
          onClick={() => onSelectView({ kind: "calendar" })}
        >
          <CalendarDays size={16} className="tf-nav-icon is-calendar" />
          <span className="tf-nav-label">Calendar</span>
          {calendarCount > 0 && (
            <span className="tf-nav-count">{calendarCount}</span>
          )}
        </button>

        <button
          type="button"
          className={`tf-nav-item ${
            activeView.kind === "filters" ? "is-active" : ""
          }`}
          onClick={() => onSelectView({ kind: "filters" })}
        >
          <Tag size={16} className="tf-nav-icon is-filters" />
          <span className="tf-nav-label">Filters & Labels</span>
        </button>

        <button
          type="button"
          className={`tf-nav-item ${
            activeView.kind === "completed" ? "is-active" : ""
          }`}
          onClick={() => onSelectView({ kind: "completed" })}
        >
          <History size={16} className="tf-nav-icon" />
          <span className="tf-nav-label">Completed</span>
        </button>

        <button
          type="button"
          className={`tf-nav-item ${
            activeView.kind === "productivity" ? "is-active" : ""
          }`}
          onClick={() => onSelectView({ kind: "productivity" })}
        >
          <Award size={16} className="tf-nav-icon is-today" />
          <span className="tf-nav-label">Productivity</span>
          <span className="tf-nav-count">
            {completedTodayCount}/{dailyGoal}
          </span>
        </button>

        <button
          type="button"
          className={`tf-nav-item ${
            activeView.kind === "templates" ? "is-active" : ""
          }`}
          onClick={() => onSelectView({ kind: "templates" })}
        >
          <LayoutTemplate size={16} className="tf-nav-icon" />
          <span className="tf-nav-label">Templates</span>
        </button>
      </nav>

      {/* Favorites */}
      {(favoriteProjects.length > 0 || favoriteFilters.length > 0) && (
        <div className="tf-sidebar-section">
          {renderSectionHeader("favorites", "Favorites")}
          {!isSectionCollapsed("favorites") && (
            <div className="tf-nav-group">
              {favoriteProjects.map((proj) => renderProjectRow(proj, 0))}
              {favoriteFilters.map((f) => {
                const isActive =
                  activeView.kind === "custom-filter" &&
                  activeView.filterId === f.id;
                return (
                  <button
                    key={`fav-${f.id}`}
                    type="button"
                    className={`tf-nav-item ${isActive ? "is-active" : ""}`}
                    onClick={() =>
                      onSelectView({ kind: "custom-filter", filterId: f.id })
                    }
                  >
                    <Filter
                      size={14}
                      className="tf-nav-icon"
                      style={{ color: f.color }}
                    />
                    <span className="tf-nav-label">{f.name}</span>
                    <span className="tf-nav-count">
                      {filterMatchCounts.get(f.id) ?? 0}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Saved Custom Filters */}
      <div className="tf-sidebar-section">
        {renderSectionHeader(
          "filters",
          "Filters",
          <IconButton
            size="xs"
            ariaLabel="Create custom filter"
            onClick={onCreateFilter}
          >
            <Plus size={14} />
          </IconButton>
        )}
        {!isSectionCollapsed("filters") && (
          <div className="tf-nav-group">
            {savedFilters.map((f) => {
              const isActive =
                activeView.kind === "custom-filter" &&
                activeView.filterId === f.id;
              return (
                <div key={f.id} className="tf-nav-item-wrap">
                  <button
                    type="button"
                    className={`tf-nav-item ${isActive ? "is-active" : ""}`}
                    onClick={() =>
                      onSelectView({ kind: "custom-filter", filterId: f.id })
                    }
                  >
                    <Filter
                      size={14}
                      className="tf-nav-icon"
                      style={{ color: f.color }}
                    />
                    <span className="tf-nav-label">{f.name}</span>
                    <span className="tf-nav-count">
                      {filterMatchCounts.get(f.id) ?? 0}
                    </span>
                  </button>
                  <IconButton
                    size="xs"
                    className={`tf-nav-row-action ${f.favorite ? "is-fav" : ""}`}
                    ariaLabel={
                      f.favorite
                        ? `Remove ${f.name} from favorites`
                        : `Add ${f.name} to favorites`
                    }
                    onClick={() => void onToggleFilterFavorite(f.id)}
                  >
                    <Star size={12} />
                  </IconButton>
                  <IconButton
                    size="xs"
                    className="tf-nav-row-action"
                    ariaLabel={`Edit filter ${f.name}`}
                    onClick={() => onEditFilter(f)}
                  >
                    <Edit3 size={12} />
                  </IconButton>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Projects Tree */}
      <div className="tf-sidebar-section">
        {renderSectionHeader(
          "projects",
          "My Projects",
          <IconButton
            size="xs"
            ariaLabel="Create new project note"
            onClick={() => {
              setCreatingInFolder(null);
              setCreatingProject((v) => !v);
            }}
          >
            <Plus size={14} />
          </IconButton>
        )}

        {creatingProject && (
          <form
            className="tf-new-project-form"
            onSubmit={(e) => void handleCreate(e)}
          >
            <input
              type="text"
              className="tf-new-project-input"
              placeholder={
                creatingInFolder
                  ? `Sub-project in ${creatingInFolder.split("/").pop()}...`
                  : "Project name..."
              }
              value={newProjectName}
              onChange={(e) => setNewProjectName(e.target.value)}
              autoFocus
            />
            <div className="tf-new-project-modes">
              <button
                type="button"
                className={`tf-mode-chip ${
                  newProjectMode === "list" ? "is-active" : ""
                }`}
                onClick={() => setNewProjectMode("list")}
              >
                <List size={12} /> List
              </button>
              <button
                type="button"
                className={`tf-mode-chip ${
                  newProjectMode === "board" ? "is-active" : ""
                }`}
                onClick={() => setNewProjectMode("board")}
              >
                <LayoutGrid size={12} /> Board
              </button>
              <button
                type="submit"
                className="tf-new-project-save"
                aria-label="Create project"
              >
                <Check size={13} />
              </button>
            </div>
          </form>
        )}

        {!isSectionCollapsed("projects") && (
          <>
            <div className="tf-nav-group">
              {activeProjects.length === 0 ? (
                <div className="tf-sidebar-empty">No projects yet</div>
              ) : (
                renderFolderTree(projectTree, 0)
              )}
            </div>

            {archivedProjects.length > 0 && (
              <div className="tf-archived-projects">
                <button
                  type="button"
                  className="tf-archived-toggle"
                  onClick={() => setShowArchived((v) => !v)}
                >
                  <Archive size={12} />
                  <span>Archived ({archivedProjects.length})</span>
                </button>
                {showArchived &&
                  archivedProjects.map((proj) => renderProjectRow(proj, 0))}
              </div>
            )}
          </>
        )}
      </div>

      {snapshot.labels.length > 0 && (
        <div className="tf-sidebar-section">
          {renderSectionHeader(
            "labels",
            "Labels",
            <IconButton
              size="xs"
              ariaLabel="Manage labels (rename, recolor, delete)"
              onClick={() => onSelectView({ kind: "labels-manager" })}
            >
              <Settings size={13} />
            </IconButton>
          )}
          {!isSectionCollapsed("labels") && (
            <div className="tf-nav-group">
              {snapshot.labels.map((lbl) => {
                const isActive =
                  activeView.kind === "label" && activeView.label === lbl.name;
                const lColor = labelColors[lbl.name.toLowerCase()];
                return (
                  <button
                    key={lbl.name}
                    type="button"
                    className={`tf-nav-item ${isActive ? "is-active" : ""}`}
                    onClick={() =>
                      onSelectView({ kind: "label", label: lbl.name })
                    }
                  >
                    <Hash
                      size={15}
                      className="tf-nav-icon is-label"
                      style={lColor ? { color: lColor } : undefined}
                    />
                    <span className="tf-nav-label">{lbl.name}</span>
                    <span className="tf-nav-count">{lbl.openCount}</span>
                  </button>
                );
              })}
            </div>
          )}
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
