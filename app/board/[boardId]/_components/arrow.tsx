"use client";

import React, { memo } from "react";

import { colorToCSS } from "@/lib/utils";
import type { ArrowLayer } from "@/types/canvas";

type ArrowProps = {
  id: string;
  layer: ArrowLayer;
  onPointerDown: (e: React.PointerEvent, id: string) => void;
  selectionColor?: string;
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
  ({ id, layer, onPointerDown, selectionColor }: ArrowProps) => {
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
    } = layer;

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
    }

    return (
      <g
        onPointerDown={(e) => onPointerDown(e, id)}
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
        />
        {endHead && (
          <polygon
            points={computeArrowHead(x2, y2, endTangentX, endTangentY, 12)}
            fill={strokeColor}
          />
        )}
        {startHead && (
          <polygon
            points={computeArrowHead(x1, y1, startTangentX, startTangentY, 12)}
            fill={strokeColor}
          />
        )}
      </g>
    );
  },
);

Arrow.displayName = "Arrow";
