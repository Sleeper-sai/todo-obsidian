import React from "react";
import { ToastState } from "../../store/undoManager";
import { Toast } from "./primitives";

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
    <Toast
      className="tf-undo-toast"
      message={toast.label}
      actionLabel={toast.canUndo ? "Undo" : undefined}
      onAction={toast.canUndo ? onUndo : undefined}
      onDismiss={onDismiss}
    />
  );
};
