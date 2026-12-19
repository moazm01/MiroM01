"use client";

import { ArrowRight, FileSearch, LayoutDashboard, Search, Sparkles } from "lucide-react";
import { useRouter } from "next/navigation";
import React, { useEffect, useState } from "react";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { type GlobalSearchResult, searchGlobal } from "@/lib/local-api";
import { useLocalWorkspace } from "@/providers/local-workspace-provider";

export function openCommandPalette() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("miro:open-command-palette"));
  }
}

export const CommandPalette = () => {
  const router = useRouter();
  const { activeWorkspace } = useLocalWorkspace();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<GlobalSearchResult[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((prev) => !prev);
      }
    }
    function onCustomOpen() {
      setOpen(true);
    }
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("miro:open-command-palette", onCustomOpen);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("miro:open-command-palette", onCustomOpen);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const hits = await searchGlobal(query, activeWorkspace?.id);
        if (!cancelled) setResults(hits);
      } catch {
        if (!cancelled) setResults([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 100);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [open, query, activeWorkspace?.id]);

  const goTo = (url: string) => {
    setOpen(false);
    setQuery("");
    router.push(url);
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-w-xl p-0 overflow-hidden gap-0">
        <DialogHeader className="sr-only">
          <DialogTitle>Command Palette & Global Search</DialogTitle>
          <DialogDescription>
            Search across all boards, docs, notes, mind maps, and tables.
          </DialogDescription>
        </DialogHeader>

        <div className="flex items-center gap-2.5 pl-4 pr-12 py-3.5 border-b border-border bg-card dark:bg-[#0D0D10]">
          <Search className="h-4 w-4 text-muted-foreground shrink-0" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && results.length > 0) {
                const top = results[0];
                const suffix = top.matchLayerId
                  ? `?focusLayer=${encodeURIComponent(top.matchLayerId)}`
                  : "";
                goTo(`/board/${top.boardId}${suffix}`);
              }
            }}
            placeholder="Search boards, docs, notes, mind maps, tables... (FTS5)"
            className="flex-1 text-sm text-foreground placeholder:text-muted-foreground bg-transparent outline-none"
          />
          <kbd className="text-[10px] px-1.5 py-0.5 rounded-md border border-border bg-muted text-muted-foreground font-mono">
            Esc
          </kbd>
        </div>

        <div className="max-h-80 overflow-y-auto divide-y divide-border/70 p-1.5">
          {loading && results.length === 0 ? (
            <div className="p-4 text-xs text-muted-foreground">Searching SQLite FTS5...</div>
          ) : results.length === 0 ? (
            <div className="p-6 text-center text-xs text-muted-foreground">
              No matching boards or content found.
            </div>
          ) : (
            results.map((hit) => {
              const targetUrl = `/board/${hit.boardId}${
                hit.matchLayerId
                  ? `?focusLayer=${encodeURIComponent(hit.matchLayerId)}`
                  : ""
              }`;
              return (
                <button
                  key={hit.boardId}
                  type="button"
                  onClick={() => goTo(targetUrl)}
                  className="w-full px-3 py-2.5 rounded-xl text-left hover:bg-accent focus-visible:outline-none focus-visible:bg-accent transition-colors flex items-start justify-between gap-3 group"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2">
                      <FileSearch className="h-3.5 w-3.5 text-primary shrink-0" />
                      <span className="text-sm font-medium text-foreground truncate">
                        {hit.title}
                      </span>
                      {hit.matchLayerLabel && (
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-primary/10 text-primary dark:bg-primary/20 dark:text-[#409CFF] font-medium truncate max-w-[160px]">
                          ↳ {hit.matchLayerLabel}
                        </span>
                      )}
                    </div>
                    {hit.snippet && (
                      <p className="text-xs text-muted-foreground line-clamp-1 pl-5">
                        {hit.snippet}
                      </p>
                    )}
                  </div>
                  <ArrowRight className="h-3.5 w-3.5 text-muted-foreground group-hover:text-foreground shrink-0 mt-1 transition-colors" />
                </button>
              );
            })
          )}
        </div>

        <div className="px-3.5 py-2.5 border-t border-border bg-muted/50 flex items-center justify-between text-[11px] text-muted-foreground">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => goTo("/?view=dashboard")}
              className="flex items-center gap-1 rounded-md px-1.5 py-0.5 hover:bg-accent hover:text-foreground transition-colors"
            >
              <LayoutDashboard className="h-3 w-3" /> Dashboard
            </button>
            <span className="text-border">•</span>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                window.dispatchEvent(new CustomEvent("miro:open-blueprints"));
              }}
              className="flex items-center gap-1 rounded-md px-1.5 py-0.5 hover:bg-accent hover:text-foreground transition-colors"
            >
              <Sparkles className="h-3 w-3 text-primary" /> Persona Blueprints
            </button>
          </div>
          <span>Enter to jump to match</span>
        </div>
      </DialogContent>
    </Dialog>
  );
};
