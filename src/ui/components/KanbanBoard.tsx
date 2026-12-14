import React, { useState } from "react";
import {
  Calendar,
  ChevronDown,
  ChevronRight,
  Clock,
  FileText,
  GripVertical,
  Plus,
  Repeat,
  Target,
  Trash2,
} from "lucide-react";
import {
  formatDuration,
  formatHumanDate,
  getDateBadgeStatus,
  getTodayStr,
} from "../../core/dateUtils";
import { Priority, ProjectInfo, TaskItem } from "../../types";
import { InlineTaskComposer } from "./InlineTaskComposer";
import { Badge, Button, Checkbox, IconButton } from "./primitives";

const COLUMN_ACCENTS = [
  "var(--tf-accent)",
  "var(--tf-p3)",
  "var(--tf-today)",
  "var(--tf-p2)",
  "var(--tf-upcoming)",
];

interface KanbanBoardProps {
  project: ProjectInfo;
  allProjects: ProjectInfo[];
  showCompleted: boolean;
  selectedDate?: string | null;
  onOpenDetail?: (task: TaskItem) => void;
  onToggle: (task: TaskItem) => Promise<void>;
  onDelete: (task: TaskItem) => Promise<void>;
  onOpenNote: (task: TaskItem) => Promise<void>;
  onMoveToSection: (
    task: TaskItem,
    targetSectionName: string | null
  ) => Promise<void>;
  onAddSection: (filePath: string, sectionName: string) => Promise<void>;
  onAddTask: (params: {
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
  }) => Promise<void>;
  onSelectLabel: (label: string) => void;
}

export const KanbanBoard: React.FC<KanbanBoardProps> = ({
  project,
  allProjects,
  showCompleted,
  selectedDate = null,
  onOpenDetail,
  onToggle,
  onDelete,
  onOpenNote,
  onMoveToSection,
  onAddSection,
  onAddTask,
  onSelectLabel,
}) => {
  const [draggingTask, setDraggingTask] = useState<TaskItem | null>(null);
  const [dragOverColumn, setDragOverColumn] = useState<string | null>(null);
  const [addingSection, setAddingSection] = useState(false);
  const [newSectionName, setNewSectionName] = useState("");
  const [collapsedCols, setCollapsedCols] = useState<Set<string>>(
    () => new Set()
  );
  const today = getTodayStr();

  const toggleColCollapse = (colKey: string) => {
    setCollapsedCols((prev) => {
      const next = new Set(prev);
      if (next.has(colKey)) next.delete(colKey);
      else next.add(colKey);
      return next;
    });
  };

  // Only show "No Section" column if it actually contains visible tasks or there are no other sections
  const visibleSections = project.sections.filter((sec) => {
    if (sec.headingLine !== null) return true;
    const hasVisible = sec.tasks.some((t) => showCompleted || !t.completed);
    return hasVisible || project.sections.length === 1;
  });

  const handleDrop = async (targetSectionName: string | null) => {
    setDragOverColumn(null);
    if (!draggingTask) return;
    const currentSec = draggingTask.section ?? null;
    if (currentSec === targetSectionName) {
      setDraggingTask(null);
      return;
    }
    const taskToMove = draggingTask;
    setDraggingTask(null);
    await onMoveToSection(taskToMove, targetSectionName);
  };

  const handleCreateSection = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newSectionName.trim();
    if (!clean) return;
    await onAddSection(project.filePath, clean);
    setNewSectionName("");
    setAddingSection(false);
  };

  return (
    <div className="tf-board">
      {visibleSections.map((sec, secIdx) => {
        const colKey = sec.headingLine !== null ? sec.name : "__NO_SECTION__";
        const targetSectionName = sec.headingLine !== null ? sec.name : null;
        const isCollapsed = collapsedCols.has(colKey);
        const colAccent = COLUMN_ACCENTS[secIdx % COLUMN_ACCENTS.length];
        const colTasks = sec.tasks.filter(
          (t) =>
            (showCompleted || !t.completed) &&
            t.parentId === null &&
            (!selectedDate || t.dueDate === selectedDate)
        );
        const childMap = new Map<string, TaskItem[]>();
        for (const t of sec.tasks) {
          if (
            t.parentId &&
            (showCompleted || !t.completed) &&
            (!selectedDate || t.dueDate === selectedDate)
          ) {
            const list = childMap.get(t.parentId) ?? [];
            list.push(t);
            childMap.set(t.parentId, list);
          }
        }

        const isDropTarget = dragOverColumn === colKey;

        return (
          <div
            key={colKey}
            className={`tf-board-col ${isDropTarget ? "is-drag-over" : ""} ${
              isCollapsed ? "is-collapsed" : ""
            }`}
            style={{ "--tf-col-accent": colAccent } as React.CSSProperties}
            onDragOver={(e) => {
              e.preventDefault();
              if (dragOverColumn !== colKey) setDragOverColumn(colKey);
            }}
            onDragLeave={() => {
              if (dragOverColumn === colKey) setDragOverColumn(null);
            }}
            onDrop={(e) => {
              e.preventDefault();
              void handleDrop(targetSectionName);
            }}
          >
            <div className="tf-board-col-header">
              <div className="tf-board-col-header-left">
                <IconButton
                  size="xs"
                  ariaLabel={isCollapsed ? `Expand ${sec.name}` : `Collapse ${sec.name}`}
                  onClick={() => toggleColCollapse(colKey)}
                >
                  {isCollapsed ? (
                    <ChevronRight size={14} />
                  ) : (
                    <ChevronDown size={14} />
                  )}
                </IconButton>
                <span className="tf-board-col-title">{sec.name}</span>
              </div>
              <Badge tone="neutral" className="tf-board-col-count">
                {colTasks.length}
              </Badge>
            </div>

            {!isCollapsed && (
              <>
                <div className="tf-board-cards">
                  {isDropTarget && draggingTask && (
                    <div className="tf-board-drop-placeholder" aria-hidden="true">
                      Drop to move here
                    </div>
                  )}
                  {colTasks.map((task) => {
                const dateStatus = task.completed
                  ? "none"
                  : getDateBadgeStatus(task.dueDate, today);
                const subtasks = childMap.get(task.id) ?? [];

                return (
                  <div
                    key={task.id}
                    className={`tf-board-card ${
                      task.completed ? "is-completed" : ""
                    } ${draggingTask?.id === task.id ? "is-dragging" : ""}`}
                    draggable
                    onDragStart={() => setDraggingTask(task)}
                    onDragEnd={() => {
                      setDraggingTask(null);
                      setDragOverColumn(null);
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
                        onClick={() => onOpenDetail?.(task)}
                      >
                        {task.title}
                      </div>

                      <div className="tf-board-card-tools">
                        <span className="tf-drag-handle" title="Drag to move" aria-hidden="true">
                          <GripVertical size={13} />
                        </span>
                        <IconButton
                          size="xs"
                          ariaLabel="Open task in note"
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

                    {task.description && (
                      <div
                        className="tf-board-card-desc"
                        onClick={() => onOpenDetail?.(task)}
                      >
                        {task.description.split(/\r?\n/)[0]}
                      </div>
                    )}

                    {(task.dueDate ||
                      task.deadline ||
                      task.durationMinutes ||
                      task.recurrence ||
                      task.labels.length > 0 ||
                      subtasks.length > 0) && (
                      <div className="tf-board-card-meta">
                        {task.dueDate && (
                          <span className={`tf-meta-date is-${dateStatus}`}>
                            <Calendar size={11} />
                            {formatHumanDate(task.dueDate, today)}
                          </span>
                        )}
                        {task.deadline && (
                          <span className="tf-meta-deadline">
                            <Target size={10} /> {formatHumanDate(task.deadline, today)}
                          </span>
                        )}
                        {task.durationMinutes && (
                          <span className="tf-meta-duration">
                            <Clock size={10} /> {formatDuration(task.durationMinutes)}
                          </span>
                        )}
                        {task.recurrence && (
                          <span className="tf-meta-recurrence">
                            <Repeat size={10} /> {task.recurrence}
                          </span>
                        )}
                        {task.labels.map((lbl) => (
                          <button
                            key={lbl}
                            type="button"
                            className="tf-meta-label"
                            onClick={() => onSelectLabel(lbl)}
                          >
                            #{lbl}
                          </button>
                        ))}
                        {subtasks.length > 0 && (
                          <span className="tf-board-subtask-count">
                            {subtasks.filter((s) => s.completed).length}/
                            {subtasks.length} subtasks
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="tf-board-col-footer">
              <InlineTaskComposer
                projects={allProjects}
                defaultFilePath={project.filePath}
                defaultSection={targetSectionName}
                defaultDueDate={selectedDate}
                compact
                placeholder="Add task to column..."
                onAdd={onAddTask}
              />
            </div>
              </>
            )}
          </div>
        );
      })}

      <div className="tf-board-add-section">
        {addingSection ? (
          <form
            className="tf-new-section-form"
            onSubmit={(e) => void handleCreateSection(e)}
          >
            <input
              type="text"
              className="tf-composer-input"
              placeholder="Section name..."
              value={newSectionName}
              onChange={(e) => setNewSectionName(e.target.value)}
              autoFocus
            />
            <div className="tf-composer-actions">
              <Button variant="secondary" size="sm" onClick={() => setAddingSection(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" size="sm">
                Add section
              </Button>
            </div>
          </form>
        ) : (
          <button
            type="button"
            className="tf-add-section-btn"
            onClick={() => setAddingSection(true)}
          >
            <Plus size={15} />
            <span>Add section</span>
          </button>
        )}
      </div>
    </div>
  );
};
