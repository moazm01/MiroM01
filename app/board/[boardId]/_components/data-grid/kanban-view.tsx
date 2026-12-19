"use client";

import { Plus } from "lucide-react";
import React, { useMemo, useState } from "react";

import type { DataGridColumn, DataGridRow } from "@/types/canvas";

type KanbanViewProps = {
  columns: DataGridColumn[];
  rows: DataGridRow[];
  groupByColumnId?: string;
  globalFilter: string;
  locked?: boolean;
  onUpdateCell: (rowId: string, colId: string, value: string | boolean) => void;
  onAddRowWithValues: (cells: Record<string, string | boolean>) => void;
};

export const KanbanView = ({
  columns,
  rows,
  groupByColumnId,
  globalFilter,
  locked,
  onUpdateCell,
  onAddRowWithValues,
}: KanbanViewProps) => {
  const [draggedRowId, setDraggedRowId] = useState<string | null>(null);

  const groupCol = useMemo(() => {
    if (groupByColumnId) {
      const explicit = columns.find((c) => c.id === groupByColumnId);
      if (explicit) return explicit;
    }
    return (
      columns.find((c) => c.type === "select") ||
      columns.find((c) => c.type === "priority") ||
      columns[0]
    );
  }, [columns, groupByColumnId]);

  const titleCol = useMemo(
    () => columns.find((c) => c.id !== groupCol?.id) || columns[0],
    [columns, groupCol],
  );

  const filteredRows = useMemo(() => {
    const q = globalFilter.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) =>
      Object.values(r.cells || {}).some((v) => String(v).toLowerCase().includes(q)),
    );
  }, [globalFilter, rows]);

  const lanes = useMemo(() => {
    if (!groupCol) return [];
    const baseOptions =
      groupCol.options && groupCol.options.length > 0
        ? groupCol.options
        : groupCol.type === "priority"
          ? ["High", "Medium", "Low"]
          : ["Todo", "Doing", "Done"];

    const allKeys = new Set<string>(baseOptions);
    for (const r of filteredRows) {
      const v = String(r.cells?.[groupCol.id] || "").trim();
      if (v) allKeys.add(v);
      else allKeys.add("Uncategorized");
    }

    return Array.from(allKeys).map((lane) => ({
      key: lane,
      items: filteredRows.filter((r) => {
        const v = String(r.cells?.[groupCol.id] || "").trim() || "Uncategorized";
        return v === lane;
      }),
    }));
  }, [filteredRows, groupCol]);

  if (!groupCol) {
    return (
      <div className="p-4 text-xs text-muted-foreground">
        Add a column to use Kanban view.
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-x-auto overflow-y-hidden p-2.5 flex gap-2.5 items-stretch">
      {lanes.map((lane) => (
        <div
          key={lane.key}
          onDragOver={(e) => {
            if (!locked && draggedRowId) e.preventDefault();
          }}
          onDrop={(e) => {
            e.preventDefault();
            if (locked || !draggedRowId) return;
            const nextVal = lane.key === "Uncategorized" ? "" : lane.key;
            onUpdateCell(draggedRowId, groupCol.id, nextVal);
            setDraggedRowId(null);
          }}
          className="w-52 shrink-0 rounded-lg bg-neutral-100/80 dark:bg-neutral-800/60 border border-neutral-200/70 dark:border-neutral-700/60 flex flex-col max-h-full"
        >
          <div className="px-2.5 py-2 flex items-center justify-between border-b border-neutral-200/70 dark:border-neutral-700/60 shrink-0">
            <span className="text-xs font-semibold truncate">{lane.key}</span>
            <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-white dark:bg-neutral-900 text-muted-foreground font-medium">
              {lane.items.length}
            </span>
          </div>

          <div className="flex-1 overflow-y-auto p-1.5 space-y-1.5">
            {lane.items.map((item) => {
              const titleVal = titleCol ? String(item.cells?.[titleCol.id] || "") : "";
              const metaCols = columns.filter(
                (c) => c.id !== groupCol.id && c.id !== titleCol?.id,
              );
              return (
                <div
                  key={item.id}
                  draggable={!locked}
                  onDragStart={() => setDraggedRowId(item.id)}
                  onDragEnd={() => setDraggedRowId(null)}
                  className="p-2 rounded-md bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 shadow-sm space-y-1.5 cursor-grab active:cursor-grabbing"
                >
                  {titleCol && (
                    <input
                      disabled={locked}
                      value={titleVal}
                      placeholder="Card title..."
                      onChange={(e) =>
                        onUpdateCell(item.id, titleCol.id, e.target.value)
                      }
                      className="w-full text-xs font-medium bg-transparent outline-none"
                    />
                  )}
                  {metaCols.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {metaCols.slice(0, 3).map((mc) => {
                        const val = item.cells?.[mc.id];
                        if (val === undefined || val === "" || val === false) return null;
                        return (
                          <span
                            key={mc.id}
                            className="px-1.5 py-0.5 rounded bg-neutral-100 dark:bg-neutral-800 text-[10px] text-muted-foreground truncate max-w-full"
                          >
                            {mc.name}: {String(val)}
                          </span>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {!locked && lane.key !== "Uncategorized" && (
            <button
              type="button"
              onClick={() =>
                onAddRowWithValues({
                  ...(titleCol ? { [titleCol.id]: "New item" } : {}),
                  [groupCol.id]: lane.key,
                })
              }
              className="px-2.5 py-1.5 text-[11px] text-muted-foreground hover:text-foreground flex items-center gap-1 border-t border-neutral-200/60 dark:border-neutral-700/60 shrink-0"
            >
              <Plus className="h-3 w-3" /> Add card
            </button>
          )}
        </div>
      ))}
    </div>
  );
};
