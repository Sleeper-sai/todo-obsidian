import { describe, it, expect, beforeAll } from "vitest";
import { filterTasksByQuery } from "../src/core/filterQuery";
import { groupTasksList, sortTasksList } from "../src/core/sortAndGroup";
import { TaskStore } from "../src/store/taskStore";
import { DEFAULT_SETTINGS, ProjectInfo, TaskflowSettings } from "../src/types";
import { App as MockApp, InMemoryVault } from "./__mocks__/obsidian";

beforeAll(() => {
  if (typeof (globalThis as any).window === "undefined") {
    (globalThis as any).window = globalThis;
  }
});

describe("Step 5: 10,000-Task / 300-File Performance Benchmark", () => {
  it("benchmarks initial index (<3s), single-file incremental update (<50ms), and filter/view-switch (<100ms)", async () => {
    const fileCount = 300;
    const tasksPerFile = 34; // 300 * 34 = 10,200 tasks (> 10,000)
    const files: Record<string, string> = {};

    for (let f = 0; f < fileCount; f++) {
      const path =
        f === 0
          ? "Inbox.md"
          : `Projects/Group${f % 10}/Project_${f}.md`;
      const lines = ["---", "taskflow-view: list", "---", "## Tasks"];
      for (let i = 0; i < tasksPerFile; i++) {
        const day = String(((f + i) % 28) + 1).padStart(2, "0");
        const prio = i % 5 === 0 ? " 🔺" : i % 3 === 0 ? " ⏫" : "";
        const done = i % 7 === 0 ? "- [x]" : "- [ ]";
        const comp = i % 7 === 0 ? " ✅ 2026-12-10" : "";
        const label = i % 2 === 0 ? " #work" : " #ops";
        lines.push(`${done} Synthetic task ${f}-${i}${label}${prio} 📅 2026-12-${day}${comp}`);
      }
      files[path] = lines.join("\n");
    }

    const vault = new InMemoryVault(files);
    const app = new MockApp(vault) as any;
    const settings: TaskflowSettings = {
      ...DEFAULT_SETTINGS,
      projectViewModes: {},
      savedFilters: [],
      viewPrefs: {},
      labelColors: {},
    };
    const store = new TaskStore(app, () => settings, async () => {});

    // 1. Initial index time
    const tInit0 = performance.now();
    await store.initialize();
    const initialIndexMs = performance.now() - tInit0;

    const snap1 = store.getSnapshot();
    expect(snap1.tasks.length).toBeGreaterThanOrEqual(10_000);
    expect(snap1.projects.length).toBe(fileCount - 1);

    // 2. Single-file incremental update time (modify 1 of 300 files + parse + snapshot rebuild)
    const targetFile = vault.tfiles.get("Projects/Group1/Project_1.md")!;
    const updatedContent =
      (vault.files.get(targetFile.path) ?? "") +
      "\n- [ ] Newly added urgent task #work 🔺 📅 2026-12-13\n";
    vault.files.set(targetFile.path, updatedContent);

    const tInc0 = performance.now();
    await store.handleFileCreatedOrModified(targetFile as any);
    // Force immediate snapshot rebuild as happens once debounce fires
    (store as any).rebuildSnapshot(true);
    const incrementalUpdateMs = performance.now() - tInc0;

    // 3. Filter evaluation + view-switch sorting/grouping time across all 10k+ tasks
    const snap2 = store.getSnapshot();
    const projectsByPath = new Map<string, ProjectInfo>();
    const projectNameMap = new Map<string, string>();
    if (snap2.inboxProject) {
      projectsByPath.set(snap2.inboxProject.filePath, snap2.inboxProject);
      projectNameMap.set(snap2.inboxProject.filePath, "Inbox");
    }
    for (const p of snap2.projects) {
      projectsByPath.set(p.filePath, p);
      projectNameMap.set(p.filePath, p.name);
    }

    const tFilter0 = performance.now();
    const filtered = filterTasksByQuery(
      snap2.tasks,
      "(today | overdue | 7 days) & p1 & @work",
      {
        todayStr: "2026-12-13",
        projectsByPath,
        inboxPath: "Inbox.md",
      }
    );
    const filterEvalMs = performance.now() - tFilter0;
    expect(filtered.length).toBeGreaterThan(0);

    const tSwitch0 = performance.now();
    const viewFiltered = snap2.tasks.filter(
      (t) => !t.completed && t.dueDate !== null && t.dueDate <= "2026-12-20"
    );
    const sorted = sortTasksList(viewFiltered, "date", "asc", projectNameMap);
    const grouped = groupTasksList(sorted, "priority", "2026-12-13", projectNameMap);
    const viewSwitchMs = performance.now() - tSwitch0;

    // Emit structured timings so benchmark output is captured cleanly
    console.info(
      `BENCHMARK_RESULTS ${JSON.stringify({
        totalTasks: snap2.tasks.length,
        totalFiles: fileCount,
        initialIndexMs: Math.round(initialIndexMs * 100) / 100,
        incrementalUpdateMs: Math.round(incrementalUpdateMs * 100) / 100,
        filterEvalMs: Math.round(filterEvalMs * 100) / 100,
        viewSwitchMs: Math.round(viewSwitchMs * 100) / 100,
        filteredCount: filtered.length,
        groupedBuckets: grouped.length,
      })}`
    );

    expect(initialIndexMs).toBeLessThan(3000);
    expect(incrementalUpdateMs).toBeLessThan(50);
    expect(filterEvalMs).toBeLessThan(100);
    expect(viewSwitchMs).toBeLessThan(100);

    store.dispose();
  });
});
