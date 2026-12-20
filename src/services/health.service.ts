import { lookup as dnsLookup } from 'node:dns/promises';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import type { Logger } from 'pino';
import { AppError } from '../utils/errors.js';

export const DEFAULT_HEALTH_TIMEOUT_MS = 5_000;
export const DEFAULT_DEGRADED_THRESHOLD_MS = 1_500;
export const DEFAULT_ALLOWED_PORTS: readonly number[] = [80, 443];
export const DEFAULT_MAX_REDIRECTS = 3;
export const MAX_RECENT_FAILURES = 20;

export type ServiceHealthState =
  | 'healthy'
  | 'degraded'
  | 'unhealthy'
  | 'unknown';

export type HealthFailureReason =
  | 'timeout'
  | 'connection_failed'
  | 'dns_failed'
  | 'unexpected_status'
  | 'ssrf_blocked'
  | 'invalid_url'
  | 'too_many_redirects'
  | 'invalid_redirect'
  | 'disabled';

export interface MonitoredServiceConfig {
  name: string;
  url: string;
  alias?: string | undefined;
  enabled?: boolean | undefined;
  expectedStatuses?: number[] | undefined;
  timeoutMs?: number | undefined;
  degradedThresholdMs?: number | undefined;
  headers?: Record<string, string> | undefined;
}

export interface NormalizedServiceListing {
  name: string;
  urlAlias: string;
  enabled: boolean;
  expectedStatuses: number[];
  timeoutMs: number;
  degradedThresholdMs: number;
  latestState: ServiceHealthState;
  lastCheckedAt: string | null;
  lastStatusCode: number | null;
  lastResponseTimeMs: number | null;
  consecutiveFailures: number;
}

export interface HealthCheckResult {
  service: string;
  urlAlias: string;
  available: boolean;
  state: Exclude<ServiceHealthState, 'unknown'>;
  statusCode: number | null;
  responseTimeMs: number;
  expectedStatuses: number[];
  redirectCount: number;
  consecutiveFailures: number;
  failureReason: HealthFailureReason | null;
  message: string;
  checkedAt: string;
}

export interface HealthFailureRecord {
  service: string;
  urlAlias: string;
  state: 'unhealthy';
  statusCode: number | null;
  responseTimeMs: number;
  failureReason: HealthFailureReason;
  message: string;
  consecutiveFailures: number;
  checkedAt: string;
}

export interface ServiceHealthSummary {
  total: number;
  enabled: number;
  disabled: number;
  healthy: number;
  degraded: number;
  unhealthy: number;
  unknown: number;
  overallState: ServiceHealthState;
  recentFailures: HealthFailureRecord[];
  timestamp: string;
}

export interface ResolvedAddress {
  address: string;
  family: 4 | 6;
}

export interface HttpProbeRequest {
  url: URL;
  resolvedAddress: ResolvedAddress;
  timeoutMs: number;
  headers: Record<string, string>;
}

export interface HttpProbeResponse {
  statusCode: number;
  locationHeader: string | null;
}

export type HostLookupFn = (hostname: string) => Promise<ResolvedAddress[]>;
export type HttpProbeFn = (
  request: HttpProbeRequest,
) => Promise<HttpProbeResponse>;

export interface HealthServiceOptions {
  services?: ReadonlyArray<MonitoredServiceConfig> | undefined;
  defaultTimeoutMs?: number | undefined;
  defaultDegradedThresholdMs?: number | undefined;
  allowedPorts?: ReadonlyArray<number> | undefined;
  allowPrivateTargets?: boolean | undefined;
  maxRedirects?: number | undefined;
  checkIntervalMs?: number | undefined;
  lookupHost?: HostLookupFn | undefined;
  httpProbe?: HttpProbeFn | undefined;
  logger?: Logger | undefined;
  now?: (() => number) | undefined;
}

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'metadata.google.internal',
  'metadata.goog',
  'instance-data',
]);

const REDIRECT_STATUS_CODES = new Set([301, 302, 303, 307, 308]);

function isBlockedIpv4(ip: string): boolean {
  const parts = ip.split('.').map((octet) => Number(octet));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts as [number, number, number, number];
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local & cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a >= 224) return true; // multicast & reserved (224.0.0.0/4, 240.0.0.0/4)
  return false;
}

function parseIpv4MappedIpv6(normalized: string): string | null {
  const dottedMatch = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i.exec(normalized);
  if (dottedMatch?.[1] !== undefined && net.isIPv4(dottedMatch[1])) {
    return dottedMatch[1];
  }

  const hexMatch = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/i.exec(normalized);
  if (hexMatch?.[1] !== undefined && hexMatch[2] !== undefined) {
    const hi = Number.parseInt(hexMatch[1], 16);
    const lo = Number.parseInt(hexMatch[2], 16);
    return `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
  }

  return null;
}

function isBlockedIpv6(rawIp: string): boolean {
  const stripped = rawIp.split('%')[0]?.toLowerCase() ?? '';
  if (stripped === '::' || stripped === '::1') {
    return true;
  }

  const mappedIpv4 = parseIpv4MappedIpv6(stripped);
  if (mappedIpv4 !== null) {
    return isBlockedIpv4(mappedIpv4);
  }

  const expandedStart = stripped.split(':')[0] ?? '';
  if (expandedStart.length > 0 && /^[0-9a-f]{1,4}$/i.test(expandedStart)) {
    const firstHextet = Number.parseInt(expandedStart, 16);
    if (firstHextet >= 0xfe80 && firstHextet <= 0xfebf) return true; // fe80::/10 link-local
    if (firstHextet >= 0xfc00 && firstHextet <= 0xfdff) return true; // fc00::/7 ULA
    if (firstHextet >= 0xff00 && firstHextet <= 0xffff) return true; // ff00::/8 multicast
  }

  return false;
}

export function isBlockedIpAddress(rawIp: string): boolean {
  const clean = rawIp.replace(/^\[|\]$/g, '').split('%')[0] ?? '';
  const ipVersion = net.isIP(clean);
  if (ipVersion === 4) {
    return isBlockedIpv4(clean);
  }
  if (ipVersion === 6) {
    return isBlockedIpv6(clean);
  }
  return true;
}

export function isBlockedHostname(hostname: string): boolean {
  const normalized = hostname
    .replace(/^\[|\]$/g, '')
    .replace(/\.+$/, '')
    .toLowerCase();

  if (normalized.length === 0) {
    return true;
  }
  if (
    BLOCKED_HOSTNAMES.has(normalized) ||
    normalized.endsWith('.localhost') ||
    normalized.endsWith('.local') ||
    normalized.endsWith('.internal')
  ) {
    return true;
  }

  if (net.isIP(normalized.split('%')[0] ?? '') !== 0) {
    return isBlockedIpAddress(normalized);
  }

  return false;
}

export function sanitizeUrlAlias(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    return `${parsed.origin}${parsed.pathname}`;
  } catch {
    return 'invalid-url';
  }
}

function effectivePort(url: URL): number {
  if (url.port.length > 0) {
    return Number(url.port);
  }
  return url.protocol === 'https:' ? 443 : 80;
}

export function validateHealthTargetUrl(
  rawUrl: string,
  options: {
    allowedPorts: ReadonlySet<number>;
    allowPrivateTargets: boolean;
  },
): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new AppError({
      code: 'INVALID_INPUT',
      message: 'Target URL is invalid.',
      expose: true,
    });
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new AppError({
      code: 'PERMISSION_DENIED',
      message: 'Only http:// and https:// URLs are permitted.',
      expose: true,
    });
  }

  if (parsed.username !== '' || parsed.password !== '') {
    throw new AppError({
      code: 'PERMISSION_DENIED',
      message: 'Embedded URL credentials are not permitted.',
      expose: true,
    });
  }

  const port = effectivePort(parsed);
  if (!Number.isInteger(port) || !options.allowedPorts.has(port)) {
    throw new AppError({
      code: 'PERMISSION_DENIED',
      message: `Port ${port} is not permitted for health checks.`,
      expose: true,
    });
  }

  if (!options.allowPrivateTargets && isBlockedHostname(parsed.hostname)) {
    throw new AppError({
      code: 'PERMISSION_DENIED',
      message:
        'Target hostname or IP address is blocked by SSRF protection policy.',
      expose: true,
    });
  }

  return parsed;
}

const defaultLookupHost: HostLookupFn = async (hostname: string) => {
  const clean = hostname.replace(/^\[|\]$/g, '');
  const ipVersion = net.isIP(clean);
  if (ipVersion === 4 || ipVersion === 6) {
    return [{ address: clean, family: ipVersion }];
  }

  const results = await dnsLookup(clean, { all: true, verbatim: true });
  return results
    .filter((entry) => entry.family === 4 || entry.family === 6)
    .map((entry) => ({
      address: entry.address,
      family: entry.family as 4 | 6,
    }));
};

/**
 * Performs a single HTTP(S) GET request pinned directly to the already-validated
 * IP address to mitigate TOCTOU DNS rebinding between validation and connect.
 */
const defaultHttpProbe: HttpProbeFn = (request) =>
  new Promise((resolve, reject) => {
    const isHttps = request.url.protocol === 'https:';
    const transport = isHttps ? https : http;
    const port = effectivePort(request.url);
    const hostname = request.url.hostname.replace(/^\[|\]$/g, '');

    let settled = false;
    const finish = (fn: () => void): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      fn();
    };

    const req = transport.request(
      {
        protocol: request.url.protocol,
        hostname,
        port,
        path: `${request.url.pathname}${request.url.search}`,
        method: 'GET',
        headers: {
          Host: request.url.host,
          'User-Agent': 'devops-mcp-healthcheck/0.1',
          Accept: '*/*',
          ...request.headers,
        },
        ...(isHttps ? { servername: hostname } : {}),
        // Pin DNS resolution to the pre-validated IP address.
        lookup: (_host, _opts, cb) => {
          cb(null, request.resolvedAddress.address, request.resolvedAddress.family);
        },
      },
      (res) => {
        const locationHeader =
          typeof res.headers.location === 'string'
            ? res.headers.location
            : null;
        const statusCode = res.statusCode ?? 0;
        // Drain body immediately so oversized responses cannot consume memory.
        res.resume();
        res.destroy();
        finish(() => resolve({ statusCode, locationHeader }));
      },
    );

    const timer = setTimeout(() => {
      const timeoutErr = new Error('Request timed out') as Error & {
        code: string;
      };
      timeoutErr.code = 'ETIMEDOUT';
      req.destroy(timeoutErr);
    }, request.timeoutMs);
    timer.unref?.();

    req.on('error', (error) => {
      finish(() => reject(error));
    });

    req.end();
  });

interface InternalServiceState {
  config: {
    name: string;
    url: string;
    urlAlias: string;
    enabled: boolean;
    expectedStatuses: number[];
    timeoutMs: number;
    degradedThresholdMs: number;
    headers: Record<string, string>;
  };
  latestState: ServiceHealthState;
  lastCheckedAt: string | null;
  lastStatusCode: number | null;
  lastResponseTimeMs: number | null;
  consecutiveFailures: number;
}

function classifyNetworkFailure(error: unknown): {
  reason: HealthFailureReason;
  message: string;
} {
  if (typeof error === 'object' && error !== null) {
    const code = (error as { code?: unknown }).code;
    if (code === 'ETIMEDOUT' || code === 'ESOCKETTIMEDOUT' || code === 'ABORT_ERR') {
      return { reason: 'timeout', message: 'Health check request timed out.' };
    }
    if (code === 'ENOTFOUND' || code === 'EAI_AGAIN') {
      return { reason: 'dns_failed', message: 'DNS resolution failed.' };
    }
  }
  return {
    reason: 'connection_failed',
    message: 'Failed to connect to target service.',
  };
}

export class HealthService {
  private readonly services = new Map<string, InternalServiceState>();
  private readonly recentFailures: HealthFailureRecord[] = [];
  private readonly allowedPorts: ReadonlySet<number>;
  private readonly allowPrivateTargets: boolean;
  private readonly maxRedirects: number;
  private readonly checkIntervalMs: number;
  private readonly lookupHost: HostLookupFn;
  private readonly httpProbe: HttpProbeFn;
  private readonly logger: Logger | undefined;
  private readonly now: () => number;
  private intervalTimer: NodeJS.Timeout | undefined;
  private periodicRunning = false;

  constructor(options: HealthServiceOptions = {}) {
    const defaultTimeoutMs = options.defaultTimeoutMs ?? DEFAULT_HEALTH_TIMEOUT_MS;
    const defaultDegradedThresholdMs =
      options.defaultDegradedThresholdMs ?? DEFAULT_DEGRADED_THRESHOLD_MS;

    this.allowedPorts = new Set(options.allowedPorts ?? DEFAULT_ALLOWED_PORTS);
    this.allowPrivateTargets = options.allowPrivateTargets ?? false;
    this.maxRedirects = Math.min(
      5,
      Math.max(0, Math.trunc(options.maxRedirects ?? DEFAULT_MAX_REDIRECTS)),
    );
    this.checkIntervalMs = Math.max(0, Math.trunc(options.checkIntervalMs ?? 0));
    this.lookupHost = options.lookupHost ?? defaultLookupHost;
    this.httpProbe = options.httpProbe ?? defaultHttpProbe;
    this.logger = options.logger;
    this.now = options.now ?? (() => Date.now());

    for (const raw of options.services ?? []) {
      const urlAlias = raw.alias?.trim() || sanitizeUrlAlias(raw.url);
      this.services.set(raw.name.toLowerCase(), {
        config: {
          name: raw.name,
          url: raw.url,
          urlAlias,
          enabled: raw.enabled ?? true,
          expectedStatuses:
            raw.expectedStatuses && raw.expectedStatuses.length > 0
              ? [...raw.expectedStatuses]
              : [200],
          timeoutMs: raw.timeoutMs ?? defaultTimeoutMs,
          degradedThresholdMs:
            raw.degradedThresholdMs ?? defaultDegradedThresholdMs,
          headers: raw.headers ? { ...raw.headers } : {},
        },
        latestState: 'unknown',
        lastCheckedAt: null,
        lastStatusCode: null,
        lastResponseTimeMs: null,
        consecutiveFailures: 0,
      });
    }
  }

  private timestampIso(): string {
    return new Date(this.now()).toISOString();
  }

  private recordFailure(record: HealthFailureRecord): void {
    this.recentFailures.unshift(record);
    if (this.recentFailures.length > MAX_RECENT_FAILURES) {
      this.recentFailures.length = MAX_RECENT_FAILURES;
    }
  }

  public startPeriodicChecks(): void {
    if (this.checkIntervalMs <= 0 || this.intervalTimer !== undefined) {
      return;
    }

    this.intervalTimer = setInterval(() => {
      if (this.periodicRunning) {
        return;
      }
      this.periodicRunning = true;
      this.checkAllEnabled()
        .catch((error: unknown) => {
          this.logger?.warn({ err: error }, 'Periodic health check cycle failed');
        })
        .finally(() => {
          this.periodicRunning = false;
        });
    }, this.checkIntervalMs);
    this.intervalTimer.unref?.();
  }

  public stopPeriodicChecks(): void {
    if (this.intervalTimer !== undefined) {
      clearInterval(this.intervalTimer);
      this.intervalTimer = undefined;
    }
  }

  public listServices(options: { includeDisabled?: boolean | undefined } = {}): {
    services: NormalizedServiceListing[];
    timestamp: string;
  } {
    const includeDisabled = options.includeDisabled ?? true;
    const list: NormalizedServiceListing[] = [];

    for (const entry of this.services.values()) {
      if (!includeDisabled && !entry.config.enabled) {
        continue;
      }
      list.push({
        name: entry.config.name,
        urlAlias: entry.config.urlAlias,
        enabled: entry.config.enabled,
        expectedStatuses: [...entry.config.expectedStatuses],
        timeoutMs: entry.config.timeoutMs,
        degradedThresholdMs: entry.config.degradedThresholdMs,
        latestState: entry.latestState,
        lastCheckedAt: entry.lastCheckedAt,
        lastStatusCode: entry.lastStatusCode,
        lastResponseTimeMs: entry.lastResponseTimeMs,
        consecutiveFailures: entry.consecutiveFailures,
      });
    }

    list.sort((a, b) => a.name.localeCompare(b.name));
    return {
      services: list,
      timestamp: this.timestampIso(),
    };
  }

  public async checkServiceHealth(serviceName: string): Promise<HealthCheckResult> {
    const normalizedName = serviceName.trim().toLowerCase();
    const entry = this.services.get(normalizedName);

    if (entry === undefined) {
      throw new AppError({
        code: 'NOT_FOUND',
        message: 'Requested service is not configured for monitoring.',
        expose: true,
      });
    }

    if (!entry.config.enabled) {
      throw new AppError({
        code: 'INVALID_INPUT',
        message: 'Requested service is currently disabled.',
        expose: true,
      });
    }

    const startedMs = this.now();
    const checkedAt = new Date(startedMs).toISOString();
    const initialOrigin = (() => {
      try {
        return new URL(entry.config.url).origin;
      } catch {
        return '';
      }
    })();

    const finalizeFailure = (
      failureReason: HealthFailureReason,
      message: string,
      statusCode: number | null,
      redirectCount: number,
    ): HealthCheckResult => {
      const responseTimeMs = Math.max(0, this.now() - startedMs);
      entry.consecutiveFailures++;
      entry.latestState = 'unhealthy';
      entry.lastCheckedAt = checkedAt;
      entry.lastStatusCode = statusCode;
      entry.lastResponseTimeMs = responseTimeMs;

      this.recordFailure({
        service: entry.config.name,
        urlAlias: entry.config.urlAlias,
        state: 'unhealthy',
        statusCode,
        responseTimeMs,
        failureReason,
        message,
        consecutiveFailures: entry.consecutiveFailures,
        checkedAt,
      });

      this.logger?.warn(
        {
          service: entry.config.name,
          failureReason,
          statusCode,
          consecutiveFailures: entry.consecutiveFailures,
        },
        'Service health check failed',
      );

      return {
        service: entry.config.name,
        urlAlias: entry.config.urlAlias,
        available: false,
        state: 'unhealthy',
        statusCode,
        responseTimeMs,
        expectedStatuses: [...entry.config.expectedStatuses],
        redirectCount,
        consecutiveFailures: entry.consecutiveFailures,
        failureReason,
        message,
        checkedAt,
      };
    };

    let currentUrlStr = entry.config.url;
    let redirectCount = 0;

    while (true) {
      let currentUrl: URL;
      try {
        currentUrl = validateHealthTargetUrl(currentUrlStr, {
          allowedPorts: this.allowedPorts,
          allowPrivateTargets: this.allowPrivateTargets,
        });
      } catch (error) {
        if (error instanceof AppError && error.code === 'PERMISSION_DENIED') {
          return finalizeFailure('ssrf_blocked', error.toPublicMessage(), null, redirectCount);
        }
        return finalizeFailure('invalid_url', 'Target URL is invalid.', null, redirectCount);
      }

      let resolvedAddresses: ResolvedAddress[];
      try {
        resolvedAddresses = await this.lookupHost(currentUrl.hostname);
      } catch {
        return finalizeFailure('dns_failed', 'DNS resolution failed.', null, redirectCount);
      }

      if (resolvedAddresses.length === 0) {
        return finalizeFailure('dns_failed', 'DNS resolution returned no addresses.', null, redirectCount);
      }

      if (!this.allowPrivateTargets) {
        for (const addr of resolvedAddresses) {
          if (isBlockedIpAddress(addr.address)) {
            return finalizeFailure(
              'ssrf_blocked',
              'Resolved IP address is blocked by SSRF protection policy.',
              null,
              redirectCount,
            );
          }
        }
      }

      const elapsedSoFar = Math.max(0, this.now() - startedMs);
      const remainingTimeout = entry.config.timeoutMs - elapsedSoFar;
      if (remainingTimeout <= 0) {
        return finalizeFailure('timeout', 'Health check request timed out.', null, redirectCount);
      }

      // Only send configured custom headers to the original service origin.
      const headers =
        currentUrl.origin === initialOrigin ? entry.config.headers : {};

      let response: HttpProbeResponse;
      try {
        response = await this.httpProbe({
          url: currentUrl,
          resolvedAddress: resolvedAddresses[0]!,
          timeoutMs: remainingTimeout,
          headers,
        });
      } catch (error) {
        const classified = classifyNetworkFailure(error);
        return finalizeFailure(
          classified.reason,
          classified.message,
          null,
          redirectCount,
        );
      }

      if (
        REDIRECT_STATUS_CODES.has(response.statusCode) &&
        response.locationHeader !== null
      ) {
        if (redirectCount >= this.maxRedirects) {
          return finalizeFailure(
            'too_many_redirects',
            `Exceeded maximum redirect limit (${this.maxRedirects}).`,
            response.statusCode,
            redirectCount,
          );
        }
        try {
          currentUrlStr = new URL(
            response.locationHeader,
            currentUrl,
          ).toString();
        } catch {
          return finalizeFailure(
            'invalid_redirect',
            'Service returned an invalid redirect location.',
            response.statusCode,
            redirectCount,
          );
        }
        redirectCount++;
        continue;
      }

      const responseTimeMs = Math.max(0, this.now() - startedMs);
      if (!entry.config.expectedStatuses.includes(response.statusCode)) {
        return finalizeFailure(
          'unexpected_status',
          `Received unexpected HTTP status ${response.statusCode}.`,
          response.statusCode,
          redirectCount,
        );
      }

      const state: 'healthy' | 'degraded' =
        responseTimeMs > entry.config.degradedThresholdMs
          ? 'degraded'
          : 'healthy';

      entry.consecutiveFailures = 0;
      entry.latestState = state;
      entry.lastCheckedAt = checkedAt;
      entry.lastStatusCode = response.statusCode;
      entry.lastResponseTimeMs = responseTimeMs;

      return {
        service: entry.config.name,
        urlAlias: entry.config.urlAlias,
        available: true,
        state,
        statusCode: response.statusCode,
        responseTimeMs,
        expectedStatuses: [...entry.config.expectedStatuses],
        redirectCount,
        consecutiveFailures: 0,
        failureReason: null,
        message:
          state === 'degraded'
            ? `Service responded with HTTP ${response.statusCode} but exceeded degraded latency threshold (${entry.config.degradedThresholdMs}ms).`
            : `Service is healthy (HTTP ${response.statusCode}).`,
        checkedAt,
      };
    }
  }

  public async checkAllEnabled(): Promise<HealthCheckResult[]> {
    const names = [...this.services.values()]
      .filter((entry) => entry.config.enabled)
      .map((entry) => entry.config.name);

    const results = await Promise.all(
      names.map((name) => this.checkServiceHealth(name)),
    );
    return results;
  }

  public async getSummary(
    options: { checkNow?: boolean | undefined } = {},
  ): Promise<ServiceHealthSummary> {
    if (options.checkNow === true) {
      await this.checkAllEnabled();
    }

    let enabled = 0;
    let disabled = 0;
    let healthy = 0;
    let degraded = 0;
    let unhealthy = 0;
    let unknown = 0;

    for (const entry of this.services.values()) {
      if (!entry.config.enabled) {
        disabled++;
        continue;
      }
      enabled++;
      switch (entry.latestState) {
        case 'healthy':
          healthy++;
          break;
        case 'degraded':
          degraded++;
          break;
        case 'unhealthy':
          unhealthy++;
          break;
        case 'unknown':
          unknown++;
          break;
      }
    }

    let overallState: ServiceHealthState = 'unknown';
    if (unhealthy > 0) {
      overallState = 'unhealthy';
    } else if (degraded > 0) {
      overallState = 'degraded';
    } else if (healthy > 0 && unknown === 0) {
      overallState = 'healthy';
    } else if (healthy > 0) {
      overallState = 'degraded';
    }

    return {
      total: this.services.size,
      enabled,
      disabled,
      healthy,
      degraded,
      unhealthy,
      unknown,
      overallState,
      recentFailures: [...this.recentFailures],
      timestamp: this.timestampIso(),
    };
  }
}
