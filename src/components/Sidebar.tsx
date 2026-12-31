interface Props {
  active: string;
  onSelect: (v: string) => void;
}
const items = [
  { id: "feed", label: "Feed" },
  { id: "topics", label: "Topics" },
  { id: "saved", label: "Saved" },
  { id: "settings", label: "Settings" },
];
export function Sidebar({ active, onSelect }: Props) {
  return (
    <aside className="sidebar">
      <div className="sidebar-logo">TabIt</div>
      <nav>
        {items.map((it) => (
          <button
            key={it.id}
            className={`sidebar-item ${active === it.id ? "active" : ""}`}
            onClick={() => onSelect(it.id)}
          >
            {it.label}
          </button>
        ))}
      </nav>
    </aside>
  );
}