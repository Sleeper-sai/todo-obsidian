// @vitest-environment jsdom
import React, { useState } from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import {
  Checkbox,
  EmptyState,
  Menu,
  MenuItem,
  Popover,
  SegmentedControl,
  Toast,
} from "../src/ui/components/primitives";

vi.mock("obsidian", () => ({
  App: class {},
  Notice: class {},
  PluginSettingTab: class {},
  Setting: class {},
}));

import { maskCalendarLocation } from "../src/settings/TaskflowSettingTab";

afterEach(() => {
  cleanup();
});

describe("UI Primitives: Popover", () => {
  it("focuses first element inside popover, traps Tab/Shift+Tab, closes on Escape, and restores trigger focus", () => {
    const Demo = () => {
      const [open, setOpen] = useState(false);
      return (
        <div>
          <button type="button" onClick={() => setOpen(true)}>
            Open trigger
          </button>
          {open && (
            <Popover open={open} onClose={() => setOpen(false)} ariaLabel="Test popover">
              <button type="button">First inside</button>
              <button type="button">Last inside</button>
            </Popover>
          )}
        </div>
      );
    };

    render(<Demo />);
    const trigger = screen.getByRole("button", { name: "Open trigger" });
    trigger.focus();
    fireEvent.click(trigger);

    const first = screen.getByRole("button", { name: "First inside" });
    const last = screen.getByRole("button", { name: "Last inside" });
    expect(document.activeElement).toBe(first);

    // Tab wraps from last -> first, Shift+Tab wraps from first -> last
    last.focus();
    fireEvent.keyDown(document, { key: "Tab" });
    expect(document.activeElement).toBe(first);

    fireEvent.keyDown(document, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(last);

    // Escape closes popover and restores focus to trigger
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it("closes Popover on click-outside without closing on inside click", () => {
    const onClose = vi.fn();
    render(
      <div>
        <button type="button">Outside button</button>
        <Popover open onClose={onClose} ariaLabel="Click test" trapFocus={false}>
          <button type="button">Inside button</button>
        </Popover>
      </div>
    );

    fireEvent.mouseDown(screen.getByRole("button", { name: "Inside button" }));
    expect(onClose).not.toHaveBeenCalled();

    fireEvent.mouseDown(screen.getByRole("button", { name: "Outside button" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe("UI Primitives: Menu", () => {
  it("supports ArrowDown, ArrowUp, Home, End, Escape and click-outside", () => {
    const onClose = vi.fn();
    render(
      <div>
        <span>Outside area</span>
        <Menu open onClose={onClose} ariaLabel="Task menu">
          <MenuItem>Alpha</MenuItem>
          <MenuItem>Beta</MenuItem>
          <MenuItem>Gamma</MenuItem>
        </Menu>
      </div>
    );

    const alpha = screen.getByRole("menuitem", { name: "Alpha" });
    const beta = screen.getByRole("menuitem", { name: "Beta" });
    const gamma = screen.getByRole("menuitem", { name: "Gamma" });

    expect(document.activeElement).toBe(alpha);

    fireEvent.keyDown(document, { key: "ArrowDown" });
    expect(document.activeElement).toBe(beta);

    fireEvent.keyDown(document, { key: "End" });
    expect(document.activeElement).toBe(gamma);

    fireEvent.keyDown(document, { key: "ArrowDown" });
    expect(document.activeElement).toBe(alpha);

    fireEvent.keyDown(document, { key: "ArrowUp" });
    expect(document.activeElement).toBe(gamma);

    fireEvent.keyDown(document, { key: "Home" });
    expect(document.activeElement).toBe(alpha);

    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.mouseDown(screen.getByText("Outside area"));
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});

describe("UI Primitives: Checkbox, SegmentedControl, Toast, EmptyState", () => {
  it("renders Checkbox priority and select variants with aria-checked and click handler", () => {
    const onTogglePriority = vi.fn();
    const onToggleSelect = vi.fn();

    render(
      <div>
        <Checkbox
          variant="priority"
          priority={1}
          checked={false}
          ariaLabel="Complete task"
          onChange={onTogglePriority}
        />
        <Checkbox
          variant="select"
          checked
          visible
          ariaLabel="Deselect task"
          onChange={onToggleSelect}
        />
      </div>
    );

    const pCb = screen.getByRole("checkbox", { name: "Complete task" });
    const sCb = screen.getByRole("checkbox", { name: "Deselect task" });
    expect(pCb.getAttribute("aria-checked")).toBe("false");
    expect(sCb.getAttribute("aria-checked")).toBe("true");
    expect(pCb.className).toContain("is-p1");

    fireEvent.click(pCb);
    fireEvent.click(sCb);
    expect(onTogglePriority).toHaveBeenCalledTimes(1);
    expect(onToggleSelect).toHaveBeenCalledTimes(1);
  });

  it("SegmentedControl handles clicks and Left/Right arrow navigation", () => {
    const Harness = () => {
      const [val, setVal] = useState<"list" | "board" | "calendar">("list");
      return (
        <SegmentedControl
          ariaLabel="Layout switcher"
          value={val}
          options={[
            { value: "list", label: "List" },
            { value: "board", label: "Board" },
            { value: "calendar", label: "Calendar" },
          ]}
          onChange={setVal}
        />
      );
    };

    render(<Harness />);
    const listBtn = screen.getByRole("radio", { name: "List" });
    const boardBtn = screen.getByRole("radio", { name: "Board" });
    const calBtn = screen.getByRole("radio", { name: "Calendar" });

    expect(listBtn.getAttribute("aria-checked")).toBe("true");
    fireEvent.keyDown(listBtn, { key: "ArrowRight" });
    expect(boardBtn.getAttribute("aria-checked")).toBe("true");

    fireEvent.keyDown(boardBtn, { key: "ArrowLeft" });
    expect(listBtn.getAttribute("aria-checked")).toBe("true");

    fireEvent.click(calBtn);
    expect(calBtn.getAttribute("aria-checked")).toBe("true");
  });

  it("Toast triggers Undo action and Dismiss button", () => {
    const onAction = vi.fn();
    const onDismiss = vi.fn();
    render(
      <Toast
        message='Completed "Ship release"'
        actionLabel="Undo"
        onAction={onAction}
        onDismiss={onDismiss}
      />
    );

    expect(screen.getByRole("status").textContent).toContain('Completed "Ship release"');
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(onAction).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Dismiss notification" }));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it("EmptyState renders title, description, and invokes primary action", () => {
    const onAction = vi.fn();
    render(
      <EmptyState
        title="No tasks yet"
        description="Capture your first task to get started."
        actionLabel="Add task"
        onAction={onAction}
      />
    );

    expect(screen.getByText("No tasks yet")).toBeTruthy();
    expect(screen.getByText("Capture your first task to get started.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Add task" }));
    expect(onAction).toHaveBeenCalledTimes(1);
  });
});

describe("Settings: Secret ICS URL masking", () => {
  it("masks long Google/Outlook ICS URLs to at most first 30 chars + ... and leaves local paths readable", () => {
    const googleSecret =
      "https://calendar.google.com/calendar/ical/abc123privatekey999/basic.ics";
    const masked = maskCalendarLocation(googleSecret, "url");
    expect(masked).toBe("https://calendar.google.com/ca...");
    expect(masked).not.toContain("abc123privatekey999");

    const shortHttp = "http://localhost:8080/cal.ics";
    const maskedShort = maskCalendarLocation(shortHttp, "url");
    expect(maskedShort).toBe("http://localho...");
    expect(maskedShort).not.toContain("cal.ics");

    expect(maskCalendarLocation("Calendars/work.ics", "vault_path")).toBe(
      "Calendars/work.ics"
    );
  });
});
