"use client";

import type { Layer } from "@/types/canvas";

function computeContentBounds(layers: Record<string, Layer>) {
  const values = Object.values(layers);
  if (values.length === 0) {
    return { x: 0, y: 0, width: 1200, height: 800 };
  }
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const l of values) {
    minX = Math.min(minX, l.x);
    minY = Math.min(minY, l.y - 40);
    maxX = Math.max(maxX, l.x + l.width);
    maxY = Math.max(maxY, l.y + l.height);
  }

  const pad = 64;
  return {
    x: Math.floor(minX - pad),
    y: Math.floor(minY - pad),
    width: Math.max(200, Math.ceil(maxX - minX + pad * 2)),
    height: Math.max(200, Math.ceil(maxY - minY + pad * 2)),
  };
}

function buildStandaloneSvg(
  svgElement: SVGSVGElement,
  layers: Record<string, Layer>,
  bgColor: string,
): { svgString: string; width: number; height: number } {
  const bounds = computeContentBounds(layers);
  const clone = svgElement.cloneNode(true) as SVGSVGElement;

  const contentGroup = clone.querySelector("g[data-board-content='true']");
  if (contentGroup) {
    contentGroup.removeAttribute("style");
  }

  clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  clone.setAttribute(
    "viewBox",
    `${bounds.x} ${bounds.y} ${bounds.width} ${bounds.height}`,
  );
  clone.setAttribute("width", String(bounds.width));
  clone.setAttribute("height", String(bounds.height));
  clone.removeAttribute("class");

  const bgRect = document.createElementNS("http://www.w3.org/2000/svg", "rect");
  bgRect.setAttribute("x", String(bounds.x));
  bgRect.setAttribute("y", String(bounds.y));
  bgRect.setAttribute("width", String(bounds.width));
  bgRect.setAttribute("height", String(bounds.height));
  bgRect.setAttribute("fill", bgColor);
  clone.insertBefore(bgRect, clone.firstChild);

  const serializer = new XMLSerializer();
  return {
    svgString: serializer.serializeToString(clone),
    width: bounds.width,
    height: bounds.height,
  };
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function exportBoardAsSvg(
  svgElement: SVGSVGElement,
  layers: Record<string, Layer>,
  bgColor: string,
  title = "board",
) {
  const { svgString } = buildStandaloneSvg(svgElement, layers, bgColor);
  const safe = title.toLowerCase().replace(/[^a-z0-9_-]+/g, "-") || "board";
  triggerDownload(
    new Blob([svgString], { type: "image/svg+xml;charset=utf-8" }),
    `${safe}.svg`,
  );
}

export async function exportBoardAsPng(
  svgElement: SVGSVGElement,
  layers: Record<string, Layer>,
  bgColor: string,
  title = "board",
) {
  const { svgString, width, height } = buildStandaloneSvg(
    svgElement,
    layers,
    bgColor,
  );
  const scale = Math.min(2, 4096 / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D context unavailable");

  const svgBlob = new Blob([svgString], {
    type: "image/svg+xml;charset=utf-8",
  });
  const url = URL.createObjectURL(svgBlob);

  try {
    await new Promise<void>((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        ctx.fillStyle = bgColor;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve();
      };
      img.onerror = () => reject(new Error("Failed to render board SVG"));
      img.src = url;
    });

    const pngBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/png"),
    );
    if (!pngBlob) throw new Error("Failed to generate PNG");
    const safe = title.toLowerCase().replace(/[^a-z0-9_-]+/g, "-") || "board";
    triggerDownload(pngBlob, `${safe}.png`);
  } finally {
    URL.revokeObjectURL(url);
  }
}
