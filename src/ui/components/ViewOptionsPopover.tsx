import React from "react";
import { Calendar, LayoutGrid, List } from "lucide-react";
import {
  CalendarLayoutMode,
  GroupField,
  Priority,
  SortDirection,
  SortField,
  ViewLayout,
  ViewPreferences,
} from "../../types";
import { LabelSummary } from "../../store/taskStore";

interface ViewOptionsPopoverProps {
  prefs: ViewPreferences;
  availableLabels: LabelSummary[];
  supportsCalendarLayout?: boolean;
  supportsBoardLayout?: boolean;
  showGroupControls?: boolean;
  onUpdatePrefs: (patch: Partial<ViewPreferences>) => void;
  onClose: () => void;
}

export const ViewOptionsPopover: React.FC<ViewOptionsPopoverProps> = ({
  prefs,
  availableLabels,
  supportsCalendarLayout = true,
  supportsBoardLayout = true,
  showGroupControls = true,
  onUpdatePrefs,
  onClose,
}) => {
  const layout: ViewLayout = prefs.layout ?? "list";
  const calMode: CalendarLayoutMode = prefs.calendarMode ?? "month";
  const sortBy: SortField = prefs.sortBy ?? "default";
  const sortDirection: SortDirection = prefs.sortDirection ?? "asc";
  const groupBy: GroupField = prefs.groupBy ?? "none";
  const filterPriority = prefs.filterPriority ?? "all";
  const filterLabel = prefs.filterLabel ?? "";
  const showCompleted = prefs.showCompleted ?? false;

  return (
    <div
      className="tf-view-popover"
      role="dialog"
      aria-label="View options"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="tf-view-popover-section">
        <div className="tf-view-popover-label">Layout</div>
        <div className="tf-view-layout-pills">
          <button
            type="button"
            className={`tf-view-pill ${layout === "list" ? "is-active" : ""}`}
            onClick={() => onUpdatePrefs({ layout: "list" })}
          >
            <List size={13} /> List
          </button>
          {supportsBoardLayout && (
            <button
              type="button"
              className={`tf-view-pill ${layout === "board" ? "is-active" : ""}`}
              onClick={() => onUpdatePrefs({ layout: "board" })}
            >
              <LayoutGrid size={13} /> Board
            </button>
          )}
          {supportsCalendarLayout && (
            <button
              type="button"
              className={`tf-view-pill ${
                layout === "calendar" ? "is-active" : ""
              }`}
              onClick={() => onUpdatePrefs({ layout: "calendar" })}
            >
              <Calendar size={13} /> Calendar
            </button>
          )}
        </div>
        {layout === "calendar" && supportsCalendarLayout && (
          <div className="tf-view-layout-pills">
            <button
              type="button"
              className={`tf-view-pill ${calMode === "month" ? "is-active" : ""}`}
              onClick={() => onUpdatePrefs({ calendarMode: "month" })}
            >
              Month
            </button>
            <button
              type="button"
              className={`tf-view-pill ${calMode === "week" ? "is-active" : ""}`}
              onClick={() => onUpdatePrefs({ calendarMode: "week" })}
            >
              Week
            </button>
          </div>
        )}
      </div>

      <div className="tf-view-popover-section">
        <div className="tf-view-popover-label">Sort</div>
        <div className="tf-view-popover-row">
          <select
            className="tf-input-sm tf-view-select"
            value={sortBy}
            onChange={(e) =>
              onUpdatePrefs({ sortBy: e.target.value as SortField })
            }
          >
            <option value="default">Default (Smart)</option>
            <option value="date">Due date</option>
            <option value="priority">Priority</option>
            <option value="name">Name (A–Z)</option>
            <option value="project">Project</option>
            <option value="added">Date added</option>
          </select>
          <select
            className="tf-input-sm"
            value={sortDirection}
            onChange={(e) =>
              onUpdatePrefs({ sortDirection: e.target.value as SortDirection })
            }
          >
            <option value="asc">Asc</option>
            <option value="desc">Desc</option>
          </select>
        </div>
      </div>

      {showGroupControls && (
        <div className="tf-view-popover-section">
          <div className="tf-view-popover-label">Group by</div>
          <select
            className="tf-input-sm tf-view-select"
            value={groupBy}
            onChange={(e) =>
              onUpdatePrefs({ groupBy: e.target.value as GroupField })
            }
          >
            <option value="none">None</option>
            <option value="date">Due date</option>
            <option value="priority">Priority</option>
            <option value="label">Label</option>
            <option value="project">Project</option>
          </select>
        </div>
      )}

      <div className="tf-view-popover-section">
        <div className="tf-view-popover-label">Filter by</div>
        <div className="tf-view-popover-row">
          <select
            className="tf-input-sm tf-view-select"
            value={filterPriority}
            onChange={(e) => {
              const v = e.target.value;
              onUpdatePrefs({
                filterPriority: v === "all" ? "all" : (parseInt(v, 10) as Priority),
              });
            }}
          >
            <option value="all">All priorities</option>
            <option value={1}>P1 Urgent</option>
            <option value={2}>P2 High</option>
            <option value={3}>P3 Medium</option>
            <option value={4}>P4 Normal</option>
          </select>

          <select
            className="tf-input-sm tf-view-select"
            value={filterLabel ?? ""}
            onChange={(e) =>
              onUpdatePrefs({ filterLabel: e.target.value || null })
            }
          >
            <option value="">All labels</option>
            {availableLabels.map((l) => (
              <option key={l.name} value={l.name}>
                #{l.name}
              </option>
            ))}
          </select>
        </div>

        <label className="tf-view-checkbox-row">
          <input
            type="checkbox"
            checked={showCompleted}
            onChange={(e) =>
              onUpdatePrefs({ showCompleted: e.target.checked })
            }
          />
          <span>Show completed tasks</span>
        </label>
      </div>

      <div className="tf-view-popover-footer">
        <button
          type="button"
          className="tf-btn-ghost tf-btn-xs"
          onClick={() =>
            onUpdatePrefs({
              layout: "list",
              sortBy: "default",
              sortDirection: "asc",
              groupBy: "none",
              filterPriority: "all",
              filterLabel: null,
              showCompleted: false,
            })
          }
        >
          Reset
        </button>
        <button
          type="button"
          className="tf-btn-primary tf-btn-xs"
          onClick={onClose}
        >
          Done
        </button>
      </div>
    </div>
  );
};
