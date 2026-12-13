import React, { useState } from "react";
import { addDays, formatHumanDate, getTodayStr, parseLocalDate } from "../../core/dateUtils";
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

interface UpcomingViewProps {
  tasks: TaskItem[];
  calendarEvents: CalendarEvent[];
  calendarTodos: CalendarTodo[];
  importedUids: Record<string, string>;
  projects: ProjectInfo[];
  projectNameMap: Map<string, string>;
  confirmBeforeDelete: boolean;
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
  const [rescheduleOpen, setRescheduleOpen] = useState(false);
  const today = getTodayStr();
  const openTasks = tasks.filter((t) => !t.completed && t.dueDate !== null);

  const overdue = openTasks
    .filter((t) => t.dueDate! < today)
    .sort((a, b) => a.dueDate!.localeCompare(b.dueDate!) || a.priority - b.priority);

  const days: string[] = [];
  for (let i = 0; i < 14; i++) {
    days.push(addDays(today, i));
  }
  const lastDay = days[days.length - 1];

  const laterTasks = openTasks
    .filter((t) => t.dueDate! > lastDay)
    .sort((a, b) => a.dueDate!.localeCompare(b.dueDate!) || a.priority - b.priority);

  const rescheduleAllOverdueToday = async () => {
    for (const t of overdue) {
      await onUpdate(t, { dueDate: today });
    }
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

      {days.map((dayStr) => {
        const dayTasks = openTasks
          .filter((t) => t.dueDate === dayStr)
          .sort((a, b) => a.priority - b.priority);
        const dayEvents = calendarEvents.filter(
          (ev) => ev.startDate <= dayStr && ev.endDate >= dayStr
        );
        const dayCalTodos = calendarTodos.filter(
          (t) => !t.completed && t.dueDate === dayStr
        );

        return (
          <section key={dayStr} className="tf-section-group">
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
    </div>
  );
};
