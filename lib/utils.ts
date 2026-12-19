import { type ClassValue, clsx } from "clsx";
import React from "react";
import { twMerge } from "tailwind-merge";

import {
  type Color,
  type Camera,
  type XYWH,
  Side,
  type Point,
  type PathLayer,
  LayerType,
} from "@/types/canvas";

const COLORS = ["#DC2626", "#D97706", "#059669", "#7C3AED", "#DB2777"];

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function connectionIdToColor(connectionId: number): string {
  return COLORS[connectionId % COLORS.length];
}

export function pointerEventToCanvasPoint(
  e: React.PointerEvent | { clientX: number; clientY: number },
  camera: Camera,
  rect?: DOMRect | null,
): Point {
  const left = rect ? rect.left : 0;
  const top = rect ? rect.top : 0;
  const zoom = camera.zoom || 1;
  return {
    x: Math.round((e.clientX - left - camera.x) / zoom),
    y: Math.round((e.clientY - top - camera.y) / zoom),
  };
}

export function colorToCSS(color: Color) {
  return `#${color.r.toString(16).padStart(2, "0")}${color.g
    .toString(16)
    .padStart(2, "0")}${color.b.toString(16).padStart(2, "0")}`;
}

export function hexToColor(hex: string): Color | null {
  const clean = hex.trim().replace(/^#/, "");
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return null;
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

export function resizeBounds(bounds: XYWH, corner: Side, point: Point): XYWH {
  const result = {
    x: bounds.x,
    y: bounds.y,
    width: bounds.width,
    height: bounds.height,
  };

  if ((corner & Side.Left) === Side.Left) {
    result.x = Math.min(point.x, bounds.x + bounds.width);
    result.width = Math.abs(bounds.x + bounds.width - point.x);
  }

  if ((corner & Side.Right) === Side.Right) {
    result.x = Math.min(point.x, bounds.x);
    result.width = Math.abs(point.x - bounds.x);
  }

  if ((corner & Side.Top) === Side.Top) {
    result.y = Math.min(point.y, bounds.y + bounds.height);
    result.height = Math.abs(bounds.y + bounds.height - point.y);
  }

  if ((corner & Side.Bottom) === Side.Bottom) {
    result.y = Math.min(point.y, bounds.y);
    result.height = Math.abs(point.y - bounds.y);
  }

  return result;
}

export function findIntersectingLayersWithRectangle(
  layerIds: readonly string[],
  layers: { readonly [id: string]: XYWH | undefined },
  a: Point,
  b: Point,
) {
  const rect = {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    width: Math.abs(a.x - b.x),
    height: Math.abs(a.y - b.y),
  };

  const ids = [];

  for (const layerId of layerIds) {
    const layer = layers[layerId];

    if (layer == null) continue;

    const { x, y, height, width } = layer;

    if (
      rect.x + rect.width > x &&
      rect.x < x + width &&
      rect.y + rect.height > y &&
      rect.y < y + height
    )
      ids.push(layerId);
  }

  return ids;
}

export function getContrastingTextColor(color: Color) {
  const luminance = 0.299 * color.r + 0.587 * color.g + 0.114 * color.b;

  return luminance > 182 ? "black" : "white";
}

export function penPointsToPathLayer(
  points: number[][],
  color: Color,
): PathLayer {
  if (points.length < 2)
    throw new Error("Cannot transform points with less than 2 points.");

  let left = Number.POSITIVE_INFINITY;
  let top = Number.POSITIVE_INFINITY;
  let right = Number.NEGATIVE_INFINITY;
  let bottom = Number.NEGATIVE_INFINITY;

  for (const point of points) {
    const [x, y] = point;

    if (left > x) left = x;
    if (top > y) top = y;
    if (right < x) right = x;
    if (bottom < y) bottom = y;
  }

  return {
    type: LayerType.Path,
    x: left,
    y: top,
    width: Math.max(1, right - left),
    height: Math.max(1, bottom - top),
    fill: color,
    points: points.map(([x, y, pressure]) => [x - left, y - top, pressure]),
  };
}

export function getSvgPathFromStroke(stroke: number[][]) {
  if (!stroke.length) return "";

  const d = stroke.reduce(
    (acc, [x0, y0], i, arr) => {
      const [x1, y1] = arr[(i + 1) % arr.length];
      acc.push(x0, y0, (x0 + x1) / 2, (y0 + y1) / 2);
      return acc;
    },
    ["M", ...stroke[0], "Q"],
  );

  d.push("Z");
  return d.join(" ");
}

export function getLayerAnchorPoints(layer: XYWH): Point[] {
  const cx = layer.x + layer.width / 2;
  const cy = layer.y + layer.height / 2;
  return [
    { x: cx, y: layer.y },
    { x: layer.x + layer.width, y: cy },
    { x: cx, y: layer.y + layer.height },
    { x: layer.x, y: cy },
  ];
}

export function findSnapTarget(
  point: Point,
  layers: Record<string, { type: LayerType } & XYWH>,
  layerIds: readonly string[],
  excludeIds: Set<string> = new Set(),
  threshold = 28,
): { layerId: string; point: Point } | null {
  let best: { layerId: string; point: Point; dist: number } | null = null;
  for (const id of layerIds) {
    if (excludeIds.has(id)) continue;
    const layer = layers[id];
    if (!layer) continue;
    if (
      layer.type === LayerType.Arrow ||
      layer.type === LayerType.Path ||
      layer.type === LayerType.Frame
    ) {
      continue;
    }
    const anchors = getLayerAnchorPoints(layer);
    for (const anchor of anchors) {
      const dist = Math.hypot(anchor.x - point.x, anchor.y - point.y);
      if (dist <= threshold && (!best || dist < best.dist)) {
        best = { layerId: id, point: anchor, dist };
      }
    }
    // Also snap if cursor is inside the layer bounding box
    if (
      point.x >= layer.x &&
      point.x <= layer.x + layer.width &&
      point.y >= layer.y &&
      point.y <= layer.y + layer.height
    ) {
      let closestAnchor = anchors[0];
      let minD = Infinity;
      for (const anchor of anchors) {
        const d = Math.hypot(anchor.x - point.x, anchor.y - point.y);
        if (d < minD) {
          minD = d;
          closestAnchor = anchor;
        }
      }
      if (!best || minD < best.dist) {
        best = { layerId: id, point: closestAnchor, dist: minD };
      }
    }
  }
  return best ? { layerId: best.layerId, point: best.point } : null;
}

export function computeBoundArrowBox(
  fromLayer: XYWH,
  toLayer: XYWH,
): { x: number; y: number; width: number; height: number; flipX: boolean; flipY: boolean } {
  const fx = fromLayer.x + fromLayer.width / 2;
  const fy = fromLayer.y + fromLayer.height / 2;
  const tx = toLayer.x + toLayer.width / 2;
  const ty = toLayer.y + toLayer.height / 2;
  const dx = tx - fx;
  const dy = ty - fy;

  let sx = fx;
  let sy = fy;
  let ex = tx;
  let ey = ty;

  if (Math.abs(dx) >= Math.abs(dy)) {
    sx = dx >= 0 ? fromLayer.x + fromLayer.width : fromLayer.x;
    ex = dx >= 0 ? toLayer.x : toLayer.x + toLayer.width;
  } else {
    sy = dy >= 0 ? fromLayer.y + fromLayer.height : fromLayer.y;
    ey = dy >= 0 ? toLayer.y : toLayer.y + toLayer.height;
  }

  return {
    x: Math.min(sx, ex),
    y: Math.min(sy, ey),
    width: Math.max(12, Math.abs(ex - sx)),
    height: Math.max(12, Math.abs(ey - sy)),
    flipX: ex < sx,
    flipY: ey < sy,
  };
}
