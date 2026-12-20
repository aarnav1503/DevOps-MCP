import { CheckCircle2, Lock } from "lucide-react";
import {
  KNOWN_TOOL_CATEGORIES,
  type PermissionPolicy,
} from "../types/security.types";
import { formatCategoryLabel } from "../utils/security.utils";

export interface AccessControlPanelProps {
  policy: PermissionPolicy | null;
}

export function AccessControlPanel({ policy }: AccessControlPanelProps) {
  if (!policy) return null;

  const allowedSet = new Set(policy.allowedCategories.map((c) => c.toLowerCase()));
  const extraCategories = policy.allowedCategories.filter(
    (c) => !KNOWN_TOOL_CATEGORIES.includes(c.toLowerCase() as (typeof KNOWN_TOOL_CATEGORIES)[number]),
  );
  const allCategories = [...KNOWN_TOOL_CATEGORIES, ...extraCategories];

  return (
    <section
      aria-label="Category permissions and read-only restrictions"
      className="rounded-card border border-border bg-surface p-5 shadow-card"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-foreground">Category Permissions</h2>
          <p className="mt-0.5 text-xs text-secondary-foreground">
            Read-only reflection of active category rules from PermissionService. Policy changes
            require backend configuration updates.
          </p>
        </div>
        <span className="inline-flex items-center gap-1 rounded-[6px] border border-border bg-background px-2 py-0.5 text-[11px] font-medium text-secondary-foreground">
          <Lock className="h-3 w-3 text-muted-foreground" aria-hidden="true" />
          Read-only view
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
        {allCategories.map((category) => {
          const allowed = allowedSet.has(category.toLowerCase());
          return (
            <div
              key={category}
              className="flex items-center justify-between gap-2 rounded-control border border-border bg-background/50 px-3 py-2 text-xs"
            >
              <span className="truncate font-medium text-foreground">
                {formatCategoryLabel(category)}
              </span>
              {allowed ? (
                <CheckCircle2
                  className="h-3.5 w-3.5 shrink-0 text-success"
                  aria-label="Allowed"
                />
              ) : (
                <Lock className="h-3.5 w-3.5 shrink-0 text-danger" aria-label="Disabled" />
              )}
            </div>
          );
        })}
      </div>

      <p className="mt-3 text-[11px] text-muted-foreground">
        Individual allowlisted/denylisted tool names and confirmation-token settings are not
        exposed by <code className="font-mono">/api/v1/audit/policy</code>.
      </p>
    </section>
  );
}
