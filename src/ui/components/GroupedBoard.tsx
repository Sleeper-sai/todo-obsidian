import React, { useState } from "react";
import { Calendar, ChevronDown, ChevronRight, FileText, Trash2 } from "lucide-react";
import { formatHumanDate, getDateBadgeStatus, getTodayStr } from "../../core/dateUtils";
import { TaskGroup } from "../../core/sortAndGroup";
import { Priority, TaskItem } from "../../types";
import { Badge, Checkbox, IconButton } from "./primitives";

const GROUP_ACCENTS = [
  "var(--tf-accent)",
  "var(--tf-p3)",
  "var(--tf-today)",
  "var(--tf-p2)",
  "var(--tf-upcoming)",
];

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
  const [collapsedCols, setCollapsedCols] = useState<Set<string>>(
    () => new Set()
  );
  const today = getTodayStr();

  const toggleColCollapse = (key: string) => {
    setCollapsedCols((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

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
      {groups.map((grp, grpIdx) => {
        const isDrop =
          dragOverKey === grp.key &&
          (groupBy === "priority" || groupBy === "date");
        const isCollapsed = collapsedCols.has(grp.key);
        const accent = grp.isOverdue
          ? "var(--tf-overdue)"
          : GROUP_ACCENTS[grpIdx % GROUP_ACCENTS.length];

        return (
          <div
            key={grp.key}
            className={`tf-board-col ${isDrop ? "is-drag-over" : ""} ${
              isCollapsed ? "is-collapsed" : ""
            }`}
            style={{ "--tf-col-accent": accent } as React.CSSProperties}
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
              <div className="tf-board-col-header-left">
                <IconButton
                  size="xs"
                  ariaLabel={isCollapsed ? `Expand ${grp.label}` : `Collapse ${grp.label}`}
                  onClick={() => toggleColCollapse(grp.key)}
                >
                  {isCollapsed ? (
                    <ChevronRight size={14} />
                  ) : (
                    <ChevronDown size={14} />
                  )}
                </IconButton>
                <span
                  className={`tf-board-col-title ${
                    grp.isOverdue ? "is-overdue" : ""
                  }`}
                >
                  {grp.label}
                </span>
              </div>
              <Badge tone={grp.isOverdue ? "overdue" : "neutral"} className="tf-board-col-count">
                {grp.tasks.length}
              </Badge>
            </div>

            {!isCollapsed && (
              <div className="tf-board-cards">
                {isDrop && draggingTask && (
                  <div className="tf-board-drop-placeholder" aria-hidden="true">
                    Drop to move here
                  </div>
                )}
                {grp.tasks.map((task) => {
                  const dateStatus = task.completed
                    ? "none"
                    : getDateBadgeStatus(task.dueDate, today);
                  return (
                    <div
                      key={`${grp.key}-${task.id}`}
                      className={`tf-board-card ${
                        task.completed ? "is-completed" : ""
                      } ${draggingTask?.id === task.id ? "is-dragging" : ""}`}
                      draggable={groupBy === "priority" || groupBy === "date"}
                      onDragStart={() => setDraggingTask(task)}
                      onDragEnd={() => {
                        setDraggingTask(null);
                        setDragOverKey(null);
                      }}
                    >
                      <div className="tf-board-card-top">
                        <Checkbox
                          variant="priority"
                          priority={task.priority}
                          checked={task.completed}
                          ariaLabel={task.completed ? "Mark incomplete" : "Complete task"}
                          onChange={() => void onToggle(task)}
                        />

                        <div
                          className="tf-board-card-title"
                          onClick={() => onOpenDetail(task)}
                        >
                          {task.title}
                        </div>

                        <div className="tf-board-card-tools">
                          <IconButton
                            size="xs"
                            ariaLabel="Open in note"
                            onClick={() => void onOpenNote(task)}
                          >
                            <FileText size={12} />
                          </IconButton>
                          <IconButton
                            size="xs"
                            danger
                            ariaLabel="Delete task"
                            onClick={() => void onDelete(task)}
                          >
                            <Trash2 size={12} />
                          </IconButton>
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
            )}
          </div>
        );
      })}
    </div>
  );
};
