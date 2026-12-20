import { ArrowLeft, Compass } from "lucide-react";
import { Link } from "react-router-dom";

export default function NotFoundPage() {
  return (
    <section
      aria-label="Page not found"
      className="mx-auto max-w-lg rounded-card border bg-surface p-8 text-center shadow-card"
    >
      <div className="mx-auto mb-4 flex h-11 w-11 items-center justify-center rounded-control border border-border bg-background text-secondary-foreground">
        <Compass className="h-5 w-5" aria-hidden="true" />
      </div>
      <p className="tabular text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        Error 404
      </p>
      <h1 className="mt-1 text-xl font-semibold text-foreground">Page not found</h1>
      <p className="mt-2 text-sm text-secondary-foreground">
        The route you requested does not exist in DevOps MCP.
      </p>
      <Link
        to="/"
        className="mt-6 inline-flex h-9 items-center gap-2 rounded-control bg-primary px-4 text-[13px] font-medium text-primary-foreground transition-colors hover:bg-primary-hover"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Return to Overview
      </Link>
    </section>
  );
}
