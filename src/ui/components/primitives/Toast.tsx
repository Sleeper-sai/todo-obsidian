import React from "react";
import { X } from "lucide-react";

export interface ToastProps {
  message: string;
  actionLabel?: string;
  onAction?: () => void | Promise<void>;
  onDismiss: () => void;
  className?: string;
}

export const Toast: React.FC<ToastProps> = ({
  message,
  actionLabel,
  onAction,
  onDismiss,
  className = "",
}) => {
  return (
    <div
      className={`tf-toast ${className}`.trim()}
      role="status"
      aria-live="polite"
    >
      <span className="tf-toast-text">{message}</span>
      {actionLabel && onAction && (
        <button
          type="button"
          className="tf-toast-action"
          onClick={() => void onAction()}
        >
          {actionLabel}
        </button>
      )}
      <button
        type="button"
        className="tf-toast-close"
        aria-label="Dismiss notification"
        onClick={onDismiss}
      >
        <X size={14} aria-hidden="true" />
      </button>
    </div>
  );
};
