"use client";

import { formatDistanceToNow } from "date-fns";
import { RotateCcw, Trash2 } from "lucide-react";
import Image from "next/image";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";

import { ConfirmModal } from "@/components/confirm-modal";
import { Button } from "@/components/ui/button";
import {
  fetchTrash,
  purgeFromTrash,
  restoreFromTrash,
  subscribeBoardsChanged,
  type TrashItem,
} from "@/lib/local-api";
import { useLocalWorkspace } from "@/providers/local-workspace-provider";

export const TrashView = () => {
  const { activeWorkspace } = useLocalWorkspace();
  const [items, setItems] = useState<TrashItem[] | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setItems(await fetchTrash());
    } catch {
      setItems([]);
    }
  }, []);

  useEffect(() => {
    load();
    return subscribeBoardsChanged(() => {
      load();
    });
  }, [load]);

  const handleRestore = async (id: string) => {
    setBusyId(id);
    try {
      await restoreFromTrash(id, activeWorkspace?.id);
      toast.success("Board restored to workspace.");
    } catch {
      toast.error("Failed to restore board.");
    } finally {
      setBusyId(null);
    }
  };

  const handlePurge = async (id: string) => {
    setBusyId(id);
    try {
      await purgeFromTrash(id);
      toast.success("Board permanently deleted.");
    } catch {
      toast.error("Failed to permanently delete board.");
    } finally {
      setBusyId(null);
    }
  };

  if (items === null) {
    return (
      <div>
        <h2 className="text-2xl sm:text-3xl font-semibold tracking-[-0.03em]">
          Trash
        </h2>
        <p className="text-sm text-muted-foreground mt-2">
          Loading deleted boards...
        </p>
      </div>
    );
  }

  return (
    <div>
      <div className="flex flex-wrap items-baseline gap-3">
        <h2 className="text-2xl sm:text-3xl font-semibold tracking-[-0.03em]">
          Trash
        </h2>
        <span className="text-xs font-medium text-muted-foreground tabular-nums">
          {items.length} {items.length === 1 ? "item" : "items"}
        </span>
      </div>
      <p className="text-sm text-muted-foreground mt-1">
        Deleted boards are safely preserved here so you can restore them anytime.
      </p>

      {items.length === 0 ? (
        <div className="mt-12 mx-auto max-w-md rounded-2xl surface-card p-8 flex flex-col items-center justify-center text-center">
          <div className="h-12 w-12 rounded-2xl bg-muted flex items-center justify-center mb-3">
            <Trash2 className="h-6 w-6 text-muted-foreground/60" />
          </div>
          <p className="text-base font-semibold tracking-[-0.02em]">
            Trash is empty
          </p>
          <p className="text-sm text-muted-foreground mt-1">
            Deleted boards will appear here for safe recovery.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4 sm:gap-5 mt-6 pb-10">
          {items.map((item) => (
            <div
              key={item.id}
              className="rounded-2xl surface-card overflow-hidden flex flex-col justify-between"
            >
              <div className="relative aspect-[16/10] bg-neutral-100 dark:bg-[#111114] border-b border-border/60">
                <Image
                  src={item.imageUrl}
                  alt={item.title}
                  fill
                  className="object-contain p-2.5 opacity-75"
                />
              </div>
              <div className="p-3.5 space-y-2.5">
                <div>
                  <p className="text-sm font-medium tracking-[-0.01em] truncate">
                    {item.title}
                  </p>
                  <p className="text-xs text-muted-foreground tabular-nums mt-0.5">
                    Deleted{" "}
                    {formatDistanceToNow(item.deletedAt, { addSuffix: true })}
                  </p>
                </div>
                <div className="flex items-center gap-2 pt-1">
                  <Button
                    size="sm"
                    variant="secondary"
                    className="flex-1 h-8 rounded-xl text-xs"
                    disabled={busyId === item.id}
                    onClick={() => handleRestore(item.id)}
                  >
                    <RotateCcw className="h-3.5 w-3.5 mr-1.5" />
                    Restore
                  </Button>
                  <ConfirmModal
                    header="Delete forever?"
                    description="This will permanently erase this board and its canvas layers."
                    disabled={busyId === item.id}
                    onConfirm={() => handlePurge(item.id)}
                  >
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-8 w-8 rounded-xl text-destructive hover:text-destructive hover:bg-destructive/10"
                      disabled={busyId === item.id}
                      aria-label="Delete forever"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </ConfirmModal>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
