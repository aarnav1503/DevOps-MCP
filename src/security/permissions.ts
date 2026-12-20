import { AppError } from '../utils/errors.js';

export type ToolAccessMode = 'read' | 'mutate';

export type ToolCategory =
  | 'status'
  | 'system'
  | 'docker'
  | 'logs'
  | 'health'
  | 'github';

export const ALL_TOOL_CATEGORIES: readonly ToolCategory[] = [
  'status',
  'system',
  'docker',
  'logs',
  'health',
  'github',
];

export interface ToolPermissionMetadata {
  category: ToolCategory;
  mode: ToolAccessMode;
  operation: string;
}

/**
 * Authoritative permission registry for every registered MCP tool.
 * Unknown tools fail closed (denied by default).
 */
export const TOOL_PERMISSION_REGISTRY: Readonly<
  Record<string, ToolPermissionMetadata>
> = {
  // Phase 1: Status
  get_server_status: { category: 'status', mode: 'read', operation: 'server.status' },

  // Phase 2: System monitoring
  get_system_metrics: { category: 'system', mode: 'read', operation: 'system.metrics' },
  get_cpu_info: { category: 'system', mode: 'read', operation: 'system.cpu' },
  get_memory_info: { category: 'system', mode: 'read', operation: 'system.memory' },
  get_disk_info: { category: 'system', mode: 'read', operation: 'system.disk' },
  get_system_info: { category: 'system', mode: 'read', operation: 'system.info' },
  list_processes: { category: 'system', mode: 'read', operation: 'system.processes' },

  // Phase 3: Docker monitoring
  list_containers: { category: 'docker', mode: 'read', operation: 'docker.list' },
  inspect_container: { category: 'docker', mode: 'read', operation: 'docker.inspect' },
  get_container_logs: { category: 'docker', mode: 'read', operation: 'docker.logs' },
  get_container_stats: { category: 'docker', mode: 'read', operation: 'docker.stats' },

  // Phase 4: Logs & incident investigation
  search_logs: { category: 'logs', mode: 'read', operation: 'logs.search' },
  get_recent_errors: { category: 'logs', mode: 'read', operation: 'logs.errors' },
  get_log_summary: { category: 'logs', mode: 'read', operation: 'logs.summary' },

  // Phase 5: Service health checks
  check_service_health: { category: 'health', mode: 'read', operation: 'health.check' },
  list_monitored_services: { category: 'health', mode: 'read', operation: 'health.list' },
  get_service_health_summary: { category: 'health', mode: 'read', operation: 'health.summary' },

  // Phase 6: GitHub & CI/CD
  list_repositories: { category: 'github', mode: 'read', operation: 'github.repos.list' },
  get_repository_details: { category: 'github', mode: 'read', operation: 'github.repos.get' },
  list_commits: { category: 'github', mode: 'read', operation: 'github.commits.list' },
  list_pull_requests: { category: 'github', mode: 'read', operation: 'github.prs.list' },
  get_workflow_runs: { category: 'github', mode: 'read', operation: 'github.workflows.list' },
  get_workflow_details: { category: 'github', mode: 'read', operation: 'github.workflows.get' },
  get_workflow_logs: { category: 'github', mode: 'read', operation: 'github.workflows.logs' },
};

export const RESOURCE_PERMISSION_REGISTRY: Readonly<
  Record<string, ToolPermissionMetadata>
> = {
  'system-overview': { category: 'system', mode: 'read', operation: 'resource.system.overview' },
  'docker-containers': { category: 'docker', mode: 'read', operation: 'resource.docker.containers' },
  'health-services': { category: 'health', mode: 'read', operation: 'resource.health.services' },
  'logs-recent-errors': { category: 'logs', mode: 'read', operation: 'resource.logs.recent_errors' },
  'github-repositories': { category: 'github', mode: 'read', operation: 'resource.github.repositories' },
  'github-workflows': { category: 'github', mode: 'read', operation: 'resource.github.workflows' },
  'audit-recent': { category: 'status', mode: 'read', operation: 'resource.audit.recent' },
};

export const PROMPT_PERMISSION_REGISTRY: Readonly<
  Record<string, ToolPermissionMetadata>
> = {
  investigate_incident: { category: 'logs', mode: 'read', operation: 'prompt.investigate_incident' },
  analyze_system_health: { category: 'system', mode: 'read', operation: 'prompt.analyze_system_health' },
  debug_container: { category: 'docker', mode: 'read', operation: 'prompt.debug_container' },
  analyze_ci_failure: { category: 'github', mode: 'read', operation: 'prompt.analyze_ci_failure' },
  summarize_logs: { category: 'logs', mode: 'read', operation: 'prompt.summarize_logs' },
  generate_incident_report: { category: 'status', mode: 'read', operation: 'prompt.generate_incident_report' },
};

export interface PermissionDecision {
  allowed: boolean;
  category: ToolCategory | 'unknown';
  mode: ToolAccessMode;
  operation: string;
  reason: string | null;
}

export interface PermissionServiceOptions {
  enableMutations?: boolean | undefined;
  allowedCategories?: ReadonlyArray<ToolCategory> | undefined;
  allowedTools?: ReadonlyArray<string> | undefined;
  deniedTools?: ReadonlyArray<string> | undefined;
  extraRegistry?: Readonly<Record<string, ToolPermissionMetadata>> | undefined;
}

/**
 * Centralized, read-only-by-default authorization service evaluated before
 * every MCP tool execution. Designed so future mutating operations plug into
 * the same policy gate without changing transport code.
 */
export class PermissionService {
  private readonly enableMutations: boolean;
  private readonly allowedCategories: ReadonlySet<ToolCategory>;
  private readonly allowedTools: ReadonlySet<string> | null;
  private readonly deniedTools: ReadonlySet<string>;
  private readonly registry: Readonly<Record<string, ToolPermissionMetadata>>;

  constructor(options: PermissionServiceOptions = {}) {
    this.enableMutations = options.enableMutations ?? false;
    this.allowedCategories = new Set(
      options.allowedCategories && options.allowedCategories.length > 0
        ? options.allowedCategories
        : ALL_TOOL_CATEGORIES,
    );
    this.allowedTools =
      options.allowedTools && options.allowedTools.length > 0
        ? new Set(options.allowedTools.map((name) => name.trim()))
        : null;
    this.deniedTools = new Set(
      (options.deniedTools ?? []).map((name) => name.trim()),
    );
    this.registry = {
      ...TOOL_PERMISSION_REGISTRY,
      ...(options.extraRegistry ?? {}),
    };
  }

  public getMetadata(toolName: string): ToolPermissionMetadata | undefined {
    return this.registry[toolName];
  }

  public evaluateToolCall(
    toolName: string,
    modeOverride?: ToolAccessMode,
  ): PermissionDecision {
    const metadata = this.registry[toolName];
    if (metadata === undefined) {
      return {
        allowed: false,
        category: 'unknown',
        mode: modeOverride ?? 'mutate',
        operation: 'unknown',
        reason: `Tool "${toolName}" is not registered in the permission policy.`,
      };
    }

    const mode = modeOverride ?? metadata.mode;

    if (this.deniedTools.has(toolName)) {
      return {
        allowed: false,
        category: metadata.category,
        mode,
        operation: metadata.operation,
        reason: `Tool "${toolName}" is explicitly denied by security policy.`,
      };
    }

    if (this.allowedTools !== null && !this.allowedTools.has(toolName)) {
      return {
        allowed: false,
        category: metadata.category,
        mode,
        operation: metadata.operation,
        reason: `Tool "${toolName}" is not in the configured tool allowlist.`,
      };
    }

    if (!this.allowedCategories.has(metadata.category)) {
      return {
        allowed: false,
        category: metadata.category,
        mode,
        operation: metadata.operation,
        reason: `Category "${metadata.category}" is disabled by security policy.`,
      };
    }

    if (mode === 'mutate' && !this.enableMutations) {
      return {
        allowed: false,
        category: metadata.category,
        mode,
        operation: metadata.operation,
        reason:
          'Infrastructure mutations are disabled by default (ENABLE_MUTATIONS=false).',
      };
    }

    return {
      allowed: true,
      category: metadata.category,
      mode,
      operation: metadata.operation,
      reason: null,
    };
  }

  public assertToolAllowed(
    toolName: string,
    modeOverride?: ToolAccessMode,
  ): PermissionDecision {
    const decision = this.evaluateToolCall(toolName, modeOverride);
    if (!decision.allowed) {
      throw new AppError({
        code: 'PERMISSION_DENIED',
        message: decision.reason ?? 'Operation denied by security policy.',
        expose: true,
      });
    }
    return decision;
  }

  public evaluateResourceRead(resourceName: string): PermissionDecision {
    const metadata = RESOURCE_PERMISSION_REGISTRY[resourceName];
    if (metadata === undefined) {
      return {
        allowed: false,
        category: 'unknown',
        mode: 'read',
        operation: 'resource.unknown',
        reason: `Resource "${resourceName}" is not registered in the permission policy.`,
      };
    }

    if (!this.allowedCategories.has(metadata.category)) {
      return {
        allowed: false,
        category: metadata.category,
        mode: metadata.mode,
        operation: metadata.operation,
        reason: `Category "${metadata.category}" is disabled by security policy.`,
      };
    }

    return {
      allowed: true,
      category: metadata.category,
      mode: metadata.mode,
      operation: metadata.operation,
      reason: null,
    };
  }

  public evaluatePromptGet(promptName: string): PermissionDecision {
    const metadata = PROMPT_PERMISSION_REGISTRY[promptName];
    if (metadata === undefined) {
      return {
        allowed: false,
        category: 'unknown',
        mode: 'read',
        operation: 'prompt.unknown',
        reason: `Prompt "${promptName}" is not registered in the permission policy.`,
      };
    }

    if (!this.allowedCategories.has(metadata.category)) {
      return {
        allowed: false,
        category: metadata.category,
        mode: metadata.mode,
        operation: metadata.operation,
        reason: `Category "${metadata.category}" is disabled by security policy.`,
      };
    }

    return {
      allowed: true,
      category: metadata.category,
      mode: metadata.mode,
      operation: metadata.operation,
      reason: null,
    };
  }

  public describePolicy(): {
    enableMutations: boolean;
    allowedCategories: ToolCategory[];
    allowedToolsConfigured: boolean;
    deniedToolsCount: number;
  } {
    return {
      enableMutations: this.enableMutations,
      allowedCategories: [...this.allowedCategories].sort(),
      allowedToolsConfigured: this.allowedTools !== null,
      deniedToolsCount: this.deniedTools.size,
    };
  }
}
