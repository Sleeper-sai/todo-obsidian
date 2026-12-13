import React, { useMemo, useState } from "react";
import {
  Calendar as CalendarIcon,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  X,
} from "lucide-react";
import {
  formatHumanDate,
  formatLocalDate,
  getTodayStr,
  parseLocalDate,
} from "../../core/dateUtils";
import { CalendarEvent, CalendarTodo, TaskItem } from "../../types";

interface MiniCalendarProps {
  tasks: TaskItem[];
  calendarEvents: CalendarEvent[];
  calendarTodos: CalendarTodo[];
  selectedDate: string | null;
  weekStartsOnMonday: boolean;
  onSelectDate: (dateStr: string | null) => void;
}

export const MiniCalendar: React.FC<MiniCalendarProps> = ({
  tasks,
  calendarEvents,
  calendarTodos,
  selectedDate,
  weekStartsOnMonday,
  onSelectDate,
}) => {
  const today = getTodayStr();
  const [collapsed, setCollapsed] = useState(false);

  const initialAnchor = useMemo(() => {
    const base = selectedDate ? parseLocalDate(selectedDate) : null;
    const d = base ?? new Date();
    return { year: d.getFullYear(), month: d.getMonth() };
  }, []);

  const [viewYear, setViewYear] = useState(initialAnchor.year);
  const [viewMonth, setViewMonth] = useState(initialAnchor.month);

  const taskDates = useMemo(() => {
    const set = new Set<string>();
    for (const t of tasks) {
      if (!t.completed && t.dueDate) {
        set.add(t.dueDate);
      }
    }
    return set;
  }, [tasks]);

  const eventDates = useMemo(() => {
    const set = new Set<string>();
    for (const ev of calendarEvents) {
      set.add(ev.startDate);
    }
    for (const todo of calendarTodos) {
      if (!todo.completed && todo.dueDate) {
        set.add(todo.dueDate);
      }
    }
    return set;
  }, [calendarEvents, calendarTodos]);

  const weekdayHeaders = weekStartsOnMonday
    ? ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"]
    : ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

  const gridDays = useMemo(() => {
    const firstOfMonth = new Date(viewYear, viewMonth, 1);
    const firstDow = firstOfMonth.getDay(); // 0=Sun..6=Sat
    const leadingEmpty = weekStartsOnMonday
      ? (firstDow + 6) % 7
      : firstDow;

    const cells: Array<{
      dateStr: string;
      dayNum: number;
      inCurrentMonth: boolean;
    }> = [];

    const startDate = new Date(viewYear, viewMonth, 1 - leadingEmpty);
    for (let i = 0; i < 42; i++) {
      const d = new Date(
        startDate.getFullYear(),
        startDate.getMonth(),
        startDate.getDate() + i
      );
      cells.push({
        dateStr: formatLocalDate(d),
        dayNum: d.getDate(),
        inCurrentMonth:
          d.getMonth() === viewMonth && d.getFullYear() === viewYear,
      });
    }
    return cells;
  }, [viewYear, viewMonth, weekStartsOnMonday]);

  const monthTitle = new Date(viewYear, viewMonth, 1).toLocaleDateString(
    undefined,
    { month: "short", year: "numeric" }
  );

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const jumpToday = () => {
    const now = new Date();
    setViewYear(now.getFullYear());
    setViewMonth(now.getMonth());
    onSelectDate(today);
  };

  return (
    <div className="tf-mini-cal">
      <div className="tf-mini-cal-toggle-row">
        <button
          type="button"
          className="tf-mini-cal-toggle"
          onClick={() => setCollapsed((v) => !v)}
          aria-expanded={!collapsed}
        >
          {collapsed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
          <CalendarIcon size={13} />
          <span>Calendar</span>
        </button>

        {selectedDate && (
          <button
            type="button"
            className="tf-mini-cal-active-pill"
            onClick={() => onSelectDate(null)}
            title="Clear date filter"
          >
            <span>{formatHumanDate(selectedDate, today)}</span>
            <X size={11} />
          </button>
        )}
      </div>

      {!collapsed && (
        <div className="tf-mini-cal-body">
          <div className="tf-mini-cal-nav">
            <button
              type="button"
              className="tf-icon-btn"
              onClick={goPrevMonth}
              title="Previous month"
            >
              <ChevronLeft size={14} />
            </button>
            <button
              type="button"
              className="tf-mini-cal-month-btn"
              onClick={jumpToday}
              title="Jump to Today"
            >
              {monthTitle}
            </button>
            <button
              type="button"
              className="tf-icon-btn"
              onClick={goNextMonth}
              title="Next month"
            >
              <ChevronRight size={14} />
            </button>
          </div>

          <div className="tf-mini-cal-weekdays">
            {weekdayHeaders.map((wd) => (
              <span key={wd} className="tf-mini-cal-wd">
                {wd}
              </span>
            ))}
          </div>

          <div className="tf-mini-cal-grid">
            {gridDays.map((cell) => {
              const isToday = cell.dateStr === today;
              const isSelected = cell.dateStr === selectedDate;
              const hasTask = taskDates.has(cell.dateStr);
              const hasEvent = eventDates.has(cell.dateStr);

              return (
                <button
                  key={cell.dateStr}
                  type="button"
                  className={`tf-mini-cal-day ${
                    cell.inCurrentMonth ? "" : "is-outside"
                  } ${isToday ? "is-today" : ""} ${
                    isSelected ? "is-selected" : ""
                  }`}
                  onClick={() =>
                    onSelectDate(isSelected ? null : cell.dateStr)
                  }
                  title={cell.dateStr}
                >
                  <span className="tf-mini-cal-num">{cell.dayNum}</span>
                  {(hasTask || hasEvent) && (
                    <span className="tf-mini-cal-dots">
                      {hasTask && <span className="tf-dot is-task" />}
                      {hasEvent && <span className="tf-dot is-event" />}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
