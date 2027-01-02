import { useI18n, type TranslationKey } from "../i18n";

interface Props {
  active: string;
  onSelect: (v: string) => void;
}

type IconName = "feed" | "topics" | "saved" | "settings";

const items: { id: IconName; labelKey: TranslationKey }[] = [
  { id: "feed", labelKey: "nav.feed" },
  { id: "topics", labelKey: "nav.topics" },
  { id: "saved", labelKey: "nav.saved" },
  { id: "settings", labelKey: "nav.settings" },
];

function Icon({ name }: { name: IconName }) {
  switch (name) {
    case "feed":
      return (
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
          <path d="M4 5.5h16M4 12h16M4 18.5h10" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case "topics":
      return (
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
          <path
            d="M4 7a2 2 0 0 1 2-2h4l2 2h6a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7Z"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "saved":
      return (
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
          <path
            d="M6 3.5h12a1 1 0 0 1 1 1V21l-7-4.2L5 21V4.5a1 1 0 0 1 1-1Z"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "settings":
      return (
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
          <circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" strokeWidth="2" />
          <path
            d="M12 2.5v3M12 18.5v3M4.2 6.2l2.1 2.1M17.7 15.7l2.1 2.1M2.5 12h3M18.5 12h3M4.2 17.8l2.1-2.1M17.7 8.3l2.1-2.1"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      );
  }
}

export function Sidebar({ active, onSelect }: Props) {
  const { t } = useI18n();
  return (
    <aside className="sidebar" aria-label={t("nav.primary")}>
      <div className="sidebar-logo" title={t("app.name")}>
        <span className="logo-mark" aria-hidden>
          N
        </span>
        <span className="logo-text">{t("app.name")}</span>
      </div>
      <nav className="sidebar-nav">
        {items.map((it) => {
          const label = t(it.labelKey);
          return (
            <button
              key={it.id}
              type="button"
              className={`sidebar-item ${active === it.id ? "active" : ""}`}
              onClick={() => onSelect(it.id)}
              aria-current={active === it.id ? "page" : undefined}
              title={label}
            >
              <span className="sidebar-icon">
                <Icon name={it.id} />
              </span>
              <span className="sidebar-label">{label}</span>
            </button>
          );
        })}
      </nav>
    </aside>
  );
}
