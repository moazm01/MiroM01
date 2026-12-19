"use client";

import type { SortingState } from "@tanstack/react-table";
import { flexRender } from "@tanstack/react-table/flex-render";
import {
  type LegacyColumnDef,
  getCoreRowModel,
  getFilteredRowModel,
  getSortedRowModel,
  useLegacyTable,
} from "@tanstack/react-table/legacy";
import { ArrowUpDown, ExternalLink, Plus, Trash2 } from "lucide-react";
import React, { useMemo, useState } from "react";

import type { DataGridColumn, DataGridRow } from "@/types/canvas";

type TableViewProps = {
  columns: DataGridColumn[];
  rows: DataGridRow[];
  globalFilter: string;
  locked?: boolean;
  onUpdateCell: (rowId: string, colId: string, value: string | boolean) => void;
  onDeleteRow: (rowId: string) => void;
  onAddRow: () => void;
};

const PRIORITY_STYLES: Record<string, string> = {
  high: "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300",
  medium: "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300",
  low: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
};

export const TableView = ({
  columns,
  rows,
  globalFilter,
  locked,
  onUpdateCell,
  onDeleteRow,
  onAddRow,
}: TableViewProps) => {
  const [sorting, setSorting] = useState<SortingState>([]);

  const tableColumns = useMemo<LegacyColumnDef<DataGridRow>[]>(() => {
    const defs: LegacyColumnDef<DataGridRow>[] = columns.map((col) => ({
      id: col.id,
      accessorFn: (row) => {
        const val = row.cells?.[col.id];
        return typeof val === "boolean" ? (val ? "true" : "false") : String(val ?? "");
      },
      header: ({ column }) => (
        <button
          type="button"
          onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
          className="flex items-center gap-1 font-semibold text-[11px] uppercase tracking-wide text-neutral-600 dark:text-neutral-300 hover:text-foreground w-full text-left"
        >
          <span className="truncate">{col.name}</span>
          <ArrowUpDown className="h-3 w-3 opacity-50 shrink-0" />
        </button>
      ),
      cell: ({ row }) => {
        const rawVal = row.original.cells?.[col.id];
        const strVal = typeof rawVal === "string" ? rawVal : "";

        if (col.type === "checkbox") {
          return (
            <input
              type="checkbox"
              disabled={locked}
              checked={Boolean(rawVal)}
              onChange={(e) => onUpdateCell(row.original.id, col.id, e.target.checked)}
              className="h-3.5 w-3.5 rounded accent-blue-600 cursor-pointer"
            />
          );
        }

        if (col.type === "select" || col.type === "priority") {
          const opts =
            col.options && col.options.length > 0
              ? col.options
              : col.type === "priority"
                ? ["High", "Medium", "Low"]
                : ["Todo", "Doing", "Done"];
          const badgeClass =
            col.type === "priority"
              ? PRIORITY_STYLES[strVal.toLowerCase()] ||
                "bg-neutral-100 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-200"
              : "bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300";

          return (
            <select
              disabled={locked}
              value={strVal}
              onChange={(e) => onUpdateCell(row.original.id, col.id, e.target.value)}
              className={`text-[11px] font-medium px-2 py-0.5 rounded-full border-0 outline-none cursor-pointer ${badgeClass}`}
            >
              <option value="">—</option>
              {opts.map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </select>
          );
        }

        if (col.type === "date") {
          return (
            <input
              type="date"
              disabled={locked}
              value={strVal}
              onChange={(e) => onUpdateCell(row.original.id, col.id, e.target.value)}
              className="text-xs bg-transparent outline-none w-full text-foreground"
            />
          );
        }

        if (col.type === "link") {
          return (
            <div className="flex items-center gap-1">
              <input
                type="text"
                disabled={locked}
                value={strVal}
                placeholder="https://..."
                onChange={(e) => onUpdateCell(row.original.id, col.id, e.target.value)}
                className="text-xs bg-transparent outline-none w-full text-blue-600 dark:text-blue-400 underline-offset-2"
              />
              {strVal.startsWith("http") && (
                <a
                  href={strVal}
                  target="_blank"
                  rel="noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="text-muted-foreground hover:text-blue-600 shrink-0"
                >
                  <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>
          );
        }

        return (
          <input
            type="text"
            disabled={locked}
            value={strVal}
            placeholder="..."
            onChange={(e) => onUpdateCell(row.original.id, col.id, e.target.value)}
            className="text-xs bg-transparent outline-none w-full focus:bg-blue-50/40 dark:focus:bg-blue-950/20 px-1 py-0.5 rounded"
          />
        );
      },
    }));

    if (!locked) {
      defs.push({
        id: "_actions",
        header: () => <span className="sr-only">Actions</span>,
        cell: ({ row }) => (
          <button
            type="button"
            title="Delete row"
            onClick={() => onDeleteRow(row.original.id)}
            className="p-1 rounded text-muted-foreground hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
          >
            <Trash2 className="h-3 w-3" />
          </button>
        ),
      });
    }

    return defs;
  }, [columns, locked, onDeleteRow, onUpdateCell]);

  const table = useLegacyTable({
    data: rows,
    columns: tableColumns,
    state: { sorting, globalFilter },
    onSortingChange: setSorting,
    globalFilterFn: (row, _colId, filterValue) => {
      const q = String(filterValue || "").toLowerCase().trim();
      if (!q) return true;
      return Object.values(row.original.cells || {}).some((v) =>
        String(v).toLowerCase().includes(q),
      );
    },
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
  });

  return (
    <div className="flex-1 overflow-auto">
      <table className="w-full border-collapse text-left">
        <thead className="sticky top-0 z-10 bg-neutral-50 dark:bg-neutral-900 border-b border-neutral-200 dark:border-neutral-800">
          {table.getHeaderGroups().map((hg) => (
            <tr key={hg.id}>
              {hg.headers.map((header) => (
                <th
                  key={header.id}
                  className="px-2.5 py-2 border-r last:border-r-0 border-neutral-200/70 dark:border-neutral-800 min-w-[100px] last:min-w-[36px]"
                >
                  {header.isPlaceholder
                    ? null
                    : flexRender(header.column.columnDef.header, header.getContext())}
                </th>
              ))}
            </tr>
          ))}
        </thead>
        <tbody className="divide-y divide-neutral-200/70 dark:divide-neutral-800">
          {table.getRowModel().rows.map((row) => (
            <tr
              key={row.id}
              className="hover:bg-neutral-50/70 dark:hover:bg-neutral-800/40"
            >
              {row.getVisibleCells().map((cell) => (
                <td
                  key={cell.id}
                  className="px-2 py-1.5 border-r last:border-r-0 border-neutral-200/50 dark:border-neutral-800/70 align-middle"
                >
                  {flexRender(cell.column.columnDef.cell, cell.getContext())}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {!locked && (
        <button
          type="button"
          onClick={onAddRow}
          className="w-full px-3 py-1.5 text-xs text-muted-foreground hover:text-foreground hover:bg-neutral-50 dark:hover:bg-neutral-800/50 flex items-center gap-1 border-t border-neutral-200/70 dark:border-neutral-800"
        >
          <Plus className="h-3.5 w-3.5" /> Add row
        </button>
      )}
    </div>
  );
};
