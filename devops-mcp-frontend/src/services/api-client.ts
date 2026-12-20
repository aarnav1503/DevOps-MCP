import { getEffectiveApiBaseUrl } from "@/utils/settings";
import type { ApiEnvelope, ApiMeta } from "@/types/api";

export type ApiErrorKind = "network" | "http" | "envelope";

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly kind: ApiErrorKind,
    public readonly status?: number,
    public readonly code?: string,
    public readonly requestId?: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export interface ApiResult<T> {
  data: T;
  meta: ApiMeta;
}

type Query = Record<string, string | number | boolean | undefined | null>;

function buildUrl(path: string, query?: Query) {
  const url = new URL(`${getEffectiveApiBaseUrl()}${path.startsWith("/") ? path : `/${path}`}`);
  if (query) {
    for (const [k, v] of Object.entries(query)) {
      if (v !== undefined && v !== null && v !== "") url.searchParams.set(k, String(v));
    }
  }
  return url.toString();
}

export async function apiGet<T>(
  path: string,
  options: { query?: Query; signal?: AbortSignal } = {},
): Promise<ApiResult<T>> {
  let res: Response;
  try {
    res = await fetch(buildUrl(path, options.query), {
      headers: { Accept: "application/json" },
      signal: options.signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") throw err;
    throw new ApiError(
      `Cannot reach the DevOps MCP backend at ${getEffectiveApiBaseUrl()}. Check that it is running and your API base URL is correct.`,
      "network",
    );
  }

  let body: ApiEnvelope<T> | undefined;
  try {
    body = (await res.json()) as ApiEnvelope<T>;
  } catch {
    /* non-JSON body */
  }

  if (!res.ok || !body || body.ok !== true) {
    const failure = body && body.ok === false ? body : undefined;
    throw new ApiError(
      failure?.error?.message ?? `Request failed with status ${res.status}`,
      res.ok ? "envelope" : "http",
      res.status,
      failure?.error?.code,
      failure?.meta?.requestId,
    );
  }

  return { data: body.data, meta: body.meta };
}
