import { useState, type FormEvent } from "react";
import { useI18n } from "../i18n";
import type { TopicFeed } from "../types/news";
import { Icon } from "./Icon";

export interface TopicInput {
  title: string;
  query: string;
}

interface Props {
  initial?: TopicFeed | null;
  onSave: (input: TopicInput) => void;
  onClose: () => void;
}

export function TopicEditor({ initial, onSave, onClose }: Props) {
  const { t } = useI18n();
  const [title, setTitle] = useState(initial?.title ?? "");
  const [query, setQuery] = useState(initial?.query ?? "");
  const [error, setError] = useState("");

  function submit(e: FormEvent) {
    e.preventDefault();
    const q = query.trim();
    const trimmedTitle = title.trim();
    if (!trimmedTitle || !q) {
      setError(t("topics.badQuery"));
      return;
    }
    onSave({ title: trimmedTitle.slice(0, 80), query: q.slice(0, 200) });
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-label={initial ? t("topics.formEdit") : t("topics.formNew")}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-head">
          <h2>{initial ? t("topics.formEdit") : t("topics.formNew")}</h2>
          <button className="icon-btn" onClick={onClose} aria-label={t("topics.cancel")}>
            <Icon name="close" size={18} />
          </button>
        </div>
        <form className="modal-form" onSubmit={submit}>
          <label className="field">
            <span>{t("topics.fieldTitle")}</span>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t("topics.titlePlaceholder")}
              autoFocus
            />
          </label>
          <label className="field">
            <span>{t("topics.fieldQuery")}</span>
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("topics.queryPlaceholder")}
            />
          </label>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <div className="modal-actions">
            <button type="button" className="btn-ghost" onClick={onClose}>
              {t("topics.cancel")}
            </button>
            <button type="submit" className="btn-primary">
              {t("topics.save")}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
