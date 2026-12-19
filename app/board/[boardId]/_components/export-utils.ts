"use client";

import { jsPDF } from "jspdf";

import { boardToMarkdown } from "@/lib/export-markdown.mjs";
import type { FrameLayer, Layer, XYWH } from "@/types/canvas";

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
  boundsOverride?: XYWH,
): { svgString: string; width: number; height: number } {
  const bounds = boundsOverride || computeContentBounds(layers);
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

async function svgRegionToPngDataUrl(
  svgElement: SVGSVGElement,
  layers: Record<string, Layer>,
  bgColor: string,
  boundsOverride?: XYWH,
): Promise<{ dataUrl: string; width: number; height: number }> {
  const { svgString, width, height } = buildStandaloneSvg(
    svgElement,
    layers,
    bgColor,
    boundsOverride,
  );
  const scale = Math.min(2, 2400 / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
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
      img.onerror = () => reject(new Error("Failed to render slide SVG"));
      img.src = url;
    });
    return {
      dataUrl: canvas.toDataURL("image/png"),
      width: canvas.width,
      height: canvas.height,
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function exportSlidesAsPdf(
  svgElement: SVGSVGElement,
  layers: Record<string, Layer>,
  orderedFrames: { id: string; layer: FrameLayer }[],
  bgColor: string,
  title = "board",
) {
  const regions: XYWH[] =
    orderedFrames.length > 0
      ? orderedFrames.map((f) => ({
          x: Math.floor(f.layer.x - 16),
          y: Math.floor(f.layer.y - 38),
          width: Math.max(200, Math.ceil(f.layer.width + 32)),
          height: Math.max(150, Math.ceil(f.layer.height + 54)),
        }))
      : [computeContentBounds(layers)];

  let pdf: jsPDF | null = null;
  for (let i = 0; i < regions.length; i++) {
    const region = regions[i];
    const { dataUrl, width, height } = await svgRegionToPngDataUrl(
      svgElement,
      layers,
      bgColor,
      region,
    );
    const orientation = width >= height ? "landscape" : "portrait";
    if (!pdf) {
      pdf = new jsPDF({
        orientation,
        unit: "px",
        format: [width, height],
      });
    } else {
      pdf.addPage([width, height], orientation);
    }
    pdf.addImage(dataUrl, "PNG", 0, 0, width, height);
  }

  if (pdf) {
    const safe = title.toLowerCase().replace(/[^a-z0-9_-]+/g, "-") || "board";
    pdf.save(`${safe}.pdf`);
  }
}

export function exportBoardAsMarkdown(
  title: string,
  layers: Record<string, Layer>,
  layerIds: string[],
) {
  const md = boardToMarkdown(title, layers, layerIds);
  const safe = title.toLowerCase().replace(/[^a-z0-9_-]+/g, "-") || "board";
  triggerDownload(
    new Blob([md], { type: "text/markdown;charset=utf-8" }),
    `${safe}.md`,
  );
}
