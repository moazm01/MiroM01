/**
 * Pure spatial geometry helpers for Miro M01 canvas alignment, distribution,
 * smart snap guides, group selection expansion, and viewport culling.
 */

/**
 * @typedef {{ x: number, y: number, width: number, height: number, locked?: boolean, groupId?: string }} ArrangeLayer
 * @typedef {{ orientation: "vertical" | "horizontal", position: number, start: number, end: number }} SnapGuide
 * @typedef {{ minX: number, minY: number, maxX: number, maxY: number }} ViewBounds
 */

/**
 * Aligns unlocked selected layers relative to their combined bounding box.
 * @param {Record<string, ArrangeLayer>} layers
 * @param {string[]} selectedIds
 * @param {"left" | "center" | "right" | "top" | "middle" | "bottom"} direction
 * @returns {Record<string, { x?: number, y?: number }>}
 */
export function computeAlignmentPatches(layers, selectedIds, direction) {
  const targets = [];
  for (const id of selectedIds || []) {
    const layer = layers?.[id];
    if (!layer || layer.locked) continue;
    targets.push({ id, layer });
  }
  if (targets.length < 2) return {};

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (const { layer } of targets) {
    minX = Math.min(minX, layer.x);
    maxX = Math.max(maxX, layer.x + layer.width);
    minY = Math.min(minY, layer.y);
    maxY = Math.max(maxY, layer.y + layer.height);
  }

  const centerX = (minX + maxX) / 2;
  const centerY = (minY + maxY) / 2;
  const patches = {};

  for (const { id, layer } of targets) {
    switch (direction) {
      case "left":
        patches[id] = { x: minX };
        break;
      case "center":
        patches[id] = { x: centerX - layer.width / 2 };
        break;
      case "right":
        patches[id] = { x: maxX - layer.width };
        break;
      case "top":
        patches[id] = { y: minY };
        break;
      case "middle":
        patches[id] = { y: centerY - layer.height / 2 };
        break;
      case "bottom":
        patches[id] = { y: maxY - layer.height };
        break;
      default:
        break;
    }
  }

  return patches;
}

/**
 * Evenly distributes gaps between unlocked selected layers along one axis.
 * Keeps the outermost layers anchored at their existing span.
 * @param {Record<string, ArrangeLayer>} layers
 * @param {string[]} selectedIds
 * @param {"horizontal" | "vertical"} axis
 * @returns {Record<string, { x?: number, y?: number }>}
 */
export function computeDistributionPatches(layers, selectedIds, axis) {
  const targets = [];
  for (const id of selectedIds || []) {
    const layer = layers?.[id];
    if (!layer || layer.locked) continue;
    targets.push({ id, layer });
  }
  if (targets.length < 3) return {};

  const isHorizontal = axis === "horizontal";
  targets.sort((a, b) =>
    isHorizontal ? a.layer.x - b.layer.x : a.layer.y - b.layer.y,
  );

  const first = targets[0].layer;
  const last = targets[targets.length - 1].layer;
  const startEdge = isHorizontal ? first.x : first.y;
  const endEdge = isHorizontal ? last.x + last.width : last.y + last.height;
  const totalSize = targets.reduce(
    (sum, t) => sum + (isHorizontal ? t.layer.width : t.layer.height),
    0,
  );
  const gap = (endEdge - startEdge - totalSize) / (targets.length - 1);

  const patches = {};
  let cursor = startEdge;
  for (let i = 0; i < targets.length; i++) {
    const { id, layer } = targets[i];
    if (i > 0 && i < targets.length - 1) {
      patches[id] = isHorizontal ? { x: cursor } : { y: cursor };
    }
    cursor += (isHorizontal ? layer.width : layer.height) + gap;
  }

  return patches;
}

/**
 * Computes snapped (dx, dy) translation and visual alignment guides comparing
 * the combined bounding box of moving layers against stationary candidates.
 * @param {ArrangeLayer[]} movingLayers
 * @param {ArrangeLayer[]} candidateLayers
 * @param {number} rawDx
 * @param {number} rawDy
 * @param {number} [threshold=6]
 * @returns {{ dx: number, dy: number, guides: SnapGuide[] }}
 */
export function computeSnapTranslation(
  movingLayers,
  candidateLayers,
  rawDx,
  rawDy,
  threshold = 6,
) {
  if (
    !movingLayers ||
    movingLayers.length === 0 ||
    !candidateLayers ||
    candidateLayers.length === 0
  ) {
    return { dx: rawDx, dy: rawDy, guides: [] };
  }

  let mMinX = Infinity;
  let mMaxX = -Infinity;
  let mMinY = Infinity;
  let mMaxY = -Infinity;

  for (const l of movingLayers) {
    mMinX = Math.min(mMinX, l.x + rawDx);
    mMaxX = Math.max(mMaxX, l.x + l.width + rawDx);
    mMinY = Math.min(mMinY, l.y + rawDy);
    mMaxY = Math.max(mMaxY, l.y + l.height + rawDy);
  }

  const mCenterX = (mMinX + mMaxX) / 2;
  const mCenterY = (mMinY + mMaxY) / 2;
  const mXPoints = [mMinX, mCenterX, mMaxX];
  const mYPoints = [mMinY, mCenterY, mMaxY];

  let bestSnapX = null;
  let bestSnapY = null;

  for (const c of candidateLayers) {
    const cMinX = c.x;
    const cMaxX = c.x + c.width;
    const cCenterX = (cMinX + cMaxX) / 2;
    const cMinY = c.y;
    const cMaxY = c.y + c.height;
    const cCenterY = (cMinY + cMaxY) / 2;

    const cXPoints = [cMinX, cCenterX, cMaxX];
    for (const mx of mXPoints) {
      for (const cx of cXPoints) {
        const diff = cx - mx;
        const absDiff = Math.abs(diff);
        if (absDiff <= threshold && (!bestSnapX || absDiff < bestSnapX.absDiff)) {
          bestSnapX = {
            diff,
            absDiff,
            position: cx,
            start: Math.min(mMinY, cMinY) - 16,
            end: Math.max(mMaxY, cMaxY) + 16,
          };
        }
      }
    }

    const cYPoints = [cMinY, cCenterY, cMaxY];
    for (const my of mYPoints) {
      for (const cy of cYPoints) {
        const diff = cy - my;
        const absDiff = Math.abs(diff);
        if (absDiff <= threshold && (!bestSnapY || absDiff < bestSnapY.absDiff)) {
          bestSnapY = {
            diff,
            absDiff,
            position: cy,
            start: Math.min(mMinX, cMinX) - 16,
            end: Math.max(mMaxX, cMaxX) + 16,
          };
        }
      }
    }
  }

  const dx = rawDx + (bestSnapX ? bestSnapX.diff : 0);
  const dy = rawDy + (bestSnapY ? bestSnapY.diff : 0);
  const guides = [];

  if (bestSnapX) {
    guides.push({
      orientation: "vertical",
      position: bestSnapX.position,
      start: bestSnapX.start,
      end: bestSnapX.end,
    });
  }
  if (bestSnapY) {
    guides.push({
      orientation: "horizontal",
      position: bestSnapY.position,
      start: bestSnapY.start,
      end: bestSnapY.end,
    });
  }

  return { dx, dy, guides };
}

/**
 * Expands a list of layer IDs to include every layer sharing any non-empty groupId.
 * @param {Record<string, ArrangeLayer>} layers
 * @param {string[]} ids
 * @returns {string[]}
 */
export function expandSelectionByGroups(layers, ids) {
  if (!ids || ids.length === 0) return [];
  const groupIds = new Set();
  const result = new Set();

  for (const id of ids) {
    const layer = layers?.[id];
    if (!layer) continue;
    result.add(id);
    if (layer.groupId) groupIds.add(layer.groupId);
  }

  if (groupIds.size === 0) return Array.from(result);

  for (const [id, layer] of Object.entries(layers || {})) {
    if (layer?.groupId && groupIds.has(layer.groupId)) {
      result.add(id);
    }
  }

  return Array.from(result);
}

/**
 * Returns true if the layer axis-aligned bounding box overlaps viewBounds.
 * @param {ArrangeLayer} layer
 * @param {ViewBounds} viewBounds
 * @returns {boolean}
 */
export function isLayerInViewport(layer, viewBounds) {
  if (!layer || !viewBounds) return false;
  const maxX = layer.x + layer.width;
  const maxY = layer.y + layer.height;
  return !(
    maxX < viewBounds.minX ||
    layer.x > viewBounds.maxX ||
    maxY < viewBounds.minY ||
    layer.y > viewBounds.maxY
  );
}
