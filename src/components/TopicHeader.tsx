import type { ReactNode } from "react";

interface Props {
  title?: string;
  updated?: ReactNode;
  controls?: ReactNode;
  actions?: ReactNode;
}

/** Compact one-row topic header: title, updated time, filters/sort, actions. */
export function TopicHeader({ title, updated, controls, actions }: Props) {
  return (
    <div className="topic-header">
      <div className="topic-heading">
        {title && <h2 className="topic-title">{title}</h2>}
        {updated && <span className="topic-updated">{updated}</span>}
      </div>
      {(controls || actions) && (
        <div className="topic-controls">
          {controls && <div className="topic-filters">{controls}</div>}
          {actions && <div className="topic-actions">{actions}</div>}
        </div>
      )}
    </div>
  );
}
