import React from "react";
import { Calendar, LayoutGrid, List } from "lucide-react";
import {
  CalendarLayoutMode,
  GroupField,
  Priority,
  SortDirection,
  SortField,
  ViewDensity,
  ViewLayout,
  ViewPreferences,
} from "../../types";
import { LabelSummary } from "../../store/taskStore";
import { Button, Popover, SegmentedControl, SegmentedOption } from "./primitives";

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
  const density: ViewDensity = prefs.density ?? "comfortable";
  const sortBy: SortField = prefs.sortBy ?? "default";
  const sortDirection: SortDirection = prefs.sortDirection ?? "asc";
  const groupBy: GroupField = prefs.groupBy ?? "none";
  const filterPriority = prefs.filterPriority ?? "all";
  const filterLabel = prefs.filterLabel ?? "";
  const showCompleted = prefs.showCompleted ?? false;

  const layoutOptions: SegmentedOption<ViewLayout>[] = [
    { value: "list", label: "List", icon: <List size={13} /> },
    ...(supportsBoardLayout
      ? [{ value: "board" as const, label: "Board", icon: <LayoutGrid size={13} /> }]
      : []),
    ...(supportsCalendarLayout
      ? [{ value: "calendar" as const, label: "Calendar", icon: <Calendar size={13} /> }]
      : []),
  ];

  return (
    <Popover
      open
      onClose={onClose}
      ariaLabel="View options"
      align="right"
      className="tf-view-popover"
    >
      <div className="tf-view-popover-section">
        <div className="tf-view-popover-label">Layout</div>
        <SegmentedControl
          ariaLabel="View layout"
          size="xs"
          value={layout}
          options={layoutOptions}
          onChange={(next) => onUpdatePrefs({ layout: next })}
        />
        {layout === "calendar" && supportsCalendarLayout && (
          <SegmentedControl
            ariaLabel="Calendar granularity"
            size="xs"
            value={calMode}
            options={[
              { value: "month", label: "Month" },
              { value: "week", label: "Week" },
            ]}
            onChange={(next) => onUpdatePrefs({ calendarMode: next })}
          />
        )}
      </div>

      <div className="tf-view-popover-section">
        <div className="tf-view-popover-label">Density</div>
        <SegmentedControl
          ariaLabel="Row density"
          size="xs"
          value={density}
          options={[
            { value: "comfortable", label: "Comfortable" },
            { value: "compact", label: "Compact" },
          ]}
          onChange={(next) => onUpdatePrefs({ density: next })}
        />
      </div>

      <div className="tf-view-popover-section">
        <div className="tf-view-popover-label">Sort</div>
        <div className="tf-view-popover-row">
          <select
            className="tf-input-sm tf-view-select"
            aria-label="Sort field"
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
            aria-label="Sort direction"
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
            aria-label="Group tasks by"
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
            aria-label="Filter by priority"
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
            aria-label="Filter by label"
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
        <Button
          variant="ghost"
          size="xs"
          onClick={() =>
            onUpdatePrefs({
              layout: "list",
              density: "comfortable",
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
        </Button>
        <Button variant="primary" size="xs" onClick={onClose}>
          Done
        </Button>
      </div>
    </Popover>
  );
};
