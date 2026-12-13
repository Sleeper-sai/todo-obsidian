import { addDays, parseLocalDate } from "./dateUtils";
import { parseMarkdownFile } from "./markdownParser";
import { TaskItem } from "../types";

export interface TemplateInstantiateOptions {
  baseDate: string;
  dayOffset?: number;
  projectTitle?: string;
}

/**
 * Instantiates a Markdown template string by replacing `{{today}}`, `{{date}}`,
 * `{{today+Nd}}`, `{{today-Nd}}`, `{{date+Nd}}`, `{{project}}`, and optionally
 * shifting explicit `📅 YYYY-MM-DD` / `🎯 YYYY-MM-DD` dates by `dayOffset`.
 */
export function instantiateTemplateContent(
  templateContent: string,
  options: TemplateInstantiateOptions
): string {
  const offset = options.dayOffset ?? 0;
  const effectiveBase = offset !== 0 ? addDays(options.baseDate, offset) : options.baseDate;

  let result = templateContent;

  // 1. Shift any pre-existing literal `📅 YYYY-MM-DD` or `🎯 YYYY-MM-DD` dates by `dayOffset` BEFORE expanding placeholders
  if (offset !== 0) {
    result = result.replace(
      /(📅|🎯)\s*(\d{4}-\d{2}-\d{2})/gu,
      (full, emoji: string, dateStr: string) => {
        if (!parseLocalDate(dateStr)) return full;
        return `${emoji} ${addDays(dateStr, offset)}`;
      }
    );
  }

  // 2. Replace {{project}}
  if (options.projectTitle !== undefined) {
    result = result.replace(/\{\{\s*project\s*\}\}/gi, options.projectTitle);
  }

  // 3. Replace {{today+3d}}, {{date-2d}}, {{today}}, {{date}}
  result = result.replace(
    /\{\{\s*(?:today|date)(?:\s*([+-])\s*(\d+)\s*d?)?\s*\}\}/gi,
    (_m, sign?: string, numStr?: string) => {
      if (!sign || !numStr) return effectiveBase;
      const delta = parseInt(numStr, 10) * (sign === "-" ? -1 : 1);
      return addDays(effectiveBase, delta);
    }
  );

  return result;
}

/**
 * Parses a template note into instantiated task blocks (ready for preview or insertion).
 */
export function parseTemplateTasks(
  templatePath: string,
  templateContent: string,
  options: TemplateInstantiateOptions
): { renderedContent: string; tasks: TaskItem[] } {
  const renderedContent = instantiateTemplateContent(templateContent, options);
  const parsed = parseMarkdownFile(templatePath, renderedContent);
  return {
    renderedContent,
    tasks: parsed.tasks,
  };
}
