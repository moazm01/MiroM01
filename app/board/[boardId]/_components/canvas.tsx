"use client";

import { nanoid } from "nanoid";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { useDeleteLayers } from "@/hooks/use-delete-layers";
import { useDisableScrollBounce } from "@/hooks/use-disable-scroll-bounce";
import { fetchBoard, uploadLocalImageAsset } from "@/lib/local-api";
import { useBoardMeta } from "@/lib/local-realtime";
import {
  colorToCSS,
  connectionIdToColor,
  findIntersectingLayersWithRectangle,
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
  CanvasMode,
  type CanvasState,
  type Color,
  type FrameLayer,
  type InsertableLayerType,
  type Layer,
  LayerType,
  type Point,
  Side,
  type XYWH,
} from "@/types/canvas";

import { BOARD_THEMES, BoardBackground } from "./board-background";
import { CursorsPresence } from "./cursors-presence";
import { exportBoardAsPng, exportBoardAsSvg } from "./export-utils";
import { Info } from "./info";
import { LayerPreview } from "./layer-preview";
import { Participants } from "./participants";
import { Path } from "./path";
import { SelectionBox } from "./selection-box";
import { SelectionTools } from "./selection-tools";
import { ShortcutsModal } from "./shortcuts-modal";
import { Toolbar } from "./toolbar";
import { ZoomHud } from "./zoom-hud";

const MAX_LAYERS = 2000;
const MULTISELECTION_THRESHOLD = 5;

const DEFAULT_NOTE_COLOR: Color = { r: 255, g: 249, b: 177 };
const DEFAULT_FRAME_COLOR: Color = { r: 59, g: 130, b: 246 };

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
  const [lastUsedColor, setLastUsedColor] = useState<Color>({
    r: 39,
    g: 142,
    b: 237,
  });

  const svgRef = useRef<SVGSVGElement>(null);
  const clipboardRef = useRef<Layer[]>([]);
  const pasteOffsetRef = useRef(0);

  useDisableScrollBounce();
  const history = useHistory();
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

  const frames = useMemo(() => {
    const out: { id: string; layer: FrameLayer }[] = [];
    for (const id of layerIds) {
      const l = layers[id];
      if (l && l.type === LayerType.Frame) {
        out.push({ id, layer: l });
      }
    }
    return out;
  }, [layerIds, layers]);

  const getSvgRect = useCallback(() => {
    return svgRef.current?.getBoundingClientRect() ?? null;
  }, []);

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
    zoomAt(1, cx, cy);
  }, [getSvgRect, zoomAt]);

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
      setCamera({ x, y, zoom });
    },
    [getSvgRect, setCamera],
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

  const insertLayer = useMutation(
    (
      { storage, setMyPresence },
      layerType: InsertableLayerType,
      bounds: XYWH,
      arrowFlip?: { flipX: boolean; flipY: boolean },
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
          ? DEFAULT_NOTE_COLOR
          : layerType === LayerType.Frame
            ? DEFAULT_FRAME_COLOR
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
              flipX: arrowFlip?.flipX ?? false,
              flipY: arrowFlip?.flipY ?? false,
              arrowStyle: "straight",
              endHead: true,
              startHead: false,
              strokeWidth: 3,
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

  const nudgeSelectedLayers = useMutation(
    ({ storage, self }, dx: number, dy: number) => {
      const liveLayers = storage.get("layers");
      for (const id of self.presence.selection) {
        const layer = liveLayers.get(id);
        if (layer && !layer.get("locked")) {
          layer.update({
            x: layer.get("x") + dx,
            y: layer.get("y") + dy,
          });
        }
      }
    },
    [],
  );

  const translateSelectedLayers = useMutation(
    ({ storage, self }, point: Point) => {
      if (canvasState.mode !== CanvasMode.Translating) return;

      const offset = {
        x: point.x - canvasState.current.x,
        y: point.y - canvasState.current.y,
      };

      const liveLayers = storage.get("layers");

      for (const id of self.presence.selection) {
        const layer = liveLayers.get(id);
        if (layer && !layer.get("locked")) {
          layer.update({
            x: layer.get("x") + offset.x,
            y: layer.get("y") + offset.y,
          });
        }
      }

      setCanvasState({ mode: CanvasMode.Translating, current: point });
    },
    [canvasState],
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
      const layer = liveLayers.get(self.presence.selection[0]);

      if (layer && !layer.get("locked")) {
        layer.update({
          x: bounds.x,
          y: bounds.y,
          width: Math.max(12, bounds.width),
          height: Math.max(12, bounds.height),
        });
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
    [camera.zoom, setCamera, wheelMode, zoomAt],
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
        translateSelectedLayers(current);
      } else if (canvasState.mode === CanvasMode.Resizing) {
        resizeSelectedLayer(current);
      } else if (canvasState.mode === CanvasMode.Pencil) {
        continueDrawing(current, e);
      } else if (
        canvasState.mode === CanvasMode.Inserting &&
        canvasState.origin
      ) {
        setCanvasState({
          ...canvasState,
          current,
        });
      }

      setMyPresence({ cursor: current });
    },
    [
      canvasState,
      camera,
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
  }, []);

  const onPointerDown = useCallback(
    (e: React.PointerEvent<SVGSVGElement>) => {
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
        setCanvasState({
          mode: CanvasMode.Inserting,
          layerType: canvasState.layerType,
          origin: point,
          current: point,
        });
        return;
      }

      if (canvasState.mode === CanvasMode.Pencil) {
        startDrawing(point, e.pressure);
        return;
      }

      setCanvasState({ origin: point, mode: CanvasMode.Pressing });
    },
    [camera, canvasState, isSpaceHeld, startDrawing],
  );

  const onPointerUp = useMutation(
    ({}, e: React.PointerEvent<SVGSVGElement>) => {
      const rect = e.currentTarget.getBoundingClientRect();
      const point = pointerEventToCanvasPoint(e, camera, rect);

      if (canvasState.mode === CanvasMode.Panning) {
        setCanvasState({ mode: CanvasMode.None });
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
        const dx = point.x - origin.x;
        const dy = point.y - origin.y;
        const dragged = Math.hypot(dx, dy) > 8;

        let bounds: XYWH;
        if (dragged) {
          bounds = {
            x: Math.min(origin.x, point.x),
            y: Math.min(origin.y, point.y),
            width: Math.max(20, Math.abs(dx)),
            height: Math.max(20, Math.abs(dy)),
          };
        } else {
          const def = getDefaultLayerDimensions(canvasState.layerType);
          bounds = {
            x: Math.round(point.x - def.width / 2),
            y: Math.round(point.y - def.height / 2),
            width: def.width,
            height: def.height,
          };
        }

        const newId = insertLayer(canvasState.layerType, bounds, {
          flipX: dragged ? point.x < origin.x : false,
          flipY: dragged ? point.y < origin.y : false,
        });

        if (
          newId &&
          (canvasState.layerType === LayerType.Note ||
            canvasState.layerType === LayerType.Text)
        ) {
          setEditingLayerId(newId);
        }
      } else {
        setCanvasState({ mode: CanvasMode.None });
      }

      history.resume();
    },
    [camera, canvasState, history, insertLayer, insertPath, unselectLayers],
  );

  const selections = useOthersMapped((other) => other.presence.selection);

  const onLayerPointerDown = useMutation(
    ({ self, setMyPresence }, e: React.PointerEvent, layerId: string) => {
      if (isSpaceHeld || e.button === 1) return;
      if (
        canvasState.mode === CanvasMode.Pencil ||
        canvasState.mode === CanvasMode.Inserting
      ) {
        return;
      }

      setEditingLayerId(null);
      history.pause();
      e.stopPropagation();

      const rect = getSvgRect();
      const point = pointerEventToCanvasPoint(e, camera, rect);

      if (e.shiftKey) {
        const currentSel = self.presence.selection;
        const nextSel = currentSel.includes(layerId)
          ? currentSel.filter((id) => id !== layerId)
          : [...currentSel, layerId];
        setMyPresence({ selection: nextSel }, { addToHistory: true });
      } else if (!self.presence.selection.includes(layerId)) {
        setMyPresence({ selection: [layerId] }, { addToHistory: true });
      }

      setCanvasState({ mode: CanvasMode.Translating, current: point });
    },
    [camera, canvasState.mode, getSvgRect, history, isSpaceHeld],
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
        case "Enter":
          if (selection.length === 1) {
            const target = layers[selection[0]];
            if (
              target &&
              !target.locked &&
              (target.type === LayerType.Note ||
                target.type === LayerType.Text ||
                target.type === LayerType.Frame)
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
    deleteLayers,
    duplicateSelection,
    fitToContent,
    history,
    layers,
    nudgeSelectedLayers,
    pasteLayers,
    resetZoom,
    selection,
    unselectLayers,
    zoomCenter,
  ]);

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
        if (e.dataTransfer.types.includes("Files")) e.preventDefault();
      }}
      onDrop={(e) => {
        e.preventDefault();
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

      <Info
        boardId={boardId}
        onExportPng={handleExportPng}
        onExportSvg={handleExportSvg}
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
        onChangeBoardTheme={(t) => setBoardAppearance({ boardTheme: t })}
        onChangeBoardPattern={(p) => setBoardAppearance({ boardPattern: p })}
        onOpenShortcuts={() => setShortcutsOpen(true)}
      />
      <ShortcutsModal open={shortcutsOpen} onOpenChange={setShortcutsOpen} />

      <svg
        ref={svgRef}
        className={`h-[100vh] w-[100vw] relative z-10 ${cursorClass}`}
        onWheel={onWheel}
        onPointerMove={onPointerMove}
        onPointerLeave={onPointerLeave}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
      >
        <g
          data-board-content="true"
          style={{
            transform: `translate(${camera.x}px, ${camera.y}px) scale(${camera.zoom})`,
            transformOrigin: "0 0",
          }}
        >
          {layerIds.map((layerId) => (
            <LayerPreview
              key={layerId}
              id={layerId}
              onLayerPointerDown={onLayerPointerDown}
              selectionColor={layerIdsToColorSelection[layerId]}
              isEditing={editingLayerId === layerId}
              onStartEdit={(id) => setEditingLayerId(id)}
              onStopEdit={() => setEditingLayerId(null)}
            />
          ))}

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
