import React, { useEffect } from "react";
import { X } from "lucide-react";
import { IconButton } from "./Button";

export interface ModalShellProps {
  title: string;
  subtitle?: string;
  onClose: () => void;
  footer?: React.ReactNode;
  headerActions?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}

export const ModalShell: React.FC<ModalShellProps> = ({
  title,
  subtitle,
  onClose,
  footer,
  headerActions,
  className = "",
  children,
}) => {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  return (
    <div
      className={`tf-modal-shell ${className}`.trim()}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="tf-modal-shell-header">
        <div className="tf-modal-shell-titles">
          <h3 className="tf-modal-shell-title">{title}</h3>
          {subtitle && <p className="tf-modal-shell-subtitle">{subtitle}</p>}
        </div>
        <div className="tf-modal-shell-header-actions">
          {headerActions}
          <IconButton ariaLabel="Close" onClick={onClose}>
            <X size={16} aria-hidden="true" />
          </IconButton>
        </div>
      </div>
      <div className="tf-modal-shell-body">{children}</div>
      {footer && <div className="tf-modal-shell-footer">{footer}</div>}
    </div>
  );
};
