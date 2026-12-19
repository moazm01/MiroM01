"use client";

import TaskItem from "@tiptap/extension-task-item";
import TaskList from "@tiptap/extension-task-list";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import {
  Bold,
  CheckSquare,
  Code,
  Download,
  FileText,
  Heading2,
  Italic,
  List,
  ListOrdered,
  Quote,
  Sigma,
  X,
} from "lucide-react";
import React, { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  markdownToTipTapHtml,
  renderMarkdownWithKatex,
  tipTapHtmlToMarkdown,
} from "@/lib/markdown-katex";
import { type LiveObject, useMutation, useStorage } from "@/liveblocks.config";
import type { DocLayer } from "@/types/canvas";

type DocDrawerProps = {
  docId: string | null;
  onClose: () => void;
};

export const DocDrawer = ({ docId, onClose }: DocDrawerProps) => {
  const docLayer = useStorage((root) =>
    docId ? (root.layers[docId] as DocLayer | undefined) : undefined,
  );

  const [mode, setMode] = useState<"markdown" | "rich">("markdown");

  const updateDoc = useMutation(
    (
      { storage },
      patch: { title?: string; markdown?: string },
    ) => {
      if (!docId) return;
      const obj = storage.get("layers").get(docId) as unknown as
        | LiveObject<DocLayer>
        | undefined;
      if (!obj) return;
      if (patch.title !== undefined) obj.set("title", patch.title);
      if (patch.markdown !== undefined) obj.set("markdown", patch.markdown);
    },
    [docId],
  );

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit,
      TaskList,
      TaskItem.configure({ nested: true }),
    ],
    content: docLayer ? markdownToTipTapHtml(docLayer.markdown || "") : "",
    onUpdate: ({ editor: ed }) => {
      if (mode === "rich") {
        const md = tipTapHtmlToMarkdown(ed.getHTML());
        updateDoc({ markdown: md });
      }
    },
  });

  // Sync editor content when switching docs or switching into rich mode
  useEffect(() => {
    if (editor && docLayer && mode === "rich") {
      const nextHtml = markdownToTipTapHtml(docLayer.markdown || "");
      if (editor.getHTML() !== nextHtml) {
        editor.commands.setContent(nextHtml, { emitUpdate: false });
      }
    }
  }, [docId, mode, editor]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && docId) {
        onClose();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [docId, onClose]);

  const previewHtml = useMemo(
    () => renderMarkdownWithKatex(docLayer?.markdown || ""),
    [docLayer?.markdown],
  );

  if (!docId || !docLayer) return null;

  const handleDownloadMd = () => {
    const content = `# ${docLayer.title || "Untitled Doc"}\n\n${docLayer.markdown || ""}\n`;
    const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(docLayer.title || "doc").toLowerCase().replace(/[^a-z0-9_-]+/g, "-")}.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    toast.success("Downloaded Markdown file.");
  };

  return (
    <div
      className="fixed inset-0 z-40 flex justify-end bg-black/45"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-3xl h-full bg-white dark:bg-neutral-950 border-l border-neutral-200 dark:border-neutral-800 shadow-2xl flex flex-col">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 flex-1 min-w-0">
            <FileText className="h-5 w-5 text-blue-600 shrink-0" />
            <input
              value={docLayer.title || ""}
              onChange={(e) => updateDoc({ title: e.target.value })}
              placeholder="Document Title..."
              className="w-full text-base font-semibold bg-transparent outline-none border-b border-transparent focus:border-blue-500 py-0.5"
            />
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <div className="rounded-md border border-neutral-200 dark:border-neutral-800 p-0.5 flex items-center">
              <button
                type="button"
                onClick={() => setMode("markdown")}
                className={`px-2.5 py-1 text-xs rounded ${
                  mode === "markdown"
                    ? "bg-blue-600 text-white font-medium"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Markdown + LaTeX
              </button>
              <button
                type="button"
                onClick={() => setMode("rich")}
                className={`px-2.5 py-1 text-xs rounded ${
                  mode === "rich"
                    ? "bg-blue-600 text-white font-medium"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Rich Editor
              </button>
            </div>
            <Button
              type="button"
              variant="outline"
              size="icon"
              title="Export .md"
              onClick={handleDownloadMd}
            >
              <Download className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              title="Close (Esc)"
              onClick={onClose}
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {/* Rich Toolbar */}
        {mode === "rich" && editor && (
          <div className="px-5 py-2 border-b border-neutral-200 dark:border-neutral-800 flex flex-wrap items-center gap-1 bg-neutral-50 dark:bg-neutral-900">
            <Button
              type="button"
              size="icon"
              variant={editor.isActive("heading", { level: 2 }) ? "secondary" : "ghost"}
              onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
              title="Heading"
            >
              <Heading2 className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              size="icon"
              variant={editor.isActive("bold") ? "secondary" : "ghost"}
              onClick={() => editor.chain().focus().toggleBold().run()}
              title="Bold"
            >
              <Bold className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              size="icon"
              variant={editor.isActive("italic") ? "secondary" : "ghost"}
              onClick={() => editor.chain().focus().toggleItalic().run()}
              title="Italic"
            >
              <Italic className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              size="icon"
              variant={editor.isActive("bulletList") ? "secondary" : "ghost"}
              onClick={() => editor.chain().focus().toggleBulletList().run()}
              title="Bullet List"
            >
              <List className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              size="icon"
              variant={editor.isActive("orderedList") ? "secondary" : "ghost"}
              onClick={() => editor.chain().focus().toggleOrderedList().run()}
              title="Numbered List"
            >
              <ListOrdered className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              size="icon"
              variant={editor.isActive("taskList") ? "secondary" : "ghost"}
              onClick={() => editor.chain().focus().toggleTaskList().run()}
              title="Checklist"
            >
              <CheckSquare className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              size="icon"
              variant={editor.isActive("blockquote") ? "secondary" : "ghost"}
              onClick={() => editor.chain().focus().toggleBlockquote().run()}
              title="Quote"
            >
              <Quote className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              size="icon"
              variant={editor.isActive("codeBlock") ? "secondary" : "ghost"}
              onClick={() => editor.chain().focus().toggleCodeBlock().run()}
              title="Code Block"
            >
              <Code className="h-4 w-4" />
            </Button>
          </div>
        )}

        {/* Body */}
        {mode === "markdown" ? (
          <div className="flex-1 grid grid-cols-1 md:grid-cols-2 min-h-0">
            <div className="flex flex-col border-b md:border-b-0 md:border-r border-neutral-200 dark:border-neutral-800 min-h-0">
              <div className="px-4 py-1.5 text-[11px] font-medium text-muted-foreground border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between">
                <span>Markdown + $LaTeX$ Source</span>
                <span className="flex items-center gap-1">
                  <Sigma className="h-3 w-3" /> $inline$ / $$display$$
                </span>
              </div>
              <textarea
                value={docLayer.markdown || ""}
                onChange={(e) => updateDoc({ markdown: e.target.value })}
                placeholder={`## Notes\nWrite Markdown, checklists (- [ ] todo), code blocks, or math:\n\n$$\\int_0^\\infty e^{-x^2} dx = \\frac{\\sqrt{\\pi}}{2}$$`}
                className="flex-1 w-full p-4 font-mono text-xs leading-relaxed bg-transparent resize-none outline-none"
              />
            </div>

            <div className="flex flex-col min-h-0">
              <div className="px-4 py-1.5 text-[11px] font-medium text-muted-foreground border-b border-neutral-200 dark:border-neutral-800">
                Live KaTeX Preview
              </div>
              <div
                className="flex-1 p-5 overflow-y-auto text-sm leading-relaxed"
                dangerouslySetInnerHTML={{ __html: previewHtml }}
              />
            </div>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto p-6">
            <EditorContent
              editor={editor}
              className="prose dark:prose-invert max-w-none min-h-[300px] outline-none [&_.ProseMirror]:outline-none [&_.ProseMirror_ul[data-type='taskList']]:list-none [&_.ProseMirror_ul[data-type='taskList']]:pl-1 [&_.ProseMirror_li[data-type='taskItem']]:flex [&_.ProseMirror_li[data-type='taskItem']]:gap-2"
            />
          </div>
        )}
      </div>
    </div>
  );
};
