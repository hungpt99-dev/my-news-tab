import { describe, expect, it } from "vitest";
import {
  DEFAULT_SHORTCUTS,
  comboFromEvent,
  findShortcutConflict,
  findShortcutConflicts,
  matchesShortcut,
  normalizeShortcut,
  sanitizeShortcuts,
} from "./shortcuts";

describe("shortcut helpers", () => {
  it("normalizes stored combos and event combos consistently", () => {
    expect(normalizeShortcut("Ctrl+Shift+N")).toBe("mod+shift+n");
    expect(normalizeShortcut("Cmd+K")).toBe("mod+k");
    expect(normalizeShortcut("mod+")).toBeNull();
    expect(normalizeShortcut("Shift+Ctrl+Alt+K")).toBe("mod+alt+shift+k");
    expect(comboFromEvent({ key: "N", ctrlKey: true, metaKey: false, altKey: false, shiftKey: true })).toBe(
      "mod+shift+n",
    );
    expect(comboFromEvent({ key: "Meta", ctrlKey: false, metaKey: true, altKey: false, shiftKey: false })).toBeNull();
  });

  it("matches events and detects conflicts with other actions", () => {
    const event = { key: "k", ctrlKey: true, metaKey: false, altKey: false, shiftKey: false } as KeyboardEvent;
    expect(matchesShortcut(event, "mod+k")).toBe(true);
    expect(matchesShortcut(event, "mod+j")).toBe(false);
    expect(findShortcutConflict(DEFAULT_SHORTCUTS, "focusSearch", "ctrl+k")).toBe("commandPalette");
    expect(findShortcutConflict(DEFAULT_SHORTCUTS, "commandPalette", "mod+k")).toBeNull();
    const withConflict = { ...DEFAULT_SHORTCUTS, focusSearch: "mod+k" };
    expect(findShortcutConflicts(withConflict).map((c) => c.action)).toContain("focusSearch");
  });

  it("sanitizes invalid or missing shortcut entries", () => {
    const sanitized = sanitizeShortcuts({ commandPalette: "Ctrl+K", focusSearch: "mod+" });
    expect(sanitized.commandPalette).toBe("mod+k");
    expect(sanitized.focusSearch).toBe(DEFAULT_SHORTCUTS.focusSearch);
    expect(sanitized.goFeed).toBe(DEFAULT_SHORTCUTS.goFeed);
  });
});
