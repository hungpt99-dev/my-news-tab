import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { I18nContext, createTranslator } from "../i18n";
import { CommandPalette } from "./CommandPalette";

const wrap = (ui: React.ReactNode) => (
  <I18nContext.Provider value={{ language: "en", region: "US", t: createTranslator("en") }}>{ui}</I18nContext.Provider>
);

describe("CommandPalette", () => {
  it("filters commands, runs the active item with Enter and closes with Escape", async () => {
    const onClose = vi.fn();
    const feed = vi.fn();
    const refresh = vi.fn();
    render(
      wrap(
        <CommandPalette
          open
          onClose={onClose}
          commands={[
            { id: "feed", label: "Go to Feed", run: feed },
            { id: "refresh", label: "Refresh all", run: refresh },
          ]}
        />,
      ),
    );
    const input = screen.getByRole("textbox", { name: "Command palette" });
    await waitFor(() => expect(document.activeElement).toBe(input));
    fireEvent.change(input, { target: { value: "refresh" } });
    expect(screen.queryByRole("option", { name: /Go to Feed/ })).toBeNull();
    fireEvent.keyDown(input, { key: "ArrowDown" });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(feed).not.toHaveBeenCalled();
    fireEvent.keyDown(input, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("shows an empty state when nothing matches", () => {
    render(
      wrap(
        <CommandPalette
          open
          onClose={() => undefined}
          commands={[{ id: "feed", label: "Go to Feed", run: () => undefined }]}
        />,
      ),
    );
    fireEvent.change(screen.getByRole("textbox", { name: "Command palette" }), {
      target: { value: "zzz" },
    });
    expect(screen.getByText("No matching commands")).toBeTruthy();
  });
});
