import { describe, it, expect, beforeAll } from "vitest";
import {
  addSubtaskToContent,
  deleteTaskInContent,
  duplicateTaskInContent,
  ensureTaskBlockIdInContent,
  moveTaskToSectionInContent,
  parseMarkdownFile,
  reorderTaskInContent,
  serializeTaskLine,
  toggleTaskInContent,
  updateTaskInContent,
} from "../src/core/markdownParser";
import { advanceRecurrence, computeNextDueDate } from "../src/core/recurrence";
import { addDays } from "../src/core/dateUtils";
import { TaskStore } from "../src/store/taskStore";
import { DEFAULT_SETTINGS, TaskflowSettings } from "../src/types";
import { App as MockApp, InMemoryVault } from "./__mocks__/obsidian";

beforeAll(() => {
  if (typeof (globalThis as any).window === "undefined") {
    (globalThis as any).window = globalThis;
  }
});

function makeStore(initialFiles: Record<string, string>) {
  const vault = new InMemoryVault(initialFiles);
  const app = new MockApp(vault) as any;
  const settings: TaskflowSettings = {
    ...DEFAULT_SETTINGS,
    projectViewModes: {},
    savedFilters: [],
    viewPrefs: {},
    labelColors: {},
  };
  const store = new TaskStore(
    app,
    () => settings,
    async () => {}
  );
  return { vault, app, store, settings };
}

describe("Step 2: Markdown Safety Audit", () => {
  it("parse(serialize(task)) is exact identity across metadata combos and unknown trailing text", () => {
    const cases = [
      "- [ ] Simple task",
      "- [ ] Full combo [[Wiki]] (ref: ABC-9) 🛫 2026-12-01 [owner:: alice] #work #backend/api 🔺 ⏱ 1h30m 🔁 every 2 weeks on mon, wed when done until 2027-06-30 📅 2026-12-20 ⏰ 14:30 🎯 2026-12-24 🔔 -30m ➕ 2026-12-10 ^tf-a1b2c3",
      "- [x] Finished task [ticket:: 42] #qa ⏫ ⏱ 45m 🔁 every weekday for 3 times 📅 2026-12-13 ⏰ 09:00 🎯 2026-12-15 🔔 2026-12-13 08:30 ➕ 2026-12-01 ✅ 2026-12-13 ^tf-z9y8x7",
      "* [ ] Bulleted with 3rd weekday rule #ops 🔼 🔁 every 3rd friday 📅 2026-12-18 🔔 -2h",
      "- [ ] Recurrence followed immediately by unknown text 🔁 every day (office note)",
      "- [ ] Recurrence followed immediately by unknown Obsidian emoji 🔁 every week 🛫 2026-12-05",
    ];

    for (const raw of cases) {
      const parsed1 = parseMarkdownFile("Test.md", raw).tasks[0];
      expect(parsed1).toBeTruthy();

      const serialized = serializeTaskLine({
        indent: parsed1.indent,
        bullet: parsed1.bullet,
        completed: parsed1.completed,
        statusChar: parsed1.statusChar,
        title: parsed1.title,
        priority: parsed1.priority,
        dueDate: parsed1.dueDate,
        dueTime: parsed1.dueTime,
        deadline: parsed1.deadline,
        durationMinutes: parsed1.durationMinutes,
        reminder: parsed1.reminder,
        completedDate: parsed1.completedDate,
        createdDate: parsed1.createdDate,
        recurrence: parsed1.recurrence,
        labels: parsed1.labels,
        blockId: parsed1.blockId,
      });

      const parsed2 = parseMarkdownFile("Test.md", serialized).tasks[0];
      expect(parsed2.title).toBe(parsed1.title);
      expect(parsed2.completed).toBe(parsed1.completed);
      expect(parsed2.priority).toBe(parsed1.priority);
      expect(parsed2.dueDate).toBe(parsed1.dueDate);
      expect(parsed2.dueTime).toBe(parsed1.dueTime);
      expect(parsed2.deadline).toBe(parsed1.deadline);
      expect(parsed2.durationMinutes).toBe(parsed1.durationMinutes);
      expect(parsed2.reminder).toBe(parsed1.reminder);
      expect(parsed2.completedDate).toBe(parsed1.completedDate);
      expect(parsed2.createdDate).toBe(parsed1.createdDate);
      expect(parsed2.recurrence).toBe(parsed1.recurrence);
      expect(parsed2.labels).toEqual(parsed1.labels);
      expect(parsed2.blockId).toBe(parsed1.blockId);
    }
  });

  it("preserves unknown trailing text when updating recurrence or ensuring blockId", () => {
    const md =
      "- [ ] Pay vendor 🔁 every month 🛫 2026-12-01 📅 2026-12-20 ⏱ 15m 🎯 2026-12-25 🔔 -1h ➕ 2026-12-01";
    const parsed = parseMarkdownFile("Pay.md", md).tasks[0];
    expect(parsed.recurrence).toBe("every month");
    expect(parsed.title).toContain("🛫 2026-12-01");

    const withId = ensureTaskBlockIdInContent(md, 0, "tf-keep01");
    expect(withId.blockId).toBe("tf-keep01");
    const reparsed = parseMarkdownFile("Pay.md", withId.content).tasks[0];
    expect(reparsed.deadline).toBe("2026-12-25");
    expect(reparsed.durationMinutes).toBe(15);
    expect(reparsed.reminder).toBe("-1h");
    expect(reparsed.createdDate).toBe("2026-12-01");
    expect(reparsed.blockId).toBe("tf-keep01");
  });

  it("round-trips multi-line description including blank middle lines without silent truncation", () => {
    const md = "- [ ] Draft proposal\n  First paragraph";
    const updated = updateTaskInContent(md, 0, {
      description: "Line one\n\nLine two",
    });
    const parsed = parseMarkdownFile("Note.md", updated).tasks[0];
    expect(parsed.description).toContain("Line one");
    expect(parsed.description).toContain("Line two");
  });

  it("handles updateTaskInContent description edits when description contains an indented code fence", () => {
    const md = [
      "- [ ] Debug API",
      "  ```json",
      '  {"ok": true}',
      "  ```",
      "- [ ] Next unrelated task",
    ].join("\n");

    const updated = updateTaskInContent(md, 0, {
      description: "Plain updated description",
    });
    expect(updated).toBe(
      "- [ ] Debug API\n  Plain updated description\n- [ ] Next unrelated task"
    );
  });

  it("CRLF, tabs, nested subtasks, and fenced code blocks mutate with zero unrelated diffs", () => {
    const md = [
      "# Header",
      "",
      "Prose before.",
      "",
      "## Work",
      "- [ ] Parent task 📅 2026-12-20",
      "\tDescription line",
      "\t- [ ] Child task",
      "\t\t- [ ] Grandchild task",
      "- [ ] Untouched sibling",
      "",
      "```md",
      "- [ ] Inside backtick fence",
      "```",
      "~~~",
      "- [ ] Inside tilde fence",
      "~~~",
      "",
      "Prose after.",
    ].join("\r\n");

    const edited = updateTaskInContent(md, 5, { priority: 1 });
    expect(edited.includes("\n") && !edited.includes("\r\n")).toBe(false);
    const diffLines = edited.split("\r\n");
    const origLines = md.split("\r\n");
    expect(diffLines.length).toBe(origLines.length);
    for (let i = 0; i < origLines.length; i++) {
      if (i === 5) {
        expect(diffLines[i]).toBe("- [ ] Parent task 🔺 📅 2026-12-20");
      } else {
        expect(diffLines[i]).toBe(origLines[i]);
      }
    }

    const completed = toggleTaskInContent(md, 5, "2026-12-13");
    const parsed = parseMarkdownFile("CRLF.md", completed);
    expect(parsed.tasks).toHaveLength(4); // fenced tasks stay ignored
    expect(completed.split("\r\n")[7]).toBe("\t- [ ] Child task");
  });

  it("reorderTaskInContent with mixed space parent and tab-indented child preserves child indent and bullet", () => {
    const md = [
      "    - [ ] Deep source",
      "\t\t\t- [ ] Tabbed child",
      "- [ ] Root target",
    ].join("\n");

    const reordered = reorderTaskInContent(md, 0, 2, "after");
    const lines = reordered.split("\n");
    expect(lines[1]).toBe("- [ ] Deep source");
    expect(lines[2]).toMatch(/^\s+- \[ \] Tabbed child$/);
    const parsed = parseMarkdownFile("Mixed.md", reordered);
    expect(parsed.tasks[2].parentId).toBe(parsed.tasks[1].id);
  });

  it("moveTaskToSectionInContent normalizes indented task to root inside target section", () => {
    const md = [
      "## A",
      "- [ ] Old parent",
      "  - [ ] Promoted child",
      "    Child desc",
      "## B",
      "- [ ] Existing in B",
    ].join("\n");

    const moved = moveTaskToSectionInContent(md, 2, "B");
    const parsed = parseMarkdownFile("Sec.md", moved);
    const bSec = parsed.sections.find((s) => s.name === "B")!;
    expect(bSec.tasks.map((t) => ({ title: t.title, parentId: t.parentId }))).toEqual([
      { title: "Existing in B", parentId: null },
      { title: "Promoted child", parentId: null },
    ]);
    expect(bSec.tasks[1].description).toBe("Child desc");
  });

  it("merely opening or indexing notes via TaskStore never writes to vault", async () => {
    const { vault, store } = makeStore({
      "Inbox.md": "- [ ] Task one 📅 2026-12-14\n",
      "Projects/Work.md": "---\ntaskflow-color: '#dc4c3e'\n---\n- [ ] Task two\n",
      "Notes/Random.md": "Just prose, no tasks.\n",
    });

    await store.initialize();
    const file = vault.tfiles.get("Inbox.md")!;
    await store.handleFileCreatedOrModified(file);

    expect(vault.writeCalls).toEqual([]);
    expect(store.getSnapshot().tasks).toHaveLength(2);
    expect(vault.files.get("Inbox.md")).toBe("- [ ] Task one 📅 2026-12-14\n");
    expect(vault.files.get("Notes/Random.md")).toBe("Just prose, no tasks.\n");
  });

  it("TaskStore full lifecycle: complete, uncomplete, edit, move sections/projects, duplicate, delete, undo & redo restore exact bytes", async () => {
    const initialInbox = [
      "## Focus",
      "- [ ] Ship v1 📅 2026-12-20 ⏱ 30m 🎯 2026-12-25",
      "  Important summary",
      "  - [ ] Write docs",
      "- [ ] Unchanged task",
    ].join("\r\n");

    const { vault, store } = makeStore({
      "Inbox.md": initialInbox,
      "Projects/Backend.md": "## API\r\n- [ ] Existing API task\r\n",
    });
    await store.initialize();

    const getShipTask = () =>
      parseMarkdownFile("Inbox.md", vault.files.get("Inbox.md")!).tasks.find(
        (t) => t.title === "Ship v1"
      )!;

    // 1. Add stable blockId lazily
    const shipBefore = getShipTask();
    expect(shipBefore.blockId).toBeNull();
    const id = await store.ensureBlockId(shipBefore);
    expect(id).toMatch(/^tf-[a-z0-9]+$/);
    const withIdContent = vault.files.get("Inbox.md")!;
    expect(withIdContent).toContain("🎯 2026-12-25");
    expect(withIdContent).toContain("⏱ 30m");

    // 2. Move across files -> blockId, description & subtask travel with parent
    await store.moveTaskToFile(getShipTask(), "Projects/Backend.md", "API");
    expect(vault.files.get("Inbox.md")).toBe("## Focus\r\n- [ ] Unchanged task");
    const backendAfterMove = vault.files.get("Projects/Backend.md")!;
    expect(backendAfterMove).toContain(`^${id}`);
    expect(backendAfterMove).toContain("  Important summary");
    expect(backendAfterMove).toContain("  - [ ] Write docs");
    expect(backendAfterMove.includes("\r\n")).toBe(true);

    // 3. Undo move -> restores exact text in BOTH files
    const undoneMove = await store.undo();
    expect(undoneMove).toBe(true);
    expect(vault.files.get("Inbox.md")).toBe(withIdContent);
    expect(vault.files.get("Projects/Backend.md")).toBe(
      "## API\r\n- [ ] Existing API task\r\n"
    );

    // 4. Redo move -> moves cleanly again
    const redoneMove = await store.redo();
    expect(redoneMove).toBe(true);
    expect(vault.files.get("Projects/Backend.md")).toBe(backendAfterMove);

    // 5. Rename project -> stable ID survives rename
    const movedBack = parseMarkdownFile(
      "Projects/Backend.md",
      vault.files.get("Projects/Backend.md")!
    ).tasks.find((t) => t.title === "Ship v1")!;
    expect(movedBack.blockId).toBe(id);

    const newPath = await store.renameProject("Projects/Backend.md", "Platform");
    expect(newPath).toBe("Projects/Platform.md");
    const platformTask = parseMarkdownFile(
      "Projects/Platform.md",
      vault.files.get("Projects/Platform.md")!
    ).tasks.find((t) => t.title === "Ship v1")!;
    expect(platformTask.blockId).toBe(id);

    // 6. Duplicate task -> never duplicates blockId
    await store.duplicateTask(platformTask);
    const afterDup = parseMarkdownFile(
      "Projects/Platform.md",
      vault.files.get("Projects/Platform.md")!
    );
    const ships = afterDup.tasks.filter((t) => t.title === "Ship v1");
    expect(ships).toHaveLength(2);
    expect(ships.filter((s) => s.blockId === id)).toHaveLength(1);
    expect(ships.some((s) => s.blockId === null)).toBe(true);

    // 7. Duplicate project -> strips ^tf- blockIds from copied file so IDs stay unique vault-wide
    const copiedProj = await store.duplicateProject("Projects/Platform.md");
    expect(copiedProj).not.toBeNull();
    const copyContent = vault.files.get(copiedProj!.filePath)!;
    expect(copyContent).not.toContain(`^${id}`);

    // 8. Complete, uncomplete, delete task -> undo restores parent + desc + subtask
    await store.toggleTask(ships[0]);
    const completedShip = parseMarkdownFile(
      "Projects/Platform.md",
      vault.files.get("Projects/Platform.md")!
    ).tasks.find((t) => t.blockId === id)!;
    expect(completedShip.completed).toBe(true);
    await store.toggleTask(completedShip);
    const reopenedShip = parseMarkdownFile(
      "Projects/Platform.md",
      vault.files.get("Projects/Platform.md")!
    ).tasks.find((t) => t.blockId === id)!;
    expect(reopenedShip.completed).toBe(false);
    expect(reopenedShip.completedDate).toBeNull();

    const beforeDelete = vault.files.get("Projects/Platform.md")!;
    await store.deleteTask(reopenedShip);
    expect(vault.files.get("Projects/Platform.md")).not.toContain(`^${id}`);
    await store.undo();
    expect(vault.files.get("Projects/Platform.md")).toBe(beforeDelete);
  });

  it("bulkMoveToProject keeps parent-child hierarchy intact when both parent and subtask are selected", async () => {
    const { vault, store } = makeStore({
      "Inbox.md": "- [ ] Parent\n  - [ ] Child\n",
      "Projects/Target.md": "## Backlog\n",
    });
    await store.initialize();
    const tasks = parseMarkdownFile("Inbox.md", vault.files.get("Inbox.md")!).tasks;
    await store.bulkMoveToProject(tasks, "Projects/Target.md");

    const moved = parseMarkdownFile(
      "Projects/Target.md",
      vault.files.get("Projects/Target.md")!
    ).tasks;
    expect(moved).toHaveLength(2);
    expect(moved[0].title).toBe("Parent");
    expect(moved[1].title).toBe("Child");
    expect(moved[1].parentId).toBe(moved[0].id);
  });

  it("recurrence handles month-end rollover, leap years, DST boundaries, every! vs fixed, weekday lists & end conditions", () => {
    // Month-end rollover
    expect(computeNextDueDate("every month", "2026-01-31")).toBe("2026-02-28");
    expect(computeNextDueDate("every month", "2024-01-31")).toBe("2024-02-29");
    expect(computeNextDueDate("every last day", "2026-01-31")).toBe("2026-02-28");
    expect(computeNextDueDate("every last day", "2026-02-28")).toBe("2026-03-31");
    expect(computeNextDueDate("every last day", "2026-03-31")).toBe("2026-04-30");

    // Leap years
    expect(computeNextDueDate("every year", "2024-02-29")).toBe("2025-02-28");
    expect(computeNextDueDate("every 4 years", "2024-02-29")).toBe("2028-02-29");
    expect(computeNextDueDate("every feb 29", "2024-02-29")).toBe("2025-02-28");
    expect(computeNextDueDate("every feb 29", "2027-02-28")).toBe("2028-02-29");

    // DST boundary calendar arithmetic (spring-forward / fall-back weekends)
    expect(addDays("2026-03-07", 2)).toBe("2026-03-09");
    expect(computeNextDueDate("every week", "2026-03-07")).toBe("2026-03-14");
    expect(computeNextDueDate("every week", "2026-10-31")).toBe("2026-11-07");

    // every! (from completion) vs fixed schedule
    expect(computeNextDueDate("every! 3 days", "2026-12-01", "2026-12-10")).toBe(
      "2026-12-13"
    );
    expect(computeNextDueDate("every 3 days", "2026-12-01", "2026-12-10")).toBe(
      "2026-12-04"
    );

    // Weekday lists
    expect(computeNextDueDate("every 2 weeks on mon, wed", "2026-12-14")).toBe(
      "2026-12-16"
    );
    expect(computeNextDueDate("every 2 weeks on mon, wed", "2026-12-16")).toBe(
      "2026-12-28"
    );

    // End conditions (both orders)
    expect(
      advanceRecurrence("every day until 2026-12-14", "2026-12-14", "2026-12-14")
    ).toEqual({ nextDueDate: null, nextRule: null });

    expect(
      advanceRecurrence("every day for 2 times", "2026-12-13", "2026-12-13")
    ).toEqual({ nextDueDate: "2026-12-14", nextRule: "every day for 1 time" });

    expect(
      advanceRecurrence("every day for 1 time", "2026-12-14", "2026-12-14")
    ).toEqual({ nextDueDate: null, nextRule: null });

    expect(
      advanceRecurrence(
        "every day until 2026-12-31 for 3 times",
        "2026-12-13",
        "2026-12-13"
      )
    ).toEqual({
      nextDueDate: "2026-12-14",
      nextRule: "every day until 2026-12-31 for 2 times",
    });
  });

  it("conflict safety: re-parses and retries on shifted or concurrently modified files without corrupting notes", async () => {
    const initial = "- [ ] Unrelated top line\n- [ ] Task A 📅 2026-12-14\n- [ ] Task B\n";
    const { vault, store } = makeStore({ "Inbox.md": initial });
    await store.initialize();

    const staleTaskA = store.getSnapshot().tasks.find((t) => t.title === "Task A")!;

    // Scenario 1: File changed externally on disk BEFORE vault.process executes
    vault.onBeforeProcess = (_path, curr) => {
      return "- [ ] Inserted externally 1\n- [ ] Inserted externally 2\n" + curr;
    };

    await store.updateTask(staleTaskA, { priority: 1 });
    vault.onBeforeProcess = null;

    const afterExternalShift = vault.files.get("Inbox.md")!;
    expect(afterExternalShift).toContain("- [ ] Inserted externally 1");
    expect(afterExternalShift).toContain("- [ ] Task A 🔺 📅 2026-12-14");
    expect(afterExternalShift).toContain("- [ ] Task B");

    // Scenario 2: File changed concurrently DURING vault.process (retries fn with new content)
    const freshTaskB = parseMarkdownFile("Inbox.md", afterExternalShift).tasks.find(
      (t) => t.title === "Task B"
    )!;
    vault.simulateConcurrentRetryOnceForPath = (_p, _pass, curr) => {
      return `- [ ] Concurrent line\n${curr}`;
    };

    await store.toggleTask(freshTaskB);
    vault.simulateConcurrentRetryOnceForPath = null;

    const afterRetry = vault.files.get("Inbox.md")!;
    expect(afterRetry).toContain("- [ ] Concurrent line");
    expect(afterRetry).toContain("- [x] Task B ✅");
    expect(afterRetry).toContain("- [ ] Task A 🔺 📅 2026-12-14");
  });
});
