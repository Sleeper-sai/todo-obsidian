import React, { useMemo, useState } from "react";
import { Edit3, Hash, Trash2 } from "lucide-react";
import { LabelSummary } from "../../store/taskStore";
import { TaskItem } from "../../types";

const LABEL_COLORS = [
  "#dc4c3e",
  "#eb8909",
  "#246fe0",
  "#058527",
  "#692ec2",
  "#14aaf5",
  "#808080",
];

interface LabelsManagerViewProps {
  labels: LabelSummary[];
  tasks: TaskItem[];
  labelColors: Record<string, string>;
  onSelectLabel: (label: string) => void;
  onSetColor: (label: string, color: string | null) => Promise<void>;
  onRenameLabel: (oldLabel: string, newLabel: string) => Promise<number>;
  onDeleteLabel: (label: string) => Promise<number>;
}

export const LabelsManagerView: React.FC<LabelsManagerViewProps> = ({
  labels,
  tasks,
  labelColors,
  onSelectLabel,
  onSetColor,
  onRenameLabel,
  onDeleteLabel,
}) => {
  const [activeAction, setActiveAction] = useState<{
    mode: "rename" | "delete";
    label: string;
  } | null>(null);
  const [newNameInput, setNewNameInput] = useState("");

  const statsByLabel = useMemo(() => {
    const map = new Map<string, { open: number; total: number }>();
    for (const t of tasks) {
      for (const lbl of t.labels) {
        const key = lbl.toLowerCase();
        const entry = map.get(key) ?? { open: 0, total: 0 };
        entry.total++;
        if (!t.completed) entry.open++;
        map.set(key, entry);
      }
    }
    return map;
  }, [tasks]);

  const affectedPreview = useMemo(() => {
    if (!activeAction) return [];
    const target = activeAction.label.toLowerCase();
    return tasks.filter((t) =>
      t.labels.some((l) => l.toLowerCase() === target)
    );
  }, [activeAction, tasks]);

  const handleRenameSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeAction || activeAction.mode !== "rename") return;
    const clean = newNameInput.replace(/^#/, "").trim();
    if (!clean) return;
    const old = activeAction.label;
    setActiveAction(null);
    setNewNameInput("");
    await onRenameLabel(old, clean);
  };

  const handleDeleteConfirm = async () => {
    if (!activeAction || activeAction.mode !== "delete") return;
    const target = activeAction.label;
    setActiveAction(null);
    await onDeleteLabel(target);
  };

  return (
    <div className="tf-labels-manager">
      {activeAction && (
        <div className="tf-label-action-panel" role="region" aria-label="Label vault-wide change preview">
          {activeAction.mode === "rename" ? (
            <form onSubmit={(e) => void handleRenameSubmit(e)} className="tf-label-panel-form">
              <div className="tf-label-panel-title">
                Rename <strong>#{activeAction.label}</strong> across{" "}
                {affectedPreview.length}{" "}
                {affectedPreview.length === 1 ? "task" : "tasks"}
              </div>
              <div className="tf-label-panel-row">
                <input
                  type="text"
                  className="tf-detail-input"
                  value={newNameInput}
                  onChange={(e) => setNewNameInput(e.target.value)}
                  placeholder="New label name (without #)"
                  autoFocus
                />
                <button type="submit" className="tf-btn-primary tf-btn-sm">
                  Rename All
                </button>
                <button
                  type="button"
                  className="tf-btn-secondary tf-btn-sm"
                  onClick={() => setActiveAction(null)}
                >
                  Cancel
                </button>
              </div>
            </form>
          ) : (
            <div className="tf-label-panel-form">
              <div className="tf-label-panel-title">
                Delete <strong>#{activeAction.label}</strong> from{" "}
                {affectedPreview.length}{" "}
                {affectedPreview.length === 1 ? "task" : "tasks"}?
              </div>
              <div className="tf-label-panel-row">
                <button
                  type="button"
                  className="tf-btn-danger tf-btn-sm"
                  onClick={() => void handleDeleteConfirm()}
                >
                  Delete Label
                </button>
                <button
                  type="button"
                  className="tf-btn-secondary tf-btn-sm"
                  onClick={() => setActiveAction(null)}
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {affectedPreview.length > 0 && (
            <div className="tf-label-preview-list">
              <div className="tf-label-preview-head">Affected tasks preview:</div>
              {affectedPreview.slice(0, 8).map((t) => (
                <div key={t.id} className="tf-label-preview-item">
                  <span>{t.title}</span>
                  <span className="tf-muted-note">{t.filePath}</span>
                </div>
              ))}
              {affectedPreview.length > 8 && (
                <div className="tf-muted-note">
                  ...and {affectedPreview.length - 8} more task(s)
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {labels.length === 0 ? (
        <div className="tf-empty-state">
          <Hash size={32} className="tf-empty-icon" />
          <p>No labels found in vault yet. Add #tags to any task to manage them here.</p>
        </div>
      ) : (
        <div className="tf-labels-table">
          {labels.map((lbl) => {
            const color = labelColors[lbl.name.toLowerCase()] ?? null;
            const counts = statsByLabel.get(lbl.name.toLowerCase()) ?? {
              open: lbl.openCount,
              total: lbl.openCount,
            };

            return (
              <div key={lbl.name} className="tf-label-row">
                <button
                  type="button"
                  className="tf-label-name-btn"
                  onClick={() => onSelectLabel(lbl.name)}
                >
                  <Hash
                    size={15}
                    style={color ? { color } : undefined}
                  />
                  <span>{lbl.name}</span>
                  <span className="tf-nav-count">
                    {counts.open} open · {counts.total} total
                  </span>
                </button>

                <div className="tf-label-colors" aria-label={`Color for ${lbl.name}`}>
                  {LABEL_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      className={`tf-color-swatch-sm ${
                        color === c ? "is-active" : ""
                      }`}
                      style={{ backgroundColor: c }}
                      title={`Set color ${c}`}
                      onClick={() =>
                        void onSetColor(lbl.name, color === c ? null : c)
                      }
                    />
                  ))}
                </div>

                <div className="tf-label-row-actions">
                  <button
                    type="button"
                    className="tf-btn-secondary tf-btn-xs"
                    onClick={() => {
                      setActiveAction({ mode: "rename", label: lbl.name });
                      setNewNameInput(lbl.name);
                    }}
                  >
                    <Edit3 size={12} /> Rename
                  </button>
                  <button
                    type="button"
                    className="tf-btn-danger tf-btn-xs"
                    onClick={() =>
                      setActiveAction({ mode: "delete", label: lbl.name })
                    }
                  >
                    <Trash2 size={12} /> Delete
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
