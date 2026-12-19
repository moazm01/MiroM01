"use client";

import {
  ArrowUpRight,
  Circle,
  Cloud,
  Database,
  Diamond,
  FileText,
  Frame,
  GitFork,
  Hexagon,
  ImagePlus,
  MousePointer2,
  Pencil,
  Redo2,
  RectangleHorizontal,
  Shapes,
  Square,
  StickyNote,
  Table2,
  Type,
  Undo2,
  User,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { CanvasMode, LayerType, type CanvasState, type ShapeKind } from "@/types/canvas";

import { ToolButton } from "./tool-button";

const SHAPE_OPTIONS: { kind: ShapeKind; label: string; icon: typeof Square }[] = [
  { kind: "roundedRect", label: "Process / Rounded", icon: RectangleHorizontal },
  { kind: "diamond", label: "Decision (Diamond)", icon: Diamond },
  { kind: "cylinder", label: "Database (Cylinder)", icon: Database },
  { kind: "hexagon", label: "Prep (Hexagon)", icon: Hexagon },
  { kind: "parallelogram", label: "Input / Output", icon: Shapes },
  { kind: "cloud", label: "Cloud / External", icon: Cloud },
  { kind: "actor", label: "User / Actor", icon: User },
];

type ToolbarProps = {
  canvasState: CanvasState;
  setCanvasState: (newState: CanvasState) => void;
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onImageFileSelected: (file: File) => void;
};

export const Toolbar = ({
  canvasState,
  setCanvasState,
  undo,
  redo,
  canRedo,
  canUndo,
  onImageFileSelected,
}: ToolbarProps) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [shapesOpen, setShapesOpen] = useState(false);

  useEffect(() => {
    if (!shapesOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShapesOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    const handleToolDragStart = (
    e: React.DragEvent,
    layerType: LayerType,
    shapeKind?: ShapeKind,
  ) => {
    e.dataTransfer.setData(
      "application/x-miro-tool",
      JSON.stringify({ layerType, ...(shapeKind ? { shapeKind } : {}) }),
    );
    e.dataTransfer.effectAllowed = "copy";
  };

  return () => window.removeEventListener("keydown", onKeyDown);
  }, [shapesOpen]);

  const handleToolDragStart = (
    e: React.DragEvent,
    layerType: LayerType,
    shapeKind?: ShapeKind,
  ) => {
    e.dataTransfer.setData(
      "application/x-miro-tool",
      JSON.stringify({ layerType, ...(shapeKind ? { shapeKind } : {}) }),
    );
    e.dataTransfer.effectAllowed = "copy";
  };

  return (
    <div className="pointer-events-none absolute z-20 left-2 top-16 bottom-3 flex flex-col">
      <div className="pointer-events-auto my-auto flex flex-col gap-y-2">
        <div className="surface-floating rounded-2xl p-1 flex gap-y-0.5 flex-col items-center">
        <ToolButton
          label="Select (V)"
          icon={MousePointer2}
          onClick={() => setCanvasState({ mode: CanvasMode.None })}
          isActive={
            canvasState.mode === CanvasMode.None ||
            canvasState.mode === CanvasMode.Translating ||
            canvasState.mode === CanvasMode.SelectionNet ||
            canvasState.mode === CanvasMode.Pressing ||
            canvasState.mode === CanvasMode.Resizing ||
            canvasState.mode === CanvasMode.Panning
          }
        />

        <div
          draggable
          onDragStart={(e) => handleToolDragStart(e, LayerType.Text)}
        >
          <ToolButton
            label="Text (T)"
            icon={Type}
            onClick={() =>
              setCanvasState({
                mode: CanvasMode.Inserting,
                layerType: LayerType.Text,
              })
            }
            isActive={
              canvasState.mode === CanvasMode.Inserting &&
              canvasState.layerType === LayerType.Text
            }
          />
        </div>

        <div
          draggable
          onDragStart={(e) => handleToolDragStart(e, LayerType.Note)}
        >
          <ToolButton
            label="Sticky note (N)"
            icon={StickyNote}
            onClick={() =>
              setCanvasState({
                mode: CanvasMode.Inserting,
                layerType: LayerType.Note,
              })
            }
            isActive={
              canvasState.mode === CanvasMode.Inserting &&
              canvasState.layerType === LayerType.Note
            }
          />
        </div>

        <div
          draggable
          onDragStart={(e) => handleToolDragStart(e, LayerType.Rectangle)}
        >
          <ToolButton
            label="Rectangle (R)"
            icon={Square}
            onClick={() =>
              setCanvasState({
                mode: CanvasMode.Inserting,
                layerType: LayerType.Rectangle,
              })
            }
            isActive={
              canvasState.mode === CanvasMode.Inserting &&
              canvasState.layerType === LayerType.Rectangle
            }
          />
        </div>

        <div
          draggable
          onDragStart={(e) => handleToolDragStart(e, LayerType.Ellipse)}
        >
          <ToolButton
            label="Ellipse (O)"
            icon={Circle}
            onClick={() =>
              setCanvasState({
                mode: CanvasMode.Inserting,
                layerType: LayerType.Ellipse,
              })
            }
            isActive={
              canvasState.mode === CanvasMode.Inserting &&
              canvasState.layerType === LayerType.Ellipse
            }
          />
        </div>

        <div className="relative">
          <ToolButton
            label="Diagram Shapes (S)"
            icon={Shapes}
            onClick={() => setShapesOpen((prev) => !prev)}
            isActive={
              shapesOpen ||
              (canvasState.mode === CanvasMode.Inserting &&
                canvasState.layerType === LayerType.Shape)
            }
          />
          {shapesOpen && (
            <div className="absolute left-12 top-0 surface-floating rounded-2xl p-1.5 grid grid-cols-1 gap-1 w-48 z-30">
              <div className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Flowchart Shapes
              </div>
              {SHAPE_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const active =
                  canvasState.mode === CanvasMode.Inserting &&
                  canvasState.layerType === LayerType.Shape &&
                  canvasState.shapeKind === opt.kind;
                const handleToolDragStart = (
    e: React.DragEvent,
    layerType: LayerType,
    shapeKind?: ShapeKind,
  ) => {
    e.dataTransfer.setData(
      "application/x-miro-tool",
      JSON.stringify({ layerType, ...(shapeKind ? { shapeKind } : {}) }),
    );
    e.dataTransfer.effectAllowed = "copy";
  };

  return (
                  <button
                    key={opt.kind}
                    type="button"
                    draggable
                    onDragStart={(e) =>
                      handleToolDragStart(e, LayerType.Shape, opt.kind)
                    }
                    onClick={() => {
                      setCanvasState({
                        mode: CanvasMode.Inserting,
                        layerType: LayerType.Shape,
                        shapeKind: opt.kind,
                      });
                      setShapesOpen(false);
                    }}
                    className={`flex items-center gap-2 px-2 py-1.5 rounded-lg text-xs text-left transition-colors ${
                      active
                        ? "bg-primary/[0.12] text-primary dark:bg-primary/20 dark:text-[#409CFF] font-medium"
                        : "hover:bg-accent text-foreground"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{opt.label}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div
          draggable
          onDragStart={(e) => handleToolDragStart(e, LayerType.MindMapNode)}
        >
          <ToolButton
            label="Mind Map (M)"
            icon={GitFork}
            onClick={() =>
              setCanvasState({
                mode: CanvasMode.Inserting,
                layerType: LayerType.MindMapNode,
              })
            }
            isActive={
              canvasState.mode === CanvasMode.Inserting &&
              canvasState.layerType === LayerType.MindMapNode
            }
          />
        </div>

        <div
          draggable
          onDragStart={(e) => handleToolDragStart(e, LayerType.Arrow)}
        >
          <ToolButton
            label="Arrow (A)"
            icon={ArrowUpRight}
            onClick={() =>
              setCanvasState({
                mode: CanvasMode.Inserting,
                layerType: LayerType.Arrow,
              })
            }
            isActive={
              canvasState.mode === CanvasMode.Inserting &&
              canvasState.layerType === LayerType.Arrow
            }
          />
        </div>

        <div
          draggable
          onDragStart={(e) => handleToolDragStart(e, LayerType.Doc)}
        >
          <ToolButton
            label="Doc / Markdown + LaTeX (D)"
            icon={FileText}
            onClick={() =>
              setCanvasState({
                mode: CanvasMode.Inserting,
                layerType: LayerType.Doc,
              })
            }
            isActive={
              canvasState.mode === CanvasMode.Inserting &&
              canvasState.layerType === LayerType.Doc
            }
          />
        </div>

        <div
          draggable
          onDragStart={(e) => handleToolDragStart(e, LayerType.DataGrid)}
        >
          <ToolButton
            label="Table / Kanban / Timeline (G)"
            icon={Table2}
            onClick={() =>
              setCanvasState({
                mode: CanvasMode.Inserting,
                layerType: LayerType.DataGrid,
              })
            }
            isActive={
              canvasState.mode === CanvasMode.Inserting &&
              canvasState.layerType === LayerType.DataGrid
            }
          />
        </div>

        <div
          draggable
          onDragStart={(e) => handleToolDragStart(e, LayerType.Frame)}
        >
          <ToolButton
            label="Frame / Slide (F)"
            icon={Frame}
            onClick={() =>
              setCanvasState({
                mode: CanvasMode.Inserting,
                layerType: LayerType.Frame,
              })
            }
            isActive={
              canvasState.mode === CanvasMode.Inserting &&
              canvasState.layerType === LayerType.Frame
            }
          />
        </div>

        <ToolButton
          label="Pen (P)"
          icon={Pencil}
          onClick={() =>
            setCanvasState({
              mode: CanvasMode.Pencil,
            })
          }
          isActive={canvasState.mode === CanvasMode.Pencil}
        />

        <ToolButton
          label="Insert Image"
          icon={ImagePlus}
          onClick={() => fileInputRef.current?.click()}
        />
        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/svg+xml"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onImageFileSelected(file);
            e.target.value = "";
          }}
        />
      </div>

      <div className="surface-floating rounded-2xl p-1 flex gap-y-0.5 flex-col items-center">
        <ToolButton
          label="Undo (Ctrl+Z)"
          icon={Undo2}
          onClick={undo}
          isDisabled={!canUndo}
        />
        <ToolButton
          label="Redo (Ctrl+Shift+Z)"
          icon={Redo2}
          onClick={redo}
          isDisabled={!canRedo}
        />
      </div>
      </div>
    </div>
  );
};

export const ToolbarSkeleton = () => {
  const handleToolDragStart = (
    e: React.DragEvent,
    layerType: LayerType,
    shapeKind?: ShapeKind,
  ) => {
    e.dataTransfer.setData(
      "application/x-miro-tool",
      JSON.stringify({ layerType, ...(shapeKind ? { shapeKind } : {}) }),
    );
    e.dataTransfer.effectAllowed = "copy";
  };

  return (
    <div
      className="pointer-events-none absolute top-16 bottom-3 left-2 flex flex-col justify-center"
      aria-hidden
    >
      <div className="surface-floating rounded-2xl h-[440px] w-[46px]" />
    </div>
  );
};
