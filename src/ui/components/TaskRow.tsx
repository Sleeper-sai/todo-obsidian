import React, { useEffect, useRef, useState } from "react";
import {
  Bell,
  Calendar,
  ChevronDown,
  ChevronRight,
  Clock,
  Copy,
  Edit3,
  FileText,
  Flag,
  Folder,
  FolderInput,
  GripVertical,
  IndentDecrease,
  IndentIncrease,
  Link2,
  ListPlus,
  MoreHorizontal,
  Repeat,
  Sun,
  Target,
  Trash2,
} from "lucide-react";
import {
  addDays,
  formatDisplayTime,
  formatDuration,
  formatHumanDate,
  getDateBadgeStatus,
  getTodayStr,
} from "../../core/dateUtils";
import { Priority, ProjectInfo, TaskItem, TimeFormat } from "../../types";
import { DatePickerPopover } from "./DatePickerPopover";
import { Button, Checkbox, IconButton, Menu, MenuItem } from "./primitives";

export interface TaskRowProps {
  task: TaskItem;
  projectName?: string;
  showProjectBadge?: boolean;
  confirmBeforeDelete?: boolean;
  projects?: ProjectInfo[];
  inboxFile?: string;
  selected?: boolean;
  selectionMode?: boolean;
  subtaskCount?: { total: number; done: number };
  isCollapsed?: boolean;
  isDragging?: boolean;
  isKeyboardFocused?: boolean;
  weekStartsOnMonday?: boolean;
  timeFormat?: TimeFormat;
  labelColors?: Record<string, string>;
  externalAction?: { mode: "date" | "edit"; seq: number } | null;
  onToggleCollapse?: (taskId: string) => void;
  onToggleSelect?: (task: TaskItem, shiftKey: boolean) => void;
  onOpenDetail?: (task: TaskItem) => void;
  onToggle: (task: TaskItem) => Promise<void>;
  onUpdate: (
    task: TaskItem,
    updates: Partial<{
      title: string;
      description: string;
      priority: Priority;
      dueDate: string | null;
      dueTime: string | null;
      deadline: string | null;
      durationMinutes: number | null;
      reminder: string | null;
      recurrence: string | null;
      labels: string[];
    }>
  ) => Promise<void>;
  onDelete: (task: TaskItem) => Promise<void>;
  onOpenNote: (task: TaskItem) => Promise<void>;
  onDuplicate?: (task: TaskItem) => Promise<void>;
  onAddSubtask?: (parentTask: TaskItem, title: string) => Promise<void>;
  onChangeIndent?: (
    task: TaskItem,
    direction: "indent" | "outdent"
  ) => Promise<void>;
  onMoveToProject?: (task: TaskItem, targetFilePath: string) => Promise<void>;
  onCopyLink?: (task: TaskItem, format?: "wikilink" | "uri") => Promise<void>;
  onDragStartTask?: (task: TaskItem) => void;
  onDragEndTask?: () => void;
  onDropOnTask?: (
    targetTask: TaskItem,
    position: "before" | "after"
  ) => Promise<void>;
  onSelectLabel?: (label: string) => void;
  onSelectProject?: (filePath: string) => void;
}

export const TaskRow: React.FC<TaskRowProps> = ({
  task,
  projectName,
  showProjectBadge = true,
  confirmBeforeDelete = true,
  projects = [],
  inboxFile = "Inbox.md",
  selected = false,
  selectionMode = false,
  subtaskCount,
  isCollapsed = false,
  isDragging = false,
  isKeyboardFocused = false,
  weekStartsOnMonday = true,
  timeFormat = "24h",
  labelColors = {},
  externalAction = null,
  onToggleCollapse,
  onToggleSelect,
  onOpenDetail,
  onToggle,
  onUpdate,
  onDelete,
  onOpenNote,
  onDuplicate,
  onAddSubtask,
  onChangeIndent,
  onMoveToProject,
  onCopyLink,
  onDragStartTask,
  onDragEndTask,
  onDropOnTask,
  onSelectLabel,
  onSelectProject,
}) => {
  const [editing, setEditing] = useState(false);
  const [draftTitle, setDraftTitle] = useState(task.title);
  const [draftDescription, setDraftDescription] = useState(
    task.description ?? ""
  );
  const [draftDate, setDraftDate] = useState(task.dueDate ?? "");
  const [draftPriority, setDraftPriority] = useState<Priority>(task.priority);
  const [draftRecurrence, setDraftRecurrence] = useState(task.recurrence ?? "");
  const [draftLabels, setDraftLabels] = useState(task.labels.join(", "));
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [addingSubtask, setAddingSubtask] = useState(false);
  const [subtaskTitle, setSubtaskTitle] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [moveOpen, setMoveOpen] = useState(false);
  const [datePickerOpen, setDatePickerOpen] = useState(false);
  const [dropPos, setDropPos] = useState<"before" | "after" | null>(null);
  const [completingAnim, setCompletingAnim] = useState(false);
  const confirmTimerRef = useRef<number | null>(null);
  const completeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (confirmTimerRef.current !== null) {
        window.clearTimeout(confirmTimerRef.current);
      }
      if (completeTimerRef.current !== null) {
        window.clearTimeout(completeTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!externalAction) return;
    if (externalAction.mode === "date") {
      setDatePickerOpen(true);
    } else if (externalAction.mode === "edit") {
      setDraftTitle(task.title);
      setDraftDescription(task.description ?? "");
      setDraftDate(task.dueDate ?? "");
      setDraftPriority(task.priority);
      setDraftRecurrence(task.recurrence ?? "");
      setDraftLabels(task.labels.join(", "));
      setEditing(true);
    }
  }, [externalAction]);

  const today = getTodayStr();
  const dateStatus = task.completed
    ? "none"
    : getDateBadgeStatus(task.dueDate, today);

  const startEdit = () => {
    setDraftTitle(task.title);
    setDraftDescription(task.description ?? "");
    setDraftDate(task.dueDate ?? "");
    setDraftPriority(task.priority);
    setDraftRecurrence(task.recurrence ?? "");
    setDraftLabels(task.labels.join(", "));
    setEditing(true);
    setMenuOpen(false);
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
      description: draftDescription,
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
      if (confirmTimerRef.current !== null) {
        window.clearTimeout(confirmTimerRef.current);
      }
      confirmTimerRef.current = window.setTimeout(() => {
        confirmTimerRef.current = null;
        setConfirmingDelete(false);
      }, 3000);
      return;
    }
    setMenuOpen(false);
    await onDelete(task);
  };

  const submitSubtask = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = subtaskTitle.trim();
    if (!cleaned || !onAddSubtask) return;
    setSubtaskTitle("");
    setAddingSubtask(false);
    await onAddSubtask(task, cleaned);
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
        <textarea
          className="tf-composer-desc-input"
          rows={2}
          placeholder="Description (saved as indented Markdown lines)"
          value={draftDescription}
          onChange={(e) => setDraftDescription(e.target.value)}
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
          <Button variant="secondary" size="sm" onClick={() => setEditing(false)}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" size="sm">
            Save
          </Button>
        </div>
      </form>
    );
  }

  const indentPx = Math.min(task.indentLevel, 6) * 18;
  const hasSubtasks = (subtaskCount?.total ?? 0) > 0;
  const firstDescLine = task.description
    ? task.description.split(/\r?\n/)[0].trim()
    : "";

  return (
    <div className="tf-task-row-wrapper" data-task-id={task.id} role="listitem">
      <div
        className={`tf-task-row ${task.completed ? "is-completed" : ""} ${
          completingAnim ? "is-completing" : ""
        } ${task.indentLevel > 0 ? "is-subtask" : ""} ${
          selected ? "is-selected" : ""
        } ${isKeyboardFocused ? "is-keyboard-focused" : ""} ${
          isDragging ? "is-dragging" : ""
        } ${dropPos === "before" ? "is-drop-before" : ""} ${
          dropPos === "after" ? "is-drop-after" : ""
        }`}
        aria-selected={selected}
        style={
          indentPx > 0
            ? ({
                marginLeft: `${indentPx}px`,
                "--tf-indent-px": `${indentPx}px`,
              } as React.CSSProperties)
            : undefined
        }
        draggable={Boolean(onDragStartTask)}
        onDragStart={(e) => {
          if (!onDragStartTask) return;
          e.dataTransfer.effectAllowed = "move";
          e.dataTransfer.setData("text/plain", task.id);
          onDragStartTask(task);
        }}
        onDragEnd={() => {
          setDropPos(null);
          onDragEndTask?.();
        }}
        onDragOver={(e) => {
          if (!onDropOnTask) return;
          e.preventDefault();
          const rect = e.currentTarget.getBoundingClientRect();
          const pos =
            e.clientY < rect.top + rect.height / 2 ? "before" : "after";
          if (dropPos !== pos) setDropPos(pos);
        }}
        onDragLeave={() => {
          if (dropPos !== null) setDropPos(null);
        }}
        onDrop={(e) => {
          if (!onDropOnTask) return;
          e.preventDefault();
          const rect = e.currentTarget.getBoundingClientRect();
          const pos =
            e.clientY < rect.top + rect.height / 2 ? "before" : "after";
          setDropPos(null);
          void onDropOnTask(task, pos);
        }}
      >
        {onDragStartTask && (
          <span
            className="tf-drag-handle"
            title="Drag to reorder or move to project"
            aria-hidden="true"
          >
            <GripVertical size={13} />
          </span>
        )}

        {onToggleSelect && (
          <Checkbox
            variant="select"
            checked={selected}
            visible={selectionMode}
            ariaLabel={selected ? "Deselect task" : "Select task"}
            title="Select task (Shift+Click for range)"
            onChange={(e) => {
              e.stopPropagation();
              onToggleSelect(task, e.shiftKey);
            }}
          />
        )}

        {hasSubtasks && onToggleCollapse ? (
          <IconButton
            size="xs"
            className="tf-collapse-btn"
            ariaLabel={isCollapsed ? "Expand subtasks" : "Collapse subtasks"}
            onClick={(e) => {
              e.stopPropagation();
              onToggleCollapse(task.id);
            }}
          >
            {isCollapsed ? (
              <ChevronRight size={14} />
            ) : (
              <ChevronDown size={14} />
            )}
          </IconButton>
        ) : null}

        <Checkbox
          variant="priority"
          priority={task.priority}
          checked={task.completed || completingAnim}
          ariaLabel={task.completed ? "Mark incomplete" : "Complete task"}
          onChange={(e) => {
            e.stopPropagation();
            if (!task.completed) {
              const reduceMotion =
                typeof window !== "undefined" &&
                window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
              if (!reduceMotion) {
                setCompletingAnim(true);
                completeTimerRef.current = window.setTimeout(() => {
                  completeTimerRef.current = null;
                  setCompletingAnim(false);
                  void onToggle(task);
                }, 160);
                return;
              }
            }
            void onToggle(task);
          }}
        />

        <div
          className="tf-task-content"
          onClick={() => {
            if (onOpenDetail) {
              onOpenDetail(task);
            }
          }}
          onDoubleClick={() => {
            if (!onOpenDetail) startEdit();
          }}
        >
          <div className="tf-task-title">{task.title}</div>

          {firstDescLine && (
            <div className="tf-task-description-preview">{firstDescLine}</div>
          )}

          {(task.dueDate ||
            task.deadline ||
            task.durationMinutes ||
            task.reminder ||
            task.recurrence ||
            task.labels.length > 0 ||
            hasSubtasks ||
            (showProjectBadge && projectName)) && (
            <div className="tf-task-meta">
              {task.dueDate && (
                <button
                  type="button"
                  className={`tf-meta-date is-${dateStatus}`}
                  title="Click to schedule"
                  onClick={(e) => {
                    e.stopPropagation();
                    setDatePickerOpen((v) => !v);
                  }}
                >
                  <Calendar size={12} />
                  <span>
                    {formatHumanDate(task.dueDate, today)}
                    {task.dueTime
                      ? ` ${formatDisplayTime(task.dueTime, timeFormat)}`
                      : ""}
                  </span>
                </button>
              )}

              {task.deadline && (
                <span
                  className={`tf-meta-deadline ${
                    !task.completed && task.deadline < today ? "is-overdue" : ""
                  }`}
                  title={`Deadline: ${task.deadline}`}
                >
                  <Target size={11} />
                  <span>Deadline {formatHumanDate(task.deadline, today)}</span>
                </span>
              )}

              {task.durationMinutes && (
                <span className="tf-meta-duration" title="Planned duration">
                  <Clock size={11} />
                  <span>{formatDuration(task.durationMinutes)}</span>
                </span>
              )}

              {task.reminder && (
                <span className="tf-meta-reminder" title={`Reminder: ${task.reminder}`}>
                  <Bell size={11} />
                  <span>{task.reminder}</span>
                </span>
              )}

              {task.recurrence && (
                <span className="tf-meta-recurrence" title={task.recurrence}>
                  <Repeat size={11} />
                  <span>{task.recurrence}</span>
                </span>
              )}

              {hasSubtasks && subtaskCount && (
                <span
                  className="tf-meta-subtasks"
                  title={`${subtaskCount.done} of ${subtaskCount.total} subtasks completed`}
                >
                  ↳ {subtaskCount.done}/{subtaskCount.total}
                </span>
              )}

              {task.labels.map((label) => {
                const lColor = labelColors[label.toLowerCase()];
                return (
                  <button
                    key={label}
                    type="button"
                    className="tf-meta-label"
                    style={lColor ? { color: lColor, borderColor: lColor } : undefined}
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectLabel?.(label);
                    }}
                  >
                    #{label}
                  </button>
                );
              })}

              {showProjectBadge && projectName && (
                <button
                  key={task.filePath}
                  type="button"
                  className="tf-meta-project"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectProject?.(task.filePath);
                  }}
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

        <div
          className={`tf-task-actions ${menuOpen ? "is-menu-open" : ""}`}
          onClick={(e) => e.stopPropagation()}
        >
          {!task.completed && (
            <IconButton
              size="xs"
              className="tf-action-desktop-only"
              ariaLabel="Schedule date & repeat"
              onClick={() => setDatePickerOpen((prev) => !prev)}
            >
              <Calendar size={14} />
            </IconButton>
          )}
          <IconButton
            size="xs"
            className="tf-action-desktop-only"
            ariaLabel="Edit task inline"
            onClick={startEdit}
          >
            <Edit3 size={14} />
          </IconButton>

          <div className="tf-task-more-wrap">
            <IconButton
              size="xs"
              ariaLabel="More task actions"
              aria-expanded={menuOpen}
              onClick={() => {
                setMenuOpen((prev) => !prev);
                setMoveOpen(false);
              }}
            >
              <MoreHorizontal size={15} />
            </IconButton>

            <Menu
              open={menuOpen}
              onClose={() => {
                setMenuOpen(false);
                setMoveOpen(false);
                setConfirmingDelete(false);
              }}
              ariaLabel="More task actions"
              className="tf-task-menu"
            >
                {onOpenDetail && (
                  <MenuItem
                    icon={<Edit3 size={13} />}
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenDetail(task);
                    }}
                  >
                    Open details
                  </MenuItem>
                )}
                {!task.completed && (
                  <>
                    <MenuItem
                      icon={<Calendar size={13} />}
                      onClick={() => {
                        setMenuOpen(false);
                        setDatePickerOpen(true);
                      }}
                    >
                      Date & repeat…
                    </MenuItem>
                    <MenuItem
                      icon={<Sun size={13} />}
                      onClick={() => {
                        setMenuOpen(false);
                        void onUpdate(task, { dueDate: today });
                      }}
                    >
                      Schedule Today
                    </MenuItem>
                    <MenuItem
                      icon={<Sun size={13} />}
                      onClick={() => {
                        setMenuOpen(false);
                        void onUpdate(task, { dueDate: addDays(today, 1) });
                      }}
                    >
                      Schedule Tomorrow
                    </MenuItem>
                    <div className="tf-menu-priority-row" role="group" aria-label="Set priority">
                      {([1, 2, 3, 4] as Priority[]).map((p) => (
                        <button
                          key={p}
                          type="button"
                          className={`tf-menu-prio-btn tf-flag-p${p} ${
                            task.priority === p ? "is-active" : ""
                          }`}
                          aria-label={`Set priority P${p}`}
                          onClick={() => {
                            setMenuOpen(false);
                            void onUpdate(task, { priority: p });
                          }}
                        >
                          <Flag size={11} /> P{p}
                        </button>
                      ))}
                    </div>
                  </>
                )}
                {onAddSubtask && !task.completed && (
                  <MenuItem
                    icon={<ListPlus size={13} />}
                    onClick={() => {
                      setMenuOpen(false);
                      setAddingSubtask(true);
                    }}
                  >
                    Add sub-task
                  </MenuItem>
                )}
                <MenuItem
                  icon={<Edit3 size={13} />}
                  onClick={() => {
                    setMenuOpen(false);
                    startEdit();
                  }}
                >
                  Edit inline
                </MenuItem>
                {onChangeIndent && (
                  <>
                    <MenuItem
                      icon={<IndentIncrease size={13} />}
                      onClick={() => {
                        setMenuOpen(false);
                        void onChangeIndent(task, "indent");
                      }}
                    >
                      Indent (make subtask)
                    </MenuItem>
                    {task.indentLevel > 0 && (
                      <MenuItem
                        icon={<IndentDecrease size={13} />}
                        onClick={() => {
                          setMenuOpen(false);
                          void onChangeIndent(task, "outdent");
                        }}
                      >
                        Outdent
                      </MenuItem>
                    )}
                  </>
                )}
                {onDuplicate && (
                  <MenuItem
                    icon={<Copy size={13} />}
                    onClick={() => {
                      setMenuOpen(false);
                      void onDuplicate(task);
                    }}
                  >
                    Duplicate task
                  </MenuItem>
                )}
                {onCopyLink && (
                  <>
                    <MenuItem
                      icon={<Link2 size={13} />}
                      onClick={() => {
                        setMenuOpen(false);
                        void onCopyLink(task, "wikilink");
                      }}
                    >
                      Copy [[wikilink]]
                    </MenuItem>
                    <MenuItem
                      icon={<Link2 size={13} />}
                      onClick={() => {
                        setMenuOpen(false);
                        void onCopyLink(task, "uri");
                      }}
                    >
                      Copy obsidian:// URI
                    </MenuItem>
                  </>
                )}
                <MenuItem
                  icon={<FileText size={13} />}
                  onClick={() => {
                    setMenuOpen(false);
                    void onOpenNote(task);
                  }}
                >
                  Open in note
                </MenuItem>
                {onMoveToProject && (
                  <div className="tf-task-menu-move">
                    <button
                      type="button"
                      role="menuitem"
                      className="tf-menu-item tf-task-menu-item"
                      onClick={() => setMoveOpen((prev) => !prev)}
                    >
                      <FolderInput size={13} />
                      <span>Move to project →</span>
                    </button>
                    {moveOpen && (
                      <div className="tf-task-submenu">
                        <button
                          type="button"
                          className="tf-menu-item tf-task-menu-item"
                          onClick={() => {
                            setMenuOpen(false);
                            setMoveOpen(false);
                            void onMoveToProject(task, inboxFile);
                          }}
                        >
                          Inbox
                        </button>
                        {projects
                          .filter((p) => p.filePath !== inboxFile)
                          .map((p) => (
                            <button
                              key={p.filePath}
                              type="button"
                              className="tf-menu-item tf-task-menu-item"
                              onClick={() => {
                                setMenuOpen(false);
                                setMoveOpen(false);
                                void onMoveToProject(task, p.filePath);
                              }}
                            >
                              {p.name}
                            </button>
                          ))}
                      </div>
                    )}
                  </div>
                )}
                <MenuItem
                  icon={<Trash2 size={13} />}
                  danger
                  onClick={() => void handleDeleteClick()}
                >
                  {confirmingDelete ? "Confirm delete?" : "Delete task"}
                </MenuItem>
            </Menu>
          </div>
        </div>
      </div>

      {datePickerOpen && (
        <div className="tf-row-popover-anchor">
          <DatePickerPopover
            dueDate={task.dueDate}
            dueTime={task.dueTime}
            recurrence={task.recurrence}
            weekStartsOnMonday={weekStartsOnMonday}
            onApply={async ({ dueDate, dueTime, recurrence }) => {
              await onUpdate(task, { dueDate, dueTime, recurrence });
            }}
            onClose={() => setDatePickerOpen(false)}
          />
        </div>
      )}

      {addingSubtask && (
        <form
          className="tf-inline-subtask-form"
          style={{ marginLeft: `${Math.min(task.indentLevel + 1, 6) * 18}px` }}
          onSubmit={(e) => void submitSubtask(e)}
        >
          <input
            type="text"
            className="tf-inline-subtask-input"
            placeholder="Subtask title..."
            value={subtaskTitle}
            onChange={(e) => setSubtaskTitle(e.target.value)}
            autoFocus
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                setAddingSubtask(false);
                setSubtaskTitle("");
              }
            }}
          />
          <Button type="submit" variant="primary" size="xs">
            Add
          </Button>
          <Button
            variant="secondary"
            size="xs"
            onClick={() => {
              setAddingSubtask(false);
              setSubtaskTitle("");
            }}
          >
            Cancel
          </Button>
        </form>
      )}
    </div>
  );
};
