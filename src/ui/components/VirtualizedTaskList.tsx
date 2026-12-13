import React, { useMemo, useRef, useState } from "react";
import { TaskItem } from "../../types";

interface VirtualizedTaskListProps {
  tasks: TaskItem[];
  renderRow: (task: TaskItem) => React.ReactNode;
  threshold?: number;
  rowHeight?: number;
  overscan?: number;
}

/**
 * Windowed task list renderer: renders all rows directly when `tasks.length <= threshold`,
 * and virtualizes long lists (e.g. 10k+ tasks) using scroll offset + spacer blocks.
 */
export const VirtualizedTaskList: React.FC<VirtualizedTaskListProps> = ({
  tasks,
  renderRow,
  threshold = 80,
  rowHeight = 56,
  overscan = 10,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [scrollTop, setScrollTop] = useState(0);

  const virtualize = tasks.length > threshold;
  const viewportHeight = 620;

  const { startIndex, endIndex, topPad, bottomPad } = useMemo(() => {
    if (!virtualize) {
      return {
        startIndex: 0,
        endIndex: tasks.length,
        topPad: 0,
        bottomPad: 0,
      };
    }
    const visibleCount = Math.ceil(viewportHeight / rowHeight);
    const start = Math.max(0, Math.floor(scrollTop / rowHeight) - overscan);
    const end = Math.min(tasks.length, start + visibleCount + overscan * 2);
    return {
      startIndex: start,
      endIndex: end,
      topPad: start * rowHeight,
      bottomPad: Math.max(0, (tasks.length - end) * rowHeight),
    };
  }, [virtualize, tasks.length, scrollTop, rowHeight, overscan]);

  if (!virtualize) {
    return (
      <div className="tf-task-list" role="list">
        {tasks.map((t) => renderRow(t))}
      </div>
    );
  }

  const slice = tasks.slice(startIndex, endIndex);

  return (
    <div
      ref={containerRef}
      className="tf-task-list tf-virt-scroller"
      role="list"
      onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
    >
      {topPad > 0 && (
        <div
          className="tf-virt-spacer"
          style={{ height: `${topPad}px` }}
          aria-hidden="true"
        />
      )}
      {slice.map((t) => renderRow(t))}
      {bottomPad > 0 && (
        <div
          className="tf-virt-spacer"
          style={{ height: `${bottomPad}px` }}
          aria-hidden="true"
        />
      )}
    </div>
  );
};
