import katex from "katex";

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function renderMathSafe(expr: string, displayMode: boolean): string {
  try {
    return katex.renderToString(expr.trim(), {
      displayMode,
      throwOnError: false,
      strict: false,
    });
  } catch {
    return `<code class="text-xs">${escapeHtml(expr)}</code>`;
  }
}

function formatInline(raw: string): string {
  // Extract inline math $...$ first so markdown chars inside math aren't mangled
  const mathTokens: string[] = [];
  let text = raw.replace(/\$([^$\n]+?)\$/g, (_, expr) => {
    const idx = mathTokens.length;
    mathTokens.push(renderMathSafe(expr, false));
    return `\u0000MATH${idx}\u0000`;
  });

  // Extract inline code `...`
  const codeTokens: string[] = [];
  text = text.replace(/`([^`]+?)`/g, (_, code) => {
    const idx = codeTokens.length;
    codeTokens.push(
      `<code class="px-1 py-0.5 rounded bg-neutral-100 dark:bg-neutral-800 font-mono text-[0.85em]">${escapeHtml(code)}</code>`,
    );
    return `\u0000CODE${idx}\u0000`;
  });

  text = escapeHtml(text)
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/\*(.+?)\*/g, "<em>$1</em>")
    .replace(/~~(.+?)~~/g, "<del>$1</del>");

  text = text.replace(/\u0000CODE(\d+)\u0000/g, (_, i) => codeTokens[Number(i)] || "");
  text = text.replace(/\u0000MATH(\d+)\u0000/g, (_, i) => mathTokens[Number(i)] || "");
  return text;
}

/**
 * Renders Markdown + KaTeX ($...$ and $$...$$) into safe HTML for DocLayer cards and Focus Drawer preview.
 */
export function renderMarkdownWithKatex(markdown: string): string {
  const src = String(markdown || "").replace(/\r\n/g, "\n");
  if (!src.trim()) {
    return `<p class="text-muted-foreground italic text-xs">Empty document — double-click to write Markdown, code, or $LaTeX$.</p>`;
  }

  // Extract fenced code blocks and $$...$$ display math blocks
  const blocks: string[] = [];
  let processed = src.replace(/```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g, (_, lang, code) => {
    const idx = blocks.length;
    const langTag = lang ? `<div class="text-[10px] uppercase tracking-wider text-neutral-400 mb-1">${escapeHtml(lang)}</div>` : "";
    blocks.push(
      `<pre class="my-2 p-2.5 rounded-md bg-neutral-900 text-neutral-100 font-mono text-xs overflow-x-auto">${langTag}<code>${escapeHtml(code.trimEnd())}</code></pre>`,
    );
    return `\n\u0000BLK${idx}\u0000\n`;
  });

  processed = processed.replace(/\$\$([\s\S]*?)\$\$/g, (_, expr) => {
    const idx = blocks.length;
    blocks.push(`<div class="my-2 overflow-x-auto text-center">${renderMathSafe(expr, true)}</div>`);
    return `\n\u0000BLK${idx}\u0000\n`;
  });

  const lines = processed.split("\n");
  const out: string[] = [];
  let inList: "ul" | "ol" | null = null;

  const closeList = () => {
    if (inList) {
      out.push(`</${inList}>`);
      inList = null;
    }
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      closeList();
      continue;
    }

    const blkMatch = trimmed.match(/^\u0000BLK(\d+)\u0000$/);
    if (blkMatch) {
      closeList();
      out.push(blocks[Number(blkMatch[1])] || "");
      continue;
    }

    const hMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (hMatch) {
      closeList();
      const level = hMatch[1].length;
      const sizes = [
        "text-lg font-bold mt-2 mb-1",
        "text-base font-semibold mt-2 mb-1",
        "text-sm font-semibold mt-1.5 mb-0.5",
        "text-xs font-semibold uppercase tracking-wide mt-1",
      ];
      out.push(`<h${level} class="${sizes[level - 1]}">${formatInline(hMatch[2])}</h${level}>`);
      continue;
    }

    if (trimmed.startsWith("> ")) {
      closeList();
      out.push(
        `<blockquote class="border-l-2 border-blue-500 pl-2.5 my-1.5 text-neutral-600 dark:text-neutral-300 italic">${formatInline(trimmed.slice(2))}</blockquote>`,
      );
      continue;
    }

    const taskMatch = trimmed.match(/^[-*]\s+\[( |x|X)\]\s+(.+)$/);
    if (taskMatch) {
      if (inList !== "ul") {
        closeList();
        inList = "ul";
        out.push(`<ul class="my-1 space-y-0.5 list-none pl-1">`);
      }
      const checked = taskMatch[1].toLowerCase() === "x";
      out.push(
        `<li class="flex items-start gap-1.5"><span class="inline-block mt-0.5 w-3.5 h-3.5 rounded border ${checked ? "bg-blue-600 border-blue-600 text-white" : "border-neutral-400"} text-[10px] leading-[13px] text-center shrink-0">${checked ? "✓" : ""}</span><span class="${checked ? "line-through opacity-60" : ""}">${formatInline(taskMatch[2])}</span></li>`,
      );
      continue;
    }

    const ulMatch = trimmed.match(/^[-*]\s+(.+)$/);
    if (ulMatch) {
      if (inList !== "ul") {
        closeList();
        inList = "ul";
        out.push(`<ul class="my-1 pl-4 list-disc space-y-0.5">`);
      }
      out.push(`<li>${formatInline(ulMatch[1])}</li>`);
      continue;
    }

    const olMatch = trimmed.match(/^\d+\.\s+(.+)$/);
    if (olMatch) {
      if (inList !== "ol") {
        closeList();
        inList = "ol";
        out.push(`<ol class="my-1 pl-4 list-decimal space-y-0.5">`);
      }
      out.push(`<li>${formatInline(olMatch[1])}</li>`);
      continue;
    }

    if (/^---+$/.test(trimmed)) {
      closeList();
      out.push(`<hr class="my-2 border-neutral-200 dark:border-neutral-700" />`);
      continue;
    }

    closeList();
    out.push(`<p class="my-1 leading-relaxed">${formatInline(trimmed)}</p>`);
  }

  closeList();
  return out.join("");
}

/**
 * Converts Markdown into clean TipTap-compatible HTML (preserving $...$ and $$...$$ as literal text).
 */
export function markdownToTipTapHtml(markdown: string): string {
  const lines = String(markdown || "").replace(/\r\n/g, "\n").split("\n");
  const out: string[] = [];
  let inCode = false;
  let codeLines: string[] = [];
  let inList: "ul" | "ol" | "task" | null = null;

  const closeList = () => {
    if (inList === "task") out.push("</ul>");
    else if (inList) out.push(`</${inList}>`);
    inList = null;
  };

  const inline = (s: string) =>
    escapeHtml(s)
      .replace(/`([^`]+?)`/g, "<code>$1</code>")
      .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
      .replace(/\*(.+?)\*/g, "<em>$1</em>");

  for (const raw of lines) {
    if (raw.trim().startsWith("```")) {
      closeList();
      if (!inCode) {
        inCode = true;
        codeLines = [];
      } else {
        out.push(`<pre><code>${escapeHtml(codeLines.join("\n"))}</code></pre>`);
        inCode = false;
      }
      continue;
    }
    if (inCode) {
      codeLines.push(raw);
      continue;
    }
    const t = raw.trim();
    if (!t) {
      closeList();
      continue;
    }
    const h = t.match(/^(#{1,3})\s+(.+)$/);
    if (h) {
      closeList();
      out.push(`<h${h[1].length}>${inline(h[2])}</h${h[1].length}>`);
      continue;
    }
    if (t.startsWith("> ")) {
      closeList();
      out.push(`<blockquote><p>${inline(t.slice(2))}</p></blockquote>`);
      continue;
    }
    const task = t.match(/^[-*]\s+\[( |x|X)\]\s+(.+)$/);
    if (task) {
      if (inList !== "task") {
        closeList();
        inList = "task";
        out.push(`<ul data-type="taskList">`);
      }
      const checked = task[1].toLowerCase() === "x";
      out.push(
        `<li data-type="taskItem" data-checked="${checked}"><p>${inline(task[2])}</p></li>`,
      );
      continue;
    }
    const ul = t.match(/^[-*]\s+(.+)$/);
    if (ul) {
      if (inList !== "ul") {
        closeList();
        inList = "ul";
        out.push("<ul>");
      }
      out.push(`<li><p>${inline(ul[1])}</p></li>`);
      continue;
    }
    const ol = t.match(/^\d+\.\s+(.+)$/);
    if (ol) {
      if (inList !== "ol") {
        closeList();
        inList = "ol";
        out.push("<ol>");
      }
      out.push(`<li><p>${inline(ol[1])}</p></li>`);
      continue;
    }
    closeList();
    out.push(`<p>${inline(t)}</p>`);
  }
  closeList();
  return out.join("") || "<p></p>";
}

/**
 * Converts TipTap HTML back to clean Markdown.
 */
export function tipTapHtmlToMarkdown(html: string): string {
  if (typeof DOMParser === "undefined") return html;
  const doc = new DOMParser().parseFromString(html, "text/html");

  const inlineText = (node: Node): string => {
    if (node.nodeType === Node.TEXT_NODE) return node.textContent || "";
    if (node.nodeType !== Node.ELEMENT_NODE) return "";
    const el = node as HTMLElement;
    const tag = el.tagName.toLowerCase();
    const inner = Array.from(el.childNodes).map(inlineText).join("");
    if (tag === "strong" || tag === "b") return `**${inner}**`;
    if (tag === "em" || tag === "i") return `*${inner}*`;
    if (tag === "code") return `\`${inner}\``;
    if (tag === "s" || tag === "del") return `~~${inner}~~`;
    if (tag === "br") return "\n";
    return inner;
  };

  const blocks: string[] = [];
  for (const child of Array.from(doc.body.children)) {
    const tag = child.tagName.toLowerCase();
    if (tag === "h1") blocks.push(`# ${inlineText(child)}`);
    else if (tag === "h2") blocks.push(`## ${inlineText(child)}`);
    else if (tag === "h3") blocks.push(`### ${inlineText(child)}`);
    else if (tag === "blockquote") {
      blocks.push(`> ${Array.from(child.childNodes).map(inlineText).join(" ").trim()}`);
    } else if (tag === "pre") {
      blocks.push("```\n" + (child.textContent || "").trimEnd() + "\n```");
    } else if (tag === "ul") {
      const isTask = child.getAttribute("data-type") === "taskList";
      const items = Array.from(child.children).map((li) => {
        const txt = Array.from(li.childNodes).map(inlineText).join("").trim();
        if (isTask || li.getAttribute("data-type") === "taskItem") {
          const checked = li.getAttribute("data-checked") === "true";
          return `- [${checked ? "x" : " "}] ${txt}`;
        }
        return `- ${txt}`;
      });
      blocks.push(items.join("\n"));
    } else if (tag === "ol") {
      const items = Array.from(child.children).map(
        (li, idx) => `${idx + 1}. ${Array.from(li.childNodes).map(inlineText).join("").trim()}`,
      );
      blocks.push(items.join("\n"));
    } else {
      const t = inlineText(child).trim();
      if (t) blocks.push(t);
    }
  }
  return blocks.join("\n\n");
}
