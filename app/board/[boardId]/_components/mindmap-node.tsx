"use client";

import { Minus, Plus } from "lucide-react";
import React, { memo, useEffect, useRef } from "react";

import { cn, colorToCSS, getContrastingTextColor } from "@/lib/utils";
import { useMutation } from "@/liveblocks.config";
import type { MindMapNodeLayer } from "@/types/canvas";

type MindMapNodeProps = {
  id: string;
  layer: MindMapNodeLayer;
  onPointerDown: (e: React.PointerEvent, id: string) => void;
  selectionColor?: string;
  isEditing: boolean;
  onStartEdit: (id: string) => void;
  onStopEdit: () => void;
  childCount: number;
  hiddenDescendantCount: number;
  onAddChild?: (parentId: string) => void;
  onAddSibling?: (nodeId: string) => void;
  onToggleCollapse?: (nodeId: string) => void;
};

export const MindMapNodeView = memo(
  ({
    id,
    layer,
    onPointerDown,
    selectionColor,
    isEditing,
    onStartEdit,
    onStopEdit,
    childCount,
    hiddenDescendantCount,
    onAddChild,
    onAddSibling,
    onToggleCollapse,
  }: MindMapNodeProps) => {
    const {
      x,
      y,
      width,
      height,
      fill,
      value,
      parentId,
      collapsed,
      fontSize,
      locked,
    } = layer;

    const inputRef = useRef<HTMLInputElement>(null);
    const isRoot = !parentId;

    const updateValue = useMutation(
      ({ storage }, newValue: string) => {
        storage.get("layers").get(id)?.set("value", newValue);
      },
      [id],
    );

    useEffect(() => {
      if (isEditing && inputRef.current) {
        inputRef.current.focus();
        inputRef.current.select();
      }
    }, [isEditing]);

    const accentCss = fill ? colorToCSS(fill) : "#8B5CF6";
    const rootTextColor = fill ? getContrastingTextColor(fill) : "white";
    const resolvedFontSize = fontSize || (isRoot ? 16 : 14);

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
        className="cursor-pointer group"
      >
        <rect
          x={0}
          y={0}
          width={width}
          height={height}
          rx={isRoot ? 14 : 10}
          ry={isRoot ? 14 : 10}
          fill={isRoot ? accentCss : "#FFFFFF"}
          stroke={selectionColor || accentCss}
          strokeWidth={selectionColor ? 2.5 : isRoot ? 2 : 1.75}
        />

        {!isRoot && (
          <rect
            x={0}
            y={0}
            width={6}
            height={height}
            rx={3}
            fill={accentCss}
          />
        )}

        <foreignObject
          x={isRoot ? 10 : 12}
          y={4}
          width={Math.max(24, width - (isRoot ? 20 : 22))}
          height={Math.max(20, height - 8)}
        >
          <div className="h-full w-full flex items-center justify-center">
            {isEditing ? (
              <input
                ref={inputRef}
                value={value ?? ""}
                placeholder={isRoot ? "Central topic..." : "Branch idea..."}
                onChange={(e) => updateValue(e.target.value)}
                onBlur={onStopEdit}
                onPointerDown={(e) => e.stopPropagation()}
                onKeyDown={(e) => {
                  if (e.key === "Tab") {
                    e.preventDefault();
                    e.stopPropagation();
                    onStopEdit();
                    onAddChild?.(id);
                  } else if (e.key === "Enter") {
                    e.preventDefault();
                    e.stopPropagation();
                    onStopEdit();
                    if (isRoot) onAddChild?.(id);
                    else onAddSibling?.(id);
                  } else if (e.key === "Escape") {
                    e.stopPropagation();
                    onStopEdit();
                  }
                }}
                style={{
                  fontSize: resolvedFontSize,
                  color: isRoot ? rootTextColor : "#111827",
                }}
                className="w-full bg-transparent outline-none text-center font-medium"
              />
            ) : (
              <div
                style={{
                  fontSize: resolvedFontSize,
                  color: isRoot ? rootTextColor : "#111827",
                }}
                className={cn(
                  "w-full text-center font-medium truncate select-none",
                  isRoot && "font-semibold",
                  !value && "opacity-45",
                )}
              >
                {value || (isRoot ? "Central Topic" : "Idea")}
              </div>
            )}
          </div>
        </foreignObject>

        {/* Quick add child + collapse/expand controls when selected */}
        {selectionColor && !locked && (
          <foreignObject
            x={width + 6}
            y={height / 2 - 13}
            width={58}
            height={26}
          >
            <div
              className="flex items-center gap-1"
              onPointerDown={(e) => e.stopPropagation()}
            >
              {onAddChild && (
                <button
                  type="button"
                  title="Add child (Tab)"
                  onClick={(e) => {
                    e.stopPropagation();
                    onAddChild(id);
                  }}
                  className="h-6 w-6 rounded-full bg-blue-600 text-white flex items-center justify-center shadow hover:bg-blue-700"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              )}
              {childCount > 0 && onToggleCollapse && (
                <button
                  type="button"
                  title={collapsed ? "Expand branch" : "Collapse branch"}
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleCollapse(id);
                  }}
                  className="h-6 px-1.5 rounded-full bg-neutral-800 text-white text-[10px] font-semibold flex items-center justify-center shadow hover:bg-neutral-700"
                >
                  {collapsed ? `+${hiddenDescendantCount}` : <Minus className="h-3 w-3" />}
                </button>
              )}
            </div>
          </foreignObject>
        )}

        {/* Collapsed badge even when not selected */}
        {!selectionColor && collapsed && hiddenDescendantCount > 0 && (
          <foreignObject
            x={width - 14}
            y={height / 2 - 11}
            width={34}
            height={22}
          >
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                onToggleCollapse?.(id);
              }}
              className="h-5 px-1.5 rounded-full bg-purple-600 text-white text-[10px] font-semibold shadow"
            >
              +{hiddenDescendantCount}
            </button>
          </foreignObject>
        )}
      </g>
    );
  },
);

MindMapNodeView.displayName = "MindMapNodeView";
