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
  updateFrontmatterInContent,
  insertSectionInContent,
  renameSectionInContent,
  reorderSectionInContent,
  renameLabelInContent,
  deleteLabelInContent,
} from "../src/core/markdownParser";
import { formatDisplayTime } from "../src/core/dateUtils";
import {
  fuzzyMatch,
  searchCommandPalette,
} from "../src/core/fuzzySearch";
import { computeProductivityStats } from "../src/core/productivity";
import {
  instantiateTemplateContent,
  parseTemplateTasks,
} from "../src/core/templates";
import {
  FilterSyntaxError,
  filterTasksByQuery,
  parseFilterQuery,
  validateFilterQuery,
} from "../src/core/filterQuery";
import { groupTasksList, sortTasksList } from "../src/core/sortAndGroup";
import { advanceRecurrence, computeNextDueDate } from "../src/core/recurrence";
import { parseQuickAdd } from "../src/core/quickAddParser";
import {
  buildHighlightedSegments,
  getAutocompleteTrigger,
} from "../src/core/quickAddAutocomplete";
import {
  computeSnoozedTimestamp,
  getDueReminders,
  resolveReminderTriggerTime,
} from "../src/core/reminders";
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

describe("Phase 2: Dates, Durations, Deadlines, Recurrence & Reminders", () => {
  it("parses extended natural-language dates, ranges, durations, deadlines & reminders", () => {
    // Sunday Dec 13, 2026 at 23:00 local time
    const now = new Date(2026, 11, 13, 23, 0, 0);

    const r1 = parseQuickAdd(
      "Plan trip next month for 45min #Work /Planning @travel !30m before {2027-01-15} p1",
      { today: now, knownProjectNames: ["Work"] }
    );
    expect(r1.title).toBe("Plan trip");
    expect(r1.dueDate).toBe("2027-01-01");
    expect(r1.durationMinutes).toBe(45);
    expect(r1.projectQuery).toBe("Work");
    expect(r1.sectionQuery).toBe("Planning");
    expect(r1.labels).toEqual(["travel"]);
    expect(r1.reminder).toBe("-30m");
    expect(r1.deadline).toBe("2027-01-15");
    expect(r1.priority).toBe(1);

    const r2 = parseQuickAdd("Close books end of month", { today: now });
    expect(r2.dueDate).toBe("2026-12-31");

    const r3 = parseQuickAdd("Deploy patch in 2 hours", { today: now });
    expect(r3.dueDate).toBe("2026-12-14");
    expect(r3.dueTime).toBe("01:00");

    const r4 = parseQuickAdd("Standup mon 3pm for 1h 30m", { today: now });
    expect(r4.dueDate).toBe("2026-12-14");
    expect(r4.dueTime).toBe("15:00");
    expect(r4.durationMinutes).toBe(90);

    const r5 = parseQuickAdd("Tax prep jan 15 2027 tonight", {
      today: new Date(2026, 11, 13, 10, 0, 0),
    });
    expect(r5.dueDate).toBe("2026-12-13");
    expect(r5.dueTime).toBe("20:00");

    const r6 = parseQuickAdd("Audit jan 15 2027", { today: now });
    expect(r6.dueDate).toBe("2027-01-15");

    const r7 = parseQuickAdd("Pay rent on the 15th", { today: now });
    expect(r7.dueDate).toBe("2026-12-15");

    // Date range is ignored gracefully & kept in task title
    const r8 = parseQuickAdd("Conference Dec 15-18 tomorrow p2", { today: now });
    expect(r8.title).toBe("Conference Dec 15-18");
    expect(r8.dueDate).toBe("2026-12-14");
    expect(r8.priority).toBe(2);

    const r9 = parseQuickAdd("Clean garage this weekend", {
      today: new Date(2026, 11, 16, 10, 0, 0), // Wednesday Dec 16
    });
    expect(r9.dueDate).toBe("2026-12-19"); // Saturday Dec 19
  });

  it("builds token highlight segments and triggers #, @, / autocomplete", () => {
    const raw = "Review #Work/Backlog @urgent tomorrow";
    const parsed = parseQuickAdd(raw, {
      today: new Date(2026, 11, 13, 10, 0, 0),
      knownProjectNames: ["Work"],
    });
    const segments = buildHighlightedSegments(raw, parsed.tokens);
    expect(segments.map((s) => s.text).join("")).toBe(raw);
    expect(segments.some((s) => s.kind === "project" && s.text === "#Work/Backlog")).toBe(true);
    expect(segments.some((s) => s.kind === "label" && s.text === "@urgent")).toBe(true);
    expect(segments.some((s) => s.kind === "date" && s.text === "tomorrow")).toBe(true);

    const sampleProjects = [
      {
        filePath: "Projects/Work.md",
        name: "Work",
        isInbox: false,
        totalOpenCount: 3,
        totalCompletedCount: 0,
        defaultDisplayMode: "list" as const,
        color: null,
        icon: null,
        favorite: false,
        archived: false,
        folderPath: "Projects",
        sections: [
          { name: "No Section", headingLine: null, headingLevel: 0, tasks: [] },
          { name: "Backlog", headingLine: 2, headingLevel: 2, tasks: [] },
        ],
      },
    ];
    const sampleLabels = [{ name: "urgent", openCount: 2 }];

    const trigProj = getAutocompleteTrigger("Draft #Wo", 9, {
      projects: sampleProjects,
      labels: sampleLabels,
    });
    expect(trigProj?.triggerChar).toBe("#");
    expect(trigProj?.suggestions[0].insertText).toBe("#Work ");

    const trigSec = getAutocompleteTrigger("Draft #Work /Ba", 15, {
      projects: sampleProjects,
      labels: sampleLabels,
    });
    expect(trigSec?.triggerChar).toBe("/");
    expect(trigSec?.suggestions[0].insertText).toBe("/Backlog ");

    const trigLbl = getAutocompleteTrigger("Draft @ur", 9, {
      projects: sampleProjects,
      labels: sampleLabels,
    });
    expect(trigLbl?.triggerChar).toBe("@");
    expect(trigLbl?.suggestions[0].insertText).toBe("@urgent ");
  });

  it("handles advanced recurrence (nth weekday, last day, multi-weekday, annual, every!, until, for N times, month-end & DST)", () => {
    // 3rd Friday after 2026-12-01 (Dec 2026 3rd Friday is Dec 18)
    expect(computeNextDueDate("every 3rd friday", "2026-12-01")).toBe("2026-12-18");
    expect(computeNextDueDate("every 3rd friday", "2026-12-18")).toBe("2027-01-15");

    // every last day across month-ends & leap years
    expect(computeNextDueDate("every last day", "2026-01-31")).toBe("2026-02-28");
    expect(computeNextDueDate("every last day", "2026-02-28")).toBe("2026-03-31");
    expect(computeNextDueDate("every last day", "2024-01-31")).toBe("2024-02-29");

    // every 2 weeks on mon, wed
    expect(computeNextDueDate("every 2 weeks on mon, wed", "2026-12-14")).toBe(
      "2026-12-16"
    ); // Mon -> Wed same week
    expect(computeNextDueDate("every 2 weeks on mon, wed", "2026-12-16")).toBe(
      "2026-12-28"
    ); // Wed -> Mon + 2 weeks

    // every jan 15
    expect(computeNextDueDate("every jan 15", "2026-01-15")).toBe("2027-01-15");

    // every! completion-based maps to "when done" and advances from todayStr
    const qaEveryBang = parseQuickAdd("Water plants every! 3 days", {
      today: new Date(2026, 11, 13, 10, 0, 0),
    });
    expect(qaEveryBang.recurrence).toBe("every 3 days when done");
    expect(
      computeNextDueDate(qaEveryBang.recurrence!, "2026-12-01", "2026-12-13")
    ).toBe("2026-12-16");

    // until YYYY-MM-DD stops once next > until
    const untilStop = advanceRecurrence(
      "every week until 2026-12-20",
      "2026-12-14",
      "2026-12-14"
    );
    expect(untilStop.nextDueDate).toBeNull();

    // for N times counts down in Markdown and stops cleanly on 1 time left
    const mdFor = "- [ ] Take vitamins 🔁 every day for 2 times 📅 2026-12-14";
    const step1 = toggleTaskInContent(mdFor, 0, "2026-12-14");
    expect(step1).toContain("🔁 every day for 1 time 📅 2026-12-15");
    const step2 = toggleTaskInContent(step1, 0, "2026-12-15");
    expect(step2.split("\n").filter((l) => l.startsWith("- [ ]"))).toHaveLength(0);

    // DST boundary (US Spring Forward 2026-03-08) remains calendar exact
    expect(computeNextDueDate("every day", "2026-03-07")).toBe("2026-03-08");
    expect(computeNextDueDate("every day", "2026-03-08")).toBe("2026-03-09");
  });

  it("round-trips deadline, duration, and reminder markers & computes reminder triggers/snooze", () => {
    const line = serializeTaskLine({
      completed: false,
      title: "Submit grant proposal",
      priority: 1,
      dueDate: "2026-12-20",
      dueTime: "14:00",
      deadline: "2026-12-24",
      durationMinutes: 90,
      reminder: "-30m",
      labels: ["work"],
    });

    expect(line).toContain("⏱ 1h30m");
    expect(line).toContain("🎯 2026-12-24");
    expect(line).toContain("🔔 -30m");

    const parsed = parseMarkdownFile("Grants.md", line);
    const task = parsed.tasks[0];
    expect(task.deadline).toBe("2026-12-24");
    expect(task.durationMinutes).toBe(90);
    expect(task.reminder).toBe("-30m");

    // Reminder trigger 30m before 2026-12-20 14:00 -> 13:30
    const trigger = resolveReminderTriggerTime(task);
    expect(trigger?.getHours()).toBe(13);
    expect(trigger?.getMinutes()).toBe(30);

    const fired = new Set<string>();
    const dueNow = getDueReminders(
      [task],
      new Date(2026, 11, 20, 13, 35, 0),
      fired,
      {}
    );
    expect(dueNow).toHaveLength(1);

    // Snoozing 10m defers until +10m
    const nowAtNotice = new Date(2026, 11, 20, 13, 35, 0);
    const snoozeMs = computeSnoozedTimestamp(nowAtNotice, "10m");
    expect(snoozeMs).toBe(new Date(2026, 11, 20, 13, 45, 0).getTime());

    const keyStable = task.blockId ?? `${task.filePath}::${task.title}`;
    expect(
      getDueReminders([task], new Date(2026, 11, 20, 13, 40, 0), fired, {
        [keyStable]: snoozeMs,
      })
    ).toHaveLength(0);
    expect(
      getDueReminders([task], new Date(2026, 11, 20, 13, 45, 0), fired, {
        [keyStable]: snoozeMs,
      })
    ).toHaveLength(1);
  });
});

describe("Phase 3: Custom Filter Queries, Sort/Group, Frontmatter & Section Actions", () => {
  it("tokenizes, parses, validates, and evaluates all Todoist filter query expressions", () => {
    const mdWork = [
      "- [ ] Pay cloud invoice #waiting 🔺 📅 2026-12-13 ➕ 2026-12-01",
      "  - [ ] Confirm billing email #waiting 📅 2026-12-15",
      "- [ ] Write quarterly report #dev 📅 2026-12-18",
    ].join("\n");
    const mdSub = [
      "- [ ] Fix API gateway 🔺 📅 2026-12-10",
      "- [ ] Undated backlog idea #waiting",
    ].join("\n");

    const parsedWork = parseMarkdownFile("Projects/Work.md", mdWork);
    const parsedSub = parseMarkdownFile("Projects/Work/Backend.md", mdSub);
    const allTasks = [...parsedWork.tasks, ...parsedSub.tasks];

    const projectsByPath = new Map([
      [
        "Projects/Work.md",
        {
          filePath: "Projects/Work.md",
          name: "Work",
          isInbox: false,
          sections: parsedWork.sections,
          totalOpenCount: 3,
          totalCompletedCount: 0,
          defaultDisplayMode: "list" as const,
          color: "#dc4c3e",
          icon: null,
          favorite: false,
          archived: false,
          folderPath: "Projects",
        },
      ],
      [
        "Projects/Work/Backend.md",
        {
          filePath: "Projects/Work/Backend.md",
          name: "Backend",
          isInbox: false,
          sections: parsedSub.sections,
          totalOpenCount: 2,
          totalCompletedCount: 0,
          defaultDisplayMode: "list" as const,
          color: null,
          icon: null,
          favorite: false,
          archived: false,
          folderPath: "Projects/Work",
        },
      ],
    ]);

    const ctx = {
      todayStr: "2026-12-13",
      projectsByPath,
      inboxPath: "Inbox.md",
    };

    expect(
      filterTasksByQuery(allTasks, "today | overdue", ctx).map((t) => t.title)
    ).toEqual(["Pay cloud invoice", "Fix API gateway"]);

    expect(
      filterTasksByQuery(allTasks, "p1 & #Work", ctx).map((t) => t.title)
    ).toEqual(["Pay cloud invoice"]);

    // ##Work matches both Work and nested Projects/Work/Backend.md
    expect(
      filterTasksByQuery(allTasks, "p1 & ##Work", ctx).map((t) => t.title)
    ).toEqual(["Pay cloud invoice", "Fix API gateway"]);

    expect(
      filterTasksByQuery(allTasks, "@waiting & !subtask", ctx).map((t) => t.title)
    ).toEqual(["Pay cloud invoice", "Undated backlog idea"]);

    expect(
      filterTasksByQuery(allTasks, "no date", ctx).map((t) => t.title)
    ).toEqual(["Undated backlog idea"]);

    expect(
      filterTasksByQuery(allTasks, "7 days", ctx).map((t) => t.title)
    ).toEqual([
      "Pay cloud invoice",
      "Confirm billing email",
      "Write quarterly report",
    ]);

    expect(
      filterTasksByQuery(allTasks, "due before: +14 days", ctx).map((t) => t.title)
    ).toEqual([
      "Pay cloud invoice",
      "Confirm billing email",
      "Write quarterly report",
      "Fix API gateway",
    ]);

    expect(
      filterTasksByQuery(allTasks, "search: invoice", ctx).map((t) => t.title)
    ).toEqual(["Pay cloud invoice"]);

    expect(
      filterTasksByQuery(allTasks, "(today | overdue) & p1", ctx).map(
        (t) => t.title
      )
    ).toEqual(["Pay cloud invoice", "Fix API gateway"]);

    expect(
      filterTasksByQuery(allTasks, "created", ctx).map((t) => t.title)
    ).toEqual(["Pay cloud invoice"]);

    expect(
      filterTasksByQuery(allTasks, "!@waiting", ctx).map((t) => t.title)
    ).toEqual(["Write quarterly report", "Fix API gateway"]);

    // Validation & syntax errors
    expect(() => parseFilterQuery("(today | overdue")).toThrow(FilterSyntaxError);
    expect(validateFilterQuery("due before: invaliddate").valid).toBe(false);
    expect(validateFilterQuery("(today | overdue) & p1").valid).toBe(true);
  });

  it("sorts and groups tasks by date, priority, label, project, name, and added date", () => {
    const mdA = [
      "- [ ] Zebra #ops 🔼 📅 2026-12-20 ➕ 2026-12-05",
      "- [ ] Alpha #dev 🔺 📅 2026-12-13 ➕ 2026-12-01",
    ].join("\n");
    const tasks = parseMarkdownFile("Projects/Work.md", mdA).tasks;
    const nameMap = new Map([["Projects/Work.md", "Work"]]);

    expect(sortTasksList(tasks, "name", "asc", nameMap).map((t) => t.title)).toEqual([
      "Alpha",
      "Zebra",
    ]);
    expect(
      sortTasksList(tasks, "priority", "desc", nameMap).map((t) => t.title)
    ).toEqual(["Zebra", "Alpha"]);
    expect(sortTasksList(tasks, "added", "asc", nameMap).map((t) => t.title)).toEqual([
      "Alpha",
      "Zebra",
    ]);

    const byPriority = groupTasksList(tasks, "priority", "2026-12-13", nameMap);
    expect(byPriority.map((g) => g.key)).toEqual(["p1", "p3"]);

    const byLabel = groupTasksList(tasks, "label", "2026-12-13", nameMap);
    expect(byLabel.map((g) => g.label)).toEqual(["#dev", "#ops"]);
  });

  it("updates project YAML frontmatter and inserts, renames, and drag-reorders whole section blocks", () => {
    const md = [
      "---",
      "title: My Project",
      "---",
      "## Todo",
      "- [ ] Task A",
      "  Note A",
      "  - [ ] Sub A1",
      "",
      "## Done",
      "- [x] Task B ✅ 2026-12-10",
    ].join("\n");

    const withMeta = updateFrontmatterInContent(md, {
      "taskflow-color": "#dc4c3e",
      "taskflow-icon": "🚀",
      "taskflow-favorite": true,
    });
    const parsedMeta = parseMarkdownFile("Projects/Test.md", withMeta);
    expect(parsedMeta.frontmatterColor).toBe("#dc4c3e");
    expect(parsedMeta.frontmatterIcon).toBe("🚀");
    expect(parsedMeta.frontmatterFavorite).toBe(true);
    expect(withMeta).toContain("title: My Project");

    // Rename section
    const todoSec = parsedMeta.sections.find((s) => s.name === "Todo")!;
    const renamed = renameSectionInContent(withMeta, todoSec.headingLine!, "Backlog");
    expect(renamed).toContain("## Backlog");

    // Insert section above Done
    const parsedRenamed = parseMarkdownFile("Projects/Test.md", renamed);
    const doneSec = parsedRenamed.sections.find((s) => s.name === "Done")!;
    const inserted = insertSectionInContent(
      renamed,
      doneSec.headingLine,
      "In Progress",
      "above"
    );
    const parsedIns = parseMarkdownFile("Projects/Test.md", inserted);
    expect(
      parsedIns.sections
        .filter((s) => s.headingLine !== null)
        .map((s) => s.name)
    ).toEqual(["Backlog", "In Progress", "Done"]);

    // Drag-reorder Done block before Backlog block
    const doneLine = parsedIns.sections.find((s) => s.name === "Done")!.headingLine!;
    const backlogLine = parsedIns.sections.find((s) => s.name === "Backlog")!.headingLine!;
    const reordered = reorderSectionInContent(
      inserted,
      doneLine,
      backlogLine,
      "before"
    );
    const parsedFinal = parseMarkdownFile("Projects/Test.md", reordered);
    expect(
      parsedFinal.sections
        .filter((s) => s.headingLine !== null)
        .map((s) => s.name)
    ).toEqual(["Done", "Backlog", "In Progress"]);
    const finalBacklog = parsedFinal.sections.find((s) => s.name === "Backlog")!;
    expect(finalBacklog.tasks.map((t) => t.title)).toEqual(["Task A", "Sub A1"]);
    expect(finalBacklog.tasks[0].description).toBe("Note A");
  });
});

describe("Phase 4: Fuzzy Search, Productivity/Karma, Templates, Labels & Settings", () => {
  it("fuzzy-matches and ranks tasks, projects, labels, filters, and actions", () => {
    expect(fuzzyMatch("qck", "Quick Add Task").matched).toBe(true);
    expect(fuzzyMatch("xyz", "Quick Add Task").matched).toBe(false);

    const tasks = parseMarkdownFile(
      "Projects/Work.md",
      "- [ ] Pay cloud invoice #finance 📅 2026-12-14\n- [x] Old done task ✅ 2026-12-01"
    ).tasks;
    const results = searchCommandPalette("inv", {
      tasks,
      projects: [
        {
          filePath: "Projects/Work.md",
          name: "Work",
          isInbox: false,
          sections: [],
          totalOpenCount: 1,
          totalCompletedCount: 1,
          defaultDisplayMode: "list",
          color: null,
          icon: null,
          favorite: false,
          archived: false,
          folderPath: "Projects",
        },
      ],
      filters: [],
      labels: [{ name: "finance", openCount: 1 }],
      projectNameMap: new Map([["Projects/Work.md", "Work"]]),
    });

    expect(results.some((r) => r.task?.title === "Pay cloud invoice")).toBe(true);
  });

  it("computes daily/weekly goals, streaks, and Karma from ✅ completion dates", () => {
    const md = [
      "- [x] Task 1 🔺 ✅ 2026-12-13",
      "- [x] Task 2 ✅ 2026-12-13",
      "- [x] Task 3 ✅ 2026-12-12",
      "- [x] Task 4 ✅ 2026-12-12",
      "- [x] Task 5 ✅ 2026-12-10",
    ].join("\n");
    const tasks = parseMarkdownFile("Inbox.md", md).tasks;
    const stats = computeProductivityStats(tasks, "2026-12-13", true, 2, 5);

    expect(stats.completedToday).toBe(2);
    expect(stats.completedThisWeek).toBe(5);
    expect(stats.dailyGoalMet).toBe(true);
    expect(stats.weeklyGoalMet).toBe(true);
    expect(stats.currentDailyStreak).toBe(2); // Dec 12 & Dec 13 both >= 2
    expect(stats.bestDailyStreak).toBe(2);
    expect(stats.karmaScore).toBeGreaterThan(0);
    expect(stats.last7Days).toHaveLength(7);
  });

  it("instantiates task and project Markdown templates with date offsets", () => {
    const tpl = [
      "# {{project}}",
      "- [ ] Kickoff meeting 📅 {{today}} ⏰ 09:00",
      "- [ ] Draft spec 📅 {{today+3d}}",
      "- [ ] Final review 📅 2026-12-20",
    ].join("\n");

    const rendered = instantiateTemplateContent(tpl, {
      baseDate: "2026-12-13",
      dayOffset: 2,
      projectTitle: "Apollo Launch",
    });
    expect(rendered).toContain("# Apollo Launch");
    expect(rendered).toContain("📅 2026-12-15");
    expect(rendered).toContain("📅 2026-12-18");
    expect(rendered).toContain("📅 2026-12-22");

    const parsed = parseTemplateTasks("Templates/Launch.md", tpl, {
      baseDate: "2026-12-13",
      dayOffset: 1,
    });
    expect(parsed.tasks).toHaveLength(3);
  });

  it("renames and deletes labels vault-wide while skipping fenced code blocks, and respects timeFormat/smartDate toggles", () => {
    const md = [
      "- [ ] First #old_tag #keep",
      "```",
      "- [ ] In fence #old_tag",
      "```",
    ].join("\n");

    const renamed = renameLabelInContent(md, "old_tag", "new_tag");
    expect(renamed).toContain("- [ ] First #new_tag #keep");
    expect(renamed).toContain("- [ ] In fence #old_tag");

    const deleted = deleteLabelInContent(renamed, "new_tag");
    expect(deleted).toContain("- [ ] First #keep");
    expect(deleted).toContain("- [ ] In fence #old_tag");

    expect(formatDisplayTime("14:30", "12h")).toBe("2:30 PM");
    expect(formatDisplayTime("00:05", "12h")).toBe("12:05 AM");
    expect(formatDisplayTime("14:30", "24h")).toBe("14:30");

    const literal = parseQuickAdd("Read book tomorrow #reading", {
      smartDateRecognition: false,
      defaultPriority: 2,
    });
    expect(literal.title).toBe("Read book tomorrow");
    expect(literal.dueDate).toBeNull();
    expect(literal.priority).toBe(2);
    expect(literal.labels).toEqual(["reading"]);
  });
});

describe("Phase 5: Hardening, Round-Trip Identity, Conflict Safety & 10k Performance", () => {
  it("preserves parse(serialize(task)) identity across all metadata combos, unknown trailing text, CRLF, tabs, nested subtasks & code fences", () => {
    const complexMd = [
      "---",
      "taskflow-view: board",
      "---",
      "- [ ] Review contract [[Clients/Acme]] (ref: INV-42) #legal #finance 🔺 ⏱ 1h30m 🔁 every 2 weeks 📅 2026-12-20 ⏰ 14:30 🎯 2026-12-24 🔔 -30m ➕ 2026-12-10 ^tf-c0ffee",
      "\tCheck indemnity clause",
      "\t- [ ] Verify SLA [link](https://example.com#section) ⏫ 📅 2026-12-19",
      "\t\t- [x] Archive old draft ✅ 2026-12-12",
      "",
      "```markdown",
      "- [ ] Ignored backtick fenced task 📅 2026-12-14",
      "```",
      "~~~txt",
      "- [ ] Ignored tilde fenced task 🔺",
      "~~~",
    ].join("\r\n");

    const parsed = parseMarkdownFile("CRLF.md", complexMd);
    expect(parsed.tasks).toHaveLength(3);

    const root = parsed.tasks[0];
    expect(root.title).toBe("Review contract [[Clients/Acme]] (ref: INV-42)");
    expect(root.labels).toEqual(["legal", "finance"]);
    expect(root.priority).toBe(1);
    expect(root.durationMinutes).toBe(90);
    expect(root.recurrence).toBe("every 2 weeks");
    expect(root.dueDate).toBe("2026-12-20");
    expect(root.dueTime).toBe("14:30");
    expect(root.deadline).toBe("2026-12-24");
    expect(root.reminder).toBe("-30m");
    expect(root.createdDate).toBe("2026-12-10");
    expect(root.blockId).toBe("tf-c0ffee");
    expect(root.description).toBe("Check indemnity clause");

    // Round-trip identity: serialize -> parse matches every field
    for (const t of parsed.tasks) {
      const serialized = serializeTaskLine({
        indent: t.indent,
        bullet: t.bullet,
        completed: t.completed,
        title: t.title,
        priority: t.priority,
        dueDate: t.dueDate,
        dueTime: t.dueTime,
        deadline: t.deadline,
        durationMinutes: t.durationMinutes,
        reminder: t.reminder,
        createdDate: t.createdDate,
        completedDate: t.completedDate,
        recurrence: t.recurrence,
        labels: t.labels,
        blockId: t.blockId,
      });
      const reParsed = parseMarkdownFile("RoundTrip.md", serialized).tasks[0];
      expect(reParsed.title).toBe(t.title);
      expect(reParsed.priority).toBe(t.priority);
      expect(reParsed.dueDate).toBe(t.dueDate);
      expect(reParsed.dueTime).toBe(t.dueTime);
      expect(reParsed.deadline).toBe(t.deadline);
      expect(reParsed.durationMinutes).toBe(t.durationMinutes);
      expect(reParsed.reminder).toBe(t.reminder);
      expect(reParsed.createdDate).toBe(t.createdDate);
      expect(reParsed.completedDate).toBe(t.completedDate);
      expect(reParsed.recurrence).toBe(t.recurrence);
      expect(reParsed.labels).toEqual(t.labels);
      expect(reParsed.blockId).toBe(t.blockId);
      expect(reParsed.completed).toBe(t.completed);
    }

    // Mutating inside CRLF preserves \r\n line endings & ignores code fences
    const toggled = toggleTaskInContent(complexMd, 3, "2026-12-13");
    expect(toggled.includes("\r\n")).toBe(true);
    expect(toggled).toContain("- [ ] Ignored backtick fenced task");
  });

  it("handles conflict-safe resolution without corrupting deleted tasks or fenced blocks", () => {
    const md = [
      "- [ ] Real task ^tf-real1",
      "```",
      "- [ ] Real task ^tf-real1",
      "```",
      "- [ ] Different line",
    ].join("\n");

    // Fenced block line matches ignored; resolves real task line 0
    expect(
      resolveTaskLineNumber(md, {
        blockId: "tf-real1",
        lineNumber: 0,
        rawLine: "- [ ] Real task ^tf-real1",
        title: "Real task",
      })
    ).toBe(0);

    // If task was deleted externally before write, resolveTaskLineNumber returns -1
    // and updateTaskInContent leaves note uncorrupted
    const modifiedExternally = "- [ ] Replacement unrelated line\n- [ ] Another line";
    const missingLine = resolveTaskLineNumber(modifiedExternally, {
      blockId: "tf-real1",
      lineNumber: 0,
      rawLine: "- [ ] Real task ^tf-real1",
      title: "Real task",
    });
    expect(missingLine).toBe(-1);

    const safeResult = updateTaskInContent(
      modifiedExternally,
      {
        blockId: "tf-real1",
        lineNumber: 0,
        rawLine: "- [ ] Real task ^tf-real1",
        title: "Real task",
      },
      { title: "Should not overwrite line 0" }
    );
    expect(safeResult).toBe(modifiedExternally);
  });

  it("parses and filters 10,000+ tasks quickly", () => {
    const lines: string[] = [];
    for (let i = 0; i < 10_000; i++) {
      lines.push(
        `- [ ] Benchmark task ${i} #perf ${i % 4 === 0 ? "🔺" : ""} 📅 2026-12-${String(
          (i % 28) + 1
        ).padStart(2, "0")}`
      );
    }
    const bigNote = lines.join("\n");

    const t0 = Date.now();
    const parsed = parseMarkdownFile("BigVault.md", bigNote);
    const parseMs = Date.now() - t0;

    expect(parsed.tasks).toHaveLength(10_000);
    expect(parseMs).toBeLessThan(2000);

    const t1 = Date.now();
    const urgent = filterTasksByQuery(parsed.tasks, "p1 & due before: 2026-12-15", {
      todayStr: "2026-12-13",
      projectsByPath: new Map(),
      inboxPath: "Inbox.md",
    });
    const filterMs = Date.now() - t1;
    expect(urgent.length).toBeGreaterThan(0);
    expect(filterMs).toBeLessThan(1000);
  });
});
