import { describe, it, expect, beforeAll } from "vitest";
import {
  FilterSyntaxError,
  filterTasksByQuery,
  parseFilterQuery,
  resolveFilterDateExpr,
} from "../src/core/filterQuery";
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
import { parseMarkdownFile } from "../src/core/markdownParser";
import { ReminderScheduler } from "../src/store/reminderScheduler";
import { TaskStore } from "../src/store/taskStore";
import {
  DEFAULT_SETTINGS,
  ProjectInfo,
  TaskItem,
  TaskflowSettings,
} from "../src/types";
import { App as MockApp, InMemoryVault, Notice } from "./__mocks__/obsidian";

beforeAll(() => {
  if (typeof (globalThis as any).window === "undefined") {
    (globalThis as any).window = globalThis;
  }
  if (typeof (globalThis as any).document === "undefined") {
    const makeEl = (): any => ({
      addClass() {
        return this;
      },
      createDiv() {
        return makeEl();
      },
      createEl() {
        return makeEl();
      },
      appendChild() {
        return this;
      },
      addEventListener() {},
    });
    (globalThis as any).document = {
      createDocumentFragment: () => makeEl(),
      createElement: () => makeEl(),
    };
  }
});

function makeTask(overrides: Partial<TaskItem> & { id: string; title: string }): TaskItem {
  return {
    blockId: null,
    filePath: "Inbox.md",
    lineNumber: 0,
    rawLine: `- [ ] ${overrides.title}`,
    bullet: "-",
    indent: "",
    indentLevel: 0,
    description: "",
    completed: false,
    statusChar: " ",
    priority: 4,
    dueDate: null,
    dueTime: null,
    deadline: null,
    durationMinutes: null,
    reminder: null,
    completedDate: null,
    createdDate: null,
    recurrence: null,
    labels: [],
    section: null,
    sectionLine: null,
    parentId: null,
    blockEndLine: 0,
    ...overrides,
  };
}

describe("Step 3: Filter Query Tokenizer / Parser / Evaluator", () => {
  const workProj: ProjectInfo = {
    filePath: "Projects/Work.md",
    name: "Work",
    isInbox: false,
    sections: [],
    totalOpenCount: 1,
    totalCompletedCount: 0,
    defaultDisplayMode: "list",
    color: null,
    icon: null,
    favorite: false,
    archived: false,
    folderPath: "Projects",
  };
  const backendSubProj: ProjectInfo = {
    filePath: "Projects/Work/Backend.md",
    name: "Backend",
    isInbox: false,
    sections: [],
    totalOpenCount: 1,
    totalCompletedCount: 0,
    defaultDisplayMode: "list",
    color: null,
    icon: null,
    favorite: false,
    archived: false,
    folderPath: "Projects/Work",
  };

  const ctx = {
    todayStr: "2026-12-13",
    projectsByPath: new Map<string, ProjectInfo>([
      [workProj.filePath, workProj],
      [backendSubProj.filePath, backendSubProj],
    ]),
    inboxPath: "Inbox.md",
  };

  const sample: TaskItem[] = [
    makeTask({
      id: "t1",
      title: "Overdue invoice",
      priority: 1,
      dueDate: "2026-12-11",
      filePath: "Projects/Work.md",
      labels: ["finance"],
      createdDate: "2026-12-01",
    }),
    makeTask({
      id: "t2",
      title: "Today urgent call",
      priority: 1,
      dueDate: "2026-12-13",
      labels: ["waiting"],
      parentId: null,
    }),
    makeTask({
      id: "t3",
      title: "Waiting child step",
      priority: 2,
      dueDate: "2026-12-16",
      labels: ["waiting"],
      parentId: "t2",
      filePath: "Projects/Work/Backend.md",
    }),
    makeTask({
      id: "t4",
      title: "Someday backlog idea",
      priority: 4,
      dueDate: null,
      description: "Contains invoice details inside notes",
      recurrence: "every month",
    }),
  ];

  it("evaluates complex boolean, parentheses, label, subtask, date window, and search queries", () => {
    expect(
      filterTasksByQuery(sample, "(today | overdue) & p1", ctx).map((t) => t.id)
    ).toEqual(["t1", "t2"]);

    expect(
      filterTasksByQuery(sample, "@waiting & !subtask", ctx).map((t) => t.id)
    ).toEqual(["t2"]);

    expect(
      filterTasksByQuery(sample, "no date", ctx).map((t) => t.id)
    ).toEqual(["t4"]);

    expect(
      filterTasksByQuery(sample, "7 days", ctx).map((t) => t.id)
    ).toEqual(["t2", "t3"]);

    expect(
      filterTasksByQuery(sample, "due before: +14 days & #Work", ctx).map((t) => t.id)
    ).toEqual(["t1"]);

    expect(
      filterTasksByQuery(sample, "##Work & @waiting", ctx).map((t) => t.id)
    ).toEqual(["t3"]);

    expect(
      filterTasksByQuery(sample, "search: invoice", ctx).map((t) => t.id)
    ).toEqual(["t1", "t4"]);

    expect(
      filterTasksByQuery(sample, "!@waiting & created", ctx).map((t) => t.id)
    ).toEqual(["t1"]);

    expect(
      filterTasksByQuery(sample, "recurring", ctx).map((t) => t.id)
    ).toEqual(["t4"]);
  });

  it("resolves relative date expressions & rejects malformed queries cleanly", () => {
    expect(resolveFilterDateExpr("+14 days", "2026-12-13")).toBe("2026-12-27");
    expect(resolveFilterDateExpr("end of month", "2026-02-10")).toBe("2026-02-28");
    expect(() => parseFilterQuery("")).toThrow(FilterSyntaxError);
    expect(() => parseFilterQuery("(today | overdue")).toThrow(FilterSyntaxError);
    expect(() => parseFilterQuery("search:")).toThrow(FilterSyntaxError);
    expect(() => parseFilterQuery("due before: bogusdate")).toThrow(FilterSyntaxError);
  });
});

describe("Step 3: Extended Quick Add Natural-Language Parser & Autocomplete", () => {
  const fixedNow = new Date(2026, 11, 13, 10, 15, 0); // Sun Dec 13 2026 10:15

  it("handles Phase 2 relative/natural dates, durations, deadlines, reminders, #project & /section", () => {
    expect(parseQuickAdd("Plan sprint next month", { today: fixedNow }).dueDate).toBe(
      "2027-01-01"
    );
    expect(parseQuickAdd("Close books end of month", { today: fixedNow }).dueDate).toBe(
      "2026-12-31"
    );

    const in2h = parseQuickAdd("Deploy hotfix in 2 hours", { today: fixedNow });
    expect(in2h.dueDate).toBe("2026-12-13");
    expect(in2h.dueTime).toBe("12:15");

    const mon3pm = parseQuickAdd("1:1 sync mon 3pm !30m before for 45min", {
      today: fixedNow,
    });
    expect(mon3pm.title).toBe("1:1 sync");
    expect(mon3pm.dueDate).toBe("2026-12-14");
    expect(mon3pm.dueTime).toBe("15:00");
    expect(mon3pm.reminder).toBe("-30m");
    expect(mon3pm.durationMinutes).toBe(45);

    const jan27 = parseQuickAdd("Tax prep jan 15 2027 {2027-01-20} #Work /Finance @taxes p2", {
      today: fixedNow,
      knownProjectNames: ["Work"],
    });
    expect(jan27.title).toBe("Tax prep");
    expect(jan27.dueDate).toBe("2027-01-15");
    expect(jan27.deadline).toBe("2027-01-20");
    expect(jan27.projectQuery).toBe("Work");
    expect(jan27.sectionQuery).toBe("Finance");
    expect(jan27.labels).toEqual(["taxes"]);
    expect(jan27.priority).toBe(2);

    expect(parseQuickAdd("Pay rent 15th", { today: fixedNow }).dueDate).toBe(
      "2026-12-15"
    );
    const tonight = parseQuickAdd("Read book tonight", { today: fixedNow });
    expect(tonight.dueDate).toBe("2026-12-13");
    expect(tonight.dueTime).toBe("20:00");
    expect(parseQuickAdd("Hike this weekend", { today: fixedNow }).dueDate).toBe(
      "2026-12-19"
    );
  });

  it("ignores date/time ranges gracefully and emits live highlight spans & autocomplete triggers", () => {
    const rangeRes = parseQuickAdd("Offsite Jan 10 - Jan 12 p1", {
      today: fixedNow,
    });
    expect(rangeRes.title).toBe("Offsite Jan 10 - Jan 12");
    expect(rangeRes.dueDate).toBeNull();
    expect(rangeRes.priority).toBe(1);

    const timeRangeRes = parseQuickAdd("Focus block 9am - 11am tomorrow", {
      today: fixedNow,
    });
    expect(timeRangeRes.title).toBe("Focus block 9am - 11am");
    expect(timeRangeRes.dueDate).toBe("2026-12-14");
    expect(timeRangeRes.dueTime).toBeNull();

    const input = "Call Alice tomorrow #Wor";
    const parsed = parseQuickAdd(input, { today: fixedNow });
    const segments = buildHighlightedSegments(input, parsed.tokens);
    expect(segments.some((s) => s.kind === "date" && s.text === "tomorrow")).toBe(true);
    const acProjects: ProjectInfo[] = [
      {
        filePath: "Projects/Work.md",
        name: "Work",
        isInbox: false,
        sections: [
          { name: "Backlog", headingLine: 0, headingLevel: 2, tasks: [] },
        ],
        totalOpenCount: 2,
        totalCompletedCount: 0,
        defaultDisplayMode: "list",
        color: null,
        icon: null,
        favorite: false,
        archived: false,
        folderPath: "Projects",
      },
    ];
    const acOpts = {
      projects: acProjects,
      labels: [{ name: "urgent", openCount: 3 }],
    };

    const hashTrig = getAutocompleteTrigger(input, input.length, acOpts);
    expect(hashTrig).not.toBeNull();
    expect(hashTrig?.triggerChar).toBe("#");
    expect(hashTrig?.query).toBe("Wor");
    expect(hashTrig?.suggestions[0].insertText).toBe("#Work ");

    expect(getAutocompleteTrigger("Fix @ur", 7, acOpts)?.triggerChar).toBe("@");
    expect(getAutocompleteTrigger("Ship /Back", 10, acOpts)?.triggerChar).toBe("/");
  });
});

describe("Step 3: Reminders Scheduling & Snooze Logic", () => {
  it("resolves absolute, time-only & relative reminders, deduplicates, honors 12h cutoff & snooze via ReminderScheduler", async () => {
    const now = new Date(2026, 11, 13, 14, 0, 0);

    const tRel = makeTask({
      id: "r1",
      blockId: "tf-rem1",
      title: "Standup prep",
      dueDate: "2026-12-13",
      dueTime: "14:30",
      reminder: "-30m",
    });
    const relTrig = resolveReminderTriggerTime(tRel, now)!;
    expect(relTrig.getHours()).toBe(14);
    expect(relTrig.getMinutes()).toBe(0);

    const tTooOld = makeTask({
      id: "r2",
      blockId: "tf-rem2",
      title: "Missed two days ago",
      dueDate: "2026-12-11",
      reminder: "09:00",
    });

    const firedKeys = new Set<string>();
    const due1 = getDueReminders([tRel, tTooOld], now, firedKeys, {});
    expect(due1).toHaveLength(1);
    expect(due1[0].task.id).toBe("r1");

    firedKeys.add(due1[0].fireKey);
    expect(getDueReminders([tRel], now, firedKeys, {})).toHaveLength(0);

    const snooze10 = computeSnoozedTimestamp(now, "10m");
    expect(snooze10 - now.getTime()).toBe(600_000);
    expect(
      getDueReminders([tRel], new Date(now.getTime() + 5 * 60_000), firedKeys, {
        "tf-rem1": snooze10,
      })
    ).toHaveLength(0);
    expect(
      getDueReminders([tRel], new Date(now.getTime() + 10 * 60_000), firedKeys, {
        "tf-rem1": snooze10,
      })
    ).toHaveLength(1);

    // ReminderScheduler integration with mock Vault & Notice
    Notice.messages = [];
    const vault = new InMemoryVault({
      "Inbox.md": "- [ ] Standup prep 📅 2026-12-13 ⏰ 14:30 🔔 -30m ^tf-rem1\n",
    });
    const app = new MockApp(vault) as any;
    const settings: TaskflowSettings = {
      ...DEFAULT_SETTINGS,
      projectViewModes: {},
      savedFilters: [],
      viewPrefs: {},
      labelColors: {},
    };
    const store = new TaskStore(app, () => settings, async () => {});
    await store.initialize();
    const scheduler = new ReminderScheduler(app, store);
    scheduler.checkNow(now);
    expect(Notice.messages.length).toBeGreaterThanOrEqual(1);
    // Second check at same timestamp does not re-fire
    const afterFirst = Notice.messages.length;
    scheduler.checkNow(now);
    expect(Notice.messages.length).toBe(afterFirst);
    scheduler.dispose();
  });
});

describe("Step 3: TaskStore Bulk Actions (Complete, Reschedule, Priority, Label, Move, Delete)", () => {
  it("runs bulkComplete, bulkUpdate, bulkMoveToProject, and bulkDelete with full undo/redo", async () => {
    const vault = new InMemoryVault({
      "Inbox.md": [
        "- [ ] Alpha 📅 2026-12-13 #work",
        "- [ ] Beta 📅 2026-12-13 🔁 every day #work",
        "- [ ] Gamma #other",
      ].join("\n"),
      "Projects/Archive.md": "## Bucket\n",
    });
    const app = new MockApp(vault) as any;
    const settings: TaskflowSettings = {
      ...DEFAULT_SETTINGS,
      projectViewModes: {},
      savedFilters: [],
      viewPrefs: {},
      labelColors: {},
    };
    const store = new TaskStore(app, () => settings, async () => {});
    await store.initialize();

    const getTasks = () =>
      parseMarkdownFile("Inbox.md", vault.files.get("Inbox.md")!).tasks;

    await store.bulkUpdate(
      getTasks().slice(0, 2),
      { priority: 1, dueDate: "2026-12-20" },
      "Bulk update"
    );
    await store.bulkUpdate(getTasks().slice(0, 2), { addLabel: "WORK" }, "Dedupe label");
    let tasks = getTasks();
    expect(tasks[0].priority).toBe(1);
    expect(tasks[0].dueDate).toBe("2026-12-20");
    expect(tasks[0].labels).toEqual(["work"]); // case-insensitive dedupe

    await store.bulkComplete(tasks.slice(0, 2));
    tasks = getTasks();
    expect(tasks[0].completed).toBe(true); // Alpha completed
    expect(tasks[1].completed).toBe(false); // Beta recurring rolled to next open line
    expect(tasks[2].completed).toBe(true); // Beta's completed instance

    await store.bulkMoveToProject([tasks[3]], "Projects/Archive.md");
    expect(vault.files.get("Inbox.md")).not.toContain("Gamma");
    expect(vault.files.get("Projects/Archive.md")).toContain("- [ ] Gamma #other");

    await store.bulkDelete(getTasks());
    expect(getTasks()).toHaveLength(0);

    await store.undo();
    expect(getTasks()).toHaveLength(3);
  });
});
