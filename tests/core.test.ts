import { describe, it, expect } from "vitest";
import {
  parseMarkdownFile,
  serializeTaskLine,
  toggleTaskInContent,
  appendTaskToContent,
  moveTaskToSectionInContent,
  deleteTaskInContent,
  updateTaskInContent,
} from "../src/core/markdownParser";
import { computeNextDueDate } from "../src/core/recurrence";
import { parseQuickAdd } from "../src/core/quickAddParser";

describe("Markdown Parser & Mutator", () => {
  it("parses sections, tasks, subtasks, priorities, labels, dates, and recurrence", () => {
    const md = [
      "---",
      "taskflow-view: board",
      "---",
      "- [ ] Unsectioned task #inbox 📅 2026-12-13",
      "",
      "## Backlog",
      "- [ ] Build parser #dev #core 🔺 🔁 every week 📅 2026-12-14",
      "  - [ ] Write unit tests ⏫",
      "- [x] Initial setup ✅ 2026-12-10",
      "",
      "```markdown",
      "- [ ] Task inside code fence should be ignored",
      "```",
    ].join("\n");

    const result = parseMarkdownFile("Projects/App.md", md);
    expect(result.frontmatterDisplayMode).toBe("board");
    expect(result.sections.map((s) => s.name)).toEqual(["No Section", "Backlog"]);
    expect(result.tasks).toHaveLength(4);

    const t0 = result.tasks[0];
    expect(t0.section).toBeNull();
    expect(t0.labels).toEqual(["inbox"]);
    expect(t0.dueDate).toBe("2026-12-13");

    const t1 = result.tasks[1];
    expect(t1.section).toBe("Backlog");
    expect(t1.title).toBe("Build parser");
    expect(t1.priority).toBe(1);
    expect(t1.recurrence).toBe("every week");
    expect(t1.labels).toEqual(["dev", "core"]);
    expect(t1.blockEndLine).toBe(7); // includes child subtask line

    const t2 = result.tasks[2];
    expect(t2.parentId).toBe(t1.id);
    expect(t2.priority).toBe(2);

    const t3 = result.tasks[3];
    expect(t3.completed).toBe(true);
    expect(t3.completedDate).toBe("2026-12-10");
  });

  it("toggles recurring task and inserts next occurrence above completed line", () => {
    const md = [
      "## Daily",
      "- [ ] Standup #work ⏫ 🔁 every day 📅 2026-12-13",
    ].join("\n");

    const next = toggleTaskInContent(md, 1, "2026-12-13");
    const lines = next.split("\n");
    expect(lines).toHaveLength(3);
    expect(lines[1]).toContain("- [ ] Standup #work ⏫ 🔁 every day 📅 2026-12-14");
    expect(lines[2]).toContain("- [x] Standup #work ⏫ 🔁 every day 📅 2026-12-13 ✅ 2026-12-13");
  });

  it("moves task with its subtasks across sections", () => {
    const md = [
      "## To Do",
      "- [ ] Ship feature",
      "  - [ ] Verify edge cases",
      "",
      "## Done",
      "- [x] Design spec",
    ].join("\n");

    const updated = moveTaskToSectionInContent(md, 1, "Done");
    const parsed = parseMarkdownFile("Projects/Test.md", updated);
    const doneSection = parsed.sections.find((s) => s.name === "Done")!;
    expect(doneSection.tasks.map((t) => t.title)).toEqual([
      "Design spec",
      "Ship feature",
      "Verify edge cases",
    ]);
  });

  it("updates and deletes task blocks cleanly", () => {
    const md = "- [ ] Call Bob 📅 2026-12-13\n  - [ ] Subitem\n- [ ] Other";
    const edited = updateTaskInContent(md, 0, { priority: 1, title: "Call Alice" });
    expect(edited.split("\n")[0]).toBe("- [ ] Call Alice 🔺 📅 2026-12-13");

    const deleted = deleteTaskInContent(edited, 0);
    expect(deleted).toBe("- [ ] Other");
  });

  it("appends tasks to existing or new sections", () => {
    const md = "## To Do\n- [ ] Existing";
    const line = serializeTaskLine({
      completed: false,
      title: "New item",
      priority: 3,
      dueDate: "2026-12-20",
      labels: ["urgent"],
    });
    const out = appendTaskToContent(md, line, "In Progress");
    expect(out).toContain("## In Progress\n- [ ] New item #urgent 🔼 📅 2026-12-20");
  });
});

describe("Recurrence Calculator", () => {
  it("computes daily, weekday, weekly, monthly, and specific weekday recurrences", () => {
    expect(computeNextDueDate("every day", "2026-12-13")).toBe("2026-12-14");
    expect(computeNextDueDate("every 3 days", "2026-12-13")).toBe("2026-12-16");
    // 2026-12-11 is Friday -> next weekday is Monday 2026-12-14
    expect(computeNextDueDate("every weekday", "2026-12-11")).toBe("2026-12-14");
    expect(computeNextDueDate("every 2 weeks", "2026-12-13")).toBe("2026-12-27");
    expect(computeNextDueDate("every month", "2026-01-31")).toBe("2026-02-28");
    expect(computeNextDueDate("every monday", "2026-12-13")).toBe("2026-12-14");
  });
});

describe("Quick Add NLP Parser", () => {
  const fixedToday = new Date(2026, 11, 13); // Sunday Dec 13, 2026

  it("parses date, time, priority, labels, project, and recurrence", () => {
    const parsed = parseQuickAdd(
      "Review PR tomorrow at 2:30pm p1 #Work @code every weekday",
      {
        today: fixedToday,
        knownProjectNames: ["Work", "Personal"],
      }
    );

    expect(parsed.title).toBe("Review PR");
    expect(parsed.dueDate).toBe("2026-12-14");
    expect(parsed.dueTime).toBe("14:30");
    expect(parsed.priority).toBe(1);
    expect(parsed.projectQuery).toBe("Work");
    expect(parsed.labels).toEqual(["code"]);
    expect(parsed.recurrence).toBe("every weekday");
  });

  it("treats unknown #tags as labels and routes +Project/Section", () => {
    const parsed = parseQuickAdd(
      "Deploy v2 +Launch/Checklist p2 #ops in 3 days",
      {
        today: fixedToday,
        knownProjectNames: ["Launch"],
      }
    );

    expect(parsed.title).toBe("Deploy v2");
    expect(parsed.projectQuery).toBe("Launch");
    expect(parsed.sectionQuery).toBe("Checklist");
    expect(parsed.labels).toEqual(["ops"]);
    expect(parsed.priority).toBe(2);
    expect(parsed.dueDate).toBe("2026-12-16");
  });
});
