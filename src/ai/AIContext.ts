import { createContext, useContext } from "react";
import { DEFAULT_AI_SETTINGS, type AISettings } from "./settings";

export interface AIContextValue {
  settings: AISettings;
  /** True when the selected provider can currently answer (key stored or on-device AI available). */
  ready: boolean;
  /** Replace settings after the Settings view saves or clears a key. */
  setSettings: (next: AISettings) => void;
}

export const AIContext = createContext<AIContextValue>({
  settings: DEFAULT_AI_SETTINGS,
  ready: false,
  setSettings: () => undefined,
});

export function useAIContext(): AIContextValue {
  return useContext(AIContext);
}
