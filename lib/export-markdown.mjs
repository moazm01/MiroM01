import { LAYER_TYPE } from "./dsl/parser.mjs";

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

function renderDataGridMarkdown(layer) {
  const cols = Array.isArray(layer.columns) ? layer.columns : [];
  if (cols.length === 0) return `### ${layer.title || "Table"}\n_(empty table)_`;
  const header = `| ${cols.map((c) => c.name).join(" | ")} |`;
  const sep = `| ${cols.map(() => "---").join(" | ")} |`;
  const rows = (layer.rows || []).map((r) => {
    const vals = cols.map((c) => String(r.cells?.[c.id] ?? "").replace(/\|/g, "/"));
    return `| ${vals.join(" | ")} |`;
  });
  return [`### ${layer.title || "Table"}`, header, sep, ...rows].join("\n");
}

function renderMindMapMarkdown(rootId, layers, layerIds) {
  const all = layerIds
    .map((id) => ({ id, layer: layers[id] }))
    .filter((x) => x.layer && x.layer.type === LAYER_TYPE.MindMapNode);

  const byParent = new Map();
  let root = null;
  for (const item of all) {
    if (item.id === rootId || (!item.layer.parentId && item.layer.rootId === rootId)) {
      if (!item.layer.parentId) root = item;
    }
    if (item.layer.parentId) {
      const arr = byParent.get(item.layer.parentId) || [];
      arr.push(item);
      byParent.set(item.layer.parentId, arr);
    }
  }
  if (!root) return "";

  const lines = [`### Mind Map: ${root.layer.value || "Central Topic"}`];
  const walk = (id, depth) => {
    const kids = byParent.get(id) || [];
    for (const k of kids) {
      lines.push(`${"  ".repeat(depth)}- ${k.layer.value || "Idea"}`);
      walk(k.id, depth + 1);
    }
  };
  walk(root.id, 0);
  return lines.join("\n");
}

/**
 * Exports an entire MiroM01 board (Frames, Docs, KaTeX, Mind Maps, Tables, Notes)
 * into clean Markdown suitable for Obsidian / Git vaults.
 * @param {string} title
 * @param {Record<string, any>} layers
 * @param {string[]} layerIds
 * @returns {string}
 */
export function boardToMarkdown(title, layers, layerIds) {
  const ids = Array.isArray(layerIds) ? layerIds : Object.keys(layers || {});
  const frames = ids
    .map((id, idx) => ({ id, layer: layers?.[id], idx }))
    .filter((x) => x.layer && x.layer.type === LAYER_TYPE.Frame)
    .sort((a, b) => (a.layer.slideOrder ?? a.idx) - (b.layer.slideOrder ?? b.idx));

  const sections = [`# ${title || "MiroM01 Board"}`];
  const rendered = new Set();

  const renderLayerBlock = (id, l) => {
    if (!l) return null;
    if (l.type === LAYER_TYPE.Doc) {
      return `### ${l.title || "Untitled Doc"}\n\n${(l.markdown || "").trim()}`;
    }
    if (l.type === LAYER_TYPE.DataGrid) {
      return renderDataGridMarkdown(l);
    }
    if (l.type === LAYER_TYPE.MindMapNode) {
      if (!l.parentId) return renderMindMapMarkdown(id, layers, ids);
      return null;
    }
    if (l.type === LAYER_TYPE.Note || l.type === LAYER_TYPE.Text || l.type === LAYER_TYPE.Shape) {
      const txt = (l.value || "").trim();
      if (!txt) return null;
      const tags = Array.isArray(l.tags) && l.tags.length > 0 ? ` (${l.tags.map((t) => `#${t}`).join(" ")})` : "";
      return `- ${txt.replace(/\n+/g, " ")}${tags}`;
    }
    return null;
  };

  frames.forEach((f, slideIdx) => {
    rendered.add(f.id);
    const frameHeading = `## ${slideIdx + 1}. ${f.layer.value || "Frame"}`;
    const block = [frameHeading];
    if (f.layer.speakerNotes && f.layer.speakerNotes.trim()) {
      block.push(`> **Speaker Notes:** ${f.layer.speakerNotes.trim()}`);
    }

    for (const id of ids) {
      if (rendered.has(id)) continue;
      const l = layers[id];
      if (!l || l.type === LAYER_TYPE.Frame || l.type === LAYER_TYPE.Arrow) continue;
      if (!isInsideFrame(l, { id: f.id, ...f.layer })) continue;
      const md = renderLayerBlock(id, l);
      if (md) block.push(md);
      rendered.add(id);
    }
    sections.push(block.join("\n\n"));
  });

  const looseBlocks = [];
  for (const id of ids) {
    if (rendered.has(id)) continue;
    const l = layers[id];
    if (!l || l.type === LAYER_TYPE.Frame || l.type === LAYER_TYPE.Arrow) continue;
    const md = renderLayerBlock(id, l);
    if (md) looseBlocks.push(md);
    rendered.add(id);
  }

  if (looseBlocks.length > 0) {
    if (frames.length > 0) sections.push(`## Canvas Notes & Artifacts\n\n${looseBlocks.join("\n\n")}`);
    else sections.push(looseBlocks.join("\n\n"));
  }

  return sections.join("\n\n---\n\n") + "\n";
}
