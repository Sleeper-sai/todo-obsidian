import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Edit3,
  Filter,
  Flag,
  Folder,
  GripVertical,
  Menu as MenuIcon,
  MoreHorizontal,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import type TaskflowPlugin from "../main";
import { CalendarSnapshot } from "../calendar/calendarManager";
import { formatHumanDate, getTodayStr } from "../core/dateUtils";
import { evaluateFilterNode, validateFilterQuery } from "../core/filterQuery";
import { groupTasksList, sortTasksList } from "../core/sortAndGroup";
import { FilterModal } from "../modals/FilterModal";
import { ParentCompleteModal } from "../modals/ParentCompleteModal";
import {
  ConfirmActionModal,
  ProjectSettingsModal,
  TextPromptModal,
} from "../modals/ProjectModal";
import { TaskStoreSnapshot } from "../store/taskStore";
import { ToastState } from "../store/undoManager";
import {
  DEFAULT_SHORTCUTS,
  CalendarEvent,
  CalendarTodo,
  Priority,
  ProjectInfo,
  TaskItem,
  ViewLayout,
  ViewPreferences,
  ViewType,
} from "../types";
import { BulkActionBar } from "./components/BulkActionBar";
import { CalendarEventStrip } from "./components/CalendarEventStrip";
import { CompletedHistoryView } from "./components/CompletedHistoryView";
import { DatePickerPopover } from "./components/DatePickerPopover";
import { GroupedBoard } from "./components/GroupedBoard";
import { InlineTaskComposer } from "./components/InlineTaskComposer";
import { KanbanBoard } from "./components/KanbanBoard";
import { LabelsManagerView } from "./components/LabelsManagerView";
import { ProductivityView } from "./components/ProductivityView";
import { Sidebar, SidebarSectionKey } from "./components/Sidebar";
import { TaskCalendarLayout } from "./components/TaskCalendarLayout";
import { TaskDetailPanel } from "./components/TaskDetailPanel";
import { TaskRow } from "./components/TaskRow";
import { TemplatesView } from "./components/TemplatesView";
import { UndoToast } from "./components/UndoToast";
import { UpcomingView } from "./components/UpcomingView";
import { ViewOptionsPopover } from "./components/ViewOptionsPopover";
import { VirtualizedTaskList } from "./components/VirtualizedTaskList";
import {
  Badge,
  Button,
  EmptyState,
  IconButton,
  Menu,
  MenuItem,
  SegmentedControl,
  SkeletonTaskList,
} from "./components/primitives";

function getViewKey(v: ViewType): string {
  switch (v.kind) {
    case "inbox":
      return "inbox";
    case "today":
      return "today";
    case "upcoming":
      return "upcoming";
    case "calendar":
      return "calendar";
    case "filters":
      return "filters";
    case "completed":
      return "completed";
    case "productivity":
      return "productivity";
    case "labels-manager":
      return "labels-manager";
    case "templates":
      return "templates";
    case "custom-filter":
      return `filter:${v.filterId}`;
    case "priority":
      return `priority:${v.priority}`;
    case "label":
      return `label:${v.label.toLowerCase()}`;
    case "project":
      return `project:${v.filePath}`;
  }
}

interface TaskflowAppProps {
  plugin: TaskflowPlugin;
  initialView: ViewType;
  registerKeyHandler?: (fn: ((e: KeyboardEvent) => void) | null) => void;
}

export const TaskflowApp: React.FC<TaskflowAppProps> = ({
  plugin,
  initialView,
  registerKeyHandler,
}) => {
  const [snapshot, setSnapshot] = useState<TaskStoreSnapshot>(() =>
    plugin.store.getSnapshot()
  );
  const [calSnapshot, setCalSnapshot] = useState<CalendarSnapshot>(() =>
    plugin.calendar.getSnapshot()
  );
  const [activeView, setActiveView] = useState<ViewType>(initialView);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(() =>
    typeof window === "undefined" ? true : window.innerWidth > 680
  );
  const [detailTaskId, setDetailTaskId] = useState<string | null>(null);
  const [viewOptionsOpen, setViewOptionsOpen] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [lastSelectedId, setLastSelectedId] = useState<string | null>(null);
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(() => new Set());
  const [collapsedSections, setCollapsedSections] = useState<Set<string>>(
    () => new Set()
  );
  const [openSectionMenu, setOpenSectionMenu] = useState<string | null>(null);
  const [draggingSectionLine, setDraggingSectionLine] = useState<number | null>(
    null
  );
  const [sectionDropLine, setSectionDropLine] = useState<number | null>(null);
  const [draggingTask, setDraggingTask] = useState<TaskItem | null>(null);
  const [dragOverSection, setDragOverSection] = useState<string | null>(null);
  const [overdueRescheduleOpen, setOverdueRescheduleOpen] = useState(false);
  const [focusedTaskId, setFocusedTaskId] = useState<string | null>(null);
  const [calendarSubView, setCalendarSubView] = useState<"grid" | "agenda">(
    "grid"
  );
  const [filtersPageSearch, setFiltersPageSearch] = useState("");
  const [inlineFilterOpen, setInlineFilterOpen] = useState(false);
  const [inlineFilterName, setInlineFilterName] = useState("");
  const [inlineFilterQuery, setInlineFilterQuery] = useState("");
  const [inlineFilterColor, setInlineFilterColor] = useState("#dc4c3e");
  const [composerOpenSignal, setComposerOpenSignal] = useState(0);
  const [externalRowAction, setExternalRowAction] = useState<{
    taskId: string;
    mode: "date" | "edit";
    seq: number;
  } | null>(null);
  const shellRef = useRef<HTMLDivElement | null>(null);
  const gChordAtRef = useRef<number>(0);

  useEffect(() => {
    return plugin.store.subscribe(setSnapshot);
  }, [plugin]);

  useEffect(() => {
    return plugin.store.undoManager.subscribe(setToast);
  }, [plugin]);

  useEffect(() => {
    return plugin.calendar.subscribe(setCalSnapshot);
  }, [plugin]);

  useEffect(() => {
    setActiveView(initialView);
  }, [initialView]);

  // Prune stale selection IDs if tasks were removed/completed out of view
  useEffect(() => {
    setSelectedIds((prev) => {
      if (prev.size === 0) return prev;
      const validIds = new Set(snapshot.tasks.map((t) => t.id));
      let changed = false;
      const next = new Set<string>();
      for (const id of prev) {
        if (validIds.has(id)) {
          next.add(id);
        } else {
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [snapshot.tasks]);

  // Keyboard shortcuts inside TodoFlow view (Undo/Redo, Ctrl/Cmd+K, Todoist keys)
  useEffect(() => {
    const shortcuts = {
      ...DEFAULT_SHORTCUTS,
      ...(plugin.settings.shortcuts ?? {}),
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (document.querySelector(".modal-container")) return;

      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }

      const mod = e.metaKey || e.ctrlKey;
      const lower = e.key.toLowerCase();

      if (mod && lower === "k") {
        e.preventDefault();
        plugin.openCommandSearch((v) => setActiveView(v));
        return;
      }
      if (mod && lower === "z" && !e.shiftKey) {
        e.preventDefault();
        void plugin.store.undo();
        return;
      }
      if ((mod && lower === "z" && e.shiftKey) || (mod && lower === "y")) {
        e.preventDefault();
        void plugin.store.redo();
        return;
      }
      if (mod || e.altKey) return;

      if (e.key === "Escape") {
        if (detailTaskId) {
          setDetailTaskId(null);
          return;
        }
        if (
          sidebarOpen &&
          typeof window !== "undefined" &&
          window.innerWidth <= 680
        ) {
          setSidebarOpen(false);
          return;
        }
        if (selectedIds.size > 0) setSelectedIds(new Set());
        setViewOptionsOpen(false);
        return;
      }

      // Two-key `g i` / `g t` / `g u` navigation chord
      const nowMs = Date.now();
      if (nowMs - gChordAtRef.current < 900) {
        gChordAtRef.current = 0;
        if (lower === "i") {
          e.preventDefault();
          setActiveView({ kind: "inbox" });
          return;
        }
        if (lower === "t") {
          e.preventDefault();
          setActiveView({ kind: "today" });
          return;
        }
        if (lower === "u") {
          e.preventDefault();
          setActiveView({ kind: "upcoming" });
          return;
        }
      }
      if (lower === "g" && !e.shiftKey) {
        gChordAtRef.current = nowMs;
        return;
      }

      const matchBind = (bind: string) =>
        e.key === bind || lower === bind.toLowerCase();

      if (matchBind(shortcuts.cheatSheet)) {
        e.preventDefault();
        plugin.openShortcutsModal();
        return;
      }
      if (matchBind(shortcuts.quickAdd)) {
        e.preventDefault();
        plugin.openQuickAdd(activeView);
        return;
      }
      if (matchBind(shortcuts.addTask)) {
        e.preventDefault();
        setComposerOpenSignal((s) => s + 1);
        return;
      }

      // Task navigation (`j` / `k`)
      const rowNodes = Array.from(
        shellRef.current?.querySelectorAll<HTMLElement>("[data-task-id]") ?? []
      );
      const visibleIds = rowNodes
        .map((n) => n.dataset.taskId)
        .filter((id): id is string => Boolean(id));

      if (matchBind(shortcuts.nextTask) && visibleIds.length > 0) {
        e.preventDefault();
        const currIdx = focusedTaskId ? visibleIds.indexOf(focusedTaskId) : -1;
        const nextId =
          visibleIds[Math.min(visibleIds.length - 1, currIdx + 1)];
        setFocusedTaskId(nextId);
        rowNodes[visibleIds.indexOf(nextId)]?.scrollIntoView({ block: "nearest" });
        return;
      }
      if (matchBind(shortcuts.prevTask) && visibleIds.length > 0) {
        e.preventDefault();
        const currIdx = focusedTaskId
          ? visibleIds.indexOf(focusedTaskId)
          : visibleIds.length;
        const prevId = visibleIds[Math.max(0, currIdx - 1)];
        setFocusedTaskId(prevId);
        rowNodes[visibleIds.indexOf(prevId)]?.scrollIntoView({ block: "nearest" });
        return;
      }

      const focusedTask = focusedTaskId
        ? snapshot.tasks.find((t) => t.id === focusedTaskId) ?? null
        : null;
      if (!focusedTask) return;

      if (matchBind(shortcuts.openDetail)) {
        e.preventDefault();
        setDetailTaskId(focusedTask.id);
      } else if (matchBind(shortcuts.setToday)) {
        e.preventDefault();
        void plugin.store.updateTask(focusedTask, { dueDate: getTodayStr() });
      } else if (matchBind(shortcuts.datePicker)) {
        e.preventDefault();
        setExternalRowAction((prev) => ({
          taskId: focusedTask.id,
          mode: "date",
          seq: (prev?.seq ?? 0) + 1,
        }));
      } else if (matchBind(shortcuts.edit)) {
        e.preventDefault();
        setExternalRowAction((prev) => ({
          taskId: focusedTask.id,
          mode: "edit",
          seq: (prev?.seq ?? 0) + 1,
        }));
      } else if (e.key === "1" || e.key === "2" || e.key === "3" || e.key === "4") {
        e.preventDefault();
        void plugin.store.updateTask(focusedTask, {
          priority: parseInt(e.key, 10) as Priority,
        });
      } else if (matchBind(shortcuts.toggleSelect)) {
        e.preventDefault();
        setSelectedIds((prev) => {
          const next = new Set(prev);
          if (next.has(focusedTask.id)) next.delete(focusedTask.id);
          else next.add(focusedTask.id);
          return next;
        });
      } else if (matchBind(shortcuts.deleteTask) || e.key === "#") {
        e.preventDefault();
        if (plugin.settings.confirmBeforeDelete) {
          new ConfirmActionModal(plugin.app, {
            title: "Delete task",
            body: `Delete "${focusedTask.title}" from ${focusedTask.filePath}?`,
            confirmLabel: "Delete",
            onConfirm: () => void plugin.store.deleteTask(focusedTask),
          }).open();
        } else {
          void plugin.store.deleteTask(focusedTask);
        }
      }
    };

    if (registerKeyHandler) {
      registerKeyHandler(onKeyDown);
      return () => registerKeyHandler(null);
    }
    return undefined;
  }, [
    plugin,
    selectedIds.size,
    detailTaskId,
    sidebarOpen,
    activeView,
    focusedTaskId,
    snapshot.tasks,
    registerKeyHandler,
  ]);

  const { taskById, subtaskStatsMap } = useMemo(() => {
    const byId = new Map<string, TaskItem>();
    const stats = new Map<string, { total: number; done: number }>();
    for (const t of snapshot.tasks) {
      byId.set(t.id, t);
    }
    for (const t of snapshot.tasks) {
      if (!t.parentId) continue;
      const entry = stats.get(t.parentId) ?? { total: 0, done: 0 };
      entry.total += 1;
      if (t.completed) entry.done += 1;
      stats.set(t.parentId, entry);
    }
    return { taskById: byId, subtaskStatsMap: stats };
  }, [snapshot.tasks]);

  const isHiddenByCollapse = (task: TaskItem): boolean => {
    let currParentId = task.parentId;
    let depth = 0;
    while (currParentId && depth < 10) {
      if (collapsedIds.has(currParentId)) return true;
      currParentId = taskById.get(currParentId)?.parentId ?? null;
      depth++;
    }
    return false;
  };

  const activeProject =
    activeView.kind === "project"
      ? snapshot.projects.find((p) => p.filePath === activeView.filePath) ??
        null
      : null;

  const savedFilters = plugin.store.getSavedFilters();
  const activeFilter =
    activeView.kind === "custom-filter"
      ? savedFilters.find((f) => f.id === activeView.filterId) ?? null
      : null;

  const viewKey = getViewKey(activeView);
  const currentPrefs = plugin.store.getViewPreferences(viewKey);
  const showCompleted =
    currentPrefs.showCompleted ?? plugin.settings.showCompletedInViews;
  const priorityFilter = currentPrefs.filterPriority ?? "all";
  const labelFilter = currentPrefs.filterLabel ?? null;
  const sortBy = currentPrefs.sortBy ?? "default";
  const sortDirection = currentPrefs.sortDirection ?? "asc";
  const groupBy = currentPrefs.groupBy ?? "none";
  const effectiveLayout: ViewLayout =
    currentPrefs.layout ??
    (activeProject?.defaultDisplayMode === "board" ? "board" : "list");
  const calendarMode = currentPrefs.calendarMode ?? "month";
  const effectiveDensity =
    currentPrefs.density ?? plugin.settings.defaultDensity ?? "comfortable";
  const sidebarPrefs = plugin.store.getViewPreferences("__sidebar__");
  const collapsedSidebarSections = sidebarPrefs.collapsedSidebarSections ?? [];

  const handleToggleSidebarSection = (sectionKey: SidebarSectionKey) => {
    const next = new Set(collapsedSidebarSections);
    if (next.has(sectionKey)) next.delete(sectionKey);
    else next.add(sectionKey);
    void plugin.store.setViewPreferences("__sidebar__", {
      collapsedSidebarSections: Array.from(next),
    });
  };

  const detailTask = useMemo(() => {
    if (!detailTaskId) return null;
    return (
      snapshot.tasks.find(
        (t) => t.id === detailTaskId || (t.blockId !== null && t.blockId === detailTaskId)
      ) ?? null
    );
  }, [detailTaskId, snapshot.tasks]);

  const detailSubtasks = useMemo(() => {
    if (!detailTask) return [];
    return snapshot.tasks.filter((t) => t.parentId === detailTask.id);
  }, [detailTask, snapshot.tasks]);

  const projectBreadcrumbs = useMemo(() => {
    if (!activeProject) return [] as string[];
    const prefix = plugin.settings.projectsFolder
      ? `${plugin.settings.projectsFolder.replace(/\/+$/, "")}/`
      : "";
    let rel = activeProject.filePath;
    if (prefix && rel.startsWith(prefix)) {
      rel = rel.slice(prefix.length);
    }
    const parts = rel.split("/").filter(Boolean);
    return parts.slice(0, -1);
  }, [activeProject, plugin.settings.projectsFolder]);

  const updateCurrentViewPrefs = (patch: Partial<ViewPreferences>) => {
    void plugin.store.setViewPreferences(viewKey, patch);
    if (
      activeProject &&
      patch.layout &&
      (patch.layout === "list" || patch.layout === "board")
    ) {
      void plugin.store.setProjectDisplayMode(
        activeProject.filePath,
        patch.layout
      );
    }
  };

  const { projectsByPath, projectNameMap } = useMemo(() => {
    const byPath = new Map<string, ProjectInfo>();
    const nameMap = new Map<string, string>();
    if (snapshot.inboxProject) {
      byPath.set(snapshot.inboxProject.filePath, snapshot.inboxProject);
      nameMap.set(snapshot.inboxProject.filePath, "Inbox");
    }
    for (const p of snapshot.projects) {
      byPath.set(p.filePath, p);
      nameMap.set(p.filePath, p.name);
    }
    return { projectsByPath: byPath, projectNameMap: nameMap };
  }, [snapshot]);

  const filterTask = (task: TaskItem): boolean => {
    if (!showCompleted && task.completed) return false;
    if (selectedDate && task.dueDate !== selectedDate) {
      return false;
    }
    if (priorityFilter !== "all" && task.priority !== priorityFilter) {
      return false;
    }
    if (
      labelFilter &&
      !task.labels.some((l) => l.toLowerCase() === labelFilter.toLowerCase())
    ) {
      return false;
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchesTitle = task.title.toLowerCase().includes(q);
      const matchesDesc = task.description.toLowerCase().includes(q);
      const matchesLabel = task.labels.some((l) =>
        l.toLowerCase().includes(q)
      );
      const matchesProject = (projectNameMap.get(task.filePath) ?? "")
        .toLowerCase()
        .includes(q);
      if (!matchesTitle && !matchesDesc && !matchesLabel && !matchesProject) {
        return false;
      }
    }
    return true;
  };

  const today = getTodayStr();

  const sortTasks = (list: TaskItem[]): TaskItem[] =>
    sortTasksList(list, sortBy, sortDirection, projectNameMap);

  const handleToggle = async (task: TaskItem): Promise<void> => {
    if (!task.completed) {
      const openChildren = plugin.store
        .getDescendantTasks(task)
        .filter((c) => !c.completed);
      if (openChildren.length > 0) {
        const behavior = plugin.settings.subtaskAutoComplete ?? "ask";
        if (behavior === "complete-all") {
          await plugin.store.toggleTask(task, { completeChildren: true });
          return;
        }
        if (behavior === "parent-only") {
          await plugin.store.toggleTask(task, { completeChildren: false });
          return;
        }
        new ParentCompleteModal(
          plugin.app,
          task,
          openChildren.length,
          (choice) => {
            if (choice === "cancel") return;
            void plugin.store.toggleTask(task, {
              completeChildren: choice === "all",
            });
          }
        ).open();
        return;
      }
    }
    await plugin.store.toggleTask(task);
  };

  const handleUpdate = (
    task: TaskItem,
    updates: Partial<{
      title: string;
      description: string;
      priority: Priority;
      dueDate: string | null;
      dueTime: string | null;
      deadline: string | null;
      durationMinutes: number | null;
      reminder: string | null;
      recurrence: string | null;
      labels: string[];
    }>
  ) => plugin.store.updateTask(task, updates);
  const handleDelete = (task: TaskItem) => plugin.store.deleteTask(task);
  const handleOpenNote = (task: TaskItem) => plugin.store.openTaskInNote(task);
  const handleOpenDetail = (task: TaskItem) => setDetailTaskId(task.id);
  const handleDuplicate = (task: TaskItem) => plugin.store.duplicateTask(task);
  const handleAddSubtask = (parentTask: TaskItem, title: string) =>
    plugin.store.addSubtask(parentTask, title);
  const handleChangeIndent = (
    task: TaskItem,
    direction: "indent" | "outdent"
  ) => plugin.store.changeTaskIndent(task, direction);
  const handleMoveToProject = (task: TaskItem, targetFilePath: string) =>
    plugin.store.moveTaskToFile(task, targetFilePath);
  const handleCopyLink = (task: TaskItem, format: "wikilink" | "uri" = "wikilink") =>
    plugin.store.copyTaskLink(task, format);

  const handleToggleCollapse = (taskId: string) => {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(taskId)) next.delete(taskId);
      else next.add(taskId);
      return next;
    });
  };

  const handleToggleSelect = (
    task: TaskItem,
    shiftKey: boolean,
    visibleList: TaskItem[]
  ) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (shiftKey && lastSelectedId) {
        const idxA = visibleList.findIndex((t) => t.id === lastSelectedId);
        const idxB = visibleList.findIndex((t) => t.id === task.id);
        if (idxA !== -1 && idxB !== -1) {
          const [start, end] = idxA < idxB ? [idxA, idxB] : [idxB, idxA];
          for (let i = start; i <= end; i++) {
            next.add(visibleList[i].id);
          }
          return next;
        }
      }
      if (next.has(task.id)) next.delete(task.id);
      else next.add(task.id);
      return next;
    });
    setLastSelectedId(task.id);
  };

  const handleDropOnTask = async (
    targetTask: TaskItem,
    position: "before" | "after"
  ) => {
    const src = draggingTask;
    setDraggingTask(null);
    if (!src || src.id === targetTask.id) return;
    if (src.filePath === targetTask.filePath) {
      await plugin.store.reorderTask(src, targetTask, position);
    } else {
      await plugin.store.moveTaskToFile(
        src,
        targetTask.filePath,
        targetTask.section
      );
    }
  };

  const handleDropToFile = async (targetFilePath: string) => {
    const src = draggingTask;
    setDraggingTask(null);
    if (!src || src.filePath === targetFilePath) return;
    await plugin.store.moveTaskToFile(src, targetFilePath);
  };

  const renderTaskRow = (
    task: TaskItem,
    visibleList: TaskItem[],
    showProjectBadge = true
  ) => (
    <TaskRow
      key={task.id}
      task={task}
      projectName={projectNameMap.get(task.filePath)}
      showProjectBadge={showProjectBadge}
      confirmBeforeDelete={plugin.settings.confirmBeforeDelete}
      projects={snapshot.projects}
      inboxFile={plugin.settings.inboxPath}
      selected={selectedIds.has(task.id)}
      selectionMode={selectedIds.size > 0}
      subtaskCount={subtaskStatsMap.get(task.id)}
      isCollapsed={collapsedIds.has(task.id)}
      isDragging={draggingTask?.id === task.id}
      isKeyboardFocused={focusedTaskId === task.id}
      weekStartsOnMonday={plugin.settings.weekStartsOnMonday}
      timeFormat={plugin.settings.timeFormat ?? "24h"}
      labelColors={plugin.settings.labelColors ?? {}}
      externalAction={
        externalRowAction && externalRowAction.taskId === task.id
          ? { mode: externalRowAction.mode, seq: externalRowAction.seq }
          : null
      }
      onToggleCollapse={handleToggleCollapse}
      onToggleSelect={(t, shift) => handleToggleSelect(t, shift, visibleList)}
      onOpenDetail={handleOpenDetail}
      onToggle={handleToggle}
      onUpdate={handleUpdate}
      onDelete={handleDelete}
      onOpenNote={handleOpenNote}
      onDuplicate={handleDuplicate}
      onAddSubtask={handleAddSubtask}
      onChangeIndent={handleChangeIndent}
      onMoveToProject={handleMoveToProject}
      onCopyLink={handleCopyLink}
      onDragStartTask={(t) => setDraggingTask(t)}
      onDragEndTask={() => {
        setDraggingTask(null);
        setDragOverSection(null);
      }}
      onDropOnTask={handleDropOnTask}
      onSelectLabel={(lbl) => setActiveView({ kind: "label", label: lbl })}
      onSelectProject={(fp) =>
        setActiveView({ kind: "project", filePath: fp })
      }
    />
  );
  const handleAddTask = (params: {
    title: string;
    dueDate: string | null;
    dueTime: string | null;
    deadline?: string | null;
    durationMinutes?: number | null;
    reminder?: string | null;
    priority: Priority;
    labels: string[];
    recurrence: string | null;
    filePath: string | null;
    section: string | null;
  }) => plugin.store.addTask(params);
  const handleImportEventAsTask = (event: CalendarEvent) =>
    plugin.calendar.importEventAsTask(event);
  const handleImportTodoAsTask = (todo: CalendarTodo) =>
    plugin.calendar.importTodoAsTask(todo);

  const visibleCalendarTodos = plugin.settings.calendar.showCalendarTasksInViews
    ? calSnapshot.todos
    : [];
  const importedUids = plugin.settings.calendar.importedUids;

  const renderHeaderTitle = () => {
    if (searchQuery.trim()) {
      return `Search: "${searchQuery.trim()}"`;
    }
    switch (activeView.kind) {
      case "inbox":
        return "Inbox";
      case "today":
        return "Today";
      case "upcoming":
        return "Upcoming";
      case "calendar":
        return "Calendar";
      case "filters":
        return "Filters & Labels";
      case "completed":
        return "Completed History";
      case "productivity":
        return "Productivity & Karma";
      case "labels-manager":
        return "Manage Labels";
      case "templates":
        return "Templates";
      case "custom-filter":
        return activeFilter?.name ?? "Filter";
      case "priority":
        return `Priority ${activeView.priority}`;
      case "label":
        return `#${activeView.label}`;
      case "project":
        return activeProject?.name ?? "Project";
    }
  };

  const renderTaskList = (
    tasks: TaskItem[],
    options?: {
      showProjectBadge?: boolean;
      defaultFilePath?: string | null;
      defaultDueDate?: string | null;
      defaultLabel?: string | null;
      emptyMessage?: string;
      allowAltLayouts?: boolean;
    }
  ) => {
    const filteredAll = tasks.filter(filterTask);

    if (options?.allowAltLayouts && effectiveLayout === "calendar") {
      return (
        <TaskCalendarLayout
          tasks={filteredAll}
          calendarEvents={calSnapshot.events}
          mode={calendarMode}
          weekStartsOnMonday={plugin.settings.weekStartsOnMonday}
          projects={snapshot.projects}
          defaultFilePath={options?.defaultFilePath ?? null}
          onChangeMode={(m) => updateCurrentViewPrefs({ calendarMode: m })}
          onToggle={handleToggle}
          onOpenDetail={handleOpenDetail}
          onSelectDay={(d) => setSelectedDate(d)}
          onRescheduleTask={async (task, dateStr) => {
            await handleUpdate(task, { dueDate: dateStr });
          }}
          onAddTask={handleAddTask}
        />
      );
    }

    if (options?.allowAltLayouts && effectiveLayout === "board") {
      const effectiveGroup = groupBy === "none" ? "priority" : groupBy;
      const groups = groupTasksList(
        sortTasks(filteredAll),
        effectiveGroup,
        today,
        projectNameMap
      );
      return (
        <GroupedBoard
          groups={groups}
          groupBy={effectiveGroup}
          projectNameMap={projectNameMap}
          onToggle={handleToggle}
          onDelete={handleDelete}
          onOpenNote={handleOpenNote}
          onOpenDetail={handleOpenDetail}
          onUpdateTask={async (task, updates) => {
            await handleUpdate(task, updates);
          }}
        />
      );
    }

    const sortedVisible = sortTasks(
      filteredAll.filter((t) => !isHiddenByCollapse(t))
    );
    const groups = groupTasksList(sortedVisible, groupBy, today, projectNameMap);

    return (
      <>
        {sortedVisible.length === 0 ? (
          <EmptyState
            title="All clear"
            description={options?.emptyMessage ?? "No matching tasks in this view."}
          />
        ) : groupBy === "none" ? (
          <VirtualizedTaskList
            tasks={sortedVisible}
            renderRow={(task) =>
              renderTaskRow(task, sortedVisible, options?.showProjectBadge ?? true)
            }
          />
        ) : (
          groups.map((grp) => (
            <section key={grp.key} className="tf-section-group">
              <div className="tf-section-header">
                <h3
                  className={`tf-section-title ${
                    grp.isOverdue ? "is-overdue" : ""
                  }`}
                >
                  {grp.label}
                  <span className="tf-section-count">{grp.tasks.length}</span>
                </h3>
              </div>
              <VirtualizedTaskList
                tasks={grp.tasks}
                renderRow={(task) =>
                  renderTaskRow(
                    task,
                    grp.tasks,
                    options?.showProjectBadge ?? true
                  )
                }
              />
            </section>
          ))
        )}

        <div className="tf-composer-wrapper">
          <InlineTaskComposer
            projects={snapshot.projects}
            availableLabels={snapshot.labels}
            defaultFilePath={options?.defaultFilePath ?? null}
            defaultDueDate={selectedDate ?? options?.defaultDueDate ?? null}
            defaultLabel={options?.defaultLabel ?? null}
            smartDateRecognition={plugin.settings.smartDateRecognition ?? true}
            defaultPriority={plugin.settings.defaultPriority ?? 4}
            weekStartsOnMonday={plugin.settings.weekStartsOnMonday}
            openSignal={composerOpenSignal}
            onAdd={handleAddTask}
          />
        </div>
      </>
    );
  };

  const renderMainContent = () => {
    if (!snapshot.isLoaded) {
      return <SkeletonTaskList rows={6} />;
    }

    if (searchQuery.trim()) {
      return renderTaskList(snapshot.tasks, {
        emptyMessage: `No tasks matching "${searchQuery}".`,
      });
    }

    if (
      selectedDate &&
      (activeView.kind === "today" ||
        activeView.kind === "upcoming" ||
        activeView.kind === "calendar")
    ) {
      const dateEvents = calSnapshot.events.filter(
        (ev) => ev.startDate <= selectedDate && ev.endDate >= selectedDate
      );
      const dateCalTodos = visibleCalendarTodos.filter(
        (t) => (showCompleted || !t.completed) && t.dueDate === selectedDate
      );
      const dateTasks = sortTasks(snapshot.tasks.filter(filterTask));

      return (
        <>
          {(dateEvents.length > 0 || dateCalTodos.length > 0) && (
            <section className="tf-section-group">
              <div className="tf-section-header">
                <h3 className="tf-section-title">
                  Calendar{" "}
                  <span className="tf-section-count">
                    {dateEvents.length + dateCalTodos.length}
                  </span>
                </h3>
              </div>
              <CalendarEventStrip
                events={dateEvents}
                todos={dateCalTodos}
                importedUids={importedUids}
                onImportEventAsTask={handleImportEventAsTask}
                onImportTodoAsTask={handleImportTodoAsTask}
              />
            </section>
          )}

          <section className="tf-section-group">
            <div className="tf-section-header">
              <h3 className="tf-section-title">
                Tasks for {formatHumanDate(selectedDate, today)} ({selectedDate})
                <span className="tf-section-count">{dateTasks.length}</span>
              </h3>
            </div>
            {dateTasks.length === 0 ? (
              <EmptyState
                icon={<CheckCircle2 size={28} />}
                title={`All clear for ${formatHumanDate(selectedDate, today)}`}
                description={`No tasks scheduled on ${selectedDate}. Add one below or clear the date filter.`}
                actionLabel="Clear date filter"
                onAction={() => setSelectedDate(null)}
              />
            ) : (
              <div className="tf-task-list">
                {dateTasks
                  .filter((t) => !isHiddenByCollapse(t))
                  .map((task) => renderTaskRow(task, dateTasks))}
              </div>
            )}
            <div className="tf-composer-wrapper">
              <InlineTaskComposer
                projects={snapshot.projects}
                availableLabels={snapshot.labels}
                defaultDueDate={selectedDate}
                onAdd={handleAddTask}
              />
            </div>
          </section>
        </>
      );
    }

    if (activeView.kind === "inbox") {
      const inboxTasks = snapshot.inboxProject?.sections.flatMap((s) => s.tasks) ?? [];
      return renderTaskList(inboxTasks, {
        showProjectBadge: false,
        defaultFilePath: plugin.settings.inboxPath,
        emptyMessage: "Your Inbox is empty. Capture tasks anytime with Quick Add.",
        allowAltLayouts: true,
      });
    }

    if (activeView.kind === "today") {
      const relevant = snapshot.tasks.filter(
        (t) =>
          (t.dueDate !== null && t.dueDate <= today) ||
          (showCompleted && t.completed && t.completedDate === today)
      );
      const filtered = relevant.filter(filterTask);
      const overdue = sortTasks(
        filtered.filter((t) => !t.completed && t.dueDate !== null && t.dueDate < today)
      );
      const dueToday = sortTasks(
        filtered.filter((t) => t.dueDate === today || t.completed)
      );

      const todayEvents = calSnapshot.events.filter(
        (ev) => ev.startDate <= today && ev.endDate >= today
      );
      const todayCalTodos = visibleCalendarTodos.filter(
        (t) =>
          (showCompleted || !t.completed) &&
          t.dueDate !== null &&
          t.dueDate <= today
      );

      const rescheduleOverdueTo = async (targetDate: string | null) => {
        await plugin.store.bulkUpdate(
          overdue,
          { dueDate: targetDate },
          targetDate
            ? `Rescheduled ${overdue.length} overdue tasks`
            : `Cleared due date on ${overdue.length} tasks`
        );
      };

      return (
        <>
          {(todayEvents.length > 0 || todayCalTodos.length > 0) && (
            <section className="tf-section-group">
              <div className="tf-section-header">
                <h3 className="tf-section-title">
                  Calendar{" "}
                  <span className="tf-section-count">
                    {todayEvents.length + todayCalTodos.length}
                  </span>
                </h3>
              </div>
              <CalendarEventStrip
                events={todayEvents}
                todos={todayCalTodos}
                importedUids={importedUids}
                onImportEventAsTask={handleImportEventAsTask}
                onImportTodoAsTask={handleImportTodoAsTask}
              />
            </section>
          )}

          {overdue.length > 0 && (
            <section className="tf-section-group">
              <div className="tf-section-header">
                <h3 className="tf-section-title is-overdue">
                  Overdue <span className="tf-section-count">{overdue.length}</span>
                </h3>
                <div className="tf-reschedule-wrap">
                  <button
                    type="button"
                    className="tf-reschedule-btn"
                    onClick={() => setOverdueRescheduleOpen((v) => !v)}
                  >
                    Reschedule
                  </button>
                  {overdueRescheduleOpen && (
                    <DatePickerPopover
                      dueDate={today}
                      weekStartsOnMonday={plugin.settings.weekStartsOnMonday}
                      hideTimeAndRepeat
                      title={`Reschedule ${overdue.length} overdue`}
                      onApply={async ({ dueDate }) => {
                        await rescheduleOverdueTo(dueDate);
                      }}
                      onClose={() => setOverdueRescheduleOpen(false)}
                    />
                  )}
                </div>
              </div>
              <div className="tf-task-list">
                {overdue
                  .filter((t) => !isHiddenByCollapse(t))
                  .map((task) => renderTaskRow(task, overdue))}
              </div>
            </section>
          )}

          <section className="tf-section-group">
            {overdue.length > 0 && (
              <div className="tf-section-header">
                <h3 className="tf-section-title">
                  Today <span className="tf-section-count">{dueToday.length}</span>
                </h3>
              </div>
            )}
            {dueToday.length === 0 && overdue.length === 0 ? (
              <EmptyState
                icon={<CheckCircle2 size={28} />}
                title="Enjoy your day!"
                description="Nothing due today. Capture a new task below or press Q for Quick Add."
                actionLabel="Quick Add"
                onAction={() => plugin.openQuickAdd(activeView)}
              />
            ) : (
              <div className="tf-task-list">
                {dueToday
                  .filter((t) => !isHiddenByCollapse(t))
                  .map((task) => renderTaskRow(task, dueToday))}
              </div>
            )}

            <div className="tf-composer-wrapper">
              <InlineTaskComposer
                projects={snapshot.projects}
                availableLabels={snapshot.labels}
                defaultDueDate={today}
                onAdd={handleAddTask}
              />
            </div>
          </section>
        </>
      );
    }

    if (activeView.kind === "upcoming") {
      return (
        <UpcomingView
          tasks={snapshot.tasks.filter(
            (t) => filterTask(t) && !isHiddenByCollapse(t)
          )}
          calendarEvents={calSnapshot.events}
          calendarTodos={visibleCalendarTodos}
          importedUids={importedUids}
          projects={snapshot.projects}
          projectNameMap={projectNameMap}
          confirmBeforeDelete={plugin.settings.confirmBeforeDelete}
          draggingTask={draggingTask}
          onToggle={handleToggle}
          onUpdate={handleUpdate}
          onDelete={handleDelete}
          onOpenNote={handleOpenNote}
          onImportEventAsTask={handleImportEventAsTask}
          onImportTodoAsTask={handleImportTodoAsTask}
          onAddTask={handleAddTask}
          onSelectLabel={(lbl) => setActiveView({ kind: "label", label: lbl })}
          onSelectProject={(fp) =>
            setActiveView({ kind: "project", filePath: fp })
          }
          weekStartsOnMonday={plugin.settings.weekStartsOnMonday}
          onRescheduleTasks={async (list, dueDate) => {
            await plugin.store.bulkUpdate(
              list,
              { dueDate },
              dueDate
                ? `Rescheduled ${list.length} overdue tasks`
                : `Cleared due date on ${list.length} tasks`
            );
          }}
          renderTaskRow={(task, list) => renderTaskRow(task, list)}
        />
      );
    }

    if (activeView.kind === "calendar") {
      const eventsByDate = new Map<string, CalendarEvent[]>();
      for (const ev of calSnapshot.events) {
        const list = eventsByDate.get(ev.startDate) ?? [];
        list.push(ev);
        eventsByDate.set(ev.startDate, list);
      }
      const dates = Array.from(eventsByDate.keys()).sort();
      const calTodos = calSnapshot.todos.filter(
        (t) => showCompleted || !t.completed
      );
      const calendarTasks = snapshot.tasks.filter(filterTask);

      return (
        <div className="tf-calendar-view">
          <div className="tf-calendar-view-toolbar">
            <SegmentedControl<"grid" | "agenda">
              ariaLabel="Calendar layout mode"
              size="xs"
              value={calendarSubView}
              options={[
                { value: "grid", label: "Calendar grid" },
                { value: "agenda", label: "Event agenda" },
              ]}
              onChange={(next) => setCalendarSubView(next)}
            />
            {calSnapshot.activeSourceCount === 0 && (
              <span className="tf-muted-note">
                Showing vault tasks. Add an .ics source in Settings → TodoFlow to overlay external events.
              </span>
            )}
          </div>

          {calendarSubView === "grid" ? (
            <TaskCalendarLayout
              tasks={calendarTasks}
              calendarEvents={calSnapshot.events}
              mode={calendarMode}
              weekStartsOnMonday={plugin.settings.weekStartsOnMonday}
              projects={snapshot.projects}
              defaultFilePath={plugin.settings.inboxPath}
              onChangeMode={(m) => updateCurrentViewPrefs({ calendarMode: m })}
              onToggle={handleToggle}
              onOpenDetail={handleOpenDetail}
              onSelectDay={(d) => setSelectedDate(d)}
              onRescheduleTask={async (task, dateStr) => {
                await handleUpdate(task, { dueDate: dateStr });
              }}
              onAddTask={handleAddTask}
            />
          ) : calSnapshot.activeSourceCount === 0 ? (
            <EmptyState
              icon={<Calendar size={28} />}
              title="No calendar sources configured"
              description="Add a Google or Outlook .ics link or local .ics folder in Settings → TodoFlow to view events in Agenda mode."
              actionLabel="Switch to task calendar"
              onAction={() => setCalendarSubView("grid")}
            />
          ) : (
            <>
              {calTodos.length > 0 && (
                <section className="tf-section-group">
                  <div className="tf-section-header">
                    <h3 className="tf-section-title">
                      Calendar Tasks (VTODO){" "}
                      <span className="tf-section-count">{calTodos.length}</span>
                    </h3>
                  </div>
                  <CalendarEventStrip
                    events={[]}
                    todos={calTodos}
                    importedUids={importedUids}
                    onImportEventAsTask={handleImportEventAsTask}
                    onImportTodoAsTask={handleImportTodoAsTask}
                  />
                </section>
              )}

              {dates.length === 0 ? (
                <EmptyState
                  icon={<Calendar size={28} />}
                  title="No calendar events"
                  description="No events found in your active calendars for the current sync window."
                />
              ) : (
                dates.map((dateStr) => {
                  const evs = eventsByDate.get(dateStr) ?? [];
                  return (
                    <section key={dateStr} className="tf-section-group">
                      <div className="tf-section-header">
                        <h3 className="tf-section-title">
                          {formatHumanDate(dateStr, today)} ({dateStr})
                          <span className="tf-section-count">{evs.length}</span>
                        </h3>
                      </div>
                      <CalendarEventStrip
                        events={evs}
                        importedUids={importedUids}
                        onImportEventAsTask={handleImportEventAsTask}
                      />
                    </section>
                  );
                })
              )}
            </>
          )}
        </div>
      );
    }

    if (activeView.kind === "filters") {
      const p1Count = snapshot.tasks.filter(
        (t) => !t.completed && t.priority === 1
      ).length;
      const p2Count = snapshot.tasks.filter(
        (t) => !t.completed && t.priority === 2
      ).length;
      const p3Count = snapshot.tasks.filter(
        (t) => !t.completed && t.priority === 3
      ).length;

      const qFilter = filtersPageSearch.trim().toLowerCase();
      const filteredSaved = savedFilters.filter(
        (f) =>
          !qFilter ||
          f.name.toLowerCase().includes(qFilter) ||
          f.query.toLowerCase().includes(qFilter)
      );
      const filteredLabels = snapshot.labels.filter(
        (lbl) => !qFilter || lbl.name.toLowerCase().includes(qFilter)
      );
      const priorityItems = (
        [
          { p: 1 as Priority, label: "Priority 1 (Urgent)", count: p1Count },
          { p: 2 as Priority, label: "Priority 2 (High)", count: p2Count },
          { p: 3 as Priority, label: "Priority 3 (Medium)", count: p3Count },
        ] as const
      ).filter((item) => !qFilter || item.label.toLowerCase().includes(qFilter));

      const inlineCheck = inlineFilterQuery.trim()
        ? validateFilterQuery(inlineFilterQuery.trim())
        : null;
      const filterColorPresets = [
        "#dc4c3e",
        "#eb8909",
        "#246fe0",
        "#058527",
        "#692ec2",
        "#14aaf5",
        "#808080",
      ];

      return (
        <div className="tf-filters-page">
          <div className="tf-filters-topbar">
            <div className="tf-filters-search-box">
              <Search size={14} className="tf-header-search-icon" aria-hidden="true" />
              <input
                type="text"
                className="tf-header-search-input"
                placeholder="Search filters and labels..."
                aria-label="Search filters and labels"
                value={filtersPageSearch}
                onChange={(e) => setFiltersPageSearch(e.target.value)}
              />
              {filtersPageSearch.trim() && (
                <IconButton
                  size="xs"
                  ariaLabel="Clear filter search"
                  onClick={() => setFiltersPageSearch("")}
                >
                  <X size={12} />
                </IconButton>
              )}
            </div>
            <Button
              variant={inlineFilterOpen ? "secondary" : "primary"}
              size="sm"
              icon={<Plus size={14} />}
              onClick={() => setInlineFilterOpen((v) => !v)}
            >
              {inlineFilterOpen ? "Close" : "Create filter"}
            </Button>
          </div>

          {inlineFilterOpen && (
            <form
              className="tf-inline-filter-card"
              onSubmit={(e) => {
                e.preventDefault();
                const name = inlineFilterName.trim();
                const query = inlineFilterQuery.trim();
                if (!name || !inlineCheck?.valid) return;
                const nextFilter = {
                  id: `filter-${Date.now()}`,
                  name,
                  query,
                  color: inlineFilterColor,
                  favorite: false,
                };
                void plugin.store.saveCustomFilter(nextFilter).then(() => {
                  setInlineFilterName("");
                  setInlineFilterQuery("");
                  setInlineFilterOpen(false);
                  setActiveView({
                    kind: "custom-filter",
                    filterId: nextFilter.id,
                  });
                });
              }}
            >
              <div className="tf-inline-filter-fields">
                <input
                  type="text"
                  className="tf-detail-input"
                  placeholder="Filter name (e.g. Urgent Work)"
                  value={inlineFilterName}
                  onChange={(e) => setInlineFilterName(e.target.value)}
                  required
                />
                <input
                  type="text"
                  className="tf-detail-input"
                  placeholder="Query (e.g. (today | overdue) & p1)"
                  value={inlineFilterQuery}
                  onChange={(e) => setInlineFilterQuery(e.target.value)}
                  required
                />
              </div>
              {inlineCheck && (
                <div
                  className={`tf-filter-status ${
                    inlineCheck.valid ? "is-valid" : "is-error"
                  }`}
                >
                  {inlineCheck.valid
                    ? "Valid filter expression"
                    : inlineCheck.error ?? "Invalid filter syntax"}
                </div>
              )}
              <div className="tf-inline-filter-footer">
                <div className="tf-color-swatches">
                  {filterColorPresets.map((c) => (
                    <button
                      key={c}
                      type="button"
                      className={`tf-color-swatch ${
                        inlineFilterColor === c ? "is-selected" : ""
                      }`}
                      style={{ backgroundColor: c }}
                      aria-label={`Color ${c}`}
                      onClick={() => setInlineFilterColor(c)}
                    />
                  ))}
                </div>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  disabled={!inlineFilterName.trim() || !inlineCheck?.valid}
                >
                  Save filter
                </Button>
              </div>
            </form>
          )}

          <section className="tf-section-group">
            <div className="tf-section-header">
              <h3 className="tf-section-title">
                Custom Filters{" "}
                <span className="tf-section-count">{filteredSaved.length}</span>
              </h3>
            </div>
            {filteredSaved.length === 0 ? (
              <p className="tf-muted-note">
                {qFilter
                  ? `No filters match "${filtersPageSearch}".`
                  : "Create saved queries like (today | overdue) & p1."}
              </p>
            ) : (
              <div className="tf-filter-cards">
                {filteredSaved.map((f) => {
                  const check = validateFilterQuery(f.query);
                  const matchCount =
                    check.valid && check.ast
                      ? snapshot.tasks.filter(
                          (t) =>
                            !t.completed &&
                            evaluateFilterNode(check.ast!, t, {
                              todayStr: today,
                              projectsByPath,
                              inboxPath: plugin.settings.inboxPath,
                            })
                        ).length
                      : 0;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      className="tf-filter-card"
                      style={{ "--tf-card-accent": f.color } as React.CSSProperties}
                      onClick={() =>
                        setActiveView({ kind: "custom-filter", filterId: f.id })
                      }
                    >
                      <Filter size={15} style={{ color: f.color }} />
                      <span className="tf-filter-card-name">{f.name}</span>
                      <code className="tf-filter-query-pill">{f.query}</code>
                      <Badge tone="neutral">{matchCount}</Badge>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {priorityItems.length > 0 && (
            <section className="tf-section-group">
              <div className="tf-section-header">
                <h3 className="tf-section-title">Priority Filters</h3>
              </div>
              <div className="tf-filter-cards">
                {priorityItems.map((item) => (
                  <button
                    key={item.p}
                    type="button"
                    className="tf-filter-card"
                    onClick={() => {
                      setActiveView({ kind: "priority", priority: item.p });
                    }}
                  >
                    <Flag size={16} className={`tf-flag-p${item.p}`} />
                    <span className="tf-filter-card-name">{item.label}</span>
                    <Badge tone={item.p <= 3 ? (`p${item.p}` as "p1" | "p2" | "p3") : "neutral"}>
                      {item.count}
                    </Badge>
                  </button>
                ))}
              </div>
            </section>
          )}

          <section className="tf-section-group">
            <div className="tf-section-header">
              <h3 className="tf-section-title">
                Labels{" "}
                <span className="tf-section-count">{filteredLabels.length}</span>
              </h3>
              {snapshot.labels.length > 0 && (
                <Button
                  variant="ghost"
                  size="xs"
                  onClick={() => setActiveView({ kind: "labels-manager" })}
                >
                  Manage labels
                </Button>
              )}
            </div>
            {filteredLabels.length === 0 ? (
              <p className="tf-muted-note">
                {qFilter
                  ? `No labels match "${filtersPageSearch}".`
                  : "Add #tags to any task in your vault to organize by label."}
              </p>
            ) : (
              <div className="tf-filter-cards">
                {filteredLabels.map((lbl) => {
                  const lblColor =
                    (plugin.settings.labelColors ?? {})[lbl.name];
                  return (
                    <button
                      key={lbl.name}
                      type="button"
                      className="tf-filter-card"
                      style={
                        lblColor
                          ? ({ "--tf-card-accent": lblColor } as React.CSSProperties)
                          : undefined
                      }
                      onClick={() =>
                        setActiveView({ kind: "label", label: lbl.name })
                      }
                    >
                      <span
                        className="tf-hash-symbol"
                        style={lblColor ? { color: lblColor } : undefined}
                      >
                        #
                      </span>
                      <span className="tf-filter-card-name">{lbl.name}</span>
                      <Badge tone="neutral">{lbl.openCount}</Badge>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      );
    }

    if (activeView.kind === "completed") {
      return (
        <CompletedHistoryView
          tasks={snapshot.tasks}
          projects={snapshot.projects}
          projectNameMap={projectNameMap}
          weekStartsOnMonday={plugin.settings.weekStartsOnMonday}
          onUncomplete={(t) => plugin.store.toggleTask(t)}
          onOpenNote={handleOpenNote}
          onOpenDetail={handleOpenDetail}
        />
      );
    }

    if (activeView.kind === "productivity") {
      return (
        <ProductivityView
          tasks={snapshot.tasks}
          weekStartsOnMonday={plugin.settings.weekStartsOnMonday}
          dailyGoal={plugin.settings.dailyGoal ?? 5}
          weeklyGoal={plugin.settings.weeklyGoal ?? 25}
          onOpenHistory={() => setActiveView({ kind: "completed" })}
        />
      );
    }

    if (activeView.kind === "labels-manager") {
      return (
        <LabelsManagerView
          labels={snapshot.labels}
          tasks={snapshot.tasks}
          labelColors={plugin.settings.labelColors ?? {}}
          onSelectLabel={(lbl) => setActiveView({ kind: "label", label: lbl })}
          onSetColor={(lbl, c) => plugin.store.setLabelColor(lbl, c)}
          onRenameLabel={(o, n) => plugin.store.renameLabelVaultWide(o, n)}
          onDeleteLabel={(lbl) => plugin.store.deleteLabelVaultWide(lbl)}
        />
      );
    }

    if (activeView.kind === "templates") {
      return (
        <TemplatesView
          templatesFolder={
            plugin.settings.templatesFolder || "Templates/TodoFlow"
          }
          projects={snapshot.projects}
          inboxPath={plugin.settings.inboxPath}
          listTemplates={() => plugin.store.listTemplateFiles()}
          readTemplate={(f) => plugin.store.readTemplateContent(f)}
          onInstantiateTasks={(f, targetPath, sec, offset) =>
            plugin.store.instantiateTaskTemplate(f, targetPath, sec, offset)
          }
          onInstantiateProject={(f, name, offset) =>
            plugin.store.instantiateProjectTemplate(f, name, offset)
          }
          onOpenProject={(fp) =>
            setActiveView({ kind: "project", filePath: fp })
          }
        />
      );
    }

    if (activeView.kind === "custom-filter") {
      if (!activeFilter) {
        return (
          <EmptyState
            icon={<Filter size={28} />}
            title="Filter not found"
            description="This saved filter may have been deleted."
            actionLabel="Browse Filters & Labels"
            onAction={() => setActiveView({ kind: "filters" })}
          />
        );
      }
      const check = validateFilterQuery(activeFilter.query);
      if (!check.valid || !check.ast) {
        return (
          <EmptyState
            icon={<Filter size={28} />}
            title="Invalid filter query"
            description={check.error ?? "Check the filter syntax and try again."}
            actionLabel="Edit filter"
            onAction={() =>
              new FilterModal(plugin.app, plugin.store, activeFilter).open()
            }
          />
        );
      }
      const ast = check.ast;
      const ctx = {
        todayStr: today,
        projectsByPath,
        inboxPath: plugin.settings.inboxPath,
      };
      const matching = snapshot.tasks.filter((t) =>
        evaluateFilterNode(ast, t, ctx)
      );
      return (
        <>
          <div className="tf-filter-banner">
            <code className="tf-filter-query-pill">{activeFilter.query}</code>
            <button
              type="button"
              className="tf-btn-ghost tf-btn-xs"
              onClick={() =>
                new FilterModal(plugin.app, plugin.store, activeFilter).open()
              }
            >
              <Edit3 size={12} /> Edit filter
            </button>
          </div>
          {renderTaskList(matching, {
            emptyMessage: `No tasks match "${activeFilter.query}".`,
            allowAltLayouts: true,
          })}
        </>
      );
    }

    if (activeView.kind === "priority") {
      const matching = snapshot.tasks.filter(
        (t) => t.priority === activeView.priority
      );
      return renderTaskList(matching, {
        emptyMessage: `No Priority ${activeView.priority} tasks.`,
        allowAltLayouts: true,
      });
    }

    if (activeView.kind === "label") {
      const matching = snapshot.tasks.filter((t) =>
        t.labels.some(
          (l) => l.toLowerCase() === activeView.label.toLowerCase()
        )
      );
      return renderTaskList(matching, {
        defaultLabel: activeView.label,
        emptyMessage: `No tasks tagged #${activeView.label}.`,
        allowAltLayouts: true,
      });
    }

    if (activeView.kind === "project") {
      if (!activeProject) {
        return (
          <EmptyState
            icon={<Folder size={28} />}
            title="Project not found"
            description="This project note may have been renamed, archived, or deleted."
            actionLabel="Go to Inbox"
            onAction={() => setActiveView({ kind: "inbox" })}
          />
        );
      }

      if (effectiveLayout === "calendar") {
        const projTasks = activeProject.sections
          .flatMap((s) => s.tasks)
          .filter(filterTask);
        return (
          <TaskCalendarLayout
            tasks={projTasks}
            calendarEvents={calSnapshot.events}
            mode={calendarMode}
            weekStartsOnMonday={plugin.settings.weekStartsOnMonday}
            projects={snapshot.projects}
            defaultFilePath={activeProject.filePath}
            onChangeMode={(m) => updateCurrentViewPrefs({ calendarMode: m })}
            onToggle={handleToggle}
            onOpenDetail={handleOpenDetail}
            onSelectDay={(d) => setSelectedDate(d)}
            onRescheduleTask={async (task, dateStr) => {
              await handleUpdate(task, { dueDate: dateStr });
            }}
            onAddTask={handleAddTask}
          />
        );
      }

      if (effectiveLayout === "board") {
        if (groupBy !== "none") {
          const projTasks = activeProject.sections
            .flatMap((s) => s.tasks)
            .filter(filterTask);
          const groups = groupTasksList(
            sortTasks(projTasks),
            groupBy,
            today,
            projectNameMap
          );
          return (
            <GroupedBoard
              groups={groups}
              groupBy={groupBy}
              projectNameMap={projectNameMap}
              onToggle={handleToggle}
              onDelete={handleDelete}
              onOpenNote={handleOpenNote}
              onOpenDetail={handleOpenDetail}
              onUpdateTask={async (task, updates) => {
                await handleUpdate(task, updates);
              }}
            />
          );
        }
        return (
          <KanbanBoard
            project={activeProject}
            allProjects={snapshot.projects}
            showCompleted={showCompleted}
            selectedDate={selectedDate}
            onOpenDetail={handleOpenDetail}
            onToggle={handleToggle}
            onDelete={handleDelete}
            onOpenNote={handleOpenNote}
            onMoveToSection={(task, sec) =>
              plugin.store.moveTaskToSection(task, sec)
            }
            onAddSection={(fp, name) => plugin.store.addSection(fp, name)}
            onAddTask={handleAddTask}
            onSelectLabel={(lbl) =>
              setActiveView({ kind: "label", label: lbl })
            }
          />
        );
      }

      if (groupBy !== "none") {
        const projTasks = activeProject.sections.flatMap((s) => s.tasks);
        return renderTaskList(projTasks, {
          showProjectBadge: false,
          defaultFilePath: activeProject.filePath,
        });
      }

      return (
        <div className="tf-project-list">
          {activeProject.sections.map((sec) => {
            const visible = sortTasks(
              sec.tasks.filter((t) => filterTask(t) && !isHiddenByCollapse(t))
            );
            if (sec.headingLine === null && visible.length === 0) return null;
            const secKey = `${activeProject.filePath}::${
              sec.headingLine ?? "__none__"
            }`;
            const secTargetName = sec.headingLine !== null ? sec.name : null;
            const isSecCollapsed = collapsedSections.has(secKey);

            return (
              <section
                key={sec.headingLine ?? "no-section"}
                className={`tf-section-group ${
                  dragOverSection === secKey ? "is-section-drop-target" : ""
                } ${
                  sec.headingLine !== null && sectionDropLine === sec.headingLine
                    ? "is-section-reorder-target"
                    : ""
                }`}
                onDragOver={(e) => {
                  if (
                    draggingSectionLine !== null &&
                    sec.headingLine !== null &&
                    draggingSectionLine !== sec.headingLine
                  ) {
                    e.preventDefault();
                    if (sectionDropLine !== sec.headingLine) {
                      setSectionDropLine(sec.headingLine);
                    }
                    return;
                  }
                  if (!draggingTask) return;
                  e.preventDefault();
                  if (dragOverSection !== secKey) setDragOverSection(secKey);
                }}
                onDragLeave={() => {
                  if (dragOverSection === secKey) setDragOverSection(null);
                  if (sectionDropLine === sec.headingLine) {
                    setSectionDropLine(null);
                  }
                }}
                onDrop={(e) => {
                  if (
                    draggingSectionLine !== null &&
                    sec.headingLine !== null &&
                    draggingSectionLine !== sec.headingLine
                  ) {
                    e.preventDefault();
                    const srcLine = draggingSectionLine;
                    const tgtLine = sec.headingLine;
                    setDraggingSectionLine(null);
                    setSectionDropLine(null);
                    void plugin.store.reorderSection(
                      activeProject.filePath,
                      srcLine,
                      tgtLine,
                      srcLine < tgtLine ? "after" : "before"
                    );
                    return;
                  }
                  if (!draggingTask) return;
                  if (e.defaultPrevented) return;
                  e.preventDefault();
                  const src = draggingTask;
                  setDraggingTask(null);
                  setDragOverSection(null);
                  if (src.filePath === activeProject.filePath) {
                    void plugin.store.moveTaskToSection(src, secTargetName);
                  } else {
                    void plugin.store.moveTaskToFile(
                      src,
                      activeProject.filePath,
                      secTargetName
                    );
                  }
                }}
              >
                {sec.headingLine !== null && (
                  <div className="tf-section-header">
                    <div className="tf-section-header-left">
                      <span
                        className="tf-section-drag-handle"
                        draggable
                        title="Drag to reorder section"
                        onDragStart={() =>
                          setDraggingSectionLine(sec.headingLine)
                        }
                        onDragEnd={() => {
                          setDraggingSectionLine(null);
                          setSectionDropLine(null);
                        }}
                      >
                        <GripVertical size={13} />
                      </span>
                      <button
                        type="button"
                        className="tf-collapse-btn"
                        aria-label={
                          isSecCollapsed ? "Expand section" : "Collapse section"
                        }
                        onClick={() =>
                          setCollapsedSections((prev) => {
                            const next = new Set(prev);
                            if (next.has(secKey)) next.delete(secKey);
                            else next.add(secKey);
                            return next;
                          })
                        }
                      >
                        {isSecCollapsed ? (
                          <ChevronRight size={14} />
                        ) : (
                          <ChevronDown size={14} />
                        )}
                      </button>
                      <h3 className="tf-section-title">
                        {sec.name}
                        <span className="tf-section-count">{visible.length}</span>
                      </h3>
                    </div>

                    <div className="tf-section-menu-wrap">
                      <IconButton
                        size="sm"
                        ariaLabel="Section actions"
                        onClick={() =>
                          setOpenSectionMenu((prev) =>
                            prev === secKey ? null : secKey
                          )
                        }
                      >
                        <MoreHorizontal size={14} />
                      </IconButton>
                      {openSectionMenu === secKey && (
                        <Menu
                          open
                          onClose={() => setOpenSectionMenu(null)}
                          ariaLabel={`Section actions for ${sec.name}`}
                          align="right"
                          className="tf-section-menu"
                        >
                          <MenuItem
                            onClick={() => {
                              setOpenSectionMenu(null);
                              new TextPromptModal(plugin.app, {
                                title: "Rename section",
                                initialValue: sec.name,
                                submitLabel: "Rename",
                                onSubmit: (val) => {
                                  if (sec.headingLine !== null) {
                                    void plugin.store.renameSection(
                                      activeProject.filePath,
                                      sec.headingLine,
                                      val
                                    );
                                  }
                                },
                              }).open();
                            }}
                          >
                            Rename section
                          </MenuItem>
                          <MenuItem
                            onClick={() => {
                              setOpenSectionMenu(null);
                              new TextPromptModal(plugin.app, {
                                title: "Add section above",
                                placeholder: "Section name...",
                                submitLabel: "Add",
                                onSubmit: (val) => {
                                  void plugin.store.insertSection(
                                    activeProject.filePath,
                                    sec.headingLine,
                                    val,
                                    "above"
                                  );
                                },
                              }).open();
                            }}
                          >
                            Add section above
                          </MenuItem>
                          <MenuItem
                            onClick={() => {
                              setOpenSectionMenu(null);
                              new TextPromptModal(plugin.app, {
                                title: "Add section below",
                                placeholder: "Section name...",
                                submitLabel: "Add",
                                onSubmit: (val) => {
                                  void plugin.store.insertSection(
                                    activeProject.filePath,
                                    sec.headingLine,
                                    val,
                                    "below"
                                  );
                                },
                              }).open();
                            }}
                          >
                            Add section below
                          </MenuItem>
                        </Menu>
                      )}
                    </div>
                  </div>
                )}

                {!isSecCollapsed && (
                  <>
                    <div className="tf-task-list">
                      {visible.map((task) => renderTaskRow(task, visible, false))}
                    </div>

                    <InlineTaskComposer
                      projects={snapshot.projects}
                      availableLabels={snapshot.labels}
                      defaultFilePath={activeProject.filePath}
                      defaultSection={sec.headingLine !== null ? sec.name : null}
                      defaultDueDate={selectedDate}
                      compact
                      onAdd={handleAddTask}
                    />
                  </>
                )}
              </section>
            );
          })}

          <div className="tf-add-section-inline">
            <button
              type="button"
              className="tf-inline-trigger"
              onClick={() =>
                new TextPromptModal(plugin.app, {
                  title: "Add section",
                  placeholder: "Section name...",
                  submitLabel: "Add section",
                  onSubmit: (val) => {
                    void plugin.store.addSection(activeProject.filePath, val);
                  },
                }).open()
              }
            >
              <Plus size={14} /> Add section
            </button>
          </div>
        </div>
      );
    }

    return null;
  };

  const visibleViewTasks = useMemo(() => {
    if (!snapshot.isLoaded) return [];
    let base: TaskItem[] = [];
    if (searchQuery.trim()) {
      base = snapshot.tasks;
    } else if (
      selectedDate &&
      (activeView.kind === "today" ||
        activeView.kind === "upcoming" ||
        activeView.kind === "calendar")
    ) {
      base = snapshot.tasks;
    } else if (activeView.kind === "inbox") {
      base = snapshot.inboxProject?.sections.flatMap((s) => s.tasks) ?? [];
    } else if (activeView.kind === "today") {
      base = snapshot.tasks.filter(
        (t) =>
          (t.dueDate !== null && t.dueDate <= today) ||
          (showCompleted && t.completed && t.completedDate === today)
      );
    } else if (activeView.kind === "upcoming") {
      base = snapshot.tasks.filter((t) => !t.completed && t.dueDate !== null);
    } else if (activeView.kind === "custom-filter" && activeFilter) {
      const check = validateFilterQuery(activeFilter.query);
      if (check.valid && check.ast) {
        const ctx = {
          todayStr: today,
          projectsByPath,
          inboxPath: plugin.settings.inboxPath,
        };
        const ast = check.ast;
        base = snapshot.tasks.filter((t) => evaluateFilterNode(ast, t, ctx));
      }
    } else if (activeView.kind === "priority") {
      base = snapshot.tasks.filter((t) => t.priority === activeView.priority);
    } else if (activeView.kind === "label") {
      base = snapshot.tasks.filter((t) =>
        t.labels.some(
          (l) => l.toLowerCase() === activeView.label.toLowerCase()
        )
      );
    } else if (activeView.kind === "project" && activeProject) {
      base = activeProject.sections.flatMap((s) => s.tasks);
    }
    return base.filter(filterTask);
  }, [
    snapshot.isLoaded,
    snapshot.tasks,
    snapshot.inboxProject,
    searchQuery,
    selectedDate,
    activeView,
    activeFilter,
    activeProject,
    showCompleted,
    today,
    projectsByPath,
    plugin.settings.inboxPath,
    priorityFilter,
    labelFilter,
  ]);

  const completedTodayCount = useMemo(
    () =>
      snapshot.tasks.filter(
        (t) => t.completed && t.completedDate === today
      ).length,
    [snapshot.tasks, today]
  );

  const isWideWorkspace =
    effectiveLayout === "board" ||
    effectiveLayout === "calendar" ||
    activeView.kind === "calendar";

  const handleContentDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    if (!draggingTask) return;
    const virt = (e.target as HTMLElement | null)?.closest?.(
      ".tf-virt-scroller"
    ) as HTMLElement | null;
    const scrollEl =
      virt && virt.scrollHeight > virt.clientHeight ? virt : e.currentTarget;
    const rect = scrollEl.getBoundingClientRect();
    const edgeThreshold = 52;
    const y = e.clientY;
    if (y - rect.top < edgeThreshold) {
      scrollEl.scrollTop -= 12;
    } else if (rect.bottom - y < edgeThreshold) {
      scrollEl.scrollTop += 12;
    }
  };

  return (
    <div
      ref={shellRef}
      className="tf-shell"
      data-tf-accent={plugin.settings.themeAccent ?? "todoist"}
      data-tf-density={effectiveDensity}
      data-tf-font-scale={plugin.settings.fontScale ?? "default"}
      data-tf-descriptions={
        plugin.settings.showTaskDescriptions === false ? "hidden" : "shown"
      }
      role="application"
      aria-label="TodoFlow task workspace"
    >
      {sidebarOpen && (
        <div
          className="tf-sidebar-backdrop"
          aria-hidden="true"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {sidebarOpen && (
        <Sidebar
          snapshot={snapshot}
          savedFilters={savedFilters}
          projectsFolder={plugin.settings.projectsFolder}
          labelColors={plugin.settings.labelColors ?? {}}
          dailyGoal={plugin.settings.dailyGoal ?? 5}
          completedTodayCount={completedTodayCount}
          calendarEvents={calSnapshot.events}
          calendarTodos={visibleCalendarTodos}
          calendarCount={
            calSnapshot.events.length +
            calSnapshot.todos.filter((t) => !t.completed).length
          }
          selectedDate={selectedDate}
          weekStartsOnMonday={plugin.settings.weekStartsOnMonday}
          activeView={activeView}
          collapsedSections={collapsedSidebarSections}
          inboxFile={plugin.settings.inboxPath}
          isDraggingTask={draggingTask !== null}
          onToggleSection={handleToggleSidebarSection}
          onSelectDate={(d) => setSelectedDate(d)}
          onSelectView={(v) => {
            setSearchQuery("");
            setSelectedIds(new Set());
            setViewOptionsOpen(false);
            setActiveView(v);
            if (typeof window !== "undefined" && window.innerWidth <= 680) {
              setSidebarOpen(false);
            }
          }}
          onOpenQuickAdd={() => plugin.openQuickAdd(activeView)}
          onOpenCommandSearch={() =>
            plugin.openCommandSearch((v) => setActiveView(v))
          }
          onOpenShortcuts={() => plugin.openShortcutsModal()}
          onCreateProject={async (name, mode, parentFolder) => {
            const created = await plugin.store.createProject(
              name,
              mode,
              parentFolder
            );
            if (created) {
              setActiveView({ kind: "project", filePath: created.filePath });
            }
          }}
          onEditProject={(proj) => {
            new ProjectSettingsModal(plugin.app, plugin.store, proj, {
              onProjectDeleted: () => setActiveView({ kind: "inbox" }),
              onProjectChanged: (nextPath) =>
                setActiveView({ kind: "project", filePath: nextPath }),
            }).open();
          }}
          onCreateFilter={() => {
            new FilterModal(plugin.app, plugin.store, null, (created) => {
              setActiveView({ kind: "custom-filter", filterId: created.id });
            }).open();
          }}
          onEditFilter={(f) => {
            new FilterModal(plugin.app, plugin.store, f).open();
          }}
          onToggleFilterFavorite={(id) => plugin.store.toggleFilterFavorite(id)}
          onDropTaskToFile={handleDropToFile}
        />
      )}

      <main className="tf-main">
        <header className="tf-header">
          <div className="tf-header-left">
            <IconButton
              size="md"
              ariaLabel="Toggle sidebar"
              aria-expanded={sidebarOpen}
              onClick={() => setSidebarOpen((v) => !v)}
            >
              <MenuIcon size={18} />
            </IconButton>

            <div className="tf-header-title-block">
              {activeProject && projectBreadcrumbs.length > 0 && (
                <nav
                  className="tf-header-breadcrumbs"
                  aria-label="Project path"
                >
                  <button
                    type="button"
                    className="tf-breadcrumb-link"
                    onClick={() => setActiveView({ kind: "inbox" })}
                  >
                    Projects
                  </button>
                  {projectBreadcrumbs.map((seg) => (
                    <React.Fragment key={seg}>
                      <span className="tf-breadcrumb-sep" aria-hidden="true">
                        /
                      </span>
                      <span className="tf-breadcrumb-segment">{seg}</span>
                    </React.Fragment>
                  ))}
                </nav>
              )}

              <div className="tf-header-title-row">
                {activeProject?.icon && (
                  <span className="tf-header-project-icon">
                    {activeProject.icon}
                  </span>
                )}
                <h1 className="tf-header-title">{renderHeaderTitle()}</h1>
                {activeView.kind === "today" && !selectedDate && (() => {
                  const totalToday = snapshot.todayCount + completedTodayCount;
                  const ratio = totalToday > 0 ? completedTodayCount / totalToday : 0;
                  const r = 7;
                  const c = 2 * Math.PI * r;
                  const dashOffset = c * (1 - ratio);
                  return (
                    <span className="tf-header-subtitle">
                      <svg
                        className="tf-today-ring"
                        width="18"
                        height="18"
                        viewBox="0 0 18 18"
                        aria-hidden="true"
                      >
                        <circle
                          cx="9"
                          cy="9"
                          r={r}
                          fill="none"
                          stroke="var(--background-modifier-border)"
                          strokeWidth="2.2"
                        />
                        <circle
                          cx="9"
                          cy="9"
                          r={r}
                          fill="none"
                          stroke="var(--tf-today)"
                          strokeWidth="2.2"
                          strokeDasharray={c}
                          strokeDashoffset={dashOffset}
                          strokeLinecap="round"
                          transform="rotate(-90 9 9)"
                        />
                      </svg>
                      <span>
                        {new Date().toLocaleDateString(undefined, {
                          weekday: "short",
                          month: "short",
                          day: "numeric",
                        })}{" "}
                        · {completedTodayCount}/{totalToday} done
                      </span>
                    </span>
                  );
                })()}
                {activeProject && (
                  <IconButton
                    size="sm"
                    ariaLabel="Project actions"
                    onClick={() =>
                      new ProjectSettingsModal(
                        plugin.app,
                        plugin.store,
                        activeProject,
                        {
                          onProjectDeleted: () =>
                            setActiveView({ kind: "inbox" }),
                          onProjectChanged: (nextPath) =>
                            setActiveView({
                              kind: "project",
                              filePath: nextPath,
                            }),
                        }
                      ).open()
                    }
                  >
                    <MoreHorizontal size={16} />
                  </IconButton>
                )}
                {selectedDate && (
                  <button
                    type="button"
                    className="tf-date-filter-pill"
                    onClick={() => setSelectedDate(null)}
                    title="Clear date filter"
                  >
                    <Calendar size={12} />
                    <span>
                      {formatHumanDate(selectedDate, today)} ({selectedDate})
                    </span>
                    <X size={12} />
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="tf-header-right">
            <div className="tf-header-search">
              <Search size={14} className="tf-header-search-icon" aria-hidden="true" />
              <input
                type="text"
                className="tf-header-search-input"
                placeholder="Search tasks..."
                aria-label="Filter visible tasks"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              {searchQuery.trim() && (
                <>
                  <Badge tone="neutral" className="tf-header-search-count">
                    {visibleViewTasks.length}
                  </Badge>
                  <IconButton
                    size="sm"
                    ariaLabel="Clear search"
                    onClick={() => setSearchQuery("")}
                  >
                    <X size={12} />
                  </IconButton>
                </>
              )}
            </div>

            {calSnapshot.activeSourceCount > 0 && (
              <Button
                variant="secondary"
                size="sm"
                icon={
                  <RefreshCw
                    size={14}
                    className={calSnapshot.isSyncing ? "tf-spin" : ""}
                  />
                }
                disabled={calSnapshot.isSyncing}
                onClick={() => void plugin.calendar.syncAll()}
                title={
                  calSnapshot.lastError
                    ? `Calendar warning: ${calSnapshot.lastError}`
                    : calSnapshot.lastSyncedAt
                      ? `Last refreshed ${new Date(
                          calSnapshot.lastSyncedAt
                        ).toLocaleTimeString()}`
                      : "Refresh calendars"
                }
              >
                {calSnapshot.isSyncing ? "Syncing..." : "Refresh"}
              </Button>
            )}

            <div className="tf-view-options-wrap">
              <Button
                variant={
                  viewOptionsOpen ||
                  priorityFilter !== "all" ||
                  labelFilter !== null ||
                  sortBy !== "default" ||
                  groupBy !== "none" ||
                  effectiveDensity !== "comfortable" ||
                  showCompleted
                    ? "secondary"
                    : "ghost"
                }
                size="sm"
                icon={<SlidersHorizontal size={14} />}
                aria-expanded={viewOptionsOpen}
                onClick={() => setViewOptionsOpen((v) => !v)}
              >
                View
              </Button>
              {viewOptionsOpen && (
                <ViewOptionsPopover
                  prefs={currentPrefs}
                  availableLabels={snapshot.labels}
                  supportsCalendarLayout={
                    activeView.kind !== "calendar" &&
                    activeView.kind !== "filters" &&
                    activeView.kind !== "upcoming" &&
                    activeView.kind !== "today"
                  }
                  supportsBoardLayout={
                    activeView.kind !== "calendar" &&
                    activeView.kind !== "filters" &&
                    activeView.kind !== "upcoming" &&
                    activeView.kind !== "today"
                  }
                  showGroupControls={
                    activeView.kind !== "calendar" &&
                    activeView.kind !== "filters"
                  }
                  onUpdatePrefs={updateCurrentViewPrefs}
                  onClose={() => setViewOptionsOpen(false)}
                />
              )}
            </div>
          </div>
        </header>

        <div className="tf-workspace-body">
          <div
            className={`tf-content ${
              isWideWorkspace ? "is-wide-content is-board-content" : ""
            }`}
            onDragOver={handleContentDragOver}
          >
            {renderMainContent()}
          </div>

          {detailTask && (
            <TaskDetailPanel
              task={detailTask}
              subtasks={detailSubtasks}
              projects={snapshot.projects}
              availableLabels={snapshot.labels}
              inboxFile={plugin.settings.inboxPath}
              weekStartsOnMonday={plugin.settings.weekStartsOnMonday}
              timeFormat={plugin.settings.timeFormat ?? "24h"}
              confirmBeforeDelete={plugin.settings.confirmBeforeDelete}
              onClose={() => setDetailTaskId(null)}
              onSelectTask={(t) => setDetailTaskId(t.id)}
              onToggle={handleToggle}
              onUpdate={handleUpdate}
              onMoveToFile={(t, fp, sec) =>
                plugin.store.moveTaskToFile(t, fp, sec)
              }
              onMoveToSection={(t, sec) =>
                plugin.store.moveTaskToSection(t, sec)
              }
              onAddSubtask={handleAddSubtask}
              onChangeIndent={handleChangeIndent}
              onDuplicate={handleDuplicate}
              onDelete={async (t) => {
                setDetailTaskId(null);
                await handleDelete(t);
              }}
              onOpenNote={handleOpenNote}
              onCopyLink={handleCopyLink}
            />
          )}
        </div>

        <BulkActionBar
          selectedCount={selectedIds.size}
          totalVisibleCount={visibleViewTasks.length}
          projects={snapshot.projects}
          inboxFile={plugin.settings.inboxPath}
          onSelectAll={() => {
            setSelectedIds(new Set(visibleViewTasks.map((t) => t.id)));
          }}
          onClearSelection={() => setSelectedIds(new Set())}
          onBulkComplete={async () => {
            const targets = snapshot.tasks.filter((t) => selectedIds.has(t.id));
            setSelectedIds(new Set());
            await plugin.store.bulkComplete(targets);
          }}
          onBulkReschedule={async (dueDate) => {
            const targets = snapshot.tasks.filter((t) => selectedIds.has(t.id));
            setSelectedIds(new Set());
            await plugin.store.bulkUpdate(
              targets,
              { dueDate },
              dueDate
                ? `Rescheduled ${targets.length} tasks`
                : `Cleared date on ${targets.length} tasks`
            );
          }}
          onBulkPriority={async (priority) => {
            const targets = snapshot.tasks.filter((t) => selectedIds.has(t.id));
            setSelectedIds(new Set());
            await plugin.store.bulkUpdate(
              targets,
              { priority },
              `Set priority P${priority} on ${targets.length} tasks`
            );
          }}
          onBulkAddLabel={async (label) => {
            const targets = snapshot.tasks.filter((t) => selectedIds.has(t.id));
            setSelectedIds(new Set());
            await plugin.store.bulkUpdate(
              targets,
              { addLabel: label },
              `Added #${label} to ${targets.length} tasks`
            );
          }}
          onBulkMoveToProject={async (targetFilePath) => {
            const targets = snapshot.tasks.filter((t) => selectedIds.has(t.id));
            setSelectedIds(new Set());
            await plugin.store.bulkMoveToProject(targets, targetFilePath);
          }}
          onBulkDelete={async () => {
            const targets = snapshot.tasks.filter((t) => selectedIds.has(t.id));
            if (targets.length === 0) return;
            const runDelete = async () => {
              setSelectedIds(new Set());
              await plugin.store.bulkDelete(targets);
            };
            if (plugin.settings.confirmBeforeDelete) {
              new ConfirmActionModal(plugin.app, {
                title: "Delete selected tasks",
                body: `Delete ${targets.length} selected ${
                  targets.length === 1 ? "task" : "tasks"
                } from their Markdown files?`,
                confirmLabel: "Delete",
                onConfirm: () => void runDelete(),
              }).open();
            } else {
              await runDelete();
            }
          }}
        />

        <UndoToast
          toast={toast}
          onUndo={async () => {
            await plugin.store.undo();
          }}
          onDismiss={() => plugin.store.undoManager.dismissToast()}
        />
      </main>
    </div>
  );
};
