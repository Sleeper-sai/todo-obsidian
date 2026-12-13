import { describe, it, expect } from "vitest";
import {
  parseMarkdownFile,
  serializeTaskLine,
  toggleTaskInContent,
  appendTaskToContent,
  moveTaskToSectionInContent,
  deleteTaskInContent,
  updateTaskInContent,
  ensureTaskBlockIdInContent,
  resolveTaskLineNumber,
  duplicateTaskInContent,
  addSubtaskToContent,
  changeTaskIndentInContent,
  reorderTaskInContent,
} from "../src/core/markdownParser";
import { computeNextDueDate } from "../src/core/recurrence";
import { parseQuickAdd } from "../src/core/quickAddParser";
import { parseIcsContent } from "../src/calendar/icsParser";
import {
  buildIndiaHolidayCatalog,
  classifyGoogleHoliday,
  filterIndiaHolidayEvents,
  INDIA_HOLIDAYS_SOURCE,
} from "../src/calendar/indiaHolidays";
import { CalendarSourceConfig, IndiaHolidaysSettings } from "../src/types";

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

describe("ICS Calendar Parser (VEVENT & VTODO)", () => {
  const sampleSource: CalendarSourceConfig = {
    id: "src-1",
    name: "Google Work",
    kind: "url",
    provider: "google",
    location: "https://example.com/cal.ics",
    enabled: true,
  };

  it("parses VEVENT all-day, recurring RRULE with EXDATE, and VTODO tasks", () => {
    const ics = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "BEGIN:VEVENT",
      "UID:evt-allday",
      "DTSTART;VALUE=DATE:20261214",
      "DTEND;VALUE=DATE:20261215",
      "SUMMARY:Company Holiday\\, Observed",
      "END:VEVENT",
      "BEGIN:VEVENT",
      "UID:evt-standup",
      "DTSTART:20261214T093000",
      "DTEND:20261214T100000",
      "SUMMARY:Morning",
      "  Standup",
      "LOCATION:Room 101",
      "RRULE:FREQ=WEEKLY;BYDAY=MO,WE;COUNT=4",
      "EXDATE:20261216T093000",
      "END:VEVENT",
      "BEGIN:VTODO",
      "UID:todo-1",
      "SUMMARY:Submit quarterly report",
      "DUE:20261215T170000",
      "PRIORITY:1",
      "CATEGORIES:work,finance",
      "STATUS:NEEDS-ACTION",
      "END:VTODO",
      "BEGIN:VTODO",
      "UID:todo-2",
      "SUMMARY:Archive old notes",
      "STATUS:COMPLETED",
      "COMPLETED:20261212T120000Z",
      "END:VTODO",
      "END:VCALENDAR",
    ].join("\r\n");

    const parsed = parseIcsContent(
      ics,
      sampleSource,
      "2026-12-13",
      "2026-12-28"
    );

    const holiday = parsed.events.find(
      (e) => e.title === "Company Holiday, Observed"
    );
    expect(holiday?.isAllDay).toBe(true);
    expect(holiday?.startDate).toBe("2026-12-14");
    expect(holiday?.endDate).toBe("2026-12-14");

    const standups = parsed.events.filter(
      (e) => e.title === "Morning Standup"
    );
    expect(standups.map((s) => s.startDate)).toEqual([
      "2026-12-14",
      "2026-12-21",
      "2026-12-23",
    ]);
    expect(standups[0].startTime).toBe("09:30");
    expect(standups[0].location).toBe("Room 101");

    expect(parsed.todos).toHaveLength(2);
    expect(parsed.todos[0].title).toBe("Submit quarterly report");
    expect(parsed.todos[0].dueDate).toBe("2026-12-15");
    expect(parsed.todos[0].dueTime).toBe("17:00");
    expect(parsed.todos[0].priority).toBe(1);
    expect(parsed.todos[0].labels).toEqual(["work", "finance"]);
    expect(parsed.todos[0].completed).toBe(false);

    expect(parsed.todos[1].title).toBe("Archive old notes");
    expect(parsed.todos[1].completed).toBe(true);
  });

  it("catalogs and filters Google India Holidays & Observances", () => {
    const googleIndiaIcs = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "BEGIN:VEVENT",
      "UID:rep-day",
      "DTSTART;VALUE=DATE:20270126",
      "DTEND;VALUE=DATE:20270127",
      "SUMMARY:Republic Day",
      "DESCRIPTION:Public holiday",
      "END:VEVENT",
      "BEGIN:VEVENT",
      "UID:pongal",
      "DTSTART;VALUE=DATE:20270115",
      "DTEND;VALUE=DATE:20270116",
      "SUMMARY:Pongal",
      "DESCRIPTION:Observance\\nTo hide observances\\, go to Google Calendar Settings",
      "END:VEVENT",
      "BEGIN:VEVENT",
      "UID:ugadi",
      "DTSTART;VALUE=DATE:20270407",
      "DTEND;VALUE=DATE:20270408",
      "SUMMARY:Ugadi",
      "DESCRIPTION:Observance\\nTo hide observances\\, go to Google Calendar Settings",
      "END:VEVENT",
      "END:VCALENDAR",
    ].join("\r\n");

    expect(classifyGoogleHoliday("Public holiday")).toBe("public");
    expect(classifyGoogleHoliday("Observance\\n...")).toBe("observance");

    const catalog = buildIndiaHolidayCatalog(googleIndiaIcs);
    expect(catalog.map((c) => `${c.name}:${c.category}`)).toEqual([
      "Republic Day:public",
      "Pongal:observance",
      "Ugadi:observance",
    ]);

    const parsed = parseIcsContent(
      googleIndiaIcs,
      INDIA_HOLIDAYS_SOURCE,
      "2027-01-01",
      "2027-12-31"
    );

    const onlyPublic: IndiaHolidaysSettings = {
      enabled: true,
      showPublicHolidays: true,
      showObservances: false,
      hiddenHolidays: [],
      catalog,
    };
    expect(filterIndiaHolidayEvents(parsed.events, onlyPublic).map((e) => e.title)).toEqual([
      "Republic Day",
    ]);

    const hideUgadi: IndiaHolidaysSettings = {
      enabled: true,
      showPublicHolidays: true,
      showObservances: true,
      hiddenHolidays: ["Ugadi"],
      catalog,
    };
    expect(filterIndiaHolidayEvents(parsed.events, hideUgadi).map((e) => e.title)).toEqual([
      "Republic Day",
      "Pongal",
    ]);
  });
});

describe("Phase 1: Descriptions, Block IDs, Subtasks, Duplicate & Reorder", () => {
  it("parses, updates, deletes, and preserves indented task descriptions across recurrence", () => {
    const md = [
      "- [ ] Weekly report 📅 2026-12-14 🔁 every week 🔺",
      "  Include sprint velocity",
      "  Send to leadership",
      "  - [ ] Export CSV",
    ].join("\n");

    const parsed = parseMarkdownFile("Work.md", md);
    expect(parsed.tasks).toHaveLength(2);
    expect(parsed.tasks[0].description).toBe(
      "Include sprint velocity\nSend to leadership"
    );
    expect(parsed.tasks[1].parentId).toBe(parsed.tasks[0].id);

    // Update description
    const updated = updateTaskInContent(md, 0, {
      description: "Updated line 1\nUpdated line 2",
    });
    const reParsed = parseMarkdownFile("Work.md", updated);
    expect(reParsed.tasks[0].description).toBe("Updated line 1\nUpdated line 2");
    expect(reParsed.tasks[1].title).toBe("Export CSV");

    // Completing recurring task rolls forward next occurrence with description preserved
    const rolled = toggleTaskInContent(updated, 0, "2026-12-14");
    expect(rolled).toContain("- [ ] Weekly report 🔺 🔁 every week 📅 2026-12-21");
    expect(rolled).toContain("  Updated line 1");
    expect(rolled).toContain("- [x] Weekly report");

    // Deleting parent deletes indented description and subtasks cleanly
    const deleted = deleteTaskInContent(updated, 0);
    expect(deleted.trim()).toBe("");
  });

  it("lazily adds stable ^tf- block IDs and resolves moved lines by blockId", () => {
    const md = ["- [ ] Alpha task 📅 2026-12-14", "- [ ] Beta task"].join("\n");

    const ensured = ensureTaskBlockIdInContent(md, 1, "tf-abc123");
    expect(ensured.blockId).toBe("tf-abc123");
    expect(ensured.content).toContain("- [ ] Beta task ^tf-abc123");

    // Insert lines above Beta so its lineNumber shifts from 1 -> 3
    const shifted = "Intro note\nAnother line\n" + ensured.content;
    const resolvedLine = resolveTaskLineNumber(shifted, {
      blockId: "tf-abc123",
      lineNumber: 1,
      rawLine: "- [ ] Beta task ^tf-abc123",
    });
    expect(resolvedLine).toBe(3);

    const parsed = parseMarkdownFile("Inbox.md", shifted);
    expect(parsed.tasks[1].blockId).toBe("tf-abc123");
    expect(parsed.tasks[1].title).toBe("Beta task");
  });

  it("adds subtasks, indents/outdents blocks, completes parent + children, and duplicates without copying blockId", () => {
    const md = [
      "- [ ] Launch site ^tf-launch1",
      "  Prep DNS & SSL",
      "- [ ] Next unrelated task",
    ].join("\n");

    // Add subtask
    const withSub = addSubtaskToContent(md, 0, "Verify TLS cert ⏫");
    const parsedSub = parseMarkdownFile("Proj.md", withSub);
    expect(parsedSub.tasks).toHaveLength(3);
    expect(parsedSub.tasks[1].title).toBe("Verify TLS cert");
    expect(parsedSub.tasks[1].parentId).toBe(parsedSub.tasks[0].id);
    expect(parsedSub.tasks[1].indentLevel).toBe(2);

    // Complete parent & open child together
    const completedAll = toggleTaskInContent(withSub, 0, "2026-12-14", {
      completeChildren: true,
    });
    const parsedDone = parseMarkdownFile("Proj.md", completedAll);
    expect(parsedDone.tasks[0].completed).toBe(true);
    expect(parsedDone.tasks[1].completed).toBe(true);
    expect(parsedDone.tasks[2].completed).toBe(false);

    // Duplicate parent task (should clone block, strip ^tf- blockId)
    const duped = duplicateTaskInContent(withSub, 0);
    const matches = duped.match(/\^tf-launch1/g) ?? [];
    expect(matches).toHaveLength(1);
    const parsedDup = parseMarkdownFile("Proj.md", duped);
    expect(parsedDup.tasks.filter((t) => t.title === "Launch site")).toHaveLength(2);

    // Indent / outdent task
    const indented = changeTaskIndentInContent(withSub, 3, "indent");
    expect(indented.split("\n")[3].startsWith("  - [ ] Next unrelated task")).toBe(true);
    const outdented = changeTaskIndentInContent(indented, 3, "outdent");
    expect(outdented.split("\n")[3].startsWith("- [ ] Next unrelated task")).toBe(true);
  });

  it("reorders task blocks (with description + subtasks) and moves blocks between sections", () => {
    const md = [
      "## Todo",
      "- [ ] First task",
      "  First details",
      "  - [ ] First sub",
      "- [ ] Second task",
      "",
      "## Doing",
      "- [ ] Active item",
    ].join("\n");

    // Reorder Second task before First task
    const reordered = reorderTaskInContent(md, 4, 1, "before");
    const parsedReorder = parseMarkdownFile("Board.md", reordered);
    expect(parsedReorder.tasks.map((t) => t.title)).toEqual([
      "Second task",
      "First task",
      "First sub",
      "Active item",
    ]);

    // Guard against dropping parent onto its own child
    const unchanged = reorderTaskInContent(md, 1, 3, "after");
    expect(unchanged).toBe(md);

    // Move First task block to Doing section
    const movedSec = moveTaskToSectionInContent(md, 1, "Doing");
    const parsedMoved = parseMarkdownFile("Board.md", movedSec);
    const doingSection = parsedMoved.sections.find((s) => s.name === "Doing");
    expect(doingSection?.tasks.map((t) => t.title)).toEqual([
      "Active item",
      "First task",
      "First sub",
    ]);
    expect(
      doingSection?.tasks.find((t) => t.title === "First task")?.description
    ).toBe("First details");
  });
});
