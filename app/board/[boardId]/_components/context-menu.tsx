"use client";

import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignHorizontalSpaceAround,
  AlignStartHorizontal,
  AlignStartVertical,
  AlignVerticalSpaceAround,
  ArrowUpRight,
  BringToFront,
  ClipboardPaste,
  Copy,
  CopyPlus,
  FileText,
  Frame,
  GitFork,
  Group,
  Lock,
  Maximize2,
  Scan,
  SendToBack,
  StickyNote,
  Table2,
  Trash2,
  Type,
  Ungroup,
  Unlock,
} from "lucide-react";
import React, { useEffect, useRef } from "react";

import { cn } from "@/lib/utils";
import type {
  BoardPalette,
  BoardPattern,
  InsertableLayerType,
} from "@/types/canvas";

import { BOARD_THEMES } from "./board-background";

export type AlignDirection =
  | "left"
  | "center"
  | "right"
  | "top"
  | "middle"
  | "bottom";

export type ContextMenuTargetMode = "canvas" | "single" | "multi";

type CanvasContextMenuProps = {
  open: boolean;
  x: number;
  y: number;
  targetMode: ContextMenuTargetMode;
  boardTheme: BoardPalette;
  boardPattern: BoardPattern;
  hasLocked: boolean;
  hasGroup: boolean;
  canPaste: boolean;
  isNote: boolean;
  noteVariant?: "sticky" | "card";
  noteCount: number;
  onClose: () => void;
  onCreate: (layerType: InsertableLayerType, noteVariant?: "sticky" | "card") => void;
  onPaste: () => void;
  onFitContent: () => void;
  onResetZoom: () => void;
  onChangeBoardTheme: (theme: BoardPalette) => void;
  onChangeBoardPattern: (pattern: BoardPattern) => void;
  onDuplicate: () => void;
  onCopy: () => void;
  onBringToFront: () => void;
  onSendToBack: () => void;
  onToggleLock: () => void;
  onToggleNoteVariant: () => void;
  onConvertNotesToDoc: () => void;
  onAlign: (dir: AlignDirection) => void;
  onDistribute: (axis: "horizontal" | "vertical") => void;
  onConnectSelected: () => void;
  onGroupToggle: () => void;
  onUngroup: () => void;
  onDelete: () => void;
};

const MenuItem = ({
  icon: Icon,
  label,
  shortcut,
  onClick,
  danger,
  disabled,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  shortcut?: string;
  onClick: () => void;
  danger?: boolean;
  disabled?: boolean;
}) => (
  <button
    type="button"
    disabled={disabled}
    onClick={onClick}
    className={cn(
      "w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-left transition-colors",
      danger
        ? "text-red-600 dark:text-red-400 hover:bg-red-500/10"
        : "text-foreground hover:bg-accent",
      disabled && "opacity-40 pointer-events-none",
    )}
  >
    <Icon className="h-3.5 w-3.5 shrink-0 opacity-80" />
    <span className="flex-1 truncate">{label}</span>
    {shortcut && (
      <span className="text-[10px] text-muted-foreground font-mono shrink-0">
        {shortcut}
      </span>
    )}
  </button>
);

const Separator = () => <div className="my-1 h-px bg-border mx-1" />;

const THEME_KEYS: BoardPalette[] = [
  "classic",
  "warm",
  "midnight",
  "blueprint",
  "chalkboard",
];
const PATTERN_KEYS: BoardPattern[] = ["dots", "grid", "plain"];

export const CanvasContextMenu = ({
  open,
  x,
  y,
  targetMode,
  boardTheme,
  boardPattern,
  hasLocked,
  hasGroup,
  canPaste,
  isNote,
  noteVariant,
  noteCount,
  onClose,
  onCreate,
  onPaste,
  onFitContent,
  onResetZoom,
  onChangeBoardTheme,
  onChangeBoardPattern,
  onDuplicate,
  onCopy,
  onBringToFront,
  onSendToBack,
  onToggleLock,
  onToggleNoteVariant,
  onConvertNotesToDoc,
  onAlign,
  onDistribute,
  onConnectSelected,
  onGroupToggle,
  onUngroup,
  onDelete,
}: CanvasContextMenuProps) => {
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  const vw = typeof window !== "undefined" ? window.innerWidth : 1280;
  const vh = typeof window !== "undefined" ? window.innerHeight : 720;
  const menuWidth = 240;
  const estimatedHeight = targetMode === "canvas" ? 390 : targetMode === "multi" ? 340 : 280;
  const left = Math.max(8, Math.min(x, vw - menuWidth - 8));
  const top = Math.max(8, Math.min(y, vh - estimatedHeight - 8));

  const run = (fn: () => void) => () => {
    fn();
    onClose();
  };

  return (
    <div
      ref={menuRef}
      role="menu"
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={(e) => e.stopPropagation()}
      className="fixed z-40 surface-floating rounded-2xl p-1.5 w-60 select-none"
      style={{ left, top }}
    >
      {targetMode === "canvas" && (
        <>
          <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
            Create
          </div>
          <MenuItem
            icon={FileText}
            label="Studio Card"
            shortcut="2×Click"
            onClick={run(() => onCreate(4, "card"))}
          />
          <MenuItem
            icon={StickyNote}
            label="Sticky Note"
            shortcut="N"
            onClick={run(() => onCreate(4, "sticky"))}
          />
          <MenuItem
            icon={Type}
            label="Text"
            shortcut="T"
            onClick={run(() => onCreate(3))}
          />
          <MenuItem
            icon={FileText}
            label="Doc (Markdown + KaTeX)"
            shortcut="D"
            onClick={run(() => onCreate(10))}
          />
          <MenuItem
            icon={Table2}
            label="DataGrid (Table/Kanban)"
            shortcut="G"
            onClick={run(() => onCreate(11))}
          />
          <MenuItem
            icon={Frame}
            label="Frame / Slide"
            shortcut="F"
            onClick={run(() => onCreate(6))}
          />
          <MenuItem
            icon={GitFork}
            label="Mind Map"
            shortcut="M"
            onClick={run(() => onCreate(9))}
          />

          <Separator />
          <MenuItem
            icon={ClipboardPaste}
            label="Paste"
            shortcut="Ctrl+V"
            disabled={!canPaste}
            onClick={run(onPaste)}
          />
          <MenuItem
            icon={Maximize2}
            label="Fit to Content"
            shortcut="Shift+1"
            onClick={run(onFitContent)}
          />
          <MenuItem
            icon={Scan}
            label="Reset Zoom (100%)"
            shortcut="Ctrl+0"
            onClick={run(onResetZoom)}
          />

          <Separator />
          <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
            Board Surface
          </div>
          <div className="px-2 py-1 flex items-center gap-1.5">
            {THEME_KEYS.map((key) => {
              const info = BOARD_THEMES[key];
              const active = boardTheme === key;
              return (
                <button
                  key={key}
                  type="button"
                  title={info.label}
                  onClick={run(() => onChangeBoardTheme(key))}
                  className={cn(
                    "h-6 w-6 rounded-full border transition-transform hover:scale-110",
                    active
                      ? "ring-2 ring-primary ring-offset-1 ring-offset-background border-transparent"
                      : "border-black/15 dark:border-white/20",
                  )}
                  style={{ backgroundColor: info.bg }}
                />
              );
            })}
          </div>
          <div className="px-2 pt-0.5 pb-1 flex items-center gap-1">
            {PATTERN_KEYS.map((pat) => (
              <button
                key={pat}
                type="button"
                onClick={run(() => onChangeBoardPattern(pat))}
                className={cn(
                  "flex-1 py-1 rounded-lg text-[11px] capitalize transition-colors",
                  boardPattern === pat
                    ? "bg-primary/[0.12] text-primary dark:bg-primary/20 dark:text-[#409CFF] font-medium"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground",
                )}
              >
                {pat}
              </button>
            ))}
          </div>
        </>
      )}

      {targetMode === "single" && (
        <>
          <MenuItem
            icon={CopyPlus}
            label="Duplicate"
            shortcut="Ctrl+D"
            onClick={run(onDuplicate)}
          />
          <MenuItem
            icon={Copy}
            label="Copy"
            shortcut="Ctrl+C"
            onClick={run(onCopy)}
          />
          <Separator />
          <MenuItem
            icon={BringToFront}
            label="Bring to Front"
            onClick={run(onBringToFront)}
          />
          <MenuItem
            icon={SendToBack}
            label="Send to Back"
            onClick={run(onSendToBack)}
          />
          <MenuItem
            icon={hasLocked ? Unlock : Lock}
            label={hasLocked ? "Unlock" : "Lock"}
            onClick={run(onToggleLock)}
          />
          {isNote && (
            <>
              <Separator />
              <MenuItem
                icon={StickyNote}
                label={
                  noteVariant === "card"
                    ? "Switch to Sticky Note"
                    : "Switch to Studio Card"
                }
                onClick={run(onToggleNoteVariant)}
              />
              <MenuItem
                icon={FileText}
                label="Convert → Doc"
                onClick={run(onConvertNotesToDoc)}
              />
            </>
          )}
          {hasGroup && (
            <>
              <Separator />
              <MenuItem
                icon={Ungroup}
                label="Ungroup"
                shortcut="Ctrl+Shift+G"
                onClick={run(onUngroup)}
              />
            </>
          )}
          <Separator />
          <MenuItem
            icon={Trash2}
            label="Delete"
            shortcut="Del"
            danger
            disabled={hasLocked}
            onClick={run(onDelete)}
          />
        </>
      )}

      {targetMode === "multi" && (
        <>
          <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
            Align Selection
          </div>
          <div className="px-1.5 pb-1 grid grid-cols-6 gap-0.5">
            {(
              [
                { dir: "left", label: "Align Left", icon: AlignStartVertical },
                { dir: "center", label: "Align Center", icon: AlignCenterVertical },
                { dir: "right", label: "Align Right", icon: AlignEndVertical },
                { dir: "top", label: "Align Top", icon: AlignStartHorizontal },
                { dir: "middle", label: "Align Middle", icon: AlignCenterHorizontal },
                { dir: "bottom", label: "Align Bottom", icon: AlignEndHorizontal },
              ] as const
            ).map(({ dir, label, icon: Icon }) => (
              <button
                key={dir}
                type="button"
                title={label}
                aria-label={label}
                onClick={run(() => onAlign(dir))}
                className="h-7 flex items-center justify-center rounded-lg hover:bg-accent text-foreground transition-colors"
              >
                <Icon className="h-3.5 w-3.5" />
              </button>
            ))}
          </div>
          <MenuItem
            icon={AlignHorizontalSpaceAround}
            label="Distribute Horizontal"
            onClick={run(() => onDistribute("horizontal"))}
          />
          <MenuItem
            icon={AlignVerticalSpaceAround}
            label="Distribute Vertical"
            onClick={run(() => onDistribute("vertical"))}
          />
          <MenuItem
            icon={ArrowUpRight}
            label="Connect with Arrows"
            onClick={run(onConnectSelected)}
          />
          <Separator />
          <MenuItem
            icon={hasGroup ? Ungroup : Group}
            label={hasGroup ? "Ungroup" : "Group"}
            shortcut={hasGroup ? "Ctrl+Shift+G" : "Ctrl+G"}
            onClick={run(onGroupToggle)}
          />
          {noteCount >= 2 && (
            <MenuItem
              icon={FileText}
              label="Merge Notes → Doc"
              onClick={run(onConvertNotesToDoc)}
            />
          )}
          <Separator />
          <MenuItem
            icon={CopyPlus}
            label="Duplicate"
            shortcut="Ctrl+D"
            onClick={run(onDuplicate)}
          />
          <MenuItem
            icon={hasLocked ? Unlock : Lock}
            label={hasLocked ? "Unlock All" : "Lock All"}
            onClick={run(onToggleLock)}
          />
          <MenuItem
            icon={Trash2}
            label="Delete"
            shortcut="Del"
            danger
            disabled={hasLocked}
            onClick={run(onDelete)}
          />
        </>
      )}
    </div>
  );
};
