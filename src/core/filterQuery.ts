import { Priority, ProjectInfo, TaskItem } from "../types";
import {
  addDays,
  addMonths,
  addWeeks,
  getEndOfMonthDate,
  getTodayStr,
  parseLocalDate,
} from "./dateUtils";

export class FilterSyntaxError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FilterSyntaxError";
  }
}

export type FilterToken =
  | { type: "LPAREN" }
  | { type: "RPAREN" }
  | { type: "AND" }
  | { type: "OR" }
  | { type: "NOT" }
  | { type: "TERM"; value: string };

export type DateComparisonOp = "before" | "after" | "on";

export type FilterNode =
  | { kind: "and"; left: FilterNode; right: FilterNode }
  | { kind: "or"; left: FilterNode; right: FilterNode }
  | { kind: "not"; child: FilterNode }
  | { kind: "all" }
  | { kind: "today" }
  | { kind: "tomorrow" }
  | { kind: "overdue" }
  | { kind: "no_date" }
  | { kind: "no_time" }
  | { kind: "days_window"; days: number }
  | { kind: "date_cmp"; field: "due" | "deadline" | "created"; op: DateComparisonOp; targetExpr: string }
  | { kind: "has_created" }
  | { kind: "has_deadline" }
  | { kind: "priority"; priority: Priority }
  | { kind: "no_priority" }
  | { kind: "project"; name: string; includeSubprojects: boolean }
  | { kind: "label"; name: string }
  | { kind: "no_labels" }
  | { kind: "subtask" }
  | { kind: "recurring" }
  | { kind: "search"; query: string };

export interface FilterEvalContext {
  todayStr: string;
  projectsByPath: Map<string, ProjectInfo>;
  inboxPath: string;
}

const KEY_PREFIXES = [
  "due before:",
  "due after:",
  "due on:",
  "due:",
  "date before:",
  "date after:",
  "date:",
  "deadline before:",
  "deadline after:",
  "deadline:",
  "created before:",
  "created after:",
  "created:",
  "search:",
];

/**
 * Tokenizes a Todoist-style filter query into operators, parentheses, and terms.
 */
export function tokenizeFilterQuery(query: string): FilterToken[] {
  const tokens: FilterToken[] = [];
  let i = 0;
  const len = query.length;

  while (i < len) {
    const ch = query[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (ch === "(") {
      tokens.push({ type: "LPAREN" });
      i++;
      continue;
    }
    if (ch === ")") {
      tokens.push({ type: "RPAREN" });
      i++;
      continue;
    }
    if (ch === "&") {
      if (query[i + 1] === "&") i += 2;
      else i++;
      tokens.push({ type: "AND" });
      continue;
    }
    if (ch === "|") {
      if (query[i + 1] === "|") i += 2;
      else i++;
      tokens.push({ type: "OR" });
      continue;
    }
    if (ch === "!") {
      tokens.push({ type: "NOT" });
      i++;
      continue;
    }

    // Check keyed clause like `due before: +14 days` or `search: "foo bar"`
    const restLower = query.slice(i).toLowerCase();
    const matchedPrefix = KEY_PREFIXES.find((p) => restLower.startsWith(p));
    if (matchedPrefix) {
      let end = i + matchedPrefix.length;
      while (end < len && /\s/.test(query[end])) end++;
      let val = "";
      if (end < len && (query[end] === '"' || query[end] === "'")) {
        const quote = query[end];
        end++;
        const closeIdx = query.indexOf(quote, end);
        if (closeIdx === -1) {
          throw new FilterSyntaxError(`Unterminated string literal after ${matchedPrefix}`);
        }
        val = query.slice(end, closeIdx);
        end = closeIdx + 1;
      } else {
        const valStart = end;
        while (end < len && !/[&|()]/.test(query[end])) {
          end++;
        }
        val = query.slice(valStart, end).trim();
      }
      if (!val) {
        throw new FilterSyntaxError(`Missing value after "${matchedPrefix}"`);
      }
      tokens.push({ type: "TERM", value: `${matchedPrefix} ${val}`.trim() });
      i = end;
      continue;
    }

    // Check multi-word phrase or single term up to operator/paren
    let end = i;
    while (end < len && !/[&|()!]/.test(query[end])) {
      end++;
    }
    const chunk = query.slice(i, end).trim();
    if (!chunk) {
      i++;
      continue;
    }
    tokens.push({ type: "TERM", value: chunk });
    i = end;
  }

  return tokens;
}

/**
 * Resolves a relative/explicit date expression like `today`, `+14 days`,
 * `-7 days`, `2027-01-15`, `end of month` into YYYY-MM-DD.
 */
export function resolveFilterDateExpr(
  exprRaw: string,
  todayStr: string
): string | null {
  const expr = exprRaw.trim().toLowerCase();
  if (expr === "today" || expr === "tod") return todayStr;
  if (expr === "tomorrow" || expr === "tom" || expr === "tmrw") {
    return addDays(todayStr, 1);
  }
  if (expr === "yesterday") return addDays(todayStr, -1);
  if (expr === "end of month" || expr === "eom") {
    return getEndOfMonthDate(todayStr);
  }

  if (/^\d{4}-\d{2}-\d{2}$/.test(expr) && parseLocalDate(expr)) {
    return expr;
  }

  // Relative offset: +14 days, -7 days, +2 weeks, +1 month, +14d
  const rel =
    /^([+-])\s*(\d+)\s*(d|day|days|w|week|weeks|m|month|months)$/.exec(expr);
  if (rel) {
    const sign = rel[1] === "-" ? -1 : 1;
    const count = parseInt(rel[2], 10) * sign;
    const unit = rel[3];
    if (unit.startsWith("d")) return addDays(todayStr, count);
    if (unit.startsWith("w")) return addWeeks(todayStr, count);
    return addMonths(todayStr, count);
  }

  return null;
}

function parseTermNode(termRaw: string): FilterNode {
  const raw = termRaw.trim();
  const lower = raw.toLowerCase();

  if (lower === "all" || lower === "*") return { kind: "all" };
  if (lower === "today" || lower === "tod") return { kind: "today" };
  if (lower === "tomorrow" || lower === "tom" || lower === "tmrw") {
    return { kind: "tomorrow" };
  }
  if (lower === "overdue" || lower === "od") return { kind: "overdue" };
  if (lower === "no date" || lower === "nodate") return { kind: "no_date" };
  if (lower === "no time" || lower === "notime") return { kind: "no_time" };
  if (lower === "no priority") return { kind: "no_priority" };
  if (lower === "no labels" || lower === "no label") return { kind: "no_labels" };
  if (lower === "subtask" || lower === "subtasks") return { kind: "subtask" };
  if (lower === "recurring") return { kind: "recurring" };
  if (lower === "created") return { kind: "has_created" };
  if (lower === "has deadline" || lower === "deadline") {
    return { kind: "has_deadline" };
  }

  // Priority p1..p4
  const prioMatch = /^p([1-4])$/i.exec(lower);
  if (prioMatch) {
    return { kind: "priority", priority: parseInt(prioMatch[1], 10) as Priority };
  }

  // N days / next N days (e.g. `7 days`, `next 14 days`)
  const daysMatch = /^(?:next\s+)?(\d+)\s+days?$/.exec(lower);
  if (daysMatch) {
    const days = Math.max(1, parseInt(daysMatch[1], 10));
    return { kind: "days_window", days };
  }

  // Project #Work or ##Work
  if (raw.startsWith("##") && raw.length > 2) {
    return { kind: "project", name: raw.slice(2).trim(), includeSubprojects: true };
  }
  if (raw.startsWith("#") && raw.length > 1) {
    return { kind: "project", name: raw.slice(1).trim(), includeSubprojects: false };
  }

  // Label @waiting
  if (raw.startsWith("@") && raw.length > 1) {
    return { kind: "label", name: raw.slice(1).trim() };
  }

  // Keyed queries
  if (lower.startsWith("search:")) {
    const q = raw.slice("search:".length).trim();
    if (!q) throw new FilterSyntaxError("search: requires a search keyword");
    return { kind: "search", query: q };
  }

  const cmpMatch =
    /^(due|date|deadline|created)(?:\s+(before|after|on))?\s*:\s*(.+)$/i.exec(
      raw
    );
  if (cmpMatch) {
    const rawField = cmpMatch[1].toLowerCase();
    const field: "due" | "deadline" | "created" =
      rawField === "deadline"
        ? "deadline"
        : rawField === "created"
          ? "created"
          : "due";
    const op = (cmpMatch[2]?.toLowerCase() ?? "on") as DateComparisonOp;
    const expr = cmpMatch[3].trim();
    // Validate date expression now so invalid queries report clear syntax errors
    if (!resolveFilterDateExpr(expr, "2026-01-01")) {
      throw new FilterSyntaxError(`Unrecognized date expression: "${expr}"`);
    }
    return { kind: "date_cmp", field, op, targetExpr: expr };
  }

  throw new FilterSyntaxError(`Unrecognized filter term: "${raw}"`);
}

/**
 * Parses a Todoist-style filter query string into an AST (`FilterNode`).
 */
export function parseFilterQuery(query: string): FilterNode {
  const trimmed = query.trim();
  if (!trimmed) {
    throw new FilterSyntaxError("Filter query cannot be empty");
  }

  const tokens = tokenizeFilterQuery(trimmed);
  let pos = 0;

  const peek = (): FilterToken | undefined => tokens[pos];
  const consume = (): FilterToken => tokens[pos++];

  const parseOr = (): FilterNode => {
    let left = parseAnd();
    while (peek()?.type === "OR") {
      consume();
      const right = parseAnd();
      left = { kind: "or", left, right };
    }
    return left;
  };

  const parseAnd = (): FilterNode => {
    let left = parseNot();
    while (peek()?.type === "AND") {
      consume();
      const right = parseNot();
      left = { kind: "and", left, right };
    }
    return left;
  };

  const parseNot = (): FilterNode => {
    if (peek()?.type === "NOT") {
      consume();
      return { kind: "not", child: parseNot() };
    }
    return parsePrimary();
  };

  const parsePrimary = (): FilterNode => {
    const tok = peek();
    if (!tok) {
      throw new FilterSyntaxError("Unexpected end of filter query");
    }
    if (tok.type === "LPAREN") {
      consume();
      const inner = parseOr();
      if (peek()?.type !== "RPAREN") {
        throw new FilterSyntaxError("Missing closing parenthesis ')'");
      }
      consume();
      return inner;
    }
    if (tok.type === "TERM") {
      consume();
      return parseTermNode(tok.value);
    }
    throw new FilterSyntaxError(`Unexpected operator "${tok.type}"`);
  };

  const ast = parseOr();
  if (pos < tokens.length) {
    const leftover = tokens[pos];
    throw new FilterSyntaxError(
      `Unexpected token "${leftover.type === "TERM" ? leftover.value : leftover.type}"`
    );
  }
  return ast;
}

export function validateFilterQuery(query: string): {
  valid: boolean;
  error?: string;
  ast?: FilterNode;
} {
  try {
    const ast = parseFilterQuery(query);
    return { valid: true, ast };
  } catch (err) {
    return {
      valid: false,
      error: err instanceof Error ? err.message : "Invalid filter query",
    };
  }
}

/**
 * Evaluates a parsed filter AST against a single `TaskItem`.
 */
export function evaluateFilterNode(
  node: FilterNode,
  task: TaskItem,
  ctx: FilterEvalContext
): boolean {
  switch (node.kind) {
    case "all":
      return true;
    case "and":
      return (
        evaluateFilterNode(node.left, task, ctx) &&
        evaluateFilterNode(node.right, task, ctx)
      );
    case "or":
      return (
        evaluateFilterNode(node.left, task, ctx) ||
        evaluateFilterNode(node.right, task, ctx)
      );
    case "not":
      return !evaluateFilterNode(node.child, task, ctx);
    case "today":
      return task.dueDate === ctx.todayStr;
    case "tomorrow":
      return task.dueDate === addDays(ctx.todayStr, 1);
    case "overdue":
      return task.dueDate !== null && task.dueDate < ctx.todayStr;
    case "no_date":
      return task.dueDate === null;
    case "no_time":
      return task.dueTime === null;
    case "days_window": {
      if (!task.dueDate) return false;
      const limit = addDays(ctx.todayStr, Math.max(0, node.days - 1));
      return task.dueDate >= ctx.todayStr && task.dueDate <= limit;
    }
    case "date_cmp": {
      const target = resolveFilterDateExpr(node.targetExpr, ctx.todayStr);
      if (!target) return false;
      const val =
        node.field === "deadline"
          ? task.deadline
          : node.field === "created"
            ? task.createdDate
            : task.dueDate;
      if (!val) return false;
      if (node.op === "before") return val < target;
      if (node.op === "after") return val > target;
      return val === target;
    }
    case "has_created":
      return task.createdDate !== null;
    case "has_deadline":
      return task.deadline !== null;
    case "priority":
      return task.priority === node.priority;
    case "no_priority":
      return task.priority === 4;
    case "project": {
      const proj = ctx.projectsByPath.get(task.filePath);
      const queryLower = node.name.replace(/-/g, " ").toLowerCase();
      if (queryLower === "inbox") {
        return Boolean(proj?.isInbox) || task.filePath === ctx.inboxPath;
      }
      if (!proj) return false;
      const projNameLower = proj.name.toLowerCase();
      if (projNameLower === queryLower) return true;
      if (node.includeSubprojects) {
        const folderParts = proj.folderPath.toLowerCase().split("/");
        return folderParts.includes(queryLower);
      }
      return false;
    }
    case "label": {
      const target = node.name.toLowerCase();
      return task.labels.some((l) => l.toLowerCase() === target);
    }
    case "no_labels":
      return task.labels.length === 0;
    case "subtask":
      return task.parentId !== null;
    case "recurring":
      return task.recurrence !== null;
    case "search": {
      const q = node.query.toLowerCase();
      const projName =
        ctx.projectsByPath.get(task.filePath)?.name.toLowerCase() ?? "";
      return (
        task.title.toLowerCase().includes(q) ||
        task.description.toLowerCase().includes(q) ||
        task.labels.some((l) => l.toLowerCase().includes(q)) ||
        projName.includes(q)
      );
    }
  }
}

export function filterTasksByQuery(
  tasks: TaskItem[],
  query: string,
  ctx: FilterEvalContext
): TaskItem[] {
  const ast = parseFilterQuery(query);
  return tasks.filter((t) => evaluateFilterNode(ast, t, ctx));
}
