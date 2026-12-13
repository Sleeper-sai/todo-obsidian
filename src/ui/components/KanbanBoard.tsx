import React, { useState } from "react";
import {
  Calendar,
  Check,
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
  const today = getTodayStr();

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
      {visibleSections.map((sec) => {
        const colKey = sec.headingLine !== null ? sec.name : "__NO_SECTION__";
        const targetSectionName = sec.headingLine !== null ? sec.name : null;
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
            className={`tf-board-col ${isDropTarget ? "is-drag-over" : ""}`}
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
              <span className="tf-board-col-title">{sec.name}</span>
              <span className="tf-board-col-count">{colTasks.length}</span>
            </div>

            <div className="tf-board-cards">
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
                        onClick={() => onOpenDetail?.(task)}
                      >
                        {task.title}
                      </div>

                      <div className="tf-board-card-tools">
                        <span className="tf-drag-handle" title="Drag to move">
                          <GripVertical size={13} />
                        </span>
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
              <button
                type="button"
                className="tf-btn-cancel"
                onClick={() => setAddingSection(false)}
              >
                Cancel
              </button>
              <button type="submit" className="tf-btn-save">
                Add section
              </button>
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
