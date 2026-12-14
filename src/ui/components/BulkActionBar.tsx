import React, { useState } from "react";
import {
  Calendar,
  Check,
  Flag,
  FolderInput,
  Tag,
  Trash2,
} from "lucide-react";
import { addDays, getTodayStr } from "../../core/dateUtils";
import { Priority, ProjectInfo } from "../../types";
import { Badge, Button, Menu, MenuItem, Popover } from "./primitives";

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
        <Badge tone="accent" className="tf-bulk-count">
          {selectedCount} selected
        </Badge>
        {selectedCount < totalVisibleCount && (
          <Button variant="ghost" size="xs" onClick={onSelectAll}>
            Select all ({totalVisibleCount})
          </Button>
        )}
        <Button variant="ghost" size="xs" onClick={onClearSelection}>
          Clear
        </Button>
      </div>

      <div className="tf-bulk-bar-actions">
        <Button
          variant="secondary"
          size="xs"
          icon={<Check size={13} />}
          onClick={() => {
            closeMenus();
            void onBulkComplete();
          }}
        >
          Complete
        </Button>

        {/* Reschedule menu */}
        <div className="tf-bulk-dropdown-wrap">
          <Button
            variant="secondary"
            size="xs"
            icon={<Calendar size={13} />}
            aria-expanded={dateMenuOpen}
            onClick={() => {
              const next = !dateMenuOpen;
              closeMenus();
              setDateMenuOpen(next);
            }}
          >
            Reschedule
          </Button>
          {dateMenuOpen && (
            <Popover
              open
              onClose={closeMenus}
              ariaLabel="Bulk reschedule tasks"
              align="right"
              className="tf-bulk-popover tf-popover-up"
            >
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
                  aria-label="Custom reschedule date"
                />
                <Button
                  variant="primary"
                  size="xs"
                  disabled={!customDate}
                  onClick={() => {
                    if (!customDate) return;
                    closeMenus();
                    void onBulkReschedule(customDate);
                  }}
                >
                  Apply
                </Button>
              </div>
            </Popover>
          )}
        </div>

        {/* Priority menu */}
        <div className="tf-bulk-dropdown-wrap">
          <Button
            variant="secondary"
            size="xs"
            icon={<Flag size={13} />}
            aria-expanded={prioMenuOpen}
            onClick={() => {
              const next = !prioMenuOpen;
              closeMenus();
              setPrioMenuOpen(next);
            }}
          >
            Priority
          </Button>
          {prioMenuOpen && (
            <Menu
              open
              onClose={closeMenus}
              ariaLabel="Bulk set priority"
              align="right"
              className="tf-bulk-popover tf-popover-up"
            >
              {([1, 2, 3, 4] as Priority[]).map((p) => (
                <MenuItem
                  key={p}
                  className={`tf-p${p}`}
                  icon={<Flag size={12} />}
                  onClick={() => {
                    closeMenus();
                    void onBulkPriority(p);
                  }}
                >
                  Priority {p}
                </MenuItem>
              ))}
            </Menu>
          )}
        </div>

        {/* Add Label */}
        <div className="tf-bulk-dropdown-wrap">
          <Button
            variant="secondary"
            size="xs"
            icon={<Tag size={13} />}
            aria-expanded={labelPromptOpen}
            onClick={() => {
              const next = !labelPromptOpen;
              closeMenus();
              setLabelPromptOpen(next);
            }}
          >
            Label
          </Button>
          {labelPromptOpen && (
            <Popover
              open
              onClose={closeMenus}
              ariaLabel="Bulk add label"
              align="right"
              className="tf-bulk-popover tf-popover-up"
            >
              <form
                className="tf-bulk-popover-custom"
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
                  aria-label="Bulk label name"
                />
                <Button type="submit" variant="primary" size="xs">
                  Add
                </Button>
              </form>
            </Popover>
          )}
        </div>

        {/* Move to Project */}
        <div className="tf-bulk-dropdown-wrap">
          <Button
            variant="secondary"
            size="xs"
            icon={<FolderInput size={13} />}
            aria-expanded={moveMenuOpen}
            onClick={() => {
              const next = !moveMenuOpen;
              closeMenus();
              setMoveMenuOpen(next);
            }}
          >
            Move
          </Button>
          {moveMenuOpen && (
            <Menu
              open
              onClose={closeMenus}
              ariaLabel="Bulk move to project"
              align="right"
              className="tf-bulk-popover tf-popover-up"
            >
              <MenuItem
                onClick={() => {
                  closeMenus();
                  void onBulkMoveToProject(inboxFile);
                }}
              >
                Inbox
              </MenuItem>
              {projects
                .filter((p) => p.filePath !== inboxFile)
                .map((p) => (
                  <MenuItem
                    key={p.filePath}
                    onClick={() => {
                      closeMenus();
                      void onBulkMoveToProject(p.filePath);
                    }}
                  >
                    {p.name}
                  </MenuItem>
                ))}
            </Menu>
          )}
        </div>

        <Button
          variant="danger"
          size="xs"
          icon={<Trash2 size={13} />}
          onClick={() => {
            closeMenus();
            void onBulkDelete();
          }}
        >
          Delete
        </Button>
      </div>
    </div>
  );
};
