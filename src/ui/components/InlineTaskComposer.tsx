import React, { useEffect, useRef, useState } from "react";
import {
  Bell,
  Calendar,
  Clock,
  Flag,
  Folder,
  Plus,
  Repeat,
  SlidersHorizontal,
  Tag,
  Target,
} from "lucide-react";
import {
  addDays,
  formatDuration,
  formatHumanDate,
  getTodayStr,
} from "../../core/dateUtils";
import {
  AutocompleteSuggestion,
  buildHighlightedSegments,
  getAutocompleteTrigger,
} from "../../core/quickAddAutocomplete";
import { parseQuickAdd } from "../../core/quickAddParser";
import { Priority, ProjectInfo } from "../../types";
import { Button } from "./primitives";

interface InlineTaskComposerProps {
  projects: ProjectInfo[];
  availableLabels?: { name: string; openCount: number }[];
  defaultFilePath?: string | null;
  defaultSection?: string | null;
  defaultDueDate?: string | null;
  defaultLabel?: string | null;
  placeholder?: string;
  compact?: boolean;
  smartDateRecognition?: boolean;
  defaultPriority?: Priority;
  weekStartsOnMonday?: boolean;
  openSignal?: number;
  onAdd: (params: {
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
}

export const InlineTaskComposer: React.FC<InlineTaskComposerProps> = ({
  projects,
  availableLabels = [],
  defaultFilePath = null,
  defaultSection = null,
  defaultDueDate = null,
  defaultLabel = null,
  placeholder = 'Task name (supports "mon 3pm p1 #Work /Section @label !30m before for 45m")',
  compact = false,
  smartDateRecognition = true,
  defaultPriority = 4,
  weekStartsOnMonday = true,
  openSignal = 0,
  onAdd,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const [text, setText] = useState("");
  const [cursorPos, setCursorPos] = useState(0);
  const [acIndex, setAcIndex] = useState(0);
  const [acDismissed, setAcDismissed] = useState(false);
  const [manualPriority, setManualPriority] = useState<Priority | null>(null);
  const [manualDate, setManualDate] = useState<string | null>(defaultDueDate);
  const [manualTime, setManualTime] = useState("");
  const [manualDeadline, setManualDeadline] = useState("");
  const [manualDuration, setManualDuration] = useState("");
  const [manualReminder, setManualReminder] = useState("");
  const [manualRecurrence, setManualRecurrence] = useState("");
  const [manualLabels, setManualLabels] = useState("");
  const [manualSection, setManualSection] = useState(defaultSection ?? "");
  const [selectedFile, setSelectedFile] = useState<string>(defaultFilePath ?? "");

  const inputRef = useRef<HTMLInputElement | null>(null);
  const backdropRef = useRef<HTMLDivElement | null>(null);
  const focusTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (focusTimerRef.current !== null) {
        window.clearTimeout(focusTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (openSignal > 0 && !compact) {
      setIsOpen(true);
      if (focusTimerRef.current !== null) {
        window.clearTimeout(focusTimerRef.current);
      }
      focusTimerRef.current = window.setTimeout(() => {
        focusTimerRef.current = null;
        inputRef.current?.focus();
      }, 10);
    }
  }, [openSignal, compact]);

  const knownNames = projects.map((p) => p.name);
  const parsed = parseQuickAdd(text, {
    knownProjectNames: knownNames,
    smartDateRecognition,
    defaultPriority,
    weekStartsOnMonday,
  });
  const highlightSegments = buildHighlightedSegments(text, parsed.tokens);
  const trigger = acDismissed
    ? null
    : getAutocompleteTrigger(text, cursorPos, {
        projects,
        labels: availableLabels,
        selectedProjectPath: selectedFile || defaultFilePath,
      });

  const effectivePriority = manualPriority ?? parsed.priority;
  const effectiveDueDate = parsed.dueDate ?? manualDate;
  const effectiveDueTime = manualTime || parsed.dueTime;
  const effectiveDeadline = manualDeadline || parsed.deadline;
  const parsedDurVal = manualDuration.trim()
    ? parseInt(manualDuration.trim(), 10)
    : NaN;
  const effectiveDuration =
    Number.isFinite(parsedDurVal) && parsedDurVal > 0
      ? parsedDurVal
      : parsed.durationMinutes;
  const effectiveReminder = manualReminder.trim() || parsed.reminder;
  const effectiveRecurrence = manualRecurrence || parsed.recurrence;

  const extraLabels = manualLabels
    .split(/[,\s]+/)
    .map((l) => l.replace(/^#/, "").trim())
    .filter(Boolean);
  const mergedLabels = [...parsed.labels];
  for (const el of extraLabels) {
    if (!mergedLabels.some((l) => l.toLowerCase() === el.toLowerCase())) {
      mergedLabels.push(el);
    }
  }

  const activeProject = projects.find(
    (p) => p.filePath === (selectedFile || defaultFilePath)
  );
  const availableSections =
    activeProject?.sections.filter((s) => s.headingLine !== null) ?? [];

  const submitComposer = async () => {
    const raw = text.trim();
    if (!raw || !parsed.title) return;

    let filePath: string | null = selectedFile || defaultFilePath || null;
    if (parsed.projectQuery) {
      const match = projects.find(
        (p) => p.name.toLowerCase() === parsed.projectQuery!.toLowerCase()
      );
      filePath = match ? match.filePath : filePath;
    }

    const labels = [...mergedLabels];
    if (
      defaultLabel &&
      !labels.some((l) => l.toLowerCase() === defaultLabel.toLowerCase())
    ) {
      labels.push(defaultLabel);
    }

    await onAdd({
      title: parsed.title,
      dueDate: effectiveDueDate,
      dueTime: effectiveDueTime,
      deadline: effectiveDeadline,
      durationMinutes: effectiveDuration,
      reminder: effectiveReminder,
      priority: effectivePriority,
      labels,
      recurrence: effectiveRecurrence,
      filePath,
      section: manualSection || parsed.sectionQuery || defaultSection,
    });

    setText("");
    setManualPriority(null);
    setManualDate(defaultDueDate);
    setManualTime("");
    setManualDeadline("");
    setManualDuration("");
    setManualReminder("");
    setManualRecurrence("");
    setManualLabels("");
    setManualSection(defaultSection ?? "");
    setAcDismissed(false);
    if (focusTimerRef.current !== null) {
      window.clearTimeout(focusTimerRef.current);
    }
    focusTimerRef.current = window.setTimeout(() => {
      focusTimerRef.current = null;
      inputRef.current?.focus();
    }, 0);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void submitComposer();
  };

  const applySuggestion = (sug: AutocompleteSuggestion) => {
    if (!trigger) return;
    const nextText =
      text.slice(0, trigger.start) +
      sug.insertText +
      text.slice(trigger.end);
    const nextCur = trigger.start + sug.insertText.length;
    setText(nextText);
    setCursorPos(nextCur);
    setAcIndex(0);
    if (focusTimerRef.current !== null) {
      window.clearTimeout(focusTimerRef.current);
    }
    focusTimerRef.current = window.setTimeout(() => {
      focusTimerRef.current = null;
      if (inputRef.current) {
        inputRef.current.focus();
        inputRef.current.setSelectionRange(nextCur, nextCur);
      }
    }, 0);
  };

  if (!isOpen) {
    return (
      <button
        type="button"
        className={`tf-inline-trigger ${compact ? "is-compact" : ""}`}
        onClick={() => {
          setManualDate(defaultDueDate);
          setSelectedFile(defaultFilePath ?? "");
          setManualSection(defaultSection ?? "");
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
    <form className="tf-composer-card" onSubmit={handleSubmit}>
      <div className="tf-hl-input-wrap">
        <div
          ref={backdropRef}
          className="tf-hl-backdrop tf-hl-backdrop-inline"
          aria-hidden="true"
        >
          {highlightSegments.map((seg, i) =>
            seg.kind ? (
              <span key={i} className={`tf-hl-tok is-${seg.kind}`}>
                {seg.text}
              </span>
            ) : (
              <span key={i}>{seg.text}</span>
            )
          )}
        </div>
        <input
          ref={inputRef}
          type="text"
          className="tf-composer-input tf-hl-input"
          placeholder={placeholder}
          value={text}
          spellCheck={false}
          onChange={(e) => {
            setText(e.target.value);
            setCursorPos(e.target.selectionStart ?? e.target.value.length);
            setAcDismissed(false);
            setAcIndex(0);
          }}
          onClick={(e) =>
            setCursorPos(e.currentTarget.selectionStart ?? text.length)
          }
          onScroll={(e) => {
            if (backdropRef.current) {
              backdropRef.current.scrollLeft = e.currentTarget.scrollLeft;
            }
          }}
          autoFocus
          onKeyDown={(e) => {
            if (trigger && trigger.suggestions.length > 0) {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setAcIndex((prev) => (prev + 1) % trigger.suggestions.length);
                return;
              }
              if (e.key === "ArrowUp") {
                e.preventDefault();
                setAcIndex(
                  (prev) =>
                    (prev - 1 + trigger.suggestions.length) %
                    trigger.suggestions.length
                );
                return;
              }
              if (e.key === "Tab" || e.key === "Enter") {
                e.preventDefault();
                applySuggestion(
                  trigger.suggestions[
                    Math.min(acIndex, trigger.suggestions.length - 1)
                  ]
                );
                return;
              }
              if (e.key === "Escape") {
                e.preventDefault();
                setAcDismissed(true);
                return;
              }
            }
            if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
              e.preventDefault();
              void submitComposer();
              return;
            }
            if (e.key === "Escape") {
              e.preventDefault();
              setIsOpen(false);
            }
          }}
        />
        {trigger && trigger.suggestions.length > 0 && (
          <div className="tf-ac-dropdown">
            {trigger.suggestions.map((sug, idx) => (
              <button
                key={`${sug.kind}-${sug.label}`}
                type="button"
                className={`tf-ac-item ${idx === acIndex ? "is-active" : ""}`}
                onMouseDown={(e) => {
                  e.preventDefault();
                  applySuggestion(sug);
                }}
              >
                <span className="tf-ac-icon">
                  {sug.kind === "project"
                    ? "📁"
                    : sug.kind === "section"
                      ? "/"
                      : "#"}
                </span>
                <span className="tf-ac-label">{sug.label}</span>
                {sug.detail && (
                  <span className="tf-ac-detail">{sug.detail}</span>
                )}
              </button>
            ))}
          </div>
        )}
      </div>

      {(text.trim().length > 0 ||
        effectiveDueTime ||
        effectiveDeadline ||
        effectiveDuration ||
        effectiveReminder ||
        effectiveRecurrence ||
        mergedLabels.length > 0) && (
        <div className="tf-composer-chips">
          {effectiveDueDate && (
            <span className="tf-chip is-date">
              <Calendar size={11} />
              {formatHumanDate(effectiveDueDate)}
              {effectiveDueTime ? ` ${effectiveDueTime}` : ""}
            </span>
          )}
          {effectiveDeadline && (
            <span className="tf-chip is-deadline">
              <Target size={11} /> {formatHumanDate(effectiveDeadline)}
            </span>
          )}
          {effectiveDuration && (
            <span className="tf-chip is-duration">
              <Clock size={11} /> {formatDuration(effectiveDuration)}
            </span>
          )}
          {effectiveReminder && (
            <span className="tf-chip is-reminder">
              <Bell size={11} /> {effectiveReminder}
            </span>
          )}
          {effectivePriority < 4 && (
            <span className={`tf-chip is-p${effectivePriority}`}>
              <Flag size={11} /> P{effectivePriority}
            </span>
          )}
          {effectiveRecurrence && (
            <span className="tf-chip is-recurrence">
              <Repeat size={11} /> {effectiveRecurrence}
            </span>
          )}
          {mergedLabels.map((l) => (
            <span key={l} className="tf-chip is-label">
              <Tag size={11} /> #{l}
            </span>
          ))}
        </div>
      )}

      {showDetails && (
        <div className="tf-composer-details-row">
          <label className="tf-edit-field">
            <span>Date</span>
            <input
              type="date"
              value={effectiveDueDate ?? ""}
              onChange={(e) => setManualDate(e.target.value || null)}
            />
          </label>
          <label className="tf-edit-field">
            <span>Time</span>
            <input
              type="time"
              value={manualTime}
              onChange={(e) => setManualTime(e.target.value)}
            />
          </label>
          <label className="tf-edit-field">
            <span>Deadline</span>
            <input
              type="date"
              value={manualDeadline}
              onChange={(e) => setManualDeadline(e.target.value)}
            />
          </label>
          <label className="tf-edit-field">
            <span>Duration (min)</span>
            <input
              type="number"
              min={1}
              placeholder="45"
              value={manualDuration}
              onChange={(e) => setManualDuration(e.target.value)}
            />
          </label>
          <label className="tf-edit-field">
            <span>Reminder</span>
            <input
              type="text"
              placeholder="-30m or 09:00"
              value={manualReminder}
              onChange={(e) => setManualReminder(e.target.value)}
            />
          </label>
          <label className="tf-edit-field">
            <span>Repeat</span>
            <select
              value={manualRecurrence}
              onChange={(e) => setManualRecurrence(e.target.value)}
            >
              <option value="">No repeat</option>
              <option value="every day">Every day</option>
              <option value="every weekday">Every weekday</option>
              <option value="every week">Every week</option>
              <option value="every 2 weeks">Every 2 weeks</option>
              <option value="every month">Every month</option>
              <option value="every year">Every year</option>
            </select>
          </label>
          <label className="tf-edit-field">
            <span>Labels</span>
            <input
              type="text"
              placeholder="work, urgent"
              value={manualLabels}
              onChange={(e) => setManualLabels(e.target.value)}
            />
          </label>
          {availableSections.length > 0 && (
            <label className="tf-edit-field">
              <span>Section</span>
              <select
                value={manualSection}
                onChange={(e) => setManualSection(e.target.value)}
              >
                <option value="">(No Section)</option>
                {availableSections.map((sec) => (
                  <option key={sec.headingLine ?? sec.name} value={sec.name}>
                    {sec.name}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      )}

      <div className="tf-composer-toolbar">
        <div className="tf-composer-controls">
          <button
            type="button"
            className={`tf-qa-pill ${effectiveDueDate ? "is-active" : ""}`}
            onClick={() => {
              if (!effectiveDueDate) setManualDate(today);
              else if (effectiveDueDate === today) setManualDate(tomorrow);
              else setManualDate(null);
            }}
            title="Cycle due date (Today / Tomorrow / Clear)"
          >
            <Calendar size={12} />
            <span>
              {effectiveDueDate ? formatHumanDate(effectiveDueDate) : "Due date"}
            </span>
          </button>

          <button
            type="button"
            className={`tf-qa-pill ${effectivePriority < 4 ? "is-active" : ""}`}
            onClick={() => {
              const next: Priority =
                effectivePriority === 4
                  ? 1
                  : effectivePriority === 1
                    ? 2
                    : effectivePriority === 2
                      ? 3
                      : 4;
              setManualPriority(next);
            }}
            title="Cycle priority (P1–P4)"
          >
            <Flag size={12} />
            <span>P{effectivePriority}</span>
          </button>

          {!defaultFilePath && (
            <button
              type="button"
              className={`tf-qa-pill ${selectedFile ? "is-active" : ""}`}
              onClick={() => {
                const opts = ["", ...projects.map((p) => p.filePath)];
                const idx = opts.indexOf(selectedFile);
                setSelectedFile(opts[(idx + 1) % opts.length] ?? "");
                setManualSection("");
              }}
              title="Cycle target project"
            >
              <Folder size={12} />
              <span>
                {selectedFile
                  ? projects.find((p) => p.filePath === selectedFile)?.name ??
                    "Project"
                  : "Inbox"}
              </span>
            </button>
          )}

          <button
            type="button"
            className={`tf-qa-pill ${showDetails ? "is-active" : ""}`}
            aria-expanded={showDetails}
            onClick={() => setShowDetails((v) => !v)}
            title="Show more task details (date picker, time, repeat, labels, section)"
          >
            <SlidersHorizontal size={12} />
            <span>{showDetails ? "Less details" : "More details"}</span>
          </button>
        </div>

        <div className="tf-composer-actions">
          <span className="tf-composer-hint">Esc · ⌘/Ctrl+Enter</span>
          <Button variant="secondary" size="sm" onClick={() => setIsOpen(false)}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            size="sm"
            disabled={!parsed.title}
          >
            Add task
          </Button>
        </div>
      </div>
    </form>
  );
};
