import React, { useState } from "react";
import {
  Calendar,
  Flag,
  Folder,
  Plus,
  Repeat,
  Tag,
} from "lucide-react";
import { formatHumanDate, getTodayStr, addDays } from "../../core/dateUtils";
import { parseQuickAdd } from "../../core/quickAddParser";
import { Priority, ProjectInfo } from "../../types";

interface InlineTaskComposerProps {
  projects: ProjectInfo[];
  defaultFilePath?: string | null;
  defaultSection?: string | null;
  defaultDueDate?: string | null;
  defaultLabel?: string | null;
  placeholder?: string;
  compact?: boolean;
  onAdd: (params: {
    title: string;
    dueDate: string | null;
    dueTime: string | null;
    priority: Priority;
    labels: string[];
    recurrence: string | null;
    filePath: string | null;
    section: string | null;
  }) => Promise<void>;
}

export const InlineTaskComposer: React.FC<InlineTaskComposerProps> = ({
  projects,
  defaultFilePath = null,
  defaultSection = null,
  defaultDueDate = null,
  defaultLabel = null,
  placeholder = 'Task name (supports "tomorrow p1 #label every week")',
  compact = false,
  onAdd,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [text, setText] = useState("");
  const [manualPriority, setManualPriority] = useState<Priority | null>(null);
  const [manualDate, setManualDate] = useState<string | null>(defaultDueDate);
  const [selectedFile, setSelectedFile] = useState<string>(defaultFilePath ?? "");

  const knownNames = projects.map((p) => p.name);
  const parsed = parseQuickAdd(text, { knownProjectNames: knownNames });

  const effectivePriority = manualPriority ?? parsed.priority;
  const effectiveDueDate = parsed.dueDate ?? manualDate;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = text.trim();
    if (!raw || !parsed.title) return;

    let filePath: string | null = selectedFile || defaultFilePath || null;
    if (parsed.projectQuery) {
      const match = projects.find(
        (p) => p.name.toLowerCase() === parsed.projectQuery!.toLowerCase()
      );
      filePath = match ? match.filePath : filePath;
    }

    const labels = [...parsed.labels];
    if (
      defaultLabel &&
      !labels.some((l) => l.toLowerCase() === defaultLabel.toLowerCase())
    ) {
      labels.push(defaultLabel);
    }

    await onAdd({
      title: parsed.title,
      dueDate: effectiveDueDate,
      dueTime: parsed.dueTime,
      priority: effectivePriority,
      labels,
      recurrence: parsed.recurrence,
      filePath,
      section: parsed.sectionQuery ?? defaultSection,
    });

    setText("");
    setManualPriority(null);
    setManualDate(defaultDueDate);
  };

  if (!isOpen) {
    return (
      <button
        type="button"
        className={`tf-inline-trigger ${compact ? "is-compact" : ""}`}
        onClick={() => {
          setManualDate(defaultDueDate);
          setSelectedFile(defaultFilePath ?? "");
          setIsOpen(true);
        }}
      >
        <span className="tf-inline-trigger-plus">
          <Plus size={15} />
        </span>
        <span>Add task</span>
      </button>
    );
  }

  const today = getTodayStr();
  const tomorrow = addDays(today, 1);

  return (
    <form className="tf-composer-card" onSubmit={(e) => void handleSubmit(e)}>
      <input
        type="text"
        className="tf-composer-input"
        placeholder={placeholder}
        value={text}
        onChange={(e) => setText(e.target.value)}
        autoFocus
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            setIsOpen(false);
          }
        }}
      />

      {text.trim().length > 0 && (
        <div className="tf-composer-chips">
          {effectiveDueDate && (
            <span className="tf-chip is-date">
              <Calendar size={11} />
              {formatHumanDate(effectiveDueDate)}
              {parsed.dueTime ? ` ${parsed.dueTime}` : ""}
            </span>
          )}
          {effectivePriority < 4 && (
            <span className={`tf-chip is-p${effectivePriority}`}>
              <Flag size={11} /> P{effectivePriority}
            </span>
          )}
          {parsed.recurrence && (
            <span className="tf-chip is-recurrence">
              <Repeat size={11} /> {parsed.recurrence}
            </span>
          )}
          {parsed.labels.map((l) => (
            <span key={l} className="tf-chip is-label">
              <Tag size={11} /> #{l}
            </span>
          ))}
        </div>
      )}

      <div className="tf-composer-toolbar">
        <div className="tf-composer-controls">
          <input
            type="date"
            className="tf-composer-date"
            value={effectiveDueDate ?? ""}
            onChange={(e) => setManualDate(e.target.value || null)}
            title="Due date"
          />
          <button
            type="button"
            className={`tf-mini-btn ${effectiveDueDate === today ? "is-active" : ""}`}
            onClick={() => setManualDate(effectiveDueDate === today ? null : today)}
          >
            Today
          </button>
          <button
            type="button"
            className={`tf-mini-btn ${effectiveDueDate === tomorrow ? "is-active" : ""}`}
            onClick={() =>
              setManualDate(effectiveDueDate === tomorrow ? null : tomorrow)
            }
          >
            Tomorrow
          </button>

          <select
            className="tf-composer-select"
            value={effectivePriority}
            onChange={(e) =>
              setManualPriority(parseInt(e.target.value, 10) as Priority)
            }
            title="Priority"
          >
            <option value={4}>P4</option>
            <option value={3}>P3</option>
            <option value={2}>P2</option>
            <option value={1}>P1</option>
          </select>

          {!defaultFilePath && (
            <div className="tf-composer-proj-wrap">
              <Folder size={12} />
              <select
                className="tf-composer-select"
                value={selectedFile}
                onChange={(e) => setSelectedFile(e.target.value)}
                title="Target project"
              >
                <option value="">Inbox</option>
                {projects.map((p) => (
                  <option key={p.filePath} value={p.filePath}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <div className="tf-composer-actions">
          <button
            type="button"
            className="tf-btn-cancel"
            onClick={() => setIsOpen(false)}
          >
            Cancel
          </button>
          <button
            type="submit"
            className="tf-btn-save"
            disabled={!parsed.title}
          >
            Add task
          </button>
        </div>
      </div>
    </form>
  );
};
