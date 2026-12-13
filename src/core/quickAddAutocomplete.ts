import {
  ProjectInfo,
  QuickAddTokenKind,
  QuickAddTokenSpan,
} from "../types";

export interface AutocompleteSuggestion {
  kind: "project" | "label" | "section";
  label: string;
  detail?: string;
  insertText: string;
}

export interface AutocompleteTrigger {
  triggerChar: "#" | "@" | "/";
  start: number;
  end: number;
  query: string;
  suggestions: AutocompleteSuggestion[];
}

export interface HighlightedSegment {
  text: string;
  kind: QuickAddTokenKind | null;
}

/**
 * Splits `text` into plain and recognized token segments ordered by character index
 * for live token highlighting in Quick Add inputs.
 */
export function buildHighlightedSegments(
  text: string,
  tokens: QuickAddTokenSpan[]
): HighlightedSegment[] {
  if (!text) return [];
  const sorted = [...tokens]
    .filter((t) => t.start >= 0 && t.end > t.start && t.end <= text.length)
    .sort((a, b) => a.start - b.start);

  const segments: HighlightedSegment[] = [];
  let cursor = 0;

  for (const tok of sorted) {
    if (tok.start < cursor) continue;
    if (tok.start > cursor) {
      segments.push({ text: text.slice(cursor, tok.start), kind: null });
    }
    segments.push({ text: text.slice(tok.start, tok.end), kind: tok.kind });
    cursor = tok.end;
  }

  if (cursor < text.length) {
    segments.push({ text: text.slice(cursor), kind: null });
  }

  return segments;
}

/**
 * Detects an active `#`, `@`, or `/` autocomplete trigger immediately preceding `cursorPos`.
 */
export function getAutocompleteTrigger(
  text: string,
  cursorPos: number,
  options: {
    projects: ProjectInfo[];
    labels: { name: string; openCount: number }[];
    selectedProjectPath?: string | null;
  }
): AutocompleteTrigger | null {
  const safeCursor = Math.max(0, Math.min(cursorPos, text.length));
  const beforeCursor = text.slice(0, safeCursor);

  // Match #query, @query, or /query (or //query) at start or after whitespace
  const match = /(?:^|\s)([#@]|\/\/?)([a-zA-Z0-9_\-/]*)$/.exec(beforeCursor);
  if (!match) return null;

  const prefix = match[1];
  const triggerChar = (prefix[0] as "#" | "@" | "/");
  const query = match[2];
  const tokenStart =
    beforeCursor.length - prefix.length - query.length;
  const queryLower = query.toLowerCase();

  const suggestions: AutocompleteSuggestion[] = [];

  if (triggerChar === "#") {
    // Support `#Project/Section` or `#Project` or `#Label`
    const slashIdx = query.indexOf("/");
    if (slashIdx !== -1) {
      const projPart = query.slice(0, slashIdx).toLowerCase();
      const secPart = query.slice(slashIdx + 1).toLowerCase();
      const matchedProj = options.projects.find(
        (p) =>
          p.name.toLowerCase() === projPart ||
          p.name.replace(/\s+/g, "-").toLowerCase() === projPart
      );
      if (matchedProj) {
        const projToken = matchedProj.name.replace(/\s+/g, "-");
        for (const sec of matchedProj.sections) {
          if (sec.headingLine === null) continue;
          if (!secPart || sec.name.toLowerCase().includes(secPart)) {
            suggestions.push({
              kind: "section",
              label: `${matchedProj.name} / ${sec.name}`,
              detail: "Section",
              insertText: `#${projToken}/${sec.name.replace(/\s+/g, "-")} `,
            });
          }
        }
      }
    } else {
      for (const proj of options.projects) {
        if (!queryLower || proj.name.toLowerCase().includes(queryLower)) {
          suggestions.push({
            kind: "project",
            label: proj.name,
            detail: `${proj.totalOpenCount} open`,
            insertText: `#${proj.name.replace(/\s+/g, "-")} `,
          });
        }
      }
      for (const lbl of options.labels) {
        if (!queryLower || lbl.name.toLowerCase().includes(queryLower)) {
          suggestions.push({
            kind: "label",
            label: `#${lbl.name}`,
            detail: `${lbl.openCount}`,
            insertText: `#${lbl.name} `,
          });
        }
      }
    }
  } else if (triggerChar === "@") {
    for (const lbl of options.labels) {
      if (!queryLower || lbl.name.toLowerCase().includes(queryLower)) {
        suggestions.push({
          kind: "label",
          label: `@${lbl.name}`,
          detail: `${lbl.openCount}`,
          insertText: `@${lbl.name} `,
        });
      }
    }
  } else if (triggerChar === "/") {
    // Resolve project either from a #Project/+Project already in text, or selectedProjectPath
    let targetProj = options.selectedProjectPath
      ? options.projects.find((p) => p.filePath === options.selectedProjectPath)
      : undefined;

    if (!targetProj) {
      const projTokMatch = /(?:^|\s)[#+]([a-zA-Z0-9_-]+)(?=\s|$)/.exec(text);
      if (projTokMatch) {
        const pq = projTokMatch[1].replace(/-/g, " ").toLowerCase();
        targetProj = options.projects.find(
          (p) =>
            p.name.toLowerCase() === pq ||
            p.name.replace(/\s+/g, "-").toLowerCase() === projTokMatch[1].toLowerCase()
        );
      }
    }

    const candidateProjects = targetProj ? [targetProj] : options.projects;
    for (const proj of candidateProjects) {
      for (const sec of proj.sections) {
        if (sec.headingLine === null) continue;
        if (!queryLower || sec.name.toLowerCase().includes(queryLower)) {
          suggestions.push({
            kind: "section",
            label: sec.name,
            detail: targetProj ? "Section" : proj.name,
            insertText: `/${sec.name.replace(/\s+/g, "-")} `,
          });
        }
      }
    }
  }

  if (suggestions.length === 0) return null;

  return {
    triggerChar,
    start: tokenStart,
    end: safeCursor,
    query,
    suggestions: suggestions.slice(0, 8),
  };
}
