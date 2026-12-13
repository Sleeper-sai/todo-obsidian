import React, { useState } from "react";
import { addDays, getTodayStr } from "../../core/dateUtils";
import { Priority, ProjectInfo } from "../../types";

interface BulkActionBarProps {
  selectedCount: number;
  totalVisibleCount: number;
  projects: ProjectInfo[];
  inboxFile: string;
  onSelectAll: () => void;
  onClearSelection: () => void;
  onBulkComplete: () => Promise<void>;
  onBulkReschedule: (dueDate: string | null) => Promise<void>;
  onBulkPriority: (priority: Priority) => Promise<void>;
  onBulkAddLabel: (label: string) => Promise<void>;
  onBulkMoveToProject: (targetFilePath: string) => Promise<void>;
  onBulkDelete: () => Promise<void>;
}

export const BulkActionBar: React.FC<BulkActionBarProps> = ({
  selectedCount,
  totalVisibleCount,
  projects,
  inboxFile,
  onSelectAll,
  onClearSelection,
  onBulkComplete,
  onBulkReschedule,
  onBulkPriority,
  onBulkAddLabel,
  onBulkMoveToProject,
  onBulkDelete,
}) => {
  const [dateMenuOpen, setDateMenuOpen] = useState(false);
  const [prioMenuOpen, setPrioMenuOpen] = useState(false);
  const [moveMenuOpen, setMoveMenuOpen] = useState(false);
  const [labelPromptOpen, setLabelPromptOpen] = useState(false);
  const [labelInput, setLabelInput] = useState("");
  const [customDate, setCustomDate] = useState("");

  if (selectedCount === 0) return null;

  const today = getTodayStr();
  const tomorrow = addDays(today, 1);
  const nextWeek = addDays(today, 7);

  const closeMenus = () => {
    setDateMenuOpen(false);
    setPrioMenuOpen(false);
    setMoveMenuOpen(false);
    setLabelPromptOpen(false);
  };

  return (
    <div className="tf-bulk-bar" role="toolbar" aria-label="Bulk task actions">
      <div className="tf-bulk-bar-left">
        <span className="tf-bulk-count">{selectedCount} selected</span>
        {selectedCount < totalVisibleCount && (
          <button
            type="button"
            className="tf-btn-ghost tf-btn-xs"
            onClick={onSelectAll}
          >
            Select all ({totalVisibleCount})
          </button>
        )}
        <button
          type="button"
          className="tf-btn-ghost tf-btn-xs"
          onClick={onClearSelection}
        >
          Clear
        </button>
      </div>

      <div className="tf-bulk-bar-actions">
        <button
          type="button"
          className="tf-btn-secondary tf-btn-xs"
          onClick={() => {
            closeMenus();
            void onBulkComplete();
          }}
        >
          ✓ Complete
        </button>

        {/* Reschedule menu */}
        <div className="tf-bulk-dropdown-wrap">
          <button
            type="button"
            className="tf-btn-secondary tf-btn-xs"
            onClick={() => {
              const next = !dateMenuOpen;
              closeMenus();
              setDateMenuOpen(next);
            }}
          >
            📅 Reschedule
          </button>
          {dateMenuOpen && (
            <div className="tf-bulk-popover">
              <button
                type="button"
                className="tf-bulk-popover-item"
                onClick={() => {
                  closeMenus();
                  void onBulkReschedule(today);
                }}
              >
                Today
              </button>
              <button
                type="button"
                className="tf-bulk-popover-item"
                onClick={() => {
                  closeMenus();
                  void onBulkReschedule(tomorrow);
                }}
              >
                Tomorrow
              </button>
              <button
                type="button"
                className="tf-bulk-popover-item"
                onClick={() => {
                  closeMenus();
                  void onBulkReschedule(nextWeek);
                }}
              >
                Next week
              </button>
              <button
                type="button"
                className="tf-bulk-popover-item"
                onClick={() => {
                  closeMenus();
                  void onBulkReschedule(null);
                }}
              >
                Clear date
              </button>
              <div className="tf-bulk-popover-custom">
                <input
                  type="date"
                  value={customDate}
                  onChange={(e) => setCustomDate(e.target.value)}
                  className="tf-input-sm"
                />
                <button
                  type="button"
                  className="tf-btn-primary tf-btn-xs"
                  disabled={!customDate}
                  onClick={() => {
                    if (!customDate) return;
                    closeMenus();
                    void onBulkReschedule(customDate);
                  }}
                >
                  Apply
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Priority menu */}
        <div className="tf-bulk-dropdown-wrap">
          <button
            type="button"
            className="tf-btn-secondary tf-btn-xs"
            onClick={() => {
              const next = !prioMenuOpen;
              closeMenus();
              setPrioMenuOpen(next);
            }}
          >
            ⚑ Priority
          </button>
          {prioMenuOpen && (
            <div className="tf-bulk-popover">
              {([1, 2, 3, 4] as Priority[]).map((p) => (
                <button
                  key={p}
                  type="button"
                  className={`tf-bulk-popover-item tf-p${p}`}
                  onClick={() => {
                    closeMenus();
                    void onBulkPriority(p);
                  }}
                >
                  Priority {p}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Add Label */}
        <div className="tf-bulk-dropdown-wrap">
          <button
            type="button"
            className="tf-btn-secondary tf-btn-xs"
            onClick={() => {
              const next = !labelPromptOpen;
              closeMenus();
              setLabelPromptOpen(next);
            }}
          >
            # Label
          </button>
          {labelPromptOpen && (
            <form
              className="tf-bulk-popover tf-bulk-popover-custom"
              onSubmit={(e) => {
                e.preventDefault();
                const clean = labelInput.trim().replace(/^#/, "");
                if (!clean) return;
                closeMenus();
                setLabelInput("");
                void onBulkAddLabel(clean);
              }}
            >
              <input
                type="text"
                placeholder="Label name"
                value={labelInput}
                onChange={(e) => setLabelInput(e.target.value)}
                className="tf-input-sm"
                autoFocus
              />
              <button type="submit" className="tf-btn-primary tf-btn-xs">
                Add
              </button>
            </form>
          )}
        </div>

        {/* Move to Project */}
        <div className="tf-bulk-dropdown-wrap">
          <button
            type="button"
            className="tf-btn-secondary tf-btn-xs"
            onClick={() => {
              const next = !moveMenuOpen;
              closeMenus();
              setMoveMenuOpen(next);
            }}
          >
            ↗ Move
          </button>
          {moveMenuOpen && (
            <div className="tf-bulk-popover">
              <button
                type="button"
                className="tf-bulk-popover-item"
                onClick={() => {
                  closeMenus();
                  void onBulkMoveToProject(inboxFile);
                }}
              >
                Inbox
              </button>
              {projects
                .filter((p) => p.filePath !== inboxFile)
                .map((p) => (
                  <button
                    key={p.filePath}
                    type="button"
                    className="tf-bulk-popover-item"
                    onClick={() => {
                      closeMenus();
                      void onBulkMoveToProject(p.filePath);
                    }}
                  >
                    {p.name}
                  </button>
                ))}
            </div>
          )}
        </div>

        <button
          type="button"
          className="tf-btn-danger tf-btn-xs"
          onClick={() => {
            closeMenus();
            void onBulkDelete();
          }}
        >
          🗑 Delete
        </button>
      </div>
    </div>
  );
};
