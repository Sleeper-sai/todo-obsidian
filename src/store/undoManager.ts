export interface FilePatchSnapshot {
  filePath: string;
  before: string;
  after: string;
}

export interface UndoEntry {
  id: string;
  label: string;
  patches: FilePatchSnapshot[];
}

export interface ToastState {
  id: string;
  label: string;
  canUndo: boolean;
}

type ToastListener = (toast: ToastState | null) => void;

export class UndoManager {
  private undoStack: UndoEntry[] = [];
  private redoStack: UndoEntry[] = [];
  private maxEntries = 30;
  private listeners = new Set<ToastListener>();
  private currentToast: ToastState | null = null;
  private dismissTimer: number | null = null;

  subscribe(listener: ToastListener): () => void {
    this.listeners.add(listener);
    listener(this.currentToast);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emitToast(toast: ToastState | null): void {
    this.currentToast = toast;
    for (const l of this.listeners) {
      l(toast);
    }
  }

  showToast(label: string, canUndo: boolean): void {
    if (this.dismissTimer !== null) {
      window.clearTimeout(this.dismissTimer);
      this.dismissTimer = null;
    }
    const toast: ToastState = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      label,
      canUndo,
    };
    this.emitToast(toast);
    this.dismissTimer = window.setTimeout(() => {
      this.dismissTimer = null;
      this.emitToast(null);
    }, 6000);
  }

  dismissToast(): void {
    if (this.dismissTimer !== null) {
      window.clearTimeout(this.dismissTimer);
      this.dismissTimer = null;
    }
    this.emitToast(null);
  }

  push(label: string, patches: FilePatchSnapshot[]): void {
    const meaningful = patches.filter((p) => p.before !== p.after);
    if (meaningful.length === 0) return;

    const entry: UndoEntry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      label,
      patches: meaningful,
    };
    this.undoStack.push(entry);
    if (this.undoStack.length > this.maxEntries) {
      this.undoStack.shift();
    }
    this.redoStack.length = 0;
    this.showToast(label, true);
  }

  canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  popUndo(): UndoEntry | null {
    const entry = this.undoStack.pop() ?? null;
    if (entry) {
      this.redoStack.push(entry);
    }
    return entry;
  }

  popRedo(): UndoEntry | null {
    const entry = this.redoStack.pop() ?? null;
    if (entry) {
      this.undoStack.push(entry);
    }
    return entry;
  }

  dispose(): void {
    if (this.dismissTimer !== null) {
      window.clearTimeout(this.dismissTimer);
      this.dismissTimer = null;
    }
    this.listeners.clear();
  }
}
