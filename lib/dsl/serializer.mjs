import { formatColorToken } from "./colors.mjs";
import { LAYER_TYPE } from "./parser.mjs";

function escapeQuote(str) {
  return String(str || "")
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"')
    .replace(/\n/g, "\\n");
}

function getId(layer, fallbackId) {
  return layer.shortId || fallbackId;
}

function formatCoords(layer, includeCoords) {
  if (!includeCoords) return "";
  return ` @(${Math.round(layer.x)},${Math.round(layer.y)},${Math.round(layer.width)},${Math.round(layer.height)})`;
}

function isInsideFrame(layer, frame) {
  if (layer.frameId) return layer.frameId === frame.id || layer.frameId === frame.shortId;
  const cx = layer.x + (layer.width || 0) / 2;
  const cy = layer.y + (layer.height || 0) / 2;
  return (
    cx >= frame.x &&
    cx <= frame.x + frame.width &&
    cy >= frame.y &&
    cy <= frame.y + frame.height
  );
}

function serializeNode(id, layer, includeCoords, indent = "") {
  const shortId = getId(layer, id);
  const color = formatColorToken(layer.fill);
  const coords = formatCoords(layer, includeCoords);

  switch (layer.type) {
    case LAYER_TYPE.Note: {
      const tags = Array.isArray(layer.tags) ? layer.tags.map((t) => `#${t}`) : [];
      const meta = [color, ...tags].join(", ");
      return `${indent}note ${shortId} "${escapeQuote(layer.value || "")}" [${meta}]${coords}`;
    }
    case LAYER_TYPE.Text: {
      const opts = [color];
      if (layer.fontSize && layer.fontSize !== 20) opts.push(`size:${layer.fontSize}`);
      return `${indent}text ${shortId} "${escapeQuote(layer.value || "")}" [${opts.join(", ")}]${coords}`;
    }
    case LAYER_TYPE.Rectangle:
      return `${indent}rect ${shortId} "${escapeQuote(layer.value || "")}" [${color}]${coords}`;
    case LAYER_TYPE.Ellipse:
      return `${indent}ellipse ${shortId} "${escapeQuote(layer.value || "")}" [${color}]${coords}`;
    case LAYER_TYPE.Shape: {
      const opts = [color];
      if (layer.borderStyle && layer.borderStyle !== "solid") opts.push(layer.borderStyle);
      return `${indent}shape ${shortId} ${layer.shapeKind || "roundedRect"} "${escapeQuote(layer.value || "")}" [${opts.join(", ")}]${coords}`;
    }
    case LAYER_TYPE.Doc: {
      const opts = [color];
      if (layer.previewMode === "expanded") opts.push("expanded");
      const lines = [`${indent}doc ${shortId} "${escapeQuote(layer.title || "Untitled Doc")}" [${opts.join(", ")}]${coords} {`];
      const bodyLines = String(layer.markdown || "").split("\n");
      for (const bl of bodyLines) {
        lines.push(`${indent}  ${bl}`);
      }
      lines.push(`${indent}}`);
      return lines.join("\n");
    }
    case LAYER_TYPE.DataGrid: {
      const opts = [];
      if (layer.activeView && layer.activeView !== "table") opts.push(`view:${layer.activeView}`);
      if (layer.groupByColumnId) opts.push(`group:${layer.groupByColumnId}`);
      if (layer.dateColumnId) opts.push(`date:${layer.dateColumnId}`);
      const metaStr = opts.length > 0 ? ` [${opts.join(", ")}]` : "";
      const lines = [`${indent}table ${shortId} "${escapeQuote(layer.title || "Untitled Table")}"${metaStr}${coords} {`];
      const cols = Array.isArray(layer.columns) ? layer.columns : [];
      if (cols.length > 0) {
        const header = cols
          .map((c) => {
            if (c.type === "select" && Array.isArray(c.options) && c.options.length > 0) {
              return `${c.name} (select: ${c.options.join(", ")})`;
            }
            return c.type && c.type !== "text" ? `${c.name} (${c.type})` : c.name;
          })
          .join(" | ");
        lines.push(`${indent}  | ${header} |`);
        lines.push(`${indent}  | ${cols.map(() => "---").join(" | ")} |`);
        for (const row of layer.rows || []) {
          const vals = cols.map((c) => {
            const v = row.cells?.[c.id];
            if (typeof v === "boolean") return v ? "true" : "false";
            return String(v ?? "").replace(/\|/g, "/");
          });
          lines.push(`${indent}  | ${vals.join(" | ")} |`);
        }
      }
      lines.push(`${indent}}`);
      return lines.join("\n");
    }
    case LAYER_TYPE.Image:
      return `${indent}// image ${shortId} (${layer.src})${coords}`;
    case LAYER_TYPE.Path:
      return `${indent}// drawing ${shortId}${coords}`;
    default:
      return null;
  }
}

export function serializeDsl(
  layers,
  layerIds,
  { includeCoords = false, scopeIds = null, frameId = null } = {},
) {
  const allIds = Array.isArray(layerIds) ? layerIds : Object.keys(layers || {});
  const allowedSet = Array.isArray(scopeIds) ? new Set(scopeIds) : null;

  const frames = [];
  const mindMapRoots = new Map();
  const mindMapChildren = new Map();
  const arrows = [];
  const idToShort = new Map();

  for (const id of allIds) {
    const l = layers[id];
    if (!l) continue;
    idToShort.set(id, getId(l, id));
  }

  for (const id of allIds) {
    const l = layers[id];
    if (!l) continue;
    if (l.type === LAYER_TYPE.Frame) {
      frames.push({ id, shortId: getId(l, id), ...l });
    } else if (l.type === LAYER_TYPE.Arrow) {
      arrows.push({ id, ...l });
    } else if (l.type === LAYER_TYPE.MindMapNode) {
      const rootKey = l.rootId || getId(l, id);
      if (!l.parentId) {
        mindMapRoots.set(rootKey, { id, ...l });
      } else {
        const list = mindMapChildren.get(l.parentId) || [];
        list.push({ id, ...l });
        mindMapChildren.set(l.parentId, list);
      }
    }
  }

  const renderMindMap = (rootNode, indent) => {
    const rootShort = getId(rootNode, rootNode.id);
    const out = [
      `${indent}mindmap ${rootShort} "${escapeQuote(rootNode.value || rootShort)}" [${formatColorToken(rootNode.fill)}] {`,
    ];
    const walk = (parentKey, depth) => {
      const pad = indent + "  ".repeat(depth);
      const kids = mindMapChildren.get(parentKey) || [];
      for (const kid of kids) {
        const kShort = getId(kid, kid.id);
        const flags = [formatColorToken(kid.fill)];
        if (kid.collapsed) flags.push("collapsed");
        if (kid.side) flags.push(kid.side);
        out.push(`${pad}- ${kShort} "${escapeQuote(kid.value || "")}" [${flags.join(", ")}]`);
        walk(kid.id, depth + 1);
        if (kid.shortId && kid.shortId !== kid.id) walk(kid.shortId, depth + 1);
      }
    };
    walk(rootNode.id, 1);
    if (rootNode.shortId && rootNode.shortId !== rootNode.id) walk(rootNode.shortId, 1);
    out.push(`${indent}}`);
    return out.join("\n");
  };

  const renderedIds = new Set();
  const sections = [];

  const targetFrames = frameId
    ? frames.filter((f) => f.id === frameId || f.shortId === frameId)
    : frames;

  for (const frame of targetFrames) {
    if (allowedSet && !allowedSet.has(frame.id) && !frameId) continue;
    renderedIds.add(frame.id);
    const opts = [formatColorToken(frame.fill)];
    if (Number.isFinite(frame.slideOrder)) opts.push(`order:${frame.slideOrder}`);
    const lines = [
      `frame ${frame.shortId} "${escapeQuote(frame.value || frame.shortId)}" [${opts.join(", ")}]${formatCoords(frame, includeCoords)} {`,
    ];

    for (const id of allIds) {
      if (renderedIds.has(id)) continue;
      const l = layers[id];
      if (!l || l.type === LAYER_TYPE.Frame || l.type === LAYER_TYPE.Arrow) continue;
      if (allowedSet && !allowedSet.has(id)) continue;
      if (!isInsideFrame(l, frame)) continue;

      if (l.type === LAYER_TYPE.MindMapNode) {
        if (!l.parentId) {
          lines.push(renderMindMap({ id, ...l }, "  "));
          renderedIds.add(id);
        }
        continue;
      }
      const line = serializeNode(id, l, includeCoords, "  ");
      if (line) {
        lines.push(line);
        renderedIds.add(id);
      }
    }

    // Arrows inside frame
    for (const a of arrows) {
      if (renderedIds.has(a.id)) continue;
      if (allowedSet && !allowedSet.has(a.id)) continue;
      if (!isInsideFrame(a, frame)) continue;
      const fromShort = a.startBindingId ? idToShort.get(a.startBindingId) || a.startBindingId : null;
      const toShort = a.endBindingId ? idToShort.get(a.endBindingId) || a.endBindingId : null;
      if (fromShort && toShort) {
        const op = a.startHead ? "<->" : "->";
        const lbl = a.label ? ` "${escapeQuote(a.label)}"` : "";
        const style = a.arrowStyle && a.arrowStyle !== "straight" ? ` [${a.arrowStyle}]` : "";
        lines.push(`  ${fromShort} ${op} ${toShort}${lbl}${style}`);
        renderedIds.add(a.id);
      }
    }

    lines.push("}");
    sections.push(lines.join("\n"));
  }

  // Remaining top-level items (if not filtered to a single frame)
  if (!frameId) {
    for (const id of allIds) {
      if (renderedIds.has(id)) continue;
      if (allowedSet && !allowedSet.has(id)) continue;
      const l = layers[id];
      if (!l || l.type === LAYER_TYPE.Frame || l.type === LAYER_TYPE.Arrow) continue;
      if (l.type === LAYER_TYPE.MindMapNode) {
        if (!l.parentId) {
          sections.push(renderMindMap({ id, ...l }, ""));
          renderedIds.add(id);
        }
        continue;
      }
      const line = serializeNode(id, l, includeCoords, "");
      if (line) {
        sections.push(line);
        renderedIds.add(id);
      }
    }

    for (const a of arrows) {
      if (renderedIds.has(a.id)) continue;
      if (allowedSet && !allowedSet.has(a.id)) continue;
      const fromShort = a.startBindingId ? idToShort.get(a.startBindingId) || a.startBindingId : null;
      const toShort = a.endBindingId ? idToShort.get(a.endBindingId) || a.endBindingId : null;
      if (fromShort && toShort) {
        const op = a.startHead ? "<->" : "->";
        const lbl = a.label ? ` "${escapeQuote(a.label)}"` : "";
        const style = a.arrowStyle && a.arrowStyle !== "straight" ? ` [${a.arrowStyle}]` : "";
        sections.push(`${fromShort} ${op} ${toShort}${lbl}${style}`);
        renderedIds.add(a.id);
      }
    }
  }

  return sections.join("\n");
}

export function buildBoardOutline(board, layers, layerIds) {
  const frames = [];
  const docs = [];
  const tables = [];
  const mindMaps = [];
  const counts = {};

  for (const id of layerIds || []) {
    const l = layers?.[id];
    if (!l) continue;
    counts[l.type] = (counts[l.type] || 0) + 1;
    const shortId = getId(l, id);
    if (l.type === LAYER_TYPE.Frame) {
      frames.push({ id: shortId, layerId: id, title: l.value || shortId, slideOrder: l.slideOrder ?? null });
    } else if (l.type === LAYER_TYPE.Doc) {
      docs.push({ id: shortId, layerId: id, title: l.title || "Untitled Doc" });
    } else if (l.type === LAYER_TYPE.DataGrid) {
      tables.push({
        id: shortId,
        layerId: id,
        title: l.title || "Untitled Table",
        view: l.activeView || "table",
        rowCount: Array.isArray(l.rows) ? l.rows.length : 0,
      });
    } else if (l.type === LAYER_TYPE.MindMapNode && !l.parentId) {
      mindMaps.push({ id: shortId, layerId: id, rootTopic: l.value || shortId });
    }
  }

  return {
    boardId: board.id || board._id,
    title: board.title,
    totalLayers: (layerIds || []).length,
    frames,
    docs,
    tables,
    mindMaps,
    typeCounts: counts,
  };
}
