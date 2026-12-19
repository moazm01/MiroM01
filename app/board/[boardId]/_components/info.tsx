"use client";

import { CheckCircle2, CloudOff, Loader2, Menu, Search, Sparkles } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { Actions } from "@/components/actions";
import { openCommandPalette } from "@/components/command-palette";
import { Hint } from "@/components/hint";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import {
  fetchBoard,
  subscribeBoardsChanged,
  type BoardRecord,
} from "@/lib/local-api";
import { useSyncStatus } from "@/lib/local-realtime";
import { useRenameModal } from "@/store/use-rename-modal";

import { AiBridgeModal } from "./ai-bridge-modal";

const TabSeparator = () => (
  <div className="h-5 w-px bg-border mx-1.5 shrink-0" />
);

type InfoProps = {
  boardId: string;
  selectedIds?: string[];
  onExportPng?: () => void;
  onExportSvg?: () => void;
  onExportPdf?: () => void;
  onExportMarkdown?: () => void;
};

export const Info = ({
  boardId,
  selectedIds = [],
  onExportPng,
  onExportSvg,
  onExportPdf,
  onExportMarkdown,
}: InfoProps) => {
  const { onOpen } = useRenameModal();
  const [data, setData] = useState<BoardRecord | null>(null);
  const [aiBridgeOpen, setAiBridgeOpen] = useState(false);
  const syncStatus = useSyncStatus();

  const loadBoard = useCallback(async () => {
    const board = await fetchBoard(boardId);
    setData(board);
  }, [boardId]);

  useEffect(() => {
    loadBoard();
    return subscribeBoardsChanged(() => {
      loadBoard();
    });
  }, [loadBoard]);

  if (!data) return <InfoSkeleton />;

  return (
    <div className="absolute z-20 top-2 left-2 surface-floating rounded-2xl px-1.5 h-12 flex items-center">
      <Hint label="Go to boards" side="bottom" sideOffset={10}>
        <Button variant="board" className="px-2 rounded-xl" asChild>
          <Link href="/?view=dashboard">
            <Image src="/logo.svg" alt="Miro M01 Logo" height={36} width={36} />
            <span className="font-semibold text-lg tracking-[-0.025em] ml-2 text-foreground">
              Miro M01
            </span>
          </Link>
        </Button>
      </Hint>

      <TabSeparator />

      <Hint label="Edit title" side="bottom" sideOffset={10}>
        <Button
          onClick={() => onOpen(data._id, data.title)}
          variant="board"
          className="text-base font-normal px-2 max-w-[200px] justify-start"
        >
          <span className="truncate">{data.title}</span>
        </Button>
      </Hint>

      <TabSeparator />

      <Hint
        label={
          syncStatus === "saved"
            ? "All changes saved to local SQLite"
            : syncStatus === "saving"
              ? "Saving locally..."
              : "Reconnecting to local database..."
        }
        side="bottom"
        sideOffset={10}
      >
        <div className="px-2 flex items-center gap-1 text-xs text-muted-foreground select-none tabular-nums">
          {syncStatus === "saved" && (
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
          )}
          {(syncStatus === "saving" || syncStatus === "connecting") && (
            <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-600" />
          )}
          {(syncStatus === "reconnecting" || syncStatus === "error") && (
            <CloudOff className="h-3.5 w-3.5 text-amber-600" />
          )}
          <span className="hidden sm:inline">
            {syncStatus === "saved"
              ? "Saved"
              : syncStatus === "saving"
                ? "Saving"
                : "Offline"}
          </span>
        </div>
      </Hint>

      <TabSeparator />

      <Hint label="Global Search (Ctrl+K)" side="bottom" sideOffset={10}>
        <Button
          size="icon"
          variant="board"
          aria-label="Global Search (Ctrl+K)"
          onClick={() => openCommandPalette()}
        >
          <Search className="h-4 w-4" />
        </Button>
      </Hint>

      <Hint label="AI DSL Bridge (ChatGPT / Claude / Gemini)" side="bottom" sideOffset={10}>
        <Button
          size="sm"
          variant="board"
          aria-label="AI Bridge"
          className="px-2 gap-1.5 text-xs font-medium text-primary dark:text-[#409CFF] rounded-xl"
          onClick={() => setAiBridgeOpen(true)}
        >
          <Sparkles className="h-3.5 w-3.5" />
          <span className="hidden md:inline">AI Bridge</span>
        </Button>
      </Hint>

      <TabSeparator />

      <ThemeToggle compact />

      <Actions
        id={data._id}
        title={data.title}
        side="bottom"
        sideOffset={10}
        onExportPng={onExportPng}
        onExportSvg={onExportSvg}
        onExportPdf={onExportPdf}
        onExportMarkdown={onExportMarkdown}
      >
        <div>
          <Hint label="Board menu & Export" side="bottom" sideOffset={10}>
            <Button size="icon" variant="board" aria-label="Board menu & Export">
              <Menu className="h-4 w-4" />
            </Button>
          </Hint>
        </div>
      </Actions>

      <AiBridgeModal
        boardId={boardId}
        open={aiBridgeOpen}
        onOpenChange={setAiBridgeOpen}
        selectedIds={selectedIds}
      />
    </div>
  );
};

export const InfoSkeleton = () => {
  return (
    <div
      className="w-[320px] absolute top-2 left-2 surface-floating rounded-2xl px-1.5 h-12 flex items-center"
      aria-hidden
    />
  );
};
