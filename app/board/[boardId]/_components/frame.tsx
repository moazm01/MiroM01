"use client";

import React, { memo, useEffect, useRef } from "react";

import { colorToCSS } from "@/lib/utils";
import { useMutation } from "@/liveblocks.config";
import type { FrameLayer } from "@/types/canvas";

type FrameProps = {
  id: string;
  layer: FrameLayer;
  onPointerDown: (e: React.PointerEvent, id: string) => void;
  selectionColor?: string;
  isEditing: boolean;
  onStartEdit: (id: string) => void;
  onStopEdit: () => void;
};

export const Frame = memo(
  ({
    id,
    layer,
    onPointerDown,
    selectionColor,
    isEditing,
    onStartEdit,
    onStopEdit,
  }: FrameProps) => {
    const { x, y, width, height, fill, value } = layer;
    const inputRef = useRef<HTMLInputElement>(null);

    const updateTitle = useMutation(
      ({ storage }, nextTitle: string) => {
        storage.get("layers").get(id)?.set("value", nextTitle);
      },
      [id],
    );

    useEffect(() => {
      if (isEditing && inputRef.current) {
        inputRef.current.focus();
        inputRef.current.select();
      }
    }, [isEditing]);

    const borderColor = selectionColor || colorToCSS(fill) || "#64748B";

    return (
      <g>
        <foreignObject
          x={x}
          y={y - 32}
          width={Math.max(160, Math.min(width, 360))}
          height={28}
        >
          <div
            onPointerDown={(e) => {
              if (!isEditing) onPointerDown(e, id);
            }}
            onDoubleClick={(e) => {
              e.stopPropagation();
              if (!layer.locked) onStartEdit(id);
            }}
            className="inline-flex items-center px-2 py-0.5 rounded-t-md text-xs font-semibold select-none truncate max-w-full cursor-grab"
            style={{
              backgroundColor: borderColor,
              color: "#FFFFFF",
            }}
          >
            {isEditing ? (
              <input
                ref={inputRef}
                value={value ?? ""}
                placeholder="Frame"
                onChange={(e) => updateTitle(e.target.value)}
                onBlur={onStopEdit}
                onKeyDown={(e) => {
                  e.stopPropagation();
                  if (e.key === "Enter" || e.key === "Escape") {
                    onStopEdit();
                  }
                }}
                onPointerDown={(e) => e.stopPropagation()}
                className="bg-transparent text-white outline-none w-36 placeholder:text-white/70"
              />
            ) : (
              <span className="truncate">{value || "Frame"}</span>
            )}
          </div>
        </foreignObject>

        <rect
          x={x}
          y={y}
          width={width}
          height={height}
          rx={8}
          onPointerDown={(e) => onPointerDown(e, id)}
          fill={colorToCSS(fill)}
          fillOpacity={0.08}
          stroke={borderColor}
          strokeWidth={selectionColor ? 2.5 : 1.5}
          strokeDasharray={selectionColor ? undefined : "6 4"}
        />
      </g>
    );
  },
);

Frame.displayName = "Frame";
