"use client";

import {
  CalendarRange,
  Kanban,
  Plus,
  Search,
  Table2,
} from "lucide-react";
import { nanoid } from "nanoid";
import React, { memo, useState } from "react";

import { type LiveObject, useMutation } from "@/liveblocks.config";
import type {
  DataGridColumn,
  DataGridColumnType,
  DataGridLayer,
  DataGridViewMode,
} from "@/types/canvas";

import { KanbanView } from "./kanban-view";
import { TableView } from "./table-view";
import { TimelineView } from "./timeline-view";

type DataGridViewProps = {
  id: string;
  layer: DataGridLayer;
  onPointerDown: (e: React.PointerEvent, id: string) => void;
  selectionColor?: string;
  isZoomedOut?: boolean;
};

export const DataGridView = memo(
  ({
    id,
    layer,
    onPointerDown,
    selectionColor,
    isZoomedOut,
  }: DataGridViewProps) => {
    const {
      x,
      y,
      width,
      height,
      title,
      activeView = "table",
      columns = [],
      rows = [],
      groupByColumnId,
      dateColumnId,
      endDateColumnId,
      locked,
    } = layer;

    const [filter, setFilter] = useState("");
    const [addingCol, setAddingCol] = useState(false);
    const [newColName, setNewColName] = useState("");
    const [newColType, setNewColType] = useState<DataGridColumnType>("text");

    const mutateGrid = useMutation(
      (
        { storage },
        updater: (current: DataGridLayer) => Partial<DataGridLayer>,
      ) => {
        const obj = storage.get("layers").get(id) as unknown as
          | LiveObject<DataGridLayer>
          | undefined;
        if (!obj) return;
        const patch = updater(obj.toObject());
        obj.update(patch);
      },
      [id],
    );

    const handleSetView = (view: DataGridViewMode) => {
      mutateGrid(() => ({ activeView: view }));
    };

    const handleUpdateTitle = (nextTitle: string) => {
      mutateGrid(() => ({ title: nextTitle }));
    };

    const handleUpdateCell = (
      rowId: string,
      colId: string,
      value: string | boolean,
    ) => {
      mutateGrid((cur) => ({
        rows: (cur.rows || []).map((r) =>
          r.id === rowId ? { ...r, cells: { ...r.cells, [colId]: value } } : r,
        ),
      }));
    };

    const handleAddRow = (initialCells: Record<string, string | boolean> = {}) => {
      mutateGrid((cur) => ({
        rows: [
          ...(cur.rows || []),
          {
            id: `row_${nanoid(6)}`,
            cells: initialCells,
          },
        ],
      }));
    };

    const handleDeleteRow = (rowId: string) => {
      mutateGrid((cur) => ({
        rows: (cur.rows || []).filter((r) => r.id !== rowId),
      }));
    };

    const handleAddColumn = (e: React.FormEvent) => {
      e.preventDefault();
      const trimmed = newColName.trim();
      if (!trimmed) return;
      const colId =
        trimmed.toLowerCase().replace(/[^a-z0-9]+/g, "_") + "_" + nanoid(3);
      const nextCol: DataGridColumn = {
        id: colId,
        name: trimmed,
        type: newColType,
        ...(newColType === "select"
          ? { options: ["Todo", "Doing", "Done"] }
          : newColType === "priority"
            ? { options: ["High", "Medium", "Low"] }
            : {}),
      };
      mutateGrid((cur) => ({
        columns: [...(cur.columns || []), nextCol],
      }));
      setNewColName("");
      setAddingCol(false);
    };

    return (
      <foreignObject
        x={x}
        y={y}
        width={width}
        height={height}
        style={{
          outline: selectionColor ? `2px solid ${selectionColor}` : "none",
        }}
        className="rounded-xl shadow-lg overflow-visible"
      >
        <div
          className="h-full w-full rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 flex flex-col overflow-hidden"
          onPointerDown={(e) => e.stopPropagation()}
        >
          {/* Draggable Header Bar */}
          <div
            onPointerDown={(e) => onPointerDown(e, id)}
            className="px-3 py-2 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950/60 flex flex-wrap items-center justify-between gap-2 cursor-grab active:cursor-grabbing shrink-0"
          >
            <div className="flex items-center gap-2 min-w-0">
              <Table2 className="h-4 w-4 text-blue-600 shrink-0" />
              <input
                disabled={locked}
                value={title || ""}
                onPointerDown={(e) => e.stopPropagation()}
                onChange={(e) => handleUpdateTitle(e.target.value)}
                placeholder="Table title..."
                className="text-xs font-semibold bg-transparent outline-none border-b border-transparent focus:border-blue-500 min-w-[90px] max-w-[180px]"
              />
            </div>

            <div
              className="flex items-center gap-1.5"
              onPointerDown={(e) => e.stopPropagation()}
            >
              <div className="relative flex items-center">
                <Search className="h-3 w-3 text-muted-foreground absolute left-2 pointer-events-none" />
                <input
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                  placeholder="Filter..."
                  className="h-6 pl-6 pr-2 w-24 text-[11px] rounded border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 outline-none focus:border-blue-500"
                />
              </div>

              <div className="flex items-center rounded border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 p-0.5">
                {(
                  [
                    { id: "table", label: "Table", icon: Table2 },
                    { id: "kanban", label: "Kanban", icon: Kanban },
                    { id: "timeline", label: "Timeline", icon: CalendarRange },
                  ] as const
                ).map((tab) => {
                  const Icon = tab.icon;
                  const active = activeView === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => handleSetView(tab.id)}
                      className={`px-1.5 py-0.5 rounded text-[11px] flex items-center gap-1 transition-colors ${
                        active
                          ? "bg-blue-600 text-white font-medium"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      <Icon className="h-3 w-3" />
                      <span className="hidden sm:inline">{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              {!locked && (
                <button
                  type="button"
                  onClick={() => setAddingCol((v) => !v)}
                  className="h-6 px-2 rounded border border-neutral-200 dark:border-neutral-700 text-[11px] hover:bg-neutral-100 dark:hover:bg-neutral-800 flex items-center gap-0.5"
                  title="Add column"
                >
                  <Plus className="h-3 w-3" /> Col
                </button>
              )}
            </div>
          </div>

          {addingCol && !locked && (
            <form
              onSubmit={handleAddColumn}
              className="px-3 py-1.5 border-b border-neutral-200 dark:border-neutral-800 bg-blue-50/40 dark:bg-blue-950/20 flex items-center gap-2 shrink-0"
            >
              <input
                value={newColName}
                onChange={(e) => setNewColName(e.target.value)}
                placeholder="Column name..."
                autoFocus
                className="h-6 px-2 text-xs rounded border border-neutral-300 dark:border-neutral-700 bg-background outline-none"
              />
              <select
                value={newColType}
                onChange={(e) => setNewColType(e.target.value as DataGridColumnType)}
                className="h-6 px-1.5 text-xs rounded border border-neutral-300 dark:border-neutral-700 bg-background outline-none"
              >
                <option value="text">Text</option>
                <option value="select">Status / Select</option>
                <option value="priority">Priority</option>
                <option value="date">Date</option>
                <option value="checkbox">Checkbox</option>
                <option value="link">Link</option>
              </select>
              <button
                type="submit"
                className="h-6 px-2.5 rounded bg-blue-600 text-white text-xs font-medium"
              >
                Add
              </button>
            </form>
          )}

          {/* Active Multi-View Body (or lightweight LOD shell when zoomed out) */}
          {isZoomedOut ? (
            <div className="flex-1 p-4 flex flex-col items-center justify-center gap-2 text-muted-foreground">
              <div className="flex items-center gap-2 text-xs font-medium capitalize">
                <span className="px-2 py-0.5 rounded-full bg-primary/10 text-primary">
                  {activeView}
                </span>
                <span className="tabular-nums">
                  {rows.length} rows · {columns.length} cols
                </span>
              </div>
              <div className="w-3/4 h-2 rounded bg-neutral-200 dark:bg-neutral-800" />
              <div className="w-2/3 h-2 rounded bg-neutral-200 dark:bg-neutral-800" />
            </div>
          ) : (
            <>
              {activeView === "table" && (
                <TableView
                  columns={columns}
                  rows={rows}
                  globalFilter={filter}
                  locked={locked}
                  onUpdateCell={handleUpdateCell}
                  onDeleteRow={handleDeleteRow}
                  onAddRow={() => handleAddRow()}
                />
              )}
              {activeView === "kanban" && (
                <KanbanView
                  columns={columns}
                  rows={rows}
                  groupByColumnId={groupByColumnId}
                  globalFilter={filter}
                  locked={locked}
                  onUpdateCell={handleUpdateCell}
                  onAddRowWithValues={handleAddRow}
                />
              )}
              {activeView === "timeline" && (
                <TimelineView
                  columns={columns}
                  rows={rows}
                  dateColumnId={dateColumnId}
                  endDateColumnId={endDateColumnId}
                  globalFilter={filter}
                  locked={locked}
                  onUpdateCell={handleUpdateCell}
                />
              )}
            </>
          )}
        </div>
      </foreignObject>
    );
  },
);

DataGridView.displayName = "DataGridView";
