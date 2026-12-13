import { TaskItem } from "../types";
import { addDays, parseLocalDate } from "./dateUtils";

export interface DailyCompletionStat {
  dateStr: string;
  label: string;
  count: number;
  goalMet: boolean;
}

export interface ProductivityStats {
  completedToday: number;
  completedThisWeek: number;
  totalCompletedWithDate: number;
  dailyGoal: number;
  weeklyGoal: number;
  dailyGoalMet: boolean;
  weeklyGoalMet: boolean;
  currentDailyStreak: number;
  bestDailyStreak: number;
  karmaScore: number;
  karmaLevel: string;
  nextLevelScore: number;
  last7Days: DailyCompletionStat[];
}

const KARMA_RANKS: { min: number; name: string }[] = [
  { min: 0, name: "Beginner" },
  { min: 100, name: "Novice" },
  { min: 300, name: "Intermediate" },
  { min: 700, name: "Professional" },
  { min: 1500, name: "Expert" },
  { min: 3000, name: "Master" },
  { min: 6000, name: "Grandmaster" },
  { min: 10000, name: "Enlightened" },
];

/**
 * Computes Todoist-style goals, streaks, and Karma score strictly from `✅ YYYY-MM-DD`
 * completion dates in the vault.
 */
export function computeProductivityStats(
  tasks: TaskItem[],
  todayStr: string,
  weekStartsOnMonday: boolean,
  dailyGoal: number,
  weeklyGoal: number
): ProductivityStats {
  const safeDailyGoal = Math.max(1, dailyGoal);
  const safeWeeklyGoal = Math.max(1, weeklyGoal);

  const countByDate = new Map<string, number>();
  let totalCompletedWithDate = 0;
  let karmaScore = 0;

  for (const t of tasks) {
    if (!t.completed || !t.completedDate) continue;
    totalCompletedWithDate++;
    countByDate.set(t.completedDate, (countByDate.get(t.completedDate) ?? 0) + 1);
    // Priority-weighted points per completed task (P1=15, P2=12, P3=10, P4=8)
    const weight =
      t.priority === 1 ? 15 : t.priority === 2 ? 12 : t.priority === 3 ? 10 : 8;
    karmaScore += weight;
  }

  const completedToday = countByDate.get(todayStr) ?? 0;

  // Week start boundary for completedThisWeek
  const todayDate = parseLocalDate(todayStr) ?? new Date();
  const dow = todayDate.getDay();
  const offsetToStart = weekStartsOnMonday ? (dow + 6) % 7 : dow;
  const weekStartStr = addDays(todayStr, -offsetToStart);
  const weekEndStr = addDays(weekStartStr, 6);

  let completedThisWeek = 0;
  for (const [dateStr, count] of countByDate.entries()) {
    if (dateStr >= weekStartStr && dateStr <= weekEndStr) {
      completedThisWeek += count;
    }
  }

  // Last 7 days bar chart data
  const last7Days: DailyCompletionStat[] = [];
  for (let offset = -6; offset <= 0; offset++) {
    const dStr = addDays(todayStr, offset);
    const d = parseLocalDate(dStr);
    const count = countByDate.get(dStr) ?? 0;
    last7Days.push({
      dateStr: dStr,
      label: d ? d.toLocaleDateString(undefined, { weekday: "short" }) : dStr.slice(5),
      count,
      goalMet: count >= safeDailyGoal,
    });
  }

  // Current streak: consecutive days meeting dailyGoal counting backwards from today
  // (or yesterday if today isn't completed yet).
  let currentDailyStreak = 0;
  let cursor =
    completedToday >= safeDailyGoal ? todayStr : addDays(todayStr, -1);
  while ((countByDate.get(cursor) ?? 0) >= safeDailyGoal) {
    currentDailyStreak++;
    cursor = addDays(cursor, -1);
    if (currentDailyStreak > 3650) break;
  }

  // Best streak + streak Karma bonus (+20 per goal-met day)
  const qualifyingDates = Array.from(countByDate.entries())
    .filter(([, c]) => c >= safeDailyGoal)
    .map(([d]) => d)
    .sort();

  karmaScore += qualifyingDates.length * 20;

  let bestDailyStreak = 0;
  let run = 0;
  let prevDate: string | null = null;
  for (const dStr of qualifyingDates) {
    if (prevDate && addDays(prevDate, 1) === dStr) {
      run++;
    } else {
      run = 1;
    }
    if (run > bestDailyStreak) bestDailyStreak = run;
    prevDate = dStr;
  }

  let rankIdx = 0;
  for (let i = 0; i < KARMA_RANKS.length; i++) {
    if (karmaScore >= KARMA_RANKS[i].min) rankIdx = i;
  }
  const karmaLevel = KARMA_RANKS[rankIdx].name;
  const nextLevelScore =
    rankIdx + 1 < KARMA_RANKS.length
      ? KARMA_RANKS[rankIdx + 1].min
      : KARMA_RANKS[rankIdx].min;

  return {
    completedToday,
    completedThisWeek,
    totalCompletedWithDate,
    dailyGoal: safeDailyGoal,
    weeklyGoal: safeWeeklyGoal,
    dailyGoalMet: completedToday >= safeDailyGoal,
    weeklyGoalMet: completedThisWeek >= safeWeeklyGoal,
    currentDailyStreak,
    bestDailyStreak,
    karmaScore,
    karmaLevel,
    nextLevelScore,
    last7Days,
  };
}
