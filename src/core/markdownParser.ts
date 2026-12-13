import {
  Priority,
  ProjectDisplayMode,
  ProjectSection,
  TaskItem,
} from "../types";
import { getTodayStr, formatDuration, parseDurationText } from "./dateUtils";
import { advanceRecurrence } from "./recurrence";

const TASK_LINE_REGEX = /^([ \t]*)([-*])[ \t]+\[([^\]]?)\]\s+(.*)$/;
const HEADING_REGEX = /^(#{1,6})\s+(.+?)\s*#*$/;
const FENCE_REGEX = /^[ \t]*(`{3,}|~{3,})/;

// Metadata tokens supported in Markdown task lines
const DUE_DATE_REGEX = /📅\s*(\d{4}-\d{2}-\d{2})(?:\s+(\d{2}:\d{2}))?/u;
const DEADLINE_REGEX = /🎯\s*(\d{4}-\d{2}-\d{2})/u;
const TIME_EMOJI_REGEX = /⏰\s*(\d{2}:\d{2})/u;
const DURATION_REGEX = /⏱\s*(\d+\s*h(?:\s*\d+\s*m)?|\d+\s*m)/iu;
const REMINDER_REGEX = /🔔\s*(-\d+[mh]|\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}|\d{2}:\d{2})/iu;
const COMPLETED_DATE_REGEX = /✅\s*(\d{4}-\d{2}-\d{2})/u;
const CREATED_DATE_REGEX = /➕\s*(\d{4}-\d{2}-\d{2})/u;
const RECURRENCE_REGEX = /🔁\s*([a-zA-Z0-9 ,!-]+?)(?=\s*(?:📅|✅|🎯|⏱|🔔|➕|🔺|⏫|🔼|🔽|⏬|⏰|🛫|⏳|🆔|⛔|🏁|[\u{1F000}-\u{1FAFF}]|[()[\]{}<>#^\n]|$))/u;
const BLOCK_ID_REGEX = /\s+\^(tf-[a-zA-Z0-9_-]+)\s*$/;
const PRIORITY_EMOJI_MAP: Record<string, Priority> = {
  "🔺": 1,
  "⏫": 2,
  "🔼": 3,
  "🔽": 4,
};
const PRIORITY_TEXT_REGEX = /\[p([1-4])\]/i;
const TAG_REGEX = /(?:^|\s)#([a-zA-Z0-9_/-]+)/g;

export interface ParsedFileResult {
  filePath: string;
  frontmatterDisplayMode: ProjectDisplayMode | null;
  frontmatterProjectName: string | null;
  frontmatterColor: string | null;
  frontmatterIcon: string | null;
  frontmatterFavorite: boolean;
  frontmatterArchived: boolean;
  sections: ProjectSection[];
  tasks: TaskItem[];
}

export interface TaskLocator {
  blockId: string | null;
  lineNumber: number;
  rawLine: string;
  title?: string;
}

export function generateBlockId(): string {
  const chars = "abcdefghijklmnopqrstuvwxyz0123456789";
  let out = "tf-";
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export function measureIndent(indent: string): number {
  let count = 0;
  for (const ch of indent) {
    count += ch === "\t" ? 2 : 1;
  }
  return count;
}

/**
 * Extracts frontmatter hints if present at the top of the file.
 */
function parseFrontmatterHints(lines: string[]): {
  endLine: number;
  displayMode: ProjectDisplayMode | null;
  projectName: string | null;
  color: string | null;
  icon: string | null;
  favorite: boolean;
  archived: boolean;
} {
  if (lines.length === 0 || lines[0].trim() !== "---") {
    return {
      endLine: -1,
      displayMode: null,
      projectName: null,
      color: null,
      icon: null,
      favorite: false,
      archived: false,
    };
  }
  let endLine = -1;
  let displayMode: ProjectDisplayMode | null = null;
  let projectName: string | null = null;
  let color: string | null = null;
  let icon: string | null = null;
  let favorite = false;
  let archived = false;

  for (let i = 1; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (trimmed === "---" || trimmed === "...") {
      endLine = i;
      break;
    }
    const kv = /^([a-zA-Z0-9_-]+)\s*:\s*(.*)$/.exec(trimmed);
    if (kv) {
      const key = kv[1].toLowerCase();
      const val = kv[2].replace(/^["']|["']$/g, "").trim();
      if (key === "taskflow-view" || key === "todoist-view") {
        if (val === "board" || val === "kanban") displayMode = "board";
        if (val === "list") displayMode = "list";
      } else if (key === "kanban-plugin" && val.length > 0) {
        displayMode = "board";
      } else if (key === "project-name" || key === "taskflow-name") {
        if (val) projectName = val;
      } else if (key === "taskflow-color") {
        if (val) color = val;
      } else if (key === "taskflow-icon") {
        if (val) icon = val;
      } else if (key === "taskflow-favorite") {
        favorite = val.toLowerCase() === "true";
      } else if (key === "taskflow-archived") {
        archived = val.toLowerCase() === "true";
      }
    }
  }
  return { endLine, displayMode, projectName, color, icon, favorite, archived };
}

/**
 * Updates, inserts, or removes YAML frontmatter properties safely while preserving other properties.
 */
export function updateFrontmatterInContent(
  content: string,
  updates: Record<string, string | boolean | null>
): string {
  const newline = content.includes("\r\n") ? "\r\n" : "\n";
  const lines = content.length === 0 ? [] : content.split(/\r?\n/);

  const formatLine = (key: string, val: string | boolean): string => {
    if (typeof val === "boolean") return `${key}: ${val ? "true" : "false"}`;
    const needsQuotes = /[:#{}[\],&*!|>'"%@`]|^\s|\s$/.test(val) || val === "";
    return needsQuotes
      ? `${key}: "${val.replace(/"/g, '\\"')}"`
      : `${key}: ${val}`;
  };

  if (lines.length > 0 && lines[0].trim() === "---") {
    let endIdx = -1;
    for (let i = 1; i < lines.length; i++) {
      const t = lines[i].trim();
      if (t === "---" || t === "...") {
        endIdx = i;
        break;
      }
    }
    if (endIdx !== -1) {
      const fmLines = lines.slice(1, endIdx);
      const seen = new Set<string>();
      const nextFm: string[] = [];

      for (const fmLine of fmLines) {
        const kv = /^([a-zA-Z0-9_-]+)\s*:/.exec(fmLine.trim());
        if (kv && kv[1] in updates) {
          seen.add(kv[1]);
          const val = updates[kv[1]];
          if (val !== null) {
            nextFm.push(formatLine(kv[1], val));
          }
        } else {
          nextFm.push(fmLine);
        }
      }

      for (const [k, v] of Object.entries(updates)) {
        if (!seen.has(k) && v !== null) {
          nextFm.push(formatLine(k, v));
        }
      }

      return ["---", ...nextFm, "---", ...lines.slice(endIdx + 1)].join(newline);
    }
  }

  const newFm: string[] = [];
  for (const [k, v] of Object.entries(updates)) {
    if (v !== null) newFm.push(formatLine(k, v));
  }
  if (newFm.length === 0) return content;
  return ["---", ...newFm, "---", ...lines].join(newline);
}

export function parseTaskBody(rawBody: string): {
  title: string;
  priority: Priority;
  dueDate: string | null;
  dueTime: string | null;
  deadline: string | null;
  durationMinutes: number | null;
  reminder: string | null;
  completedDate: string | null;
  createdDate: string | null;
  recurrence: string | null;
  labels: string[];
  blockId: string | null;
} {
  let working = rawBody;

  // Optional trailing Obsidian block ID ^tf-xxxxxx
  let blockId: string | null = null;
  const blockMatch = BLOCK_ID_REGEX.exec(working);
  if (blockMatch) {
    blockId = blockMatch[1];
    working = working.slice(0, blockMatch.index);
  }

  // Due date & optional time
  let dueDate: string | null = null;
  let dueTime: string | null = null;
  const dueMatch = DUE_DATE_REGEX.exec(working);
  if (dueMatch) {
    dueDate = dueMatch[1];
    if (dueMatch[2]) dueTime = dueMatch[2];
    working = working.replace(dueMatch[0], " ");
  }

  const timeMatch = TIME_EMOJI_REGEX.exec(working);
  if (timeMatch) {
    dueTime = timeMatch[1];
    working = working.replace(timeMatch[0], " ");
  }

  // Hard deadline
  let deadline: string | null = null;
  const deadlineMatch = DEADLINE_REGEX.exec(working);
  if (deadlineMatch) {
    deadline = deadlineMatch[1];
    working = working.replace(deadlineMatch[0], " ");
  }

  // Duration
  let durationMinutes: number | null = null;
  const durMatch = DURATION_REGEX.exec(working);
  if (durMatch) {
    const mins = parseDurationText(durMatch[1]);
    if (mins !== null) {
      durationMinutes = mins;
      working = working.replace(durMatch[0], " ");
    }
  }

  // Reminder
  let reminder: string | null = null;
  const remMatch = REMINDER_REGEX.exec(working);
  if (remMatch) {
    reminder = remMatch[1].replace(/\s+/g, " ").trim();
    working = working.replace(remMatch[0], " ");
  }

  // Completed date
  let completedDate: string | null = null;
  const compMatch = COMPLETED_DATE_REGEX.exec(working);
  if (compMatch) {
    completedDate = compMatch[1];
    working = working.replace(compMatch[0], " ");
  }

  // Created date (➕ YYYY-MM-DD)
  let createdDate: string | null = null;
  const createdMatch = CREATED_DATE_REGEX.exec(working);
  if (createdMatch) {
    createdDate = createdMatch[1];
    working = working.replace(createdMatch[0], " ");
  }

  // Recurrence
  let recurrence: string | null = null;
  const recMatch = RECURRENCE_REGEX.exec(working);
  if (recMatch) {
    recurrence = recMatch[1].trim();
    working = working.replace(recMatch[0], " ");
  }

  // Priority (emoji or [p1]..[p4])
  let priority: Priority = 4;
  for (const [emoji, p] of Object.entries(PRIORITY_EMOJI_MAP)) {
    if (working.includes(emoji)) {
      priority = p;
      working = working.split(emoji).join(" ");
      break;
    }
  }
  const pTextMatch = PRIORITY_TEXT_REGEX.exec(working);
  if (pTextMatch) {
    priority = parseInt(pTextMatch[1], 10) as Priority;
    working = working.replace(pTextMatch[0], " ");
  }

  // Labels (#tag) — extract and strip from display title so UI renders clean label pills
  const labels: string[] = [];
  const labelSet = new Set<string>();
  working = working.replace(TAG_REGEX, (_full, tag: string) => {
    const normalized = tag.trim();
    if (normalized && !labelSet.has(normalized.toLowerCase())) {
      labelSet.add(normalized.toLowerCase());
      labels.push(normalized);
    }
    return " ";
  });

  const title = working.replace(/\s+/g, " ").trim();

  return {
    title,
    priority,
    dueDate,
    dueTime,
    deadline,
    durationMinutes,
    reminder,
    completedDate,
    createdDate,
    recurrence,
    labels,
    blockId,
  };
}

export function serializeTaskLine(params: {
  indent?: string;
  bullet?: "-" | "*";
  completed: boolean;
  statusChar?: string;
  title: string;
  priority: Priority;
  dueDate: string | null;
  dueTime?: string | null;
  deadline?: string | null;
  durationMinutes?: number | null;
  reminder?: string | null;
  completedDate?: string | null;
  createdDate?: string | null;
  recurrence?: string | null;
  labels?: string[];
  blockId?: string | null;
}): string {
  const indent = params.indent ?? "";
  const bullet = params.bullet ?? "-";
  const checkboxChar = params.completed
    ? params.statusChar && params.statusChar.toLowerCase() === "x"
      ? params.statusChar
      : "x"
    : params.statusChar && params.statusChar.toLowerCase() !== "x"
      ? params.statusChar || " "
      : " ";
  const checkbox = `[${checkboxChar}]`;
  const parts: string[] = [`${indent}${bullet} ${checkbox} ${params.title.trim()}`];

  if (params.labels && params.labels.length > 0) {
    const cleanLabels = params.labels
      .map((l) => l.replace(/^#/, "").trim())
      .filter(Boolean);
    if (cleanLabels.length > 0) {
      parts.push(cleanLabels.map((l) => `#${l}`).join(" "));
    }
  }

  if (params.priority === 1) parts.push("🔺");
  else if (params.priority === 2) parts.push("⏫");
  else if (params.priority === 3) parts.push("🔼");

  if (params.durationMinutes && params.durationMinutes > 0) {
    parts.push(`⏱ ${formatDuration(params.durationMinutes)}`);
  }

  if (params.recurrence && params.recurrence.trim().length > 0) {
    parts.push(`🔁 ${params.recurrence.trim()}`);
  }

  if (params.dueDate) {
    parts.push(`📅 ${params.dueDate}`);
  }

  if (params.dueTime) {
    parts.push(`⏰ ${params.dueTime}`);
  }

  if (params.deadline) {
    parts.push(`🎯 ${params.deadline}`);
  }

  if (params.reminder && params.reminder.trim().length > 0) {
    parts.push(`🔔 ${params.reminder.trim()}`);
  }

  if (params.createdDate) {
    parts.push(`➕ ${params.createdDate}`);
  }

  if (params.completed && params.completedDate) {
    parts.push(`✅ ${params.completedDate}`);
  }

  if (params.blockId && params.blockId.trim().length > 0) {
    parts.push(`^${params.blockId.trim()}`);
  }

  return parts.join(" ");
}

function stripDescriptionIndent(line: string, baseIndentLevel: number): string {
  const minStrip = baseIndentLevel + 2;
  let stripped = 0;
  let idx = 0;
  while (idx < line.length && stripped < minStrip) {
    if (line[idx] === "\t") {
      stripped += 2;
      idx++;
    } else if (line[idx] === " ") {
      stripped += 1;
      idx++;
    } else {
      break;
    }
  }
  return line.slice(idx);
}

function formatDescriptionLines(
  description: string,
  taskIndent: string
): string[] {
  if (!description.trim()) return [];
  const childIndent = `${taskIndent}  `;
  return description
    .split(/\r?\n/)
    .map((l) => l.trimEnd())
    .filter((l) => l.trim().length > 0)
    .map((l) => `${childIndent}${l}`);
}

/**
 * Parses a Markdown file's contents into sections, tasks, indented descriptions, and subtasks.
 */
export function parseMarkdownFile(
  filePath: string,
  content: string
): ParsedFileResult {
  const lines = content.split(/\r?\n/);
  const fm = parseFrontmatterHints(lines);

  const sections: ProjectSection[] = [];
  let currentSection: ProjectSection = {
    name: "No Section",
    headingLine: null,
    headingLevel: 0,
    tasks: [],
  };
  sections.push(currentSection);

  const tasks: TaskItem[] = [];
  const indentStack: Array<{ indentLevel: number; id: string }> = [];
  let inCodeFence = false;
  let fenceMarker = "";

  const startIdx = fm.endLine >= 0 ? fm.endLine + 1 : 0;

  for (let i = startIdx; i < lines.length; i++) {
    const line = lines[i];

    // Track fenced code blocks
    const fenceMatch = FENCE_REGEX.exec(line);
    if (fenceMatch) {
      const marker = fenceMatch[1][0];
      if (!inCodeFence) {
        inCodeFence = true;
        fenceMarker = marker;
      } else if (marker === fenceMarker) {
        inCodeFence = false;
        fenceMarker = "";
      }
      continue;
    }
    if (inCodeFence) continue;

    // Headings become sections
    const headingMatch = HEADING_REGEX.exec(line);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const name = headingMatch[2].trim();
      currentSection = {
        name,
        headingLine: i,
        headingLevel: level,
        tasks: [],
      };
      sections.push(currentSection);
      indentStack.length = 0;
      continue;
    }

    // Task line
    const taskMatch = TASK_LINE_REGEX.exec(line);
    if (taskMatch) {
      const indent = taskMatch[1];
      const bullet = taskMatch[2] as "-" | "*";
      const statusChar = taskMatch[3] || " ";
      const completed = statusChar.toLowerCase() === "x";
      const indentLevel = measureIndent(indent);
      const parsed = parseTaskBody(taskMatch[4]);

      while (
        indentStack.length > 0 &&
        indentStack[indentStack.length - 1].indentLevel >= indentLevel
      ) {
        indentStack.pop();
      }
      const parentId =
        indentStack.length > 0
          ? indentStack[indentStack.length - 1].id
          : null;

      const id = parsed.blockId ? parsed.blockId : `${filePath}:${i}`;

      // Collect description lines (strictly indented non-task lines before the first child task)
      // and compute blockEndLine (including all description lines and nested subtasks).
      let endLine = i;
      const descLines: string[] = [];
      let seenChildTask = false;
      let innerFence = false;
      let innerFenceMarker = "";

      for (let j = i + 1; j < lines.length; j++) {
        const nextLine = lines[j];
        if (nextLine.trim() === "") break;

        const innerFenceMatch = FENCE_REGEX.exec(nextLine);
        if (innerFenceMatch) {
          const m = innerFenceMatch[1][0];
          const leadingWs = /^([ \t]*)/.exec(nextLine)?.[1] ?? "";
          if (!innerFence && measureIndent(leadingWs) > indentLevel) {
            innerFence = true;
            innerFenceMarker = m;
            endLine = j;
            if (!seenChildTask) {
              descLines.push(stripDescriptionIndent(nextLine, indentLevel));
            }
            continue;
          } else if (innerFence && m === innerFenceMarker) {
            innerFence = false;
            innerFenceMarker = "";
            endLine = j;
            if (!seenChildTask) {
              descLines.push(stripDescriptionIndent(nextLine, indentLevel));
            }
            continue;
          } else if (!innerFence) {
            break;
          }
        }

        if (innerFence) {
          endLine = j;
          if (!seenChildTask) {
            descLines.push(stripDescriptionIndent(nextLine, indentLevel));
          }
          continue;
        }

        if (HEADING_REGEX.test(nextLine)) break;
        const leadingWs = /^([ \t]*)/.exec(nextLine)?.[1] ?? "";
        if (measureIndent(leadingWs) > indentLevel) {
          endLine = j;
          if (TASK_LINE_REGEX.test(nextLine)) {
            seenChildTask = true;
          } else if (!seenChildTask) {
            descLines.push(stripDescriptionIndent(nextLine, indentLevel));
          }
        } else {
          break;
        }
      }

      const task: TaskItem = {
        id,
        blockId: parsed.blockId,
        filePath,
        lineNumber: i,
        rawLine: line,
        bullet,
        indent,
        indentLevel,
        title: parsed.title,
        description: descLines.join("\n"),
        completed,
        statusChar,
        priority: parsed.priority,
        dueDate: parsed.dueDate,
        dueTime: parsed.dueTime,
        deadline: parsed.deadline,
        durationMinutes: parsed.durationMinutes,
        reminder: parsed.reminder,
        completedDate: parsed.completedDate,
        createdDate: parsed.createdDate,
        recurrence: parsed.recurrence,
        labels: parsed.labels,
        section: currentSection.headingLine !== null ? currentSection.name : null,
        sectionLine: currentSection.headingLine,
        parentId,
        blockEndLine: endLine,
      };

      tasks.push(task);
      currentSection.tasks.push(task);
      indentStack.push({ indentLevel, id });
    }
  }

  return {
    filePath,
    frontmatterDisplayMode: fm.displayMode,
    frontmatterProjectName: fm.projectName,
    frontmatterColor: fm.color,
    frontmatterIcon: fm.icon,
    frontmatterFavorite: fm.favorite,
    frontmatterArchived: fm.archived,
    sections,
    tasks,
  };
}

/**
 * Resolves a task's current 0-based lineNumber in `content`, resilient to line shifts
 * from external edits in the note (by blockId -> exact rawLine -> closest title match).
 */
export function resolveTaskLineNumber(
  content: string,
  locator: number | TaskLocator
): number {
  if (typeof locator === "number") return locator;

  const lines = content.split(/\r?\n/);

  // Compute fence mask so lines inside fenced code blocks are never matched
  const fencedLine = new Uint8Array(lines.length);
  let inFence = false;
  let fenceMarker = "";
  for (let i = 0; i < lines.length; i++) {
    const fm = FENCE_REGEX.exec(lines[i]);
    if (fm) {
      const m = fm[1][0];
      if (!inFence) {
        inFence = true;
        fenceMarker = m;
      } else if (m === fenceMarker) {
        inFence = false;
        fenceMarker = "";
      }
      fencedLine[i] = 1;
      continue;
    }
    if (inFence) fencedLine[i] = 1;
  }

  if (locator.blockId) {
    const marker = `^${locator.blockId}`;
    const byId = lines.findIndex(
      (l, idx) => !fencedLine[idx] && l.includes(marker) && TASK_LINE_REGEX.test(l)
    );
    if (byId !== -1) return byId;
  }

  if (
    locator.lineNumber >= 0 &&
    locator.lineNumber < lines.length &&
    !fencedLine[locator.lineNumber] &&
    lines[locator.lineNumber] === locator.rawLine
  ) {
    return locator.lineNumber;
  }

  // Search for identical rawLine nearest to locator.lineNumber
  let bestIdx = -1;
  let bestDist = Infinity;
  for (let i = 0; i < lines.length; i++) {
    if (fencedLine[i]) continue;
    if (lines[i] === locator.rawLine) {
      const dist = Math.abs(i - locator.lineNumber);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = i;
      }
    }
  }
  if (bestIdx !== -1) return bestIdx;

  // Fallback: match parsed title nearest to locator.lineNumber
  if (locator.title) {
    for (let i = 0; i < lines.length; i++) {
      if (fencedLine[i]) continue;
      const m = TASK_LINE_REGEX.exec(lines[i]);
      if (m && parseTaskBody(m[4]).title === locator.title) {
        const dist = Math.abs(i - locator.lineNumber);
        if (dist < bestDist) {
          bestDist = dist;
          bestIdx = i;
        }
      }
    }
  }

  return bestIdx;
}

function getDescriptionEndLine(
  lines: string[],
  taskLine: number,
  baseIndentLevel: number
): number {
  let descEnd = taskLine;
  let innerFence = false;
  let innerFenceMarker = "";
  for (let j = taskLine + 1; j < lines.length; j++) {
    const nextLine = lines[j];
    if (nextLine.trim() === "") break;

    const fm = FENCE_REGEX.exec(nextLine);
    if (fm) {
      const m = fm[1][0];
      const leadingWs = /^([ \t]*)/.exec(nextLine)?.[1] ?? "";
      if (!innerFence && measureIndent(leadingWs) > baseIndentLevel) {
        innerFence = true;
        innerFenceMarker = m;
        descEnd = j;
        continue;
      } else if (innerFence && m === innerFenceMarker) {
        innerFence = false;
        innerFenceMarker = "";
        descEnd = j;
        continue;
      } else if (!innerFence) {
        break;
      }
    }

    if (innerFence) {
      descEnd = j;
      continue;
    }

    if (HEADING_REGEX.test(nextLine)) break;
    const leadingWs = /^([ \t]*)/.exec(nextLine)?.[1] ?? "";
    if (measureIndent(leadingWs) <= baseIndentLevel) break;
    if (TASK_LINE_REGEX.test(nextLine)) break;
    descEnd = j;
  }
  return descEnd;
}

/**
 * Strips up to `targetCols` columns of leading whitespace (space=1, tab=2) without slicing content.
 */
export function stripIndentByColumns(line: string, targetCols: number): string {
  if (targetCols <= 0) return line;
  let stripped = 0;
  let idx = 0;
  while (idx < line.length && stripped < targetCols) {
    if (line[idx] === "\t") {
      stripped += 2;
      idx++;
    } else if (line[idx] === " ") {
      stripped += 1;
      idx++;
    } else {
      break;
    }
  }
  return line.slice(idx);
}

/**
 * Strips all trailing `^tf-...` block IDs from task lines outside fenced code blocks.
 */
export function stripAllBlockIdsInContent(content: string): string {
  const newline = content.includes("\r\n") ? "\r\n" : "\n";
  const lines = content.split(/\r?\n/);
  let changed = false;
  let inFence = false;
  let fenceMarker = "";
  for (let i = 0; i < lines.length; i++) {
    const fm = FENCE_REGEX.exec(lines[i]);
    if (fm) {
      const m = fm[1][0];
      if (!inFence) {
        inFence = true;
        fenceMarker = m;
      } else if (m === fenceMarker) {
        inFence = false;
        fenceMarker = "";
      }
      continue;
    }
    if (inFence || !TASK_LINE_REGEX.test(lines[i])) continue;
    const stripped = lines[i].replace(BLOCK_ID_REGEX, "");
    if (stripped !== lines[i]) {
      lines[i] = stripped;
      changed = true;
    }
  }
  return changed ? lines.join(newline) : content;
}

/**
 * Ensures the target task has a `^tf-xxxxxx` block ID and returns `{ content, blockId }`.
 */
export function ensureTaskBlockIdInContent(
  content: string,
  locator: number | TaskLocator,
  preferredBlockId?: string
): { content: string; blockId: string | null } {
  const newline = content.includes("\r\n") ? "\r\n" : "\n";
  const lines = content.split(/\r?\n/);
  const lineNumber = resolveTaskLineNumber(content, locator);
  if (lineNumber < 0 || lineNumber >= lines.length) {
    return { content, blockId: null };
  }

  const match = TASK_LINE_REGEX.exec(lines[lineNumber]);
  if (!match) return { content, blockId: null };

  const parsed = parseTaskBody(match[4]);
  if (parsed.blockId) {
    return { content, blockId: parsed.blockId };
  }

  const blockId = preferredBlockId ?? generateBlockId();
  lines[lineNumber] = serializeTaskLine({
    indent: match[1],
    bullet: match[2] as "-" | "*",
    completed: match[3].toLowerCase() === "x",
    statusChar: match[3],
    title: parsed.title,
    priority: parsed.priority,
    dueDate: parsed.dueDate,
    dueTime: parsed.dueTime,
    deadline: parsed.deadline,
    durationMinutes: parsed.durationMinutes,
    reminder: parsed.reminder,
    completedDate: parsed.completedDate,
    createdDate: parsed.createdDate,
    recurrence: parsed.recurrence,
    labels: parsed.labels,
    blockId,
  });

  return { content: lines.join(newline), blockId };
}

/**
 * Toggles a task's completion status in-place.
 * If completing a recurring task, keeps the completed occurrence with ✅ YYYY-MM-DD
 * (moving any blockId to the new open occurrence so links/reminders follow it!)
 * and clones its indented description onto the new occurrence.
 */
export function toggleTaskInContent(
  content: string,
  locator: number | TaskLocator,
  todayStr: string = getTodayStr(),
  options: { completeChildren?: boolean } = {}
): string {
  const newline = content.includes("\r\n") ? "\r\n" : "\n";
  const lines = content.split(/\r?\n/);
  const lineNumber = resolveTaskLineNumber(content, locator);
  if (lineNumber < 0 || lineNumber >= lines.length) return content;

  const line = lines[lineNumber];
  const match = TASK_LINE_REGEX.exec(line);
  if (!match) return content;

  const indent = match[1];
  const indentLevel = measureIndent(indent);
  const bullet = match[2] as "-" | "*";
  const wasCompleted = match[3].toLowerCase() === "x";
  const parsed = parseTaskBody(match[4]);

  if (!wasCompleted) {
    if (parsed.recurrence) {
      const adv = advanceRecurrence(
        parsed.recurrence,
        parsed.dueDate,
        todayStr
      );
      if (adv.nextDueDate) {
        const descEnd = getDescriptionEndLine(lines, lineNumber, indentLevel);
        const descBlock = lines.slice(lineNumber + 1, descEnd + 1);

        const nextOccurrenceLine = serializeTaskLine({
          indent,
          bullet,
          completed: false,
          title: parsed.title,
          priority: parsed.priority,
          dueDate: adv.nextDueDate,
          dueTime: parsed.dueTime,
          durationMinutes: parsed.durationMinutes,
          reminder: parsed.reminder,
          createdDate: parsed.createdDate,
          completedDate: null,
          recurrence: adv.nextRule ?? parsed.recurrence,
          labels: parsed.labels,
          blockId: parsed.blockId,
        });

        // Completed occurrence drops the blockId so the active recurring task keeps identity
        const completedLine = serializeTaskLine({
          indent,
          bullet,
          completed: true,
          title: parsed.title,
          priority: parsed.priority,
          dueDate: parsed.dueDate,
          dueTime: parsed.dueTime,
          deadline: parsed.deadline,
          durationMinutes: parsed.durationMinutes,
          createdDate: parsed.createdDate,
          completedDate: todayStr,
          recurrence: parsed.recurrence,
          labels: parsed.labels,
          blockId: null,
        });

        lines.splice(
          lineNumber,
          1,
          nextOccurrenceLine,
          ...descBlock,
          completedLine
        );
        return lines.join(newline);
      }
    }

    lines[lineNumber] = serializeTaskLine({
      indent,
      bullet,
      completed: true,
      title: parsed.title,
      priority: parsed.priority,
      dueDate: parsed.dueDate,
      dueTime: parsed.dueTime,
      deadline: parsed.deadline,
      durationMinutes: parsed.durationMinutes,
      reminder: parsed.reminder,
      createdDate: parsed.createdDate,
      completedDate: todayStr,
      recurrence: parsed.recurrence,
      labels: parsed.labels,
      blockId: parsed.blockId,
    });

    if (options.completeChildren) {
      const parsedFile = parseMarkdownFile("tmp.md", lines.join(newline));
      const parentTask = parsedFile.tasks.find(
        (t) => t.lineNumber === lineNumber
      );
      if (parentTask) {
        for (let j = lineNumber + 1; j <= parentTask.blockEndLine; j++) {
          const childMatch = TASK_LINE_REGEX.exec(lines[j]);
          if (childMatch && childMatch[3].toLowerCase() !== "x") {
            const cp = parseTaskBody(childMatch[4]);
            lines[j] = serializeTaskLine({
              indent: childMatch[1],
              bullet: childMatch[2] as "-" | "*",
              completed: true,
              title: cp.title,
              priority: cp.priority,
              dueDate: cp.dueDate,
              dueTime: cp.dueTime,
              deadline: cp.deadline,
              durationMinutes: cp.durationMinutes,
              reminder: cp.reminder,
              createdDate: cp.createdDate,
              completedDate: todayStr,
              recurrence: cp.recurrence,
              labels: cp.labels,
              blockId: cp.blockId,
            });
          }
        }
      }
    }
  } else {
    lines[lineNumber] = serializeTaskLine({
      indent,
      bullet,
      completed: false,
      title: parsed.title,
      priority: parsed.priority,
      dueDate: parsed.dueDate,
      dueTime: parsed.dueTime,
      deadline: parsed.deadline,
      durationMinutes: parsed.durationMinutes,
      reminder: parsed.reminder,
      createdDate: parsed.createdDate,
      completedDate: null,
      recurrence: parsed.recurrence,
      labels: parsed.labels,
      blockId: parsed.blockId,
    });
  }

  return lines.join(newline);
}

/**
 * Updates specific fields (and optional description) of a task in-place.
 */
export function updateTaskInContent(
  content: string,
  locator: number | TaskLocator,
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
    completed: boolean;
    blockId: string | null;
  }>,
  todayStr: string = getTodayStr()
): string {
  const newline = content.includes("\r\n") ? "\r\n" : "\n";
  const lines = content.split(/\r?\n/);
  const lineNumber = resolveTaskLineNumber(content, locator);
  if (lineNumber < 0 || lineNumber >= lines.length) return content;

  const line = lines[lineNumber];
  const match = TASK_LINE_REGEX.exec(line);
  if (!match) return content;

  const indent = match[1];
  const indentLevel = measureIndent(indent);
  const bullet = match[2] as "-" | "*";
  const wasCompleted = match[3].toLowerCase() === "x";
  const parsed = parseTaskBody(match[4]);

  const completed =
    updates.completed !== undefined ? updates.completed : wasCompleted;

  lines[lineNumber] = serializeTaskLine({
    indent,
    bullet,
    completed,
    statusChar: completed ? undefined : wasCompleted ? " " : match[3],
    title: updates.title !== undefined ? updates.title : parsed.title,
    priority: updates.priority !== undefined ? updates.priority : parsed.priority,
    dueDate: updates.dueDate !== undefined ? updates.dueDate : parsed.dueDate,
    dueTime: updates.dueTime !== undefined ? updates.dueTime : parsed.dueTime,
    deadline: updates.deadline !== undefined ? updates.deadline : parsed.deadline,
    durationMinutes:
      updates.durationMinutes !== undefined
        ? updates.durationMinutes
        : parsed.durationMinutes,
    reminder: updates.reminder !== undefined ? updates.reminder : parsed.reminder,
    createdDate: parsed.createdDate,
    completedDate: completed ? parsed.completedDate ?? todayStr : null,
    recurrence:
      updates.recurrence !== undefined ? updates.recurrence : parsed.recurrence,
    labels: updates.labels !== undefined ? updates.labels : parsed.labels,
    blockId: updates.blockId !== undefined ? updates.blockId : parsed.blockId,
  });

  if (updates.description !== undefined) {
    const descEnd = getDescriptionEndLine(lines, lineNumber, indentLevel);
    const oldDescCount = descEnd - lineNumber;
    const newDescLines = formatDescriptionLines(updates.description, indent);
    lines.splice(lineNumber + 1, oldDescCount, ...newDescLines);
  }

  return lines.join(newline);
}

/**
 * Deletes a task line (and its indented description + child lines) from file content.
 */
export function deleteTaskInContent(
  content: string,
  locator: number | TaskLocator
): string {
  const newline = content.includes("\r\n") ? "\r\n" : "\n";
  const lineNumber = resolveTaskLineNumber(content, locator);
  const parsed = parseMarkdownFile("tmp.md", content);
  const task = parsed.tasks.find((t) => t.lineNumber === lineNumber);
  if (!task) return content;

  const lines = content.split(/\r?\n/);
  const count = task.blockEndLine - task.lineNumber + 1;
  lines.splice(task.lineNumber, count);
  return lines.join(newline);
}

/**
 * Extracts a task block (task line + indented description + subtasks) as raw lines.
 */
export function extractTaskBlockLines(
  content: string,
  locator: number | TaskLocator
): string[] | null {
  const lineNumber = resolveTaskLineNumber(content, locator);
  const parsed = parseMarkdownFile("tmp.md", content);
  const task = parsed.tasks.find((t) => t.lineNumber === lineNumber);
  if (!task) return null;
  const lines = content.split(/\r?\n/);
  return lines.slice(task.lineNumber, task.blockEndLine + 1);
}

/**
 * Duplicates a task block directly below the original block (stripping any `^tf-` blockId from the clone).
 */
export function duplicateTaskInContent(
  content: string,
  locator: number | TaskLocator
): string {
  const newline = content.includes("\r\n") ? "\r\n" : "\n";
  const lineNumber = resolveTaskLineNumber(content, locator);
  const parsed = parseMarkdownFile("tmp.md", content);
  const task = parsed.tasks.find((t) => t.lineNumber === lineNumber);
  if (!task) return content;

  const lines = content.split(/\r?\n/);
  const block = lines
    .slice(task.lineNumber, task.blockEndLine + 1)
    .map((l) => l.replace(BLOCK_ID_REGEX, ""));

  lines.splice(task.blockEndLine + 1, 0, ...block);
  return lines.join(newline);
}

/**
 * Appends a subtask line directly under a parent task (after its description & existing subtasks).
 */
export function addSubtaskToContent(
  content: string,
  parentLocator: number | TaskLocator,
  subtaskLineBody: string
): string {
  const newline = content.includes("\r\n") ? "\r\n" : "\n";
  const lineNumber = resolveTaskLineNumber(content, parentLocator);
  const parsed = parseMarkdownFile("tmp.md", content);
  const parent = parsed.tasks.find((t) => t.lineNumber === lineNumber);
  if (!parent) return content;

  const lines = content.split(/\r?\n/);
  const childIndent = `${parent.indent}  `;
  const trimmedSub = subtaskLineBody.trimStart();
  const formatted = TASK_LINE_REGEX.test(trimmedSub)
    ? `${childIndent}${trimmedSub}`
    : `${childIndent}- [ ] ${trimmedSub}`;

  lines.splice(parent.blockEndLine + 1, 0, formatted);
  return lines.join(newline);
}

/**
 * Indents (+2 spaces) or outdents (-2 spaces / 1 tab) a task and its entire subtree.
 */
export function changeTaskIndentInContent(
  content: string,
  locator: number | TaskLocator,
  direction: "indent" | "outdent"
): string {
  const newline = content.includes("\r\n") ? "\r\n" : "\n";
  const lineNumber = resolveTaskLineNumber(content, locator);
  const parsed = parseMarkdownFile("tmp.md", content);
  const task = parsed.tasks.find((t) => t.lineNumber === lineNumber);
  if (!task) return content;

  const lines = content.split(/\r?\n/);
  if (direction === "indent") {
    // Only indent if there is a previous task in the same section to become its parent
    const prevTask = parsed.tasks
      .filter(
        (t) =>
          t.lineNumber < task.lineNumber &&
          t.section === task.section &&
          t.indentLevel <= task.indentLevel
      )
      .pop();
    if (!prevTask) return content;

    for (let i = task.lineNumber; i <= task.blockEndLine; i++) {
      lines[i] = `  ${lines[i]}`;
    }
  } else {
    if (task.indentLevel === 0) return content;
    for (let i = task.lineNumber; i <= task.blockEndLine; i++) {
      if (lines[i].startsWith("\t")) {
        lines[i] = lines[i].slice(1);
      } else if (lines[i].startsWith("  ")) {
        lines[i] = lines[i].slice(2);
      } else if (lines[i].startsWith(" ")) {
        lines[i] = lines[i].slice(1);
      }
    }
  }

  return lines.join(newline);
}

/**
 * Appends a task line (or multi-line block) to a Markdown file, optionally under a named heading/section.
 * If sectionName is provided and not found, creates `## <sectionName>` at the end.
 */
export function appendTaskToContent(
  content: string,
  taskBlock: string,
  sectionName: string | null = null
): string {
  const newline = content.includes("\r\n") ? "\r\n" : "\n";
  const lines = content.length === 0 ? [] : content.split(/\r?\n/);
  const blockLines = taskBlock.split(/\r?\n/);

  if (!sectionName || sectionName === "No Section") {
    const parsed = parseMarkdownFile("tmp.md", content);
    const firstHeading = parsed.sections.find((s) => s.headingLine !== null);
    if (firstHeading && firstHeading.headingLine !== null) {
      let insertAt = firstHeading.headingLine;
      while (insertAt > 0 && lines[insertAt - 1].trim() === "") {
        insertAt--;
      }
      lines.splice(insertAt, 0, ...blockLines);
      return lines.join(newline);
    }
    if (lines.length > 0 && lines[lines.length - 1].trim() === "") {
      lines.splice(lines.length - 1, 1, ...blockLines, "");
    } else {
      lines.push(...blockLines);
    }
    return lines.join(newline);
  }

  const parsed = parseMarkdownFile("tmp.md", content);
  const targetNorm = sectionName.replace(/-/g, " ").toLowerCase();
  const targetSectionIdx = parsed.sections.findIndex(
    (s) =>
      s.headingLine !== null &&
      (s.name.toLowerCase() === sectionName.toLowerCase() ||
        s.name.replace(/-/g, " ").toLowerCase() === targetNorm)
  );

  if (targetSectionIdx === -1) {
    if (lines.length > 0 && lines[lines.length - 1].trim() !== "") {
      lines.push("");
    }
    lines.push(`## ${sectionName}`, ...blockLines);
    return lines.join(newline);
  }

  const targetSection = parsed.sections[targetSectionIdx];
  const nextSection = parsed.sections[targetSectionIdx + 1];
  let insertAt =
    nextSection && nextSection.headingLine !== null
      ? nextSection.headingLine
      : lines.length;

  while (
    insertAt > (targetSection.headingLine ?? 0) + 1 &&
    lines[insertAt - 1].trim() === ""
  ) {
    insertAt--;
  }
  lines.splice(insertAt, 0, ...blockLines);
  return lines.join(newline);
}

/**
 * Moves a task (and its description + indented subtasks) to a target section in the same file.
 */
export function moveTaskToSectionInContent(
  content: string,
  locator: number | TaskLocator,
  targetSectionName: string | null
): string {
  const newline = content.includes("\r\n") ? "\r\n" : "\n";
  const lineNumber = resolveTaskLineNumber(content, locator);
  const parsed = parseMarkdownFile("tmp.md", content);
  const task = parsed.tasks.find((t) => t.lineNumber === lineNumber);
  if (!task) return content;

  const lines = content.split(/\r?\n/);
  const count = task.blockEndLine - task.lineNumber + 1;
  const rawBlockLines = lines.splice(task.lineNumber, count);
  const blockLines =
    task.indentLevel > 0
      ? rawBlockLines.map((l) => stripIndentByColumns(l, task.indentLevel))
      : rawBlockLines;
  const intermediate = lines.join(newline);

  return appendTaskToContent(
    intermediate,
    blockLines.join(newline),
    targetSectionName
  );
}

/**
 * Reorders a task block before or after a target task inside the same Markdown file.
 * Automatically normalizes indentation to match the target task's indentation & section.
 */
export function reorderTaskInContent(
  content: string,
  sourceLocator: number | TaskLocator,
  targetLocator: number | TaskLocator,
  position: "before" | "after"
): string {
  const newline = content.includes("\r\n") ? "\r\n" : "\n";
  const parsed = parseMarkdownFile("tmp.md", content);
  const sourceLine = resolveTaskLineNumber(content, sourceLocator);
  const targetLine = resolveTaskLineNumber(content, targetLocator);

  const sourceTask = parsed.tasks.find((t) => t.lineNumber === sourceLine);
  const targetTask = parsed.tasks.find((t) => t.lineNumber === targetLine);
  if (!sourceTask || !targetTask) return content;

  // Prevent dropping a parent onto one of its own descendants
  if (
    targetTask.lineNumber >= sourceTask.lineNumber &&
    targetTask.lineNumber <= sourceTask.blockEndLine
  ) {
    return content;
  }

  const lines = content.split(/\r?\n/);
  const sourceCount = sourceTask.blockEndLine - sourceTask.lineNumber + 1;
  const rawBlock = lines.splice(sourceTask.lineNumber, sourceCount);

  // Re-adjust leading indent of source block if moving to a different indent level
  const adjustedBlock = rawBlock.map((l) => {
    const stripped = stripIndentByColumns(l, sourceTask.indentLevel);
    return `${targetTask.indent}${stripped}`;
  });

  // Find target's new position after removal
  const targetShift =
    targetTask.lineNumber > sourceTask.lineNumber ? -sourceCount : 0;
  const newTargetStart = targetTask.lineNumber + targetShift;
  const newTargetEnd = targetTask.blockEndLine + targetShift;

  const insertAt = position === "before" ? newTargetStart : newTargetEnd + 1;
  lines.splice(insertAt, 0, ...adjustedBlock);
  return lines.join(newline);
}

/**
 * Adds a new `## Section` heading to the end of the file if it does not already exist.
 */
export function addSectionToContent(
  content: string,
  sectionName: string
): string {
  const cleanName = sectionName.trim();
  if (!cleanName) return content;
  const parsed = parseMarkdownFile("tmp.md", content);
  const exists = parsed.sections.some(
    (s) =>
      s.headingLine !== null &&
      s.name.toLowerCase() === cleanName.toLowerCase()
  );
  if (exists) return content;

  const newline = content.includes("\r\n") ? "\r\n" : "\n";
  const lines = content.length === 0 ? [] : content.split(/\r?\n/);
  if (lines.length > 0 && lines[lines.length - 1].trim() !== "") {
    lines.push("");
  }
  lines.push(`## ${cleanName}`, "");
  return lines.join(newline);
}

/**
 * Computes `[startLine, endLine]` (inclusive) for a `## Section` heading block.
 */
function getSectionBlockRange(
  lines: string[],
  headingLine: number
): { start: number; end: number } | null {
  if (headingLine < 0 || headingLine >= lines.length) return null;
  if (!HEADING_REGEX.test(lines[headingLine])) return null;
  let end = lines.length - 1;
  let inFence = false;
  let fenceMarker = "";
  for (let i = headingLine + 1; i < lines.length; i++) {
    const fm = FENCE_REGEX.exec(lines[i]);
    if (fm) {
      const m = fm[1][0];
      if (!inFence) {
        inFence = true;
        fenceMarker = m;
      } else if (m === fenceMarker) {
        inFence = false;
        fenceMarker = "";
      }
      continue;
    }
    if (!inFence && HEADING_REGEX.test(lines[i])) {
      end = i - 1;
      break;
    }
  }
  return { start: headingLine, end };
}

/**
 * Inserts a new `## Section` directly above or below an existing section heading block.
 */
export function insertSectionInContent(
  content: string,
  anchorHeadingLine: number | null,
  sectionName: string,
  position: "above" | "below"
): string {
  const cleanName = sectionName.trim();
  if (!cleanName) return content;
  if (anchorHeadingLine === null) {
    return addSectionToContent(content, cleanName);
  }
  const parsed = parseMarkdownFile("tmp.md", content);
  const exists = parsed.sections.some(
    (s) =>
      s.headingLine !== null &&
      s.name.toLowerCase() === cleanName.toLowerCase()
  );
  if (exists) return content;

  const newline = content.includes("\r\n") ? "\r\n" : "\n";
  const lines = content.split(/\r?\n/);
  const range = getSectionBlockRange(lines, anchorHeadingLine);
  if (!range) return addSectionToContent(content, cleanName);

  if (position === "above") {
    lines.splice(range.start, 0, `## ${cleanName}`, "");
  } else {
    let insertAt = range.end + 1;
    const prefix = insertAt > 0 && lines[insertAt - 1].trim() !== "" ? [""] : [];
    lines.splice(insertAt, 0, ...prefix, `## ${cleanName}`, "");
  }
  return lines.join(newline);
}

/**
 * Renames a Markdown heading section while preserving its heading `#` level.
 */
export function renameSectionInContent(
  content: string,
  headingLine: number,
  newName: string
): string {
  const cleanName = newName.trim();
  if (!cleanName) return content;
  const newline = content.includes("\r\n") ? "\r\n" : "\n";
  const lines = content.split(/\r?\n/);
  if (headingLine < 0 || headingLine >= lines.length) return content;
  const hm = HEADING_REGEX.exec(lines[headingLine]);
  if (!hm) return content;
  lines[headingLine] = `${hm[1]} ${cleanName}`;
  return lines.join(newline);
}

/**
 * Moves an entire `## Section` heading block (and all its tasks/descriptions/subtasks)
 * before or after another `## Section` heading block in the same note.
 */
export function reorderSectionInContent(
  content: string,
  sourceHeadingLine: number,
  targetHeadingLine: number,
  position: "before" | "after"
): string {
  if (sourceHeadingLine === targetHeadingLine) return content;
  const newline = content.includes("\r\n") ? "\r\n" : "\n";
  const lines = content.split(/\r?\n/);
  const srcRange = getSectionBlockRange(lines, sourceHeadingLine);
  const tgtRange = getSectionBlockRange(lines, targetHeadingLine);
  if (!srcRange || !tgtRange) return content;

  const srcCount = srcRange.end - srcRange.start + 1;
  const srcBlock = lines.splice(srcRange.start, srcCount);
  if (srcBlock.length > 0 && srcBlock[srcBlock.length - 1].trim() !== "") {
    srcBlock.push("");
  }

  const shift = tgtRange.start > srcRange.start ? -srcCount : 0;
  const newTargetStart = tgtRange.start + shift;
  const newTargetEnd = tgtRange.end + shift;

  const insertAt = position === "before" ? newTargetStart : newTargetEnd + 1;
  if (
    position === "after" &&
    insertAt > 0 &&
    lines[insertAt - 1] !== undefined &&
    lines[insertAt - 1].trim() !== ""
  ) {
    srcBlock.unshift("");
  }
  lines.splice(insertAt, 0, ...srcBlock);
  return lines.join(newline);
}

/**
 * Renames a `#label` across all task lines (outside fenced code blocks) in a Markdown note.
 */
export function renameLabelInContent(
  content: string,
  oldLabel: string,
  newLabel: string
): string {
  const cleanOld = oldLabel.replace(/^#/, "").trim();
  const cleanNew = newLabel.replace(/^#/, "").trim();
  if (!cleanOld || !cleanNew || cleanOld.toLowerCase() === cleanNew.toLowerCase()) {
    return content;
  }

  const newline = content.includes("\r\n") ? "\r\n" : "\n";
  const lines = content.split(/\r?\n/);
  let changed = false;
  let inFence = false;
  let fenceMarker = "";

  const escapedOld = cleanOld.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const tagPattern = new RegExp(`(^|\\s)#${escapedOld}(?=\\s|$)`, "gi");

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const fm = FENCE_REGEX.exec(line);
    if (fm) {
      const m = fm[1][0];
      if (!inFence) {
        inFence = true;
        fenceMarker = m;
      } else if (m === fenceMarker) {
        inFence = false;
        fenceMarker = "";
      }
      continue;
    }
    if (inFence || !TASK_LINE_REGEX.test(line)) continue;

    const updated = line.replace(tagPattern, `$1#${cleanNew}`);
    if (updated !== line) {
      lines[i] = updated;
      changed = true;
    }
  }

  return changed ? lines.join(newline) : content;
}

/**
 * Deletes a `#label` from all task lines (outside fenced code blocks) in a Markdown note.
 */
export function deleteLabelInContent(content: string, label: string): string {
  const clean = label.replace(/^#/, "").trim();
  if (!clean) return content;

  const newline = content.includes("\r\n") ? "\r\n" : "\n";
  const lines = content.split(/\r?\n/);
  let changed = false;
  let inFence = false;
  let fenceMarker = "";

  const escaped = clean.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const tagPattern = new RegExp(`(^|\\s)#${escaped}(?=\\s|$)`, "gi");

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const fm = FENCE_REGEX.exec(line);
    if (fm) {
      const m = fm[1][0];
      if (!inFence) {
        inFence = true;
        fenceMarker = m;
      } else if (m === fenceMarker) {
        inFence = false;
        fenceMarker = "";
      }
      continue;
    }
    if (inFence || !TASK_LINE_REGEX.test(line)) continue;

    const updated = line.replace(tagPattern, "$1").replace(/ {2,}/g, (m, offset: number) =>
      offset === 0 ? m : " "
    ).trimEnd();
    if (updated !== line) {
      lines[i] = updated;
      changed = true;
    }
  }

  return changed ? lines.join(newline) : content;
}
