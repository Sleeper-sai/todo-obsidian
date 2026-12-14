import React, { useEffect, useMemo, useRef, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import {
  addDays,
  formatHumanDate,
  formatLocalDate,
  getTodayStr,
  parseLocalDate,
} from "../../core/dateUtils";
import {
  CalendarEvent,
  CalendarTodo,
  Priority,
  ProjectInfo,
  TaskItem,
} from "../../types";
import { CalendarEventStrip } from "./CalendarEventStrip";
import { DatePickerPopover } from "./DatePickerPopover";
import { InlineTaskComposer } from "./InlineTaskComposer";
import { TaskRow } from "./TaskRow";
import { Badge, Button, EmptyState, IconButton } from "./primitives";

interface UpcomingViewProps {
  tasks: TaskItem[];
  calendarEvents: CalendarEvent[];
  calendarTodos: CalendarTodo[];
  importedUids: Record<string, string>;
  projects: ProjectInfo[];
  projectNameMap: Map<string, string>;
  confirmBeforeDelete: boolean;
  draggingTask?: TaskItem | null;
  onToggle: (task: TaskItem) => Promise<void>;
  onUpdate: (
    task: TaskItem,
    updates: Partial<{
      title: string;
      priority: Priority;
      dueDate: string | null;
      recurrence: string | null;
      labels: string[];
    }>
  ) => Promise<void>;
  onDelete: (task: TaskItem) => Promise<void>;
  onOpenNote: (task: TaskItem) => Promise<void>;
  onImportEventAsTask: (event: CalendarEvent) => Promise<void>;
  onImportTodoAsTask: (todo: CalendarTodo) => Promise<void>;
  onAddTask: (params: {
    title: string;
    dueDate: string | null;
    dueTime: string | null;
    priority: Priority;
    labels: string[];
    recurrence: string | null;
    filePath: string | null;
    section: string | null;
  }) => Promise<void>;
  onSelectLabel: (label: string) => void;
  onSelectProject: (filePath: string) => void;
  weekStartsOnMonday?: boolean;
  onRescheduleTasks?: (tasks: TaskItem[], dueDate: string | null) => Promise<void>;
  renderTaskRow?: (task: TaskItem, list: TaskItem[]) => React.ReactNode;
}

export const UpcomingView: React.FC<UpcomingViewProps> = ({
  tasks,
  calendarEvents,
  calendarTodos,
  importedUids,
  projects,
  projectNameMap,
  confirmBeforeDelete,
  draggingTask = null,
  onToggle,
  onUpdate,
  onDelete,
  onOpenNote,
  onImportEventAsTask,
  onImportTodoAsTask,
  onAddTask,
  onSelectLabel,
  onSelectProject,
  weekStartsOnMonday = true,
  onRescheduleTasks,
  renderTaskRow,
}) => {
  const today = getTodayStr();
  const [stripAnchor, setStripAnchor] = useState(today);
  const [focusedDay, setFocusedDay] = useState(today);
  const [rescheduleOpen, setRescheduleOpen] = useState(false);
  const [dragOverDate, setDragOverDate] = useState<string | null>(null);
  const daySectionRefs = useRef<Map<string, HTMLElement>>(new Map());
  const scrollTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (scrollTimerRef.current !== null) {
        window.clearTimeout(scrollTimerRef.current);
      }
    };
  }, []);

  const openTasks = useMemo(
    () => tasks.filter((t) => !t.completed && t.dueDate !== null),
    [tasks]
  );

  const overdue = useMemo(
    () =>
      openTasks
        .filter((t) => t.dueDate! < today)
        .sort(
          (a, b) =>
            a.dueDate!.localeCompare(b.dueDate!) || a.priority - b.priority
        ),
    [openTasks, today]
  );

  // Horizontal 7-day strip starting at the week containing stripAnchor
  const weekStripDays = useMemo(() => {
    const anchorDate = parseLocalDate(stripAnchor) ?? new Date();
    const dow = anchorDate.getDay();
    const offsetToWeekStart = weekStartsOnMonday ? (dow + 6) % 7 : dow;
    const weekStart = addDays(stripAnchor, -offsetToWeekStart);
    const out: string[] = [];
    for (let i = 0; i < 7; i++) {
      out.push(addDays(weekStart, i));
    }
    return out;
  }, [stripAnchor, weekStartsOnMonday]);

  const agendaDays = useMemo(() => {
    const start = stripAnchor < today ? today : stripAnchor;
    const out: string[] = [];
    for (let i = 0; i < 14; i++) {
      out.push(addDays(start, i));
    }
    return out;
  }, [stripAnchor, today]);

  const lastAgendaDay = agendaDays[agendaDays.length - 1];

  const laterTasks = useMemo(
    () =>
      openTasks
        .filter((t) => t.dueDate! > lastAgendaDay)
        .sort(
          (a, b) =>
            a.dueDate!.localeCompare(b.dueDate!) || a.priority - b.priority
        ),
    [openTasks, lastAgendaDay]
  );

  const countByDate = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of openTasks) {
      if (!t.dueDate) continue;
      map.set(t.dueDate, (map.get(t.dueDate) ?? 0) + 1);
    }
    return map;
  }, [openTasks]);

  const anchorMonthValue = stripAnchor.slice(0, 7);

  const handleMonthJump = (ym: string) => {
    const match = /^(\d{4})-(\d{2})$/.exec(ym);
    if (!match) return;
    const year = parseInt(match[1], 10);
    const month0 = parseInt(match[2], 10) - 1;
    const firstStr = formatLocalDate(new Date(year, month0, 1));
    setStripAnchor(firstStr);
    setFocusedDay(firstStr);
  };

  const scrollToDay = (dayStr: string) => {
    setFocusedDay(dayStr);
    if (dayStr < agendaDays[0] || dayStr > lastAgendaDay) {
      setStripAnchor(dayStr);
    }
    if (scrollTimerRef.current !== null) {
      window.clearTimeout(scrollTimerRef.current);
    }
    scrollTimerRef.current = window.setTimeout(() => {
      scrollTimerRef.current = null;
      const el = daySectionRefs.current.get(dayStr);
      el?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 10);
  };

  const resolveDraggedTask = (e: React.DragEvent): TaskItem | null => {
    if (draggingTask) return draggingTask;
    const id = e.dataTransfer.getData("text/plain");
    if (!id) return null;
    return tasks.find((t) => t.id === id) ?? null;
  };

  const handleDropOnDay = async (e: React.DragEvent, targetDay: string) => {
    e.preventDefault();
    setDragOverDate(null);
    const task = resolveDraggedTask(e);
    if (!task || task.dueDate === targetDay) return;
    await onUpdate(task, { dueDate: targetDay });
  };

  const formatDayHeader = (dateStr: string): string => {
    const d = parseLocalDate(dateStr);
    if (!d) return dateStr;
    const monthDay = d.toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
    });
    const weekday = d.toLocaleDateString(undefined, { weekday: "long" });
    const label = formatHumanDate(dateStr, today);
    if (label === "Today" || label === "Tomorrow") {
      return `${monthDay} · ${label} · ${weekday}`;
    }
    return `${monthDay} · ${weekday}`;
  };

  return (
    <div className="tf-upcoming-list">
      {/* Horizontal Week / Day Strip with Month Jump & Drag-to-Reschedule */}
      <div className="tf-upcoming-strip-card">
        <div className="tf-upcoming-strip-controls">
          <div className="tf-upcoming-month-wrap">
            <input
              type="month"
              className="tf-upcoming-month-input"
              value={anchorMonthValue}
              onChange={(e) => handleMonthJump(e.target.value)}
              aria-label="Jump to month"
            />
          </div>

          <div className="tf-upcoming-week-nav">
            <Button
              variant="secondary"
              size="xs"
              onClick={() => {
                setStripAnchor(today);
                setFocusedDay(today);
              }}
            >
              Today
            </Button>
            <IconButton
              size="xs"
              ariaLabel="Previous week"
              onClick={() => setStripAnchor(addDays(stripAnchor, -7))}
            >
              <ChevronLeft size={15} />
            </IconButton>
            <IconButton
              size="xs"
              ariaLabel="Next week"
              onClick={() => setStripAnchor(addDays(stripAnchor, 7))}
            >
              <ChevronRight size={15} />
            </IconButton>
          </div>
        </div>

        <div className="tf-upcoming-strip-days">
          {weekStripDays.map((dayStr) => {
            const d = parseLocalDate(dayStr);
            const count = countByDate.get(dayStr) ?? 0;
            const isToday = dayStr === today;
            const isPast = dayStr < today;
            const isFocused = dayStr === focusedDay;
            const isDrop = dragOverDate === `strip:${dayStr}`;

            return (
              <button
                key={dayStr}
                type="button"
                className={`tf-upcoming-day-pill ${isToday ? "is-today" : ""} ${
                  isFocused ? "is-focused" : ""
                } ${isPast ? "is-past" : ""} ${isDrop ? "is-drop-target" : ""}`}
                onClick={() => scrollToDay(dayStr)}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (dragOverDate !== `strip:${dayStr}`) {
                    setDragOverDate(`strip:${dayStr}`);
                  }
                }}
                onDragLeave={() => {
                  if (dragOverDate === `strip:${dayStr}`) {
                    setDragOverDate(null);
                  }
                }}
                onDrop={(e) => void handleDropOnDay(e, dayStr)}
              >
                <span className="tf-strip-wd">
                  {d?.toLocaleDateString(undefined, { weekday: "short" })}
                </span>
                <span className="tf-strip-num">
                  {d?.getDate() ?? dayStr.slice(8)}
                </span>
                <span className="tf-strip-dots" aria-hidden="true">
                  {Array.from({ length: Math.min(3, count) }).map((_, i) => (
                    <span key={i} className="tf-strip-dot" />
                  ))}
                </span>
                {count > 0 && (
                  <Badge tone={isToday ? "accent" : "neutral"} className="tf-strip-count">
                    {count}
                  </Badge>
                )}
              </button>
            );
          })}
        </div>
      </div>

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
                onClick={() => setRescheduleOpen((v) => !v)}
              >
                Reschedule
              </button>
              {rescheduleOpen && (
                <DatePickerPopover
                  dueDate={today}
                  weekStartsOnMonday={weekStartsOnMonday}
                  hideTimeAndRepeat
                  title={`Reschedule ${overdue.length} overdue`}
                  onApply={async ({ dueDate }) => {
                    if (onRescheduleTasks) {
                      await onRescheduleTasks(overdue, dueDate);
                    } else {
                      for (const t of overdue) {
                        await onUpdate(t, { dueDate });
                      }
                    }
                  }}
                  onClose={() => setRescheduleOpen(false)}
                />
              )}
            </div>
          </div>
          <div className="tf-task-list">
            {overdue.map((task) =>
              renderTaskRow ? (
                renderTaskRow(task, overdue)
              ) : (
                <TaskRow
                  key={task.id}
                  task={task}
                  projectName={projectNameMap.get(task.filePath)}
                  confirmBeforeDelete={confirmBeforeDelete}
                  onToggle={onToggle}
                  onUpdate={onUpdate}
                  onDelete={onDelete}
                  onOpenNote={onOpenNote}
                  onSelectLabel={onSelectLabel}
                  onSelectProject={onSelectProject}
                />
              )
            )}
          </div>
        </section>
      )}

      {agendaDays.map((dayStr) => {
        const dayTasks = openTasks
          .filter((t) => t.dueDate === dayStr)
          .sort((a, b) => a.priority - b.priority);
        const dayEvents = calendarEvents.filter(
          (ev) => ev.startDate <= dayStr && ev.endDate >= dayStr
        );
        const dayCalTodos = calendarTodos.filter(
          (t) => !t.completed && t.dueDate === dayStr
        );
        const isSectionDrop = dragOverDate === `sec:${dayStr}`;

        return (
          <section
            key={dayStr}
            ref={(el) => {
              if (el) daySectionRefs.current.set(dayStr, el);
              else daySectionRefs.current.delete(dayStr);
            }}
            className={`tf-section-group ${
              isSectionDrop ? "is-section-drop-target" : ""
            }`}
            onDragOver={(e) => {
              e.preventDefault();
              if (dragOverDate !== `sec:${dayStr}`) {
                setDragOverDate(`sec:${dayStr}`);
              }
            }}
            onDragLeave={() => {
              if (dragOverDate === `sec:${dayStr}`) setDragOverDate(null);
            }}
            onDrop={(e) => {
              if (e.defaultPrevented) return;
              void handleDropOnDay(e, dayStr);
            }}
          >
            <div className="tf-section-header">
              <h3 className="tf-section-title">
                {formatDayHeader(dayStr)}
                {dayTasks.length > 0 && (
                  <span className="tf-section-count">{dayTasks.length}</span>
                )}
              </h3>
            </div>
            <CalendarEventStrip
              events={dayEvents}
              todos={dayCalTodos}
              importedUids={importedUids}
              onImportEventAsTask={onImportEventAsTask}
              onImportTodoAsTask={onImportTodoAsTask}
            />
            <div className="tf-task-list">
              {dayTasks.map((task) =>
                renderTaskRow ? (
                  renderTaskRow(task, dayTasks)
                ) : (
                  <TaskRow
                    key={task.id}
                    task={task}
                    projectName={projectNameMap.get(task.filePath)}
                    confirmBeforeDelete={confirmBeforeDelete}
                    onToggle={onToggle}
                    onUpdate={onUpdate}
                    onDelete={onDelete}
                    onOpenNote={onOpenNote}
                    onSelectLabel={onSelectLabel}
                    onSelectProject={onSelectProject}
                  />
                )
              )}
            </div>
            <InlineTaskComposer
              projects={projects}
              defaultDueDate={dayStr}
              compact
              onAdd={onAddTask}
            />
          </section>
        );
      })}

      {laterTasks.length > 0 && (
        <section className="tf-section-group">
          <div className="tf-section-header">
            <h3 className="tf-section-title">
              Later <span className="tf-section-count">{laterTasks.length}</span>
            </h3>
          </div>
          <div className="tf-task-list">
            {laterTasks.map((task) =>
              renderTaskRow ? (
                renderTaskRow(task, laterTasks)
              ) : (
                <TaskRow
                  key={task.id}
                  task={task}
                  projectName={projectNameMap.get(task.filePath)}
                  confirmBeforeDelete={confirmBeforeDelete}
                  onToggle={onToggle}
                  onUpdate={onUpdate}
                  onDelete={onDelete}
                  onOpenNote={onOpenNote}
                  onSelectLabel={onSelectLabel}
                  onSelectProject={onSelectProject}
                />
              )
            )}
          </div>
        </section>
      )}
      {openTasks.length === 0 &&
        calendarEvents.length === 0 &&
        calendarTodos.length === 0 && (
          <EmptyState
            icon={<CalendarDays size={30} />}
            title="Nothing scheduled ahead"
            description="Drag tasks onto any day above or add a due date below to plan your upcoming days."
          />
        )}
    </div>
  );
};
