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
        <h2 className="text-3xl">Trash</h2>
        <p className="text-sm text-muted-foreground mt-2">
          Loading deleted boards...
        </p>
      </div>
    );
  }

  return (
    <div>
      <h2 className="text-3xl">Trash</h2>
      <p className="text-sm text-muted-foreground mt-1">
        Deleted boards are safely preserved here so you can restore them anytime.
      </p>

      {items.length === 0 ? (
        <div className="mt-16 flex flex-col items-center justify-center text-center">
          <Trash2 className="h-12 w-12 text-muted-foreground/40 mb-3" />
          <p className="text-lg font-medium">Trash is empty</p>
          <p className="text-sm text-muted-foreground mt-1">
            Deleted boards will appear here for safe recovery.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-5 mt-8 pb-10">
          {items.map((item) => (
            <div
              key={item.id}
              className="border border-border rounded-lg overflow-hidden bg-card flex flex-col justify-between"
            >
              <div className="relative aspect-[16/10] bg-muted">
                <Image
                  src={item.imageUrl}
                  alt={item.title}
                  fill
                  className="object-cover opacity-75"
                />
              </div>
              <div className="p-3 space-y-2">
                <div>
                  <p className="text-sm font-medium truncate">{item.title}</p>
                  <p className="text-xs text-muted-foreground">
                    Deleted{" "}
                    {formatDistanceToNow(item.deletedAt, { addSuffix: true })}
                  </p>
                </div>
                <div className="flex items-center gap-2 pt-1">
                  <Button
                    size="sm"
                    variant="secondary"
                    className="flex-1 h-8 text-xs"
                    disabled={busyId === item.id}
                    onClick={() => handleRestore(item.id)}
                  >
                    <RotateCcw className="h-3.5 w-3.5 mr-1" />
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
                      className="h-8 w-8 text-red-600 hover:text-red-700"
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
