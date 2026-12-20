import pino, { type DestinationStream, type Logger } from 'pino';
import type { LogLevel } from '../config/env.js';

export const REDACT_PATHS: string[] = [
  'token',
  'GITHUB_TOKEN',
  'githubToken',
  'password',
  'secret',
  'authorization',
  'cookie',
  'apiKey',
  'DOCKER_HOST',
  'DOCKER_SOCKET_PATH',
  'dockerHost',
  'socketPath',
  'HEALTH_SERVICES_JSON',
  '*.headers',
  'MCP_HTTP_API_KEY',
  'API_KEY',
  'confirmationToken',
  '*.confirmationToken',
  '*.token',
  '*.GITHUB_TOKEN',
  '*.githubToken',
  '*.password',
  '*.secret',
  '*.authorization',
  '*.cookie',
  '*.apiKey',
  '*.dockerHost',
  '*.socketPath',
  'headers.authorization',
  'headers.cookie',
];

export interface CreateLoggerOptions {
  level?: LogLevel;
  name?: string;
  destination?: DestinationStream;
}

/**
 * Create a structured Pino logger.
 *
 * Defaults to writing to stderr (fd 2) so stdout remains completely reserved
 * for MCP protocol messages when running in STDIO transport mode.
 */
export function createLogger(options: CreateLoggerOptions = {}): Logger {
  const destination = options.destination ?? pino.destination(2);

  return pino(
    {
      name: options.name ?? 'devops-mcp',
      level: options.level ?? 'info',
      timestamp: pino.stdTimeFunctions.isoTime,
      redact: {
        paths: REDACT_PATHS,
        censor: '[REDACTED]',
      },
    },
    destination,
  );
}
