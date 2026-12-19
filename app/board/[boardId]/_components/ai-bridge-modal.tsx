"use client";

import { Check, Copy, Sparkles, Wand2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { fetchBoardDsl, previewBoardDslPatch } from "@/lib/local-api";
import { useReplaceBoardState } from "@/lib/local-realtime";
import type { Layer } from "@/types/canvas";

const PROMPT_HEADER = `Respond ONLY with MiroM01-DSL (do NOT output coordinates or JSON).
Syntax:
@layout flowchart | tree-right | tree-down | grid
frame f1 "Title" [blue] {
  note n1 "Text" [yellow, #tag]
  shape s1 diamond "Decision" [indigo]
  doc d1 "Doc Title" [white] { Markdown + $LaTeX$ }
  mindmap m1 "Topic" [purple] {
    - m2 "Branch"
  }
  n1 -> s1 "label" [curved]
}
delete <id> (to remove items)
--- CURRENT BOARD DSL ---
`;

type AiBridgeModalProps = {
  boardId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  selectedIds: string[];
};

export const AiBridgeModal = ({
  boardId,
  open,
  onOpenChange,
  selectedIds,
}: AiBridgeModalProps) => {
  const replaceBoardState = useReplaceBoardState();
  const [scope, setScope] = useState<"board" | "selection">("board");
  const [includePrompt, setIncludePrompt] = useState(true);
  const [boardDsl, setBoardDsl] = useState("");
  const [loadingDsl, setLoadingDsl] = useState(false);
  const [copied, setCopied] = useState(false);

  const [patchInput, setPatchInput] = useState("");
  const [patchMode, setPatchMode] = useState<"patch" | "create">("patch");
  const [applying, setApplying] = useState(false);
  const [previewStats, setPreviewStats] = useState<{
    created: number;
    updated: number;
    deleted: number;
    warnings: string[];
  } | null>(null);

  const loadDsl = useCallback(async () => {
    setLoadingDsl(true);
    try {
      const ids = scope === "selection" && selectedIds.length > 0 ? selectedIds : undefined;
      const res = await fetchBoardDsl(boardId, { ids });
      setBoardDsl(res.dsl || "// (empty board)");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load board DSL");
    } finally {
      setLoadingDsl(false);
    }
  }, [boardId, scope, selectedIds]);

  useEffect(() => {
    if (open) {
      if (selectedIds.length === 0 && scope === "selection") {
        setScope("board");
      }
      loadDsl();
      setPreviewStats(null);
    }
  }, [open, loadDsl, selectedIds.length, scope]);

  const copyPayload = useMemo(() => {
    return includePrompt ? `${PROMPT_HEADER}${boardDsl}` : boardDsl;
  }, [includePrompt, boardDsl]);

  const approxTokens = Math.max(1, Math.round(copyPayload.length / 4));

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(copyPayload);
      setCopied(true);
      toast.success(`Copied compact DSL (~${approxTokens} tokens)`);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error("Clipboard access failed");
    }
  };

  const handlePreview = async () => {
    if (!patchInput.trim()) return;
    setApplying(true);
    try {
      const res = await previewBoardDslPatch(boardId, patchInput, patchMode);
      setPreviewStats(res.stats);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Preview failed");
    } finally {
      setApplying(false);
    }
  };

  const handleApply = async () => {
    if (!patchInput.trim()) return;
    setApplying(true);
    try {
      const res = await previewBoardDslPatch(boardId, patchInput, patchMode);
      replaceBoardState(
        res.layers as Record<string, Layer>,
        res.layerIds,
      );
      toast.success(
        `Applied AI patch (+${res.stats.created}, ~${res.stats.updated}, -${res.stats.deleted}) — Ctrl+Z to undo`,
      );
      setPatchInput("");
      setPreviewStats(null);
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to apply DSL");
    } finally {
      setApplying(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[88vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-blue-600" />
            AI DSL Bridge (ChatGPT / Claude / Gemini / MCP)
          </DialogTitle>
          <DialogDescription>
            Copy your board in token-efficient MiroM01-DSL (~80% fewer tokens than JSON) and paste AI responses back with automatic elkjs layout.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* Export section */}
          <div className="rounded-lg border border-neutral-200 dark:border-neutral-800 p-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant={scope === "board" ? "default" : "outline"}
                  onClick={() => setScope("board")}
                >
                  Entire Board
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={scope === "selection" ? "default" : "outline"}
                  disabled={selectedIds.length === 0}
                  onClick={() => setScope("selection")}
                >
                  Selection ({selectedIds.length})
                </Button>
                <label className="ml-2 flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={includePrompt}
                    onChange={(e) => setIncludePrompt(e.target.checked)}
                    className="rounded"
                  />
                  Include AI DSL rules
                </label>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground">
                  ~{approxTokens} tokens
                </span>
                <Button
                  type="button"
                  size="sm"
                  onClick={handleCopy}
                  disabled={loadingDsl}
                >
                  {copied ? (
                    <Check className="h-3.5 w-3.5 mr-1.5" />
                  ) : (
                    <Copy className="h-3.5 w-3.5 mr-1.5" />
                  )}
                  {copied ? "Copied" : "Copy Context"}
                </Button>
              </div>
            </div>
            <pre className="text-xs font-mono bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded p-2.5 max-h-36 overflow-auto whitespace-pre-wrap">
              {loadingDsl ? "Loading DSL..." : boardDsl}
            </pre>
          </div>

          {/* Import / Apply section */}
          <div className="rounded-lg border border-neutral-200 dark:border-neutral-800 p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-medium">
                Paste AI DSL Patch
              </span>
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant={patchMode === "patch" ? "default" : "outline"}
                  onClick={() => setPatchMode("patch")}
                >
                  Merge / Patch
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={patchMode === "create" ? "default" : "outline"}
                  onClick={() => setPatchMode("create")}
                >
                  Replace Board
                </Button>
              </div>
            </div>

            <textarea
              value={patchInput}
              onChange={(e) => {
                setPatchInput(e.target.value);
                setPreviewStats(null);
              }}
              placeholder={`@layout flowchart\nframe f1 "Next Steps" [blue] {\n  note n1 "Ship MVP" [green]\n  note n2 "Test with users" [yellow]\n  n1 -> n2 "then"\n}`}
              rows={7}
              className="w-full text-xs font-mono rounded-md border border-neutral-200 dark:border-neutral-800 bg-background p-2.5 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />

            {previewStats && (
              <div className="text-xs rounded bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 px-2.5 py-1.5 flex flex-wrap items-center gap-3">
                <span>+{previewStats.created} created</span>
                <span>~{previewStats.updated} updated</span>
                <span>-{previewStats.deleted} deleted</span>
                {previewStats.warnings.length > 0 && (
                  <span className="text-amber-600 dark:text-amber-400">
                    ({previewStats.warnings.length} warnings)
                  </span>
                )}
              </div>
            )}

            <div className="flex items-center justify-between gap-2 pt-1">
              <span className="text-[11px] text-muted-foreground">
                MCP endpoint: <code className="font-mono">mcp/miro-mcp.mjs</code>
              </span>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={!patchInput.trim() || applying}
                  onClick={handlePreview}
                >
                  Preview Diff
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={!patchInput.trim() || applying}
                  onClick={handleApply}
                >
                  <Wand2 className="h-3.5 w-3.5 mr-1.5" />
                  Apply to Board
                </Button>
              </div>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};
