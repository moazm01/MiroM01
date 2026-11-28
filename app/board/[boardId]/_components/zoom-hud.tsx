"use client";

import {
  Frame,
  HelpCircle,
  Maximize2,
  Minus,
  Mouse,
  Palette,
  Plus,
} from "lucide-react";

import { Hint } from "@/components/hint";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useLocalWorkspace } from "@/providers/local-workspace-provider";
import type {
  BoardPalette,
  BoardPattern,
  Camera,
  FrameLayer,
} from "@/types/canvas";

import { BOARD_THEMES } from "./board-background";

type FrameItem = {
  id: string;
  layer: FrameLayer;
};

type ZoomHudProps = {
  camera: Camera;
  boardTheme: BoardPalette;
  boardPattern: BoardPattern;
  frames: FrameItem[];
  onZoomIn: () => void;
  onZoomOut: () => void;
  onResetZoom: () => void;
  onFitContent: () => void;
  onFocusFrame: (frame: FrameLayer) => void;
  onChangeBoardTheme: (theme: BoardPalette) => void;
  onChangeBoardPattern: (pattern: BoardPattern) => void;
  onOpenShortcuts: () => void;
};

export const ZoomHud = ({
  camera,
  boardTheme,
  boardPattern,
  frames,
  onZoomIn,
  onZoomOut,
  onResetZoom,
  onFitContent,
  onFocusFrame,
  onChangeBoardTheme,
  onChangeBoardPattern,
  onOpenShortcuts,
}: ZoomHudProps) => {
  const { session, setWheelModePreference } = useLocalWorkspace();
  const wheelMode = session?.wheelMode || "zoom";

  return (
    <div className="absolute z-20 bottom-3 right-3 flex items-center gap-2 select-none">
      {/* Frames / Slide Navigator */}
      <DropdownMenu>
        <Hint label="Frames / Slides Navigator" side="top">
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9 bg-white dark:bg-neutral-900 border-neutral-200 dark:border-neutral-800 shadow-md gap-1.5"
            >
              <Frame className="h-4 w-4" />
              <span className="text-xs font-medium">
                {frames.length > 0 ? `Frames (${frames.length})` : "Frames"}
              </span>
            </Button>
          </DropdownMenuTrigger>
        </Hint>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuLabel>Jump to Frame / Slide</DropdownMenuLabel>
          <DropdownMenuSeparator />
          {frames.length === 0 ? (
            <div className="px-2 py-2 text-xs text-muted-foreground">
              No frames yet. Press <strong>F</strong> to draw one.
            </div>
          ) : (
            frames.map(({ id, layer }, idx) => (
              <DropdownMenuItem
                key={id}
                onClick={() => onFocusFrame(layer)}
                className="cursor-pointer justify-between"
              >
                <span className="truncate">
                  {idx + 1}. {layer.value || "Frame"}
                </span>
              </DropdownMenuItem>
            ))
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      {/* Board Theme & Grid Settings */}
      <DropdownMenu>
        <Hint label="Whiteboard Theme & Grid" side="top">
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="h-9 w-9 bg-white dark:bg-neutral-900 border-neutral-200 dark:border-neutral-800 shadow-md"
            >
              <Palette className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
        </Hint>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuLabel>Whiteboard Theme</DropdownMenuLabel>
          {(Object.keys(BOARD_THEMES) as BoardPalette[]).map((key) => {
            const t = BOARD_THEMES[key];
            return (
              <DropdownMenuItem
                key={key}
                onClick={() => onChangeBoardTheme(key)}
                className="cursor-pointer flex items-center justify-between"
              >
                <span className="flex items-center gap-2">
                  <span
                    className="w-4 h-4 rounded-full border border-neutral-400"
                    style={{ backgroundColor: t.bg }}
                  />
                  {t.label}
                </span>
                {boardTheme === key && (
                  <span className="text-xs text-blue-600 font-semibold">
                    Active
                  </span>
                )}
              </DropdownMenuItem>
            );
          })}
          <DropdownMenuSeparator />
          <DropdownMenuLabel>Canvas Background</DropdownMenuLabel>
          {(["dots", "grid", "plain"] as BoardPattern[]).map((pat) => (
            <DropdownMenuItem
              key={pat}
              onClick={() => onChangeBoardPattern(pat)}
              className="cursor-pointer justify-between capitalize"
            >
              <span>{pat}</span>
              {boardPattern === pat && (
                <span className="text-xs text-blue-600 font-semibold">
                  Active
                </span>
              )}
            </DropdownMenuItem>
          ))}
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onClick={() =>
              setWheelModePreference(wheelMode === "zoom" ? "pan" : "zoom")
            }
            className="cursor-pointer justify-between"
          >
            <span className="flex items-center gap-1.5">
              <Mouse className="h-3.5 w-3.5" />
              Wheel: {wheelMode === "zoom" ? "Zoom" : "Pan"}
            </span>
            <span className="text-[10px] text-muted-foreground">Toggle</span>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      {/* Zoom Controls */}
      <div className="flex items-center bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-md shadow-md h-9 px-1">
        <Hint label="Zoom out (-)" side="top">
          <Button
            type="button"
            variant="board"
            size="icon"
            className="h-7 w-7"
            onClick={onZoomOut}
          >
            <Minus className="h-3.5 w-3.5" />
          </Button>
        </Hint>
        <Hint label="Reset to 100% (Ctrl+0)" side="top">
          <button
            type="button"
            onClick={onResetZoom}
            className="px-2 text-xs font-medium min-w-[48px] text-center hover:text-blue-600"
          >
            {Math.round((camera.zoom || 1) * 100)}%
          </button>
        </Hint>
        <Hint label="Zoom in (+)" side="top">
          <Button
            type="button"
            variant="board"
            size="icon"
            className="h-7 w-7"
            onClick={onZoomIn}
          >
            <Plus className="h-3.5 w-3.5" />
          </Button>
        </Hint>
        <Hint label="Fit to content (Shift+1)" side="top">
          <Button
            type="button"
            variant="board"
            size="icon"
            className="h-7 w-7"
            onClick={onFitContent}
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </Button>
        </Hint>
        <Hint label="Keyboard shortcuts (?)" side="top">
          <Button
            type="button"
            variant="board"
            size="icon"
            className="h-7 w-7"
            onClick={onOpenShortcuts}
          >
            <HelpCircle className="h-3.5 w-3.5" />
          </Button>
        </Hint>
      </div>
    </div>
  );
};
