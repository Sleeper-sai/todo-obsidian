import React, { useEffect, useRef } from "react";

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(
    container.querySelectorAll<HTMLElement>(
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
    )
  ).filter((el) => {
    if (el.hasAttribute("disabled") || el.getAttribute("aria-hidden") === "true") {
      return false;
    }
    const cs = window.getComputedStyle(el);
    return cs.display !== "none" && cs.visibility !== "hidden";
  });
}

export interface PopoverProps {
  open?: boolean;
  onClose: () => void;
  ariaLabel: string;
  align?: "left" | "right";
  trapFocus?: boolean;
  className?: string;
  children: React.ReactNode;
}

/**
 * Floating popover container with click-outside dismissal, Escape key handling,
 * focus restoration, and optional Tab focus trapping.
 */
export const Popover: React.FC<PopoverProps> = ({
  open = true,
  onClose,
  ariaLabel,
  align = "left",
  trapFocus = true,
  className = "",
  children,
}) => {
  const ref = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    previousFocusRef.current = document.activeElement as HTMLElement | null;

    const el = ref.current;
    if (el && trapFocus) {
      const focusables = getFocusableElements(el);
      if (focusables.length > 0 && !el.contains(document.activeElement)) {
        focusables[0].focus();
      }
    }

    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node | null;
      if (ref.current && target && !ref.current.contains(target)) {
        onClose();
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onClose();
        return;
      }
      if (trapFocus && e.key === "Tab" && ref.current) {
        const focusables = getFocusableElements(ref.current);
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener("mousedown", onPointerDown, true);
    document.addEventListener("touchstart", onPointerDown, true);
    document.addEventListener("keydown", onKeyDown, true);

    return () => {
      document.removeEventListener("mousedown", onPointerDown, true);
      document.removeEventListener("touchstart", onPointerDown, true);
      document.removeEventListener("keydown", onKeyDown, true);
      previousFocusRef.current?.focus?.();
    };
  }, [open, onClose, trapFocus]);

  if (!open) return null;

  return (
    <div
      ref={ref}
      role="dialog"
      aria-label={ariaLabel}
      className={`tf-popover is-align-${align} ${className}`.trim()}
      onClick={(e) => e.stopPropagation()}
    >
      {children}
    </div>
  );
};

export interface MenuProps {
  open?: boolean;
  onClose: () => void;
  ariaLabel: string;
  align?: "left" | "right";
  className?: string;
  children: React.ReactNode;
}

/**
 * Accessible dropdown menu with click-outside, Escape, and ArrowUp/ArrowDown navigation.
 */
export const Menu: React.FC<MenuProps> = ({
  open = true,
  onClose,
  ariaLabel,
  align = "right",
  className = "",
  children,
}) => {
  const ref = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    previousFocusRef.current = document.activeElement as HTMLElement | null;

    const el = ref.current;
    if (el) {
      const items = Array.from(
        el.querySelectorAll<HTMLElement>('[role="menuitem"]:not([disabled])')
      );
      items[0]?.focus();
    }

    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node | null;
      if (ref.current && target && !ref.current.contains(target)) {
        onClose();
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const container = ref.current;
      if (!container) return;
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onClose();
        return;
      }
      const items = Array.from(
        container.querySelectorAll<HTMLElement>('[role="menuitem"]:not([disabled])')
      );
      if (items.length === 0) return;
      const idx = items.indexOf(document.activeElement as HTMLElement);
      if (e.key === "ArrowDown") {
        e.preventDefault();
        items[(idx + 1 + items.length) % items.length].focus();
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        items[(idx - 1 + items.length) % items.length].focus();
      } else if (e.key === "Home") {
        e.preventDefault();
        items[0].focus();
      } else if (e.key === "End") {
        e.preventDefault();
        items[items.length - 1].focus();
      }
    };

    document.addEventListener("mousedown", onPointerDown, true);
    document.addEventListener("touchstart", onPointerDown, true);
    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("mousedown", onPointerDown, true);
      document.removeEventListener("touchstart", onPointerDown, true);
      document.removeEventListener("keydown", onKeyDown, true);
      previousFocusRef.current?.focus?.();
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      ref={ref}
      role="menu"
      aria-label={ariaLabel}
      className={`tf-menu is-align-${align} ${className}`.trim()}
      onClick={(e) => e.stopPropagation()}
    >
      {children}
    </div>
  );
};

export interface MenuItemProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  icon?: React.ReactNode;
  danger?: boolean;
}

export const MenuItem: React.FC<MenuItemProps> = ({
  icon,
  danger = false,
  className = "",
  children,
  ...rest
}) => {
  return (
    <button
      type="button"
      role="menuitem"
      className={`tf-menu-item ${danger ? "is-danger" : ""} ${className}`.trim()}
      {...rest}
    >
      {icon && <span className="tf-menu-item-icon">{icon}</span>}
      <span className="tf-menu-item-label">{children}</span>
    </button>
  );
};
