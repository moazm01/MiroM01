"use client";

import { nanoid } from "nanoid";
import { useSearchParams } from "next/navigation";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { useDeleteLayers } from "@/hooks/use-delete-layers";
import { useDisableScrollBounce } from "@/hooks/use-disable-scroll-bounce";
import {
  computeAlignmentPatches,
  computeDistributionPatches,
  computeSnapTranslation,
  expandSelectionByGroups,
  isLayerInViewport,
} from "@/lib/canvas-arrange.mjs";
import {
  fetchBoard,
  previewBoardDslPatch,
  uploadLocalImageAsset,
} from "@/lib/local-api";
import { useBoardMeta, useReplaceBoardState } from "@/lib/local-realtime";
import { isMermaidText, mermaidToMiroDsl } from "@/lib/mermaid-converter.mjs";
import {
  colorToCSS,
  computeBoundArrowBox,
  connectionIdToColor,
  findIntersectingLayersWithRectangle,
  findSnapTarget,
  penPointsToPathLayer,
  pointerEventToCanvasPoint,
  resizeBounds,
} from "@/lib/utils";
import {
  LiveObject,
  useCanRedo,
  useCanUndo,
  useHistory,
  useMutation,
  useOthersMapped,
  useSelf,
  useStorage,
} from "@/liveblocks.config";
import { useLocalWorkspace } from "@/providers/local-workspace-provider";
import {
  type ArrowLayer,
  CanvasMode,
  type CanvasState,
  type Color,
  type FrameLayer,
  type InsertableLayerType,
  type Layer,
  LayerType,
  type MindMapNodeLayer,
  type Point,
  type ShapeKind,
  Side,
  type XYWH,
} from "@/types/canvas";

import { BOARD_THEMES, BoardBackground } from "./board-background";
import {
  type AlignDirection,
  CanvasContextMenu,
  type ContextMenuTargetMode,
} from "./context-menu";
import { CursorsPresence } from "./cursors-presence";
import { DocDrawer } from "./doc-drawer";
import {
  exportBoardAsMarkdown,
  exportBoardAsPng,
  exportBoardAsSvg,
  exportSlidesAsPdf,
} from "./export-utils";
import { Info } from "./info";
import { LayerPreview } from "./layer-preview";
import { Participants } from "./participants";
import { Path } from "./path";
import { PresentationMode } from "./presentation-mode";
import { SelectionBox } from "./selection-box";
import { SelectionTools } from "./selection-tools";
import { ShortcutsModal } from "./shortcuts-modal";
import { type SnapGuide, SnapGuides } from "./snap-guides";
import { Toolbar } from "./toolbar";
import { ZoomHud } from "./zoom-hud";

const MAX_LAYERS = 2000;
const MULTISELECTION_THRESHOLD = 5;

const DEFAULT_NOTE_COLOR: Color = { r: 255, g: 249, b: 177 };
const DEFAULT_FRAME_COLOR: Color = { r: 59, g: 130, b: 246 };
const DEFAULT_MINDMAP_COLOR: Color = { r: 124, g: 58, b: 237 };

function syncBoundArrowsInMap(
  liveLayers: {
    get: (id: string) => LiveObject<Layer> | undefined;
    toJSON: () => Record<string, Record<string, unknown>>;
  },
  movedIds: Set<string>,
) {
  if (movedIds.size === 0) return;
  const snapshot = liveLayers.toJSON() as Record<string, Layer>;
  for (const [id, candidate] of Object.entries(snapshot)) {
    if (candidate.type !== LayerType.Arrow) continue;
    const arrow = candidate as ArrowLayer;
    if (!arrow.startBindingId && !arrow.endBindingId) continue;
    const startMoved = arrow.startBindingId && movedIds.has(arrow.startBindingId);
    const endMoved = arrow.endBindingId && movedIds.has(arrow.endBindingId);
    if (!startMoved && !endMoved) continue;

    const startLayer = arrow.startBindingId ? snapshot[arrow.startBindingId] : null;
    const endLayer = arrow.endBindingId ? snapshot[arrow.endBindingId] : null;
    if (!startLayer || !endLayer) continue;

    const box = computeBoundArrowBox(startLayer, endLayer);
    const liveArrow = liveLayers.get(id);
    if (liveArrow) {
      liveArrow.update(box as Partial<Layer>);
    }
  }
}

type CanvasProps = {
  boardId: string;
};

function getDefaultLayerDimensions(type: InsertableLayerType): {
  width: number;
  height: number;
} {
  switch (type) {
    case LayerType.Note:
      return { width: 200, height: 200 };
    case LayerType.Text:
      return { width: 240, height: 56 };
    case LayerType.Rectangle:
      return { width: 180, height: 120 };
    case LayerType.Ellipse:
      return { width: 140, height: 140 };
    case LayerType.Arrow:
      return { width: 160, height: 60 };
    case LayerType.Frame:
      return { width: 800, height: 500 };
    case LayerType.Shape:
      return { width: 180, height: 100 };
    case LayerType.MindMapNode:
      return { width: 190, height: 56 };
    case LayerType.Doc:
      return { width: 360, height: 280 };
    case LayerType.DataGrid:
      return { width: 660, height: 340 };
  }
}

export const Canvas = ({ boardId }: CanvasProps) => {
  const layerIds = useStorage((root) => root.layerIds);
  const layers = useStorage((root) => root.layers);
  const {
    camera,
    boardTheme,
    boardPattern,
    setCamera,
    setBoardAppearance,
  } = useBoardMeta();

  const { session, setLastRoute } = useLocalWorkspace();
  const wheelMode = session?.wheelMode || "zoom";

  const pencilDraft = useSelf((me) => me.presence.pencilDraft);
  const selection = useSelf((me) => me.presence.selection);

  const [canvasState, setCanvasState] = useState<CanvasState>({
    mode: CanvasMode.None,
  });
  const [editingLayerId, setEditingLayerId] = useState<string | null>(null);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [isSpaceHeld, setIsSpaceHeld] = useState(false);
  const [boardTitle, setBoardTitle] = useState("board");
  const [presenting, setPresenting] = useState(false);
  const [slideIndex, setSlideIndex] = useState(0);
  const [snapPreview, setSnapPreview] = useState<{
    point: Point;
    layerId: string;
  } | null>(null);
  const [activeSnapGuides, setActiveSnapGuides] = useState<SnapGuide[]>([]);
  const [viewportSize, setViewportSize] = useState<{
    width: number;
    height: number;
  }>({ width: 1440, height: 900 });
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    worldPoint: Point;
    mode: ContextMenuTargetMode;
  } | null>(null);
  const [lastUsedColor, setLastUsedColor] = useState<Color>({
    r: 39,
    g: 142,
    b: 237,
  });

  const svgRef = useRef<SVGSVGElement>(null);
  const cameraRef = useRef(camera);
  cameraRef.current = camera;
  const cameraAnimRef = useRef<number | null>(null);
  const clipboardRef = useRef<Layer[]>([]);
  const pasteOffsetRef = useRef(0);
  const arrowStartBindingRef = useRef<string | null>(null);
  const focusedLayerRef = useRef<string | null>(null);
  const dragStartRef = useRef<{
    origin: Point;
    initialPositions: Record<string, { x: number; y: number }>;
  } | null>(null);
  const searchParams = useSearchParams();
  const focusLayerId = searchParams.get("focusLayer");

  useDisableScrollBounce();
  const history = useHistory();
  const replaceBoardState = useReplaceBoardState();
  const canUndo = useCanUndo();
  const canRedo = useCanRedo();
  const deleteLayers = useDeleteLayers();

  // Save session continuity route + fetch title for exports
  useEffect(() => {
    setLastRoute(`/board/${boardId}`);
    fetchBoard(boardId).then((b) => {
      if (b?.title) setBoardTitle(b.title);
    });
  }, [boardId, setLastRoute]);

  useEffect(() => {
    const updateSize = () => {
      setViewportSize({
        width: window.innerWidth,
        height: window.innerHeight,
      });
    };
    updateSize();
    window.addEventListener("resize", updateSize);
    return () => window.removeEventListener("resize", updateSize);
  }, []);

  const frames = useMemo(() => {
    const out: { id: string; layer: FrameLayer; idx: number }[] = [];
    layerIds.forEach((id, idx) => {
      const l = layers[id];
      if (l && l.type === LayerType.Frame) {
        out.push({ id, layer: l, idx });
      }
    });
    out.sort((a, b) => (a.layer.slideOrder ?? a.idx) - (b.layer.slideOrder ?? b.idx));
    return out.map(({ id, layer }) => ({ id, layer }));
  }, [layerIds, layers]);

  const moveFrameOrder = useMutation(
    ({ storage }, frameId: string, delta: -1 | 1) => {
      const liveLayers = storage.get("layers");
      const currentIdx = frames.findIndex((f) => f.id === frameId);
      const nextIdx = currentIdx + delta;
      if (currentIdx === -1 || nextIdx < 0 || nextIdx >= frames.length) return;
      const reordered = [...frames];
      const [item] = reordered.splice(currentIdx, 1);
      reordered.splice(nextIdx, 0, item);
      reordered.forEach((f, idx) => {
        const obj = liveLayers.get(f.id) as unknown as
          | LiveObject<FrameLayer>
          | undefined;
        obj?.set("slideOrder", idx + 1);
      });
    },
    [frames],
  );

  const getSvgRect = useCallback(() => {
    return svgRef.current?.getBoundingClientRect() ?? null;
  }, []);

  const cancelCameraAnimation = useCallback(() => {
    if (cameraAnimRef.current !== null) {
      cancelAnimationFrame(cameraAnimRef.current);
      cameraAnimRef.current = null;
    }
  }, []);

  useEffect(() => cancelCameraAnimation, [cancelCameraAnimation]);

  const animateCameraTo = useCallback(
    (target: { x: number; y: number; zoom: number }, durationMs = 280) => {
      cancelCameraAnimation();
      const reduceMotion =
        typeof window !== "undefined" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (reduceMotion || durationMs <= 0) {
        setCamera(target);
        return;
      }
      const start = { ...cameraRef.current };
      const startTime = performance.now();
      const step = (now: number) => {
        const t = Math.min(1, (now - startTime) / durationMs);
        const eased = 1 - Math.pow(1 - t, 3);
        setCamera({
          x: start.x + (target.x - start.x) * eased,
          y: start.y + (target.y - start.y) * eased,
          zoom: start.zoom + (target.zoom - start.zoom) * eased,
        });
        if (t < 1) {
          cameraAnimRef.current = requestAnimationFrame(step);
        } else {
          cameraAnimRef.current = null;
        }
      };
      cameraAnimRef.current = requestAnimationFrame(step);
    },
    [cancelCameraAnimation, setCamera],
  );

  const zoomAt = useCallback(
    (nextZoom: number, screenX: number, screenY: number) => {
      setCamera((prev) => {
        const clamped = Math.max(0.15, Math.min(4, nextZoom));
        const ratio = clamped / (prev.zoom || 1);
        return {
          zoom: clamped,
          x: screenX - (screenX - prev.x) * ratio,
          y: screenY - (screenY - prev.y) * ratio,
        };
      });
    },
    [setCamera],
  );

  const zoomCenter = useCallback(
    (factor: number) => {
      const rect = getSvgRect();
      const cx = rect ? rect.width / 2 : window.innerWidth / 2;
      const cy = rect ? rect.height / 2 : window.innerHeight / 2;
      zoomAt((camera.zoom || 1) * factor, cx, cy);
    },
    [camera.zoom, getSvgRect, zoomAt],
  );

  const resetZoom = useCallback(() => {
    const rect = getSvgRect();
    const cx = rect ? rect.width / 2 : window.innerWidth / 2;
    const cy = rect ? rect.height / 2 : window.innerHeight / 2;
    const cur = cameraRef.current;
    const ratio = 1 / (cur.zoom || 1);
    animateCameraTo({
      zoom: 1,
      x: cx - (cx - cur.x) * ratio,
      y: cy - (cy - cur.y) * ratio,
    });
  }, [animateCameraTo, getSvgRect]);

  const fitBounds = useCallback(
    (bounds: XYWH) => {
      const rect = getSvgRect();
      const vw = rect ? rect.width : window.innerWidth;
      const vh = rect ? rect.height : window.innerHeight;
      const pad = 120;
      const scaleX = (vw - pad * 2) / Math.max(1, bounds.width);
      const scaleY = (vh - pad * 2) / Math.max(1, bounds.height);
      const zoom = Math.max(0.15, Math.min(2, Math.min(scaleX, scaleY)));
      const x = vw / 2 - (bounds.x + bounds.width / 2) * zoom;
      const y = vh / 2 - (bounds.y + bounds.height / 2) * zoom;
      animateCameraTo({ x, y, zoom });
    },
    [animateCameraTo, getSvgRect],
  );

  const fitToContent = useCallback(() => {
    const all = Object.values(layers);
    if (all.length === 0) {
      setCamera({ x: 0, y: 0, zoom: 1 });
      return;
    }
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const l of all) {
      minX = Math.min(minX, l.x);
      minY = Math.min(minY, l.y);
      maxX = Math.max(maxX, l.x + l.width);
      maxY = Math.max(maxY, l.y + l.height);
    }
    fitBounds({
      x: minX,
      y: minY,
      width: Math.max(100, maxX - minX),
      height: Math.max(100, maxY - minY),
    });
  }, [fitBounds, layers, setCamera]);

  const selectSingleLayer = useMutation(({ setMyPresence }, layerId: string) => {
    setMyPresence({ selection: [layerId] });
  }, []);

  // Jump-to-layer when navigated from Ctrl+K FTS5 Global Search
  useEffect(() => {
    if (!focusLayerId) return;
    if (focusedLayerRef.current === focusLayerId) return;
    const target = layers[focusLayerId];
    if (!target) return;
    focusedLayerRef.current = focusLayerId;
    fitBounds({
      x: target.x,
      y: target.y,
      width: Math.max(120, target.width),
      height: Math.max(100, target.height),
    });
    selectSingleLayer(focusLayerId);
  }, [fitBounds, focusLayerId, layers, selectSingleLayer]);

  const insertLayer = useMutation(
    (
      { storage, setMyPresence },
      layerType: InsertableLayerType,
      bounds: XYWH,
      options?: {
        flipX?: boolean;
        flipY?: boolean;
        shapeKind?: ShapeKind;
        startBindingId?: string;
        endBindingId?: string;
        noteVariant?: "sticky" | "card";
        accentStyle?: "fill" | "top-strip";
      },
    ) => {
      const liveLayers = storage.get("layers");
      if (liveLayers.size >= MAX_LAYERS) {
        toast.error(`Layer limit (${MAX_LAYERS}) reached.`);
        return null;
      }

      const liveLayerIds = storage.get("layerIds");
      const layerId = nanoid();
      const themeInfo = BOARD_THEMES[boardTheme] || BOARD_THEMES.classic;

      const fill: Color =
        layerType === LayerType.Note
          ? options?.noteVariant === "card"
            ? { r: 59, g: 130, b: 246 }
            : DEFAULT_NOTE_COLOR
          : layerType === LayerType.Frame
            ? DEFAULT_FRAME_COLOR
            : layerType === LayerType.MindMapNode
              ? DEFAULT_MINDMAP_COLOR
              : layerType === LayerType.Text || layerType === LayerType.Arrow
                ? themeInfo.defaultStroke
                : lastUsedColor;

      const base: Layer =
        layerType === LayerType.Arrow
          ? {
              type: LayerType.Arrow,
              x: bounds.x,
              y: bounds.y,
              width: bounds.width,
              height: bounds.height,
              fill,
              flipX: options?.flipX ?? false,
              flipY: options?.flipY ?? false,
              arrowStyle: "straight",
              endHead: true,
              startHead: false,
              strokeWidth: 3,
              ...(options?.startBindingId
                ? { startBindingId: options.startBindingId }
                : {}),
              ...(options?.endBindingId
                ? { endBindingId: options.endBindingId }
                : {}),
            }
          : layerType === LayerType.Frame
            ? {
                type: LayerType.Frame,
                x: bounds.x,
                y: bounds.y,
                width: bounds.width,
                height: bounds.height,
                fill,
                value: `Frame ${frames.length + 1}`,
              }
            : layerType === LayerType.Shape
              ? {
                  type: LayerType.Shape,
                  shapeKind: options?.shapeKind || "roundedRect",
                  borderStyle: "solid",
                  x: bounds.x,
                  y: bounds.y,
                  width: bounds.width,
                  height: bounds.height,
                  fill,
                  value: "",
                }
              : layerType === LayerType.MindMapNode
                ? {
                    type: LayerType.MindMapNode,
                    rootId: layerId,
                    x: bounds.x,
                    y: bounds.y,
                    width: bounds.width,
                    height: bounds.height,
                    fill,
                    value: "Central Topic",
                  }
                : layerType === LayerType.Doc
                  ? {
                      type: LayerType.Doc,
                      title: "Untitled Doc",
                      markdown: "",
                      previewMode: "card",
                      x: bounds.x,
                      y: bounds.y,
                      width: bounds.width,
                      height: bounds.height,
                      fill: { r: 255, g: 255, b: 255 },
                    }
                  : layerType === LayerType.DataGrid
                    ? {
                        type: LayerType.DataGrid,
                        title: "Project Tracker",
                        activeView: "table",
                        columns: [
                          { id: "task", name: "Task", type: "text" },
                          {
                            id: "status",
                            name: "Status",
                            type: "select",
                            options: ["Todo", "Doing", "Done"],
                          },
                          {
                            id: "priority",
                            name: "Priority",
                            type: "priority",
                            options: ["High", "Medium", "Low"],
                          },
                          { id: "due", name: "Due", type: "date" },
                        ],
                        rows: [
                          {
                            id: nanoid(6),
                            cells: {
                              task: "Outline goals",
                              status: "Doing",
                              priority: "High",
                              due: new Date().toISOString().slice(0, 10),
                            },
                          },
                          {
                            id: nanoid(6),
                            cells: {
                              task: "Review draft",
                              status: "Todo",
                              priority: "Medium",
                              due: "",
                            },
                          },
                        ],
                        groupByColumnId: "status",
                        dateColumnId: "due",
                        x: bounds.x,
                        y: bounds.y,
                        width: bounds.width,
                        height: bounds.height,
                        fill: { r: 255, g: 255, b: 255 },
                      }
                    : layerType === LayerType.Note
                      ? {
                          type: LayerType.Note,
                          x: bounds.x,
                          y: bounds.y,
                          height: bounds.height,
                          width: bounds.width,
                          fill,
                          ...(options?.noteVariant
                            ? { variant: options.noteVariant }
                            : {}),
                          ...(options?.accentStyle
                            ? { accentStyle: options.accentStyle }
                            : options?.noteVariant === "card"
                              ? { accentStyle: "top-strip" }
                              : {}),
                        }
                      : {
                          type: layerType,
                          x: bounds.x,
                          y: bounds.y,
                          height: bounds.height,
                          width: bounds.width,
                          fill,
                        };

      const layer = new LiveObject(base);

      if (layerType === LayerType.Frame) {
        // Put frames behind foreground items cleanly by pushing then moving to back of non-frames
        liveLayerIds.push(layerId);
        const arr = liveLayerIds.toJSON();
        const firstNonFrameIdx = arr.findIndex((id) => {
          if (id === layerId) return false;
          const existing = liveLayers.get(id);
          return existing && existing.get("type") !== LayerType.Frame;
        });
        if (firstNonFrameIdx !== -1) {
          liveLayerIds.move(arr.length - 1, firstNonFrameIdx);
        }
      } else {
        liveLayerIds.push(layerId);
      }

      liveLayers.set(layerId, layer);
      setMyPresence({ selection: [layerId] }, { addToHistory: true });
      setCanvasState({ mode: CanvasMode.None });
      return layerId;
    },
    [boardTheme, frames.length, lastUsedColor],
  );

  const insertImageAt = useMutation(
    (
      { storage, setMyPresence },
      src: string,
      x: number,
      y: number,
      width: number,
      height: number,
    ) => {
      const liveLayers = storage.get("layers");
      if (liveLayers.size >= MAX_LAYERS) return;
      const liveLayerIds = storage.get("layerIds");
      const layerId = nanoid();
      const layer = new LiveObject({
        type: LayerType.Image,
        x,
        y,
        width,
        height,
        fill: { r: 255, g: 255, b: 255 },
        src,
      } as Layer);
      liveLayerIds.push(layerId);
      liveLayers.set(layerId, layer);
      setMyPresence({ selection: [layerId] }, { addToHistory: true });
      setCanvasState({ mode: CanvasMode.None });
    },
    [],
  );

  const handleUploadImageFile = useCallback(
    async (file: File, dropClientPoint?: Point) => {
      if (!file.type.startsWith("image/")) {
        toast.error("Please choose an image file (PNG, JPEG, WebP, SVG).");
        return;
      }
      if (file.size > 5.5 * 1024 * 1024) {
        toast.error("Image must be smaller than 5.5 MB.");
        return;
      }
      try {
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = () => reject(new Error("Failed to read file"));
          reader.readAsDataURL(file);
        });

        const dims = await new Promise<{ w: number; h: number }>((resolve) => {
          const img = new window.Image();
          img.onload = () =>
            resolve({
              w: img.naturalWidth || 320,
              h: img.naturalHeight || 240,
            });
          img.onerror = () => resolve({ w: 320, h: 240 });
          img.src = dataUrl;
        });

        const url = await uploadLocalImageAsset(dataUrl);
        const maxDim = 420;
        const scale = Math.min(1, maxDim / Math.max(dims.w, dims.h));
        const width = Math.max(60, Math.round(dims.w * scale));
        const height = Math.max(60, Math.round(dims.h * scale));

        const rect = getSvgRect();
        const clientPt = dropClientPoint || {
          x: rect ? rect.left + rect.width / 2 : window.innerWidth / 2,
          y: rect ? rect.top + rect.height / 2 : window.innerHeight / 2,
        };
        const canvasPt = pointerEventToCanvasPoint(
          { clientX: clientPt.x, clientY: clientPt.y },
          camera,
          rect,
        );
        insertImageAt(
          url,
          Math.round(canvasPt.x - width / 2),
          Math.round(canvasPt.y - height / 2),
          width,
          height,
        );
        toast.success("Image added to board.");
      } catch (err) {
        toast.error(
          err instanceof Error ? err.message : "Failed to upload image.",
        );
      }
    },
    [camera, getSvgRect, insertImageAt],
  );

  const duplicateSelection = useMutation(
    ({ storage, self, setMyPresence }) => {
      if (self.presence.selection.length === 0) return;
      const liveLayers = storage.get("layers");
      const liveLayerIds = storage.get("layerIds");
      const newIds: string[] = [];

      for (const id of self.presence.selection) {
        if (liveLayers.size >= MAX_LAYERS) break;
        const orig = liveLayers.get(id);
        if (!orig) continue;
        const cloned = orig.toObject() as Layer;
        const nextId = nanoid();
        liveLayers.set(
          nextId,
          new LiveObject({
            ...cloned,
            locked: false,
            x: cloned.x + 28,
            y: cloned.y + 28,
          } as Layer),
        );
        liveLayerIds.push(nextId);
        newIds.push(nextId);
      }

      if (newIds.length > 0) {
        setMyPresence({ selection: newIds }, { addToHistory: true });
      }
    },
    [],
  );

  const pasteLayers = useMutation(
    ({ storage, setMyPresence }, items: Layer[], offset: number) => {
      if (items.length === 0) return;
      const liveLayers = storage.get("layers");
      const liveLayerIds = storage.get("layerIds");
      const newIds: string[] = [];

      for (const item of items) {
        if (liveLayers.size >= MAX_LAYERS) break;
        const nextId = nanoid();
        liveLayers.set(
          nextId,
          new LiveObject({
            ...item,
            locked: false,
            x: item.x + offset,
            y: item.y + offset,
          } as Layer),
        );
        liveLayerIds.push(nextId);
        newIds.push(nextId);
      }

      if (newIds.length > 0) {
        setMyPresence({ selection: newIds }, { addToHistory: true });
      }
    },
    [],
  );

  const mindMapGraph = useMemo(() => {
    const childrenByParent = new Map<string, string[]>();
    const nodeIds: string[] = [];

    for (const id of layerIds) {
      const l = layers[id];
      if (!l || l.type !== LayerType.MindMapNode) continue;
      nodeIds.push(id);
      if (l.parentId) {
        const list = childrenByParent.get(l.parentId) || [];
        list.push(id);
        childrenByParent.set(l.parentId, list);
      }
    }

    const hiddenIds = new Set<string>();
    const hiddenDescendantCount = new Map<string, number>();

    const countDescendants = (id: string): number => {
      const kids = childrenByParent.get(id) || [];
      let total = kids.length;
      for (const k of kids) total += countDescendants(k);
      return total;
    };

    const markCollapsed = (id: string, hide: boolean) => {
      const l = layers[id] as MindMapNodeLayer | undefined;
      if (!l) return;
      if (hide) hiddenIds.add(id);
      const isCollapsed = Boolean(l.collapsed);
      if (isCollapsed) {
        hiddenDescendantCount.set(id, countDescendants(id));
      }
      const kids = childrenByParent.get(id) || [];
      for (const k of kids) {
        markCollapsed(k, hide || isCollapsed);
      }
    };

    for (const id of nodeIds) {
      const l = layers[id] as MindMapNodeLayer;
      if (!l.parentId) markCollapsed(id, false);
    }

    const branchEdges: {
      id: string;
      parent: MindMapNodeLayer;
      child: MindMapNodeLayer;
    }[] = [];
    for (const id of nodeIds) {
      if (hiddenIds.has(id)) continue;
      const child = layers[id] as MindMapNodeLayer;
      if (!child.parentId || hiddenIds.has(child.parentId)) continue;
      const parent = layers[child.parentId] as MindMapNodeLayer | undefined;
      if (parent && parent.type === LayerType.MindMapNode) {
        branchEdges.push({ id, parent, child });
      }
    }

    return { childrenByParent, hiddenIds, hiddenDescendantCount, branchEdges };
  }, [layerIds, layers]);

  const addMindMapChild = useMutation(
    ({ storage, setMyPresence }, parentId: string) => {
      const liveLayers = storage.get("layers");
      const liveLayerIds = storage.get("layerIds");
      const parentObj = liveLayers.get(parentId);
      if (!parentObj) return;
      const parent = parentObj.toObject() as MindMapNodeLayer;
      if (parent.type !== LayerType.MindMapNode) return;

      // Expand parent if collapsed
      if (parent.collapsed) {
        (parentObj as unknown as LiveObject<MindMapNodeLayer>).set(
          "collapsed",
          false,
        );
      }

      const snapshot = liveLayers.toJSON() as Record<string, Layer>;
      const existingKids = Object.values(snapshot).filter(
        (l): l is MindMapNodeLayer =>
          l.type === LayerType.MindMapNode && l.parentId === parentId,
      );

      const childId = nanoid();
      const offsetX = parent.side === "left" ? -250 : 250;
      const nextY =
        existingKids.length === 0
          ? parent.y
          : Math.max(...existingKids.map((k) => k.y + k.height)) + 24;

      const BRANCH_COLORS: Color[] = [
        { r: 37, g: 99, b: 235 },
        { r: 5, g: 150, b: 105 },
        { r: 217, g: 119, b: 6 },
        { r: 219, g: 39, b: 119 },
        { r: 124, g: 58, b: 237 },
      ];
      const color = parent.parentId
        ? parent.fill
        : BRANCH_COLORS[existingKids.length % BRANCH_COLORS.length];

      const childLayer: MindMapNodeLayer = {
        type: LayerType.MindMapNode,
        rootId: parent.rootId || parentId,
        parentId,
        x: parent.x + offsetX,
        y: nextY,
        width: 180,
        height: 48,
        fill: color,
        value: "",
        ...(parent.side ? { side: parent.side } : {}),
      };

      liveLayers.set(childId, new LiveObject(childLayer as Layer));
      liveLayerIds.push(childId);
      setMyPresence({ selection: [childId] }, { addToHistory: true });
      setEditingLayerId(childId);
    },
    [],
  );

  const addMindMapSibling = useMutation(
    ({ storage }, nodeId: string) => {
      const node = storage.get("layers").get(nodeId)?.toObject() as
        | MindMapNodeLayer
        | undefined;
      if (!node || node.type !== LayerType.MindMapNode) return;
      if (node.parentId) {
        addMindMapChild(node.parentId);
      } else {
        addMindMapChild(nodeId);
      }
    },
    [addMindMapChild],
  );

  const toggleMindMapCollapse = useMutation(({ storage }, nodeId: string) => {
    const node = storage.get("layers").get(nodeId);
    if (!node || node.get("type") !== LayerType.MindMapNode) return;
    const prev = Boolean((node.toObject() as MindMapNodeLayer).collapsed);
    (node as unknown as { set: (k: string, v: boolean) => void }).set(
      "collapsed",
      !prev,
    );
  }, []);

  const rebalanceMindMap = useMutation(({ storage }, anyNodeId: string) => {
    const liveLayers = storage.get("layers");
    const snapshot = liveLayers.toJSON() as Record<string, Layer>;
    const startNode = snapshot[anyNodeId] as MindMapNodeLayer | undefined;
    if (!startNode || startNode.type !== LayerType.MindMapNode) return;

    const targetRootId = startNode.rootId || anyNodeId;
    const allMmIds = Object.keys(snapshot).filter((id) => {
      const l = snapshot[id] as MindMapNodeLayer;
      return (
        l.type === LayerType.MindMapNode &&
        (l.rootId === targetRootId || id === targetRootId)
      );
    });
    const rootId =
      allMmIds.find((id) => !(snapshot[id] as MindMapNodeLayer).parentId) ||
      targetRootId;
    const rootLayer = snapshot[rootId] as MindMapNodeLayer | undefined;
    if (!rootLayer) return;

    const kidsMap = new Map<string, string[]>();
    for (const id of allMmIds) {
      const l = snapshot[id] as MindMapNodeLayer;
      if (l.parentId) {
        const arr = kidsMap.get(l.parentId) || [];
        arr.push(id);
        kidsMap.set(l.parentId, arr);
      }
    }

    const rowGap = 24;
    const colGap = 76;

    const measureSubtree = (id: string): number => {
      const l = snapshot[id] as MindMapNodeLayer;
      const kids = l.collapsed ? [] : kidsMap.get(id) || [];
      if (kids.length === 0) return l.height || 48;
      let sum = 0;
      kids.forEach((k, i) => {
        sum += measureSubtree(k);
        if (i > 0) sum += rowGap;
      });
      return Math.max(l.height || 48, sum);
    };

    const placeSubtree = (id: string, x: number, topY: number) => {
      const l = snapshot[id] as MindMapNodeLayer;
      const subtreeH = measureSubtree(id);
      const nodeH = l.height || 48;
      const nodeY = Math.round(topY + (subtreeH - nodeH) / 2);
      liveLayers.get(id)?.update({ x: Math.round(x), y: nodeY });

      const kids = l.collapsed ? [] : kidsMap.get(id) || [];
      let curY = topY;
      const childX = x + (l.width || 180) + colGap;
      for (const k of kids) {
        const kh = measureSubtree(k);
        placeSubtree(k, childX, curY);
        curY += kh + rowGap;
      }
    };

    const rootHeight = measureSubtree(rootId);
    const rootTopY = rootLayer.y - (rootHeight - (rootLayer.height || 56)) / 2;
    placeSubtree(rootId, rootLayer.x, rootTopY);
    toast.success("Mind map tree rebalanced.");
  }, []);

  const mergeSelectedNotesToDoc = useMutation(
    ({ storage, self, setMyPresence }) => {
      const liveLayers = storage.get("layers");
      const liveLayerIds = storage.get("layerIds");
      const notes: { x: number; y: number; width: number; value: string }[] = [];
      let maxRight = 0;
      let minTop = Infinity;

      for (const id of self.presence.selection) {
        const l = liveLayers.get(id)?.toObject();
        if (!l || l.type !== LayerType.Note) continue;
        notes.push({
          x: l.x,
          y: l.y,
          width: l.width,
          value: (l.value || "").trim(),
        });
        maxRight = Math.max(maxRight, l.x + l.width);
        minTop = Math.min(minTop, l.y);
      }

      if (notes.length < 2) return;
      notes.sort((a, b) => (Math.abs(a.y - b.y) > 40 ? a.y - b.y : a.x - b.x));

      const sections = notes
        .map((n, idx) => `### Note ${idx + 1}\n${n.value || "_(empty)_"}`)
        .join("\n\n");

      const docId = nanoid();
      liveLayers.set(
        docId,
        new LiveObject({
          type: LayerType.Doc,
          title: `Synthesized Notes (${notes.length})`,
          markdown: sections,
          previewMode: "card",
          x: Math.round(maxRight + 48),
          y: Math.round(Number.isFinite(minTop) ? minTop : 100),
          width: 380,
          height: 320,
          fill: { r: 255, g: 255, b: 255 },
        } as Layer),
      );
      liveLayerIds.push(docId);
      setMyPresence({ selection: [docId] }, { addToHistory: true });
      setEditingLayerId(docId);
      toast.success(`Merged ${notes.length} notes into a Doc.`);
    },
    [],
  );

  const convertSelectedNotesToDoc = useMutation(
    ({ storage, self, setMyPresence }) => {
      const liveLayers = storage.get("layers");
      const liveLayerIds = storage.get("layerIds");
      const noteIds: string[] = [];
      for (const id of self.presence.selection) {
        const l = liveLayers.get(id)?.toObject();
        if (l && l.type === LayerType.Note) noteIds.push(id);
      }
      if (noteIds.length === 0) return;
      if (noteIds.length >= 2) {
        mergeSelectedNotesToDoc();
        return;
      }
      const noteId = noteIds[0];
      const note = liveLayers.get(noteId)?.toObject();
      if (!note || note.locked) return;
      const raw = (note.value || "").trim();
      const firstLine = raw.split("\n")[0]?.replace(/^#+\s*/, "").trim();
      const docId = nanoid();
      liveLayers.set(
        docId,
        new LiveObject({
          type: LayerType.Doc,
          title: firstLine ? firstLine.slice(0, 48) : "Converted Note",
          markdown: raw,
          previewMode: "card",
          x: note.x,
          y: note.y,
          width: Math.max(360, note.width),
          height: Math.max(260, note.height),
          fill: { r: 255, g: 255, b: 255 },
        } as Layer),
      );
      const idx = liveLayerIds.toJSON().indexOf(noteId);
      if (idx !== -1) liveLayerIds.delete(idx);
      liveLayers.delete(noteId);
      liveLayerIds.push(docId);
      setMyPresence({ selection: [docId] }, { addToHistory: true });
      setEditingLayerId(docId);
      toast.success("Converted note to Doc.");
    },
    [mergeSelectedNotesToDoc],
  );

  const toggleNoteVariant = useMutation(({ storage, self }) => {
    const liveLayers = storage.get("layers");
    const noteIds = self.presence.selection.filter((id) => {
      const l = liveLayers.get(id);
      return l && l.get("type") === LayerType.Note && !l.get("locked");
    });
    if (noteIds.length === 0) return;
    const allCard = noteIds.every(
      (id) => (liveLayers.get(id)?.toObject() as { variant?: string })?.variant === "card",
    );
    const nextVariant = allCard ? "sticky" : "card";
    for (const id of noteIds) {
      const live = liveLayers.get(id) as unknown as
        | { update: (patch: Record<string, unknown>) => void }
        | undefined;
      if (!live) continue;
      if (nextVariant === "card") {
        live.update({
          variant: "card",
          accentStyle: "top-strip",
          fill: { r: 59, g: 130, b: 246 },
        });
      } else {
        live.update({
          variant: "sticky",
          fill: DEFAULT_NOTE_COLOR,
        });
      }
    }
  }, []);

  const alignSelection = useMutation(
    ({ storage, self }, direction: AlignDirection) => {
      const liveLayers = storage.get("layers");
      const snapshot = liveLayers.toJSON() as Record<string, Layer>;
      const patches = computeAlignmentPatches(
        snapshot,
        self.presence.selection,
        direction,
      );
      const moved = new Set<string>();
      for (const [id, patch] of Object.entries(patches)) {
        const layer = liveLayers.get(id);
        if (layer) {
          layer.update(patch);
          moved.add(id);
        }
      }
      syncBoundArrowsInMap(liveLayers, moved);
    },
    [],
  );

  const distributeSelection = useMutation(
    ({ storage, self }, axis: "horizontal" | "vertical") => {
      const liveLayers = storage.get("layers");
      const snapshot = liveLayers.toJSON() as Record<string, Layer>;
      const patches = computeDistributionPatches(
        snapshot,
        self.presence.selection,
        axis,
      );
      const moved = new Set<string>();
      for (const [id, patch] of Object.entries(patches)) {
        const layer = liveLayers.get(id);
        if (layer) {
          layer.update(patch);
          moved.add(id);
        }
      }
      syncBoundArrowsInMap(liveLayers, moved);
    },
    [],
  );

  const groupSelection = useMutation(({ storage, self }) => {
    const sel = self.presence.selection;
    if (sel.length < 2) return;
    const liveLayers = storage.get("layers");
    const newGroupId = `grp_${nanoid(8)}`;
    for (const id of sel) {
      const live = liveLayers.get(id) as unknown as
        | { set: (k: string, v: string) => void }
        | undefined;
      if (live) live.set("groupId", newGroupId);
    }
    toast.success(`Grouped ${sel.length} items.`);
  }, []);

  const ungroupSelection = useMutation(({ storage, self }) => {
    const liveLayers = storage.get("layers");
    let count = 0;
    for (const id of self.presence.selection) {
      const live = liveLayers.get(id) as unknown as
        | { get: (k: string) => unknown; set: (k: string, v: undefined) => void }
        | undefined;
      if (live && live.get("groupId")) {
        live.set("groupId", undefined);
        count += 1;
      }
    }
    if (count > 0) toast.success(`Ungrouped ${count} item(s).`);
  }, []);

  const toggleGroupSelection = useCallback(() => {
    const hasGroup = selection.some((id) => Boolean(layers[id]?.groupId));
    if (hasGroup) ungroupSelection();
    else groupSelection();
  }, [groupSelection, layers, selection, ungroupSelection]);

  const connectSelectedWithArrows = useMutation(
    ({ storage, self, setMyPresence }) => {
      const liveLayers = storage.get("layers");
      const liveLayerIds = storage.get("layerIds");
      const selLayers = self.presence.selection
        .map((id) => ({ id, layer: liveLayers.get(id)?.toObject() }))
        .filter(
          (item): item is { id: string; layer: Layer } =>
            Boolean(item.layer) &&
            item.layer!.type !== LayerType.Arrow &&
            item.layer!.type !== LayerType.Frame,
        );
      if (selLayers.length < 2) {
        toast.info("Select at least 2 shapes or cards to connect.");
        return;
      }
      selLayers.sort((a, b) =>
        Math.abs(a.layer.x - b.layer.x) > 40
          ? a.layer.x - b.layer.x
          : a.layer.y - b.layer.y,
      );
      const themeInfo = BOARD_THEMES[boardTheme] || BOARD_THEMES.classic;
      const createdIds: string[] = [];
      for (let i = 0; i < selLayers.length - 1; i++) {
        if (liveLayers.size >= MAX_LAYERS) break;
        const start = selLayers[i];
        const end = selLayers[i + 1];
        const box = computeBoundArrowBox(start.layer, end.layer);
        const arrowId = nanoid();
        liveLayers.set(
          arrowId,
          new LiveObject({
            type: LayerType.Arrow,
            x: box.x,
            y: box.y,
            width: box.width,
            height: box.height,
            flipX: box.flipX,
            flipY: box.flipY,
            fill: themeInfo.defaultStroke,
            arrowStyle: "straight",
            endHead: true,
            startHead: false,
            strokeWidth: 2.5,
            startBindingId: start.id,
            endBindingId: end.id,
          } as Layer),
        );
        liveLayerIds.push(arrowId);
        createdIds.push(arrowId);
      }
      if (createdIds.length > 0) {
        setMyPresence({ selection: createdIds }, { addToHistory: true });
        toast.success(`Connected with ${createdIds.length} arrow(s).`);
      }
    },
    [boardTheme],
  );

  const bringSelectionToFront = useMutation(({ storage, self }) => {
    const liveLayerIds = storage.get("layerIds");
    const arr = liveLayerIds.toJSON();
    const indices: number[] = [];
    for (let i = 0; i < arr.length; i++) {
      if (self.presence.selection.includes(arr[i])) indices.push(i);
    }
    for (let i = indices.length - 1; i >= 0; i--) {
      liveLayerIds.move(indices[i], arr.length - 1 - (indices.length - 1 - i));
    }
  }, []);

  const sendSelectionToBack = useMutation(({ storage, self }) => {
    const liveLayerIds = storage.get("layerIds");
    const arr = liveLayerIds.toJSON();
    const indices: number[] = [];
    for (let i = 0; i < arr.length; i++) {
      if (self.presence.selection.includes(arr[i])) indices.push(i);
    }
    for (let i = 0; i < indices.length; i++) {
      liveLayerIds.move(indices[i], i);
    }
  }, []);

  const toggleLockSelection = useMutation(({ storage, self }) => {
    const liveLayers = storage.get("layers");
    const hasLocked = self.presence.selection.some((id) =>
      Boolean(liveLayers.get(id)?.get("locked")),
    );
    const targetLocked = !hasLocked;
    for (const id of self.presence.selection) {
      liveLayers.get(id)?.set("locked", targetLocked);
    }
  }, []);

  const nudgeSelectedLayers = useMutation(
    ({ storage, self }, dx: number, dy: number) => {
      const liveLayers = storage.get("layers");
      const moved = new Set<string>();
      for (const id of self.presence.selection) {
        const layer = liveLayers.get(id);
        if (layer && !layer.get("locked")) {
          layer.update({
            x: layer.get("x") + dx,
            y: layer.get("y") + dy,
          });
          moved.add(id);
        }
      }
      syncBoundArrowsInMap(liveLayers, moved);
    },
    [],
  );

  const translateSelectedLayers = useMutation(
    ({ storage, self }, point: Point, disableSnap = false) => {
      if (canvasState.mode !== CanvasMode.Translating) return;

      const liveLayers = storage.get("layers");
      const dragStart = dragStartRef.current;

      if (!dragStart) {
        const offset = {
          x: point.x - canvasState.current.x,
          y: point.y - canvasState.current.y,
        };
        const moved = new Set<string>();
        for (const id of self.presence.selection) {
          const layer = liveLayers.get(id);
          if (layer && !layer.get("locked")) {
            layer.update({
              x: layer.get("x") + offset.x,
              y: layer.get("y") + offset.y,
            });
            moved.add(id);
          }
        }
        syncBoundArrowsInMap(liveLayers, moved);
        setCanvasState({ mode: CanvasMode.Translating, current: point });
        return;
      }

      const rawDx = point.x - dragStart.origin.x;
      const rawDy = point.y - dragStart.origin.y;
      const snapshot = liveLayers.toJSON() as Record<string, Layer>;
      const selectedSet = new Set(self.presence.selection);

      const movingLayers: Layer[] = [];
      for (const id of self.presence.selection) {
        const basePos = dragStart.initialPositions[id];
        const l = snapshot[id];
        if (basePos && l && !l.locked) {
          movingLayers.push({ ...l, x: basePos.x, y: basePos.y });
        }
      }

      let dx = rawDx;
      let dy = rawDy;
      let guides: SnapGuide[] = [];

      if (!disableSnap && movingLayers.length > 0) {
        const candidates = Object.entries(snapshot)
          .filter(
            ([id, l]) =>
              !selectedSet.has(id) &&
              l.type !== LayerType.Arrow &&
              l.type !== LayerType.Path,
          )
          .map(([, l]) => l);
        const snapThreshold = 6 / Math.max(0.25, camera.zoom || 1);
        const snapped = computeSnapTranslation(
          movingLayers,
          candidates,
          rawDx,
          rawDy,
          snapThreshold,
        );
        dx = snapped.dx;
        dy = snapped.dy;
        guides = snapped.guides;
      }

      const moved = new Set<string>();
      for (const id of self.presence.selection) {
        const basePos = dragStart.initialPositions[id];
        const layer = liveLayers.get(id);
        if (basePos && layer && !layer.get("locked")) {
          layer.update({
            x: basePos.x + dx,
            y: basePos.y + dy,
          });
          moved.add(id);
        }
      }

      syncBoundArrowsInMap(liveLayers, moved);
      setActiveSnapGuides(guides);
      setCanvasState({ mode: CanvasMode.Translating, current: point });
    },
    [camera.zoom, canvasState],
  );

  const unselectLayers = useMutation(({ self, setMyPresence }) => {
    if (self.presence.selection.length > 0) {
      setMyPresence({ selection: [] }, { addToHistory: true });
    }
  }, []);

  const updateSelectionNet = useMutation(
    ({ setMyPresence }, current: Point, origin: Point) => {
      setCanvasState({
        mode: CanvasMode.SelectionNet,
        origin,
        current,
      });

      const ids = findIntersectingLayersWithRectangle(
        layerIds,
        layers,
        origin,
        current,
      );

      setMyPresence({ selection: ids });
    },
    [layerIds, layers],
  );

  const startMultiSelection = useCallback((current: Point, origin: Point) => {
    if (
      Math.abs(current.x - origin.x) + Math.abs(current.y - origin.y) >
      MULTISELECTION_THRESHOLD
    ) {
      setCanvasState({
        mode: CanvasMode.SelectionNet,
        origin,
        current,
      });
    }
  }, []);

  const continueDrawing = useMutation(
    ({ self, setMyPresence }, point: Point, e: React.PointerEvent) => {
      const { pencilDraft } = self.presence;

      if (
        canvasState.mode !== CanvasMode.Pencil ||
        e.buttons !== 1 ||
        pencilDraft == null
      )
        return;

      setMyPresence({
        cursor: point,
        pencilDraft:
          pencilDraft.length === 1 &&
          pencilDraft[0][0] === point.x &&
          pencilDraft[0][1] === point.y
            ? pencilDraft
            : [...pencilDraft, [point.x, point.y, e.pressure]],
      });
    },
    [canvasState.mode],
  );

  const insertPath = useMutation(
    ({ storage, self, setMyPresence }) => {
      const liveLayers = storage.get("layers");
      const { pencilDraft } = self.presence;

      if (
        pencilDraft == null ||
        pencilDraft.length < 2 ||
        liveLayers.size >= MAX_LAYERS
      ) {
        setMyPresence({ pencilDraft: null });
        return;
      }

      const id = nanoid();
      const themeInfo = BOARD_THEMES[boardTheme] || BOARD_THEMES.classic;
      const strokeColor =
        themeInfo.isDark &&
        lastUsedColor.r === 0 &&
        lastUsedColor.g === 0 &&
        lastUsedColor.b === 0
          ? themeInfo.defaultStroke
          : lastUsedColor;

      liveLayers.set(
        id,
        new LiveObject(penPointsToPathLayer(pencilDraft, strokeColor)),
      );

      const liveLayerIds = storage.get("layerIds");
      liveLayerIds.push(id);

      setMyPresence({ pencilDraft: null });
      setCanvasState({ mode: CanvasMode.Pencil });
    },
    [boardTheme, lastUsedColor],
  );

  const startDrawing = useMutation(
    ({ setMyPresence }, point: Point, pressure: number) => {
      setMyPresence({
        pencilDraft: [[point.x, point.y, pressure]],
        penColor: lastUsedColor,
      });
    },
    [lastUsedColor],
  );

  const resizeSelectedLayer = useMutation(
    ({ storage, self }, point: Point) => {
      if (canvasState.mode !== CanvasMode.Resizing) return;

      const bounds = resizeBounds(
        canvasState.initialBounds,
        canvasState.corner,
        point,
      );

      const liveLayers = storage.get("layers");
      const selId = self.presence.selection[0];
      const layer = liveLayers.get(selId);

      if (layer && !layer.get("locked")) {
        layer.update({
          x: bounds.x,
          y: bounds.y,
          width: Math.max(12, bounds.width),
          height: Math.max(12, bounds.height),
        });
        syncBoundArrowsInMap(liveLayers, new Set([selId]));
      }
    },
    [canvasState],
  );

  const onResizeHandlePointerDown = useCallback(
    (corner: Side, initialBounds: XYWH) => {
      history.pause();

      setCanvasState({
        mode: CanvasMode.Resizing,
        initialBounds,
        corner,
      });
    },
    [history],
  );

  const onWheel = useCallback(
    (e: React.WheelEvent<SVGSVGElement>) => {
      cancelCameraAnimation();
      if (wheelMode === "zoom" || e.ctrlKey || e.metaKey) {
        const rect = e.currentTarget.getBoundingClientRect();
        const factor = Math.exp(-e.deltaY * 0.0018);
        const clampedFactor = Math.max(0.75, Math.min(1.35, factor));
        zoomAt(
          (camera.zoom || 1) * clampedFactor,
          e.clientX - rect.left,
          e.clientY - rect.top,
        );
      } else {
        setCamera((prev) => ({
          ...prev,
          x: prev.x - e.deltaX,
          y: prev.y - e.deltaY,
        }));
      }
    },
    [camera.zoom, cancelCameraAnimation, setCamera, wheelMode, zoomAt],
  );

  const onPointerMove = useMutation(
    ({ setMyPresence }, e: React.PointerEvent<SVGSVGElement>) => {
      e.preventDefault();

      if (canvasState.mode === CanvasMode.Panning) {
        const dx = e.clientX - canvasState.lastScreen.x;
        const dy = e.clientY - canvasState.lastScreen.y;
        setCamera((prev) => ({
          ...prev,
          x: prev.x + dx,
          y: prev.y + dy,
        }));
        setCanvasState({
          mode: CanvasMode.Panning,
          lastScreen: { x: e.clientX, y: e.clientY },
        });
        return;
      }

      const rect = e.currentTarget.getBoundingClientRect();
      const current = pointerEventToCanvasPoint(e, camera, rect);

      if (canvasState.mode === CanvasMode.Pressing) {
        startMultiSelection(current, canvasState.origin);
      } else if (canvasState.mode === CanvasMode.SelectionNet) {
        updateSelectionNet(current, canvasState.origin);
      } else if (canvasState.mode === CanvasMode.Translating) {
        translateSelectedLayers(current, e.altKey);
      } else if (canvasState.mode === CanvasMode.Resizing) {
        resizeSelectedLayer(current);
      } else if (canvasState.mode === CanvasMode.Pencil) {
        continueDrawing(current, e);
      } else if (canvasState.mode === CanvasMode.Inserting) {
        if (canvasState.layerType === LayerType.Arrow) {
          const snap = findSnapTarget(current, layers, layerIds);
          setSnapPreview(snap);
        } else if (snapPreview) {
          setSnapPreview(null);
        }
        if (canvasState.origin) {
          setCanvasState({
            ...canvasState,
            current:
              canvasState.layerType === LayerType.Arrow
                ? findSnapTarget(current, layers, layerIds)?.point || current
                : current,
          });
        }
      }

      setMyPresence({ cursor: current });
    },
    [
      canvasState,
      camera,
      layers,
      layerIds,
      snapPreview,
      setCamera,
      startMultiSelection,
      updateSelectionNet,
      translateSelectedLayers,
      resizeSelectedLayer,
      continueDrawing,
    ],
  );

  const onPointerLeave = useMutation(({ setMyPresence }) => {
    setMyPresence({
      cursor: null,
    });
    setActiveSnapGuides([]);
  }, []);

  const onPointerDown = useCallback(
    (e: React.PointerEvent<SVGSVGElement>) => {
      cancelCameraAnimation();
      setEditingLayerId(null);

      // Middle mouse OR Spacebar held -> Pan canvas
      if (e.button === 1 || (isSpaceHeld && e.button === 0)) {
        e.preventDefault();
        setCanvasState({
          mode: CanvasMode.Panning,
          lastScreen: { x: e.clientX, y: e.clientY },
        });
        return;
      }

      if (e.button !== 0) return;

      const rect = e.currentTarget.getBoundingClientRect();
      const point = pointerEventToCanvasPoint(e, camera, rect);

      if (canvasState.mode === CanvasMode.Inserting) {
        let startPoint = point;
        if (canvasState.layerType === LayerType.Arrow) {
          const snap = findSnapTarget(point, layers, layerIds);
          arrowStartBindingRef.current = snap?.layerId || null;
          if (snap) startPoint = snap.point;
        } else {
          arrowStartBindingRef.current = null;
        }
        setCanvasState({
          mode: CanvasMode.Inserting,
          layerType: canvasState.layerType,
          shapeKind: canvasState.shapeKind,
          origin: startPoint,
          current: startPoint,
        });
        return;
      }

      if (canvasState.mode === CanvasMode.Pencil) {
        startDrawing(point, e.pressure);
        return;
      }

      setCanvasState({ origin: point, mode: CanvasMode.Pressing });
    },
    [camera, cancelCameraAnimation, canvasState, isSpaceHeld, startDrawing],
  );

  const onPointerUp = useMutation(
    ({}, e: React.PointerEvent<SVGSVGElement>) => {
      const rect = e.currentTarget.getBoundingClientRect();
      const point = pointerEventToCanvasPoint(e, camera, rect);

      if (canvasState.mode === CanvasMode.Panning) {
        setCanvasState({ mode: CanvasMode.None });
        dragStartRef.current = null;
        setActiveSnapGuides([]);
        history.resume();
        return;
      }

      if (
        canvasState.mode === CanvasMode.None ||
        canvasState.mode === CanvasMode.Pressing
      ) {
        unselectLayers();
        setCanvasState({ mode: CanvasMode.None });
      } else if (canvasState.mode === CanvasMode.Pencil) {
        insertPath();
      } else if (canvasState.mode === CanvasMode.Inserting) {
        const origin = canvasState.origin || point;
        let targetPoint = point;
        let endBindingId: string | undefined;
        const startBindingId = arrowStartBindingRef.current || undefined;

        if (canvasState.layerType === LayerType.Arrow) {
          const exclude = new Set<string>(startBindingId ? [startBindingId] : []);
          const endSnap = findSnapTarget(point, layers, layerIds, exclude);
          if (endSnap) {
            targetPoint = endSnap.point;
            endBindingId = endSnap.layerId;
          }
          setSnapPreview(null);
          arrowStartBindingRef.current = null;
        }

        const dx = targetPoint.x - origin.x;
        const dy = targetPoint.y - origin.y;
        const dragged = Math.hypot(dx, dy) > 8;

        let bounds: XYWH;
        if (dragged) {
          bounds = {
            x: Math.min(origin.x, targetPoint.x),
            y: Math.min(origin.y, targetPoint.y),
            width: Math.max(12, Math.abs(dx)),
            height: Math.max(12, Math.abs(dy)),
          };
        } else {
          const def = getDefaultLayerDimensions(canvasState.layerType);
          bounds = {
            x: Math.round(targetPoint.x - def.width / 2),
            y: Math.round(targetPoint.y - def.height / 2),
            width: def.width,
            height: def.height,
          };
        }

        const newId = insertLayer(canvasState.layerType, bounds, {
          flipX: dragged ? targetPoint.x < origin.x : false,
          flipY: dragged ? targetPoint.y < origin.y : false,
          shapeKind: canvasState.shapeKind,
          startBindingId,
          endBindingId,
        });

        if (
          newId &&
          (canvasState.layerType === LayerType.Note ||
            canvasState.layerType === LayerType.Text ||
            canvasState.layerType === LayerType.Shape ||
            canvasState.layerType === LayerType.MindMapNode ||
            canvasState.layerType === LayerType.Doc)
        ) {
          setEditingLayerId(newId);
        }
      } else {
        setCanvasState({ mode: CanvasMode.None });
      }

      dragStartRef.current = null;
      setActiveSnapGuides([]);
      history.resume();
    },
    [camera, canvasState, history, insertLayer, insertPath, unselectLayers],
  );

  const selections = useOthersMapped((other) => other.presence.selection);

  const onLayerPointerDown = useMutation(
    ({ self, setMyPresence }, e: React.PointerEvent, layerId: string) => {
      if (isSpaceHeld || e.button === 1 || e.button === 2) return;
      if (
        canvasState.mode === CanvasMode.Pencil ||
        canvasState.mode === CanvasMode.Inserting
      ) {
        return;
      }

      setEditingLayerId(null);
      setContextMenu(null);
      history.pause();
      e.stopPropagation();

      const rect = getSvgRect();
      const point = pointerEventToCanvasPoint(e, camera, rect);
      const deepSelect = e.metaKey || e.ctrlKey;
      const targetIds = deepSelect
        ? [layerId]
        : expandSelectionByGroups(layers, [layerId]);

      let nextSelection = self.presence.selection;
      if (e.shiftKey) {
        const currentSel = self.presence.selection;
        const alreadyIn = currentSel.includes(layerId);
        if (alreadyIn) {
          const removeSet = new Set(targetIds);
          nextSelection = currentSel.filter((id) => !removeSet.has(id));
        } else {
          nextSelection = Array.from(new Set([...currentSel, ...targetIds]));
        }
        setMyPresence({ selection: nextSelection }, { addToHistory: true });
      } else if (!self.presence.selection.includes(layerId)) {
        nextSelection = targetIds;
        setMyPresence({ selection: nextSelection }, { addToHistory: true });
      }

      const initialPositions: Record<string, { x: number; y: number }> = {};
      for (const id of nextSelection) {
        const l = layers[id];
        if (l) initialPositions[id] = { x: l.x, y: l.y };
      }
      dragStartRef.current = { origin: point, initialPositions };
      setCanvasState({ mode: CanvasMode.Translating, current: point });
    },
    [camera, canvasState.mode, getSvgRect, history, isSpaceHeld, layers],
  );

  const layerIdsToColorSelection = useMemo(() => {
    const map: Record<string, string> = {};
    for (const user of selections) {
      const [connectionId, sel] = user;
      for (const layerId of sel) {
        map[layerId] = connectionIdToColor(connectionId);
      }
    }
    return map;
  }, [selections]);

  // Global keyboard shortcuts
  useEffect(() => {
    function isTypingInField(): boolean {
      const active = document.activeElement as HTMLElement | null;
      return Boolean(
        active &&
          (active.tagName === "INPUT" ||
            active.tagName === "TEXTAREA" ||
            active.isContentEditable),
      );
    }

    function onKeyDown(e: KeyboardEvent) {
      if (e.code === "Space" && !isTypingInField()) {
        e.preventDefault();
        setIsSpaceHeld(true);
        return;
      }

      if (isTypingInField()) {
        if (e.key === "Escape") {
          setEditingLayerId(null);
          (document.activeElement as HTMLElement | null)?.blur();
        }
        return;
      }

      if (e.key === "?" || (e.key === "/" && e.shiftKey)) {
        e.preventDefault();
        setShortcutsOpen((prev) => !prev);
        return;
      }

      if ((e.ctrlKey || e.metaKey) && (e.key === "z" || e.key === "Z")) {
        e.preventDefault();
        if (e.shiftKey || e.altKey) history.redo();
        else history.undo();
        return;
      }

      if ((e.ctrlKey || e.metaKey) && (e.key === "y" || e.key === "Y")) {
        e.preventDefault();
        history.redo();
        return;
      }

      if ((e.ctrlKey || e.metaKey) && (e.key === "d" || e.key === "D")) {
        e.preventDefault();
        duplicateSelection();
        return;
      }

      if ((e.ctrlKey || e.metaKey) && (e.key === "g" || e.key === "G")) {
        e.preventDefault();
        if (e.shiftKey) ungroupSelection();
        else groupSelection();
        return;
      }

      if ((e.ctrlKey || e.metaKey) && (e.key === "c" || e.key === "C")) {
        if (selection.length > 0) {
          clipboardRef.current = selection
            .map((id) => layers[id])
            .filter(Boolean)
            .map((l) => ({ ...l }));
          pasteOffsetRef.current = 0;
          toast.success(`Copied ${clipboardRef.current.length} item(s).`);
        }
        return;
      }

      if ((e.ctrlKey || e.metaKey) && (e.key === "v" || e.key === "V")) {
        if (clipboardRef.current.length > 0) {
          e.preventDefault();
          pasteOffsetRef.current += 24;
          pasteLayers(clipboardRef.current, pasteOffsetRef.current);
        }
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key === "0") {
        e.preventDefault();
        resetZoom();
        return;
      }

      if (e.shiftKey && (e.key === "!" || e.key === "1")) {
        e.preventDefault();
        fitToContent();
        return;
      }

      const step = e.shiftKey ? 10 : 1;
      switch (e.key) {
        case "Backspace":
        case "Delete":
          e.preventDefault();
          deleteLayers();
          break;
        case "Escape":
          setEditingLayerId(null);
          unselectLayers();
          setCanvasState({ mode: CanvasMode.None });
          break;
        case "Tab":
          if (selection.length === 1) {
            const target = layers[selection[0]];
            if (target && !target.locked && target.type === LayerType.MindMapNode) {
              e.preventDefault();
              addMindMapChild(selection[0]);
            }
          }
          break;
        case "Enter":
          if (selection.length === 1) {
            const target = layers[selection[0]];
            if (
              target &&
              !target.locked &&
              (target.type === LayerType.Note ||
                target.type === LayerType.Text ||
                target.type === LayerType.Frame ||
                target.type === LayerType.Shape ||
                target.type === LayerType.Arrow ||
                target.type === LayerType.MindMapNode ||
                target.type === LayerType.Doc)
            ) {
              e.preventDefault();
              setEditingLayerId(selection[0]);
            }
          }
          break;
        case "ArrowLeft":
          if (selection.length > 0) {
            e.preventDefault();
            nudgeSelectedLayers(-step, 0);
          }
          break;
        case "ArrowRight":
          if (selection.length > 0) {
            e.preventDefault();
            nudgeSelectedLayers(step, 0);
          }
          break;
        case "ArrowUp":
          if (selection.length > 0) {
            e.preventDefault();
            nudgeSelectedLayers(0, -step);
          }
          break;
        case "ArrowDown":
          if (selection.length > 0) {
            e.preventDefault();
            nudgeSelectedLayers(0, step);
          }
          break;
        case "v":
        case "V":
          setCanvasState({ mode: CanvasMode.None });
          break;
        case "t":
        case "T":
          setCanvasState({
            mode: CanvasMode.Inserting,
            layerType: LayerType.Text,
          });
          break;
        case "n":
        case "N":
          setCanvasState({
            mode: CanvasMode.Inserting,
            layerType: LayerType.Note,
          });
          break;
        case "r":
        case "R":
          setCanvasState({
            mode: CanvasMode.Inserting,
            layerType: LayerType.Rectangle,
          });
          break;
        case "o":
        case "O":
          setCanvasState({
            mode: CanvasMode.Inserting,
            layerType: LayerType.Ellipse,
          });
          break;
        case "a":
        case "A":
          setCanvasState({
            mode: CanvasMode.Inserting,
            layerType: LayerType.Arrow,
          });
          break;
        case "f":
        case "F":
          setCanvasState({
            mode: CanvasMode.Inserting,
            layerType: LayerType.Frame,
          });
          break;
        case "p":
        case "P":
          setCanvasState({ mode: CanvasMode.Pencil });
          break;
        case "s":
        case "S":
          setCanvasState({
            mode: CanvasMode.Inserting,
            layerType: LayerType.Shape,
            shapeKind: "roundedRect",
          });
          break;
        case "m":
        case "M":
          setCanvasState({
            mode: CanvasMode.Inserting,
            layerType: LayerType.MindMapNode,
          });
          break;
        case "d":
        case "D":
          setCanvasState({
            mode: CanvasMode.Inserting,
            layerType: LayerType.Doc,
          });
          break;
        case "g":
        case "G":
          setCanvasState({
            mode: CanvasMode.Inserting,
            layerType: LayerType.DataGrid,
          });
          break;
        case "F5":
          if (frames.length > 0) {
            e.preventDefault();
            setSlideIndex(0);
            setPresenting(true);
          }
          break;
        case "=":
        case "+":
          zoomCenter(1.15);
          break;
        case "-":
          zoomCenter(1 / 1.15);
          break;
      }
    }

    function onKeyUp(e: KeyboardEvent) {
      if (e.code === "Space") {
        setIsSpaceHeld(false);
      }
    }

    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("keyup", onKeyUp);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("keyup", onKeyUp);
    };
  }, [
    addMindMapChild,
    deleteLayers,
    duplicateSelection,
    fitToContent,
    frames.length,
    groupSelection,
    history,
    layers,
    nudgeSelectedLayers,
    pasteLayers,
    resetZoom,
    selection,
    ungroupSelection,
    unselectLayers,
    zoomCenter,
  ]);

  // Auto-detect Mermaid diagram paste onto canvas
  useEffect(() => {
    async function onPaste(e: ClipboardEvent) {
      const active = document.activeElement as HTMLElement | null;
      if (
        active &&
        (active.tagName === "INPUT" ||
          active.tagName === "TEXTAREA" ||
          active.isContentEditable)
      ) {
        return;
      }
      const text = e.clipboardData?.getData("text/plain") || "";
      if (!isMermaidText(text)) return;
      e.preventDefault();
      try {
        const dsl = mermaidToMiroDsl(text);
        if (!dsl.trim()) return;
        const res = await previewBoardDslPatch(boardId, dsl, "patch");
        replaceBoardState(res.layers as Record<string, Layer>, res.layerIds);
        toast.success(
          `Imported Mermaid diagram (+${res.stats.created} items) — Ctrl+Z to undo`,
        );
      } catch (err) {
        toast.error(
          err instanceof Error ? err.message : "Failed to import Mermaid diagram",
        );
      }
    }

    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [boardId, replaceBoardState]);

  const themeInfo = BOARD_THEMES[boardTheme] || BOARD_THEMES.classic;

  const handleExportPng = useCallback(() => {
    if (!svgRef.current) return;
    exportBoardAsPng(svgRef.current, layers, themeInfo.bg, boardTitle)
      .then(() => toast.success("Exported PNG."))
      .catch(() => toast.error("Failed to export PNG."));
  }, [boardTitle, layers, themeInfo.bg]);

  const handleExportSvg = useCallback(() => {
    if (!svgRef.current) return;
    try {
      exportBoardAsSvg(svgRef.current, layers, themeInfo.bg, boardTitle);
      toast.success("Exported SVG.");
    } catch {
      toast.error("Failed to export SVG.");
    }
  }, [boardTitle, layers, themeInfo.bg]);

  const handleExportPdf = useCallback(() => {
    if (!svgRef.current) return;
    exportSlidesAsPdf(svgRef.current, layers, frames, themeInfo.bg, boardTitle)
      .then(() =>
        toast.success(
          frames.length > 0
            ? `Exported ${frames.length}-slide PDF.`
            : "Exported board PDF.",
        ),
      )
      .catch(() => toast.error("Failed to export PDF."));
  }, [boardTitle, frames, layers, themeInfo.bg]);

  const handleExportMarkdown = useCallback(() => {
    try {
      exportBoardAsMarkdown(boardTitle, layers, layerIds);
      toast.success("Exported Markdown Vault (.md).");
    } catch {
      toast.error("Failed to export Markdown.");
    }
  }, [boardTitle, layerIds, layers]);

  const visibleLayerIds = useMemo(() => {
    const safeZoom = Math.max(0.15, camera.zoom || 1);
    const overscan = 320 / safeZoom;
    const viewBounds = {
      minX: -camera.x / safeZoom - overscan,
      minY: -camera.y / safeZoom - overscan,
      maxX: (viewportSize.width - camera.x) / safeZoom + overscan,
      maxY: (viewportSize.height - camera.y) / safeZoom + overscan,
    };
    const selectedSet = new Set(selection);
    return layerIds.filter((layerId) => {
      if (mindMapGraph.hiddenIds.has(layerId)) return false;
      if (selectedSet.has(layerId) || editingLayerId === layerId) return true;
      const layer = layers[layerId];
      if (!layer) return false;
      if (layer.type === LayerType.Arrow) return true;
      return isLayerInViewport(layer, viewBounds);
    });
  }, [
    camera.x,
    camera.y,
    camera.zoom,
    editingLayerId,
    layerIds,
    layers,
    mindMapGraph.hiddenIds,
    selection,
    viewportSize.height,
    viewportSize.width,
  ]);

  const isZoomedOut = (camera.zoom || 1) < 0.35;

  const handleSvgDoubleClick = useCallback(
    (e: React.MouseEvent<SVGSVGElement>) => {
      if (e.target !== e.currentTarget) return;
      if (canvasState.mode !== CanvasMode.None) return;
      const rect = e.currentTarget.getBoundingClientRect();
      const pt = pointerEventToCanvasPoint(e, camera, rect);
      const width = 240;
      const height = 160;
      const id = insertLayer(
        LayerType.Note,
        {
          x: Math.round(pt.x - width / 2),
          y: Math.round(pt.y - height / 2),
          width,
          height,
        },
        { noteVariant: "card", accentStyle: "top-strip" },
      );
      if (id) setEditingLayerId(id);
    },
    [camera, canvasState.mode, insertLayer],
  );

  const handleSvgContextMenu = useMutation(
    ({ self, setMyPresence }, e: React.MouseEvent<SVGSVGElement>) => {
      e.preventDefault();
      const rect = e.currentTarget.getBoundingClientRect();
      const pt = pointerEventToCanvasPoint(e, camera, rect);

      // Hit-test reverse z-order: check non-Frames first, then Frames
      let hitId: string | null = null;
      const nonFrames: string[] = [];
      const frameIds: string[] = [];
      for (let i = layerIds.length - 1; i >= 0; i--) {
        const id = layerIds[i];
        if (mindMapGraph.hiddenIds.has(id)) continue;
        const l = layers[id];
        if (!l) continue;
        if (l.type === LayerType.Frame) frameIds.push(id);
        else nonFrames.push(id);
      }
      for (const id of [...nonFrames, ...frameIds]) {
        const l = layers[id];
        if (!l) continue;
        if (
          pt.x >= l.x &&
          pt.x <= l.x + l.width &&
          pt.y >= l.y &&
          pt.y <= l.y + l.height
        ) {
          hitId = id;
          break;
        }
      }

      if (!hitId) {
        setContextMenu({
          x: e.clientX,
          y: e.clientY,
          worldPoint: pt,
          mode: "canvas",
        });
        return;
      }

      let activeSel = self.presence.selection;
      if (!activeSel.includes(hitId)) {
        activeSel = expandSelectionByGroups(layers, [hitId]);
        setMyPresence({ selection: activeSel }, { addToHistory: true });
      }
      setContextMenu({
        x: e.clientX,
        y: e.clientY,
        worldPoint: pt,
        mode: activeSel.length >= 2 ? "multi" : "single",
      });
    },
    [camera, layerIds, layers, mindMapGraph.hiddenIds],
  );

  const cursorClass =
    canvasState.mode === CanvasMode.Panning
      ? "cursor-grabbing"
      : isSpaceHeld
        ? "cursor-grab"
        : canvasState.mode === CanvasMode.Inserting ||
            canvasState.mode === CanvasMode.Pencil
          ? "cursor-crosshair"
          : "cursor-default";

  return (
    <main
      className="h-full w-full relative touch-none overflow-hidden transition-colors duration-200"
      style={{ backgroundColor: themeInfo.bg }}
      onDragOver={(e) => {
        if (
          e.dataTransfer.types.includes("Files") ||
          e.dataTransfer.types.includes("application/x-miro-tool")
        ) {
          e.preventDefault();
        }
      }}
      onDrop={(e) => {
        e.preventDefault();
        const toolRaw = e.dataTransfer.getData("application/x-miro-tool");
        if (toolRaw) {
          try {
            const payload = JSON.parse(toolRaw) as {
              layerType: InsertableLayerType;
              shapeKind?: ShapeKind;
            };
            const rect = getSvgRect();
            const pt = pointerEventToCanvasPoint(
              { clientX: e.clientX, clientY: e.clientY },
              camera,
              rect,
            );
            const dims = getDefaultLayerDimensions(payload.layerType);
            const id = insertLayer(
              payload.layerType,
              {
                x: Math.round(pt.x - dims.width / 2),
                y: Math.round(pt.y - dims.height / 2),
                width: dims.width,
                height: dims.height,
              },
              { shapeKind: payload.shapeKind },
            );
            if (
              id &&
              (payload.layerType === LayerType.Note ||
                payload.layerType === LayerType.Text ||
                payload.layerType === LayerType.MindMapNode ||
                payload.layerType === LayerType.Doc)
            ) {
              setEditingLayerId(id);
            }
          } catch {
            // ignore malformed drag data
          }
          return;
        }
        const file = e.dataTransfer.files?.[0];
        if (file) {
          handleUploadImageFile(file, { x: e.clientX, y: e.clientY });
        }
      }}
    >
      <BoardBackground
        palette={boardTheme}
        pattern={boardPattern}
        camera={camera}
      />

      {!presenting && (
        <>
          <Info
            boardId={boardId}
            selectedIds={selection}
            onExportPng={handleExportPng}
            onExportSvg={handleExportSvg}
            onExportPdf={handleExportPdf}
            onExportMarkdown={handleExportMarkdown}
          />
          <Participants />
          <Toolbar
            canvasState={canvasState}
            setCanvasState={setCanvasState}
            canRedo={canRedo}
            canUndo={canUndo}
            undo={history.undo}
            redo={history.redo}
            onImageFileSelected={(file) => handleUploadImageFile(file)}
          />
          <SelectionTools
            camera={camera}
            setLastUsedColor={setLastUsedColor}
            onDuplicate={duplicateSelection}
            onRebalanceMindMap={rebalanceMindMap}
            onMergeNotesToDoc={mergeSelectedNotesToDoc}
            onConvertNoteToDoc={convertSelectedNotesToDoc}
            onToggleNoteVariant={toggleNoteVariant}
            onAlign={alignSelection}
            onDistribute={distributeSelection}
            onGroupToggle={toggleGroupSelection}
            onConnectSelected={connectSelectedWithArrows}
          />
          <ZoomHud
            camera={camera}
            boardTheme={boardTheme}
            boardPattern={boardPattern}
            frames={frames}
            onZoomIn={() => zoomCenter(1.2)}
            onZoomOut={() => zoomCenter(1 / 1.2)}
            onResetZoom={resetZoom}
            onFitContent={fitToContent}
            onFocusFrame={(frame) =>
              fitBounds({
                x: frame.x,
                y: frame.y,
                width: frame.width,
                height: frame.height,
              })
            }
            onMoveFrame={moveFrameOrder}
            onStartPresentation={(idx = 0) => {
              setSlideIndex(idx);
              setPresenting(true);
            }}
            onChangeBoardTheme={(t) => setBoardAppearance({ boardTheme: t })}
            onChangeBoardPattern={(p) => setBoardAppearance({ boardPattern: p })}
            onOpenShortcuts={() => setShortcutsOpen(true)}
          />
        </>
      )}
      <PresentationMode
        active={presenting}
        slides={frames}
        currentIndex={slideIndex}
        onChangeIndex={setSlideIndex}
        onFocusSlide={(frame) =>
          fitBounds({
            x: frame.x,
            y: frame.y,
            width: frame.width,
            height: frame.height,
          })
        }
        onExit={() => setPresenting(false)}
      />
      <DocDrawer
        docId={
          editingLayerId && layers[editingLayerId]?.type === LayerType.Doc
            ? editingLayerId
            : null
        }
        onClose={() => setEditingLayerId(null)}
      />
      <ShortcutsModal open={shortcutsOpen} onOpenChange={setShortcutsOpen} />
      <CanvasContextMenu
        open={contextMenu !== null}
        x={contextMenu?.x ?? 0}
        y={contextMenu?.y ?? 0}
        targetMode={contextMenu?.mode ?? "canvas"}
        boardTheme={boardTheme}
        boardPattern={boardPattern}
        hasLocked={selection.some((id) => Boolean(layers[id]?.locked))}
        hasGroup={selection.some((id) => Boolean(layers[id]?.groupId))}
        canPaste={clipboardRef.current.length > 0}
        isNote={
          selection.length === 1 &&
          layers[selection[0]]?.type === LayerType.Note
        }
        noteVariant={
          selection.length === 1 &&
          layers[selection[0]]?.type === LayerType.Note
            ? (layers[selection[0]] as { variant?: "sticky" | "card" }).variant
            : undefined
        }
        noteCount={
          selection.filter((id) => layers[id]?.type === LayerType.Note).length
        }
        onClose={() => setContextMenu(null)}
        onCreate={(layerType, noteVariant) => {
          const pt = contextMenu?.worldPoint || { x: 0, y: 0 };
          const dims =
            layerType === LayerType.Note && noteVariant === "card"
              ? { width: 240, height: 160 }
              : getDefaultLayerDimensions(layerType);
          const id = insertLayer(
            layerType,
            {
              x: Math.round(pt.x - dims.width / 2),
              y: Math.round(pt.y - dims.height / 2),
              width: dims.width,
              height: dims.height,
            },
            noteVariant
              ? {
                  noteVariant,
                  accentStyle: noteVariant === "card" ? "top-strip" : "fill",
                }
              : undefined,
          );
          if (
            id &&
            (layerType === LayerType.Note ||
              layerType === LayerType.Text ||
              layerType === LayerType.MindMapNode ||
              layerType === LayerType.Doc)
          ) {
            setEditingLayerId(id);
          }
        }}
        onPaste={() => {
          if (clipboardRef.current.length > 0) {
            pasteOffsetRef.current += 24;
            pasteLayers(clipboardRef.current, pasteOffsetRef.current);
          }
        }}
        onFitContent={fitToContent}
        onResetZoom={resetZoom}
        onChangeBoardTheme={(t) => setBoardAppearance({ boardTheme: t })}
        onChangeBoardPattern={(p) => setBoardAppearance({ boardPattern: p })}
        onDuplicate={duplicateSelection}
        onCopy={() => {
          if (selection.length > 0) {
            clipboardRef.current = selection
              .map((id) => layers[id])
              .filter(Boolean)
              .map((l) => ({ ...l }));
            pasteOffsetRef.current = 0;
            toast.success(`Copied ${clipboardRef.current.length} item(s).`);
          }
        }}
        onBringToFront={bringSelectionToFront}
        onSendToBack={sendSelectionToBack}
        onToggleLock={toggleLockSelection}
        onToggleNoteVariant={toggleNoteVariant}
        onConvertNotesToDoc={convertSelectedNotesToDoc}
        onAlign={alignSelection}
        onDistribute={distributeSelection}
        onConnectSelected={connectSelectedWithArrows}
        onGroupToggle={toggleGroupSelection}
        onUngroup={ungroupSelection}
        onDelete={deleteLayers}
      />

      <svg
        ref={svgRef}
        className={`h-[100vh] w-[100vw] relative z-10 ${cursorClass}`}
        onWheel={onWheel}
        onPointerMove={onPointerMove}
        onPointerLeave={onPointerLeave}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onDoubleClick={handleSvgDoubleClick}
        onContextMenu={handleSvgContextMenu}
      >
        <g
          data-board-content="true"
          style={{
            transform: `translate(${camera.x}px, ${camera.y}px) scale(${camera.zoom})`,
            transformOrigin: "0 0",
          }}
        >
          {/* Mind map smooth cubic bezier branch curves */}
          {mindMapGraph.branchEdges.map(({ id, parent, child }) => {
            const pCenter = parent.x + parent.width / 2;
            const cCenter = child.x + child.width / 2;
            const goRight = cCenter >= pCenter;
            const sx = goRight ? parent.x + parent.width : parent.x;
            const sy = parent.y + parent.height / 2;
            const ex = goRight ? child.x : child.x + child.width;
            const ey = child.y + child.height / 2;
            const dx = Math.abs(ex - sx) * 0.5;
            const d = `M ${sx} ${sy} C ${goRight ? sx + dx : sx - dx} ${sy}, ${goRight ? ex - dx : ex + dx} ${ey}, ${ex} ${ey}`;
            return (
              <path
                key={`mm_edge_${id}`}
                d={d}
                fill="none"
                stroke={colorToCSS(child.fill || parent.fill)}
                strokeWidth={2.5}
                strokeLinecap="round"
                opacity={0.85}
              />
            );
          })}

          {visibleLayerIds.map((layerId) => (
            <LayerPreview
              key={layerId}
              id={layerId}
              onLayerPointerDown={onLayerPointerDown}
              selectionColor={layerIdsToColorSelection[layerId]}
              isEditing={editingLayerId === layerId}
              onStartEdit={(id) => setEditingLayerId(id)}
              onStopEdit={() => setEditingLayerId(null)}
              isZoomedOut={isZoomedOut}
              mindMapMeta={{
                childCount: (mindMapGraph.childrenByParent.get(layerId) || []).length,
                hiddenDescendantCount:
                  mindMapGraph.hiddenDescendantCount.get(layerId) || 0,
                onAddChild: addMindMapChild,
                onAddSibling: addMindMapSibling,
                onToggleCollapse: toggleMindMapCollapse,
              }}
            />
          ))}

          <SnapGuides guides={activeSnapGuides} zoom={camera.zoom} />

          {/* Smart connector magnetic snap highlight */}
          {snapPreview && (
            <g className="pointer-events-none">
              <circle
                cx={snapPreview.point.x}
                cy={snapPreview.point.y}
                r={8 / (camera.zoom || 1)}
                fill="rgba(37, 99, 235, 0.22)"
                stroke="#2563EB"
                strokeWidth={2 / (camera.zoom || 1)}
              />
            </g>
          )}

          <SelectionBox
            camera={camera}
            onResizeHandlePointerDown={onResizeHandlePointerDown}
          />

          {/* Marquee selection net */}
          {canvasState.mode === CanvasMode.SelectionNet &&
            canvasState.current != null && (
              <rect
                className="fill-blue-500/10 stroke-blue-500"
                strokeWidth={1.5 / (camera.zoom || 1)}
                x={Math.min(canvasState.origin.x, canvasState.current.x)}
                y={Math.min(canvasState.origin.y, canvasState.current.y)}
                width={Math.abs(canvasState.origin.x - canvasState.current.x)}
                height={Math.abs(canvasState.origin.y - canvasState.current.y)}
              />
            )}

          {/* Drag-to-insert live ghost preview */}
          {canvasState.mode === CanvasMode.Inserting &&
            canvasState.origin &&
            canvasState.current &&
            Math.hypot(
              canvasState.current.x - canvasState.origin.x,
              canvasState.current.y - canvasState.origin.y,
            ) > 8 && (
              <rect
                className="fill-blue-500/10 stroke-blue-500 pointer-events-none"
                strokeDasharray={`${4 / (camera.zoom || 1)} ${4 / (camera.zoom || 1)}`}
                strokeWidth={1.5 / (camera.zoom || 1)}
                x={Math.min(canvasState.origin.x, canvasState.current.x)}
                y={Math.min(canvasState.origin.y, canvasState.current.y)}
                width={Math.abs(canvasState.origin.x - canvasState.current.x)}
                height={Math.abs(canvasState.origin.y - canvasState.current.y)}
              />
            )}

          <CursorsPresence />

          {pencilDraft != null && pencilDraft.length > 0 && (
            <Path
              points={pencilDraft}
              fill={colorToCSS(
                themeInfo.isDark &&
                  lastUsedColor.r === 0 &&
                  lastUsedColor.g === 0 &&
                  lastUsedColor.b === 0
                  ? themeInfo.defaultStroke
                  : lastUsedColor,
              )}
              x={0}
              y={0}
            />
          )}
        </g>
      </svg>
    </main>
  );
};
