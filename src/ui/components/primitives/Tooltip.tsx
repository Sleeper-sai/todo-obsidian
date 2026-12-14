import React from "react";

export interface TooltipProps {
  label: string;
  children: React.ReactElement;
  position?: "top" | "bottom";
}

export const Tooltip: React.FC<TooltipProps> = ({
  label,
  children,
  position = "top",
}) => {
  return (
    <span className={`tf-tooltip-wrap is-${position}`} data-tf-tooltip={label}>
      {children}
      <span className="tf-tooltip-bubble" role="tooltip" aria-hidden="true">
        {label}
      </span>
    </span>
  );
};
