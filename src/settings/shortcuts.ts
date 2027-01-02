export const SHORTCUT_ACTIONS = [
  "commandPalette",
  "focusSearch",
  "newTopic",
  "refreshAll",
  "goFeed",
  "goTopics",
  "goSaved",
  "goSettings",
] as const;

export type ShortcutAction = (typeof SHORTCUT_ACTIONS)[number];
export type Shortcuts = Record<ShortcutAction, string>;

export const DEFAULT_SHORTCUTS: Shortcuts = {
  commandPalette: "mod+k",
  focusSearch: "/",
  newTopic: "mod+shift+n",
  refreshAll: "mod+shift+r",
  goFeed: "mod+1",
  goTopics: "mod+2",
  goSaved: "mod+3",
  goSettings: "mod+,",
};

const MODIFIER_ALIASES: Record<string, string> = {
  ctrl: "mod",
  control: "mod",
  cmd: "mod",
  command: "mod",
  meta: "mod",
  option: "alt",
  esc: "escape",
};

const MODIFIER_KEYS = new Set(["mod", "alt", "shift"]);

/** Normalize a stored shortcut such as "Ctrl+K" or "Mod+Shift+N". */
export function normalizeShortcut(combo: string): string | null {
  if (typeof combo !== "string") return null;
  const raw = combo.split("+").map((part) => part.trim().toLowerCase());
  if (raw.length === 0 || raw.some((part) => !part)) return null;
  const modifiers = new Set<string>();
  let key = "";
  for (const part of raw) {
    const normalized = MODIFIER_ALIASES[part] ?? part;
    if (MODIFIER_KEYS.has(normalized)) {
      modifiers.add(normalized);
    } else {
      if (key) return null;
      key = normalized === " " ? "space" : normalized;
    }
  }
  if (!key) return null;
  const ordered = ["mod", "alt", "shift"].filter((m) => modifiers.has(m));
  return [...ordered, key].join("+");
}

/** Convert a keyboard event to the same normalized combo format. */
export function comboFromEvent(event: Pick<KeyboardEvent, "key" | "ctrlKey" | "metaKey" | "altKey" | "shiftKey">): string | null {
  if (["Control", "Meta", "Alt", "Shift"].includes(event.key)) return null;
  const parts: string[] = [];
  if (event.ctrlKey || event.metaKey) parts.push("mod");
  if (event.altKey) parts.push("alt");
  if (event.shiftKey) parts.push("shift");
  let key = event.key;
  if (key === " ") key = "space";
  else if (key.length === 1) key = key.toLowerCase();
  else key = key.toLowerCase();
  if (!key) return null;
  parts.push(key);
  return normalizeShortcut(parts.join("+"));
}

export function matchesShortcut(event: KeyboardEvent, combo: string): boolean {
  const expected = normalizeShortcut(combo);
  if (!expected) return false;
  const actual = comboFromEvent(event);
  return actual !== null && actual === expected;
}

/** Return the other action already using this combo, if any. */
export function findShortcutConflict(
  shortcuts: Shortcuts,
  action: ShortcutAction,
  combo: string,
): ShortcutAction | null {
  const normalized = normalizeShortcut(combo);
  if (!normalized) return null;
  for (const other of SHORTCUT_ACTIONS) {
    if (other === action) continue;
    if (normalizeShortcut(shortcuts[other]) === normalized) return other;
  }
  return null;
}

/** All duplicate shortcut pairs, for validation of JSON edits. */
export function findShortcutConflicts(shortcuts: Shortcuts): { action: ShortcutAction; other: ShortcutAction; combo: string }[] {
  const seen = new Map<string, ShortcutAction>();
  const conflicts: { action: ShortcutAction; other: ShortcutAction; combo: string }[] = [];
  for (const action of SHORTCUT_ACTIONS) {
    const normalized = normalizeShortcut(shortcuts[action]);
    if (!normalized) continue;
    const existing = seen.get(normalized);
    if (existing) conflicts.push({ action, other: existing, combo: normalized });
    else seen.set(normalized, action);
  }
  return conflicts;
}

export function sanitizeShortcuts(raw: unknown, base: Shortcuts = DEFAULT_SHORTCUTS): Shortcuts {
  const out: Shortcuts = { ...base };
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const action of SHORTCUT_ACTIONS) {
    const value = (raw as Record<string, unknown>)[action];
    if (typeof value !== "string") continue;
    const normalized = normalizeShortcut(value);
    if (normalized) out[action] = normalized;
  }
  return out;
}
