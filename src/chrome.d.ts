// Minimal typings for the Chrome extension APIs used by this extension.
// Keeps the extension free of the large @types/chrome dependency.

declare namespace chrome.runtime {
  interface MessageSender {
    id?: string;
    url?: string;
  }

  interface MessageEvent {
    addListener(
      callback: (
        message: unknown,
        sender: MessageSender,
        sendResponse: (response?: unknown) => void,
      ) => boolean | void,
    ): void;
  }

  const id: string;
  function getURL(path: string): string;
  function sendMessage(message: unknown): Promise<unknown>;
  const onMessage: MessageEvent;
}

declare namespace chrome.storage {
  interface StorageArea {
    get(keys?: string | string[] | Record<string, unknown> | null): Promise<Record<string, unknown>>;
    set(items: Record<string, unknown>): Promise<void>;
    remove(keys: string | string[]): Promise<void>;
    clear(): Promise<void>;
  }

  const local: StorageArea;
  const session: StorageArea;
}

declare namespace chrome.permissions {
  interface Permissions {
    origins?: string[];
    permissions?: string[];
  }
  function contains(p: Permissions): Promise<boolean>;
  function request(p: Permissions): Promise<boolean>;
  function remove(p: Permissions): Promise<boolean>;
}
