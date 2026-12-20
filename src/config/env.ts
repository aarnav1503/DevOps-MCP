import dotenv from 'dotenv';
import { z } from 'zod';

const NODE_ENV_VALUES = ['development', 'test', 'production'] as const;
const LOG_LEVEL_VALUES = [
  'fatal',
  'error',
  'warn',
  'info',
  'debug',
  'trace',
  'silent',
] as const;
const MCP_TRANSPORT_VALUES = ['stdio', 'http'] as const;

export type NodeEnv = (typeof NODE_ENV_VALUES)[number];
export type LogLevel = (typeof LOG_LEVEL_VALUES)[number];
export type McpTransport = (typeof MCP_TRANSPORT_VALUES)[number];

const createPortSchema = (defaultPort: number) =>
  z
    .string()
    .optional()
    .transform((raw, ctx) => {
      if (raw === undefined || raw.trim() === '') {
        return defaultPort;
      }

      const trimmed = raw.trim();
      if (!/^\d+$/.test(trimmed)) {
        ctx.addIssue({
          code: 'custom',
          message: 'Must be an integer port between 1 and 65535',
        });
        return z.NEVER;
      }

      const port = Number(trimmed);
      if (!Number.isSafeInteger(port) || port < 1 || port > 65535) {
        ctx.addIssue({
          code: 'custom',
          message: 'Must be an integer port between 1 and 65535',
        });
        return z.NEVER;
      }

      return port;
    });

const strictBooleanSchema = (defaultValue: boolean) =>
  z
    .string()
    .optional()
    .transform((raw, ctx) => {
      if (raw === undefined || raw.trim() === '') {
        return defaultValue;
      }

      const normalized = raw.trim().toLowerCase();
      if (normalized === 'true') {
        return true;
      }
      if (normalized === 'false') {
        return false;
      }

      ctx.addIssue({
        code: 'custom',
        message: 'Must be "true" or "false"',
      });
      return z.NEVER;
    });

const optionalNonEmptyString = z
  .string()
  .optional()
  .transform((raw) => {
    if (raw === undefined) {
      return undefined;
    }
    const trimmed = raw.trim();
    return trimmed.length > 0 ? trimmed : undefined;
  });

const httpPathSchema = (defaultPath: string) =>
  z
    .string()
    .optional()
    .transform((raw, ctx) => {
      if (raw === undefined || raw.trim() === '') {
        return defaultPath;
      }
      const trimmed = raw.trim();
      if (
        !trimmed.startsWith('/') ||
        /\s/.test(trimmed) ||
        trimmed.includes('?') ||
        trimmed.includes('#')
      ) {
        ctx.addIssue({
          code: 'custom',
          message:
            'Must start with "/" and contain no whitespace, query, or fragment',
        });
        return z.NEVER;
      }
      return trimmed.length > 1 && trimmed.endsWith('/')
        ? trimmed.slice(0, -1)
        : trimmed;
    });

const optionalCsvList = z
  .string()
  .optional()
  .transform((raw) => {
    if (raw === undefined) {
      return undefined;
    }
    const items = raw
      .split(',')
      .map((item) => item.trim())
      .filter((item) => item.length > 0);
    return items.length > 0 ? items : undefined;
  });

const createBoundedIntSchema = (
  defaultValue: number,
  min: number,
  max: number,
) =>
  z
    .string()
    .optional()
    .transform((raw, ctx) => {
      if (raw === undefined || raw.trim() === '') {
        return defaultValue;
      }

      const trimmed = raw.trim();
      if (!/^\d+$/.test(trimmed)) {
        ctx.addIssue({
          code: 'custom',
          message: `Must be an integer between ${min} and ${max}`,
        });
        return z.NEVER;
      }

      const value = Number(trimmed);
      if (!Number.isSafeInteger(value) || value < min || value > max) {
        ctx.addIssue({
          code: 'custom',
          message: `Must be an integer between ${min} and ${max}`,
        });
        return z.NEVER;
      }

      return value;
    });

const optionalDockerHostSchema = z
  .string()
  .optional()
  .transform((raw, ctx) => {
    if (raw === undefined) {
      return undefined;
    }
    const trimmed = raw.trim();
    if (trimmed.length === 0) {
      return undefined;
    }
    if (!/^(unix|npipe|tcp|http|https):\/\//i.test(trimmed)) {
      ctx.addIssue({
        code: 'custom',
        message: 'Must use unix://, npipe://, tcp://, http://, or https://',
      });
      return z.NEVER;
    }
    return trimmed;
  });

export const healthServiceConfigSchema = z
  .object({
    name: z
      .string()
      .trim()
      .regex(
        /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,63}$/,
        'Service name must be 1–64 alphanumeric, ".", "_", or "-" characters',
      ),
    url: z
      .string()
      .trim()
      .min(1)
      .max(512)
      .refine((raw) => {
        try {
          const parsed = new URL(raw);
          return parsed.protocol === 'http:' || parsed.protocol === 'https:';
        } catch {
          return false;
        }
      }, 'Service URL must be a valid http:// or https:// URL'),
    alias: z.string().trim().min(1).max(128).optional(),
    enabled: z.boolean().optional(),
    expectedStatuses: z
      .array(z.number().int().min(100).max(599))
      .min(1)
      .max(20)
      .optional(),
    timeoutMs: z.number().int().min(500).max(30_000).optional(),
    degradedThresholdMs: z.number().int().min(100).max(30_000).optional(),
    headers: z.record(z.string().min(1).max(100), z.string().max(4096)).optional(),
  })
  .strict();

export type HealthServiceEnvConfig = z.infer<typeof healthServiceConfigSchema>;

const healthServicesJsonSchema = z
  .string()
  .optional()
  .transform((raw, ctx): HealthServiceEnvConfig[] => {
    if (raw === undefined || raw.trim() === '') {
      return [];
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      ctx.addIssue({
        code: 'custom',
        message: 'Must be a valid JSON array of health-check service configs',
      });
      return z.NEVER;
    }

    const result = z.array(healthServiceConfigSchema).max(50).safeParse(parsed);
    if (!result.success) {
      const firstIssue = result.error.issues[0];
      ctx.addIssue({
        code: 'custom',
        message: firstIssue
          ? `Invalid service entry (${firstIssue.path.join('.') || 'root'}): ${firstIssue.message}`
          : 'Invalid health-check services configuration',
      });
      return z.NEVER;
    }

    const seenNames = new Set<string>();
    for (const service of result.data) {
      const key = service.name.toLowerCase();
      if (seenNames.has(key)) {
        ctx.addIssue({
          code: 'custom',
          message: `Duplicate service name "${service.name}"`,
        });
        return z.NEVER;
      }
      seenNames.add(key);
    }

    return result.data;
  });

const optionalPortCsvSchema = (defaultPorts: number[]) =>
  z
    .string()
    .optional()
    .transform((raw, ctx) => {
      if (raw === undefined || raw.trim() === '') {
        return defaultPorts;
      }

      const tokens = raw
        .split(',')
        .map((item) => item.trim())
        .filter((item) => item.length > 0);
      if (tokens.length === 0) {
        return defaultPorts;
      }

      const ports: number[] = [];
      for (const token of tokens) {
        if (!/^\d+$/.test(token)) {
          ctx.addIssue({
            code: 'custom',
            message: 'Must be a comma-separated list of ports (1–65535)',
          });
          return z.NEVER;
        }
        const port = Number(token);
        if (!Number.isSafeInteger(port) || port < 1 || port > 65535) {
          ctx.addIssue({
            code: 'custom',
            message: 'Must be a comma-separated list of ports (1–65535)',
          });
          return z.NEVER;
        }
        if (!ports.includes(port)) {
          ports.push(port);
        }
      }

      return ports;
    });

const githubApiUrlSchema = z
  .string()
  .optional()
  .transform((raw, ctx) => {
    if (raw === undefined || raw.trim() === '') {
      return 'https://api.github.com';
    }
    const trimmed = raw.trim().replace(/\/+$/, '');
    let parsed: URL;
    try {
      parsed = new URL(trimmed);
    } catch {
      ctx.addIssue({
        code: 'custom',
        message: 'Must be a valid http:// or https:// URL',
      });
      return z.NEVER;
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      ctx.addIssue({
        code: 'custom',
        message: 'Must use http:// or https://',
      });
      return z.NEVER;
    }
    if (parsed.username !== '' || parsed.password !== '') {
      ctx.addIssue({
        code: 'custom',
        message: 'Must not embed credentials in URL',
      });
      return z.NEVER;
    }
    return trimmed;
  });

const TOOL_CATEGORY_VALUES = [
  'status',
  'system',
  'docker',
  'logs',
  'health',
  'github',
] as const;

export type ToolCategoryEnv = (typeof TOOL_CATEGORY_VALUES)[number];

const optionalCategoryCsvSchema = z
  .string()
  .optional()
  .transform((raw, ctx): ToolCategoryEnv[] | undefined => {
    if (raw === undefined || raw.trim() === '') {
      return undefined;
    }
    const items = raw
      .split(',')
      .map((item) => item.trim().toLowerCase())
      .filter((item) => item.length > 0);
    if (items.length === 0) {
      return undefined;
    }
    const allowedSet = new Set<string>(TOOL_CATEGORY_VALUES);
    const result: ToolCategoryEnv[] = [];
    for (const item of items) {
      if (!allowedSet.has(item)) {
        ctx.addIssue({
          code: 'custom',
          message: `Invalid tool category. Allowed values: ${TOOL_CATEGORY_VALUES.join(', ')}`,
        });
        return z.NEVER;
      }
      if (!result.includes(item as ToolCategoryEnv)) {
        result.push(item as ToolCategoryEnv);
      }
    }
    return result;
  });

const nonEmptyHostSchema = (defaultHost: string) =>
  z
    .string()
    .trim()
    .min(1, 'Host must not be empty')
    .default(defaultHost);

export const envSchema = z.object({
  NODE_ENV: z.enum(NODE_ENV_VALUES).default('development'),
  LOG_LEVEL: z.enum(LOG_LEVEL_VALUES).default('info'),
  MCP_TRANSPORT: z.enum(MCP_TRANSPORT_VALUES).default('stdio'),
  MCP_HTTP_HOST: nonEmptyHostSchema('127.0.0.1'),
  MCP_HTTP_PORT: createPortSchema(3001),
  MCP_HTTP_PATH: httpPathSchema('/mcp'),
  MCP_HTTP_ALLOWED_HOSTS: optionalCsvList,
  MCP_HTTP_ALLOWED_ORIGINS: optionalCsvList,
  API_HOST: nonEmptyHostSchema('127.0.0.1'),
  API_PORT: createPortSchema(3000),
  API_ENABLED: strictBooleanSchema(false),
  API_KEY: optionalNonEmptyString,
  API_CORS_ORIGINS: optionalCsvList,
  API_RATE_LIMIT_PER_MIN: createBoundedIntSchema(120, 0, 10_000),
  API_BODY_LIMIT_BYTES: createBoundedIntSchema(131_072, 1_024, 1_048_576),
  DOCKER_HOST: optionalDockerHostSchema,
  DOCKER_SOCKET_PATH: optionalNonEmptyString,
  DOCKER_TIMEOUT_MS: createBoundedIntSchema(10_000, 1_000, 60_000),
  LOG_ALLOWED_DIRS: optionalCsvList,
  LOG_ALLOWED_FILES: optionalCsvList,
  LOG_MAX_FILE_BYTES: createBoundedIntSchema(1_048_576, 1_024, 10_485_760),
  LOG_TIMEOUT_MS: createBoundedIntSchema(10_000, 1_000, 60_000),
  LOG_INCLUDE_DOCKER: strictBooleanSchema(true),
  HEALTH_SERVICES_JSON: healthServicesJsonSchema,
  HEALTH_TIMEOUT_MS: createBoundedIntSchema(5_000, 500, 30_000),
  HEALTH_DEGRADED_THRESHOLD_MS: createBoundedIntSchema(1_500, 100, 30_000),
  HEALTH_ALLOWED_PORTS: optionalPortCsvSchema([80, 443]),
  HEALTH_ALLOW_PRIVATE_TARGETS: strictBooleanSchema(false),
  HEALTH_MAX_REDIRECTS: createBoundedIntSchema(3, 0, 5),
  HEALTH_CHECK_INTERVAL_MS: createBoundedIntSchema(0, 0, 3_600_000),
  GITHUB_TOKEN: optionalNonEmptyString,
  GITHUB_OWNER: optionalNonEmptyString,
  GITHUB_API_URL: githubApiUrlSchema,
  GITHUB_TIMEOUT_MS: createBoundedIntSchema(10_000, 1_000, 60_000),
  GITHUB_ALLOW_UNAUTHENTICATED: strictBooleanSchema(true),
  GITHUB_ALLOWED_OWNERS: optionalCsvList,
  MCP_HTTP_API_KEY: optionalNonEmptyString,
  MCP_HTTP_RATE_LIMIT_PER_MIN: createBoundedIntSchema(120, 0, 10_000),
  SECURITY_ALLOWED_CATEGORIES: optionalCategoryCsvSchema,
  SECURITY_ALLOWED_TOOLS: optionalCsvList,
  SECURITY_DENIED_TOOLS: optionalCsvList,
  SECURITY_REQUIRE_HTTP_AUTH_FOR_NON_LOOPBACK: strictBooleanSchema(true),
  AUDIT_ENABLED: strictBooleanSchema(true),
  AUDIT_MAX_RECORDS: createBoundedIntSchema(500, 10, 10_000),
  AUDIT_RETENTION_HOURS: createBoundedIntSchema(24, 1, 720),
  AUDIT_LOG_FILE: optionalNonEmptyString,
  AUDIT_MAX_FILE_BYTES: createBoundedIntSchema(5_242_880, 10_240, 52_428_800),
  ENABLE_MUTATIONS: strictBooleanSchema(false),
});

export type Env = z.infer<typeof envSchema>;

export class EnvValidationError extends Error {
  public readonly issues: ReadonlyArray<{ field: string; message: string }>;

  constructor(issues: ReadonlyArray<{ field: string; message: string }>) {
    const summary = issues
      .map((issue) => `  - ${issue.field}: ${issue.message}`)
      .join('\n');
    super(`Invalid environment configuration:\n${summary}`);
    this.name = 'EnvValidationError';
    this.issues = issues;
  }
}

export function parseEnv(source: NodeJS.ProcessEnv): Env {
  const result = envSchema.safeParse(source);

  if (!result.success) {
    // Only emit field names and validation messages — never raw input values
    // so secrets such as tokens cannot leak into error output.
    const issues = result.error.issues.map((issue) => ({
      field: issue.path.length > 0 ? issue.path.join('.') : 'env',
      message: issue.message,
    }));
    throw new EnvValidationError(issues);
  }

  return result.data;
}

export interface LoadEnvOptions {
  dotenvPath?: string;
}

export function loadEnv(options?: LoadEnvOptions): Env {
  const dotenvOptions: dotenv.DotenvConfigOptions = {
    quiet: true,
  };

  if (options?.dotenvPath !== undefined) {
    dotenvOptions.path = options.dotenvPath;
  }

  const dotenvResult = dotenv.config(dotenvOptions);
  if (dotenvResult.error && options?.dotenvPath !== undefined) {
    throw new Error(
      `Failed to load environment file "${options.dotenvPath}": ${dotenvResult.error.message}`,
    );
  }

  return parseEnv(process.env);
}
