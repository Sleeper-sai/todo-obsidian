import React, { useMemo } from "react";
import { Award, CheckCircle2, Flame, Target } from "lucide-react";
import { getTodayStr } from "../../core/dateUtils";
import { computeProductivityStats } from "../../core/productivity";
import { TaskItem } from "../../types";

interface ProductivityViewProps {
  tasks: TaskItem[];
  weekStartsOnMonday: boolean;
  dailyGoal: number;
  weeklyGoal: number;
  onOpenHistory: () => void;
}

export const ProductivityView: React.FC<ProductivityViewProps> = ({
  tasks,
  weekStartsOnMonday,
  dailyGoal,
  weeklyGoal,
  onOpenHistory,
}) => {
  const today = getTodayStr();
  const stats = useMemo(
    () =>
      computeProductivityStats(
        tasks,
        today,
        weekStartsOnMonday,
        dailyGoal,
        weeklyGoal
      ),
    [tasks, today, weekStartsOnMonday, dailyGoal, weeklyGoal]
  );

  const dailyPct = Math.min(
    100,
    Math.round((stats.completedToday / stats.dailyGoal) * 100)
  );
  const weeklyPct = Math.min(
    100,
    Math.round((stats.completedThisWeek / stats.weeklyGoal) * 100)
  );
  const maxBar = Math.max(
    stats.dailyGoal,
    ...stats.last7Days.map((d) => d.count),
    1
  );

  return (
    <div className="tf-productivity-view">
      {/* Karma Hero Card */}
      <div className="tf-karma-card">
        <div className="tf-karma-left">
          <div className="tf-karma-badge">
            <Award size={22} />
            <span>{stats.karmaLevel}</span>
          </div>
          <div className="tf-karma-score">{stats.karmaScore} Karma</div>
          <div className="tf-karma-sub">
            {stats.totalCompletedWithDate} completed tasks tracked via ✅ dates
            {stats.nextLevelScore > stats.karmaScore &&
              ` · ${stats.nextLevelScore - stats.karmaScore} pts to next level`}
          </div>
        </div>
        <button
          type="button"
          className="tf-btn-secondary tf-btn-sm"
          onClick={onOpenHistory}
        >
          View Activity Log
        </button>
      </div>

      {/* Goals & Streaks Grid */}
      <div className="tf-prod-grid">
        <div className="tf-prod-card">
          <div className="tf-prod-card-head">
            <Target size={16} />
            <span>Daily Goal</span>
            {stats.dailyGoalMet && (
              <span className="tf-goal-badge">Goal met!</span>
            )}
          </div>
          <div className="tf-prod-metric">
            <strong>{stats.completedToday}</strong> / {stats.dailyGoal} tasks
          </div>
          <div className="tf-progress-track" role="progressbar" aria-valuenow={dailyPct} aria-valuemin={0} aria-valuemax={100}>
            <div className="tf-progress-fill" style={{ width: `${dailyPct}%` }} />
          </div>
        </div>

        <div className="tf-prod-card">
          <div className="tf-prod-card-head">
            <CheckCircle2 size={16} />
            <span>Weekly Goal</span>
            {stats.weeklyGoalMet && (
              <span className="tf-goal-badge">Goal met!</span>
            )}
          </div>
          <div className="tf-prod-metric">
            <strong>{stats.completedThisWeek}</strong> / {stats.weeklyGoal} tasks
          </div>
          <div className="tf-progress-track" role="progressbar" aria-valuenow={weeklyPct} aria-valuemin={0} aria-valuemax={100}>
            <div className="tf-progress-fill" style={{ width: `${weeklyPct}%` }} />
          </div>
        </div>

        <div className="tf-prod-card">
          <div className="tf-prod-card-head">
            <Flame size={16} className="tf-streak-icon" />
            <span>Daily Streaks</span>
          </div>
          <div className="tf-prod-metric">
            <strong>{stats.currentDailyStreak}</strong>{" "}
            {stats.currentDailyStreak === 1 ? "day" : "days"} current
          </div>
          <div className="tf-prod-sub">
            Best streak: {stats.bestDailyStreak}{" "}
            {stats.bestDailyStreak === 1 ? "day" : "days"}
          </div>
        </div>
      </div>

      {/* Last 7 Days Bar Chart */}
      <div className="tf-prod-chart-card">
        <h3 className="tf-section-title">Last 7 Days</h3>
        <div className="tf-bar-chart">
          {stats.last7Days.map((day) => {
            const heightPct = Math.round((day.count / maxBar) * 100);
            return (
              <div key={day.dateStr} className="tf-bar-col">
                <span className="tf-bar-val">{day.count}</span>
                <div className="tf-bar-track">
                  <div
                    className={`tf-bar-fill ${day.goalMet ? "is-goal-met" : ""}`}
                    style={{ height: `${Math.max(day.count > 0 ? 8 : 0, heightPct)}%` }}
                    title={`${day.dateStr}: ${day.count} completed`}
                  />
                </div>
                <span className="tf-bar-lbl">{day.label}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
