import crypto from "node:crypto";
import { LAYER_TYPE, parseDsl } from "./parser.mjs";

function makeLayerId() {
  return `lyr_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;
}

function defaultDimensions(node) {
  switch (node.type) {
    case LAYER_TYPE.Note:
      return { width: 200, height: 180 };
    case LAYER_TYPE.Text:
      return { width: 240, height: 56 };
    case LAYER_TYPE.Rectangle:
      return { width: 180, height: 110 };
    case LAYER_TYPE.Ellipse:
      return { width: 140, height: 140 };
    case LAYER_TYPE.Shape:
      return { width: 180, height: 100 };
    case LAYER_TYPE.MindMapNode:
      return { width: 190, height: 56 };
    case LAYER_TYPE.Doc:
      return { width: 340, height: 260 };
    case LAYER_TYPE.DataGrid: {
      const colCount = Math.max(2, node.columns?.length || 3);
      const rowCount = Math.max(2, node.rows?.length || 3);
      return {
        width: Math.min(820, Math.max(420, colCount * 150)),
        height: Math.min(540, Math.max(220, 84 + rowCount * 42)),
      };
    }
    case LAYER_TYPE.Frame:
      return { width: 760, height: 480 };
    default:
      return { width: 180, height: 120 };
  }
}

export function buildShortIdIndex(layers, layerIds) {
  const byShort = new Map();
  for (const id of layerIds || []) {
    const l = layers?.[id];
    if (!l) continue;
    byShort.set(id, id);
    if (l.shortId) byShort.set(l.shortId, id);
  }
  return byShort;
}

export function computeBoundArrowGeometry(fromLayer, toLayer) {
  const fx = fromLayer.x + (fromLayer.width || 0) / 2;
  const fy = fromLayer.y + (fromLayer.height || 0) / 2;
  const tx = toLayer.x + (toLayer.width || 0) / 2;
  const ty = toLayer.y + (toLayer.height || 0) / 2;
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

/**
 * Applies parsed DSL (or raw DSL text) to existing board state.
 * Optional `layoutFn(parsed, existingState)` can assign clean coordinates before materializing.
 */
export async function applyDslToState(
  existingLayers = {},
  existingLayerIds = [],
  dslOrParsed,
  { mode = "patch", layoutFn = null } = {},
) {
  const parsed = typeof dslOrParsed === "string" ? parseDsl(dslOrParsed) : dslOrParsed;

  const layers = mode === "create" ? {} : { ...existingLayers };
  let layerIds = mode === "create" ? [] : [...existingLayerIds];
  const shortToLayerId = buildShortIdIndex(layers, layerIds);

  const stats = { created: 0, updated: 0, deleted: 0, warnings: [...parsed.warnings] };

  // Deletions first
  if (mode === "patch" && parsed.deletes.length > 0) {
    const deleteTargets = new Set();
    for (const delId of parsed.deletes) {
      const target = shortToLayerId.get(delId);
      if (target) deleteTargets.add(target);
    }
    for (const target of deleteTargets) {
      delete layers[target];
      stats.deleted += 1;
    }
    layerIds = layerIds.filter((id) => !deleteTargets.has(id));
  }

  // Materialize nodes
  const pendingCoords = [];
  for (const node of parsed.nodes) {
    const existingId = mode === "patch" ? shortToLayerId.get(node.shortId) : null;
    const id = existingId || makeLayerId();
    shortToLayerId.set(node.shortId, id);

    const dims = defaultDimensions(node);
    const prev = existingId ? layers[existingId] : null;

    const base = {
      type: node.type,
      x: node.coords?.x ?? prev?.x ?? 0,
      y: node.coords?.y ?? prev?.y ?? 0,
      width: node.coords?.width ?? prev?.width ?? dims.width,
      height: node.coords?.height ?? prev?.height ?? dims.height,
      fill: node.fill || prev?.fill || { r: 254, g: 240, b: 138 },
      shortId: node.shortId,
    };

    if (node.frameId) {
      base.frameId = shortToLayerId.get(node.frameId) || node.frameId;
    } else if (prev?.frameId) {
      base.frameId = prev.frameId;
    }

    if (node.value !== undefined) base.value = node.value;
    else if (prev?.value !== undefined) base.value = prev.value;

    if (node.fontSize !== undefined) base.fontSize = node.fontSize;
    else if (prev?.fontSize !== undefined) base.fontSize = prev.fontSize;

    if (node.tags) base.tags = node.tags;
    if (node.shapeKind) base.shapeKind = node.shapeKind;
    if (node.borderStyle) base.borderStyle = node.borderStyle;
    if (node.slideOrder !== undefined) base.slideOrder = node.slideOrder;
    if (node.speakerNotes !== undefined) base.speakerNotes = node.speakerNotes;

    if (node.type === LAYER_TYPE.MindMapNode) {
      base.rootId = shortToLayerId.get(node.rootId) || node.rootId;
      if (node.parentId) {
        base.parentId = shortToLayerId.get(node.parentId) || node.parentId;
      }
      if (node.collapsed !== undefined) base.collapsed = node.collapsed;
      if (node.side) base.side = node.side;
    }

    if (node.type === LAYER_TYPE.Doc) {
      base.title = node.title;
      base.markdown = node.markdown;
      base.previewMode = node.previewMode || prev?.previewMode || "card";
    }

    if (node.type === LAYER_TYPE.DataGrid) {
      base.title = node.title;
      base.activeView = node.activeView;
      base.columns = node.columns;
      base.rows = node.rows;
      if (node.groupByColumnId) base.groupByColumnId = node.groupByColumnId;
      if (node.dateColumnId) base.dateColumnId = node.dateColumnId;
    }

    layers[id] = base;
    if (!existingId) {
      // Keep frames behind their contents
      if (base.type === LAYER_TYPE.Frame) {
        layerIds.unshift(id);
      } else {
        layerIds.push(id);
      }
      stats.created += 1;
      if (!node.coords) pendingCoords.push(id);
    } else {
      stats.updated += 1;
    }
  }

  // Run auto-layout on newly created nodes without explicit coordinates
  if (layoutFn && pendingCoords.length > 0) {
    await layoutFn({
      layers,
      layerIds,
      pendingIds: pendingCoords,
      edges: parsed.edges,
      layout: parsed.layout,
      shortToLayerId,
    });
  } else if (pendingCoords.length > 0) {
    // Simple deterministic fallback grid if no layoutFn passed
    let col = 0;
    let row = 0;
    for (const id of pendingCoords) {
      const l = layers[id];
      if (!l || l.type === LAYER_TYPE.Frame) continue;
      l.x = 80 + col * 240;
      l.y = 80 + row * 220;
      col += 1;
      if (col >= 4) {
        col = 0;
        row += 1;
      }
    }
  }

  // Materialize edges (arrows)
  for (const edge of parsed.edges) {
    const startId = shortToLayerId.get(edge.fromId) || edge.fromId;
    const endId = shortToLayerId.get(edge.toId) || edge.toId;
    const startLayer = layers[startId];
    const endLayer = layers[endId];
    if (!startLayer || !endLayer) {
      stats.warnings.push(`Edge ${edge.fromId} -> ${edge.toId}: missing endpoint.`);
      continue;
    }

    // Check if matching bound arrow already exists in patch mode
    let existingArrowId = null;
    if (mode === "patch") {
      existingArrowId = layerIds.find((id) => {
        const l = layers[id];
        return (
          l?.type === LAYER_TYPE.Arrow &&
          l.startBindingId === startId &&
          l.endBindingId === endId
        );
      });
    }

    const geom = computeBoundArrowGeometry(startLayer, endLayer);
    const arrowId = existingArrowId || makeLayerId();
    layers[arrowId] = {
      type: LAYER_TYPE.Arrow,
      ...geom,
      fill: edge.fill || { r: 31, g: 41, b: 55 },
      arrowStyle: edge.arrowStyle || "straight",
      startHead: Boolean(edge.startHead),
      endHead: edge.endHead !== false,
      startBindingId: startId,
      endBindingId: endId,
      shortId: edge.shortId,
      ...(edge.label ? { label: edge.label } : {}),
    };

    if (!existingArrowId) {
      layerIds.push(arrowId);
      stats.created += 1;
    } else {
      stats.updated += 1;
    }
  }

  return { layers, layerIds, stats, shortToLayerId };
}
