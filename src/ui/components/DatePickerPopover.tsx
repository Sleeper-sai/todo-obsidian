import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Calendar,
  CalendarX,
  ChevronLeft,
  ChevronRight,
  Clock,
  Repeat,
  Sofa,
  Sun,
} from "lucide-react";
import {
  addDays,
  formatLocalDate,
  getNextWeekDate,
  getThisWeekendDate,
  getTodayStr,
  parseLocalDate,
} from "../../core/dateUtils";
import { isValidRecurrence } from "../../core/recurrence";
import { Button, IconButton, Popover } from "./primitives";

interface DatePickerPopoverProps {
  dueDate: string | null;
  dueTime?: string | null;
  recurrence?: string | null;
  weekStartsOnMonday?: boolean;
  hideTimeAndRepeat?: boolean;
  title?: string;
  onApply: (result: {
    dueDate: string | null;
    dueTime?: string | null;
    recurrence?: string | null;
  }) => Promise<void> | void;
  onClose: () => void;
}

export const DatePickerPopover: React.FC<DatePickerPopoverProps> = ({
  dueDate,
  dueTime = null,
  recurrence = null,
  weekStartsOnMonday = true,
  hideTimeAndRepeat = false,
  title,
  onApply,
  onClose,
}) => {
  const today = getTodayStr();
  const initialDate = parseLocalDate(dueDate ?? today) ?? new Date();

  const [cursorYear, setCursorYear] = useState(initialDate.getFullYear());
  const [cursorMonth, setCursorMonth] = useState(initialDate.getMonth());
  const [draftDate, setDraftDate] = useState<string | null>(dueDate);
  const [draftTime, setDraftTime] = useState(dueTime ?? "");
  const [draftRecurrence, setDraftRecurrence] = useState(recurrence ?? "");
  const [customRepeat, setCustomRepeat] = useState("");
  const [recError, setRecError] = useState<string | null>(null);
  const [focusedDay, setFocusedDay] = useState<string>(dueDate ?? today);
  const dayButtonRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const focusTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (focusTimerRef.current !== null) {
        window.clearTimeout(focusTimerRef.current);
      }
    };
  }, []);

  const tomorrow = addDays(today, 1);
  const thisWeekend = getThisWeekendDate(today);
  const nextWeek = getNextWeekDate(today, weekStartsOnMonday);

  const monthLabel = useMemo(() => {
    return new Date(cursorYear, cursorMonth, 1).toLocaleDateString(undefined, {
      month: "long",
      year: "numeric",
    });
  }, [cursorYear, cursorMonth]);

  const weekdayHeaders = weekStartsOnMonday
    ? ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"]
    : ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

  const calendarCells = useMemo(() => {
    const firstOfMonth = new Date(cursorYear, cursorMonth, 1);
    const startDow = firstOfMonth.getDay();
    const leadingBlanks = weekStartsOnMonday
      ? (startDow + 6) % 7
      : startDow;
    const daysInMonth = new Date(cursorYear, cursorMonth + 1, 0).getDate();
    const cells: { day: number | null; dateStr: string | null }[] = [];

    for (let i = 0; i < leadingBlanks; i++) {
      cells.push({ day: null, dateStr: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({
        day: d,
        dateStr: formatLocalDate(new Date(cursorYear, cursorMonth, d)),
      });
    }
    return cells;
  }, [cursorYear, cursorMonth, weekStartsOnMonday]);

  const prevMonth = () => {
    if (cursorMonth === 0) {
      setCursorYear((y) => y - 1);
      setCursorMonth(11);
    } else {
      setCursorMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (cursorMonth === 11) {
      setCursorYear((y) => y + 1);
      setCursorMonth(0);
    } else {
      setCursorMonth((m) => m + 1);
    }
  };

  const handleQuickPick = async (pickedDate: string | null) => {
    if (hideTimeAndRepeat) {
      await onApply({ dueDate: pickedDate });
      onClose();
      return;
    }
    setDraftDate(pickedDate);
    if (pickedDate) {
      const d = parseLocalDate(pickedDate);
      if (d) {
        setCursorYear(d.getFullYear());
        setCursorMonth(d.getMonth());
      }
    }
  };

  const handleDayClick = async (dateStr: string) => {
    if (hideTimeAndRepeat) {
      await onApply({ dueDate: dateStr });
      onClose();
      return;
    }
    setDraftDate(dateStr);
  };

  const handleSave = async () => {
    const effectiveRec =
      draftRecurrence === "__custom__"
        ? customRepeat.trim() || null
        : draftRecurrence.trim() || null;
    if (effectiveRec && !isValidRecurrence(effectiveRec)) {
      setRecError(`Unsupported rule: "${effectiveRec}"`);
      return;
    }
    setRecError(null);
    await onApply({
      dueDate: draftDate,
      dueTime: draftTime.trim() || null,
      recurrence: effectiveRec,
    });
    onClose();
  };

  const handleDayKeyDown = (
    e: React.KeyboardEvent<HTMLButtonElement>,
    dateStr: string
  ) => {
    let delta = 0;
    if (e.key === "ArrowLeft") delta = -1;
    else if (e.key === "ArrowRight") delta = 1;
    else if (e.key === "ArrowUp") delta = -7;
    else if (e.key === "ArrowDown") delta = 7;
    else return;

    e.preventDefault();
    const targetStr = addDays(dateStr, delta);
    setFocusedDay(targetStr);
    const targetParsed = parseLocalDate(targetStr);
    if (targetParsed) {
      if (
        targetParsed.getFullYear() !== cursorYear ||
        targetParsed.getMonth() !== cursorMonth
      ) {
        setCursorYear(targetParsed.getFullYear());
        setCursorMonth(targetParsed.getMonth());
      }
    }
    if (focusTimerRef.current !== null) {
      window.clearTimeout(focusTimerRef.current);
    }
    focusTimerRef.current = window.setTimeout(() => {
      focusTimerRef.current = null;
      dayButtonRefs.current.get(targetStr)?.focus();
    }, 0);
  };

  return (
    <Popover
      open
      onClose={onClose}
      ariaLabel={title ?? "Schedule task"}
      align="left"
      className="tf-date-popover"
    >
      {title && <div className="tf-date-popover-header">{title}</div>}

      <div className="tf-date-popover-quick">
        <button
          type="button"
          className={`tf-date-quick-item ${
            draftDate === today ? "is-selected" : ""
          }`}
          onClick={() => void handleQuickPick(today)}
        >
          <Sun size={14} className="tf-qp-today" />
          <span className="tf-qp-label">Today</span>
          <span className="tf-qp-hint">
            {new Date().toLocaleDateString(undefined, { weekday: "short" })}
          </span>
        </button>

        <button
          type="button"
          className={`tf-date-quick-item ${
            draftDate === tomorrow ? "is-selected" : ""
          }`}
          onClick={() => void handleQuickPick(tomorrow)}
        >
          <Sun size={14} className="tf-qp-tmrw" />
          <span className="tf-qp-label">Tomorrow</span>
          <span className="tf-qp-hint">
            {parseLocalDate(tomorrow)?.toLocaleDateString(undefined, {
              weekday: "short",
            })}
          </span>
        </button>

        <button
          type="button"
          className={`tf-date-quick-item ${
            draftDate === thisWeekend ? "is-selected" : ""
          }`}
          onClick={() => void handleQuickPick(thisWeekend)}
        >
          <Sofa size={14} className="tf-qp-weekend" />
          <span className="tf-qp-label">This weekend</span>
          <span className="tf-qp-hint">Sat</span>
        </button>

        <button
          type="button"
          className={`tf-date-quick-item ${
            draftDate === nextWeek ? "is-selected" : ""
          }`}
          onClick={() => void handleQuickPick(nextWeek)}
        >
          <Calendar size={14} className="tf-qp-next" />
          <span className="tf-qp-label">Next week</span>
          <span className="tf-qp-hint">
            {parseLocalDate(nextWeek)?.toLocaleDateString(undefined, {
              weekday: "short",
            })}
          </span>
        </button>

        <button
          type="button"
          className={`tf-date-quick-item ${
            draftDate === null ? "is-selected" : ""
          }`}
          onClick={() => void handleQuickPick(null)}
        >
          <CalendarX size={14} className="tf-qp-none" />
          <span className="tf-qp-label">No date</span>
        </button>
      </div>

      <div className="tf-date-cal">
        <div className="tf-date-cal-nav">
          <span className="tf-date-cal-title">{monthLabel}</span>
          <div className="tf-date-cal-arrows">
            <IconButton
              size="xs"
              ariaLabel="Previous month"
              onClick={prevMonth}
            >
              <ChevronLeft size={14} />
            </IconButton>
            <IconButton
              size="xs"
              ariaLabel="Next month"
              onClick={nextMonth}
            >
              <ChevronRight size={14} />
            </IconButton>
          </div>
        </div>

        <div className="tf-date-cal-grid">
          {weekdayHeaders.map((wd) => (
            <div key={wd} className="tf-date-cal-wd">
              {wd}
            </div>
          ))}
          {calendarCells.map((cell, idx) =>
            cell.dateStr === null ? (
              <div key={`b-${idx}`} className="tf-date-cal-blank" />
            ) : (
              <button
                key={cell.dateStr}
                ref={(el) => {
                  if (el) dayButtonRefs.current.set(cell.dateStr!, el);
                  else dayButtonRefs.current.delete(cell.dateStr!);
                }}
                type="button"
                tabIndex={
                  cell.dateStr === (draftDate ?? focusedDay) ? 0 : -1
                }
                aria-label={cell.dateStr}
                aria-selected={cell.dateStr === draftDate}
                className={`tf-date-cal-day ${
                  cell.dateStr === today ? "is-today" : ""
                } ${cell.dateStr === draftDate ? "is-selected" : ""}`}
                onClick={() => {
                  setFocusedDay(cell.dateStr!);
                  void handleDayClick(cell.dateStr!);
                }}
                onKeyDown={(e) => handleDayKeyDown(e, cell.dateStr!)}
              >
                {cell.day}
              </button>
            )
          )}
        </div>
      </div>

      {!hideTimeAndRepeat && (
        <div className="tf-date-popover-extra">
          <div className="tf-date-extra-row">
            <Clock size={13} />
            <input
              type="time"
              value={draftTime}
              onChange={(e) => setDraftTime(e.target.value)}
              className="tf-input-sm tf-date-extra-input"
              aria-label="Time"
            />
            {draftTime && (
              <button
                type="button"
                className="tf-btn-ghost tf-btn-xs"
                onClick={() => setDraftTime("")}
              >
                ×
              </button>
            )}
          </div>

          <div className="tf-date-extra-row">
            <Repeat size={13} />
            <select
              value={draftRecurrence}
              onChange={(e) => {
                setDraftRecurrence(e.target.value);
                setRecError(null);
              }}
              className="tf-input-sm tf-date-extra-input"
              aria-label="Repeat"
            >
              <option value="">No repeat</option>
              <option value="every day">Every day</option>
              <option value="every weekday">Every weekday</option>
              <option value="every weekend">Every weekend</option>
              <option value="every week">Every week</option>
              <option value="every 2 weeks">Every 2 weeks</option>
              <option value="every month">Every month</option>
              <option value="every last day">Every last day</option>
              <option value="every year">Every year</option>
              <option value="__custom__">Custom rule...</option>
            </select>
          </div>

          {draftRecurrence === "__custom__" && (
            <input
              type="text"
              placeholder="e.g. every 3rd friday, every! 2 weeks"
              value={customRepeat}
              onChange={(e) => {
                setCustomRepeat(e.target.value);
                setRecError(null);
              }}
              className="tf-input-sm tf-date-custom-rule"
            />
          )}
          {recError && <div className="tf-date-popover-error">{recError}</div>}
        </div>
      )}

      <div className="tf-date-popover-footer">
        <Button variant="secondary" size="xs" onClick={onClose}>
          Cancel
        </Button>
        {!hideTimeAndRepeat && (
          <Button
            variant="primary"
            size="xs"
            onClick={() => void handleSave()}
          >
            Save
          </Button>
        )}
      </div>
    </Popover>
  );
};
