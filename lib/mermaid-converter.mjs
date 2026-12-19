import { LAYER_TYPE } from "./dsl/parser.mjs";

export function isMermaidText(text) {
  if (!text || typeof text !== "string") return false;
  const firstLine = text
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((l) => l.trim())
    .find((l) => l.length > 0 && !l.startsWith("%%"));
  if (!firstLine) return false;
  return /^(flowchart|graph|mindmap|sequenceDiagram)\b/i.test(firstLine);
}

function escapeLabel(str) {
  return String(str || "").replace(/"/g, '\\"').replace(/\n/g, " ");
}

function safeId(raw, fallback = "n") {
  const clean = String(raw || "").replace(/[^a-zA-Z0-9_-]/g, "_");
  return clean || fallback;
}

export function mermaidToMiroDsl(mermaidCode, { frameTitle = null } = {}) {
  const lines = String(mermaidCode || "")
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((l) => l.replace(/%%.*$/, ""))
    .filter((l) => l.trim().length > 0);

  if (lines.length === 0) return "";

  const header = lines[0].trim();
  const lowerHeader = header.toLowerCase();

  // 1. Mindmap
  if (lowerHeader.startsWith("mindmap")) {
    const out = [];
    let rootFound = false;
    let seq = 1;
    for (let i = 1; i < lines.length; i++) {
      const raw = lines[i];
      const indent = Math.max(0, raw.search(/\S/));
      let label = raw.trim().replace(/^root\b/, "").trim();
      label = label.replace(/^(\(\(|\[\[|\[\(|{{|[(\[{])+/, "").replace(/(\)\)|\]\]|\)\]|}}|[)\]}])+$/, "").trim();
      if (!label) continue;
      if (!rootFound) {
        out.push(`mindmap mm_${seq++} "${escapeLabel(label)}" [purple] {`);
        rootFound = true;
      } else {
        const pad = " ".repeat(Math.max(2, indent));
        out.push(`${pad}- mm_${seq++} "${escapeLabel(label)}"`);
      }
    }
    if (rootFound) out.push("}");
    return out.join("\n");
  }

  // 2. Sequence Diagram -> actors + ordered steps
  if (lowerHeader.startsWith("sequencediagram")) {
    const participants = new Map();
    const edges = [];
    let pSeq = 1;
    for (let i = 1; i < lines.length; i++) {
      const t = lines[i].trim();
      const partMatch = t.match(/^(?:participant|actor)\s+([a-zA-Z0-9_-]+)(?:\s+as\s+(.+))?$/i);
      if (partMatch) {
        const id = safeId(partMatch[1], `p_${pSeq++}`);
        const label = (partMatch[2] || partMatch[1]).trim();
        participants.set(id, { id, label, isActor: /^actor/i.test(t) });
        continue;
      }
      const msgMatch = t.match(/^([a-zA-Z0-9_-]+)\s*(->>|-->>|->|-->)\s*([a-zA-Z0-9_-]+)\s*:\s*(.+)$/);
      if (msgMatch) {
        const [, fromRaw, arrow, toRaw, label] = msgMatch;
        const fromId = safeId(fromRaw);
        const toId = safeId(toRaw);
        if (!participants.has(fromId)) participants.set(fromId, { id: fromId, label: fromRaw, isActor: false });
        if (!participants.has(toId)) participants.set(toId, { id: toId, label: toRaw, isActor: false });
        edges.push({ fromId, toId, label: label.trim(), curved: arrow.startsWith("--") });
      }
    }
    const body = [];
    for (const p of participants.values()) {
      body.push(`shape ${p.id} ${p.isActor ? "actor" : "roundedRect"} "${escapeLabel(p.label)}" [blue]`);
    }
    for (const e of edges) {
      body.push(`${e.fromId} -> ${e.toId} "${escapeLabel(e.label)}"${e.curved ? " [curved]" : ""}`);
    }
    if (frameTitle) {
      return `@layout flowchart\nframe f_seq "${escapeLabel(frameTitle)}" [blue] {\n${body.map((l) => `  ${l}`).join("\n")}\n}`;
    }
    return `@layout flowchart\n${body.join("\n")}`;
  }

  // 3. Flowchart / Graph (with subgraph -> frame support)
  const isDown = /\b(TD|TB)\b/i.test(header);
  const layoutMode = isDown ? "tree-down" : "flowchart";

  const nodes = new Map();
  const edges = [];
  const subgraphs = new Map();
  let currentSubgraph = null;

  const ensureNode = (rawToken) => {
    const t = rawToken.trim();
    const patterns = [
      { re: /^([a-zA-Z0-9_-]+)\s*\[\((.+?)\)\]$/, shape: "cylinder" },
      { re: /^([a-zA-Z0-9_-]+)\s*\(\((.+?)\)\)$/, shape: "ellipse" },
      { re: /^([a-zA-Z0-9_-]+)\s*\{\{(.+?)\}\}$/, shape: "hexagon" },
      { re: /^([a-zA-Z0-9_-]+)\s*\[\[(.+?)\]\]$/, shape: "roundedRect" },
      { re: /^([a-zA-Z0-9_-]+)\s*\{(.+?)\}$/, shape: "diamond" },
      { re: /^([a-zA-Z0-9_-]+)\s*\[(.+?)\]$/, shape: "roundedRect" },
      { re: /^([a-zA-Z0-9_-]+)\s*\((.+?)\)$/, shape: "roundedRect" },
    ];

    let id = null;
    let shape = "roundedRect";
    let inner = "";

    for (const p of patterns) {
      const m = t.match(p.re);
      if (m) {
        id = safeId(m[1]);
        shape = p.shape;
        inner = m[2];
        break;
      }
    }

    if (!id) {
      id = safeId(t, `n_${nodes.size + 1}`);
      if (!nodes.has(id)) {
        nodes.set(id, { id, shape: "roundedRect", label: t, frame: currentSubgraph });
      }
      return id;
    }

    const label = inner.trim().replace(/^["']|["']$/g, "") || id;
    if (!nodes.has(id) || inner) {
      const existing = nodes.get(id);
      nodes.set(id, {
        id,
        shape,
        label,
        frame: existing?.frame || currentSubgraph,
      });
    }
    return id;
  };

  for (let i = 1; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    const sgMatch = trimmed.match(/^subgraph\s+([a-zA-Z0-9_-]+)(?:\s*\[([^\]]+)\])?(?:\s+(.+))?$/i);
    if (sgMatch) {
      const sgId = safeId(sgMatch[1], `sg_${subgraphs.size + 1}`);
      const sgTitle = (sgMatch[2] || sgMatch[3] || sgMatch[1]).replace(/^["']|["']$/g, "").trim();
      subgraphs.set(sgId, sgTitle);
      currentSubgraph = sgId;
      continue;
    }
    if (/^end$/i.test(trimmed)) {
      currentSubgraph = null;
      continue;
    }
    if (/^(style|classDef|class|click|direction)\b/i.test(trimmed)) continue;

    // Support chained or single edges: A -->|lbl| B --> C
    const edgeMatch = trimmed.match(
      /^(.+?)\s*(?:--\s*"?([^"->]+?)"?\s*(?:<-->|-->)|(?:<-->|-->|-.->|==>)\s*(?:\|([^|]+)\|)?)\s*(.+)$/,
    );
    if (edgeMatch) {
      const [, left, lbl1, lbl2, right] = edgeMatch;
      const fromId = ensureNode(left);
      const toId = ensureNode(right);
      const label = (lbl1 || lbl2 || "").trim();
      const both = trimmed.includes("<-->");
      const curved = trimmed.includes("-.->");
      edges.push({ fromId, toId, label, both, curved });
    } else {
      ensureNode(trimmed);
    }
  }

  const renderNodeLine = (n, indent = "") => {
    const lbl = escapeLabel(n.label);
    if (n.shape === "ellipse") return `${indent}ellipse ${n.id} "${lbl}" [green]`;
    return `${indent}shape ${n.id} ${n.shape} "${lbl}" [blue]`;
  };

  const renderEdgeLine = (e, indent = "") => {
    const op = e.both ? "<->" : "->";
    const lbl = e.label ? ` "${escapeLabel(e.label)}"` : "";
    const style = e.curved ? " [curved]" : "";
    return `${indent}${e.fromId} ${op} ${e.toId}${lbl}${style}`;
  };

  const out = [`@layout ${layoutMode}`];
  const emittedNodes = new Set();

  if (subgraphs.size > 0 && !frameTitle) {
    for (const [sgId, sgTitle] of subgraphs.entries()) {
      out.push(`frame ${sgId} "${escapeLabel(sgTitle)}" [blue] {`);
      for (const n of nodes.values()) {
        if (n.frame === sgId) {
          out.push(renderNodeLine(n, "  "));
          emittedNodes.add(n.id);
        }
      }
      out.push("}");
    }
  }

  const topBody = [];
  for (const n of nodes.values()) {
    if (!emittedNodes.has(n.id)) topBody.push(renderNodeLine(n));
  }
  for (const e of edges) {
    topBody.push(renderEdgeLine(e));
  }

  if (frameTitle) {
    out.push(`frame f_mermaid "${escapeLabel(frameTitle)}" [blue] {`);
    for (const line of topBody) out.push(`  ${line}`);
    out.push("}");
  } else {
    out.push(...topBody);
  }

  return out.join("\n");
}

/**
 * @param {Record<string, any>} layers
 * @param {string[]} layerIds
 * @param {string[] | null} [scopeIds]
 * @returns {string}
 */
export function layersToMermaid(layers, layerIds, scopeIds = null) {
  const ids = Array.isArray(scopeIds) && scopeIds.length > 0 ? scopeIds : layerIds || [];
  const idSet = new Set(ids);

  const selectedLayers = ids.map((id) => ({ id, layer: layers?.[id] })).filter((x) => x.layer);
  if (selectedLayers.length === 0) return "";

  const mindNodes = selectedLayers.filter((x) => x.layer.type === LAYER_TYPE.MindMapNode);
  if (mindNodes.length > 0 && mindNodes.length === selectedLayers.length) {
    const byId = new Map(mindNodes.map((m) => [m.id, m.layer]));
    const childrenMap = new Map();
    const roots = [];
    for (const { id, layer } of mindNodes) {
      if (!layer.parentId || !byId.has(layer.parentId)) {
        roots.push({ id, layer });
      } else {
        const list = childrenMap.get(layer.parentId) || [];
        list.push({ id, layer });
        childrenMap.set(layer.parentId, list);
      }
    }
    const out = ["mindmap"];
    const walk = (nodeId, layer, depth) => {
      const pad = "  ".repeat(depth);
      const lbl = escapeLabel(layer.value || "Topic");
      out.push(depth === 1 ? `${pad}root((${lbl}))` : `${pad}${lbl}`);
      for (const child of childrenMap.get(nodeId) || []) {
        walk(child.id, child.layer, depth + 1);
      }
    };
    for (const r of roots) walk(r.id, r.layer, 1);
    return out.join("\n");
  }

  // Flowchart export
  const shortMap = new Map();
  let seq = 1;
  for (const { id, layer } of selectedLayers) {
    if (layer.type === LAYER_TYPE.Arrow || layer.type === LAYER_TYPE.Frame) continue;
    shortMap.set(id, safeId(layer.shortId || `N${seq++}`));
  }

  const out = ["flowchart LR"];
  for (const { id, layer } of selectedLayers) {
    const mId = shortMap.get(id);
    if (!mId) continue;
    const lbl = escapeLabel(layer.value || layer.title || mId);
    if (layer.type === LAYER_TYPE.Ellipse) {
      out.push(`  ${mId}(("${lbl}"))`);
    } else if (layer.type === LAYER_TYPE.Shape) {
      if (layer.shapeKind === "diamond") out.push(`  ${mId}{"${lbl}"}`);
      else if (layer.shapeKind === "cylinder") out.push(`  ${mId}[("${lbl}")]`);
      else if (layer.shapeKind === "hexagon") out.push(`  ${mId}{{"${lbl}"}}`);
      else out.push(`  ${mId}("${lbl}")`);
    } else {
      out.push(`  ${mId}["${lbl}"]`);
    }
  }

  for (const id of layerIds || []) {
    const l = layers?.[id];
    if (!l || l.type !== LAYER_TYPE.Arrow) continue;
    if (!l.startBindingId || !l.endBindingId) continue;
    if (scopeIds && (!idSet.has(l.startBindingId) || !idSet.has(l.endBindingId))) continue;
    const from = shortMap.get(l.startBindingId);
    const to = shortMap.get(l.endBindingId);
    if (!from || !to) continue;
    const op = l.startHead ? "<-->" : l.arrowStyle === "curved" ? "-.->" : "-->";
    const lbl = l.label ? `|${escapeLabel(l.label)}|` : "";
    out.push(`  ${from} ${op}${lbl} ${to}`);
  }

  return out.join("\n");
}
