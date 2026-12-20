import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  AuditService,
  extractAuditTarget,
  redactAuditArgs,
} from '../../src/security/audit.js';
import { verifyMutationConfirmation } from '../../src/security/confirmation.js';
import {
  PermissionService,
  TOOL_PERMISSION_REGISTRY,
} from '../../src/security/permissions.js';
import { assertSafeHttpBinding } from '../../src/security/validation.js';
import { AppError } from '../../src/utils/errors.js';

describe('PermissionService', () => {
  it('marks all 24 existing tools read-only and allows them by default', () => {
    const names = Object.keys(TOOL_PERMISSION_REGISTRY);
    expect(names).toHaveLength(24);

    const permissions = new PermissionService();
    for (const name of names) {
      const decision = permissions.evaluateToolCall(name);
      expect(decision.allowed).toBe(true);
      expect(decision.mode).toBe('read');
    }
  });

  it('fails closed for unknown tools and enforces read-only-by-default for mutations', () => {
    const permissions = new PermissionService({ enableMutations: false });

    expect(permissions.evaluateToolCall('unregistered_tool').allowed).toBe(false);
    expect(
      permissions.evaluateToolCall('list_containers', 'mutate'),
    ).toMatchObject({ allowed: false });
    expect(() =>
      permissions.assertToolAllowed('list_containers', 'mutate'),
    ).toThrowError(AppError);

    const mutable = new PermissionService({ enableMutations: true });
    expect(
      mutable.evaluateToolCall('list_containers', 'mutate').allowed,
    ).toBe(true);
  });

  it('enforces deniedTools > allowedTools > allowedCategories precedence', () => {
    const permissions = new PermissionService({
      allowedCategories: ['status', 'docker'],
      allowedTools: ['get_server_status', 'list_containers'],
      deniedTools: ['list_containers'],
    });

    expect(permissions.evaluateToolCall('get_server_status').allowed).toBe(true);
    expect(permissions.evaluateToolCall('list_containers').allowed).toBe(false);
    expect(permissions.evaluateToolCall('get_cpu_info').allowed).toBe(false);
    expect(permissions.evaluateToolCall('inspect_container').allowed).toBe(false);
  });
});

describe('verifyMutationConfirmation', () => {
  it('requires explicit confirmation and matching token', () => {
    expect(() =>
      verifyMutationConfirmation({
        toolName: 'restart_container',
        target: 'api',
        confirmed: false,
      }),
    ).toThrowError(AppError);

    expect(() =>
      verifyMutationConfirmation({
        toolName: 'restart_container',
        target: 'api',
        confirmed: true,
        expectedToken: 'confirm-xyz',
        providedToken: 'wrong',
      }),
    ).toThrowError(AppError);

    expect(() =>
      verifyMutationConfirmation({
        toolName: 'restart_container',
        target: 'api',
        confirmed: true,
        expectedToken: 'confirm-xyz',
        providedToken: 'confirm-xyz',
      }),
    ).not.toThrow();
  });
});

describe('AuditService', () => {
  it('deeply redacts sensitive keys and inline secrets', () => {
    const redacted = redactAuditArgs({
      query: 'auth token=INLINE_SECRET_123',
      password: 'DIRECT_PASSWORD',
      nested: {
        authorization: 'Bearer NESTED_BEARER',
        safe: 'hello',
      },
    });

    const serialized = JSON.stringify(redacted);
    expect(serialized).not.toContain('INLINE_SECRET_123');
    expect(serialized).not.toContain('DIRECT_PASSWORD');
    expect(serialized).not.toContain('NESTED_BEARER');
    expect(serialized).toContain('hello');
  });

  it('extracts concise targets and enforces maxRecords + TTL retention', () => {
    expect(extractAuditTarget({ containerId: 'web-api' })).toBe('web-api');
    expect(extractAuditTarget({ service: 'billing' })).toBe('billing');
    expect(
      extractAuditTarget({ owner: 'octo', repo: 'app', runId: 42 }),
    ).toBe('octo/app#run:42');

    let clock = 1_000_000;
    const audit = new AuditService({
      maxRecords: 10,
      retentionHours: 1,
      now: () => clock,
    });

    for (let i = 0; i < 12; i++) {
      audit.record({
        tool: 'get_server_status',
        category: 'status',
        mode: 'read',
        operation: 'server.status',
        outcome: 'success',
        durationMs: i,
        transport: 'stdio',
      });
    }
    expect(audit.getRecent({ limit: 50 })).toHaveLength(10);

    clock += 2 * 3_600_000;
    expect(audit.getRecent({ limit: 50 })).toHaveLength(0);
  });

  it('persists redacted JSONL audit records to an optional file', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'devops-mcp-audit-'));
    try {
      const filePath = join(dir, 'audit.jsonl');
      const audit = new AuditService({ logFilePath: filePath });

      audit.record({
        tool: 'search_logs',
        category: 'logs',
        mode: 'read',
        operation: 'logs.search',
        outcome: 'success',
        durationMs: 12,
        requestId: 'req-1',
        sessionId: 'sess-1',
        transport: 'http',
        args: { query: 'password=FILE_SECRET' },
      });
      await audit.flush();

      const raw = readFileSync(filePath, 'utf8').trim();
      expect(raw).not.toContain('FILE_SECRET');
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      expect(parsed['tool']).toBe('search_logs');
      expect(parsed['requestId']).toBe('req-1');
      expect(parsed['sessionId']).toBe('sess-1');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('assertSafeHttpBinding', () => {
  it('blocks unauthenticated non-loopback binds by default', () => {
    expect(assertSafeHttpBinding({ host: '127.0.0.1' }).isLoopback).toBe(true);
    expect(() =>
      assertSafeHttpBinding({ host: '0.0.0.0' }),
    ).toThrowError(AppError);
    expect(
      assertSafeHttpBinding({ host: '0.0.0.0', apiKey: 'strong-secret' })
        .authEnabled,
    ).toBe(true);
    expect(
      assertSafeHttpBinding({
        host: '0.0.0.0',
        requireAuthForNonLoopback: false,
      }).authEnabled,
    ).toBe(false);
  });
});
