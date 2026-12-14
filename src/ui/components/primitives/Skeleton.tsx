import React from "react";

export interface SkeletonProps {
  width?: string;
  height?: string;
  circle?: boolean;
  className?: string;
}

export const Skeleton: React.FC<SkeletonProps> = ({
  width = "100%",
  height = "14px",
  circle = false,
  className = "",
}) => {
  return (
    <span
      className={`tf-skeleton ${circle ? "is-circle" : ""} ${className}`.trim()}
      style={{ width, height }}
      aria-hidden="true"
    />
  );
};

export interface SkeletonTaskListProps {
  rows?: number;
}

export const SkeletonTaskList: React.FC<SkeletonTaskListProps> = ({
  rows = 6,
}) => {
  return (
    <div
      className="tf-skeleton-list"
      aria-busy="true"
      aria-label="Loading tasks"
    >
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="tf-skeleton-row">
          <Skeleton width="18px" height="18px" circle />
          <div className="tf-skeleton-lines">
            <Skeleton width={i % 2 === 0 ? "62%" : "48%"} height="14px" />
            <Skeleton width="30%" height="10px" />
          </div>
        </div>
      ))}
    </div>
  );
};
