import { AlertCircle, WifiOff } from "lucide-react";
import { ApiError } from "@/services/api-client";

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const isNetwork = error instanceof ApiError && error.kind === "network";
  const Icon = isNetwork ? WifiOff : AlertCircle;
  const message = error instanceof Error ? error.message : "Something went wrong.";
  return (
    <div role="alert" className="flex flex-col items-center gap-2 py-12 text-center">
      <Icon className="h-6 w-6 text-danger" aria-hidden />
      <p className="font-medium">{isNetwork ? "Backend unreachable" : "Request failed"}</p>
      <p className="max-w-md text-secondary-foreground">{message}</p>
      {error instanceof ApiError && error.requestId && (
        <p className="tabular text-xs text-muted-foreground">Request ID: {error.requestId}</p>
      )}
      {onRetry && (
        <button
          onClick={onRetry}
          className="mt-2 rounded-control bg-primary px-3.5 py-2 text-sm text-primary-foreground transition-colors hover:bg-primary-hover"
        >
          Try again
        </button>
      )}
    </div>
  );
}
