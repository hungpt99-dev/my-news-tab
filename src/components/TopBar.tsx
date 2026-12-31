interface Props {
  search: string;
  onSearch: (value: string) => void;
  onNewTopic: () => void;
  onRefreshAll: () => void;
  refreshing?: boolean;
}

export function TopBar({ search, onSearch, onNewTopic, onRefreshAll, refreshing = false }: Props) {
  return (
    <header className="topbar">
      <label className="topbar-search">
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
          <circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" strokeWidth="2" />
          <path d="m16.5 16.5 4 4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
        <input
          type="search"
          value={search}
          onChange={(e) => onSearch(e.target.value)}
          placeholder="Search loaded articles…"
          aria-label="Search articles by title or summary"
        />
      </label>
      <div className="topbar-actions">
        <button className="btn-primary" onClick={onNewTopic} type="button">
          <span aria-hidden>＋</span> New topic
        </button>
        <button
          className="btn-ghost"
          onClick={onRefreshAll}
          type="button"
          aria-label="Refresh all feeds, bypassing cache"
          disabled={refreshing}
        >
          {refreshing ? "Refreshing…" : "↻ Refresh all"}
        </button>
      </div>
    </header>
  );
}