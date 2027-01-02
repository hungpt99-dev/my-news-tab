import { useI18n, type TranslationKey } from "../i18n";
import { Icon } from "./Icon";

interface Props {
  active: string;
  onSelect: (v: string) => void;
  collapsed?: boolean;
  position?: "left" | "right";
}

const items: { id: "feed" | "topics" | "saved" | "settings"; labelKey: TranslationKey }[] = [
  { id: "feed", labelKey: "nav.feed" },
  { id: "topics", labelKey: "nav.topics" },
  { id: "saved", labelKey: "nav.saved" },
  { id: "settings", labelKey: "nav.settings" },
];

export function Sidebar({ active, onSelect, collapsed = false, position = "left" }: Props) {
  const { t } = useI18n();
  return (
    <aside
      className={`sidebar ${collapsed ? "is-collapsed" : ""} ${position === "right" ? "is-right" : ""}`}
      aria-label={t("nav.primary")}
    >
      <div className="sidebar-logo" title={t("app.name")}>
        <span className="logo-mark" aria-hidden>
          N
        </span>
        <span className="sidebar-label logo-text">{t("app.name")}</span>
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
              aria-label={label}
              title={label}
            >
              <span className="sidebar-icon">
                <Icon name={it.id} size={20} />
              </span>
              <span className="sidebar-label">{label}</span>
            </button>
          );
        })}
      </nav>
    </aside>
  );
}
