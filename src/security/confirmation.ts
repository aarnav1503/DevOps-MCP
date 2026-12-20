import { createHash, timingSafeEqual } from 'node:crypto';
import { AppError } from '../utils/errors.js';

export interface ConfirmationCheckInput {
  toolName: string;
  target: string;
  confirmed?: boolean | undefined;
  providedToken?: string | undefined;
  expectedToken?: string | undefined;
}

function digestSecret(value: string): Buffer {
  return createHash('sha256').update(value, 'utf8').digest();
}

export function constantTimeEqual(a: string, b: string): boolean {
  return timingSafeEqual(digestSecret(a), digestSecret(b));
}

/**
 * Fail-closed confirmation gate prepared for future state-changing operations.
 * Not used by any read-only Phase 1–7 tools.
 */
export function verifyMutationConfirmation(input: ConfirmationCheckInput): void {
  if (input.confirmed !== true) {
    throw new AppError({
      code: 'PERMISSION_DENIED',
      message: `Explicit confirmation is required before running "${input.toolName}" on "${input.target}".`,
      expose: true,
    });
  }

  if (input.expectedToken !== undefined && input.expectedToken.length > 0) {
    if (
      input.providedToken === undefined ||
      !constantTimeEqual(input.providedToken, input.expectedToken)
    ) {
      throw new AppError({
        code: 'PERMISSION_DENIED',
        message: `Invalid or missing confirmation token for "${input.toolName}".`,
        expose: true,
      });
    }
  }
}
