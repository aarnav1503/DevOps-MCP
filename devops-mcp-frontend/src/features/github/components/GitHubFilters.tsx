import { RotateCcw, Search, X } from "lucide-react";
import type {
  RepoSort,
  RepoTypeFilter,
  SortDirection,
} from "../types/github.types";

export interface GitHubRepoFiltersProps {
  nameFilter: string;
  onChangeNameFilter: (value: string) => void;
  typeFilter: RepoTypeFilter;
  onChangeTypeFilter: (value: RepoTypeFilter) => void;
  hasOwnerOverride: boolean;
  languageFilter: string;
  availableLanguages: string[];
  onChangeLanguageFilter: (value: string) => void;
  sort: RepoSort;
  direction: SortDirection;
  onChangeSort: (value: RepoSort) => void;
  onToggleDirection: () => void;
  hasActiveFilters: boolean;
  onReset: () => void;
}

export function GitHubFilters({
  nameFilter,
  onChangeNameFilter,
  typeFilter,
  onChangeTypeFilter,
  hasOwnerOverride,
  languageFilter,
  availableLanguages,
  onChangeLanguageFilter,
  sort,
  direction,
  onChangeSort,
  onToggleDirection,
  hasActiveFilters,
  onReset,
}: GitHubRepoFiltersProps) {
  return (
    <div className="mb-4 flex flex-col gap-3 border-b border-border pb-4 xl:flex-row xl:items-center xl:justify-between">
      <div className="relative w-full xl:max-w-xs">
        <Search
          className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <input
          type="search"
          aria-label="Filter repositories by name"
          value={nameFilter}
          onChange={(event) => onChangeNameFilter(event.target.value)}
          maxLength={100}
          placeholder="Filter repository name…"
          className="h-8 w-full rounded-control border border-border bg-surface pl-8 pr-8 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
        />
        {nameFilter.length > 0 && (
          <button
            type="button"
            onClick={() => onChangeNameFilter("")}
            aria-label="Clear repository filter"
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {!hasOwnerOverride && (
          <select
            aria-label="Filter by repository visibility"
            value={typeFilter}
            onChange={(event) => onChangeTypeFilter(event.target.value as RepoTypeFilter)}
            className="h-8 rounded-control border border-border bg-surface px-2.5 text-xs text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
          >
            <option value="all">All types</option>
            <option value="owner">Owner</option>
            <option value="public">Public</option>
            <option value="private">Private</option>
            <option value="member">Member</option>
          </select>
        )}

        <select
          aria-label="Filter loaded repositories by language"
          title="Applies client-side to the currently loaded page"
          value={languageFilter}
          onChange={(event) => onChangeLanguageFilter(event.target.value)}
          disabled={availableLanguages.length === 0}
          className="h-8 rounded-control border border-border bg-surface px-2.5 text-xs text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15 disabled:cursor-not-allowed disabled:bg-background disabled:text-muted-foreground"
        >
          <option value="">All languages (page)</option>
          {availableLanguages.map((lang) => (
            <option key={lang} value={lang}>
              {lang}
            </option>
          ))}
        </select>

        <select
          aria-label="Sort repositories by"
          value={sort}
          onChange={(event) => onChangeSort(event.target.value as RepoSort)}
          className="h-8 rounded-control border border-border bg-surface px-2.5 text-xs text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
        >
          <option value="updated">Updated</option>
          <option value="pushed">Pushed</option>
          <option value="created">Created</option>
          <option value="full_name">Name</option>
        </select>

        <button
          type="button"
          onClick={onToggleDirection}
          aria-label={`Sort direction: ${direction === "asc" ? "ascending" : "descending"}`}
          className="inline-flex h-8 items-center rounded-control border border-border bg-surface px-2.5 text-xs font-medium text-foreground hover:bg-background"
        >
          {direction === "asc" ? "Asc" : "Desc"}
        </button>

        {hasActiveFilters && (
          <button
            type="button"
            onClick={onReset}
            className="inline-flex h-8 items-center gap-1 rounded-control border border-border bg-surface px-2.5 text-xs font-medium text-secondary-foreground hover:bg-background hover:text-foreground"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            Reset
          </button>
        )}
      </div>
    </div>
  );
}
