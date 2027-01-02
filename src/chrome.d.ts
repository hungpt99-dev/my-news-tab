// Minimal typings for the Chrome extension APIs we use, so we don't need the
// full @types/chrome dependency.

declare namespace chrome.permissions {
  interface Permissions {
    origins?: string[];
    permissions?: string[];
  }
  function contains(p: Permissions): Promise<boolean>;
  function request(p: Permissions): Promise<boolean>;
  function remove(p: Permissions): Promise<boolean>;
}

declare namespace chrome.storage {
  interface StorageArea {
    get(keys: string | string[] | null): Promise<Record<string, unknown>>;
    set(items: Record<string, unknown>): Promise<void>;
    remove(keys: string | string[]): Promise<void>;
  }
  const local: StorageArea;
}

declare namespace chrome.i18n {
  function getUILanguage(): string;
}

// ---- Chrome built-in Prompt API (developer.chrome.com/docs/ai/prompt-api, Oct 2026) ----

type LanguageModelAvailability = "available" | "downloadable" | "downloading" | "unavailable";

interface LanguageModelTextPart {
  type: "text";
  languages?: string[];
}

interface LanguageModelCreateOptions {
  expectedInputs?: LanguageModelTextPart[];
  expectedOutputs?: LanguageModelTextPart[];
  initialPrompts?: { role: "system" | "user" | "assistant"; content: string }[];
  signal?: AbortSignal;
  temperature?: number;
  topK?: number;
}

interface LanguageModelSession {
  prompt(input: string | { role: "user" | "assistant"; content: string }[]): Promise<string>;
  destroy?: () => void;
}

interface LanguageModelStatic {
  availability(options?: LanguageModelCreateOptions): Promise<LanguageModelAvailability>;
  create(options?: LanguageModelCreateOptions): Promise<LanguageModelSession>;
}

declare const LanguageModel: LanguageModelStatic | undefined;
