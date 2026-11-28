"use client";

import { Kalam } from "next/font/google";
import React, { memo, useEffect, useRef } from "react";

import { cn, colorToCSS } from "@/lib/utils";
import { useMutation } from "@/liveblocks.config";
import type { TextLayer } from "@/types/canvas";

const font = Kalam({
  subsets: ["latin"],
  weight: ["400"],
});

const calculateFontSize = (
  width: number,
  height: number,
  override?: number,
) => {
  if (override) return override;
  const maxFontSize = 96;
  const scaleFactor = 0.48;
  const fontSizeBasedOnHeight = height * scaleFactor;
  const fontSizeBasedOnWidth = width * scaleFactor;

  return Math.max(
    14,
    Math.min(fontSizeBasedOnHeight, fontSizeBasedOnWidth, maxFontSize),
  );
};

type TextProps = {
  id: string;
  layer: TextLayer;
  onPointerDown: (e: React.PointerEvent, id: string) => void;
  selectionColor?: string;
  isEditing: boolean;
  onStartEdit: (id: string) => void;
  onStopEdit: () => void;
};

export const Text = memo(
  ({
    id,
    layer,
    onPointerDown,
    selectionColor,
    isEditing,
    onStartEdit,
    onStopEdit,
  }: TextProps) => {
    const { x, y, width, height, fill, value, fontSize, textAlign, locked } =
      layer;
    const textareaRef = useRef<HTMLTextAreaElement>(null);

    const updateValue = useMutation(
      ({ storage }, newValue: string) => {
        const liveLayers = storage.get("layers");
        liveLayers.get(id)?.set("value", newValue);
      },
      [id],
    );

    useEffect(() => {
      if (isEditing && textareaRef.current) {
        const el = textareaRef.current;
        el.focus();
        const len = el.value.length;
        el.setSelectionRange(len, len);
      }
    }, [isEditing]);

    const resolvedFontSize = calculateFontSize(width, height, fontSize);
    const textColor = fill ? colorToCSS(fill) : "#000";
    const alignClass =
      textAlign === "left"
        ? "text-left"
        : textAlign === "right"
          ? "text-right"
          : "text-center";

    return (
      <foreignObject
        x={x}
        y={y}
        width={width}
        height={height}
        onPointerDown={(e) => {
          if (!isEditing) onPointerDown(e, id);
        }}
        onDoubleClick={(e) => {
          e.stopPropagation();
          if (!locked) onStartEdit(id);
        }}
        style={{
          outline: selectionColor ? `2px solid ${selectionColor}` : "none",
        }}
      >
        <div className="h-full w-full flex items-center justify-center px-1">
          {isEditing ? (
            <textarea
              ref={textareaRef}
              value={value ?? ""}
              placeholder="Type text..."
              onChange={(e) => updateValue(e.target.value)}
              onBlur={onStopEdit}
              onPointerDown={(e) => e.stopPropagation()}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  e.stopPropagation();
                  onStopEdit();
                }
              }}
              className={cn(
                "h-full w-full resize-none bg-transparent drop-shadow-sm outline-none placeholder:opacity-45 leading-tight",
                alignClass,
                font.className,
              )}
              style={{
                fontSize: resolvedFontSize,
                color: textColor,
              }}
            />
          ) : (
            <div
              className={cn(
                "w-full max-h-full overflow-hidden whitespace-pre-wrap break-words drop-shadow-sm select-none leading-tight",
                alignClass,
                font.className,
              )}
              style={{
                fontSize: resolvedFontSize,
                color: textColor,
                opacity: value ? 1 : 0.45,
              }}
            >
              {value || "Double-click to type"}
            </div>
          )}
        </div>
      </foreignObject>
    );
  },
);

Text.displayName = "Text";
