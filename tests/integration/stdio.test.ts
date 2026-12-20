import { resolve } from 'node:path';
import { Client } from '@modelcontextprotocol/client';
import {
  getDefaultEnvironment,
  StdioClientTransport,
} from '@modelcontextprotocol/client/stdio';
import { describe, expect, it } from 'vitest';
import { SERVER_METADATA } from '../../src/mcp/server.js';

const ENTRY_POINT = resolve(process.cwd(), 'dist', 'index.js');

describe('STDIO transport integration', () => {
  it('serves MCP over STDIO with clean stdout and JSON logs on stderr', async () => {
    const transport = new StdioClientTransport({
      command: process.execPath,
      args: [ENTRY_POINT, '--transport', 'stdio'],
      env: {
        ...getDefaultEnvironment(),
        NODE_ENV: 'test',
        LOG_LEVEL: 'info',
        ENABLE_MUTATIONS: 'false',
      },
      stderr: 'pipe',
    });

    const stderrChunks: string[] = [];
    transport.stderr?.on('data', (chunk: Buffer) => {
      stderrChunks.push(chunk.toString('utf8'));
    });

    const client = new Client({
      name: 'stdio-integration-client',
      version: '1.0.0',
    });

    await client.connect(transport);

    try {
      expect(client.getServerVersion()).toEqual(SERVER_METADATA);

      const { tools } = await client.listTools();
      expect(tools.map((tool) => tool.name)).toEqual(
        expect.arrayContaining([
          'get_server_status',
          'get_system_metrics',
          'get_cpu_info',
          'get_memory_info',
          'get_disk_info',
          'get_system_info',
          'list_processes',
          'list_containers',
          'inspect_container',
          'get_container_logs',
          'get_container_stats',
          'search_logs',
          'get_recent_errors',
          'get_log_summary',
          'check_service_health',
          'list_monitored_services',
          'get_service_health_summary',
          'list_repositories',
          'get_repository_details',
          'list_commits',
          'list_pull_requests',
          'get_workflow_runs',
          'get_workflow_details',
          'get_workflow_logs',
        ]),
      );

      const sysResult = await client.callTool({
        name: 'get_system_info',
        arguments: {},
      });
      expect(sysResult.isError).toBeFalsy();
      expect(sysResult.structuredContent).toMatchObject({
        platform: expect.any(String),
        architecture: expect.any(String),
      });

      const { resources } = await client.listResources();
      expect(resources).toHaveLength(7);

      const { prompts } = await client.listPrompts();
      expect(prompts).toHaveLength(6);

      const result = await client.callTool({
        name: 'get_server_status',
        arguments: { includeCapabilities: true },
      });

      expect(result.isError).toBeFalsy();
      expect(result.structuredContent).toMatchObject({
        status: 'ok',
        server: SERVER_METADATA,
        environment: 'test',
        transport: 'stdio',
        mutationsEnabled: false,
        githubConfigured: false,
        capabilities: { tools: true },
      });
    } finally {
      await client.close();
    }

    const stderrLines = stderrChunks
      .join('')
      .trim()
      .split('\n')
      .filter((line) => line.length > 0);

    expect(stderrLines.length).toBeGreaterThan(0);
    for (const line of stderrLines) {
      const parsed = JSON.parse(line) as Record<string, unknown>;
      expect(parsed['name']).toBe('devops-mcp');
    }
  }, 15_000);
});
