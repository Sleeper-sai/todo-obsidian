import React from "react";
import { ToastState } from "../../store/undoManager";

interface UndoToastProps {
  toast: ToastState | null;
  onUndo: () => Promise<void>;
  onDismiss: () => void;
}

export const UndoToast: React.FC<UndoToastProps> = ({
  toast,
  onUndo,
  onDismiss,
}) => {
  if (!toast) return null;

  return (
    <div className="tf-undo-toast" role="status" aria-live="polite">
      <span className="tf-undo-toast-text">{toast.label}</span>
      {toast.canUndo && (
        <button
          type="button"
          className="tf-undo-toast-btn"
          onClick={() => void onUndo()}
        >
          Undo
        </button>
      )}
      <button
        type="button"
        className="tf-undo-toast-close"
        aria-label="Dismiss notification"
        onClick={onDismiss}
      >
        ×
      </button>
    </div>
  );
};
