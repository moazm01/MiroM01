"use client";

import { CheckCircle2, CloudOff, Loader2, Menu } from "lucide-react";
import { Poppins } from "next/font/google";
import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { Actions } from "@/components/actions";
import { Hint } from "@/components/hint";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import {
  fetchBoard,
  subscribeBoardsChanged,
  type BoardRecord,
} from "@/lib/local-api";
import { useSyncStatus } from "@/lib/local-realtime";
import { cn } from "@/lib/utils";
import { useRenameModal } from "@/store/use-rename-modal";

const TabSeparator = () => (
  <div className="text-neutral-300 dark:text-neutral-700 px-1.5">|</div>
);

const font = Poppins({
  subsets: ["latin"],
  weight: ["600"],
});

type InfoProps = {
  boardId: string;
  onExportPng?: () => void;
  onExportSvg?: () => void;
};

export const Info = ({ boardId, onExportPng, onExportSvg }: InfoProps) => {
  const { onOpen } = useRenameModal();
  const [data, setData] = useState<BoardRecord | null>(null);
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
    <div className="absolute z-20 top-2 left-2 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-md px-1.5 h-12 flex items-center shadow-md">
      <Hint label="Go to boards" side="bottom" sideOffset={10}>
        <Button variant="board" className="px-2" asChild>
          <Link href="/?view=dashboard">
            <Image src="/logo.svg" alt="Miro Logo" height={36} width={36} />
            <span
              className={cn(
                "font-semibold text-xl ml-2 text-foreground",
                font.className,
              )}
            >
              Miro
            </span>
          </Link>
        </Button>
      </Hint>

      <TabSeparator />

      <Hint label="Edit title" side="bottom" sideOffset={10}>
        <Button
          onClick={() => onOpen(data._id, data.title)}
          variant="board"
          className="text-base font-normal px-2 max-w-[200px] truncate"
        >
          {data.title}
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
        <div className="px-2 flex items-center gap-1 text-xs text-muted-foreground select-none">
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

      <ThemeToggle compact />

      <Actions
        id={data._id}
        title={data.title}
        side="bottom"
        sideOffset={10}
        onExportPng={onExportPng}
        onExportSvg={onExportSvg}
      >
        <div>
          <Hint label="Board menu & Export" side="bottom" sideOffset={10}>
            <Button size="icon" variant="board">
              <Menu className="h-4 w-4" />
            </Button>
          </Hint>
        </div>
      </Actions>
    </div>
  );
};

export const InfoSkeleton = () => {
  return (
    <div
      className="w-[320px] absolute top-2 left-2 bg-white dark:bg-neutral-900 rounded-md px-1.5 h-12 flex items-center shadow-md"
      aria-hidden
    />
  );
};
