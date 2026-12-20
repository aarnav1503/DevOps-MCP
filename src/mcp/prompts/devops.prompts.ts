import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';

const READ_ONLY_GROUNDING_RULES = [
  'Operating rules:',
  '- Perform read-only investigation only. Do not propose or assume destructive changes without explicit human approval.',
  '- Gather concrete tool/resource evidence before drawing any conclusions.',
  '- Explicitly separate **Confirmed Facts** (directly backed by tool/resource output) from **Hypotheses** (unverified possibilities requiring further checks).',
  '- Never fabricate metrics, timestamps, logs, or root causes when data is unavailable or missing.',
].join('\n');

const investigateIncidentArgsSchema = z
  .object({
    symptom: z
      .string()
      .trim()
      .min(1)
      .max(300)
      .describe('Observed incident symptom or alert description'),
    service: z
      .string()
      .trim()
      .min(1)
      .max(100)
      .optional()
      .describe('Optional impacted service or container name'),
    timeRange: z
      .string()
      .trim()
      .min(1)
      .max(80)
      .optional()
      .describe('Optional investigation window (e.g., "last 30 minutes")'),
  })
  .strict();

const analyzeSystemHealthArgsSchema = z
  .object({
    focusArea: z
      .enum(['all', 'cpu', 'memory', 'disk', 'processes'])
      .optional()
      .describe('Optional host subsystem to focus on (default "all")'),
    thresholdNote: z
      .string()
      .trim()
      .min(1)
      .max(200)
      .optional()
      .describe('Optional target SLO or threshold context'),
  })
  .strict();

const debugContainerArgsSchema = z
  .object({
    containerId: z
      .string()
      .trim()
      .regex(
        /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,127}$/,
        'Container ID or name must contain only alphanumeric characters, ".", "_", or "-"',
      )
      .refine((val) => !val.includes('..'), 'Container ID must not contain ".."')
      .describe('Target Docker container ID or name'),
    symptom: z
      .string()
      .trim()
      .min(1)
      .max(250)
      .optional()
      .describe('Optional observed container problem (e.g., crash loop, high memory)'),
    logTail: z
      .string()
      .trim()
      .regex(/^\d{1,4}$/, 'logTail must be a numeric line count (1–1000)')
      .optional()
      .describe('Optional number of recent log lines to inspect (default "100")'),
  })
  .strict();

const analyzeCiFailureArgsSchema = z
  .object({
    repo: z
      .string()
      .trim()
      .regex(/^[a-zA-Z0-9._-]{1,100}$/, 'Invalid GitHub repository name')
      .refine((val) => val !== '.' && val !== '..' && !val.includes('..'))
      .describe('GitHub repository name'),
    owner: z
      .string()
      .trim()
      .regex(/^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,38})$/, 'Invalid GitHub owner')
      .optional()
      .describe('Optional GitHub owner/organization'),
    runId: z
      .string()
      .trim()
      .regex(/^\d+$/, 'runId must be a positive numeric string')
      .optional()
      .describe('Optional specific workflow run ID'),
  })
  .strict();

const summarizeLogsArgsSchema = z
  .object({
    source: z
      .string()
      .trim()
      .min(1)
      .max(128)
      .refine(
        (val) => !val.includes('..') && !val.includes('/') && !val.includes('\\'),
        'Use a logical source alias (e.g., "docker:api" or "file:app.log")',
      )
      .optional()
      .describe('Optional logical log source filter'),
    severity: z
      .enum(['DEBUG', 'INFO', 'WARN', 'ERROR', 'FATAL'])
      .optional()
      .describe('Optional severity filter'),
    timeRange: z
      .string()
      .trim()
      .min(1)
      .max(80)
      .optional()
      .describe('Optional time window to summarize'),
  })
  .strict();

const generateIncidentReportArgsSchema = z
  .object({
    incidentTitle: z
      .string()
      .trim()
      .min(1)
      .max(200)
      .describe('Short title for the incident report'),
    severity: z
      .enum(['SEV1', 'SEV2', 'SEV3', 'SEV4'])
      .optional()
      .describe('Optional incident severity level'),
    affectedServices: z
      .string()
      .trim()
      .min(1)
      .max(250)
      .optional()
      .describe('Optional comma-separated list of impacted services'),
    timeWindow: z
      .string()
      .trim()
      .min(1)
      .max(100)
      .optional()
      .describe('Optional incident start/end window'),
  })
  .strict();

function userPrompt(description: string, text: string) {
  return {
    description,
    messages: [
      {
        role: 'user' as const,
        content: {
          type: 'text' as const,
          text,
        },
      },
    ],
  };
}

export function registerDevOpsPrompts(server: McpServer): void {
  server.registerPrompt(
    'investigate_incident',
    {
      title: 'Investigate Incident',
      description:
        'Guides a structured, read-only incident investigation across host metrics, containers, health checks, logs, and CI/CD activity.',
      argsSchema: investigateIncidentArgsSchema,
    },
    (args) =>
      userPrompt(
        'Structured read-only incident investigation workflow.',
        [
          `Investigate the following incident: "${args.symptom}".`,
          args.service ? `Primary suspected service/container: ${args.service}.` : '',
          args.timeRange ? `Investigation time range: ${args.timeRange}.` : '',
          '',
          'Recommended read-only investigation steps:',
          '1. Read `health://services` or call `get_service_health_summary` to identify unhealthy/degraded endpoints.',
          '2. Read `system://overview` or call `get_system_metrics` to check CPU, memory, and disk saturation.',
          '3. Read `docker://containers` or call `list_containers` to spot stopped, restarting, or degraded containers.',
          '4. Call `get_recent_errors` and `search_logs` (filtered by service/time range) to gather raw error patterns, spike findings, and correlated events.',
          '5. If deployment-related, check recent `get_workflow_runs` or `list_commits`.',
          '',
          READ_ONLY_GROUNDING_RULES,
          '',
          'Output structure: Summary, Timeline, Confirmed Facts (with evidence), Hypotheses to Verify, Recommended Safe Next Checks.',
        ]
          .filter((line) => line.length > 0)
          .join('\n'),
      ),
  );

  server.registerPrompt(
    'analyze_system_health',
    {
      title: 'Analyze System Health',
      description:
        'Evaluates host CPU, memory, disk, OS uptime, and process usage using read-only system monitoring tools.',
      argsSchema: analyzeSystemHealthArgsSchema,
    },
    (args) =>
      userPrompt(
        'Read-only host system health and resource bottleneck analysis.',
        [
          `Analyze host system health (focus area: ${args.focusArea ?? 'all'}).`,
          args.thresholdNote ? `Threshold/SLO context: ${args.thresholdNote}.` : '',
          '',
          'Evidence to gather:',
          '1. Call `get_system_metrics` (or targeted `get_cpu_info`, `get_memory_info`, `get_disk_info`, `get_system_info`).',
          '2. Call `list_processes` sorted by CPU and/or memory to identify top resource consumers.',
          '3. Note any unavailable or `null` metrics explicitly instead of guessing.',
          '',
          READ_ONLY_GROUNDING_RULES,
          '',
          'Output structure: Resource Snapshot, Potential Bottlenecks (with exact metrics), Confirmed Facts vs Hypotheses, Safe Follow-up Actions.',
        ]
          .filter((line) => line.length > 0)
          .join('\n'),
      ),
  );

  server.registerPrompt(
    'debug_container',
    {
      title: 'Debug Docker Container',
      description:
        'Guides read-only troubleshooting of a specific Docker container using inspection, stats, and bounded logs.',
      argsSchema: debugContainerArgsSchema,
    },
    (args) => {
      const tail = args.logTail ?? '100';
      return userPrompt(
        'Read-only Docker container troubleshooting workflow.',
        [
          `Debug Docker container "${args.containerId}".`,
          args.symptom ? `Observed symptom: ${args.symptom}.` : '',
          '',
          'Evidence to gather:',
          `1. Call \`inspect_container\` with \`containerId: "${args.containerId}"\` to check state, exit code, restart count, health status, and resource limits.`,
          `2. Call \`get_container_stats\` with \`containerId: "${args.containerId}"\` to assess CPU, memory pressure, network, and block I/O.`,
          `3. Call \`get_container_logs\` with \`containerId: "${args.containerId}"\` and \`tail: ${tail}\` to inspect recent stdout/stderr messages.`,
          '4. Note: environment variables, command lines, and host mount sources are intentionally redacted for security.',
          '',
          READ_ONLY_GROUNDING_RULES,
          '',
          'Output structure: Container Status, Resource Observations, Key Log Evidence, Confirmed Facts vs Hypotheses, Safe Next Diagnostic Steps.',
        ]
          .filter((line) => line.length > 0)
          .join('\n'),
      );
    },
  );

  server.registerPrompt(
    'analyze_ci_failure',
    {
      title: 'Analyze CI/CD Failure',
      description:
        'Guides read-only investigation of GitHub Actions workflow failures, failed steps, job logs, and recent commits.',
      argsSchema: analyzeCiFailureArgsSchema,
    },
    (args) => {
      const repoLabel = args.owner ? `${args.owner}/${args.repo}` : args.repo;
      return userPrompt(
        'Read-only GitHub Actions CI/CD failure analysis.',
        [
          `Analyze CI/CD workflow failure(s) in repository "${repoLabel}".`,
          args.runId ? `Target workflow run ID: ${args.runId}.` : '',
          '',
          'Evidence to gather:',
          args.runId
            ? `1. Call \`get_workflow_details\` for \`repo: "${args.repo}"\`${args.owner ? `, \`owner: "${args.owner}"\`` : ''}, and \`runId: ${args.runId}\`.`
            : `1. Call \`get_workflow_runs\` with \`repo: "${args.repo}"\`${args.owner ? `, \`owner: "${args.owner}"\`` : ''}, and \`conclusion: "failure"\` to find the latest failed run.`,
          '2. Call `get_workflow_logs` for the failed run to retrieve redacted, bounded failure logs.',
          '3. Call `list_commits` (and `list_pull_requests` if relevant) to inspect recent changes correlated with the failing run.',
          '4. Clearly report if logs are expired, unavailable, or truncated.',
          '',
          READ_ONLY_GROUNDING_RULES,
          '',
          'Output structure: Failing Run & Jobs, Failed Steps, Log Evidence, Correlated Changes, Confirmed Facts vs Hypotheses, Suggested Investigation Steps.',
        ]
          .filter((line) => line.length > 0)
          .join('\n'),
      );
    },
  );

  server.registerPrompt(
    'summarize_logs',
    {
      title: 'Summarize Logs',
      description:
        'Guides concise summarization of centralized log entries, repeated errors, spikes, and source distribution.',
      argsSchema: summarizeLogsArgsSchema,
    },
    (args) =>
      userPrompt(
        'Read-only log summarization and pattern analysis.',
        [
          'Summarize recent application and container logs.',
          args.source ? `Filter by logical source: ${args.source}.` : '',
          args.severity ? `Focus on severity: ${args.severity}.` : '',
          args.timeRange ? `Time window: ${args.timeRange}.` : '',
          '',
          'Evidence to gather:',
          '1. Call `get_log_summary` to capture severity counts, top repeated errors, source distribution, and spike findings.',
          '2. Call `get_recent_errors` or `search_logs` with appropriate filters to verify representative raw messages.',
          '3. Report any `sourceWarnings` (e.g., unavailable Docker or unconfigured host log directories).',
          '',
          READ_ONLY_GROUNDING_RULES,
          '',
          'Output structure: Log Volume & Severity Breakdown, Top Error Patterns, Detected Spikes, Source Warnings/Gaps, Confirmed Facts vs Hypotheses.',
        ]
          .filter((line) => line.length > 0)
          .join('\n'),
      ),
  );

  server.registerPrompt(
    'generate_incident_report',
    {
      title: 'Generate Incident Report',
      description:
        'Generates a structured post-incident report grounded strictly in verified read-only evidence from DevOps MCP tools and resources.',
      argsSchema: generateIncidentReportArgsSchema,
    },
    (args) =>
      userPrompt(
        'Evidence-backed incident report template.',
        [
          `Draft an incident report for: "${args.incidentTitle}".`,
          args.severity ? `Severity: ${args.severity}.` : '',
          args.affectedServices ? `Affected services: ${args.affectedServices}.` : '',
          args.timeWindow ? `Incident window: ${args.timeWindow}.` : '',
          '',
          'Before writing, inspect relevant read-only sources (`logs://recent-errors`, `health://services`, `system://overview`, `docker://containers`, `audit://recent`, and relevant GitHub workflow tools).',
          '',
          READ_ONLY_GROUNDING_RULES,
          '',
          'Required report sections:',
          '1. Executive Summary',
          '2. Impact & Scope (mark unknown impact explicitly)',
          '3. Chronological Timeline (UTC timestamps from evidence only)',
          '4. Confirmed Facts & Evidence Sources',
          '5. Unconfirmed Hypotheses / Open Questions (avoid unsupported root-cause claims)',
          '6. Safe Follow-up & Preventive Recommendations',
        ]
          .filter((line) => line.length > 0)
          .join('\n'),
      ),
  );
}
