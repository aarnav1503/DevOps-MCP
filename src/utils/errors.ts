import type { CallToolResult } from '@modelcontextprotocol/server';
import type { Logger } from 'pino';

export type ErrorCode =
  | 'INVALID_INPUT'
  | 'CONFIG_ERROR'
  | 'NOT_FOUND'
  | 'PERMISSION_DENIED'
  | 'DEPENDENCY_UNAVAILABLE'
  | 'INTERNAL_ERROR';

export interface AppErrorOptions {
  code: ErrorCode;
  message: string;
  expose?: boolean;
  cause?: unknown;
}

/**
 * Structured application error with explicit exposure control so internal
 * details and stack traces are never inadvertently returned to AI clients.
 */
export class AppError extends Error {
  public readonly code: ErrorCode;
  public readonly expose: boolean;

  constructor(options: AppErrorOptions) {
    super(options.message, options.cause !== undefined ? { cause: options.cause } : undefined);
    this.name = 'AppError';
    this.code = options.code;
    this.expose = options.expose ?? false;
  }

  public toPublicMessage(): string {
    return this.expose ? this.message : 'An internal server error occurred.';
  }
}

export function formatToolError(
  error: unknown,
  logger: Logger,
  context: string,
): CallToolResult {
  if (error instanceof AppError) {
    logger.warn({ err: error, code: error.code, context }, 'Tool error');
    return {
      isError: true,
      content: [
        {
          type: 'text',
          text: JSON.stringify({
            error: {
              code: error.code,
              message: error.toPublicMessage(),
            },
          }),
        },
      ],
    };
  }

  logger.error({ err: error, context }, 'Unexpected tool error');
  return {
    isError: true,
    content: [
      {
        type: 'text',
        text: JSON.stringify({
          error: {
            code: 'INTERNAL_ERROR',
            message: 'An internal server error occurred.',
          },
        }),
      },
    ],
  };
}
