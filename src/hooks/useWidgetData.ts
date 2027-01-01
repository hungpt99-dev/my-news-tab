import { useCallback, useEffect, useRef, useState } from "react";
import { fetchWidgetData } from "../services/fetchWidgetData";
import { KeyMissingError, PermissionNeededError } from "../services/fetchers/generic";
import type { ApiKeys } from "../storage/apiKeyStorage";
import { cacheKey, isFresh, lastRefreshAllAt, loadCache } from "../storage/tabStorage";
import type { GenericMapping, WidgetConfig, WidgetData } from "../types/widget";

export type WidgetState =
  | { status: "loading" }
  | {
      status: "success";
      data: WidgetData;
      fetchedAt: number;
      stale: boolean;
      /** Present when live refresh failed and stale cache is being shown. */
      error?: string;
    }
  | {
      status: "error";
      message: string;
      keyName?: string;
      needsPermission?: boolean;
      permissionOrigin?: string;
    };

const CACHE_TTL_MS = 20 * 60 * 1000;

/** Per-source key: omit widget id and generic mapping so equal sources share cache. */
function sourceKey(config: WidgetConfig): string {
  const { mapping: _mapping, ...rest } = config.params as unknown as Record<string, unknown>;
  return `${config.type}:${JSON.stringify(rest)}`;
}

function readFreshCache(config: WidgetConfig): { data: WidgetData; fetchedAt: number } | null {
  const entry = loadCache<WidgetData>(sourceKey(config));
  if (!entry) return null;
  if (!isFresh(entry.fetchedAt, CACHE_TTL_MS)) return null;
  if (entry.fetchedAt < lastRefreshAllAt()) return null;
  return entry;
}

function readStaleCache(config: WidgetConfig): { data: WidgetData; fetchedAt: number } | null {
  return loadCache<WidgetData>(sourceKey(config));
}

function writeCache(config: WidgetConfig, data: WidgetData): number {
  const fetchedAt = Date.now();
  try {
    localStorage.setItem(cacheKey(sourceKey(config)), JSON.stringify({ data, fetchedAt }));
  } catch {
    // Cache is best-effort; ignore quota errors.
  }
  return fetchedAt;
}

export interface UseWidgetDataOptions {
  apiKeys?: ApiKeys;
  /** Called once when a generic widget resolves its extraction mapping. */
  onMappingResolved?: (mapping: GenericMapping) => void;
  /** Bump to force every widget to re-read (and, with cleared caches, refetch). */
  refreshToken?: number;
}

export function useWidgetData(
  config: WidgetConfig,
  options: UseWidgetDataOptions = {},
): WidgetState & { retry: () => void } {
  const [state, setState] = useState<WidgetState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const { apiKeys, refreshToken = 0 } = options;
  const forceNext = useRef(false);
  const lastRefreshToken = useRef(refreshToken);

  // Keep the latest mapping callback in a ref so it doesn't need to be a
  // useEffect dependency (avoids re-fetch churn from changing identities).
  const onMappingResolved = useRef(options.onMappingResolved);
  onMappingResolved.current = options.onMappingResolved;

  const retry = useCallback(() => {
    // Keep the stale cache in place: if the refetch fails offline, the old copy
    // is still shown with its last-updated timestamp.
    forceNext.current = true;
    setAttempt((n) => n + 1);
  }, []);

  useEffect(() => {
    if (config.type === "unsupported") return;

    const refreshChanged = refreshToken !== lastRefreshToken.current;
    lastRefreshToken.current = refreshToken;
    const force = forceNext.current || refreshChanged;
    forceNext.current = false;

    if (!force) {
      const cached = readFreshCache(config);
      if (cached) {
        setState({ status: "success", data: cached.data, fetchedAt: cached.fetchedAt, stale: false });
        return;
      }
    }

    const controller = new AbortController();
    setState({ status: "loading" });
    fetchWidgetData(config, {
      signal: controller.signal,
      apiKeys,
      persistMapping: (mapping) => onMappingResolved.current?.(mapping),
    })
      .then((data) => {
        const fetchedAt = writeCache(config, data);
        setState({ status: "success", data, fetchedAt, stale: false });
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        if (err instanceof KeyMissingError) {
          setState({
            status: "error",
            message: `This source needs an API key named “${err.keyName}”.`,
            keyName: err.keyName,
          });
          return;
        }
        if (err instanceof PermissionNeededError) {
          setState({
            status: "error",
            message: err.message,
            needsPermission: true,
            permissionOrigin: err.originPattern,
          });
          return;
        }
        const message = err instanceof Error ? err.message : "Something went wrong";
        const stale = readStaleCache(config);
        if (stale) {
          setState({
            status: "success",
            data: stale.data,
            fetchedAt: stale.fetchedAt,
            stale: true,
            error: message,
          });
          return;
        }
        setState({ status: "error", message });
      });
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config, attempt, apiKeys, refreshToken]);

  return { ...state, retry };
}
