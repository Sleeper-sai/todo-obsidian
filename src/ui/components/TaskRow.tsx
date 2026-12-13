import React, { useState } from "react";
import {
  Calendar,
  Check,
  Edit3,
  FileText,
  Flag,
  Folder,
  Repeat,
  Trash2,
} from "lucide-react";
import {
  addDays,
  formatHumanDate,
  getDateBadgeStatus,
  getTodayStr,
} from "../../core/dateUtils";
import { Priority, TaskItem } from "../../types";

interface TaskRowProps {
  task: TaskItem;
  projectName?: string;
  showProjectBadge?: boolean;
  confirmBeforeDelete?: boolean;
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
  onSelectLabel?: (label: string) => void;
  onSelectProject?: (filePath: string) => void;
}

export const TaskRow: React.FC<TaskRowProps> = ({
  task,
  projectName,
  showProjectBadge = true,
  confirmBeforeDelete = true,
  onToggle,
  onUpdate,
  onDelete,
  onOpenNote,
  onSelectLabel,
  onSelectProject,
}) => {
  const [editing, setEditing] = useState(false);
  const [draftTitle, setDraftTitle] = useState(task.title);
  const [draftDate, setDraftDate] = useState(task.dueDate ?? "");
  const [draftPriority, setDraftPriority] = useState<Priority>(task.priority);
  const [draftRecurrence, setDraftRecurrence] = useState(task.recurrence ?? "");
  const [draftLabels, setDraftLabels] = useState(task.labels.join(", "));
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const today = getTodayStr();
  const dateStatus = task.completed
    ? "none"
    : getDateBadgeStatus(task.dueDate, today);

  const startEdit = () => {
    setDraftTitle(task.title);
    setDraftDate(task.dueDate ?? "");
    setDraftPriority(task.priority);
    setDraftRecurrence(task.recurrence ?? "");
    setDraftLabels(task.labels.join(", "));
    setEditing(true);
  };

  const saveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedTitle = draftTitle.trim();
    if (!cleanedTitle) return;

    const labels = draftLabels
      .split(/[,\s]+/)
      .map((l) => l.replace(/^#/, "").trim())
      .filter(Boolean);

    await onUpdate(task, {
      title: cleanedTitle,
      dueDate: draftDate || null,
      priority: draftPriority,
      recurrence: draftRecurrence.trim() || null,
      labels,
    });
    setEditing(false);
  };

  const handleDeleteClick = async () => {
    if (confirmBeforeDelete && !confirmingDelete) {
      setConfirmingDelete(true);
      window.setTimeout(() => setConfirmingDelete(false), 3000);
      return;
    }
    await onDelete(task);
  };

  if (editing) {
    return (
      <form className="tf-task-edit-card" onSubmit={(e) => void saveEdit(e)}>
        <input
          type="text"
          className="tf-composer-input"
          value={draftTitle}
          onChange={(e) => setDraftTitle(e.target.value)}
          autoFocus
        />
        <div className="tf-edit-grid">
          <label className="tf-edit-field">
            <span>Due</span>
            <input
              type="date"
              value={draftDate}
              onChange={(e) => setDraftDate(e.target.value)}
            />
          </label>
          <label className="tf-edit-field">
            <span>Priority</span>
            <select
              value={draftPriority}
              onChange={(e) =>
                setDraftPriority(parseInt(e.target.value, 10) as Priority)
              }
            >
              <option value={1}>P1 (Urgent)</option>
              <option value={2}>P2 (High)</option>
              <option value={3}>P3 (Medium)</option>
              <option value={4}>P4 (Normal)</option>
            </select>
          </label>
          <label className="tf-edit-field">
            <span>Repeat</span>
            <input
              type="text"
              placeholder="e.g. every week"
              value={draftRecurrence}
              onChange={(e) => setDraftRecurrence(e.target.value)}
            />
          </label>
          <label className="tf-edit-field">
            <span>Labels</span>
            <input
              type="text"
              placeholder="work, urgent"
              value={draftLabels}
              onChange={(e) => setDraftLabels(e.target.value)}
            />
          </label>
        </div>
        <div className="tf-composer-actions">
          <button
            type="button"
            className="tf-btn-cancel"
            onClick={() => setEditing(false)}
          >
            Cancel
          </button>
          <button type="submit" className="tf-btn-save">
            Save
          </button>
        </div>
      </form>
    );
  }

  const indentPx = Math.min(task.indentLevel, 6) * 14;

  return (
    <div
      className={`tf-task-row ${task.completed ? "is-completed" : ""}`}
      style={{ marginLeft: indentPx > 0 ? `${indentPx}px` : undefined }}
    >
      <button
        type="button"
        className={`tf-checkbox is-p${task.priority} ${
          task.completed ? "is-checked" : ""
        }`}
        onClick={() => void onToggle(task)}
        aria-label={task.completed ? "Mark incomplete" : "Complete task"}
      >
        <Check size={12} strokeWidth={3} className="tf-checkbox-tick" />
      </button>

      <div className="tf-task-content" onDoubleClick={startEdit}>
        <div className="tf-task-title">{task.title}</div>

        {(task.dueDate ||
          task.recurrence ||
          task.labels.length > 0 ||
          (showProjectBadge && projectName)) && (
          <div className="tf-task-meta">
            {task.dueDate && (
              <span className={`tf-meta-date is-${dateStatus}`}>
                <Calendar size={12} />
                <span>
                  {formatHumanDate(task.dueDate, today)}
                  {task.dueTime ? ` ${task.dueTime}` : ""}
                </span>
              </span>
            )}

            {task.recurrence && (
              <span className="tf-meta-recurrence" title={task.recurrence}>
                <Repeat size={11} />
                <span>{task.recurrence}</span>
              </span>
            )}

            {task.labels.map((label) => (
              <button
                key={label}
                type="button"
                className="tf-meta-label"
                onClick={() => onSelectLabel?.(label)}
              >
                #{label}
              </button>
            ))}

            {showProjectBadge && projectName && (
              <button
                type="button"
                className="tf-meta-project"
                onClick={() => onSelectProject?.(task.filePath)}
              >
                <Folder size={11} />
                <span>
                  {projectName}
                  {task.section ? ` / ${task.section}` : ""}
                </span>
              </button>
            )}
          </div>
        )}
      </div>

      <div className="tf-task-actions">
        {!task.completed && (
          <>
            <button
              type="button"
              className="tf-action-btn"
              title="Schedule Today"
              onClick={() => void onUpdate(task, { dueDate: today })}
            >
              Today
            </button>
            <button
              type="button"
              className="tf-action-btn"
              title="Schedule Tomorrow"
              onClick={() =>
                void onUpdate(task, { dueDate: addDays(today, 1) })
              }
            >
              Tmrw
            </button>
            <button
              type="button"
              className="tf-action-btn"
              title="Cycle priority (P1-P4)"
              onClick={() => {
                const next = ((task.priority % 4) + 1) as Priority;
                void onUpdate(task, { priority: next });
              }}
            >
              <Flag size={13} />
            </button>
          </>
        )}
        <button
          type="button"
          className="tf-action-btn"
          title="Edit task"
          onClick={startEdit}
        >
          <Edit3 size={13} />
        </button>
        <button
          type="button"
          className="tf-action-btn"
          title={`Open ${task.filePath}:${task.lineNumber + 1}`}
          onClick={() => void onOpenNote(task)}
        >
          <FileText size={13} />
        </button>
        <button
          type="button"
          className={`tf-action-btn is-danger ${
            confirmingDelete ? "is-confirming" : ""
          }`}
          title={confirmingDelete ? "Click again to delete" : "Delete task"}
          onClick={() => void handleDeleteClick()}
        >
          <Trash2 size={13} />
        </button>
      </div>
    </div>
  );
};
