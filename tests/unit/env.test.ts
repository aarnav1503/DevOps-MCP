import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { EnvValidationError, loadEnv, parseEnv } from '../../src/config/env.js';

describe('parseEnv', () => {
  it('applies safe defaults when optional variables are omitted', () => {
    const env = parseEnv({});

    expect(env).toEqual({
      NODE_ENV: 'development',
      LOG_LEVEL: 'info',
      MCP_TRANSPORT: 'stdio',
      MCP_HTTP_HOST: '127.0.0.1',
      MCP_HTTP_PORT: 3001,
      MCP_HTTP_PATH: '/mcp',
      MCP_HTTP_ALLOWED_HOSTS: undefined,
      MCP_HTTP_ALLOWED_ORIGINS: undefined,
      API_HOST: '127.0.0.1',
      API_PORT: 3000,
      API_ENABLED: false,
      API_KEY: undefined,
      API_CORS_ORIGINS: undefined,
      API_RATE_LIMIT_PER_MIN: 120,
      API_BODY_LIMIT_BYTES: 131_072,
      DOCKER_HOST: undefined,
      DOCKER_SOCKET_PATH: undefined,
      DOCKER_TIMEOUT_MS: 10_000,
      LOG_ALLOWED_DIRS: undefined,
      LOG_ALLOWED_FILES: undefined,
      LOG_MAX_FILE_BYTES: 1_048_576,
      LOG_TIMEOUT_MS: 10_000,
      LOG_INCLUDE_DOCKER: true,
      HEALTH_SERVICES_JSON: [],
      HEALTH_TIMEOUT_MS: 5_000,
      HEALTH_DEGRADED_THRESHOLD_MS: 1_500,
      HEALTH_ALLOWED_PORTS: [80, 443],
      HEALTH_ALLOW_PRIVATE_TARGETS: false,
      HEALTH_MAX_REDIRECTS: 3,
      HEALTH_CHECK_INTERVAL_MS: 0,
      GITHUB_TOKEN: undefined,
      GITHUB_OWNER: undefined,
      GITHUB_API_URL: 'https://api.github.com',
      GITHUB_TIMEOUT_MS: 10_000,
      GITHUB_ALLOW_UNAUTHENTICATED: true,
      GITHUB_ALLOWED_OWNERS: undefined,
      MCP_HTTP_API_KEY: undefined,
      MCP_HTTP_RATE_LIMIT_PER_MIN: 120,
      SECURITY_ALLOWED_CATEGORIES: undefined,
      SECURITY_ALLOWED_TOOLS: undefined,
      SECURITY_DENIED_TOOLS: undefined,
      SECURITY_REQUIRE_HTTP_AUTH_FOR_NON_LOOPBACK: true,
      AUDIT_ENABLED: true,
      AUDIT_MAX_RECORDS: 500,
      AUDIT_RETENTION_HOURS: 24,
      AUDIT_LOG_FILE: undefined,
      AUDIT_MAX_FILE_BYTES: 5_242_880,
      ENABLE_MUTATIONS: false,
    });
  });

  it('parses valid explicit configuration values', () => {
    const env = parseEnv({
      NODE_ENV: 'production',
      LOG_LEVEL: 'debug',
      MCP_TRANSPORT: 'http',
      MCP_HTTP_HOST: ' 127.0.0.1 ',
      MCP_HTTP_PORT: '4001',
      MCP_HTTP_PATH: '/api/mcp/',
      MCP_HTTP_ALLOWED_HOSTS: 'localhost, 127.0.0.1 , ',
      MCP_HTTP_ALLOWED_ORIGINS: 'localhost, [::1]',
      API_HOST: 'localhost',
      API_PORT: '4000',
      API_ENABLED: 'true',
      API_KEY: 'dashboard_key_placeholder',
      API_CORS_ORIGINS: 'http://localhost:5173, https://dash.example.com',
      API_RATE_LIMIT_PER_MIN: '90',
      API_BODY_LIMIT_BYTES: '65536',
      DOCKER_HOST: 'unix:///var/run/docker.sock',
      DOCKER_SOCKET_PATH: '/custom/docker.sock',
      DOCKER_TIMEOUT_MS: '15000',
      LOG_ALLOWED_DIRS: '/var/log/app, /var/log/api',
      LOG_ALLOWED_FILES: '/tmp/app.log',
      LOG_MAX_FILE_BYTES: '2048',
      LOG_TIMEOUT_MS: '5000',
      LOG_INCLUDE_DOCKER: 'false',
      HEALTH_SERVICES_JSON: JSON.stringify([
        {
          name: 'api-prod',
          url: 'https://api.example.com/health',
          expectedStatuses: [200, 204],
          headers: { Authorization: 'Bearer placeholder' },
        },
      ]),
      HEALTH_TIMEOUT_MS: '4000',
      HEALTH_DEGRADED_THRESHOLD_MS: '1000',
      HEALTH_ALLOWED_PORTS: '80, 443, 8443',
      HEALTH_ALLOW_PRIVATE_TARGETS: 'false',
      HEALTH_MAX_REDIRECTS: '2',
      HEALTH_CHECK_INTERVAL_MS: '60000',
      GITHUB_TOKEN: ' ghp_example_placeholder ',
      GITHUB_OWNER: 'example-org',
      GITHUB_API_URL: 'https://ghe.example.com/api/v3/',
      GITHUB_TIMEOUT_MS: '15000',
      GITHUB_ALLOW_UNAUTHENTICATED: 'false',
      GITHUB_ALLOWED_OWNERS: 'example-org, other-org',
      MCP_HTTP_API_KEY: 'api_key_placeholder',
      MCP_HTTP_RATE_LIMIT_PER_MIN: '60',
      SECURITY_ALLOWED_CATEGORIES: 'status, system, docker',
      SECURITY_ALLOWED_TOOLS: 'get_server_status, list_containers',
      SECURITY_DENIED_TOOLS: 'inspect_container',
      SECURITY_REQUIRE_HTTP_AUTH_FOR_NON_LOOPBACK: 'true',
      AUDIT_ENABLED: 'true',
      AUDIT_MAX_RECORDS: '200',
      AUDIT_RETENTION_HOURS: '48',
      AUDIT_LOG_FILE: '/var/log/devops-mcp-audit.jsonl',
      AUDIT_MAX_FILE_BYTES: '1048576',
      ENABLE_MUTATIONS: 'TRUE',
    });

    expect(env).toEqual({
      NODE_ENV: 'production',
      LOG_LEVEL: 'debug',
      MCP_TRANSPORT: 'http',
      MCP_HTTP_HOST: '127.0.0.1',
      MCP_HTTP_PORT: 4001,
      MCP_HTTP_PATH: '/api/mcp',
      MCP_HTTP_ALLOWED_HOSTS: ['localhost', '127.0.0.1'],
      MCP_HTTP_ALLOWED_ORIGINS: ['localhost', '[::1]'],
      API_HOST: 'localhost',
      API_PORT: 4000,
      API_ENABLED: true,
      API_KEY: 'dashboard_key_placeholder',
      API_CORS_ORIGINS: ['http://localhost:5173', 'https://dash.example.com'],
      API_RATE_LIMIT_PER_MIN: 90,
      API_BODY_LIMIT_BYTES: 65_536,
      DOCKER_HOST: 'unix:///var/run/docker.sock',
      DOCKER_SOCKET_PATH: '/custom/docker.sock',
      DOCKER_TIMEOUT_MS: 15_000,
      LOG_ALLOWED_DIRS: ['/var/log/app', '/var/log/api'],
      LOG_ALLOWED_FILES: ['/tmp/app.log'],
      LOG_MAX_FILE_BYTES: 2048,
      LOG_TIMEOUT_MS: 5000,
      LOG_INCLUDE_DOCKER: false,
      HEALTH_SERVICES_JSON: [
        {
          name: 'api-prod',
          url: 'https://api.example.com/health',
          expectedStatuses: [200, 204],
          headers: { Authorization: 'Bearer placeholder' },
        },
      ],
      HEALTH_TIMEOUT_MS: 4_000,
      HEALTH_DEGRADED_THRESHOLD_MS: 1_000,
      HEALTH_ALLOWED_PORTS: [80, 443, 8443],
      HEALTH_ALLOW_PRIVATE_TARGETS: false,
      HEALTH_MAX_REDIRECTS: 2,
      HEALTH_CHECK_INTERVAL_MS: 60_000,
      GITHUB_TOKEN: 'ghp_example_placeholder',
      GITHUB_OWNER: 'example-org',
      GITHUB_API_URL: 'https://ghe.example.com/api/v3',
      GITHUB_TIMEOUT_MS: 15_000,
      GITHUB_ALLOW_UNAUTHENTICATED: false,
      GITHUB_ALLOWED_OWNERS: ['example-org', 'other-org'],
      MCP_HTTP_API_KEY: 'api_key_placeholder',
      MCP_HTTP_RATE_LIMIT_PER_MIN: 60,
      SECURITY_ALLOWED_CATEGORIES: ['status', 'system', 'docker'],
      SECURITY_ALLOWED_TOOLS: ['get_server_status', 'list_containers'],
      SECURITY_DENIED_TOOLS: ['inspect_container'],
      SECURITY_REQUIRE_HTTP_AUTH_FOR_NON_LOOPBACK: true,
      AUDIT_ENABLED: true,
      AUDIT_MAX_RECORDS: 200,
      AUDIT_RETENTION_HOURS: 48,
      AUDIT_LOG_FILE: '/var/log/devops-mcp-audit.jsonl',
      AUDIT_MAX_FILE_BYTES: 1_048_576,
      ENABLE_MUTATIONS: true,
    });
  });

  it('rejects invalid DOCKER_HOST protocol and out-of-range DOCKER_TIMEOUT_MS', () => {
    expect(() => parseEnv({ DOCKER_HOST: 'ftp://docker.local' })).toThrowError(
      EnvValidationError,
    );
    expect(() => parseEnv({ DOCKER_TIMEOUT_MS: '500' })).toThrowError(
      EnvValidationError,
    );
  });

  it('rejects invalid or duplicate HEALTH_SERVICES_JSON without leaking headers', () => {
    const sentinel = 'SECRET_HEALTH_HEADER_999';
    let msg = '';
    try {
      parseEnv({
        HEALTH_SERVICES_JSON: JSON.stringify([
          {
            name: 'bad service name',
            url: 'ftp://example.com',
            headers: { Authorization: sentinel },
          },
        ]),
      });
    } catch (error) {
      msg = error instanceof Error ? error.message : String(error);
    }
    expect(msg).toContain('HEALTH_SERVICES_JSON');
    expect(msg).not.toContain(sentinel);

    expect(() =>
      parseEnv({
        HEALTH_SERVICES_JSON: JSON.stringify([
          { name: 'dup', url: 'https://a.example.com' },
          { name: 'DUP', url: 'https://b.example.com' },
        ]),
      }),
    ).toThrowError(/Duplicate service name/);
  });

  it.each(['mcp', 'mcp?x=1', '/mcp#frag', '/mcp bad'])(
    'rejects invalid MCP_HTTP_PATH value %s',
    (invalidPath) => {
      expect(() => parseEnv({ MCP_HTTP_PATH: invalidPath })).toThrowError(
        EnvValidationError,
      );
    },
  );

  it('rejects invalid MCP_TRANSPORT value', () => {
    expect(() => parseEnv({ MCP_TRANSPORT: 'sse' })).toThrowError(
      EnvValidationError,
    );
  });

  it('normalizes empty optional strings to undefined and empty ports/booleans to defaults', () => {
    const env = parseEnv({
      MCP_HTTP_PORT: '   ',
      API_PORT: '',
      GITHUB_TOKEN: '   ',
      GITHUB_OWNER: '',
      ENABLE_MUTATIONS: '',
    });

    expect(env.MCP_HTTP_PORT).toBe(3001);
    expect(env.API_PORT).toBe(3000);
    expect(env.GITHUB_TOKEN).toBeUndefined();
    expect(env.GITHUB_OWNER).toBeUndefined();
    expect(env.ENABLE_MUTATIONS).toBe(false);
  });

  it.each(['0', '65536', '-1', 'abc', '3000.5'])(
    'rejects invalid port value %s',
    (invalidPort) => {
      expect(() => parseEnv({ MCP_HTTP_PORT: invalidPort })).toThrowError(
        EnvValidationError,
      );
      expect(() => parseEnv({ API_PORT: invalidPort })).toThrowError(
        /API_PORT: Must be an integer port between 1 and 65535/,
      );
    },
  );

  it.each(['yes', '1', '0', 'on', 'tru'])(
    'rejects ambiguous ENABLE_MUTATIONS value %s',
    (invalidBool) => {
      expect(() => parseEnv({ ENABLE_MUTATIONS: invalidBool })).toThrowError(
        /ENABLE_MUTATIONS: Must be "true" or "false"/,
      );
    },
  );

  it('rejects invalid NODE_ENV, LOG_LEVEL, and empty hosts with clear field names', () => {
    let caught: unknown;
    try {
      parseEnv({
        NODE_ENV: 'staging',
        LOG_LEVEL: 'verbose',
        MCP_HTTP_HOST: '   ',
        API_HOST: '',
      });
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(EnvValidationError);
    const err = caught as EnvValidationError;
    const fields = err.issues.map((issue) => issue.field);
    expect(fields).toEqual(
      expect.arrayContaining([
        'NODE_ENV',
        'LOG_LEVEL',
        'MCP_HTTP_HOST',
        'API_HOST',
      ]),
    );
  });

  it('rejects invalid SECURITY_ALLOWED_CATEGORIES values', () => {
    expect(() =>
      parseEnv({ SECURITY_ALLOWED_CATEGORIES: 'status,invalid_cat' }),
    ).toThrowError(EnvValidationError);
  });

  it('does not leak raw invalid values in error messages', () => {
    const sentinel = 'super_secret_sentinel_value_123';
    let message = '';

    try {
      parseEnv({ LOG_LEVEL: sentinel });
    } catch (error) {
      message = error instanceof Error ? error.message : String(error);
    }

    expect(message).toContain('LOG_LEVEL');
    expect(message).not.toContain(sentinel);
  });
});

describe('loadEnv', () => {
  it('throws a clear error when an explicit dotenvPath cannot be read', () => {
    expect(() =>
      loadEnv({ dotenvPath: join(tmpdir(), 'non-existent-devops-mcp.env') }),
    ).toThrowError(/Failed to load environment file/);
  });

  it('loads variables from a specified dotenv file', () => {
    const tempDir = mkdtempSync(join(tmpdir(), 'devops-mcp-env-'));
    const envFile = join(tempDir, '.env.test');
    const previousPort = process.env['API_PORT'];

    try {
      delete process.env['API_PORT'];
      writeFileSync(envFile, 'API_PORT=4567\n', 'utf8');

      const env = loadEnv({ dotenvPath: envFile });
      expect(env.API_PORT).toBe(4567);
    } finally {
      if (previousPort === undefined) {
        delete process.env['API_PORT'];
      } else {
        process.env['API_PORT'] = previousPort;
      }
      rmSync(tempDir, { recursive: true, force: true });
    }
  });
});
