import { AIError, type AIProviderId, type ChatMessage, type CompleteOptions, type KeyedProviderId } from "./types";
import { getProvider } from "./providers";
import { resolveActiveProvider, type AISettings, getApiKey } from "./settings";

/** Run a completion with the currently selected provider. Throws AIError. */
export async function completeWithSettings(
  settings: AISettings,
  messages: ChatMessage[],
  opts: CompleteOptions = {},
): Promise<string> {
  const { provider, config } = await resolveActiveProvider(settings);
  if (!provider.requiresKey && provider.isAvailable) {
    if (!(await provider.isAvailable(opts.language))) throw new AIError("unavailable");
  }
  return provider.complete(messages, opts, config);
}

/**
 * "Test key" action. Uses the typed key when provided, otherwise a stored key.
 * Call from a user gesture after requesting the provider's host permission.
 */
export async function testProviderConnection(params: {
  providerId: AIProviderId;
  apiKey?: string;
  model?: string;
  language?: CompleteOptions["language"];
  signal?: AbortSignal;
}): Promise<void> {
  const provider = getProvider(params.providerId);
  let apiKey = params.apiKey?.trim();
  if (provider.requiresKey && !apiKey) {
    apiKey = await getApiKey(provider.id as KeyedProviderId);
  }
  if (provider.requiresKey && !apiKey) throw new AIError("missing_key");
  if (!provider.requiresKey && provider.isAvailable) {
    if (!(await provider.isAvailable(params.language))) throw new AIError("unavailable");
  }
  await provider.testKey(
    { apiKey, model: params.model?.trim() || provider.defaultModel },
    params.signal,
    params.language,
  );
}
