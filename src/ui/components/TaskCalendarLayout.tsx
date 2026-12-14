import React, { useMemo, useState } from "react";
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Plus,
} from "lucide-react";
import {
  addDays,
  formatLocalDate,
  getTodayStr,
  parseLocalDate,
} from "../../core/dateUtils";
import {
  CalendarEvent,
  CalendarLayoutMode,
  Priority,
  ProjectInfo,
  TaskItem,
} from "../../types";
import { Button, Checkbox, IconButton, Popover, SegmentedControl } from "./primitives";

interface TaskCalendarLayoutProps {
  tasks: TaskItem[];
  calendarEvents?: CalendarEvent[];
  mode: CalendarLayoutMode;
  weekStartsOnMonday: boolean;
  projects: ProjectInfo[];
  defaultFilePath?: string | null;
  onChangeMode: (mode: CalendarLayoutMode) => void;
  onToggle: (task: TaskItem) => Promise<void>;
  onOpenDetail: (task: TaskItem) => void;
  onSelectDay?: (dateStr: string) => void;
  onRescheduleTask: (task: TaskItem, dateStr: string) => Promise<void>;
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
}

const MAX_MONTH_PILLS = 3;

export const TaskCalendarLayout: React.FC<TaskCalendarLayoutProps> = ({
  tasks,
  calendarEvents = [],
  mode,
  weekStartsOnMonday,
  defaultFilePath = null,
  onChangeMode,
  onToggle,
  onOpenDetail,
  onSelectDay,
  onRescheduleTask,
  onAddTask,
}) => {
  const today = getTodayStr();
  const [cursorDate, setCursorDate] = useState(today);
  const [draggingTask, setDraggingTask] = useState<TaskItem | null>(null);
  const [dragOverDay, setDragOverDay] = useState<string | null>(null);
  const [addingForDay, setAddingForDay] = useState<string | null>(null);
  const [overflowDay, setOverflowDay] = useState<string | null>(null);
  const [newTaskTitle, setNewTaskTitle] = useState("");

  const cursorParsed = parseLocalDate(cursorDate) ?? new Date();
  const year = cursorParsed.getFullYear();
  const month = cursorParsed.getMonth();

  const tasksByDate = useMemo(() => {
    const map = new Map<string, TaskItem[]>();
    for (const t of tasks) {
      if (!t.dueDate) continue;
      const list = map.get(t.dueDate) ?? [];
      list.push(t);
      map.set(t.dueDate, list);
    }
    return map;
  }, [tasks]);

  const eventsByDate = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    for (const ev of calendarEvents) {
      let cur = ev.startDate;
      let guard = 0;
      while (cur <= ev.endDate && guard < 14) {
        const list = map.get(cur) ?? [];
        list.push(ev);
        map.set(cur, list);
        cur = addDays(cur, 1);
        guard++;
      }
    }
    return map;
  }, [calendarEvents]);

  const unscheduled = useMemo(
    () => tasks.filter((t) => !t.dueDate),
    [tasks]
  );

  const days = useMemo(() => {
    if (mode === "week") {
      const dow = cursorParsed.getDay();
      const offsetToStart = weekStartsOnMonday ? (dow + 6) % 7 : dow;
      const startStr = addDays(cursorDate, -offsetToStart);
      const out: { dateStr: string; inMonth: boolean }[] = [];
      for (let i = 0; i < 7; i++) {
        out.push({ dateStr: addDays(startStr, i), inMonth: true });
      }
      return out;
    }

    // Month view (6 rows max, full weeks)
    const firstOfMonth = new Date(year, month, 1);
    const firstDow = firstOfMonth.getDay();
    const lead = weekStartsOnMonday ? (firstDow + 6) % 7 : firstDow;
    const gridStartStr = addDays(formatLocalDate(firstOfMonth), -lead);
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const totalCells = Math.ceil((lead + daysInMonth) / 7) * 7;
    const out: { dateStr: string; inMonth: boolean }[] = [];
    for (let i = 0; i < totalCells; i++) {
      const dStr = addDays(gridStartStr, i);
      const d = parseLocalDate(dStr);
      out.push({
        dateStr: dStr,
        inMonth: d ? d.getMonth() === month : true,
      });
    }
    return out;
  }, [mode, cursorDate, cursorParsed, year, month, weekStartsOnMonday]);

  const headerTitle = useMemo(() => {
    if (mode === "week" && days.length === 7) {
      const first = parseLocalDate(days[0].dateStr);
      const last = parseLocalDate(days[6].dateStr);
      if (first && last) {
        return `${first.toLocaleDateString(undefined, {
          month: "short",
          day: "numeric",
        })} – ${last.toLocaleDateString(undefined, {
          month: "short",
          day: "numeric",
          year: "numeric",
        })}`;
      }
    }
    return new Date(year, month, 1).toLocaleDateString(undefined, {
      month: "long",
      year: "numeric",
    });
  }, [mode, days, year, month]);

  const weekdayLabels = weekStartsOnMonday
    ? ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
    : ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  const stepPeriod = (dir: -1 | 1) => {
    if (mode === "week") {
      setCursorDate(addDays(cursorDate, dir * 7));
    } else {
      const next = new Date(year, month + dir, 1);
      setCursorDate(formatLocalDate(next));
    }
  };

  const handleQuickAddSubmit = async (e: React.FormEvent, dateStr: string) => {
    e.preventDefault();
    const clean = newTaskTitle.trim();
    if (!clean) return;
    setNewTaskTitle("");
    setAddingForDay(null);
    await onAddTask({
      title: clean,
      dueDate: dateStr,
      dueTime: null,
      priority: 4,
      labels: [],
      recurrence: null,
      filePath: defaultFilePath,
      section: null,
    });
  };

  return (
    <div className="tf-cal-layout">
      <div className="tf-cal-layout-bar">
        <div className="tf-cal-layout-nav">
          <Button
            variant="secondary"
            size="xs"
            onClick={() => setCursorDate(today)}
          >
            Today
          </Button>
          <IconButton
            size="xs"
            ariaLabel="Previous period"
            onClick={() => stepPeriod(-1)}
          >
            <ChevronLeft size={15} />
          </IconButton>
          <IconButton
            size="xs"
            ariaLabel="Next period"
            onClick={() => stepPeriod(1)}
          >
            <ChevronRight size={15} />
          </IconButton>
          <h3 className="tf-cal-layout-title">{headerTitle}</h3>
        </div>

        <SegmentedControl
          ariaLabel="Calendar granularity"
          size="xs"
          value={mode}
          options={[
            { value: "month", label: "Month" },
            { value: "week", label: "Week" },
          ]}
          onChange={onChangeMode}
        />
      </div>

      <div className={`tf-cal-grid is-${mode}`}>
        {weekdayLabels.map((lbl) => (
          <div key={lbl} className="tf-cal-grid-wd">
            {lbl}
          </div>
        ))}

        {days.map(({ dateStr, inMonth }) => {
          const dayTasks = tasksByDate.get(dateStr) ?? [];
          const dayEvents = eventsByDate.get(dateStr) ?? [];
          const d = parseLocalDate(dateStr);
          const isToday = dateStr === today;
          const isDrop = dragOverDay === dateStr;
          const totalItems = dayEvents.length + dayTasks.length;
          const cap = mode === "month" ? MAX_MONTH_PILLS : Number.MAX_SAFE_INTEGER;
          const visibleEvents = dayEvents.slice(0, cap);
          const remainingSlots = Math.max(0, cap - visibleEvents.length);
          const visibleTasks = dayTasks.slice(0, remainingSlots);
          const hiddenCount = Math.max(
            0,
            totalItems - visibleEvents.length - visibleTasks.length
          );

          return (
            <div
              key={dateStr}
              className={`tf-cal-cell ${inMonth ? "" : "is-outside"} ${
                isToday ? "is-today" : ""
              } ${isDrop ? "is-drop-target" : ""}`}
              onDragOver={(e) => {
                if (!draggingTask) return;
                e.preventDefault();
                if (dragOverDay !== dateStr) setDragOverDay(dateStr);
              }}
              onDragLeave={() => {
                if (dragOverDay === dateStr) setDragOverDay(null);
              }}
              onDrop={(e) => {
                e.preventDefault();
                setDragOverDay(null);
                if (!draggingTask) return;
                const src = draggingTask;
                setDraggingTask(null);
                if (src.dueDate !== dateStr) {
                  void onRescheduleTask(src, dateStr);
                }
              }}
            >
              <div className="tf-cal-cell-header">
                {onSelectDay ? (
                  <button
                    type="button"
                    className={`tf-cal-cell-num is-clickable ${isToday ? "is-today" : ""}`}
                    title={`Filter to ${dateStr}`}
                    onClick={() => onSelectDay(dateStr)}
                  >
                    {d?.getDate() ?? dateStr.slice(8)}
                  </button>
                ) : (
                  <span className={`tf-cal-cell-num ${isToday ? "is-today" : ""}`}>
                    {d?.getDate() ?? dateStr.slice(8)}
                  </span>
                )}
                <IconButton
                  size="xs"
                  ariaLabel={`Add task on ${dateStr}`}
                  className="tf-cal-cell-add"
                  onClick={() => {
                    setAddingForDay(dateStr);
                    setNewTaskTitle("");
                  }}
                >
                  <Plus size={12} />
                </IconButton>
              </div>

              {addingForDay === dateStr && (
                <form
                  className="tf-cal-cell-form"
                  onSubmit={(e) => void handleQuickAddSubmit(e, dateStr)}
                >
                  <input
                    type="text"
                    placeholder="Task..."
                    value={newTaskTitle}
                    onChange={(e) => setNewTaskTitle(e.target.value)}
                    autoFocus
                    onKeyDown={(e) => {
                      if (e.key === "Escape") setAddingForDay(null);
                    }}
                    className="tf-input-sm"
                  />
                </form>
              )}

              <div className="tf-cal-cell-tasks">
                {visibleEvents.map((ev) => (
                  <div
                    key={`ev-${ev.id}-${dateStr}`}
                    className={`tf-cal-pill is-event is-${ev.provider}`}
                    title={ev.calendarName ? `${ev.calendarName}: ${ev.title}` : ev.title}
                  >
                    <Calendar size={10} className="tf-cal-pill-ev-icon" />
                    <span className="tf-cal-pill-title">
                      {ev.startTime ? `${ev.startTime} ` : ""}
                      {ev.title}
                    </span>
                  </div>
                ))}

                {visibleTasks.map((task) => (
                  <div
                    key={task.id}
                    className={`tf-cal-pill is-p${task.priority} ${
                      task.completed ? "is-completed" : ""
                    }`}
                    draggable
                    onDragStart={() => setDraggingTask(task)}
                    onDragEnd={() => {
                      setDraggingTask(null);
                      setDragOverDay(null);
                    }}
                  >
                    <Checkbox
                      variant="priority"
                      priority={task.priority}
                      checked={task.completed}
                      ariaLabel={task.completed ? "Mark incomplete" : "Complete task"}
                      onChange={(e) => {
                        e.stopPropagation();
                        void onToggle(task);
                      }}
                    />
                    <button
                      type="button"
                      className="tf-cal-pill-title"
                      onClick={() => onOpenDetail(task)}
                    >
                      {task.dueTime ? `${task.dueTime} ` : ""}
                      {task.title}
                    </button>
                  </div>
                ))}

                {hiddenCount > 0 && (
                  <div className="tf-cal-more-wrap">
                    <button
                      type="button"
                      className="tf-cal-more-btn"
                      onClick={() =>
                        setOverflowDay((prev) =>
                          prev === dateStr ? null : dateStr
                        )
                      }
                    >
                      +{hiddenCount} more
                    </button>
                    {overflowDay === dateStr && (
                      <Popover
                        open
                        onClose={() => setOverflowDay(null)}
                        ariaLabel={`All items on ${dateStr}`}
                        align="left"
                        className="tf-cal-more-popover"
                      >
                        <div className="tf-cal-more-popover-header">
                          <span>{dateStr}</span>
                          <span className="tf-section-count">{totalItems}</span>
                        </div>
                        <div className="tf-cal-more-popover-list">
                          {dayEvents.map((ev) => (
                            <div
                              key={`pop-ev-${ev.id}`}
                              className={`tf-cal-pill is-event is-${ev.provider}`}
                            >
                              <Calendar size={10} />
                              <span className="tf-cal-pill-title">
                                {ev.startTime ? `${ev.startTime} ` : ""}
                                {ev.title}
                              </span>
                            </div>
                          ))}
                          {dayTasks.map((task) => (
                            <div
                              key={`pop-t-${task.id}`}
                              className={`tf-cal-pill is-p${task.priority} ${
                                task.completed ? "is-completed" : ""
                              }`}
                            >
                              <Checkbox
                                variant="priority"
                                priority={task.priority}
                                checked={task.completed}
                                ariaLabel={task.completed ? "Mark incomplete" : "Complete task"}
                                onChange={() => void onToggle(task)}
                              />
                              <button
                                type="button"
                                className="tf-cal-pill-title"
                                onClick={() => {
                                  setOverflowDay(null);
                                  onOpenDetail(task);
                                }}
                              >
                                {task.dueTime ? `${task.dueTime} ` : ""}
                                {task.title}
                              </button>
                            </div>
                          ))}
                        </div>
                      </Popover>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {unscheduled.length > 0 && (
        <div className="tf-cal-unscheduled">
          <div className="tf-cal-unscheduled-title">
            Unscheduled ({unscheduled.length} — drag onto a day to schedule)
          </div>
          <div className="tf-cal-unscheduled-list">
            {unscheduled.map((task) => (
              <div
                key={task.id}
                className={`tf-cal-pill is-p${task.priority}`}
                draggable
                onDragStart={() => setDraggingTask(task)}
                onDragEnd={() => {
                  setDraggingTask(null);
                  setDragOverDay(null);
                }}
              >
                <button
                  type="button"
                  className="tf-cal-pill-title"
                  onClick={() => onOpenDetail(task)}
                >
                  {task.title}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
