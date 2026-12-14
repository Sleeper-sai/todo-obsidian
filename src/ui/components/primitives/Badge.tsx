import React from "react";
import { X } from "lucide-react";

export type BadgeTone =
  | "neutral"
  | "accent"
  | "p1"
  | "p2"
  | "p3"
  | "p4"
  | "today"
  | "tomorrow"
  | "overdue"
  | "upcoming"
  | "deadline"
  | "duration"
  | "reminder"
  | "recurrence"
  | "success"
  | "google"
  | "microsoft"
  | "local"
  | "india";

export interface BadgeProps {
  tone?: BadgeTone;
  icon?: React.ReactNode;
  children: React.ReactNode;
  onClick?: (e: React.MouseEvent<HTMLElement>) => void;
  onRemove?: () => void;
  removeLabel?: string;
  style?: React.CSSProperties;
  className?: string;
  title?: string;
}

export const Badge: React.FC<BadgeProps> = ({
  tone = "neutral",
  icon,
  children,
  onClick,
  onRemove,
  removeLabel = "Remove",
  style,
  className = "",
  title,
}) => {
  const classes = `tf-badge tf-badge-${tone} ${
    onClick ? "is-clickable" : ""
  } ${className}`.trim();

  if (onClick && !onRemove) {
    return (
      <button
        type="button"
        className={classes}
        style={style}
        title={title}
        onClick={onClick}
      >
        {icon}
        <span className="tf-badge-text">{children}</span>
      </button>
    );
  }

  return (
    <span className={classes} style={style} title={title} onClick={onClick}>
      {icon}
      <span className="tf-badge-text">{children}</span>
      {onRemove && (
        <button
          type="button"
          className="tf-badge-remove"
          aria-label={removeLabel}
          onClick={(e) => {
            e.stopPropagation();
            onRemove();
          }}
        >
          <X size={11} aria-hidden="true" />
        </button>
      )}
    </span>
  );
};
