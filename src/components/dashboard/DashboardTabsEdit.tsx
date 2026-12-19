"use client";

import { DragDropContext, Droppable, Draggable, type DropResult } from "@hello-pangea/dnd";
import { HugeiconsIcon } from "@hugeicons/react";
import { Cancel01Icon } from "@hugeicons/core-free-icons";
import { TAB_MAP } from "@/src/lib/dashboardTabs";

// Reordenar y quitar pestañas en modo «Personalizar». Vive aparte para que la librería de arrastre solo se descargue al editar.
interface DashboardTabsEditProps {
  tabIds: string[];
  onReorder: (nextIds: string[]) => void;
  onRemove: (id: string) => void;
}

export default function DashboardTabsEdit({ tabIds, onReorder, onRemove }: DashboardTabsEditProps) {
  const tabs = tabIds.map((id) => TAB_MAP[id]).filter(Boolean);

  function handleDragEnd(result: DropResult) {
    if (!result.destination) return;
    const next = Array.from(tabIds);
    const [moved] = next.splice(result.source.index, 1);
    next.splice(result.destination.index, 0, moved);
    onReorder(next);
  }

  return (
    <DragDropContext onDragEnd={handleDragEnd}>
      <Droppable droppableId="dashboard-tabs" direction="horizontal">
        {(provided) => (
          <div ref={provided.innerRef} {...provided.droppableProps} className="flex items-center">
            {tabs.map((tab, index) => (
              <Draggable key={tab.id} draggableId={tab.id} index={index}>
                {(dragProvided) => (
                  <div
                    ref={dragProvided.innerRef}
                    {...dragProvided.draggableProps}
                    {...dragProvided.dragHandleProps}
                    className="flex items-center gap-1.5 px-3 py-4 text-sm font-medium whitespace-nowrap border-b-2 border-transparent text-text-secondary cursor-grab active:cursor-grabbing"
                  >
                    <HugeiconsIcon icon={tab.icon} size={14} />
                    {tab.label}
                    <button
                      onClick={() => onRemove(tab.id)}
                      type="button"
                      className="-my-2 ml-0.5 flex size-11 items-center justify-center rounded-full text-text-secondary hover:bg-danger-soft hover:text-danger lg:size-7"
                      aria-label={`Quitar pestaña ${tab.label}`}
                    >
                      <HugeiconsIcon icon={Cancel01Icon} size={12} />
                    </button>
                  </div>
                )}
              </Draggable>
            ))}
            {provided.placeholder}
          </div>
        )}
      </Droppable>
    </DragDropContext>
  );
}
