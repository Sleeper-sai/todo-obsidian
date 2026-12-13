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
import { TaskStoreSnapshot } from "../store/taskStore";
import {
  CalendarEvent,
  CalendarTodo,
  Priority,
  TaskItem,
  ViewType,
} from "../types";
import { CalendarEventStrip } from "./components/CalendarEventStrip";
import { InlineTaskComposer } from "./components/InlineTaskComposer";
import { KanbanBoard } from "./components/KanbanBoard";
import { Sidebar } from "./components/Sidebar";
import { TaskRow } from "./components/TaskRow";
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

  useEffect(() => {
    return plugin.store.subscribe(setSnapshot);
  }, [plugin]);

  useEffect(() => {
    return plugin.calendar.subscribe(setCalSnapshot);
  }, [plugin]);

  useEffect(() => {
    setActiveView(initialView);
  }, [initialView]);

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

  const handleToggle = (task: TaskItem) => plugin.store.toggleTask(task);
  const handleUpdate = (
    task: TaskItem,
    updates: Partial<{
      title: string;
      priority: Priority;
      dueDate: string | null;
      recurrence: string | null;
      labels: string[];
    }>
  ) => plugin.store.updateTask(task, updates);
  const handleDelete = (task: TaskItem) => plugin.store.deleteTask(task);
  const handleOpenNote = (task: TaskItem) => plugin.store.openTaskInNote(task);
  const handleAddTask = (params: {
    title: string;
    dueDate: string | null;
    dueTime: string | null;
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
    const filtered = sortTasks(tasks.filter(filterTask));
    return (
      <>
        {filtered.length === 0 ? (
          <div className="tf-empty-state">
            <CheckCircle2 size={32} className="tf-empty-icon" />
            <p>{options?.emptyMessage ?? "All clear! No matching tasks."}</p>
          </div>
        ) : (
          <div className="tf-task-list">
            {filtered.map((task) => (
              <TaskRow
                key={task.id}
                task={task}
                projectName={projectNameMap.get(task.filePath)}
                showProjectBadge={options?.showProjectBadge ?? true}
                confirmBeforeDelete={plugin.settings.confirmBeforeDelete}
                onToggle={handleToggle}
                onUpdate={handleUpdate}
                onDelete={handleDelete}
                onOpenNote={handleOpenNote}
                onSelectLabel={(lbl) =>
                  setActiveView({ kind: "label", label: lbl })
                }
                onSelectProject={(fp) =>
                  setActiveView({ kind: "project", filePath: fp })
                }
              />
            ))}
          </div>
        )}

        <div className="tf-composer-wrapper">
          <InlineTaskComposer
            projects={snapshot.projects}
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
                {dateTasks.map((task) => (
                  <TaskRow
                    key={task.id}
                    task={task}
                    projectName={projectNameMap.get(task.filePath)}
                    confirmBeforeDelete={plugin.settings.confirmBeforeDelete}
                    onToggle={handleToggle}
                    onUpdate={handleUpdate}
                    onDelete={handleDelete}
                    onOpenNote={handleOpenNote}
                    onSelectLabel={(lbl) =>
                      setActiveView({ kind: "label", label: lbl })
                    }
                    onSelectProject={(fp) =>
                      setActiveView({ kind: "project", filePath: fp })
                    }
                  />
                ))}
              </div>
            )}
            <div className="tf-composer-wrapper">
              <InlineTaskComposer
                projects={snapshot.projects}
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

      const rescheduleAll = async () => {
        for (const t of overdue) {
          await handleUpdate(t, { dueDate: today });
        }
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
                <button
                  type="button"
                  className="tf-reschedule-btn"
                  onClick={() => void rescheduleAll()}
                >
                  Reschedule to Today
                </button>
              </div>
              <div className="tf-task-list">
                {overdue.map((task) => (
                  <TaskRow
                    key={task.id}
                    task={task}
                    projectName={projectNameMap.get(task.filePath)}
                    confirmBeforeDelete={plugin.settings.confirmBeforeDelete}
                    onToggle={handleToggle}
                    onUpdate={handleUpdate}
                    onDelete={handleDelete}
                    onOpenNote={handleOpenNote}
                    onSelectLabel={(lbl) =>
                      setActiveView({ kind: "label", label: lbl })
                    }
                    onSelectProject={(fp) =>
                      setActiveView({ kind: "project", filePath: fp })
                    }
                  />
                ))}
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
                {dueToday.map((task) => (
                  <TaskRow
                    key={task.id}
                    task={task}
                    projectName={projectNameMap.get(task.filePath)}
                    confirmBeforeDelete={plugin.settings.confirmBeforeDelete}
                    onToggle={handleToggle}
                    onUpdate={handleUpdate}
                    onDelete={handleDelete}
                    onOpenNote={handleOpenNote}
                    onSelectLabel={(lbl) =>
                      setActiveView({ kind: "label", label: lbl })
                    }
                    onSelectProject={(fp) =>
                      setActiveView({ kind: "project", filePath: fp })
                    }
                  />
                ))}
              </div>
            )}

            <div className="tf-composer-wrapper">
              <InlineTaskComposer
                projects={snapshot.projects}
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
          tasks={snapshot.tasks.filter(filterTask)}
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
            const visible = sec.tasks.filter(filterTask);
            if (sec.headingLine === null && visible.length === 0) return null;

            return (
              <section
                key={sec.headingLine ?? "no-section"}
                className="tf-section-group"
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
                  {visible.map((task) => (
                    <TaskRow
                      key={task.id}
                      task={task}
                      showProjectBadge={false}
                      confirmBeforeDelete={plugin.settings.confirmBeforeDelete}
                      onToggle={handleToggle}
                      onUpdate={handleUpdate}
                      onDelete={handleDelete}
                      onOpenNote={handleOpenNote}
                      onSelectLabel={(lbl) =>
                        setActiveView({ kind: "label", label: lbl })
                      }
                    />
                  ))}
                </div>

                <InlineTaskComposer
                  projects={snapshot.projects}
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
          onSearchChange={(q) => setSearchQuery(q)}
          onSelectDate={(d) => setSelectedDate(d)}
          onSelectView={(v) => {
            setSearchQuery("");
            setPriorityFilter("all");
            setActiveView(v);
          }}
          onOpenQuickAdd={() => plugin.openQuickAdd(activeView)}
          onCreateProject={async (name, mode) => {
            const created = await plugin.store.createProject(name, mode);
            if (created) {
              setActiveView({ kind: "project", filePath: created.filePath });
            }
          }}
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

        <div
          className={`tf-content ${
            activeProject?.defaultDisplayMode === "board"
              ? "is-board-content"
              : ""
          }`}
        >
          {renderMainContent()}
        </div>
      </main>
    </div>
  );
};
