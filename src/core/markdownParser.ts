import {
  Priority,
  ProjectDisplayMode,
  ProjectSection,
  TaskItem,
} from "../types";
import { getTodayStr } from "./dateUtils";
import { computeNextDueDate } from "./recurrence";

const TASK_LINE_REGEX = /^([ \t]*)([-*])[ \t]+\[([ xX\-])\]\s+(.*)$/;
const HEADING_REGEX = /^(#{1,6})\s+(.+?)\s*#*$/;
const FENCE_REGEX = /^[ \t]*(`{3,}|~{3,})/;

// Metadata tokens supported in Markdown task lines
const DUE_DATE_REGEX = /📅\s*(\d{4}-\d{2}-\d{2})(?:\s+(\d{2}:\d{2}))?/;
const TIME_EMOJI_REGEX = /⏰\s*(\d{2}:\d{2})/;
const COMPLETED_DATE_REGEX = /✅\s*(\d{4}-\d{2}-\d{2})/;
const RECURRENCE_REGEX = /🔁\s*([^📅✅🔺⏫🔼🔽⏬⏰#\n]+)/;
const PRIORITY_EMOJI_MAP: Record<string, Priority> = {
  "🔺": 1,
  "⏫": 2,
  "🔼": 3,
  "🔽": 4,
};
const PRIORITY_TEXT_REGEX = /\[p([1-4])\]/i;
const TAG_REGEX = /(?:^|\s)#([a-zA-Z0-9_\-/]+)/g;

export interface ParsedFileResult {
  filePath: string;
  frontmatterDisplayMode: ProjectDisplayMode | null;
  frontmatterProjectName: string | null;
  sections: ProjectSection[];
  tasks: TaskItem[];
}

function measureIndent(indent: string): number {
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
} {
  if (lines.length === 0 || lines[0].trim() !== "---") {
    return { endLine: -1, displayMode: null, projectName: null };
  }
  let endLine = -1;
  let displayMode: ProjectDisplayMode | null = null;
  let projectName: string | null = null;

  for (let i = 1; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (trimmed === "---" || trimmed === "...") {
      endLine = i;
      break;
    }
    const kv = /^([a-zA-Z0-9_-]+)\s*:\s*(.+)$/.exec(trimmed);
    if (kv) {
      const key = kv[1].toLowerCase();
      const val = kv[2].replace(/^["']|["']$/g, "").trim();
      if (key === "taskflow-view" || key === "todoist-view") {
        if (val === "board" || val === "kanban") displayMode = "board";
        if (val === "list") displayMode = "list";
      } else if (key === "kanban-plugin" && val.length > 0) {
        displayMode = "board";
      } else if (key === "project-name" || key === "taskflow-name") {
        projectName = val;
      }
    }
  }
  return { endLine, displayMode, projectName };
}

export function parseTaskBody(rawBody: string): {
  title: string;
  priority: Priority;
  dueDate: string | null;
  dueTime: string | null;
  completedDate: string | null;
  recurrence: string | null;
  labels: string[];
} {
  let working = rawBody;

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

  // Completed date
  let completedDate: string | null = null;
  const compMatch = COMPLETED_DATE_REGEX.exec(working);
  if (compMatch) {
    completedDate = compMatch[1];
    working = working.replace(compMatch[0], " ");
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
    completedDate,
    recurrence,
    labels,
  };
}

export function serializeTaskLine(params: {
  indent?: string;
  bullet?: "-" | "*";
  completed: boolean;
  title: string;
  priority: Priority;
  dueDate: string | null;
  dueTime?: string | null;
  completedDate?: string | null;
  recurrence?: string | null;
  labels?: string[];
}): string {
  const indent = params.indent ?? "";
  const bullet = params.bullet ?? "-";
  const checkbox = params.completed ? "[x]" : "[ ]";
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

  if (params.recurrence && params.recurrence.trim().length > 0) {
    parts.push(`🔁 ${params.recurrence.trim()}`);
  }

  if (params.dueDate) {
    parts.push(`📅 ${params.dueDate}`);
  }

  if (params.dueTime) {
    parts.push(`⏰ ${params.dueTime}`);
  }

  if (params.completed && params.completedDate) {
    parts.push(`✅ ${params.completedDate}`);
  }

  return parts.join(" ");
}

/**
 * Parses a Markdown file's contents into sections and tasks.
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
      const statusChar = taskMatch[3];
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

      const id = `${filePath}:${i}`;
      const task: TaskItem = {
        id,
        filePath,
        lineNumber: i,
        rawLine: line,
        bullet,
        indent,
        indentLevel,
        title: parsed.title,
        completed,
        statusChar,
        priority: parsed.priority,
        dueDate: parsed.dueDate,
        dueTime: parsed.dueTime,
        completedDate: parsed.completedDate,
        recurrence: parsed.recurrence,
        labels: parsed.labels,
        section: currentSection.headingLine !== null ? currentSection.name : null,
        sectionLine: currentSection.headingLine,
        parentId,
        blockEndLine: i,
      };

      // Compute blockEndLine (any strictly more indented lines directly following)
      let endLine = i;
      for (let j = i + 1; j < lines.length; j++) {
        const nextLine = lines[j];
        if (nextLine.trim() === "") break;
        if (HEADING_REGEX.test(nextLine) || FENCE_REGEX.test(nextLine)) break;
        const leadingWs = /^([ \t]*)/.exec(nextLine)?.[1] ?? "";
        if (measureIndent(leadingWs) > indentLevel) {
          endLine = j;
        } else {
          break;
        }
      }
      task.blockEndLine = endLine;

      tasks.push(task);
      currentSection.tasks.push(task);
      indentStack.push({ indentLevel, id });
    }
  }

  return {
    filePath,
    frontmatterDisplayMode: fm.displayMode,
    frontmatterProjectName: fm.projectName,
    sections,
    tasks,
  };
}

/**
 * Toggles a task's completion status in-place.
 * If completing a recurring task, keeps the completed occurrence with ✅ YYYY-MM-DD
 * and inserts the next occurrence right above it!
 */
export function toggleTaskInContent(
  content: string,
  lineNumber: number,
  todayStr: string = getTodayStr()
): string {
  const newline = content.includes("\r\n") ? "\r\n" : "\n";
  const lines = content.split(/\r?\n/);
  if (lineNumber < 0 || lineNumber >= lines.length) return content;

  const line = lines[lineNumber];
  const match = TASK_LINE_REGEX.exec(line);
  if (!match) return content;

  const indent = match[1];
  const bullet = match[2] as "-" | "*";
  const wasCompleted = match[3].toLowerCase() === "x";
  const parsed = parseTaskBody(match[4]);

  if (!wasCompleted) {
    const completedLine = serializeTaskLine({
      indent,
      bullet,
      completed: true,
      title: parsed.title,
      priority: parsed.priority,
      dueDate: parsed.dueDate,
      dueTime: parsed.dueTime,
      completedDate: todayStr,
      recurrence: parsed.recurrence,
      labels: parsed.labels,
    });

    if (parsed.recurrence) {
      const nextDue = computeNextDueDate(
        parsed.recurrence,
        parsed.dueDate,
        todayStr
      );
      if (nextDue) {
        const nextOccurrenceLine = serializeTaskLine({
          indent,
          bullet,
          completed: false,
          title: parsed.title,
          priority: parsed.priority,
          dueDate: nextDue,
          dueTime: parsed.dueTime,
          completedDate: null,
          recurrence: parsed.recurrence,
          labels: parsed.labels,
        });
        lines.splice(lineNumber, 1, nextOccurrenceLine, completedLine);
        return lines.join(newline);
      }
    }

    lines[lineNumber] = completedLine;
  } else {
    lines[lineNumber] = serializeTaskLine({
      indent,
      bullet,
      completed: false,
      title: parsed.title,
      priority: parsed.priority,
      dueDate: parsed.dueDate,
      dueTime: parsed.dueTime,
      completedDate: null,
      recurrence: parsed.recurrence,
      labels: parsed.labels,
    });
  }

  return lines.join(newline);
}

/**
 * Updates specific fields of a task line in-place.
 */
export function updateTaskInContent(
  content: string,
  lineNumber: number,
  updates: Partial<{
    title: string;
    priority: Priority;
    dueDate: string | null;
    dueTime: string | null;
    recurrence: string | null;
    labels: string[];
    completed: boolean;
  }>,
  todayStr: string = getTodayStr()
): string {
  const newline = content.includes("\r\n") ? "\r\n" : "\n";
  const lines = content.split(/\r?\n/);
  if (lineNumber < 0 || lineNumber >= lines.length) return content;

  const line = lines[lineNumber];
  const match = TASK_LINE_REGEX.exec(line);
  if (!match) return content;

  const indent = match[1];
  const bullet = match[2] as "-" | "*";
  const wasCompleted = match[3].toLowerCase() === "x";
  const parsed = parseTaskBody(match[4]);

  const completed =
    updates.completed !== undefined ? updates.completed : wasCompleted;

  lines[lineNumber] = serializeTaskLine({
    indent,
    bullet,
    completed,
    title: updates.title !== undefined ? updates.title : parsed.title,
    priority: updates.priority !== undefined ? updates.priority : parsed.priority,
    dueDate: updates.dueDate !== undefined ? updates.dueDate : parsed.dueDate,
    dueTime: updates.dueTime !== undefined ? updates.dueTime : parsed.dueTime,
    completedDate: completed ? parsed.completedDate ?? todayStr : null,
    recurrence:
      updates.recurrence !== undefined ? updates.recurrence : parsed.recurrence,
    labels: updates.labels !== undefined ? updates.labels : parsed.labels,
  });

  return lines.join(newline);
}

/**
 * Deletes a task line (and its indented child lines) from file content.
 */
export function deleteTaskInContent(
  content: string,
  lineNumber: number
): string {
  const newline = content.includes("\r\n") ? "\r\n" : "\n";
  const parsed = parseMarkdownFile("tmp.md", content);
  const task = parsed.tasks.find((t) => t.lineNumber === lineNumber);
  if (!task) return content;

  const lines = content.split(/\r?\n/);
  const count = task.blockEndLine - task.lineNumber + 1;
  lines.splice(task.lineNumber, count);
  return lines.join(newline);
}

/**
 * Appends a task line to a Markdown file, optionally under a named heading/section.
 * If sectionName is provided and not found, creates `## <sectionName>` at the end.
 */
export function appendTaskToContent(
  content: string,
  taskLine: string,
  sectionName: string | null = null
): string {
  const newline = content.includes("\r\n") ? "\r\n" : "\n";
  const lines = content.length === 0 ? [] : content.split(/\r?\n/);

  if (!sectionName || sectionName === "No Section") {
    // Insert before the first heading if headings exist, or at end of file if no headings
    const parsed = parseMarkdownFile("tmp.md", content);
    const firstHeading = parsed.sections.find((s) => s.headingLine !== null);
    if (firstHeading && firstHeading.headingLine !== null) {
      let insertAt = firstHeading.headingLine;
      while (insertAt > 0 && lines[insertAt - 1].trim() === "") {
        insertAt--;
      }
      lines.splice(insertAt, 0, taskLine);
      return lines.join(newline);
    }
    if (lines.length > 0 && lines[lines.length - 1].trim() === "") {
      lines[lines.length - 1] = taskLine;
      lines.push("");
    } else {
      lines.push(taskLine);
    }
    return lines.join(newline);
  }

  const parsed = parseMarkdownFile("tmp.md", content);
  const targetSectionIdx = parsed.sections.findIndex(
    (s) =>
      s.headingLine !== null &&
      s.name.toLowerCase() === sectionName.toLowerCase()
  );

  if (targetSectionIdx === -1) {
    // Append new section heading + task
    if (lines.length > 0 && lines[lines.length - 1].trim() !== "") {
      lines.push("");
    }
    lines.push(`## ${sectionName}`, taskLine);
    return lines.join(newline);
  }

  const targetSection = parsed.sections[targetSectionIdx];
  const nextSection = parsed.sections[targetSectionIdx + 1];
  let insertAt =
    nextSection && nextSection.headingLine !== null
      ? nextSection.headingLine
      : lines.length;

  while (insertAt > (targetSection.headingLine ?? 0) + 1 && lines[insertAt - 1].trim() === "") {
    insertAt--;
  }
  lines.splice(insertAt, 0, taskLine);
  return lines.join(newline);
}

/**
 * Moves a task (and its indented subtasks) to a target section in the same file.
 */
export function moveTaskToSectionInContent(
  content: string,
  lineNumber: number,
  targetSectionName: string | null
): string {
  const newline = content.includes("\r\n") ? "\r\n" : "\n";
  const parsed = parseMarkdownFile("tmp.md", content);
  const task = parsed.tasks.find((t) => t.lineNumber === lineNumber);
  if (!task) return content;

  const lines = content.split(/\r?\n/);
  const count = task.blockEndLine - task.lineNumber + 1;
  const blockLines = lines.splice(task.lineNumber, count);
  const intermediate = lines.join(newline);

  return appendTaskToContent(
    intermediate,
    blockLines.join(newline),
    targetSectionName
  );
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
