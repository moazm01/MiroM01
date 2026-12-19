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
    const {
      x,
      y,
      width,
      height,
      fill,
      value,
      fontSize,
      textAlign,
      locked,
      tags,
      variant,
      accentStyle,
      labels,
    } = layer;
    const isCard = variant === "card";
    const useTopStrip = isCard && accentStyle !== "fill";
    const textareaRef = useRef<HTMLTextAreaElement>(null);

    const parsedInlineTags = React.useMemo(() => {
      const found = new Set<string>(tags || []);
      const matches = (value || "").match(/(?:^|\s)#([a-zA-Z0-9_-]{1,24})/g) || [];
      for (const m of matches) {
        found.add(m.trim().slice(1));
      }
      return Array.from(found).slice(0, 6);
    }, [tags, value]);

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

    const accentCss = fill ? colorToCSS(fill) : "#3B82F6";
    const textColor = isCard
      ? useTopStrip
        ? undefined
        : fill
          ? getContrastingTextColor(fill)
          : "#000"
      : fill
        ? getContrastingTextColor(fill)
        : "#000";
    const resolvedFontSize = isCard
      ? fontSize ?? 14
      : calculateFontSize(width, height, fontSize);
    const alignClass = isCard
      ? textAlign === "center"
        ? "text-center"
        : textAlign === "right"
          ? "text-right"
          : "text-left"
      : textAlign === "left"
        ? "text-left"
        : textAlign === "right"
          ? "text-right"
          : "text-center";

    if (isCard) {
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
            borderRadius: 12,
          }}
          className="overflow-visible"
        >
          <div
            className={cn(
              "h-full w-full rounded-xl flex flex-col overflow-hidden shadow-beautiful-sm",
              useTopStrip
                ? "bg-white dark:bg-[#141417] text-neutral-900 dark:text-neutral-100 border border-black/[0.08] dark:border-white/[0.09]"
                : "border border-black/[0.08] dark:border-white/[0.09]",
            )}
            style={useTopStrip ? undefined : { backgroundColor: accentCss }}
          >
            {useTopStrip && (
              <div
                className="h-[3px] w-full shrink-0"
                style={{ backgroundColor: accentCss }}
              />
            )}
            <div className="flex-1 min-h-0 flex flex-col p-3 gap-1.5">
              {isEditing ? (
                <textarea
                  ref={textareaRef}
                  value={value ?? ""}
                  placeholder="Write a card note... (# Heading, - bullet)"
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
                    "h-full w-full resize-none bg-transparent outline-none font-sans placeholder:opacity-45 leading-relaxed",
                    alignClass,
                  )}
                  style={{
                    fontSize: resolvedFontSize,
                    color: textColor,
                  }}
                />
              ) : (
                <div className="h-full w-full flex flex-col justify-between overflow-hidden">
                  <div
                    className={cn(
                      "w-full flex-1 overflow-hidden whitespace-pre-wrap break-words select-none font-sans leading-relaxed flex flex-col justify-start gap-0.5",
                      alignClass,
                    )}
                    style={{
                      fontSize: resolvedFontSize,
                      color: textColor,
                      opacity: value ? 1 : 0.45,
                    }}
                  >
                    {value ? (
                      value.split("\n").map((line, idx) => {
                        const h2Match = line.match(/^##\s+(.+)$/);
                        if (h2Match) {
                          return (
                            <div
                              key={idx}
                              className="font-semibold tracking-[-0.015em]"
                              style={{ fontSize: resolvedFontSize + 1 }}
                            >
                              {h2Match[1]}
                            </div>
                          );
                        }
                        const h1Match = line.match(/^#\s+(.+)$/);
                        if (h1Match) {
                          return (
                            <div
                              key={idx}
                              className="font-bold tracking-[-0.02em]"
                              style={{ fontSize: resolvedFontSize + 3 }}
                            >
                              {h1Match[1]}
                            </div>
                          );
                        }
                        const bulletMatch = line.match(/^\s*[-*]\s+(.+)$/);
                        if (bulletMatch) {
                          return (
                            <div
                              key={idx}
                              className="flex items-start gap-1.5 text-left"
                            >
                              <span className="opacity-60">•</span>
                              <span className="flex-1">{bulletMatch[1]}</span>
                            </div>
                          );
                        }
                        return <div key={idx}>{line || "\u00A0"}</div>;
                      })
                    ) : (
                      "Double-click to write..."
                    )}
                  </div>
                  {((labels && labels.length > 0) ||
                    parsedInlineTags.length > 0) && (
                    <div className="flex flex-wrap gap-1 pt-1.5 shrink-0">
                      {(labels || []).map((lbl, idx) => (
                        <span
                          key={`lbl_${idx}`}
                          className="px-1.5 py-0.5 rounded-full text-[10px] font-medium text-white"
                          style={{ backgroundColor: lbl.color }}
                        >
                          {lbl.text}
                        </span>
                      ))}
                      {parsedInlineTags.map((tag) => (
                        <span
                          key={tag}
                          className="px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-black/[0.06] dark:bg-white/[0.1] text-muted-foreground"
                          style={useTopStrip ? undefined : { color: textColor }}
                        >
                          #{tag}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </foreignObject>
      );
    }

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
            <div className="h-full w-full flex flex-col justify-between overflow-hidden">
              <div
                className={cn(
                  "w-full flex-1 overflow-hidden whitespace-pre-wrap break-words select-none leading-snug flex flex-col justify-center",
                  alignClass,
                  font.className,
                )}
                style={{
                  fontSize: resolvedFontSize,
                  color: textColor,
                  opacity: value ? 1 : 0.45,
                }}
              >
                {value ? (
                  value.split("\n").map((line, idx) => {
                    const bulletMatch = line.match(/^\s*[-*]\s+(.+)$/);
                    if (bulletMatch) {
                      return (
                        <div key={idx} className="flex items-start gap-1.5 text-left">
                          <span>•</span>
                          <span className="flex-1">{bulletMatch[1]}</span>
                        </div>
                      );
                    }
                    return <div key={idx}>{line || "\u00A0"}</div>;
                  })
                ) : (
                  "Double-click to edit"
                )}
              </div>
              {parsedInlineTags.length > 0 && (
                <div className="flex flex-wrap gap-1 pt-1 shrink-0">
                  {parsedInlineTags.map((tag) => (
                    <span
                      key={tag}
                      className="px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-black/10 dark:bg-white/15"
                      style={{ color: textColor }}
                    >
                      #{tag}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </foreignObject>
    );
  },
);

Note.displayName = "Note";
