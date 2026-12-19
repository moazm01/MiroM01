import { COLOR_ALIASES, parseColorToken } from "./colors.mjs";

export const LAYER_TYPE = {
  Rectangle: 0,
  Ellipse: 1,
  Path: 2,
  Text: 3,
  Note: 4,
  Arrow: 5,
  Frame: 6,
  Image: 7,
  Shape: 8,
  MindMapNode: 9,
  Doc: 10,
  DataGrid: 11,
};

const VALID_SHAPES = new Set([
  "diamond",
  "roundedRect",
  "cylinder",
  "parallelogram",
  "hexagon",
  "cloud",
  "actor",
]);

function unquote(str) {
  if (!str) return "";
  const trimmed = str.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed
      .slice(1, -1)
      .replace(/\\n/g, "\n")
      .replace(/\\"/g, '"')
      .replace(/\\\\/g, "\\");
  }
  return trimmed;
}

function parseMetaBracket(rawMeta) {
  const result = {
    color: null,
    tags: [],
    options: {},
    flags: new Set(),
  };
  if (!rawMeta) return result;
  const parts = rawMeta
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
  for (const part of parts) {
    if (part.startsWith("#") && part.length > 1 && !/^#[0-9a-fA-F]{3,6}$/.test(part)) {
      result.tags.push(part.slice(1));
      continue;
    }
    const kv = part.match(/^([a-zA-Z_-]+)\s*:\s*(.+)$/);
    if (kv) {
      result.options[kv[1].toLowerCase()] = kv[2].trim();
      continue;
    }
    const maybeColor = parseColorToken(part, null);
    if (maybeColor) {
      result.color = maybeColor;
      continue;
    }
    result.flags.add(part.toLowerCase());
  }
  return result;
}

function parseHeaderLine(line) {
  // Extracts optional trailing { , optional [meta] , optional "quoted text"
  let rest = line.trim();
  const opensBlock = rest.endsWith("{");
  if (opensBlock) {
    rest = rest.slice(0, -1).trim();
  }

  let coords = null;
  const coordMatch = rest.match(/@\(\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)\s*\)\s*$/);
  if (coordMatch) {
    coords = {
      x: Number(coordMatch[1]),
      y: Number(coordMatch[2]),
      width: Number(coordMatch[3]),
      height: Number(coordMatch[4]),
    };
    rest = rest.slice(0, coordMatch.index).trim();
  }

  let metaRaw = null;
  const metaMatch = rest.match(/\[([^\]]*)\]\s*$/);
  if (metaMatch) {
    metaRaw = metaMatch[1];
    rest = rest.slice(0, metaMatch.index).trim();
  }

  // Extract quoted string if present
  let label = "";
  const quoteMatch = rest.match(/"((?:[^"\\]|\\.)*)"\s*$/);
  if (quoteMatch) {
    label = unquote(`"${quoteMatch[1]}"`);
    rest = rest.slice(0, quoteMatch.index).trim();
  }

  return {
    headTokens: rest.split(/\s+/).filter(Boolean),
    label,
    meta: parseMetaBracket(metaRaw),
    coords,
    opensBlock,
  };
}

function parseTableHeaderCell(rawCell) {
  const cell = rawCell.trim();
  const typeMatch = cell.match(/^(.*?)\s*\(([^)]+)\)\s*$/);
  if (!typeMatch) {
    const id = cell.toLowerCase().replace(/[^a-z0-9]+/g, "_") || "col";
    return { id, name: cell, type: "text" };
  }
  const name = typeMatch[1].trim();
  const spec = typeMatch[2].trim();
  const id = name.toLowerCase().replace(/[^a-z0-9]+/g, "_") || "col";
  const selectMatch = spec.match(/^select\s*:\s*(.+)$/i);
  if (selectMatch) {
    return {
      id,
      name,
      type: "select",
      options: selectMatch[1]
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
    };
  }
  const lower = spec.toLowerCase();
  const validTypes = new Set(["text", "select", "priority", "date", "checkbox", "link"]);
  return {
    id,
    name,
    type: validTypes.has(lower) ? lower : "text",
  };
}

function splitMarkdownRow(line) {
  const trimmed = line.trim();
  if (!trimmed.startsWith("|")) return null;
  const inner = trimmed.replace(/^\|/, "").replace(/\|$/, "");
  return inner.split("|").map((c) => c.trim());
}

export function parseDsl(dslText) {
  const lines = String(dslText || "").replace(/\r\n/g, "\n").split("\n");
  const nodes = [];
  const edges = [];
  const deletes = [];
  const warnings = [];
  let layout = "auto";

  const frameStack = [];
  let autoIdSeq = 1;
  const nextAutoId = (prefix) => `${prefix}_${autoIdSeq++}`;

  let i = 0;
  while (i < lines.length) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();
    i += 1;

    if (!trimmed || trimmed.startsWith("//")) continue;

    if (trimmed === "}") {
      if (frameStack.length > 0) frameStack.pop();
      continue;
    }

    if (trimmed.startsWith("@layout")) {
      const mode = trimmed.slice("@layout".length).trim().toLowerCase();
      if (["tree-right", "tree-down", "grid", "flowchart", "none", "auto"].includes(mode)) {
        layout = mode;
      } else {
        warnings.push(`Line ${i}: unknown @layout '${mode}', using 'auto'.`);
      }
      continue;
    }

    if (trimmed.startsWith("delete ")) {
      const ids = trimmed
        .slice("delete ".length)
        .split(/[\s,]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      deletes.push(...ids);
      continue;
    }

    // Edge line: a -> b "label" [meta] or a <-> b
    const edgeMatch = trimmed.match(
      /^([a-zA-Z0-9_-]+)\s*(<->|->|<-)\s*([a-zA-Z0-9_-]+)(.*)$/,
    );
    if (edgeMatch) {
      const [, rawFrom, arrowOp, rawTo, tail] = edgeMatch;
      const fromId = arrowOp === "<-" ? rawTo : rawFrom;
      const toId = arrowOp === "<-" ? rawFrom : rawTo;
      const parsedTail = parseHeaderLine(tail);
      const arrowStyle = parsedTail.meta.flags.has("curved")
        ? "curved"
        : parsedTail.meta.flags.has("elbow")
          ? "elbow"
          : "straight";
      edges.push({
        shortId: `e_${fromId}_${toId}`,
        fromId,
        toId,
        label: parsedTail.label || undefined,
        arrowStyle,
        startHead: arrowOp === "<->",
        endHead: !parsedTail.meta.flags.has("none"),
        fill: parsedTail.meta.color || { r: 31, g: 41, b: 55 },
        frameId: frameStack[frameStack.length - 1] || undefined,
      });
      continue;
    }

    const header = parseHeaderLine(trimmed);
    const kind = (header.headTokens[0] || "").toLowerCase();
    const currentFrameId = frameStack[frameStack.length - 1] || undefined;

    if (kind === "frame") {
      const shortId = header.headTokens[1] || nextAutoId("f");
      nodes.push({
        shortId,
        type: LAYER_TYPE.Frame,
        value: header.label || shortId,
        fill: header.meta.color || { r: 59, g: 130, b: 246 },
        coords: header.coords,
        slideOrder: header.meta.options.order ? Number(header.meta.options.order) : undefined,
        speakerNotes: header.meta.options.notes ? unquote(header.meta.options.notes) : undefined,
        frameId: currentFrameId,
      });
      if (header.opensBlock) {
        frameStack.push(shortId);
      }
      continue;
    }

    if (kind === "note") {
      const shortId = header.headTokens[1] || nextAutoId("n");
      nodes.push({
        shortId,
        type: LAYER_TYPE.Note,
        value: header.label,
        fill: header.meta.color || { ...COLOR_ALIASES.yellow },
        tags: header.meta.tags.length > 0 ? header.meta.tags : undefined,
        coords: header.coords,
        frameId: currentFrameId,
      });
      continue;
    }

    if (kind === "text") {
      const shortId = header.headTokens[1] || nextAutoId("t");
      const fontSize = header.meta.options.size ? Number(header.meta.options.size) : undefined;
      nodes.push({
        shortId,
        type: LAYER_TYPE.Text,
        value: header.label,
        fill: header.meta.color || { r: 17, g: 24, b: 39 },
        fontSize: Number.isFinite(fontSize) ? fontSize : undefined,
        coords: header.coords,
        frameId: currentFrameId,
      });
      continue;
    }

    if (kind === "rect" || kind === "rectangle") {
      const shortId = header.headTokens[1] || nextAutoId("r");
      nodes.push({
        shortId,
        type: LAYER_TYPE.Rectangle,
        value: header.label,
        fill: header.meta.color || { ...COLOR_ALIASES.blue },
        coords: header.coords,
        frameId: currentFrameId,
      });
      continue;
    }

    if (kind === "ellipse" || kind === "circle") {
      const shortId = header.headTokens[1] || nextAutoId("c");
      nodes.push({
        shortId,
        type: LAYER_TYPE.Ellipse,
        value: header.label,
        fill: header.meta.color || { ...COLOR_ALIASES.green },
        coords: header.coords,
        frameId: currentFrameId,
      });
      continue;
    }

    if (kind === "shape") {
      const shortId = header.headTokens[1] || nextAutoId("s");
      const rawShapeKind = header.headTokens[2] || "roundedRect";
      const shapeKind = VALID_SHAPES.has(rawShapeKind) ? rawShapeKind : "roundedRect";
      const borderStyle = header.meta.flags.has("dashed")
        ? "dashed"
        : header.meta.flags.has("dotted")
          ? "dotted"
          : "solid";
      nodes.push({
        shortId,
        type: LAYER_TYPE.Shape,
        shapeKind,
        borderStyle,
        value: header.label,
        fill: header.meta.color || { ...COLOR_ALIASES.indigo },
        coords: header.coords,
        frameId: currentFrameId,
      });
      continue;
    }

    if (kind === "doc") {
      const shortId = header.headTokens[1] || nextAutoId("d");
      const title = header.label || "Untitled Doc";
      let mdLines = [];
      if (header.opensBlock) {
        let braceDepth = 1;
        while (i < lines.length && braceDepth > 0) {
          const docLine = lines[i++];
          if (docLine.trim() === "}") {
            braceDepth -= 1;
            if (braceDepth === 0) break;
          }
          mdLines.push(docLine);
        }
        // Dedent common leading spaces
        const nonEmpty = mdLines.filter((l) => l.trim().length > 0);
        const minIndent = nonEmpty.reduce((min, l) => {
          const m = l.match(/^(\s*)/);
          return Math.min(min, m ? m[1].length : 0);
        }, Infinity);
        if (Number.isFinite(minIndent) && minIndent > 0) {
          mdLines = mdLines.map((l) => l.slice(minIndent));
        }
      }
      nodes.push({
        shortId,
        type: LAYER_TYPE.Doc,
        title,
        markdown: mdLines.join("\n").trim(),
        fill: header.meta.color || { ...COLOR_ALIASES.white },
        previewMode: header.meta.flags.has("expanded") ? "expanded" : "card",
        coords: header.coords,
        frameId: currentFrameId,
      });
      continue;
    }

    if (kind === "mindmap") {
      const rootId = header.headTokens[1] || nextAutoId("mm");
      const rootColor = header.meta.color || { ...COLOR_ALIASES.purple };
      nodes.push({
        shortId: rootId,
        type: LAYER_TYPE.MindMapNode,
        rootId,
        value: header.label || rootId,
        fill: rootColor,
        coords: header.coords,
        frameId: currentFrameId,
      });

      if (header.opensBlock) {
        const indentStack = [{ indent: -1, id: rootId }];
        while (i < lines.length) {
          const mmLine = lines[i++];
          const mmTrim = mmLine.trim();
          if (mmTrim === "}") break;
          if (!mmTrim || mmTrim.startsWith("//")) continue;
          const indent = mmLine.search(/\S/);
          const itemLine = mmTrim.replace(/^[-*]\s+/, "");
          const itemHeader = parseHeaderLine(itemLine);
          let nodeId = itemHeader.headTokens[0];
          let nodeLabel = itemHeader.label;
          if (!nodeLabel && itemHeader.headTokens.length > 0) {
            // Support `- "Just quoted"` or `- id "Label"`
            nodeLabel = itemHeader.headTokens.join(" ");
            nodeId = nextAutoId("mm");
          }
          if (!nodeId) nodeId = nextAutoId("mm");

          while (indentStack.length > 1 && indentStack[indentStack.length - 1].indent >= indent) {
            indentStack.pop();
          }
          const parentId = indentStack[indentStack.length - 1].id;
          nodes.push({
            shortId: nodeId,
            type: LAYER_TYPE.MindMapNode,
            rootId,
            parentId,
            value: nodeLabel || nodeId,
            fill: itemHeader.meta.color || rootColor,
            collapsed: itemHeader.meta.flags.has("collapsed") ? true : undefined,
            side: itemHeader.meta.flags.has("left")
              ? "left"
              : itemHeader.meta.flags.has("right")
                ? "right"
                : undefined,
            coords: itemHeader.coords,
            frameId: currentFrameId,
          });
          indentStack.push({ indent, id: nodeId });
        }
      }
      continue;
    }

    if (kind === "table") {
      const shortId = header.headTokens[1] || nextAutoId("tbl");
      const title = header.label || "Untitled Table";
      const activeView = ["table", "kanban", "timeline"].includes(header.meta.options.view)
        ? header.meta.options.view
        : "table";
      const tableLines = [];
      if (header.opensBlock) {
        while (i < lines.length) {
          const tLine = lines[i++];
          const tTrim = tLine.trim();
          if (tTrim === "}") break;
          if (tTrim.startsWith("|")) tableLines.push(tTrim);
        }
      }

      const columns = [];
      const rows = [];
      if (tableLines.length > 0) {
        const headerCells = splitMarkdownRow(tableLines[0]) || [];
        for (const hc of headerCells) {
          columns.push(parseTableHeaderCell(hc));
        }
        for (let rIdx = 1; rIdx < tableLines.length; rIdx++) {
          const cells = splitMarkdownRow(tableLines[rIdx]);
          if (!cells) continue;
          // Skip markdown separator row `| --- | --- |`
          if (cells.every((c) => /^:?-+:?$/.test(c))) continue;
          const cellObj = {};
          columns.forEach((col, cIdx) => {
            const rawVal = cells[cIdx] ?? "";
            if (col.type === "checkbox") {
              cellObj[col.id] = /^(true|yes|x|1|\[x\])$/i.test(rawVal);
            } else {
              cellObj[col.id] = rawVal;
            }
          });
          rows.push({ id: `row_${rIdx}`, cells: cellObj });
        }
      }

      const groupCol = header.meta.options.group
        ? columns.find(
            (c) =>
              c.name.toLowerCase() === header.meta.options.group.toLowerCase() ||
              c.id === header.meta.options.group.toLowerCase(),
          )?.id
        : columns.find((c) => c.type === "select")?.id;

      const dateCol = header.meta.options.date
        ? columns.find(
            (c) =>
              c.name.toLowerCase() === header.meta.options.date.toLowerCase() ||
              c.id === header.meta.options.date.toLowerCase(),
          )?.id
        : columns.find((c) => c.type === "date")?.id;

      nodes.push({
        shortId,
        type: LAYER_TYPE.DataGrid,
        title,
        activeView,
        columns,
        rows,
        groupByColumnId: groupCol,
        dateColumnId: dateCol,
        fill: header.meta.color || { ...COLOR_ALIASES.white },
        coords: header.coords,
        frameId: currentFrameId,
      });
      continue;
    }

    warnings.push(`Line ${i}: unrecognized statement '${trimmed.slice(0, 60)}'.`);
  }

  return { layout, nodes, edges, deletes, warnings };
}
