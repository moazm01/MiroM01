"use client";

import {
  ArrowDown,
  ArrowUp,
  Frame,
  HelpCircle,
  Maximize2,
  Minus,
  Mouse,
  Palette,
  Play,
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
  onMoveFrame?: (frameId: string, delta: -1 | 1) => void;
  onStartPresentation?: (startIndex?: number) => void;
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
  onMoveFrame,
  onStartPresentation,
  onChangeBoardTheme,
  onChangeBoardPattern,
  onOpenShortcuts,
}: ZoomHudProps) => {
  const { session, setWheelModePreference } = useLocalWorkspace();
  const wheelMode = session?.wheelMode || "zoom";

  return (
    <div className="absolute z-20 bottom-3 right-3 flex items-center gap-2 select-none">
      {frames.length > 0 && onStartPresentation && (
        <Hint label="Present Slides (F5)" side="top">
          <Button
            type="button"
            size="sm"
            onClick={() => onStartPresentation(0)}
            className="h-9 bg-primary hover:bg-primary/90 text-primary-foreground rounded-xl shadow-[shadow:var(--shadow-ambient)] gap-1.5"
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            <span className="text-xs font-medium">Present</span>
          </Button>
        </Hint>
      )}

      {/* Frames / Slide Navigator */}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-label="Slides & Frames Navigator"
            title="Slides & Frames Navigator"
            className="h-9 surface-floating rounded-2xl gap-1.5 hover:bg-accent/80"
          >
            <Frame className="h-4 w-4" />
            <span className="text-xs font-medium">
              {frames.length > 0 ? `Slides (${frames.length})` : "Slides"}
            </span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-72">
          <DropdownMenuLabel className="flex items-center justify-between">
            <span>Slides & Frames</span>
            {frames.length > 0 && onStartPresentation && (
              <button
                type="button"
                onClick={() => onStartPresentation(0)}
                className="text-[11px] font-medium text-primary hover:underline flex items-center gap-1"
              >
                <Play className="h-3 w-3 fill-current" /> Present (F5)
              </button>
            )}
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          {frames.length === 0 ? (
            <div className="px-2 py-2 text-xs text-muted-foreground">
              No slides yet. Press <strong>F</strong> to draw a frame.
            </div>
          ) : (
            frames.map(({ id, layer }, idx) => (
              <div
                key={id}
                className="flex items-center justify-between gap-1 px-2 py-1.5 rounded hover:bg-accent text-xs"
              >
                <button
                  type="button"
                  onClick={() => onFocusFrame(layer)}
                  className="flex-1 text-left truncate"
                >
                  <span className="font-semibold text-muted-foreground mr-1.5">
                    {idx + 1}.
                  </span>
                  <span>{layer.value || "Frame"}</span>
                  {layer.speakerNotes && (
                    <span className="ml-1.5 text-[10px] text-blue-600">• notes</span>
                  )}
                </button>
                {onMoveFrame && (
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={(e) => {
                        e.stopPropagation();
                        onMoveFrame(id, -1);
                      }}
                      className="p-1 rounded hover:bg-neutral-200 dark:hover:bg-neutral-700 disabled:opacity-30"
                      aria-label="Move slide up"
                      title="Move slide up"
                    >
                      <ArrowUp className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === frames.length - 1}
                      onClick={(e) => {
                        e.stopPropagation();
                        onMoveFrame(id, 1);
                      }}
                      className="p-1 rounded hover:bg-neutral-200 dark:hover:bg-neutral-700 disabled:opacity-30"
                      aria-label="Move slide down"
                      title="Move slide down"
                    >
                      <ArrowDown className="h-3 w-3" />
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      {/* Board Theme & Grid Settings */}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label="Whiteboard Theme & Grid"
            title="Whiteboard Theme & Grid"
            className="h-9 w-9 surface-floating rounded-2xl hover:bg-accent/80"
          >
            <Palette className="h-4 w-4" />
          </Button>
        </DropdownMenuTrigger>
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
                  <span className="text-xs text-primary font-semibold">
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
                <span className="text-xs text-primary font-semibold">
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
      <div className="flex items-center surface-floating rounded-2xl h-9 px-1">
        <Hint label="Zoom out (-)" side="top">
          <Button
            type="button"
            variant="board"
            size="icon"
            aria-label="Zoom out"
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
            className="px-2 text-xs font-medium min-w-[48px] text-center tabular-nums hover:text-primary transition-colors"
          >
            {Math.round((camera.zoom || 1) * 100)}%
          </button>
        </Hint>
        <Hint label="Zoom in (+)" side="top">
          <Button
            type="button"
            variant="board"
            size="icon"
            aria-label="Zoom in"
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
            aria-label="Fit to content"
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
            aria-label="Keyboard shortcuts"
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
