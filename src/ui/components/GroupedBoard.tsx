import React, { useState } from "react";
import { Calendar, Check, FileText, Trash2 } from "lucide-react";
import { formatHumanDate, getDateBadgeStatus, getTodayStr } from "../../core/dateUtils";
import { TaskGroup } from "../../core/sortAndGroup";
import { Priority, TaskItem } from "../../types";

interface GroupedBoardProps {
  groups: TaskGroup[];
  groupBy: "none" | "date" | "priority" | "label" | "project";
  projectNameMap: Map<string, string>;
  onToggle: (task: TaskItem) => Promise<void>;
  onDelete: (task: TaskItem) => Promise<void>;
  onOpenNote: (task: TaskItem) => Promise<void>;
  onOpenDetail: (task: TaskItem) => void;
  onUpdateTask: (
    task: TaskItem,
    updates: Partial<{ priority: Priority; dueDate: string | null }>
  ) => Promise<void>;
}

export const GroupedBoard: React.FC<GroupedBoardProps> = ({
  groups,
  groupBy,
  projectNameMap,
  onToggle,
  onDelete,
  onOpenNote,
  onOpenDetail,
  onUpdateTask,
}) => {
  const [draggingTask, setDraggingTask] = useState<TaskItem | null>(null);
  const [dragOverKey, setDragOverKey] = useState<string | null>(null);
  const today = getTodayStr();

  const handleDropOnGroup = async (groupKey: string) => {
    setDragOverKey(null);
    const src = draggingTask;
    setDraggingTask(null);
    if (!src) return;

    if (groupBy === "priority" && /^p[1-4]$/.test(groupKey)) {
      const p = parseInt(groupKey.slice(1), 10) as Priority;
      if (src.priority !== p) {
        await onUpdateTask(src, { priority: p });
      }
      return;
    }

    if (groupBy === "date") {
      if (groupKey === "no-date") {
        await onUpdateTask(src, { dueDate: null });
      } else if (groupKey.startsWith("date:")) {
        await onUpdateTask(src, { dueDate: groupKey.slice(5) });
      }
    }
  };

  return (
    <div className="tf-board">
      {groups.map((grp) => {
        const isDrop =
          dragOverKey === grp.key &&
          (groupBy === "priority" || groupBy === "date");

        return (
          <div
            key={grp.key}
            className={`tf-board-col ${isDrop ? "is-drag-over" : ""}`}
            onDragOver={(e) => {
              if (groupBy !== "priority" && groupBy !== "date") return;
              if (grp.key === "overdue") return;
              e.preventDefault();
              if (dragOverKey !== grp.key) setDragOverKey(grp.key);
            }}
            onDragLeave={() => {
              if (dragOverKey === grp.key) setDragOverKey(null);
            }}
            onDrop={(e) => {
              e.preventDefault();
              void handleDropOnGroup(grp.key);
            }}
          >
            <div className="tf-board-col-header">
              <span
                className={`tf-board-col-title ${
                  grp.isOverdue ? "is-overdue" : ""
                }`}
              >
                {grp.label}
              </span>
              <span className="tf-board-col-count">{grp.tasks.length}</span>
            </div>

            <div className="tf-board-cards">
              {grp.tasks.map((task) => {
                const dateStatus = task.completed
                  ? "none"
                  : getDateBadgeStatus(task.dueDate, today);
                return (
                  <div
                    key={`${grp.key}-${task.id}`}
                    className={`tf-board-card ${
                      task.completed ? "is-completed" : ""
                    }`}
                    draggable={groupBy === "priority" || groupBy === "date"}
                    onDragStart={() => setDraggingTask(task)}
                    onDragEnd={() => {
                      setDraggingTask(null);
                      setDragOverKey(null);
                    }}
                  >
                    <div className="tf-board-card-top">
                      <button
                        type="button"
                        className={`tf-checkbox is-p${task.priority} ${
                          task.completed ? "is-checked" : ""
                        }`}
                        onClick={() => void onToggle(task)}
                      >
                        <Check
                          size={12}
                          strokeWidth={3}
                          className="tf-checkbox-tick"
                        />
                      </button>

                      <div
                        className="tf-board-card-title"
                        onClick={() => onOpenDetail(task)}
                      >
                        {task.title}
                      </div>

                      <div className="tf-board-card-tools">
                        <button
                          type="button"
                          className="tf-action-btn"
                          title="Open in note"
                          onClick={() => void onOpenNote(task)}
                        >
                          <FileText size={12} />
                        </button>
                        <button
                          type="button"
                          className="tf-action-btn is-danger"
                          title="Delete task"
                          onClick={() => void onDelete(task)}
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </div>

                    <div className="tf-board-card-meta">
                      {task.dueDate && (
                        <span className={`tf-meta-date is-${dateStatus}`}>
                          <Calendar size={11} />
                          {formatHumanDate(task.dueDate, today)}
                        </span>
                      )}
                      {projectNameMap.get(task.filePath) && (
                        <span className="tf-meta-project">
                          {projectNameMap.get(task.filePath)}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
};
