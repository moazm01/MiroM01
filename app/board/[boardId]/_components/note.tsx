"use client";

import { Kalam } from "next/font/google";
import React, { memo, useEffect, useRef } from "react";

import { cn, colorToCSS, getContrastingTextColor } from "@/lib/utils";
import { useMutation } from "@/liveblocks.config";
import type { NoteLayer } from "@/types/canvas";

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
  const maxFontSize = 72;
  const scaleFactor = 0.14;
  const fontSizeBasedOnHeight = height * scaleFactor;
  const fontSizeBasedOnWidth = width * scaleFactor;

  return Math.max(
    12,
    Math.min(fontSizeBasedOnHeight, fontSizeBasedOnWidth, maxFontSize),
  );
};

type NoteProps = {
  id: string;
  layer: NoteLayer;
  onPointerDown: (e: React.PointerEvent, id: string) => void;
  selectionColor?: string;
  isEditing: boolean;
  onStartEdit: (id: string) => void;
  onStopEdit: () => void;
};

export const Note = memo(
  ({
    id,
    layer,
    onPointerDown,
    selectionColor,
    isEditing,
    onStartEdit,
    onStopEdit,
  }: NoteProps) => {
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

    const textColor = fill ? getContrastingTextColor(fill) : "#000";
    const resolvedFontSize = calculateFontSize(width, height, fontSize);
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
          backgroundColor: fill ? colorToCSS(fill) : "#FFF9B1",
        }}
        className="shadow-md drop-shadow-xl rounded-sm"
      >
        <div className="h-full w-full flex items-center justify-center p-3">
          {isEditing ? (
            <textarea
              ref={textareaRef}
              value={value ?? ""}
              placeholder="Write a note..."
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
                "h-full w-full resize-none bg-transparent outline-none placeholder:opacity-45 leading-snug",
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
                "w-full max-h-full overflow-hidden whitespace-pre-wrap break-words select-none leading-snug",
                alignClass,
                font.className,
              )}
              style={{
                fontSize: resolvedFontSize,
                color: textColor,
                opacity: value ? 1 : 0.45,
              }}
            >
              {value || "Double-click to edit"}
            </div>
          )}
        </div>
      </foreignObject>
    );
  },
);

Note.displayName = "Note";
