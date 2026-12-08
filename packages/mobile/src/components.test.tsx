// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CheckBox, Chips } from "./Parts";
import { Sheet } from "./Sheet";
import { TabBar } from "./TabBar";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let host: HTMLElement | null = null;

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = null;
});

function mount(node: React.ReactNode) {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root?.render(node));
  return host;
}

describe("TabBar", () => {
  const tabs = [
    { id: "today" as const, label: "Today", icon: <svg /> },
    { id: "deadlines" as const, label: "Deadlines", icon: <svg />, badge: 3 },
    { id: "tracker" as const, label: "Tracker", icon: <svg />, badge: 0 },
  ];

  it("marks the open tab, shows counts above 0 and picks a tab", () => {
    const onSelect = vi.fn();
    const shown = mount(
      <TabBar tabs={tabs} active="today" onSelect={onSelect} label="Views" />,
    );
    const buttons = [...shown.querySelectorAll("button")];
    expect(buttons.map((button) => button.getAttribute("aria-current"))).toEqual([
      "page",
      null,
      null,
    ]);
    expect([...shown.querySelectorAll("em")].map((em) => em.textContent)).toEqual([
      "3",
    ]);
    act(() => buttons[1]!.click());
    expect(onSelect).toHaveBeenCalledWith("deadlines");
  });
});

describe("Sheet", () => {
  it("is a labelled dialog that closes on Cancel, the scrim and Escape", () => {
    const onClose = vi.fn();
    const shown = mount(
      <Sheet title="Add a deadline" onClose={onClose}>
        <input />
      </Sheet>,
    );
    const dialog = shown.querySelector("[role=dialog]")!;
    const heading = shown.querySelector(
      `#${CSS.escape(dialog.getAttribute("aria-labelledby")!)}`,
    );
    expect(heading?.textContent).toBe("Add a deadline");
    expect(document.activeElement).toBe(dialog);

    act(() => shown.querySelector<HTMLButtonElement>(".phone-link")!.click());
    act(() => shown.querySelector<HTMLElement>(".phone-scrim")!.click());
    act(() => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    });
    expect(onClose).toHaveBeenCalledTimes(3);
  });
});

describe("CheckBox", () => {
  it("is a checkbox that ticks without opening its row", () => {
    const onChange = vi.fn();
    const onRow = vi.fn();
    const shown = mount(
      <div onClick={onRow}>
        <CheckBox
          checked={false}
          label="Mark Problem set 5 as done"
          onChange={onChange}
        />
      </div>,
    );
    const box = shown.querySelector("[role=checkbox]")!;
    expect(box.getAttribute("aria-checked")).toBe("false");
    expect(box.getAttribute("aria-label")).toBe("Mark Problem set 5 as done");
    act(() => (box as HTMLElement).click());
    expect(onChange).toHaveBeenCalledOnce();
    expect(onRow).not.toHaveBeenCalled();
  });
});

describe("Chips", () => {
  it("presses the chosen chip and chooses another", () => {
    const onChoose = vi.fn();
    const shown = mount(
      <Chips
        label="Courses"
        chosen="all"
        onChoose={onChoose}
        chips={[
          { id: "all", label: "All courses" },
          { id: "qm", label: "Quantum mechanics", dot: "blue" },
        ]}
      />,
    );
    const buttons = [...shown.querySelectorAll("button")];
    expect(buttons.map((button) => button.getAttribute("aria-pressed"))).toEqual([
      "true",
      "false",
    ]);
    act(() => buttons[1].click());
    expect(onChoose).toHaveBeenCalledWith("qm");
  });
});
