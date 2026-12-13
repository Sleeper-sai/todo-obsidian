import React, { useEffect, useMemo, useState } from "react";
import {
  Calendar,
  CheckCircle2,
  Eye,
  EyeOff,
  Flag,
  Folder,
  LayoutGrid,
  List,
  Menu,
  Plus,
  RefreshCw,
  X,
} from "lucide-react";
import type TaskflowPlugin from "../main";
import { CalendarSnapshot } from "../calendar/calendarManager";
import { formatHumanDate, getTodayStr } from "../core/dateUtils";
import { ParentCompleteModal } from "../modals/ParentCompleteModal";
import { TaskStoreSnapshot } from "../store/taskStore";
import { ToastState } from "../store/undoManager";
import {
  CalendarEvent,
  CalendarTodo,
  Priority,
  TaskItem,
  ViewType,
} from "../types";
import { BulkActionBar } from "./components/BulkActionBar";
import { CalendarEventStrip } from "./components/CalendarEventStrip";
import { DatePickerPopover } from "./components/DatePickerPopover";
import { InlineTaskComposer } from "./components/InlineTaskComposer";
import { KanbanBoard } from "./components/KanbanBoard";
import { Sidebar } from "./components/Sidebar";
import { TaskRow } from "./components/TaskRow";
import { UndoToast } from "./components/UndoToast";
import { UpcomingView } from "./components/UpcomingView";

interface TaskflowAppProps {
  plugin: TaskflowPlugin;
  initialView: ViewType;
}

export const TaskflowApp: React.FC<TaskflowAppProps> = ({
  plugin,
  initialView,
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
  const [priorityFilter, setPriorityFilter] = useState<Priority | "all">("all");
  const [showCompleted, setShowCompleted] = useState(
    plugin.settings.showCompletedInViews
  );
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [lastSelectedId, setLastSelectedId] = useState<string | null>(null);
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(() => new Set());
  const [draggingTask, setDraggingTask] = useState<TaskItem | null>(null);
  const [dragOverSection, setDragOverSection] = useState<string | null>(null);
  const [overdueRescheduleOpen, setOverdueRescheduleOpen] = useState(false);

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

  // Undo / Redo keyboard shortcuts inside Taskflow view
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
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
      if (e.key === "Escape" && selectedIds.size > 0) {
        setSelectedIds(new Set());
        return;
      }
      const mod = e.metaKey || e.ctrlKey;
      if (!mod) return;
      const key = e.key.toLowerCase();
      if (key === "z" && !e.shiftKey) {
        e.preventDefault();
        void plugin.store.undo();
      } else if ((key === "z" && e.shiftKey) || key === "y") {
        e.preventDefault();
        void plugin.store.redo();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [plugin, selectedIds.size]);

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

  const projectNameMap = useMemo(() => {
    const map = new Map<string, string>();
    if (snapshot.inboxProject) {
      map.set(snapshot.inboxProject.filePath, "Inbox");
    }
    for (const p of snapshot.projects) {
      map.set(p.filePath, p.name);
    }
    return map;
  }, [snapshot]);

  const filterTask = (task: TaskItem): boolean => {
    if (!showCompleted && task.completed) return false;
    if (selectedDate && task.dueDate !== selectedDate) {
      return false;
    }
    if (priorityFilter !== "all" && task.priority !== priorityFilter) {
      return false;
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchesTitle = task.title.toLowerCase().includes(q);
      const matchesLabel = task.labels.some((l) =>
        l.toLowerCase().includes(q)
      );
      const matchesProject = (projectNameMap.get(task.filePath) ?? "")
        .toLowerCase()
        .includes(q);
      if (!matchesTitle && !matchesLabel && !matchesProject) return false;
    }
    return true;
  };

  const today = getTodayStr();

  const sortTasks = (list: TaskItem[]): TaskItem[] => {
    return [...list].sort((a, b) => {
      if (a.completed !== b.completed) return a.completed ? 1 : -1;
      if (a.dueDate && b.dueDate && a.dueDate !== b.dueDate) {
        return a.dueDate.localeCompare(b.dueDate);
      }
      if (a.dueDate && !b.dueDate) return -1;
      if (!a.dueDate && b.dueDate) return 1;
      if (a.priority !== b.priority) return a.priority - b.priority;
      return a.lineNumber - b.lineNumber;
    });
  };

  const handleToggle = async (task: TaskItem): Promise<void> => {
    if (!task.completed) {
      const openChildren = plugin.store
        .getDescendantTasks(task)
        .filter((c) => !c.completed);
      if (openChildren.length > 0) {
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
  const handleOpenDetail = (task: TaskItem) => plugin.openTaskDetail(task);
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
      weekStartsOnMonday={plugin.settings.weekStartsOnMonday}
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

  const activeProject =
    activeView.kind === "project"
      ? snapshot.projects.find((p) => p.filePath === activeView.filePath) ??
        null
      : null;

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
    }
  ) => {
    const filtered = sortTasks(
      tasks.filter((t) => filterTask(t) && !isHiddenByCollapse(t))
    );
    return (
      <>
        {filtered.length === 0 ? (
          <div className="tf-empty-state">
            <CheckCircle2 size={32} className="tf-empty-icon" />
            <p>{options?.emptyMessage ?? "All clear! No matching tasks."}</p>
          </div>
        ) : (
          <div className="tf-task-list">
            {filtered.map((task) =>
              renderTaskRow(task, filtered, options?.showProjectBadge ?? true)
            )}
          </div>
        )}

        <div className="tf-composer-wrapper">
          <InlineTaskComposer
            projects={snapshot.projects}
            availableLabels={snapshot.labels}
            defaultFilePath={options?.defaultFilePath ?? null}
            defaultDueDate={selectedDate ?? options?.defaultDueDate ?? null}
            defaultLabel={options?.defaultLabel ?? null}
            onAdd={handleAddTask}
          />
        </div>
      </>
    );
  };

  const renderMainContent = () => {
    if (!snapshot.isLoaded) {
      return <div className="tf-loading">Scanning vault tasks...</div>;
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
              <div className="tf-empty-state">
                <CheckCircle2 size={32} className="tf-empty-icon" />
                <p>No tasks scheduled for {formatHumanDate(selectedDate, today)}.</p>
              </div>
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
              <div className="tf-empty-state">
                <CheckCircle2 size={32} className="tf-empty-icon" />
                <p>Enjoy your day! Nothing due today.</p>
              </div>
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
      if (calSnapshot.activeSourceCount === 0) {
        return (
          <div className="tf-empty-state">
            <Calendar size={32} className="tf-empty-icon" />
            <p>
              No calendar sources configured yet. Add a Google or Outlook .ics
              link or local .ics folder in Settings → TodoFlow.
            </p>
          </div>
        );
      }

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

      return (
        <div className="tf-calendar-view">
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
            <div className="tf-empty-state">
              <Calendar size={32} className="tf-empty-icon" />
              <p>No calendar events in the current window.</p>
            </div>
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

      return (
        <div className="tf-filters-page">
          <section className="tf-section-group">
            <h3 className="tf-section-title">Priority Filters</h3>
            <div className="tf-filter-cards">
              {(
                [
                  { p: 1 as Priority, label: "Priority 1 (Urgent)", count: p1Count },
                  { p: 2 as Priority, label: "Priority 2 (High)", count: p2Count },
                  { p: 3 as Priority, label: "Priority 3 (Medium)", count: p3Count },
                ] as const
              ).map((item) => (
                <button
                  key={item.p}
                  type="button"
                  className="tf-filter-card"
                  onClick={() => {
                    setActiveView({ kind: "priority", priority: item.p });
                  }}
                >
                  <Flag size={16} className={`tf-flag-p${item.p}`} />
                  <span>{item.label}</span>
                  <span className="tf-nav-count">{item.count}</span>
                </button>
              ))}
            </div>
          </section>

          <section className="tf-section-group">
            <h3 className="tf-section-title">Labels</h3>
            {snapshot.labels.length === 0 ? (
              <p className="tf-muted-note">
                Add #tags to any task in your vault to organize by label.
              </p>
            ) : (
              <div className="tf-filter-cards">
                {snapshot.labels.map((lbl) => (
                  <button
                    key={lbl.name}
                    type="button"
                    className="tf-filter-card"
                    onClick={() =>
                      setActiveView({ kind: "label", label: lbl.name })
                    }
                  >
                    <span className="tf-hash-symbol">#</span>
                    <span>{lbl.name}</span>
                    <span className="tf-nav-count">{lbl.openCount}</span>
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>
      );
    }

    if (activeView.kind === "priority") {
      const matching = snapshot.tasks.filter(
        (t) => t.priority === activeView.priority
      );
      return renderTaskList(matching, {
        emptyMessage: `No Priority ${activeView.priority} tasks.`,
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
      });
    }

    if (activeView.kind === "project") {
      if (!activeProject) {
        return (
          <div className="tf-empty-state">
            <Folder size={32} className="tf-empty-icon" />
            <p>Project not found or deleted.</p>
          </div>
        );
      }

      if (activeProject.defaultDisplayMode === "board") {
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

      return (
        <div className="tf-project-list">
          {activeProject.sections.map((sec) => {
            const visible = sec.tasks.filter(
              (t) => filterTask(t) && !isHiddenByCollapse(t)
            );
            if (sec.headingLine === null && visible.length === 0) return null;
            const secKey = `${activeProject.filePath}::${
              sec.headingLine ?? "__none__"
            }`;
            const secTargetName = sec.headingLine !== null ? sec.name : null;

            return (
              <section
                key={sec.headingLine ?? "no-section"}
                className={`tf-section-group ${
                  dragOverSection === secKey ? "is-section-drop-target" : ""
                }`}
                onDragOver={(e) => {
                  if (!draggingTask) return;
                  e.preventDefault();
                  if (dragOverSection !== secKey) setDragOverSection(secKey);
                }}
                onDragLeave={() => {
                  if (dragOverSection === secKey) setDragOverSection(null);
                }}
                onDrop={(e) => {
                  if (!draggingTask) return;
                  // Only handle container drop when not handled by child TaskRow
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
                    <h3 className="tf-section-title">
                      {sec.name}
                      <span className="tf-section-count">{visible.length}</span>
                    </h3>
                  </div>
                )}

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
              </section>
            );
          })}

          <div className="tf-add-section-inline">
            <button
              type="button"
              className="tf-inline-trigger"
              onClick={() => {
                const name = `Section ${activeProject.sections.length}`;
                void plugin.store.addSection(activeProject.filePath, name);
              }}
            >
              <Plus size={14} /> Add section
            </button>
          </div>
        </div>
      );
    }

    return null;
  };

  return (
    <div className="tf-shell">
      {sidebarOpen && (
        <Sidebar
          snapshot={snapshot}
          calendarEvents={calSnapshot.events}
          calendarTodos={visibleCalendarTodos}
          calendarCount={calSnapshot.events.length + calSnapshot.todos.filter((t) => !t.completed).length}
          selectedDate={selectedDate}
          weekStartsOnMonday={plugin.settings.weekStartsOnMonday}
          activeView={activeView}
          searchQuery={searchQuery}
          inboxFile={plugin.settings.inboxPath}
          isDraggingTask={draggingTask !== null}
          onSearchChange={(q) => setSearchQuery(q)}
          onSelectDate={(d) => setSelectedDate(d)}
          onSelectView={(v) => {
            setSearchQuery("");
            setPriorityFilter("all");
            setSelectedIds(new Set());
            setActiveView(v);
          }}
          onOpenQuickAdd={() => plugin.openQuickAdd(activeView)}
          onCreateProject={async (name, mode) => {
            const created = await plugin.store.createProject(name, mode);
            if (created) {
              setActiveView({ kind: "project", filePath: created.filePath });
            }
          }}
          onDropTaskToFile={handleDropToFile}
        />
      )}

      <main className="tf-main">
        <header className="tf-header">
          <div className="tf-header-left">
            <button
              type="button"
              className="tf-icon-btn"
              onClick={() => setSidebarOpen((v) => !v)}
              title="Toggle sidebar"
            >
              <Menu size={18} />
            </button>
            <h1 className="tf-header-title">{renderHeaderTitle()}</h1>
            {activeView.kind === "today" && !selectedDate && (
              <span className="tf-header-subtitle">
                {new Date().toLocaleDateString(undefined, {
                  weekday: "short",
                  month: "short",
                  day: "numeric",
                })}
              </span>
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

          <div className="tf-header-right">
            {calSnapshot.activeSourceCount > 0 && (
              <button
                type="button"
                className={`tf-toolbar-btn ${
                  calSnapshot.isSyncing ? "is-syncing" : ""
                }`}
                onClick={() => void plugin.calendar.syncAll()}
                disabled={calSnapshot.isSyncing}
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
                <RefreshCw
                  size={14}
                  className={calSnapshot.isSyncing ? "tf-spin" : ""}
                />
                <span>{calSnapshot.isSyncing ? "Syncing..." : "Refresh"}</span>
              </button>
            )}

            <select
              className="tf-toolbar-select"
              value={priorityFilter}
              onChange={(e) => {
                const val = e.target.value;
                setPriorityFilter(
                  val === "all" ? "all" : (parseInt(val, 10) as Priority)
                );
              }}
              title="Filter by priority"
            >
              <option value="all">All priorities</option>
              <option value={1}>P1 Urgent</option>
              <option value={2}>P2 High</option>
              <option value={3}>P3 Medium</option>
              <option value={4}>P4 Normal</option>
            </select>

            <button
              type="button"
              className={`tf-toolbar-btn ${showCompleted ? "is-active" : ""}`}
              onClick={() => setShowCompleted((v) => !v)}
              title={
                showCompleted ? "Hide completed tasks" : "Show completed tasks"
              }
            >
              {showCompleted ? <Eye size={15} /> : <EyeOff size={15} />}
              <span>Completed</span>
            </button>

            {activeProject && (
              <div className="tf-view-switch" role="group" aria-label="Project layout">
                <button
                  type="button"
                  className={`tf-switch-btn ${
                    activeProject.defaultDisplayMode === "list"
                      ? "is-active"
                      : ""
                  }`}
                  onClick={() =>
                    void plugin.store.setProjectDisplayMode(
                      activeProject.filePath,
                      "list"
                    )
                  }
                  title="List view"
                >
                  <List size={15} />
                  <span>List</span>
                </button>
                <button
                  type="button"
                  className={`tf-switch-btn ${
                    activeProject.defaultDisplayMode === "board"
                      ? "is-active"
                      : ""
                  }`}
                  onClick={() =>
                    void plugin.store.setProjectDisplayMode(
                      activeProject.filePath,
                      "board"
                    )
                  }
                  title="Board view"
                >
                  <LayoutGrid size={15} />
                  <span>Board</span>
                </button>
              </div>
            )}
          </div>
        </header>

        <BulkActionBar
          selectedCount={selectedIds.size}
          totalVisibleCount={snapshot.tasks.filter(filterTask).length}
          projects={snapshot.projects}
          inboxFile={plugin.settings.inboxPath}
          onSelectAll={() => {
            const allFiltered = snapshot.tasks.filter(filterTask);
            setSelectedIds(new Set(allFiltered.map((t) => t.id)));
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
              dueDate ? `Rescheduled ${targets.length} tasks` : `Cleared date on ${targets.length} tasks`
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
            setSelectedIds(new Set());
            await plugin.store.bulkDelete(targets);
          }}
        />

        <div
          className={`tf-content ${
            activeProject?.defaultDisplayMode === "board"
              ? "is-board-content"
              : ""
          }`}
        >
          {renderMainContent()}
        </div>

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
