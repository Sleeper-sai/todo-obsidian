import React from "react";
import { CheckCircle2 } from "lucide-react";
import { Button } from "./Button";

export interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
  className?: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon,
  title,
  description,
  actionLabel,
  onAction,
  className = "",
}) => {
  return (
    <div className={`tf-empty-state ${className}`.trim()} role="status">
      <div className="tf-empty-illustration" aria-hidden="true">
        {icon ?? <CheckCircle2 size={34} strokeWidth={1.6} />}
      </div>
      <div className="tf-empty-title">{title}</div>
      {description && <p className="tf-empty-desc">{description}</p>}
      {actionLabel && onAction && (
        <Button
          variant="primary"
          size="sm"
          className="tf-empty-action"
          onClick={onAction}
        >
          {actionLabel}
        </Button>
      )}
    </div>
  );
};
