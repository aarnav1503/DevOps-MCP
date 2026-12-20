import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import type { DockerService } from '../../src/services/docker.service.js';
import {
  classifyLogSeverity,
  computeErrorFingerprint,
  correlateEvents,
  createFileLogSource,
  detectErrorSpikes,
  groupRepeatedErrors,
  LogsService,
  normalizeLogTimestamp,
  parseRawLogLine,
  readFileTail,
  redactLogMessage,
  type LogSourceAdapter,
} from '../../src/services/logs.service.js';
import { AppError } from '../../src/utils/errors.js';

describe('log parsing, classification, normalization, and redaction', () => {
  it('classifies numeric Pino levels, string hints, and plain text patterns', () => {
    expect(classifyLogSeverity('hello', 10)).toBe('DEBUG');
    expect(classifyLogSeverity('hello', 30)).toBe('INFO');
    expect(classifyLogSeverity('hello', 40)).toBe('WARN');
    expect(classifyLogSeverity('hello', 50)).toBe('ERROR');
    expect(classifyLogSeverity('hello', 60)).toBe('FATAL');
    expect(classifyLogSeverity('msg', 'critical')).toBe('FATAL');
    expect(classifyLogSeverity('Unhandled exception in worker')).toBe('ERROR');
    expect(classifyLogSeverity('stderr notice', undefined, 'stderr')).toBe('WARN');
    expect(classifyLogSeverity('plain info message')).toBe('INFO');
  });

  it('normalizes ISO strings, Unix seconds, and Unix milliseconds', () => {
    expect(normalizeLogTimestamp('2026-01-01 10:00:00Z')).toBe(
      '2026-01-01T10:00:00.000Z',
    );
    expect(normalizeLogTimestamp(1_700_000_000)).toBe(
      '2023-11-14T22:13:20.000Z',
    );
    expect(normalizeLogTimestamp(1_700_000_000_000)).toBe(
      '2023-11-14T22:13:20.000Z',
    );
    expect(normalizeLogTimestamp('not-a-timestamp')).toBeNull();
  });

  it('redacts tokens, credentials, auth headers, and private keys', () => {
    const raw =
      'Authorization: Bearer abcdefghijkl12345 url=https://admin:pass123@db.local ' +
      'ghp_abcdefghijklmnopqrstuvwxyz123456 ' +
      'password=mysecret {"api_key":"topsecretkey"} ' +
      '-----BEGIN RSA PRIVATE KEY-----secret-----END RSA PRIVATE KEY-----';

    const redacted = redactLogMessage(raw);
    expect(redacted).not.toContain('abcdefghijkl12345');
    expect(redacted).not.toContain('pass123');
    expect(redacted).not.toContain('ghp_abcdefghijklmnopqrstuvwxyz123456');
    expect(redacted).not.toContain('mysecret');
    expect(redacted).not.toContain('topsecretkey');
    expect(redacted).not.toContain('-----BEGIN RSA PRIVATE KEY-----secret');
    expect(redacted).toContain('[REDACTED]');
  });

  it('parses structured JSON/Pino lines and plain-text timestamped lines', () => {
    const jsonEntry = parseRawLogLine(
      JSON.stringify({
        level: 50,
        time: '2026-02-01T12:00:00.000Z',
        msg: 'DB connection failed password=supersecret',
      }),
      { source: 'file:app.log', sourceType: 'file', stream: 'file' },
    );

    expect(jsonEntry).toMatchObject({
      severity: 'ERROR',
      timestamp: '2026-02-01T12:00:00.000Z',
      message: 'DB connection failed password=[REDACTED]',
    });

    const plainEntry = parseRawLogLine(
      '2026-02-01T12:05:00.000Z WARN Disk usage high',
      { source: 'docker:api', sourceType: 'docker', stream: 'stderr' },
    );
    expect(plainEntry).toMatchObject({
      severity: 'WARN',
      timestamp: '2026-02-01T12:05:00.000Z',
      message: 'WARN Disk usage high',
    });
  });

  it('computes stable fingerprints for repeated errors with volatile IDs', () => {
    const fp1 = computeErrorFingerprint(
      'Failed request 550e8400-e29b-41d4-a716-446655440000 from 10.0.0.1 after 450ms',
    );
    const fp2 = computeErrorFingerprint(
      'Failed request 123e4567-e89b-12d3-a456-426614174000 from 192.168.1.9 after 890ms',
    );
    expect(fp1).toBe(fp2);
  });
});

describe('file log source security and bounds', () => {
  it('reads only the tail of large files without crashing and drops truncated leading line', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'devops-mcp-logs-'));
    try {
      const file = join(dir, 'app.log');
      writeFileSync(
        file,
        'line-one-very-long-content\nline-two\nline-three\n',
        'utf8',
      );
      const tail = await readFileTail(file, 22);
      expect(tail).toContain('line-three');
      expect(tail).not.toContain('line-one');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('reads configured directory logs, warns on missing paths, and rejects null bytes', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'devops-mcp-logs-dir-'));
    try {
      writeFileSync(
        join(dir, 'api.log'),
        '2026-03-01T00:00:00.000Z ERROR token=abc123 boom\n',
        'utf8',
      );
      writeFileSync(join(dir, 'ignored.exe'), 'binary', 'utf8');

      const source = createFileLogSource({
        allowedDirs: [dir, join(dir, 'does-not-exist')],
        allowedFiles: ['bad\0path.log'],
      });
      const result = await source.read({});
      expect(result.sourcesQueried).toEqual(['file:api.log']);
      expect(result.entries).toHaveLength(1);
      expect(result.entries[0]?.message).not.toContain('abc123');
      expect(result.warnings.length).toBeGreaterThanOrEqual(2);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('incident investigation helpers and LogsService', () => {
  const customSource: LogSourceAdapter = {
    id: 'custom-test',
    type: 'custom',
    async read() {
      return {
        sourcesQueried: ['docker:api', 'file:app.log'],
        warnings: [],
        entries: [
          parseRawLogLine('2026-03-01T10:00:10.000Z INFO startup ok', {
            source: 'docker:api',
            sourceType: 'docker',
            stream: 'stdout',
          })!,
          parseRawLogLine('2026-03-01T10:00:20.000Z ERROR DB timeout host 10.0.0.1', {
            source: 'docker:api',
            sourceType: 'docker',
            stream: 'stderr',
          })!,
          parseRawLogLine('2026-03-01T10:06:05.000Z ERROR DB timeout host 10.0.0.2', {
            source: 'docker:api',
            sourceType: 'docker',
            stream: 'stderr',
          })!,
          parseRawLogLine('2026-03-01T10:06:10.000Z ERROR DB timeout host 10.0.0.3', {
            source: 'docker:api',
            sourceType: 'docker',
            stream: 'stderr',
          })!,
          parseRawLogLine('2026-03-01T10:06:15.000Z ERROR DB timeout host 10.0.0.4', {
            source: 'file:app.log',
            sourceType: 'file',
            stream: 'file',
          })!,
          parseRawLogLine('2026-03-01T10:06:20.000Z FATAL process crash', {
            source: 'file:app.log',
            sourceType: 'file',
            stream: 'file',
          })!,
        ],
      };
    },
  };

  it('groups repeated errors, detects spikes, and correlates cross-source events', async () => {
    const data = await customSource.read({});
    const grouped = groupRepeatedErrors(data.entries);
    expect(grouped[0]).toMatchObject({
      severity: 'ERROR',
      count: 4,
      sources: ['docker:api', 'file:app.log'],
    });

    const spikes = detectErrorSpikes(data.entries, 5);
    expect(spikes).toHaveLength(1);
    expect(spikes[0]).toMatchObject({
      errorCount: 4,
      ratio: 4,
    });

    const clusters = correlateEvents(data.entries, 60);
    expect(clusters.length).toBeGreaterThanOrEqual(1);
    expect(clusters[0]?.sources).toEqual(['docker:api', 'file:app.log']);
  });

  it('searches, filters by severity/source/time, paginates, and truncates by maxBytes', async () => {
    const service = new LogsService({ extraSources: [customSource] });

    const errorsOnly = await service.searchLogs({
      query: 'timeout',
      severity: ['ERROR', 'FATAL'],
      since: '2026-03-01T10:05:00.000Z',
      limit: 2,
      offset: 0,
    });
    expect(errorsOnly.pagination).toEqual({
      total: 3,
      limit: 2,
      offset: 0,
      returned: 2,
      hasMore: true,
    });

    const truncated = await service.searchLogs({
      maxBytes: 1_024,
      limit: 10,
    });
    expect(truncated.bytesReturned).toBeLessThanOrEqual(1_024);

    await expect(
      service.searchLogs({
        since: '2026-03-02T00:00:00.000Z',
        until: '2026-03-01T00:00:00.000Z',
      }),
    ).rejects.toBeInstanceOf(AppError);
  });

  it('reuses DockerService gracefully and handles unavailable daemon or timeouts', async () => {
    const dockerService = {
      listContainers: vi.fn(async () => ({
        containers: [{ id: 'c1', name: 'web' }],
        pagination: { total: 1, limit: 10, offset: 0, returned: 1, hasMore: false },
        timestamp: '2026-03-01T00:00:00.000Z',
      })),
      getContainerLogs: vi.fn(async () => ({
        containerId: 'c1',
        stream: 'both',
        timestamps: true,
        tail: 200,
        maxBytes: 16384,
        bytesReturned: 20,
        truncated: false,
        lineCount: 1,
        entries: [
          {
            stream: 'stderr',
            timestamp: '2026-03-01T10:00:00.000Z',
            message: 'ERROR container failure',
          },
        ],
        timestamp: '2026-03-01T10:00:00.000Z',
      })),
    } as unknown as DockerService;

    const service = new LogsService({ dockerService });
    const summary = await service.getLogSummary();
    expect(summary.totalEntries).toBe(1);
    expect(summary.countsBySeverity.ERROR).toBe(1);
    expect(summary.sourceDistribution[0]).toMatchObject({
      source: 'docker:web',
      count: 1,
      errorCount: 1,
    });

    const slowSource: LogSourceAdapter = {
      id: 'slow',
      type: 'custom',
      read: () => new Promise(() => undefined),
    };
    const timeoutService = new LogsService({
      extraSources: [slowSource],
      timeoutMs: 25,
    });
    const res = await timeoutService.searchLogs();
    expect(res.entries).toEqual([]);
    expect(res.sourceWarnings[0]).toMatch(/Timed out/);
  });
});
