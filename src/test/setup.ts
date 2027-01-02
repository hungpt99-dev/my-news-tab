import { afterEach, beforeEach } from "vitest";
import { cleanup } from "@testing-library/react";

function createMemoryStorage(): Storage {
  const data = new Map<string, string>();
  const storage: Storage = {
    get length() {
      return data.size;
    },
    clear() {
      data.clear();
    },
    getItem(key: string) {
      return data.has(key) ? (data.get(key) as string) : null;
    },
    key(index: number) {
      return [...data.keys()][index] ?? null;
    },
    removeItem(key: string) {
      data.delete(key);
    },
    setItem(key: string, value: string) {
      data.set(key, String(value));
    },
  };
  return storage;
}

// Node 26 ships a global `localStorage` that is undefined without --localstorage-file and
// can shadow jsdom's implementation. Use jsdom's storage when present, else a deterministic shim.
function storageAvailable(): boolean {
  try {
    return typeof window !== "undefined" && Boolean(window.localStorage) && typeof window.localStorage.getItem === "function";
  } catch {
    return false;
  }
}

const testStorage: Storage = storageAvailable() ? window.localStorage : createMemoryStorage();
for (const target of [globalThis, typeof window !== "undefined" ? window : undefined]) {
  if (!target) continue;
  Object.defineProperty(target, "localStorage", { value: testStorage, configurable: true, writable: true });
}

beforeEach(() => {
  testStorage.clear();
});

afterEach(() => {
  cleanup();
  testStorage.clear();
  Reflect.deleteProperty(globalThis, "LanguageModel");
  Reflect.deleteProperty(globalThis, "chrome");
});

export {};
