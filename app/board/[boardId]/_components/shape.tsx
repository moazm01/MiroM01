"use client";

import React, { memo, useEffect, useRef } from "react";

import { cn, colorToCSS, getContrastingTextColor } from "@/lib/utils";
import { useMutation } from "@/liveblocks.config";
import type { ShapeKind, ShapeLayer } from "@/types/canvas";

type ShapeProps = {
  id: string;
  layer: ShapeLayer;
  onPointerDown: (e: React.PointerEvent, id: string) => void;
  selectionColor?: string;
  isEditing: boolean;
  onStartEdit: (id: string) => void;
  onStopEdit: () => void;
};

function getStrokeDasharray(borderStyle?: ShapeLayer["borderStyle"]) {
  if (borderStyle === "dashed") return "8 5";
  if (borderStyle === "dotted") return "2 4";
  return undefined;
}

function renderShapeGeometry(
  kind: ShapeKind,
  w: number,
  h: number,
  fillCss: string,
  strokeCss: string,
  strokeWidth: number,
  dashArray?: string,
) {
  const sw = strokeWidth;
  const half = sw / 2;
  const iw = Math.max(4, w - sw);
  const ih = Math.max(4, h - sw);

  switch (kind) {
    case "diamond": {
      const pts = `${w / 2},${half} ${w - half},${h / 2} ${w / 2},${h - half} ${half},${h / 2}`;
      return (
        <polygon
          points={pts}
          fill={fillCss}
          stroke={strokeCss}
          strokeWidth={sw}
          strokeDasharray={dashArray}
          strokeLinejoin="round"
        />
      );
    }
    case "parallelogram": {
      const skew = Math.min(28, w * 0.18);
      const pts = `${skew},${half} ${w - half},${half} ${w - skew},${h - half} ${half},${h - half}`;
      return (
        <polygon
          points={pts}
          fill={fillCss}
          stroke={strokeCss}
          strokeWidth={sw}
          strokeDasharray={dashArray}
          strokeLinejoin="round"
        />
      );
    }
    case "hexagon": {
      const dx = Math.min(28, w * 0.2);
      const pts = `${dx},${half} ${w - dx},${half} ${w - half},${h / 2} ${w - dx},${h - half} ${dx},${h - half} ${half},${h / 2}`;
      return (
        <polygon
          points={pts}
          fill={fillCss}
          stroke={strokeCss}
          strokeWidth={sw}
          strokeDasharray={dashArray}
          strokeLinejoin="round"
        />
      );
    }
    case "cylinder": {
      const ry = Math.min(18, Math.max(8, h * 0.14));
      const rx = iw / 2;
      const cx = w / 2;
      const topY = half + ry;
      const botY = h - half - ry;
      const bodyD = `M ${half} ${topY} L ${half} ${botY} A ${rx} ${ry} 0 0 0 ${w - half} ${botY} L ${w - half} ${topY}`;
      return (
        <g>
          <path
            d={`${bodyD} A ${rx} ${ry} 0 0 0 ${half} ${topY} Z`}
            fill={fillCss}
            stroke={strokeCss}
            strokeWidth={sw}
            strokeDasharray={dashArray}
          />
          <ellipse
            cx={cx}
            cy={topY}
            rx={rx}
            ry={ry}
            fill={fillCss}
            stroke={strokeCss}
            strokeWidth={sw}
            strokeDasharray={dashArray}
          />
        </g>
      );
    }
    case "cloud": {
      const d = `M ${w * 0.25} ${h * 0.78}
        C ${w * 0.08} ${h * 0.78}, ${w * 0.04} ${h * 0.55}, ${w * 0.16} ${h * 0.45}
        C ${w * 0.12} ${h * 0.24}, ${w * 0.34} ${h * 0.14}, ${w * 0.48} ${h * 0.24}
        C ${w * 0.58} ${h * 0.1}, ${w * 0.84} ${h * 0.16}, ${w * 0.85} ${h * 0.38}
        C ${w * 0.96} ${h * 0.44}, ${w * 0.95} ${h * 0.78}, ${w * 0.76} ${h * 0.78} Z`;
      return (
        <path
          d={d}
          fill={fillCss}
          stroke={strokeCss}
          strokeWidth={sw}
          strokeDasharray={dashArray}
          strokeLinejoin="round"
        />
      );
    }
    case "actor": {
      const cx = w / 2;
      const headR = Math.min(16, h * 0.15);
      const headCy = headR + sw + 2;
      const neckY = headCy + headR;
      const torsoBot = h * 0.58;
      const armY = neckY + (torsoBot - neckY) * 0.35;
      const legBot = h * 0.78;
      const armSpan = Math.min(28, w * 0.24);
      const legSpan = Math.min(22, w * 0.2);
      return (
        <g
          fill={fillCss}
          stroke={strokeCss}
          strokeWidth={sw}
          strokeDasharray={dashArray}
          strokeLinecap="round"
        >
          <circle cx={cx} cy={headCy} r={headR} />
          <line x1={cx} y1={neckY} x2={cx} y2={torsoBot} />
          <line x1={cx - armSpan} y1={armY} x2={cx + armSpan} y2={armY} />
          <line x1={cx} y1={torsoBot} x2={cx - legSpan} y2={legBot} />
          <line x1={cx} y1={torsoBot} x2={cx + legSpan} y2={legBot} />
        </g>
      );
    }
    case "roundedRect":
    default:
      return (
        <rect
          x={half}
          y={half}
          width={iw}
          height={ih}
          rx={14}
          ry={14}
          fill={fillCss}
          stroke={strokeCss}
          strokeWidth={sw}
          strokeDasharray={dashArray}
        />
      );
  }
}

export const ShapeView = memo(
  ({
    id,
    layer,
    onPointerDown,
    selectionColor,
    isEditing,
    onStartEdit,
    onStopEdit,
  }: ShapeProps) => {
    const {
      x,
      y,
      width,
      height,
      fill,
      value,
      shapeKind = "roundedRect",
      borderStyle = "solid",
      strokeWidth = 2,
      fontSize,
      locked,
    } = layer;

    const textareaRef = useRef<HTMLTextAreaElement>(null);

    const updateValue = useMutation(
      ({ storage }, newValue: string) => {
        storage.get("layers").get(id)?.set("value", newValue);
      },
      [id],
    );

    useEffect(() => {
      if (isEditing && textareaRef.current) {
        const el = textareaRef.current;
        el.focus();
        el.setSelectionRange(el.value.length, el.value.length);
      }
    }, [isEditing]);

    const fillCss = fill ? colorToCSS(fill) : "#DBEAFE";
    const textColor =
      shapeKind === "actor"
        ? "#111827"
        : fill
          ? getContrastingTextColor(fill)
          : "#111827";
    const strokeCss = selectionColor || (textColor === "white" ? "#93C5FD" : "#334155");
    const dashArray = getStrokeDasharray(borderStyle);
    const resolvedFontSize = fontSize || Math.max(12, Math.min(18, Math.round(height * 0.16)));

    return (
      <g
        transform={`translate(${x}, ${y})`}
        onPointerDown={(e) => {
          if (!isEditing) onPointerDown(e, id);
        }}
        onDoubleClick={(e) => {
          e.stopPropagation();
          if (!locked) onStartEdit(id);
        }}
        className="cursor-pointer"
      >
        {renderShapeGeometry(
          shapeKind,
          width,
          height,
          fillCss,
          strokeCss,
          selectionColor ? Math.max(2.5, strokeWidth) : strokeWidth,
          dashArray,
        )}

        <foreignObject
          x={shapeKind === "diamond" ? width * 0.16 : 8}
          y={shapeKind === "actor" ? height * 0.76 : shapeKind === "cylinder" ? height * 0.24 : 6}
          width={Math.max(20, shapeKind === "diamond" ? width * 0.68 : width - 16)}
          height={Math.max(
            20,
            shapeKind === "actor"
              ? height * 0.24
              : shapeKind === "cylinder"
                ? height * 0.68
                : height - 12,
          )}
        >
          <div className="h-full w-full flex items-center justify-center p-1">
            {isEditing ? (
              <textarea
                ref={textareaRef}
                value={value ?? ""}
                placeholder="Label..."
                onChange={(e) => updateValue(e.target.value)}
                onBlur={onStopEdit}
                onPointerDown={(e) => e.stopPropagation()}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    e.stopPropagation();
                    onStopEdit();
                  }
                }}
                style={{ fontSize: resolvedFontSize, color: textColor }}
                className="w-full h-full resize-none bg-transparent outline-none text-center font-medium leading-tight"
              />
            ) : (
              <div
                style={{ fontSize: resolvedFontSize, color: textColor }}
                className={cn(
                  "w-full text-center font-medium leading-tight break-words whitespace-pre-wrap select-none",
                  !value && "opacity-45",
                )}
              >
                {value || (shapeKind === "actor" ? "Actor" : "")}
              </div>
            )}
          </div>
        </foreignObject>
      </g>
    );
  },
);

ShapeView.displayName = "ShapeView";
