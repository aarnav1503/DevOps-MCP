import { describe, expect, it, vi } from 'vitest';
import {
  HealthService,
  isBlockedHostname,
  isBlockedIpAddress,
  sanitizeUrlAlias,
  validateHealthTargetUrl,
  type HostLookupFn,
  type HttpProbeFn,
} from '../../src/services/health.service.js';
import { AppError } from '../../src/utils/errors.js';

describe('SSRF protection helpers', () => {
  it.each([
    '0.0.0.0',
    '10.0.0.1',
    '100.64.0.1',
    '127.0.0.1',
    '169.254.169.254',
    '172.16.0.5',
    '192.168.1.10',
    '224.0.0.1',
    '255.255.255.255',
    '::',
    '::1',
    'fe80::1',
    'fc00::1',
    'fd12::34',
    'ff02::1',
    '::ffff:127.0.0.1',
    '::ffff:169.254.169.254',
    '::ffff:7f00:1',
  ])('blocks private, loopback, link-local, metadata, and multicast IP %s', (ip) => {
    expect(isBlockedIpAddress(ip)).toBe(true);
  });

  it.each(['93.184.216.34', '8.8.8.8', '2606:2800:220:1:248:1893:25c8:1946'])(
    'allows public IP %s',
    (ip) => {
      expect(isBlockedIpAddress(ip)).toBe(false);
    },
  );

  it.each([
    'localhost',
    'localhost.',
    'sub.localhost',
    'metadata.google.internal',
    'service.internal',
    'printer.local',
    '127.0.0.1',
    '[::1]',
  ])('blocks disallowed hostname %s', (host) => {
    expect(isBlockedHostname(host)).toBe(true);
  });

  it('validates URL schemes, credentials, and allowed ports', () => {
    const opts = { allowedPorts: new Set([80, 443]), allowPrivateTargets: false };

    expect(
      validateHealthTargetUrl('https://api.example.com/health', opts).hostname,
    ).toBe('api.example.com');

    expect(() =>
      validateHealthTargetUrl('file:///etc/passwd', opts),
    ).toThrowError(AppError);
    expect(() =>
      validateHealthTargetUrl('https://user:pass@api.example.com/health', opts),
    ).toThrowError(AppError);
    expect(() =>
      validateHealthTargetUrl('https://api.example.com:8443/health', opts),
    ).toThrowError(AppError);
    expect(() =>
      validateHealthTargetUrl('http://169.254.169.254/latest/meta-data', opts),
    ).toThrowError(AppError);
  });

  it('strips query parameters and hashes from URL aliases', () => {
    expect(
      sanitizeUrlAlias('https://api.example.com/health?token=SECRET#frag'),
    ).toBe('https://api.example.com/health');
  });
});

describe('HealthService', () => {
  const publicLookup: HostLookupFn = vi.fn(async () => [
    { address: '93.184.216.34', family: 4 as const },
  ]);

  it('classifies healthy, degraded, and unhealthy checks and tracks consecutive failures', async () => {
    let clock = 1_000;
    const probe = vi
      .fn<HttpProbeFn>()
      .mockImplementationOnce(async () => {
        clock += 100;
        return { statusCode: 200, locationHeader: null };
      })
      .mockImplementationOnce(async () => {
        clock += 2_000;
        return { statusCode: 200, locationHeader: null };
      })
      .mockImplementationOnce(async () => {
        clock += 50;
        return { statusCode: 503, locationHeader: null };
      })
      .mockImplementationOnce(async () => {
        clock += 50;
        return { statusCode: 503, locationHeader: null };
      });

    const service = new HealthService({
      services: [
        {
          name: 'api',
          url: 'https://api.example.com/health?key=SECRET_QUERY',
          expectedStatuses: [200, 204],
          degradedThresholdMs: 1_500,
          headers: { Authorization: 'Bearer SUPER_SECRET_HEADER' },
        },
        {
          name: 'disabled-svc',
          url: 'https://old.example.com/health',
          enabled: false,
        },
      ],
      lookupHost: publicLookup,
      httpProbe: probe,
      now: () => clock,
    });

    const healthy = await service.checkServiceHealth('api');
    expect(healthy).toMatchObject({
      available: true,
      state: 'healthy',
      statusCode: 200,
      consecutiveFailures: 0,
      urlAlias: 'https://api.example.com/health',
    });
    expect(JSON.stringify(healthy)).not.toContain('SECRET_QUERY');
    expect(JSON.stringify(healthy)).not.toContain('SUPER_SECRET_HEADER');

    const degraded = await service.checkServiceHealth('api');
    expect(degraded).toMatchObject({
      available: true,
      state: 'degraded',
      consecutiveFailures: 0,
    });

    const fail1 = await service.checkServiceHealth('api');
    expect(fail1).toMatchObject({
      available: false,
      state: 'unhealthy',
      statusCode: 503,
      failureReason: 'unexpected_status',
      consecutiveFailures: 1,
    });

    const fail2 = await service.checkServiceHealth('api');
    expect(fail2.consecutiveFailures).toBe(2);

    const listing = service.listServices();
    expect(listing.services).toHaveLength(2);
    expect(JSON.stringify(listing)).not.toContain('SUPER_SECRET_HEADER');
    expect(JSON.stringify(listing)).not.toContain('SECRET_QUERY');

    const summary = await service.getSummary();
    expect(summary).toMatchObject({
      total: 2,
      enabled: 1,
      disabled: 1,
      unhealthy: 1,
      overallState: 'unhealthy',
    });
    expect(summary.recentFailures).toHaveLength(2);
  });

  it('blocks DNS rebinding responses resolving to metadata or private IPs', async () => {
    const probe = vi.fn<HttpProbeFn>();
    const service = new HealthService({
      services: [{ name: 'rebind', url: 'https://rebind.example.com/health' }],
      lookupHost: vi.fn(async () => [
        { address: '169.254.169.254', family: 4 as const },
      ]),
      httpProbe: probe,
    });

    const res = await service.checkServiceHealth('rebind');
    expect(res).toMatchObject({
      available: false,
      state: 'unhealthy',
      failureReason: 'ssrf_blocked',
    });
    expect(probe).not.toHaveBeenCalled();
  });

  it('validates redirect destinations, strips headers cross-origin, and limits redirect count', async () => {
    const lookup: HostLookupFn = vi.fn(async (host) => {
      if (host === 'internal.example.com') {
        return [{ address: '10.0.0.5', family: 4 as const }];
      }
      return [{ address: '93.184.216.34', family: 4 as const }];
    });

    const capturedHeaders: Array<Record<string, string>> = [];
    const probe: HttpProbeFn = vi
      .fn<HttpProbeFn>()
      .mockImplementationOnce(async (req) => {
        capturedHeaders.push(req.headers);
        return { statusCode: 302, locationHeader: 'https://cdn.example.com/ok' };
      })
      .mockImplementationOnce(async (req) => {
        capturedHeaders.push(req.headers);
        return { statusCode: 200, locationHeader: null };
      });

    const crossOrigin = new HealthService({
      services: [
        {
          name: 'redir',
          url: 'https://api.example.com/health',
          headers: { Authorization: 'Bearer SECRET' },
        },
      ],
      lookupHost: lookup,
      httpProbe: probe,
    });

    const okRes = await crossOrigin.checkServiceHealth('redir');
    expect(okRes).toMatchObject({
      available: true,
      state: 'healthy',
      redirectCount: 1,
    });
    expect(capturedHeaders[0]?.['Authorization']).toBe('Bearer SECRET');
    expect(capturedHeaders[1]?.['Authorization']).toBeUndefined();

    const blockedRedirect = new HealthService({
      services: [{ name: 'bad', url: 'https://api.example.com/health' }],
      lookupHost: lookup,
      httpProbe: vi.fn<HttpProbeFn>(async () => ({
        statusCode: 302,
        locationHeader: 'https://internal.example.com/admin',
      })),
    });
    const blockedRes = await blockedRedirect.checkServiceHealth('bad');
    expect(blockedRes).toMatchObject({
      available: false,
      failureReason: 'ssrf_blocked',
    });

    const loopRedirect = new HealthService({
      services: [{ name: 'loop', url: 'https://api.example.com/health' }],
      maxRedirects: 2,
      lookupHost: publicLookup,
      httpProbe: vi.fn<HttpProbeFn>(async () => ({
        statusCode: 302,
        locationHeader: 'https://api.example.com/health',
      })),
    });
    const loopRes = await loopRedirect.checkServiceHealth('loop');
    expect(loopRes).toMatchObject({
      available: false,
      failureReason: 'too_many_redirects',
    });
  });

  it('handles timeouts, DNS failures, unknown services, and disabled services', async () => {
    const service = new HealthService({
      services: [
        { name: 'slow', url: 'https://slow.example.com/health' },
        { name: 'dns-bad', url: 'https://missing.example.com/health' },
        { name: 'off', url: 'https://off.example.com/health', enabled: false },
      ],
      lookupHost: vi.fn(async (host) => {
        if (host === 'missing.example.com') {
          throw new Error('ENOTFOUND');
        }
        return [{ address: '93.184.216.34', family: 4 as const }];
      }),
      httpProbe: vi.fn<HttpProbeFn>(async () => {
        const err = new Error('timeout') as Error & { code: string };
        err.code = 'ETIMEDOUT';
        throw err;
      }),
    });

    expect((await service.checkServiceHealth('slow')).failureReason).toBe(
      'timeout',
    );
    expect((await service.checkServiceHealth('dns-bad')).failureReason).toBe(
      'dns_failed',
    );
    await expect(service.checkServiceHealth('nonexistent')).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
    await expect(service.checkServiceHealth('off')).rejects.toMatchObject({
      code: 'INVALID_INPUT',
    });
  });
});
