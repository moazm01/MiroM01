"use client";

import {
  ChevronLeft,
  ChevronRight,
  Maximize,
  Minimize,
  Pointer,
  StickyNote,
  X,
} from "lucide-react";
import React, { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { type LiveObject, useMutation } from "@/liveblocks.config";
import type { FrameLayer } from "@/types/canvas";

type SlideItem = {
  id: string;
  layer: FrameLayer;
};

type PresentationModeProps = {
  active: boolean;
  slides: SlideItem[];
  currentIndex: number;
  onChangeIndex: (index: number) => void;
  onFocusSlide: (frame: FrameLayer) => void;
  onExit: () => void;
};

export const PresentationMode = ({
  active,
  slides,
  currentIndex,
  onChangeIndex,
  onFocusSlide,
  onExit,
}: PresentationModeProps) => {
  const [notesOpen, setNotesOpen] = useState(false);
  const [laserEnabled, setLaserEnabled] = useState(false);
  const [laserPos, setLaserPos] = useState<{ x: number; y: number } | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const currentSlide = slides[currentIndex];

  const updateSpeakerNotes = useMutation(
    ({ storage }, notes: string) => {
      if (!currentSlide) return;
      const obj = storage.get("layers").get(currentSlide.id) as unknown as
        | LiveObject<FrameLayer>
        | undefined;
      obj?.set("speakerNotes", notes);
    },
    [currentSlide?.id],
  );

  // Focus camera smoothly whenever current slide changes
  useEffect(() => {
    if (active && currentSlide) {
      onFocusSlide(currentSlide.layer);
    }
  }, [active, currentIndex, currentSlide?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Keyboard navigation during presentation
  useEffect(() => {
    if (!active) return;

    function onKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "TEXTAREA" || target.tagName === "INPUT")) {
        if (e.key === "Escape") target.blur();
        return;
      }

      if (e.key === "Escape") {
        e.preventDefault();
        onExit();
      } else if (
        e.key === "ArrowRight" ||
        e.key === "PageDown" ||
        e.key === " "
      ) {
        e.preventDefault();
        if (currentIndex < slides.length - 1) onChangeIndex(currentIndex + 1);
      } else if (e.key === "ArrowLeft" || e.key === "PageUp") {
        e.preventDefault();
        if (currentIndex > 0) onChangeIndex(currentIndex - 1);
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [active, currentIndex, onChangeIndex, onExit, slides.length]);

  useEffect(() => {
    if (!laserEnabled || !active) {
      setLaserPos(null);
      return;
    }
    const onMove = (e: PointerEvent) => setLaserPos({ x: e.clientX, y: e.clientY });
    window.addEventListener("pointermove", onMove);
    return () => window.removeEventListener("pointermove", onMove);
  }, [active, laserEnabled]);

  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  if (!active || slides.length === 0 || !currentSlide) return null;

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen?.();
      } else {
        await document.exitFullscreen?.();
      }
    } catch {
      // ignore if browser blocks fullscreen
    }
  };

  return (
    <>
      {/* Laser Pointer Dot */}
      {laserEnabled && laserPos && (
        <div
          className="fixed z-50 pointer-events-none w-4 h-4 -ml-2 -mt-2 rounded-full bg-red-500 shadow-[0_0_16px_4px_rgba(239,68,68,0.85)] ring-2 ring-white/80"
          style={{ left: laserPos.x, top: laserPos.y }}
        />
      )}

      {/* Speaker Notes Drawer */}
      {notesOpen && (
        <div className="fixed bottom-16 left-1/2 -translate-x-1/2 z-40 w-[min(92vw,560px)] rounded-2xl surface-floating p-3 space-y-1.5">
          <div className="flex items-center justify-between text-xs font-semibold text-muted-foreground">
            <span>
              Speaker Notes — {currentSlide.layer.value || `Slide ${currentIndex + 1}`}
            </span>
            <button
              type="button"
              onClick={() => setNotesOpen(false)}
              className="hover:text-foreground transition-colors"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <textarea
            value={currentSlide.layer.speakerNotes || ""}
            onChange={(e) => updateSpeakerNotes(e.target.value)}
            placeholder="Write talking points for this slide..."
            rows={4}
            className="w-full text-xs bg-transparent text-foreground border border-border rounded-xl p-2 resize-none outline-none focus:border-primary"
          />
        </div>
      )}

      {/* Bottom Floating Deck Controller */}
      <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 flex items-center gap-1.5 px-3 py-1.5 rounded-full surface-floating text-foreground select-none">
        <Button
          type="button"
          size="icon"
          variant="ghost"
          className="h-7 w-7 rounded-full text-foreground hover:bg-accent"
          disabled={currentIndex === 0}
          onClick={() => onChangeIndex(Math.max(0, currentIndex - 1))}
          title="Previous Slide (←)"
        >
          <ChevronLeft className="h-4 w-4" />
        </Button>

        <span className="px-2 text-xs font-medium tabular-nums text-foreground">
          {currentIndex + 1} / {slides.length}
          <span className="ml-2 text-muted-foreground max-w-[160px] truncate inline-block align-bottom">
            {currentSlide.layer.value || `Slide ${currentIndex + 1}`}
          </span>
        </span>

        <Button
          type="button"
          size="icon"
          variant="ghost"
          className="h-7 w-7 rounded-full text-foreground hover:bg-accent"
          disabled={currentIndex >= slides.length - 1}
          onClick={() =>
            onChangeIndex(Math.min(slides.length - 1, currentIndex + 1))
          }
          title="Next Slide (→ / Space)"
        >
          <ChevronRight className="h-4 w-4" />
        </Button>

        <div className="h-4 w-px bg-border mx-1" />

        <Button
          type="button"
          size="sm"
          variant="ghost"
          className={`h-7 px-2 rounded-full text-xs transition-colors ${
            notesOpen
              ? "bg-primary/[0.12] text-primary dark:bg-primary/20 dark:text-[#409CFF]"
              : "text-foreground hover:bg-accent"
          }`}
          onClick={() => setNotesOpen((v) => !v)}
          title="Speaker Notes"
        >
          <StickyNote className="h-3.5 w-3.5 mr-1" />
          Notes
        </Button>

        <Button
          type="button"
          size="sm"
          variant="ghost"
          className={`h-7 px-2 rounded-full text-xs transition-colors ${
            laserEnabled
              ? "bg-red-600 text-white hover:bg-red-700 hover:text-white"
              : "text-foreground hover:bg-accent"
          }`}
          onClick={() => setLaserEnabled((v) => !v)}
          title="Laser Pointer"
        >
          <Pointer className="h-3.5 w-3.5 mr-1" />
          Laser
        </Button>

        <Button
          type="button"
          size="icon"
          variant="ghost"
          className="h-7 w-7 rounded-full text-foreground hover:bg-accent"
          onClick={toggleFullscreen}
          title={isFullscreen ? "Exit Fullscreen" : "Fullscreen"}
        >
          {isFullscreen ? (
            <Minimize className="h-3.5 w-3.5" />
          ) : (
            <Maximize className="h-3.5 w-3.5" />
          )}
        </Button>

        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="h-7 px-2 rounded-full text-xs text-red-600 dark:text-red-300 hover:bg-destructive/15 hover:text-red-700 dark:hover:text-red-200"
          onClick={() => {
            if (document.fullscreenElement) {
              document.exitFullscreen?.().catch(() => {});
            }
            onExit();
          }}
        >
          <X className="h-3.5 w-3.5 mr-1" />
          Exit
        </Button>
      </div>
    </>
  );
};
