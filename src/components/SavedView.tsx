import { useState } from "react";
import { loadJSON, saveJSON } from "../storage/tabStorage";
import type { SavedArticle } from "../types/tab";

const KEY = "savedArticles";

export function loadSaved(): SavedArticle[] {
  const store = loadJSON<{ v: number; items: SavedArticle[] }>(KEY, { v: 1, items: [] });
  return store.items ?? [];
}

export function saveSaved(items: SavedArticle[]) {
  saveJSON(KEY, { v: 1, items });
}

export function SavedView() {
  const [items, setItems] = useState<SavedArticle[]>(() => loadSaved());
  function remove(id: string) {
    const next = items.filter((i) => i.id !== id);
    setItems(next);
    saveSaved(next);
  }
  if (items.length === 0) {
    return <div className="empty-state"><p>No saved articles yet.</p></div>;
  }
  return (
    <div className="saved-view">
      {items.map((a) => (
        <article key={a.id} className="article-card">
          <a href={a.url} target="_blank" rel="noreferrer" className="article-title">{a.title}</a>
          {a.summary && <p className="article-summary">{a.summary}</p>}
          <button onClick={() => remove(a.id)}>Remove</button>
        </article>
      ))}
    </div>
  );
}
