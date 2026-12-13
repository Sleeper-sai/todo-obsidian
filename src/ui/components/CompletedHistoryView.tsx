import React, { useMemo, useState } from "react";
import { CheckCircle2, FileText, RotateCcw } from "lucide-react";
import {
  addDays,
  formatHumanDate,
  getTodayStr,
  parseLocalDate,
} from "../../core/dateUtils";
import { ProjectInfo, TaskItem } from "../../types";

interface CompletedHistoryViewProps {
  tasks: TaskItem[];
  projects: ProjectInfo[];
  projectNameMap: Map<string, string>;
  weekStartsOnMonday: boolean;
  onUncomplete: (task: TaskItem) => Promise<void>;
  onOpenNote: (task: TaskItem) => Promise<void>;
  onOpenDetail: (task: TaskItem) => void;
}

type HistoryRange = "today" | "week" | "all";

export const CompletedHistoryView: React.FC<CompletedHistoryViewProps> = ({
  tasks,
  projects,
  projectNameMap,
  weekStartsOnMonday,
  onUncomplete,
  onOpenNote,
  onOpenDetail,
}) => {
  const [range, setRange] = useState<HistoryRange>("week");
  const [projectFilter, setProjectFilter] = useState<string>("all");
  const today = getTodayStr();

  const weekStartStr = useMemo(() => {
    const d = parseLocalDate(today) ?? new Date();
    const dow = d.getDay();
    const offset = weekStartsOnMonday ? (dow + 6) % 7 : dow;
    return addDays(today, -offset);
  }, [today, weekStartsOnMonday]);

  const completedTasks = useMemo(() => {
    return tasks.filter((t) => {
      if (!t.completed) return false;
      if (projectFilter !== "all" && t.filePath !== projectFilter) return false;
      if (range === "today") return t.completedDate === today;
      if (range === "week") {
        return t.completedDate !== null && t.completedDate >= weekStartStr;
      }
      return true;
    });
  }, [tasks, projectFilter, range, today, weekStartStr]);

  const groupedByDate = useMemo(() => {
    const map = new Map<string, TaskItem[]>();
    for (const t of completedTasks) {
      const key = t.completedDate ?? "__undated__";
      const list = map.get(key) ?? [];
      list.push(t);
      map.set(key, list);
    }
    return Array.from(map.entries()).sort((a, b) => {
      if (a[0] === "__undated__") return 1;
      if (b[0] === "__undated__") return -1;
      return b[0].localeCompare(a[0]);
    });
  }, [completedTasks]);

  return (
    <div className="tf-history-view">
      <div className="tf-history-toolbar">
        <div className="tf-view-switch" role="group" aria-label="Activity range">
          <button
            type="button"
            className={`tf-switch-btn ${range === "today" ? "is-active" : ""}`}
            onClick={() => setRange("today")}
          >
            Today
          </button>
          <button
            type="button"
            className={`tf-switch-btn ${range === "week" ? "is-active" : ""}`}
            onClick={() => setRange("week")}
          >
            This Week
          </button>
          <button
            type="button"
            className={`tf-switch-btn ${range === "all" ? "is-active" : ""}`}
            onClick={() => setRange("all")}
          >
            All Completed
          </button>
        </div>

        <select
          className="tf-input-sm"
          value={projectFilter}
          onChange={(e) => setProjectFilter(e.target.value)}
          aria-label="Filter completed tasks by project"
        >
          <option value="all">All projects</option>
          {projects.map((p) => (
            <option key={p.filePath} value={p.filePath}>
              {p.name}
            </option>
          ))}
        </select>
      </div>

      {groupedByDate.length === 0 ? (
        <div className="tf-empty-state">
          <CheckCircle2 size={32} className="tf-empty-icon" />
          <p>No completed tasks in this period yet.</p>
        </div>
      ) : (
        groupedByDate.map(([dateKey, list]) => {
          const headerLabel =
            dateKey === "__undated__"
              ? "Completed (no completion date)"
              : `${formatHumanDate(dateKey, today)} (${dateKey})`;

          return (
            <section key={dateKey} className="tf-section-group">
              <div className="tf-section-header">
                <h3 className="tf-section-title">
                  {headerLabel}
                  <span className="tf-section-count">{list.length}</span>
                </h3>
              </div>

              <div className="tf-task-list">
                {list.map((task) => (
                  <div key={task.id} className="tf-history-row">
                    <CheckCircle2 size={15} className="tf-history-check" />
                    <button
                      type="button"
                      className="tf-history-title"
                      onClick={() => onOpenDetail(task)}
                    >
                      {task.title}
                    </button>
                    {projectNameMap.get(task.filePath) && (
                      <span className="tf-meta-project">
                        {projectNameMap.get(task.filePath)}
                      </span>
                    )}
                    <button
                      type="button"
                      className="tf-btn-secondary tf-btn-xs"
                      title="Reopen / uncomplete task"
                      onClick={() => void onUncomplete(task)}
                    >
                      <RotateCcw size={12} /> Uncomplete
                    </button>
                    <button
                      type="button"
                      className="tf-action-btn"
                      title="Open in note"
                      onClick={() => void onOpenNote(task)}
                    >
                      <FileText size={13} />
                    </button>
                  </div>
                ))}
              </div>
            </section>
          );
        })
      )}
    </div>
  );
};
