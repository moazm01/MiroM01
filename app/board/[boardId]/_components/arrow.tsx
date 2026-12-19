"use client";

import React, { memo, useEffect, useRef } from "react";

import { colorToCSS } from "@/lib/utils";
import { type LiveObject, useMutation } from "@/liveblocks.config";
import type { ArrowLayer } from "@/types/canvas";

type ArrowProps = {
  id: string;
  layer: ArrowLayer;
  onPointerDown: (e: React.PointerEvent, id: string) => void;
  selectionColor?: string;
  isEditing?: boolean;
  onStartEdit?: (id: string) => void;
  onStopEdit?: () => void;
};

function computeArrowHead(
  tipX: number,
  tipY: number,
  fromX: number,
  fromY: number,
  size = 12,
): string {
  const angle = Math.atan2(tipY - fromY, tipX - fromX);
  const spread = Math.PI / 6;
  const x1 = tipX - size * Math.cos(angle - spread);
  const y1 = tipY - size * Math.sin(angle - spread);
  const x2 = tipX - size * Math.cos(angle + spread);
  const y2 = tipY - size * Math.sin(angle + spread);
  return `${tipX},${tipY} ${x1},${y1} ${x2},${y2}`;
}

export const Arrow = memo(
  ({
    id,
    layer,
    onPointerDown,
    selectionColor,
    isEditing = false,
    onStartEdit,
    onStopEdit,
  }: ArrowProps) => {
    const {
      x,
      y,
      width,
      height,
      fill,
      flipX,
      flipY,
      arrowStyle = "straight",
      startHead = false,
      endHead = true,
      strokeWidth = 3,
      label,
      startBindingId,
      endBindingId,
      locked,
    } = layer;

    const inputRef = useRef<HTMLInputElement>(null);

    const updateLabel = useMutation(
      ({ storage }, nextLabel: string) => {
        const layerObj = storage.get("layers").get(id) as unknown as
          | LiveObject<ArrowLayer>
          | undefined;
        layerObj?.set("label", nextLabel);
      },
      [id],
    );

    useEffect(() => {
      if (isEditing && inputRef.current) {
        inputRef.current.focus();
        inputRef.current.select();
      }
    }, [isEditing]);

    const x1 = flipX ? x + width : x;
    const y1 = flipY ? y + height : y;
    const x2 = flipX ? x : x + width;
    const y2 = flipY ? y : y + height;

    const strokeColor = fill ? colorToCSS(fill) : "#111827";

    let pathD = `M ${x1} ${y1} L ${x2} ${y2}`;
    let endTangentX = x1;
    let endTangentY = y1;
    let startTangentX = x2;
    let startTangentY = y2;
    let midX = (x1 + x2) / 2;
    let midY = (y1 + y2) / 2;

    if (arrowStyle === "curved") {
      const mx = (x1 + x2) / 2;
      const my = (y1 + y2) / 2;
      const dx = x2 - x1;
      const dy = y2 - y1;
      const cx = mx - dy * 0.22;
      const cy = my + dx * 0.22;
      pathD = `M ${x1} ${y1} Q ${cx} ${cy} ${x2} ${y2}`;
      endTangentX = cx;
      endTangentY = cy;
      startTangentX = cx;
      startTangentY = cy;
      // Midpoint of quadratic bezier at t=0.5
      midX = 0.25 * x1 + 0.5 * cx + 0.25 * x2;
      midY = 0.25 * y1 + 0.5 * cy + 0.25 * y2;
    } else if (arrowStyle === "elbow") {
      const dx = Math.abs(x2 - x1);
      const dy = Math.abs(y2 - y1);
      if (dx >= dy) {
        const mx = (x1 + x2) / 2;
        pathD = `M ${x1} ${y1} L ${mx} ${y1} L ${mx} ${y2} L ${x2} ${y2}`;
        startTangentX = mx;
        startTangentY = y1;
        endTangentX = mx;
        endTangentY = y2;
        midX = mx;
        midY = (y1 + y2) / 2;
      } else {
        const my = (y1 + y2) / 2;
        pathD = `M ${x1} ${y1} L ${x1} ${my} L ${x2} ${my} L ${x2} ${y2}`;
        startTangentX = x1;
        startTangentY = my;
        endTangentX = x2;
        endTangentY = my;
        midX = (x1 + x2) / 2;
        midY = my;
      }
    }

    return (
      <g
        onPointerDown={(e) => {
          if (!isEditing) onPointerDown(e, id);
        }}
        onDoubleClick={(e) => {
          e.stopPropagation();
          if (!locked && onStartEdit) onStartEdit(id);
        }}
        className="cursor-pointer"
      >
        {/* Invisible wide hit target for easy selection */}
        <path
          d={pathD}
          fill="none"
          stroke="transparent"
          strokeWidth={18}
          strokeLinecap="round"
        />
        {selectionColor && (
          <path
            d={pathD}
            fill="none"
            stroke={selectionColor}
            strokeWidth={strokeWidth + 4}
            strokeLinecap="round"
            opacity={0.45}
          />
        )}
        <path
          d={pathD}
          fill="none"
          stroke={strokeColor}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {endHead && (
          <polygon
            points={computeArrowHead(
              x2,
              y2,
              endTangentX,
              endTangentY,
              Math.max(10, strokeWidth * 3.8),
            )}
            fill={strokeColor}
          />
        )}
        {startHead && (
          <polygon
            points={computeArrowHead(
              x1,
              y1,
              startTangentX,
              startTangentY,
              Math.max(10, strokeWidth * 3.8),
            )}
            fill={strokeColor}
          />
        )}
        {selectionColor && startBindingId && (
          <circle cx={x1} cy={y1} r={4.5} fill="#2563EB" stroke="#fff" strokeWidth={1.5} />
        )}
        {selectionColor && endBindingId && (
          <circle cx={x2} cy={y2} r={4.5} fill="#2563EB" stroke="#fff" strokeWidth={1.5} />
        )}

        {(label || isEditing) && (
          <foreignObject
            x={midX - 80}
            y={midY - 16}
            width={160}
            height={32}
          >
            <div className="w-full h-full flex items-center justify-center">
              {isEditing ? (
                <input
                  ref={inputRef}
                  value={label ?? ""}
                  placeholder="Label..."
                  onChange={(e) => updateLabel(e.target.value)}
                  onBlur={() => onStopEdit?.()}
                  onPointerDown={(e) => e.stopPropagation()}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === "Escape") {
                      e.stopPropagation();
                      onStopEdit?.();
                    }
                  }}
                  className="w-36 px-2 py-0.5 text-xs text-center rounded-full border border-blue-500 bg-white dark:bg-neutral-900 text-foreground shadow-sm outline-none"
                />
              ) : (
                <span className="px-2 py-0.5 text-xs font-medium rounded-full bg-white/95 dark:bg-neutral-900/95 border border-neutral-200 dark:border-neutral-700 text-foreground shadow-sm truncate max-w-[150px] select-none">
                  {label}
                </span>
              )}
            </div>
          </foreignObject>
        )}
      </g>
    );
  },
);

Arrow.displayName = "Arrow";
