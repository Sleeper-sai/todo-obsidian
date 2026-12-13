import React from "react";
import {
  Calendar,
  CheckSquare,
  ExternalLink,
  Flag,
  MapPin,
  PlusCircle,
} from "lucide-react";
import { CalendarEvent, CalendarTodo } from "../../types";

interface CalendarEventStripProps {
  events: CalendarEvent[];
  todos?: CalendarTodo[];
  importedUids: Record<string, string>;
  onImportEventAsTask: (event: CalendarEvent) => Promise<void>;
  onImportTodoAsTask?: (todo: CalendarTodo) => Promise<void>;
}

const PROVIDER_LABELS = {
  google: "Google",
  microsoft: "Outlook",
  local: "Local",
  india: "India Holiday",
} as const;

export const CalendarEventStrip: React.FC<CalendarEventStripProps> = ({
  events,
  todos = [],
  importedUids,
  onImportEventAsTask,
  onImportTodoAsTask,
}) => {
  if (events.length === 0 && todos.length === 0) return null;

  return (
    <div className="tf-cal-strip">
      {events.map((ev) => {
        const isImported = ev.uid in importedUids;
        const timeText = ev.isAllDay
          ? "All day"
          : ev.startTime
            ? `${ev.startTime}${ev.endTime ? ` – ${ev.endTime}` : ""}`
            : "";

        return (
          <div
            key={ev.id}
            className={`tf-cal-event-card is-${ev.provider}`}
            style={ev.color ? { borderLeftColor: ev.color } : undefined}
          >
            <div className="tf-cal-event-main">
              <div className="tf-cal-event-top">
                <span className={`tf-cal-provider-pill is-${ev.provider}`}>
                  <Calendar size={11} />
                  {ev.provider === "india"
                    ? ev.holidayCategory === "public"
                      ? "Public Holiday"
                      : "Festival"
                    : PROVIDER_LABELS[ev.provider]}
                </span>
                {timeText && <span className="tf-cal-time">{timeText}</span>}
                <span className="tf-cal-title">{ev.title}</span>
                {isImported && (
                  <span className="tf-cal-synced-pill">In Vault</span>
                )}
              </div>

              {(ev.location || ev.calendarName) && (
                <div className="tf-cal-sub">
                  <span>{ev.calendarName}</span>
                  {ev.location && (
                    <span className="tf-cal-location">
                      <MapPin size={11} /> {ev.location}
                    </span>
                  )}
                </div>
              )}
            </div>

            <div className="tf-cal-actions">
              {!isImported && (
                <button
                  type="button"
                  className="tf-action-btn"
                  title="Import into Obsidian tasks"
                  onClick={() => void onImportEventAsTask(ev)}
                >
                  <PlusCircle size={13} />
                  <span>Import</span>
                </button>
              )}
              {ev.htmlLink && (
                <a
                  href={ev.htmlLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="tf-action-btn"
                  title="Open link"
                >
                  <ExternalLink size={13} />
                </a>
              )}
            </div>
          </div>
        );
      })}

      {todos.map((todo) => {
        const isImported = todo.uid in importedUids;
        return (
          <div
            key={todo.id}
            className={`tf-cal-event-card is-vtodo is-${todo.provider} ${
              todo.completed ? "is-completed" : ""
            }`}
            style={todo.color ? { borderLeftColor: todo.color } : undefined}
          >
            <div className="tf-cal-event-main">
              <div className="tf-cal-event-top">
                <span className={`tf-cal-provider-pill is-${todo.provider}`}>
                  <CheckSquare size={11} />
                  {PROVIDER_LABELS[todo.provider]} Task
                </span>
                {todo.dueTime && (
                  <span className="tf-cal-time">{todo.dueTime}</span>
                )}
                <span className="tf-cal-title">{todo.title}</span>
                {todo.priority < 4 && (
                  <span className={`tf-chip is-p${todo.priority}`}>
                    <Flag size={10} /> P{todo.priority}
                  </span>
                )}
                {isImported && (
                  <span className="tf-cal-synced-pill">In Vault</span>
                )}
              </div>

              <div className="tf-cal-sub">
                <span>{todo.calendarName}</span>
                {todo.labels.map((l) => (
                  <span key={l}>#{l}</span>
                ))}
              </div>
            </div>

            <div className="tf-cal-actions">
              {!isImported && onImportTodoAsTask && (
                <button
                  type="button"
                  className="tf-action-btn"
                  title="Import into Obsidian tasks"
                  onClick={() => void onImportTodoAsTask(todo)}
                >
                  <PlusCircle size={13} />
                  <span>Import</span>
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};
