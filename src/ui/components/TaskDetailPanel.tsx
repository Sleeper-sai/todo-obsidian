import React, { useEffect, useRef, useState } from "react";
import {
  Bell,
  Calendar,
  ChevronRight,
  Clock,
  Copy,
  FileText,
  Flag,
  Folder,
  IndentDecrease,
  Link2,
  Plus,
  Repeat,
  Tag,
  Target,
  Trash2,
  X,
} from "lucide-react";
import {
  formatDisplayTime,
  formatDuration,
  formatHumanDate,
  getTodayStr,
} from "../../core/dateUtils";
import { isValidRecurrence } from "../../core/recurrence";
import { Priority, ProjectInfo, TaskItem, TimeFormat } from "../../types";
import { DatePickerPopover } from "./DatePickerPopover";
import { Badge, Button, Checkbox, IconButton, Popover } from "./primitives";

export interface TaskDetailPanelProps {
  task: TaskItem;
  subtasks: TaskItem[];
  projects: ProjectInfo[];
  availableLabels: { name: string; openCount: number }[];
  inboxFile: string;
  weekStartsOnMonday: boolean;
  timeFormat: TimeFormat;
  confirmBeforeDelete: boolean;
  onClose: () => void;
  onSelectTask: (task: TaskItem) => void;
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
  onMoveToFile: (
    task: TaskItem,
    targetFilePath: string,
    targetSection: string | null
  ) => Promise<void>;
  onMoveToSection: (task: TaskItem, section: string | null) => Promise<void>;
  onAddSubtask: (parentTask: TaskItem, title: string) => Promise<void>;
  onChangeIndent: (
    task: TaskItem,
    direction: "indent" | "outdent"
  ) => Promise<void>;
  onDuplicate: (task: TaskItem) => Promise<void>;
  onDelete: (task: TaskItem) => Promise<void>;
  onOpenNote: (task: TaskItem) => Promise<void>;
  onCopyLink: (task: TaskItem, format: "wikilink" | "uri") => Promise<void>;
}

type ActiveMetaPopover =
  | null
  | "project"
  | "date"
  | "deadline"
  | "priority"
  | "labels"
  | "timing"
  | "recurrence";

export const TaskDetailPanel: React.FC<TaskDetailPanelProps> = ({
  task,
  subtasks,
  projects,
  availableLabels,
  inboxFile,
  weekStartsOnMonday,
  timeFormat,
  confirmBeforeDelete,
  onClose,
  onSelectTask,
  onToggle,
  onUpdate,
  onMoveToFile,
  onMoveToSection,
  onAddSubtask,
  onChangeIndent,
  onDuplicate,
  onDelete,
  onOpenNote,
  onCopyLink,
}) => {
  const today = getTodayStr();
  const [titleDraft, setTitleDraft] = useState(task.title);
  const [descDraft, setDescDraft] = useState(task.description ?? "");
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved">("idle");
  const [activePopover, setActiveMetaPopover] =
    useState<ActiveMetaPopover>(null);
  const [newSubtask, setNewSubtask] = useState("");
  const [deadlineDraft, setDeadlineDraft] = useState(task.deadline ?? "");
  const [durationDraft, setDurationDraft] = useState(
    task.durationMinutes ? String(task.durationMinutes) : ""
  );
  const [reminderDraft, setReminderDraft] = useState(task.reminder ?? "");
  const [labelDraft, setLabelDraft] = useState("");
  const [recDraft, setRecDraft] = useState(task.recurrence ?? "");
  const [recError, setRecError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const savedTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setTitleDraft(task.title);
    setDescDraft(task.description ?? "");
    setDeadlineDraft(task.deadline ?? "");
    setDurationDraft(task.durationMinutes ? String(task.durationMinutes) : "");
    setReminderDraft(task.reminder ?? "");
    setRecDraft(task.recurrence ?? "");
    setRecError(null);
    setConfirmDelete(false);
    setActiveMetaPopover(null);
  }, [task.id, task.title, task.description, task.deadline, task.durationMinutes, task.reminder, task.recurrence]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && activePopover === null) {
        e.preventDefault();
        onClose();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      if (savedTimerRef.current !== null) {
        window.clearTimeout(savedTimerRef.current);
      }
    };
  }, [onClose, activePopover]);

  const markSaved = () => {
    setSaveState("saved");
    if (savedTimerRef.current !== null) {
      window.clearTimeout(savedTimerRef.current);
    }
    savedTimerRef.current = window.setTimeout(() => {
      savedTimerRef.current = null;
      setSaveState("idle");
    }, 1800);
  };

  const commitUpdate = async (
    updates: Parameters<typeof onUpdate>[1]
  ): Promise<void> => {
    setSaveState("saving");
    await onUpdate(task, updates);
    markSaved();
  };

  const commitTitleDesc = async () => {
    const nextTitle = titleDraft.trim();
    if (!nextTitle) {
      setTitleDraft(task.title);
      return;
    }
    const nextDesc = descDraft;
    if (nextTitle === task.title && nextDesc === (task.description ?? "")) {
      return;
    }
    await commitUpdate({ title: nextTitle, description: nextDesc });
  };

  const currentProject = projects.find((p) => p.filePath === task.filePath);
  const projectLabel =
    currentProject?.name ??
    (task.filePath === inboxFile
      ? "Inbox"
      : task.filePath.replace(/\.md$/i, ""));

  const doneSubtasks = subtasks.filter((s) => s.completed).length;

  const handleAddSubtaskSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newSubtask.trim();
    if (!clean) return;
    setNewSubtask("");
    setSaveState("saving");
    await onAddSubtask(task, clean);
    markSaved();
  };

  const toggleLabel = async (labelName: string) => {
    const clean = labelName.replace(/^#/, "").trim();
    if (!clean) return;
    const exists = task.labels.some(
      (l) => l.toLowerCase() === clean.toLowerCase()
    );
    const next = exists
      ? task.labels.filter((l) => l.toLowerCase() !== clean.toLowerCase())
      : [...task.labels, clean];
    await commitUpdate({ labels: next });
  };

  return (
    <>
      <div
        className="tf-detail-backdrop"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        className="tf-detail-panel"
        role="dialog"
        aria-modal="false"
        aria-label={`Task details: ${task.title}`}
      >
        <div className="tf-detail-panel-header">
          <div className="tf-detail-panel-crumb">
            <Folder size={13} aria-hidden="true" />
            <span>
              {task.section
                ? `${projectLabel} / ${task.section}`
                : projectLabel}
            </span>
          </div>

          <div className="tf-detail-panel-header-right">
            {saveState !== "idle" && (
              <span className="tf-autosave-status" role="status">
                {saveState === "saving" ? "Saving…" : "Saved"}
              </span>
            )}
            <IconButton
              size="xs"
              ariaLabel="Open task in Markdown note"
              onClick={() => void onOpenNote(task)}
            >
              <FileText size={14} />
            </IconButton>
            <IconButton
              size="xs"
              ariaLabel="Copy wiki link"
              onClick={() => void onCopyLink(task, "wikilink")}
            >
              <Link2 size={14} />
            </IconButton>
            <IconButton
              size="xs"
              ariaLabel="Duplicate task"
              onClick={() => void onDuplicate(task)}
            >
              <Copy size={14} />
            </IconButton>
            <IconButton
              size="xs"
              danger
              ariaLabel={
                confirmDelete ? "Confirm delete task" : "Delete task"
              }
              onClick={() => {
                if (confirmBeforeDelete && !confirmDelete) {
                  setConfirmDelete(true);
                  return;
                }
                void onDelete(task).then(onClose);
              }}
            >
              <Trash2 size={14} />
            </IconButton>
            <IconButton
              size="xs"
              ariaLabel="Close task details"
              onClick={onClose}
            >
              <X size={16} />
            </IconButton>
          </div>
        </div>

        <div className="tf-detail-panel-body">
          {/* Left Column: Title, Description & Subtasks */}
          <div className="tf-detail-panel-main">
            <div className="tf-detail-title-row">
              <Checkbox
                variant="priority"
                priority={task.priority}
                checked={task.completed}
                ariaLabel={
                  task.completed ? "Mark task incomplete" : "Complete task"
                }
                onChange={() => void onToggle(task)}
              />
              <input
                type="text"
                className="tf-detail-panel-title-input"
                aria-label="Task title"
                value={titleDraft}
                onChange={(e) => setTitleDraft(e.target.value)}
                onBlur={() => void commitTitleDesc()}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || ((e.metaKey || e.ctrlKey) && e.key === "Enter")) {
                    e.preventDefault();
                    void commitTitleDesc();
                  }
                }}
              />
            </div>

            <textarea
              className="tf-detail-panel-desc-input"
              aria-label="Task description"
              rows={4}
              placeholder="Description (saved as indented Markdown lines)..."
              value={descDraft}
              onChange={(e) => setDescDraft(e.target.value)}
              onBlur={() => void commitTitleDesc()}
            />

            <div className="tf-detail-panel-subtasks">
              <div className="tf-detail-panel-section-label">
                Sub-tasks{" "}
                {subtasks.length > 0 && (
                  <span className="tf-section-count">
                    {doneSubtasks}/{subtasks.length}
                  </span>
                )}
              </div>

              {subtasks.length > 0 && (
                <div className="tf-detail-subtasks-list">
                  {subtasks.map((sub) => (
                    <div
                      key={sub.id}
                      className={`tf-detail-subtask-row ${
                        sub.completed ? "is-completed" : ""
                      }`}
                    >
                      <Checkbox
                        variant="priority"
                        priority={sub.priority}
                        checked={sub.completed}
                        ariaLabel={
                          sub.completed
                            ? `Mark "${sub.title}" incomplete`
                            : `Complete "${sub.title}"`
                        }
                        onChange={() => void onToggle(sub)}
                      />
                      <button
                        type="button"
                        className="tf-detail-subtask-title"
                        onClick={() => onSelectTask(sub)}
                      >
                        {sub.title}
                      </button>
                      {sub.dueDate && (
                        <span className="tf-detail-subtask-date">
                          {formatHumanDate(sub.dueDate, today)}
                        </span>
                      )}
                      <IconButton
                        size="xs"
                        ariaLabel={`Outdent "${sub.title}"`}
                        onClick={() => void onChangeIndent(sub, "outdent")}
                      >
                        <IndentDecrease size={12} />
                      </IconButton>
                    </div>
                  ))}
                </div>
              )}

              <form
                className="tf-detail-subtask-add"
                onSubmit={(e) => void handleAddSubtaskSubmit(e)}
              >
                <input
                  type="text"
                  className="tf-detail-subtask-input"
                  placeholder="Add sub-task..."
                  aria-label="New subtask title"
                  value={newSubtask}
                  onChange={(e) => setNewSubtask(e.target.value)}
                />
                <Button type="submit" variant="secondary" size="xs" icon={<Plus size={12} />}>
                  Add
                </Button>
              </form>
            </div>
          </div>

          {/* Right Column: Metadata Rail with Clickable Popover Rows */}
          <div className="tf-detail-panel-rail">
            {/* Project / Section Row */}
            <div className="tf-meta-row-wrap">
              <button
                type="button"
                className="tf-meta-rail-btn"
                onClick={() =>
                  setActiveMetaPopover((p) =>
                    p === "project" ? null : "project"
                  )
                }
              >
                <span className="tf-meta-rail-k">
                  <Folder size={13} /> Project
                </span>
                <span className="tf-meta-rail-v">
                  {task.section
                    ? `${projectLabel} / ${task.section}`
                    : projectLabel}
                </span>
                <ChevronRight size={13} className="tf-meta-rail-chev" />
              </button>
              {activePopover === "project" && (
                <Popover
                  open
                  align="right"
                  ariaLabel="Choose project and section"
                  onClose={() => setActiveMetaPopover(null)}
                  className="tf-meta-popover"
                >
                  <div className="tf-meta-pop-section">
                    <label className="tf-detail-field-label">Project</label>
                    <select
                      className="tf-input-sm"
                      aria-label="Target project"
                      value={task.filePath}
                      onChange={(e) => {
                        const target = e.target.value;
                        setSaveState("saving");
                        void onMoveToFile(task, target, null).then(() => {
                          markSaved();
                        });
                      }}
                    >
                      <option value={inboxFile}>Inbox</option>
                      {projects
                        .filter((p) => p.filePath !== inboxFile)
                        .map((p) => (
                          <option key={p.filePath} value={p.filePath}>
                            {p.name}
                          </option>
                        ))}
                    </select>
                  </div>
                  <div className="tf-meta-pop-section">
                    <label className="tf-detail-field-label">Section</label>
                    <select
                      className="tf-input-sm"
                      aria-label="Target section"
                      value={task.section ?? ""}
                      onChange={(e) => {
                        const sec = e.target.value || null;
                        setSaveState("saving");
                        void onMoveToSection(task, sec).then(() => {
                          markSaved();
                          setActiveMetaPopover(null);
                        });
                      }}
                    >
                      <option value="">(No Section)</option>
                      {(currentProject?.sections ?? [])
                        .filter((s) => s.headingLine !== null)
                        .map((s) => (
                          <option key={s.name} value={s.name}>
                            {s.name}
                          </option>
                        ))}
                    </select>
                  </div>
                </Popover>
              )}
            </div>

            {/* Due Date & Time Row */}
            <div className="tf-meta-row-wrap">
              <button
                type="button"
                className="tf-meta-rail-btn"
                onClick={() =>
                  setActiveMetaPopover((p) => (p === "date" ? null : "date"))
                }
              >
                <span className="tf-meta-rail-k">
                  <Calendar size={13} /> Date
                </span>
                <span className="tf-meta-rail-v">
                  {task.dueDate
                    ? `${formatHumanDate(task.dueDate, today)}${
                        task.dueTime
                          ? ` ${formatDisplayTime(task.dueTime, timeFormat)}`
                          : ""
                      }`
                    : "No date"}
                </span>
                <ChevronRight size={13} className="tf-meta-rail-chev" />
              </button>
              {activePopover === "date" && (
                <DatePickerPopover
                  dueDate={task.dueDate}
                  dueTime={task.dueTime}
                  recurrence={task.recurrence}
                  weekStartsOnMonday={weekStartsOnMonday}
                  onApply={async ({ dueDate, dueTime, recurrence }) => {
                    await commitUpdate({ dueDate, dueTime, recurrence });
                  }}
                  onClose={() => setActiveMetaPopover(null)}
                />
              )}
            </div>

            {/* Priority Row */}
            <div className="tf-meta-row-wrap">
              <button
                type="button"
                className="tf-meta-rail-btn"
                onClick={() =>
                  setActiveMetaPopover((p) =>
                    p === "priority" ? null : "priority"
                  )
                }
              >
                <span className="tf-meta-rail-k">
                  <Flag size={13} /> Priority
                </span>
                <span className="tf-meta-rail-v">
                  <Badge
                    tone={
                      task.priority === 1
                        ? "p1"
                        : task.priority === 2
                          ? "p2"
                          : task.priority === 3
                            ? "p3"
                            : "p4"
                    }
                  >
                    P{task.priority}
                  </Badge>
                </span>
                <ChevronRight size={13} className="tf-meta-rail-chev" />
              </button>
              {activePopover === "priority" && (
                <Popover
                  open
                  align="right"
                  ariaLabel="Set priority"
                  onClose={() => setActiveMetaPopover(null)}
                  className="tf-meta-popover"
                >
                  <div className="tf-meta-pop-list">
                    {([1, 2, 3, 4] as Priority[]).map((p) => (
                      <button
                        key={p}
                        type="button"
                        className={`tf-menu-item ${
                          task.priority === p ? "is-active" : ""
                        }`}
                        onClick={() => {
                          setActiveMetaPopover(null);
                          void commitUpdate({ priority: p });
                        }}
                      >
                        <Flag size={13} className={`tf-flag-p${p}`} />
                        <span>
                          Priority {p}
                          {p === 1
                            ? " (Urgent)"
                            : p === 2
                              ? " (High)"
                              : p === 3
                                ? " (Medium)"
                                : " (Normal)"}
                        </span>
                      </button>
                    ))}
                  </div>
                </Popover>
              )}
            </div>

            {/* Deadline Row */}
            <div className="tf-meta-row-wrap">
              <button
                type="button"
                className="tf-meta-rail-btn"
                onClick={() =>
                  setActiveMetaPopover((p) =>
                    p === "deadline" ? null : "deadline"
                  )
                }
              >
                <span className="tf-meta-rail-k">
                  <Target size={13} /> Deadline
                </span>
                <span className="tf-meta-rail-v">
                  {task.deadline
                    ? formatHumanDate(task.deadline, today)
                    : "None"}
                </span>
                <ChevronRight size={13} className="tf-meta-rail-chev" />
              </button>
              {activePopover === "deadline" && (
                <Popover
                  open
                  align="right"
                  ariaLabel="Set hard deadline"
                  onClose={() => setActiveMetaPopover(null)}
                  className="tf-meta-popover"
                >
                  <div className="tf-meta-pop-section">
                    <label className="tf-detail-field-label">
                      Hard deadline
                    </label>
                    <input
                      type="date"
                      className="tf-input-sm"
                      value={deadlineDraft}
                      onChange={(e) => {
                        const v = e.target.value;
                        setDeadlineDraft(v);
                        void commitUpdate({ deadline: v || null });
                      }}
                    />
                    {task.deadline && (
                      <Button
                        variant="ghost"
                        size="xs"
                        onClick={() => {
                          setDeadlineDraft("");
                          void commitUpdate({ deadline: null });
                          setActiveMetaPopover(null);
                        }}
                      >
                        Clear deadline
                      </Button>
                    )}
                  </div>
                </Popover>
              )}
            </div>

            {/* Labels Row */}
            <div className="tf-meta-row-wrap">
              <button
                type="button"
                className="tf-meta-rail-btn"
                onClick={() =>
                  setActiveMetaPopover((p) => (p === "labels" ? null : "labels"))
                }
              >
                <span className="tf-meta-rail-k">
                  <Tag size={13} /> Labels
                </span>
                <span className="tf-meta-rail-v">
                  {task.labels.length > 0
                    ? task.labels.map((l) => `#${l}`).join(", ")
                    : "None"}
                </span>
                <ChevronRight size={13} className="tf-meta-rail-chev" />
              </button>
              {activePopover === "labels" && (
                <Popover
                  open
                  align="right"
                  ariaLabel="Edit task labels"
                  onClose={() => setActiveMetaPopover(null)}
                  className="tf-meta-popover"
                >
                  <div className="tf-meta-pop-section">
                    <form
                      className="tf-detail-inline-row"
                      onSubmit={(e) => {
                        e.preventDefault();
                        const clean = labelDraft.replace(/^#/, "").trim();
                        if (!clean) return;
                        setLabelDraft("");
                        void toggleLabel(clean);
                      }}
                    >
                      <input
                        type="text"
                        className="tf-input-sm"
                        placeholder="Add label..."
                        value={labelDraft}
                        onChange={(e) => setLabelDraft(e.target.value)}
                      />
                      <Button type="submit" variant="primary" size="xs">
                        Add
                      </Button>
                    </form>
                    <div className="tf-meta-pop-chips">
                      {Array.from(
                        new Set([
                          ...task.labels,
                          ...availableLabels.map((l) => l.name),
                        ])
                      ).map((name) => {
                        const active = task.labels.some(
                          (l) => l.toLowerCase() === name.toLowerCase()
                        );
                        return (
                          <Badge
                            key={name}
                            tone={active ? "accent" : "neutral"}
                            onClick={() => void toggleLabel(name)}
                          >
                            #{name}
                          </Badge>
                        );
                      })}
                    </div>
                  </div>
                </Popover>
              )}
            </div>

            {/* Duration & Reminder Row */}
            <div className="tf-meta-row-wrap">
              <button
                type="button"
                className="tf-meta-rail-btn"
                onClick={() =>
                  setActiveMetaPopover((p) => (p === "timing" ? null : "timing"))
                }
              >
                <span className="tf-meta-rail-k">
                  <Bell size={13} /> Timing
                </span>
                <span className="tf-meta-rail-v">
                  {[
                    task.durationMinutes
                      ? formatDuration(task.durationMinutes)
                      : null,
                    task.reminder ? `🔔 ${task.reminder}` : null,
                  ]
                    .filter(Boolean)
                    .join(" · ") || "None"}
                </span>
                <ChevronRight size={13} className="tf-meta-rail-chev" />
              </button>
              {activePopover === "timing" && (
                <Popover
                  open
                  align="right"
                  ariaLabel="Set duration and reminder"
                  onClose={() => setActiveMetaPopover(null)}
                  className="tf-meta-popover"
                >
                  <div className="tf-meta-pop-section">
                    <label className="tf-detail-field-label">
                      <Clock size={11} /> Duration (minutes)
                    </label>
                    <input
                      type="number"
                      min="1"
                      className="tf-input-sm"
                      placeholder="e.g. 45"
                      value={durationDraft}
                      onChange={(e) => setDurationDraft(e.target.value)}
                      onBlur={() => {
                        const n = durationDraft.trim()
                          ? Math.max(1, parseInt(durationDraft.trim(), 10))
                          : null;
                        void commitUpdate({
                          durationMinutes:
                            n !== null && Number.isFinite(n) ? n : null,
                        });
                      }}
                    />
                    <label className="tf-detail-field-label">
                      <Bell size={11} /> Reminder (-30m, 09:00, YYYY-MM-DD HH:mm)
                    </label>
                    <input
                      type="text"
                      className="tf-input-sm"
                      placeholder="-30m or 09:00"
                      value={reminderDraft}
                      onChange={(e) => setReminderDraft(e.target.value)}
                      onBlur={() =>
                        void commitUpdate({
                          reminder: reminderDraft.trim() || null,
                        })
                      }
                    />
                  </div>
                </Popover>
              )}
            </div>

            {/* Recurrence Row */}
            <div className="tf-meta-row-wrap">
              <button
                type="button"
                className="tf-meta-rail-btn"
                onClick={() =>
                  setActiveMetaPopover((p) =>
                    p === "recurrence" ? null : "recurrence"
                  )
                }
              >
                <span className="tf-meta-rail-k">
                  <Repeat size={13} /> Repeat
                </span>
                <span className="tf-meta-rail-v">
                  {task.recurrence ?? "No repeat"}
                </span>
                <ChevronRight size={13} className="tf-meta-rail-chev" />
              </button>
              {activePopover === "recurrence" && (
                <Popover
                  open
                  align="right"
                  ariaLabel="Set recurrence"
                  onClose={() => setActiveMetaPopover(null)}
                  className="tf-meta-popover"
                >
                  <div className="tf-meta-pop-section">
                    {[
                      "",
                      "every day",
                      "every weekday",
                      "every week",
                      "every 2 weeks",
                      "every month",
                      "every year",
                    ].map((preset) => (
                      <button
                        key={preset || "none"}
                        type="button"
                        className={`tf-menu-item ${
                          (task.recurrence ?? "") === preset ? "is-active" : ""
                        }`}
                        onClick={() => {
                          setRecDraft(preset);
                          setRecError(null);
                          void commitUpdate({ recurrence: preset || null });
                          setActiveMetaPopover(null);
                        }}
                      >
                        {preset || "No repeat"}
                      </button>
                    ))}
                    <form
                      className="tf-detail-inline-row"
                      onSubmit={(e) => {
                        e.preventDefault();
                        const clean = recDraft.trim() || null;
                        if (clean && !isValidRecurrence(clean)) {
                          setRecError(`Unsupported rule: "${clean}"`);
                          return;
                        }
                        setRecError(null);
                        void commitUpdate({ recurrence: clean });
                        setActiveMetaPopover(null);
                      }}
                    >
                      <input
                        type="text"
                        className="tf-input-sm"
                        placeholder="Custom (e.g. every 3rd friday)"
                        value={recDraft}
                        onChange={(e) => {
                          setRecDraft(e.target.value);
                          setRecError(null);
                        }}
                      />
                      <Button type="submit" variant="primary" size="xs">
                        Apply
                      </Button>
                    </form>
                    {recError && (
                      <div className="tf-date-popover-error">{recError}</div>
                    )}
                  </div>
                </Popover>
              )}
            </div>
          </div>
        </div>
      </aside>
    </>
  );
};
