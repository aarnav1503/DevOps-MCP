import { Writable } from 'node:stream';
import { describe, expect, it } from 'vitest';
import { createLogger } from '../../src/utils/logger.js';

function createMemoryStream(): {
  stream: Writable;
  readLines: () => Array<Record<string, unknown>>;
} {
  const chunks: string[] = [];
  const stream = new Writable({
    write(chunk, _encoding, callback) {
      chunks.push(chunk.toString('utf8'));
      callback();
    },
  });

  return {
    stream,
    readLines: () =>
      chunks
        .join('')
        .trim()
        .split('\n')
        .filter((line) => line.length > 0)
        .map((line) => JSON.parse(line) as Record<string, unknown>),
  };
}

describe('createLogger', () => {
  it('writes structured JSON logs with ISO timestamps to the provided destination', () => {
    const { stream, readLines } = createMemoryStream();
    const logger = createLogger({ level: 'info', destination: stream });

    logger.info({ component: 'test' }, 'hello world');

    const lines = readLines();
    expect(lines).toHaveLength(1);
    expect(lines[0]?.['name']).toBe('devops-mcp');
    expect(lines[0]?.['component']).toBe('test');
    expect(lines[0]?.['msg']).toBe('hello world');
    expect(typeof lines[0]?.['time']).toBe('string');
  });

  it('respects configured log level', () => {
    const { stream, readLines } = createMemoryStream();
    const logger = createLogger({ level: 'warn', destination: stream });

    logger.info('should be ignored');
    logger.warn('should be recorded');

    const lines = readLines();
    expect(lines).toHaveLength(1);
    expect(lines[0]?.['msg']).toBe('should be recorded');
  });

  it('redacts sensitive fields including nested tokens and authorization headers', () => {
    const { stream, readLines } = createMemoryStream();
    const logger = createLogger({ level: 'info', destination: stream });

    logger.info(
      {
        GITHUB_TOKEN: 'secret-gh-token',
        token: 'secret-token',
        password: 'secret-password',
        headers: {
          authorization: 'Bearer secret-bearer',
          cookie: 'session=secret-cookie',
        },
        nested: {
          secret: 'nested-secret',
        },
      },
      'request context',
    );

    const serialized = JSON.stringify(readLines());
    expect(serialized).not.toContain('secret-gh-token');
    expect(serialized).not.toContain('secret-token');
    expect(serialized).not.toContain('secret-password');
    expect(serialized).not.toContain('secret-bearer');
    expect(serialized).not.toContain('secret-cookie');
    expect(serialized).not.toContain('nested-secret');
    expect(serialized).toContain('[REDACTED]');
  });
});
