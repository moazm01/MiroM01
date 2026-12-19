"use client";

import { Calendar } from "lucide-react";
import React, { useMemo } from "react";

import type { DataGridColumn, DataGridRow } from "@/types/canvas";

type TimelineViewProps = {
  columns: DataGridColumn[];
  rows: DataGridRow[];
  dateColumnId?: string;
  endDateColumnId?: string;
  globalFilter: string;
  locked?: boolean;
  onUpdateCell: (rowId: string, colId: string, value: string | boolean) => void;
};

function parseIsoDay(raw: unknown): number | null {
  if (typeof raw !== "string" || !raw.trim()) return null;
  const ms = Date.parse(raw.trim());
  return Number.isFinite(ms) ? ms : null;
}

export const TimelineView = ({
  columns,
  rows,
  dateColumnId,
  endDateColumnId,
  globalFilter,
  locked,
  onUpdateCell,
}: TimelineViewProps) => {
  const dateCol = useMemo(() => {
    if (dateColumnId) {
      const explicit = columns.find((c) => c.id === dateColumnId);
      if (explicit) return explicit;
    }
    return columns.find((c) => c.type === "date");
  }, [columns, dateColumnId]);

  const endCol = useMemo(
    () =>
      endDateColumnId
        ? columns.find((c) => c.id === endDateColumnId)
        : undefined,
    [columns, endDateColumnId],
  );

  const titleCol = useMemo(
    () => columns.find((c) => c.id !== dateCol?.id) || columns[0],
    [columns, dateCol],
  );

  const statusCol = useMemo(
    () =>
      columns.find((c) => c.type === "select" || c.type === "priority") || null,
    [columns],
  );

  const filteredRows = useMemo(() => {
    const q = globalFilter.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) =>
      Object.values(r.cells || {}).some((v) => String(v).toLowerCase().includes(q)),
    );
  }, [globalFilter, rows]);

  const { scheduled, unscheduled, minMs, spanMs } = useMemo(() => {
    const sched: { row: DataGridRow; start: number; end: number }[] = [];
    const unsched: DataGridRow[] = [];
    let min = Infinity;
    let max = -Infinity;

    for (const r of filteredRows) {
      const start = dateCol ? parseIsoDay(r.cells?.[dateCol.id]) : null;
      if (start === null) {
        unsched.push(r);
        continue;
      }
      const parsedEnd = endCol ? parseIsoDay(r.cells?.[endCol.id]) : null;
      const end = parsedEnd && parsedEnd >= start ? parsedEnd : start + 86400000 * 2;
      sched.push({ row: r, start, end });
      min = Math.min(min, start);
      max = Math.max(max, end);
    }

    if (sched.length === 0) {
      const now = Date.now();
      return {
        scheduled: [],
        unscheduled: unsched,
        minMs: now,
        spanMs: 86400000 * 14,
      };
    }

    const pad = 86400000 * 2;
    const finalMin = min - pad;
    const finalMax = Math.max(finalMin + 86400000 * 7, max + pad);
    return {
      scheduled: sched.sort((a, b) => a.start - b.start),
      unscheduled: unsched,
      minMs: finalMin,
      spanMs: finalMax - finalMin,
    };
  }, [dateCol, endCol, filteredRows]);

  if (!dateCol) {
    return (
      <div className="p-4 text-xs text-muted-foreground flex items-center gap-2">
        <Calendar className="h-4 w-4" />
        Add a Date column to plot items on the Timeline.
      </div>
    );
  }

  const ticks = [0, 0.25, 0.5, 0.75, 1].map((ratio) => {
    const d = new Date(minMs + spanMs * ratio);
    return {
      ratio,
      label: d.toLocaleDateString(undefined, { month: "short", day: "numeric" }),
    };
  });

  return (
    <div className="flex-1 overflow-auto p-3 space-y-3">
      {/* Ruler */}
      <div className="relative h-6 border-b border-neutral-200 dark:border-neutral-800 text-[10px] text-muted-foreground">
        {ticks.map((t, idx) => (
          <span
            key={idx}
            style={{
              left: `${t.ratio * 100}%`,
              transform:
                idx === 0
                  ? "none"
                  : idx === ticks.length - 1
                    ? "translateX(-100%)"
                    : "translateX(-50%)",
            }}
            className="absolute top-1"
          >
            {t.label}
          </span>
        ))}
      </div>

      {/* Scheduled bars */}
      {scheduled.length > 0 ? (
        <div className="space-y-2">
          {scheduled.map(({ row, start, end }) => {
            const leftPct = Math.max(0, Math.min(92, ((start - minMs) / spanMs) * 100));
            const widthPct = Math.max(8, Math.min(100 - leftPct, ((end - start) / spanMs) * 100));
            const title = titleCol ? String(row.cells?.[titleCol.id] || "Untitled") : "Item";
            const status = statusCol ? String(row.cells?.[statusCol.id] || "") : "";
            return (
              <div key={row.id} className="relative h-7 bg-neutral-100/70 dark:bg-neutral-800/50 rounded-md">
                <div
                  style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                  className="absolute top-0.5 bottom-0.5 rounded bg-blue-600 text-white px-2 flex items-center justify-between gap-2 text-[11px] font-medium shadow-sm overflow-hidden"
                  title={`${title} (${new Date(start).toLocaleDateString()})`}
                >
                  <span className="truncate">{title}</span>
                  {status && (
                    <span className="text-[9px] px-1 rounded bg-white/20 shrink-0">
                      {status}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="text-xs text-muted-foreground py-2">
          No dated rows yet — pick dates below to plot them on the timeline.
        </div>
      )}

      {/* Unscheduled tray */}
      {unscheduled.length > 0 && (
        <div className="pt-2 border-t border-neutral-200 dark:border-neutral-800 space-y-1.5">
          <div className="text-[11px] font-semibold text-muted-foreground">
            Unscheduled ({unscheduled.length})
          </div>
          <div className="flex flex-wrap gap-1.5">
            {unscheduled.map((r) => (
              <div
                key={r.id}
                className="flex items-center gap-1.5 px-2 py-1 rounded border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-xs"
              >
                <span className="truncate max-w-[120px]">
                  {titleCol ? String(r.cells?.[titleCol.id] || "Item") : "Item"}
                </span>
                {!locked && (
                  <input
                    type="date"
                    onChange={(e) => onUpdateCell(r.id, dateCol.id, e.target.value)}
                    className="text-[10px] bg-transparent outline-none text-blue-600"
                  />
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
