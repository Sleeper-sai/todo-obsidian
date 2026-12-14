import React from "react";
import { Loader2 } from "lucide-react";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
export type ButtonSize = "xs" | "sm" | "md";

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  icon?: React.ReactNode;
}

export const Button: React.FC<ButtonProps> = ({
  variant = "secondary",
  size = "sm",
  loading = false,
  icon,
  disabled,
  className = "",
  type = "button",
  children,
  ...rest
}) => {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`tf-btn tf-btn-${variant} tf-btn-${size} ${
        loading ? "is-loading" : ""
      } ${className}`.trim()}
      {...rest}
    >
      {loading ? (
        <Loader2 size={13} className="tf-spin" aria-hidden="true" />
      ) : (
        icon
      )}
      {children && <span>{children}</span>}
    </button>
  );
};

export interface IconButtonProps
  extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "aria-label"> {
  ariaLabel: string;
  size?: "xs" | "sm" | "md";
  active?: boolean;
  danger?: boolean;
}

export const IconButton: React.FC<IconButtonProps> = ({
  ariaLabel,
  size = "sm",
  active = false,
  danger = false,
  className = "",
  type = "button",
  title,
  children,
  ...rest
}) => {
  return (
    <button
      type={type}
      aria-label={ariaLabel}
      title={title ?? ariaLabel}
      className={`tf-icon-btn tf-icon-btn-${size} ${
        active ? "is-active" : ""
      } ${danger ? "is-danger" : ""} ${className}`.trim()}
      {...rest}
    >
      {children}
    </button>
  );
};
