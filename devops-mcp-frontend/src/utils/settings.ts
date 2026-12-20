import { z } from "zod";
import { env } from "./env";

export const PREFERENCES_STORAGE_KEY = "devops-mcp-preferences";

export const VALID_REFRESH_INTERVALS = [0, 10_000, 30_000, 60_000] as const;
export type RefreshIntervalPref = (typeof VALID_REFRESH_INTERVALS)[number];

const preferencesSchema = z.object({
  apiBaseUrlOverride: z.string().optional(),
  defaultRefreshInterval: z
    .union([z.literal(0), z.literal(10_000), z.literal(30_000), z.literal(60_000)])
    .optional(),
});

export interface AppPreferences {
  apiBaseUrlOverride: string | null;
  defaultRefreshInterval: RefreshIntervalPref;
}

type Listener = () => void;
const listeners = new Set<Listener>();

export function subscribePreferences(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function notifyListeners() {
  for (const listener of listeners) {
    listener();
  }
}

export function validateApiBaseUrl(
  raw: string,
): { ok: true; value: string } | { ok: false; error: string } {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return { ok: false, error: "API base URL cannot be empty." };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: "Enter a valid URL (e.g., http://localhost:3000)." };
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return { ok: false, error: "Only http:// and https:// URLs are supported." };
  }
  if (parsed.username !== "" || parsed.password !== "") {
    return { ok: false, error: "Embedded credentials in URLs are not permitted." };
  }
  if (parsed.search !== "" || parsed.hash !== "") {
    return { ok: false, error: "Remove query parameters and fragments from the API base URL." };
  }
  return { ok: true, value: `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, "") };
}

export function loadPreferences(): AppPreferences {
  try {
    const raw = window.localStorage.getItem(PREFERENCES_STORAGE_KEY);
    if (!raw) {
      return { apiBaseUrlOverride: null, defaultRefreshInterval: 30_000 };
    }
    const parsedJson = JSON.parse(raw) as unknown;
    const result = preferencesSchema.safeParse(parsedJson);
    if (!result.success) {
      return { apiBaseUrlOverride: null, defaultRefreshInterval: 30_000 };
    }

    let validOverride: string | null = null;
    if (result.data.apiBaseUrlOverride) {
      const checked = validateApiBaseUrl(result.data.apiBaseUrlOverride);
      if (checked.ok) validOverride = checked.value;
    }

    return {
      apiBaseUrlOverride: validOverride,
      defaultRefreshInterval: result.data.defaultRefreshInterval ?? 30_000,
    };
  } catch {
    return { apiBaseUrlOverride: null, defaultRefreshInterval: 30_000 };
  }
}

export function savePreferences(next: AppPreferences): void {
  try {
    const payload: Record<string, unknown> = {
      defaultRefreshInterval: next.defaultRefreshInterval,
    };
    if (next.apiBaseUrlOverride) {
      payload["apiBaseUrlOverride"] = next.apiBaseUrlOverride;
    }
    window.localStorage.setItem(PREFERENCES_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    /* ignore storage quota / privacy mode failures */
  }
  notifyListeners();
}

export function resetPreferences(): void {
  try {
    window.localStorage.removeItem(PREFERENCES_STORAGE_KEY);
  } catch {
    /* ignore storage errors */
  }
  notifyListeners();
}

export function getEffectiveApiBaseUrl(): string {
  return loadPreferences().apiBaseUrlOverride ?? env.apiBaseUrl;
}

export function getDefaultRefreshInterval(): RefreshIntervalPref {
  return loadPreferences().defaultRefreshInterval;
}
