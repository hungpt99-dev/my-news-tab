import { useState, type DragEvent } from "react";
import type { ApiKeys } from "../storage/apiKeyStorage";
import type { GenericMapping, WidgetConfig } from "../types/widget";
import { WidgetCard } from "./WidgetCard";

interface Props {
  widgets: WidgetConfig[];
  apiKeys: ApiKeys;
  onRemove: (id: string) => void;
  onMappingResolved: (id: string, mapping: GenericMapping) => void;
  onUpdateParams: (id: string, patch: Record<string, unknown>) => void;
  onOpenSettings: (prefillName?: string) => void;
  onNewTopic?: () => void;
  refreshToken?: number;
  onReorder?: (fromId: string, toId: string) => void;
}

export function WidgetGrid({
  widgets,
  apiKeys,
  onRemove,
  onMappingResolved,
  onUpdateParams,
  onOpenSettings,
  onNewTopic,
  refreshToken = 0,
  onReorder,
}: Props) {
  const [dragId, setDragId] = useState<string | null>(null);

  function handleDragStart(e: DragEvent<HTMLButtonElement>, id: string) {
    setDragId(id);
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", id);
  }

  function handleDragOver(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
  }

  function handleDrop(e: DragEvent<HTMLDivElement>, targetId: string) {
    e.preventDefault();
    const fromId = e.dataTransfer.getData("text/plain") || dragId;
    setDragId(null);
    if (fromId && fromId !== targetId) onReorder?.(fromId, targetId);
  }

  return (
    <main className="widget-grid">
      {widgets.map((w) => (
        <div
          key={w.id}
          className={`widget-drag-wrap widget-drag-${w.type} ${dragId === w.id ? "dragging" : ""}`}
          onDragOver={handleDragOver}
          onDrop={(e) => handleDrop(e, w.id)}
        >
          <WidgetCard
            config={w}
            apiKeys={apiKeys}
            onRemove={onRemove}
            onMappingResolved={onMappingResolved}
            onUpdateParams={onUpdateParams}
            onOpenSettings={onOpenSettings}
            onNewTopic={onNewTopic}
            refreshToken={refreshToken}
            dragHandle={
              <button
                type="button"
                className="icon-btn drag-handle"
                draggable
                onDragStart={(e) => handleDragStart(e, w.id)}
                onDragEnd={() => setDragId(null)}
                aria-label={`Drag ${w.title} to reorder`}
                title="Drag to reorder"
              >
                ⠿
              </button>
            }
          />
        </div>
      ))}
    </main>
  );
}
