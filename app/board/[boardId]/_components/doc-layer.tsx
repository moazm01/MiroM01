"use client";

import { FileText, Maximize2 } from "lucide-react";
import React, { memo, useMemo } from "react";

import { renderMarkdownWithKatex } from "@/lib/markdown-katex";
import { colorToCSS } from "@/lib/utils";
import type { DocLayer } from "@/types/canvas";

type DocLayerViewProps = {
  id: string;
  layer: DocLayer;
  onPointerDown: (e: React.PointerEvent, id: string) => void;
  selectionColor?: string;
  onStartEdit: (id: string) => void;
  isZoomedOut?: boolean;
};

export const DocLayerView = memo(
  ({
    id,
    layer,
    onPointerDown,
    selectionColor,
    onStartEdit,
    isZoomedOut,
  }: DocLayerViewProps) => {
    const { x, y, width, height, fill, title, markdown, locked } = layer;

    const renderedHtml = useMemo(
      () => (isZoomedOut ? "" : renderMarkdownWithKatex(markdown || "")),
      [isZoomedOut, markdown],
    );

    const wordCount = useMemo(() => {
      const words = String(markdown || "")
        .trim()
        .split(/\s+/)
        .filter(Boolean);
      return words.length;
    }, [markdown]);

    const bgCss =
      fill && (fill.r !== 255 || fill.g !== 255 || fill.b !== 255)
        ? colorToCSS(fill)
        : undefined;

    return (
      <foreignObject
        x={x}
        y={y}
        width={width}
        height={height}
        onPointerDown={(e) => onPointerDown(e, id)}
        onDoubleClick={(e) => {
          e.stopPropagation();
          if (!locked) onStartEdit(id);
        }}
        style={{
          outline: selectionColor ? `2px solid ${selectionColor}` : "none",
        }}
        className="rounded-xl shadow-beautiful-md overflow-visible"
      >
        <div
          className="h-full w-full rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 flex flex-col overflow-hidden select-none"
          style={bgCss ? { backgroundColor: bgCss } : undefined}
        >
          {/* Doc Header */}
          <div className="px-3 py-2 border-b border-neutral-200/80 dark:border-neutral-800 flex items-center justify-between gap-2 bg-neutral-50/80 dark:bg-neutral-950/50 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <FileText className="h-4 w-4 text-blue-600 shrink-0" />
              <span className="text-xs font-semibold truncate">
                {title || "Untitled Doc"}
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="text-[10px] text-muted-foreground tabular-nums">
                {wordCount}w
              </span>
              {!locked && (
                <button
                  type="button"
                  aria-label="Open Focus Editor"
                  title="Open Focus Editor"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    onStartEdit(id);
                  }}
                  className="p-1 rounded hover:bg-neutral-200/70 dark:hover:bg-neutral-800 text-muted-foreground hover:text-foreground transition-colors"
                >
                  <Maximize2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Rendered Markdown + KaTeX Body (or lightweight LOD shell when zoomed out) */}
          {isZoomedOut ? (
            <div className="flex-1 p-3 flex flex-col gap-2.5 justify-center opacity-50">
              <div className="h-2.5 w-3/4 rounded bg-neutral-300 dark:bg-neutral-700" />
              <div className="h-2 w-full rounded bg-neutral-200 dark:bg-neutral-800" />
              <div className="h-2 w-5/6 rounded bg-neutral-200 dark:bg-neutral-800" />
            </div>
          ) : (
            <div
              className="flex-1 p-3 text-xs overflow-hidden prose-sm max-w-none"
              dangerouslySetInnerHTML={{ __html: renderedHtml }}
            />
          )}
        </div>
      </foreignObject>
    );
  },
);

DocLayerView.displayName = "DocLayerView";
