export const Platform = {
  isDesktopApp: true,
  isMobileApp: false,
  isMobile: false,
};

export function normalizePath(p: string): string {
  return p
    .replace(/\\/g, "/")
    .replace(/\/+/g, "/")
    .replace(/^\/+|\/+$/g, "");
}

export class Notice {
  static messages: string[] = [];
  message: string;
  constructor(message: string) {
    this.message = message;
    Notice.messages.push(message);
  }
}

export class TAbstractFile {
  path = "";
  name = "";
  parent: TFolder | null = null;
  vault: any = null;
}

export class TFolder extends TAbstractFile {
  children: TAbstractFile[] = [];
  isRoot(): boolean {
    return this.path === "/";
  }
}

export class TFile extends TAbstractFile {
  basename = "";
  extension = "md";
  stat = { ctime: 0, mtime: 0, size: 0 };
  vault: any = null;
}

export class Modal {
  app: App;
  contentEl: any = { empty() {}, addClass() {}, createDiv() {}, createEl() {} };
  modalEl: any = { addClass() {} };
  constructor(app: App) {
    this.app = app;
  }
  open(): void {}
  close(): void {}
}

export class PluginSettingTab {
  app: App;
  plugin: any;
  containerEl: any = { empty() {} };
  constructor(app: App, plugin: any) {
    this.app = app;
    this.plugin = plugin;
  }
}

export class Plugin {
  app!: App;
}

export class ItemView {}
export class MarkdownView {}

export class Setting {
  constructor(_containerEl: any) {}
  setName() {
    return this;
  }
  setDesc() {
    return this;
  }
  setHeading() {
    return this;
  }
  addText() {
    return this;
  }
  addDropdown() {
    return this;
  }
  addToggle() {
    return this;
  }
}

export class InMemoryVault {
  files = new Map<string, string>();
  tfiles = new Map<string, TFile>();
  folders = new Map<string, TFolder>();
  readCount = 0;
  writeCalls: string[] = [];
  onBeforeProcess: ((path: string, currentContent: string) => string | void) | null = null;
  simulateConcurrentRetryOnceForPath: ((path: string, pass: number, current: string) => string | null) | null = null;

  constructor(initialFiles: Record<string, string> = {}) {
    const root = new TFolder();
    root.path = "/";
    root.name = "";
    this.folders.set("/", root);

    for (const [rawPath, content] of Object.entries(initialFiles)) {
      this.seedFile(rawPath, content);
    }
  }

  private ensureParentFolders(filePath: string): TFolder {
    const norm = normalizePath(filePath);
    const parts = norm.split("/");
    let curr = this.folders.get("/")!;
    let acc = "";
    for (let i = 0; i < parts.length - 1; i++) {
      acc = acc ? `${acc}/${parts[i]}` : parts[i];
      let folder = this.folders.get(acc);
      if (!folder) {
        folder = new TFolder();
        folder.path = acc;
        folder.name = parts[i];
        folder.parent = curr;
        folder.vault = this;
        curr.children.push(folder);
        this.folders.set(acc, folder);
      }
      curr = folder;
    }
    return curr;
  }

  seedFile(rawPath: string, content: string): TFile {
    const norm = normalizePath(rawPath);
    const parent = this.ensureParentFolders(norm);
    const file = new TFile();
    file.path = norm;
    file.name = norm.split("/").pop() ?? norm;
    file.basename = file.name.replace(/\.[^.]+$/, "");
    file.extension = file.name.includes(".") ? file.name.split(".").pop()! : "";
    file.parent = parent;
    file.vault = this;
    file.stat = { ctime: 0, mtime: Date.now(), size: content.length };
    parent.children.push(file);
    this.tfiles.set(norm, file);
    this.files.set(norm, content);
    return file;
  }

  getName(): string {
    return "TestVault";
  }

  getMarkdownFiles(): TFile[] {
    return Array.from(this.tfiles.values()).filter((f) => f.extension === "md");
  }

  getAbstractFileByPath(p: string): TAbstractFile | null {
    const norm = normalizePath(p);
    return this.tfiles.get(norm) ?? this.folders.get(norm) ?? null;
  }

  async cachedRead(file: TFile): Promise<string> {
    this.readCount++;
    return this.files.get(file.path) ?? "";
  }

  async read(file: TFile): Promise<string> {
    this.readCount++;
    return this.files.get(file.path) ?? "";
  }

  async create(p: string, content: string): Promise<TFile> {
    this.writeCalls.push(`create:${normalizePath(p)}`);
    return this.seedFile(p, content);
  }

  async createFolder(p: string): Promise<void> {
    this.writeCalls.push(`createFolder:${normalizePath(p)}`);
    this.ensureParentFolders(`${normalizePath(p)}/placeholder.md`);
  }

  async process(file: TFile, fn: (data: string) => string): Promise<string> {
    this.writeCalls.push(`process:${file.path}`);
    let current = this.files.get(file.path) ?? "";
    if (this.onBeforeProcess) {
      const injected = this.onBeforeProcess(file.path, current);
      if (typeof injected === "string") {
        current = injected;
        this.files.set(file.path, current);
      }
    }
    let next = fn(current);
    if (this.simulateConcurrentRetryOnceForPath) {
      const raceContent = this.simulateConcurrentRetryOnceForPath(file.path, 1, current);
      if (typeof raceContent === "string") {
        this.files.set(file.path, raceContent);
        next = fn(raceContent);
      }
    }
    this.files.set(file.path, next);
    return next;
  }

  async modify(file: TFile, data: string): Promise<void> {
    this.writeCalls.push(`modify:${file.path}`);
    this.files.set(file.path, data);
  }

  async trash(file: TAbstractFile, _system?: boolean): Promise<void> {
    this.writeCalls.push(`trash:${file.path}`);
    this.files.delete(file.path);
    this.tfiles.delete(file.path);
  }

  on() {
    return {};
  }
}

export class App {
  vault: InMemoryVault;
  fileManager: {
    renameFile: (file: TFile, newPath: string) => Promise<void>;
    trashFile: (file: TAbstractFile) => Promise<boolean>;
  };
  workspace = {
    onLayoutReady: (cb: () => void) => cb(),
    getLeaf: () => ({ openFile: async () => {}, view: null }),
  };

  constructor(vault: InMemoryVault) {
    this.vault = vault;
    this.fileManager = {
      renameFile: async (file: TFile, newPath: string) => {
        const normNew = normalizePath(newPath);
        const content = vault.files.get(file.path) ?? "";
        vault.files.delete(file.path);
        vault.tfiles.delete(file.path);
        const oldPath = file.path;
        vault.writeCalls.push(`rename:${oldPath}->${normNew}`);
        const newFile = vault.seedFile(normNew, content);
        file.path = newFile.path;
        file.name = newFile.name;
        file.basename = newFile.basename;
        file.parent = newFile.parent;
        vault.tfiles.set(normNew, file);
      },
      trashFile: async (file: TAbstractFile) => {
        await vault.trash(file, true);
        return true;
      },
    };
  }
}
