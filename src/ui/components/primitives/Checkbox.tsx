import React from "react";
import { Check } from "lucide-react";
import { Priority } from "../../../types";

export interface CheckboxProps {
  checked: boolean;
  onChange: (e: React.MouseEvent<HTMLButtonElement>) => void;
  ariaLabel: string;
  variant?: "priority" | "select";
  priority?: Priority;
  visible?: boolean;
  title?: string;
  className?: string;
}

export const Checkbox: React.FC<CheckboxProps> = ({
  checked,
  onChange,
  ariaLabel,
  variant = "priority",
  priority = 4,
  visible = false,
  title,
  className = "",
}) => {
  if (variant === "select") {
    return (
      <button
        type="button"
        role="checkbox"
        aria-checked={checked}
        aria-label={ariaLabel}
        title={title}
        className={`tf-select-box ${visible || checked ? "is-visible" : ""} ${
          checked ? "is-checked" : ""
        } ${className}`.trim()}
        onClick={onChange}
      >
        {checked && <Check size={10} strokeWidth={3} aria-hidden="true" />}
      </button>
    );
  }

  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={ariaLabel}
      title={title}
      className={`tf-checkbox is-p${priority} ${
        checked ? "is-checked" : ""
      } ${className}`.trim()}
      onClick={onChange}
    >
      <svg
        viewBox="0 0 12 12"
        width="12"
        height="12"
        className="tf-checkbox-tick"
        aria-hidden="true"
      >
        <path
          d="M2.5 6.2 L5 8.7 L9.5 3.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="tf-checkbox-path"
        />
      </svg>
    </button>
  );
};
