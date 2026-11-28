"use client";

import { Check, FolderCog, Trash2 } from "lucide-react";
import { type FormEvent, useEffect, useState } from "react";
import { toast } from "sonner";

import { ConfirmModal } from "@/components/confirm-modal";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useLocalWorkspace } from "@/providers/local-workspace-provider";

const WS_COLORS = [
  "#2563EB",
  "#7C3AED",
  "#059669",
  "#D97706",
  "#DB2777",
  "#0891B2",
];

export const WorkspaceModal = ({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) => {
  const { workspaces, activeWorkspace, renameWorkspace, removeWorkspace } =
    useLocalWorkspace();

  const [name, setName] = useState(activeWorkspace?.name || "");
  const [color, setColor] = useState(activeWorkspace?.color || WS_COLORS[0]);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (open && activeWorkspace) {
      setName(activeWorkspace.name);
      setColor(activeWorkspace.color);
    }
  }, [open, activeWorkspace]);

  if (!activeWorkspace) return null;

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    setPending(true);
    try {
      await renameWorkspace(activeWorkspace.id, trimmed, color);
      toast.success("Workspace updated.");
      onOpenChange(false);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to update workspace.",
      );
    } finally {
      setPending(false);
    }
  };

  const handleDelete = async () => {
    setPending(true);
    try {
      await removeWorkspace(activeWorkspace.id);
      toast.success(
        "Workspace deleted (boards safely archived in Trash for recovery).",
      );
      onOpenChange(false);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to delete workspace.",
      );
    } finally {
      setPending(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FolderCog className="h-5 w-5 text-blue-600" />
            Manage Workspace
          </DialogTitle>
          <DialogDescription>
            Rename, recolor, or delete the active workspace. Deleted workspace
            boards are safely moved to Trash.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSave} className="space-y-4">
          <div className="space-y-2">
            <label className="text-xs font-medium text-muted-foreground">
              Workspace Name
            </label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={60}
              required
              disabled={pending}
            />
          </div>

          <div className="space-y-2">
            <label className="text-xs font-medium text-muted-foreground">
              Badge Color
            </label>
            <div className="flex items-center gap-2">
              {WS_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  className="w-7 h-7 rounded-md flex items-center justify-center border border-black/15"
                  style={{ backgroundColor: c }}
                >
                  {color === c && <Check className="h-4 w-4 text-white" />}
                </button>
              ))}
            </div>
          </div>

          <DialogFooter className="flex items-center justify-between sm:justify-between gap-2 pt-2">
            {workspaces.length > 1 ? (
              <ConfirmModal
                header="Delete workspace?"
                description={`"${activeWorkspace.name}" will be deleted and its boards will be archived in Trash for recovery.`}
                disabled={pending}
                onConfirm={handleDelete}
              >
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  disabled={pending}
                >
                  <Trash2 className="h-4 w-4 mr-1.5" />
                  Delete Workspace
                </Button>
              </ConfirmModal>
            ) : (
              <span className="text-xs text-muted-foreground">
                At least 1 workspace is required.
              </span>
            )}

            <Button type="submit" disabled={pending || !name.trim()}>
              {pending ? "Saving..." : "Save changes"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
