import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { I18nContext, createTranslator } from "../i18n";
import { SourcesDropdown } from "./SourcesDropdown";

const wrap = (ui: React.ReactNode) => (
  <I18nContext.Provider value={{ language: "en", region: "US", t: createTranslator("en") }}>{ui}</I18nContext.Provider>
);

describe("SourcesDropdown", () => {
  it("shows a selected count, toggles checkboxes and clears the selection", () => {
    const onChange = vi.fn();
    const { rerender } = render(wrap(<SourcesDropdown sources={["Alpha", "Beta"]} selected={["Alpha"]} onChange={onChange} />));
    expect(screen.getByRole("button", { name: /Sources \(1\)/ })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Sources \(1\)/ }));
    expect(screen.getByText("1 selected")).toBeTruthy();
    fireEvent.click(screen.getByRole("checkbox", { name: "Beta" }));
    expect(onChange).toHaveBeenLastCalledWith(["Alpha", "Beta"]);
    rerender(wrap(<SourcesDropdown sources={["Alpha", "Beta"]} selected={["Alpha", "Beta"]} onChange={onChange} />));
    if (!screen.queryByRole("group", { name: "Filter by source" })) {
      fireEvent.click(screen.getByRole("button", { name: /Sources \(2\)/ }));
    }
    fireEvent.click(screen.getByRole("button", { name: "Clear" }));
    expect(onChange).toHaveBeenLastCalledWith([]);
  });

  it("supports arrow-key navigation, Escape and click-outside dismissal", () => {
    render(wrap(<SourcesDropdown sources={["Alpha", "Beta", "Gamma"]} selected={[]} onChange={() => undefined} />));
    const trigger = screen.getByRole("button", { name: "Sources" });
    trigger.focus();
    fireEvent.keyDown(trigger, { key: "ArrowDown" });
    expect(screen.getByRole("group", { name: "Filter by source" })).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole("checkbox", { name: "Alpha" }));
    fireEvent.keyDown(screen.getByRole("group", { name: "Filter by source" }), { key: "ArrowDown" });
    expect(document.activeElement).toBe(screen.getByRole("checkbox", { name: "Beta" }));
    fireEvent.keyDown(screen.getByRole("group", { name: "Filter by source" }), { key: "Escape" });
    expect(screen.queryByRole("group", { name: "Filter by source" })).toBeNull();
    expect(document.activeElement).toBe(trigger);

    fireEvent.click(trigger);
    expect(screen.getByRole("group", { name: "Filter by source" })).toBeTruthy();
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole("group", { name: "Filter by source" })).toBeNull();
  });
});
