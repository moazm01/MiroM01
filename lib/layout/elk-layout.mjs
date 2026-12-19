import ELK from "elkjs/lib/elk.bundled.js";
import { LAYER_TYPE } from "../dsl/parser.mjs";

const elk = new ELK();

function getExistingBounds(layers, layerIds, excludeSet) {
  let maxX = 0;
  let minX = Infinity;
  let minY = Infinity;
  let hasAny = false;

  for (const id of layerIds) {
    if (excludeSet.has(id)) continue;
    const l = layers[id];
    if (!l) continue;
    hasAny = true;
    minX = Math.min(minX, l.x);
    minY = Math.min(minY, l.y);
    maxX = Math.max(maxX, l.x + (l.width || 0));
  }

  if (!hasAny) return { startX: 80, startY: 80 };
  return { startX: Math.round(maxX + 120), startY: Math.round(minY) };
}

function getLayoutOptions(mode, hasMindMap, hasEdges) {
  const effective =
    mode === "auto"
      ? hasMindMap
        ? "tree-right"
        : hasEdges
          ? "flowchart"
          : "grid"
      : mode;

  if (effective === "tree-right" || effective === "flowchart") {
    return {
      effective,
      elkOptions: {
        "elk.algorithm": "layered",
        "elk.direction": "RIGHT",
        "elk.spacing.nodeNode": "44",
        "elk.layered.spacing.nodeNodeBetweenLayers": "84",
        "elk.layered.nodePlacement.strategy": "SIMPLE",
      },
    };
  }
  if (effective === "tree-down") {
    return {
      effective,
      elkOptions: {
        "elk.algorithm": "layered",
        "elk.direction": "DOWN",
        "elk.spacing.nodeNode": "44",
        "elk.layered.spacing.nodeNodeBetweenLayers": "76",
      },
    };
  }
  return {
    effective: "grid",
    elkOptions: {
      "elk.algorithm": "box",
      "elk.spacing.nodeNode": "40",
    },
  };
}

async function layoutGroup(nodeIds, layers, edges, mode, shortToLayerId) {
  if (nodeIds.length === 0) return { width: 0, height: 0 };

  const nodeSet = new Set(nodeIds);
  const hasMindMap = nodeIds.some((id) => layers[id]?.type === LAYER_TYPE.MindMapNode);

  const elkEdges = [];
  let eSeq = 0;

  // Add MindMap parent->child hierarchy edges
  for (const id of nodeIds) {
    const l = layers[id];
    if (l?.type === LAYER_TYPE.MindMapNode && l.parentId && nodeSet.has(l.parentId)) {
      elkEdges.push({
        id: `mm_${eSeq++}`,
        sources: [l.parentId],
        targets: [id],
      });
    }
  }

  // Add explicit DSL edges
  for (const edge of edges || []) {
    const s = shortToLayerId.get(edge.fromId) || edge.fromId;
    const t = shortToLayerId.get(edge.toId) || edge.toId;
    if (nodeSet.has(s) && nodeSet.has(t) && s !== t) {
      elkEdges.push({
        id: `e_${eSeq++}`,
        sources: [s],
        targets: [t],
      });
    }
  }

  const { effective, elkOptions } = getLayoutOptions(
    mode,
    hasMindMap,
    elkEdges.length > 0,
  );

  // Fast deterministic grid for pure grid mode
  if (effective === "grid") {
    const cols = Math.min(4, Math.max(1, Math.ceil(Math.sqrt(nodeIds.length))));
    const gapX = 40;
    const gapY = 40;
    let curX = 0;
    let curY = 0;
    let rowMaxH = 0;
    let maxW = 0;

    nodeIds.forEach((id, idx) => {
      const l = layers[id];
      const w = l.width || 180;
      const h = l.height || 120;
      if (idx > 0 && idx % cols === 0) {
        curX = 0;
        curY += rowMaxH + gapY;
        rowMaxH = 0;
      }
      l.x = curX;
      l.y = curY;
      curX += w + gapX;
      rowMaxH = Math.max(rowMaxH, h);
      maxW = Math.max(maxW, curX - gapX);
    });

    return { width: maxW, height: curY + rowMaxH };
  }

  const graph = {
    id: "root",
    layoutOptions: elkOptions,
    children: nodeIds.map((id) => ({
      id,
      width: Math.max(40, layers[id]?.width || 180),
      height: Math.max(30, layers[id]?.height || 100),
    })),
    edges: elkEdges,
  };

  const laidOut = await elk.layout(graph);
  for (const child of laidOut.children || []) {
    const l = layers[child.id];
    if (l) {
      l.x = Math.round(child.x ?? 0);
      l.y = Math.round(child.y ?? 0);
    }
  }

  return {
    width: Math.round(laidOut.width || 600),
    height: Math.round(laidOut.height || 400),
  };
}

export async function runElkAutoLayout({
  layers,
  layerIds,
  pendingIds,
  edges,
  layout = "auto",
  shortToLayerId,
}) {
  if (!pendingIds || pendingIds.length === 0 || layout === "none") return;

  const pendingSet = new Set(pendingIds);
  const { startX, startY } = getExistingBounds(layers, layerIds, pendingSet);

  const frameIds = pendingIds.filter((id) => layers[id]?.type === LAYER_TYPE.Frame);
  const frameSet = new Set(frameIds);

  const byFrame = new Map();
  const topLevelNodes = [];

  for (const id of pendingIds) {
    if (frameSet.has(id)) {
      if (!byFrame.has(id)) byFrame.set(id, []);
      continue;
    }
    const l = layers[id];
    if (!l) continue;
    if (l.frameId && frameSet.has(l.frameId)) {
      const list = byFrame.get(l.frameId) || [];
      list.push(id);
      byFrame.set(l.frameId, list);
    } else {
      topLevelNodes.push(id);
    }
  }

  let cursorX = startX;
  const cursorY = startY;

  // Lay out each new frame + its children
  for (const fId of frameIds) {
    const frame = layers[fId];
    const children = byFrame.get(fId) || [];
    const bounds = await layoutGroup(children, layers, edges, layout, shortToLayerId);

    const padX = 44;
    const padTop = 64;
    const padBottom = 44;

    frame.x = cursorX;
    frame.y = cursorY;
    frame.width = Math.max(frame.width || 400, bounds.width + padX * 2);
    frame.height = Math.max(frame.height || 260, bounds.height + padTop + padBottom);

    for (const cId of children) {
      layers[cId].x += frame.x + padX;
      layers[cId].y += frame.y + padTop;
    }

    cursorX += frame.width + 80;
  }

  // Lay out top-level non-frame nodes
  if (topLevelNodes.length > 0) {
    await layoutGroup(topLevelNodes, layers, edges, layout, shortToLayerId);
    for (const id of topLevelNodes) {
      layers[id].x += cursorX;
      layers[id].y += cursorY;
    }
  }
}
