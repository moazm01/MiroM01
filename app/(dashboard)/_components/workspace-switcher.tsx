"use client";

import { Check, ChevronsUpDown, Plus, Settings2 } from "lucide-react";
import { type FormEvent, useState } from "react";
import { toast } from "sonner";

import { Hint } from "@/components/hint";
import { WorkspaceModal } from "@/components/modals/workspace-modal";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { useLocalWorkspace } from "@/providers/local-workspace-provider";

export const WorkspaceSwitcher = ({
  maxWidth,
  collapsed = false,
}: {
  maxWidth?: string;
  collapsed?: boolean;
}) => {
  const { workspaces, activeWorkspace, setActiveWorkspaceId, createWorkspace } =
    useLocalWorkspace();
  const [manageOpen, setManageOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [pending, setPending] = useState(false);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    setPending(true);
    try {
      await createWorkspace(trimmed);
      toast.success("Workspace created.");
      setNewName("");
      setCreateOpen(false);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to create workspace.",
      );
    } finally {
      setPending(false);
    }
  };

  const badge = (
    <span
      className={cn(
        "rounded-lg text-white font-semibold flex items-center justify-center shrink-0",
        collapsed ? "w-7 h-7 text-xs" : "w-6 h-6 text-xs",
      )}
      style={{
        backgroundColor: activeWorkspace?.color || "#2563EB",
      }}
    >
      {(activeWorkspace?.name || "P").charAt(0).toUpperCase()}
    </span>
  );

  const triggerButton = (
    <button
      type="button"
      aria-label={`Workspace: ${activeWorkspace?.name || "Personal Studio"}`}
      style={maxWidth && !collapsed ? { maxWidth } : undefined}
      className={cn(
        "flex items-center rounded-xl border border-border bg-card hover:bg-accent text-sm font-medium transition-[transform,background-color] duration-100 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        collapsed
          ? "w-10 h-10 justify-center mx-auto p-0"
          : "w-full min-w-0 justify-between gap-2 px-2.5 py-1.5",
      )}
    >
      {collapsed ? (
        badge
      ) : (
        <>
          <span className="flex items-center gap-2 min-w-0 truncate">
            {badge}
            <span className="truncate">
              {activeWorkspace?.name || "Personal Studio"}
            </span>
          </span>
          <ChevronsUpDown className="w-4 h-4 text-muted-foreground shrink-0" />
        </>
      )}
    </button>
  );

  return (
    <>
      <DropdownMenu>
        {collapsed ? (
          <Hint
            label={activeWorkspace?.name || "Personal Studio"}
            side="right"
            align="center"
            sideOffset={14}
          >
            <DropdownMenuTrigger asChild>{triggerButton}</DropdownMenuTrigger>
          </Hint>
        ) : (
          <DropdownMenuTrigger asChild>{triggerButton}</DropdownMenuTrigger>
        )}
        <DropdownMenuContent
          align="start"
          side={collapsed ? "right" : "bottom"}
          sideOffset={collapsed ? 12 : 4}
          className="w-56"
        >
          {workspaces.map((ws) => (
            <DropdownMenuItem
              key={ws.id}
              onClick={() => setActiveWorkspaceId(ws.id)}
              className="flex items-center justify-between cursor-pointer rounded-lg"
            >
              <span className="flex items-center gap-2 min-w-0 truncate">
                <span
                  className="w-5 h-5 rounded-md text-white text-[11px] font-semibold flex items-center justify-center shrink-0"
                  style={{ backgroundColor: ws.color }}
                >
                  {ws.name.charAt(0).toUpperCase()}
                </span>
                <span className="truncate">{ws.name}</span>
              </span>
              {activeWorkspace?.id === ws.id && (
                <Check className="w-4 h-4 text-primary shrink-0" />
              )}
            </DropdownMenuItem>
          ))}
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onClick={() => setCreateOpen(true)}
            className="cursor-pointer rounded-lg"
          >
            <Plus className="w-4 h-4 mr-2" />
            Create workspace
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() => setManageOpen(true)}
            className="cursor-pointer rounded-lg"
          >
            <Settings2 className="w-4 h-4 mr-2" />
            Manage / Rename / Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-[420px]">
          <DialogHeader>
            <DialogTitle>Create workspace</DialogTitle>
            <DialogDescription>
              Organize boards into separate local workspaces on your machine.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreate} className="space-y-4">
            <Input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="e.g. Architecture, Research, Sprint..."
              maxLength={60}
              required
              disabled={pending}
            />
            <DialogFooter>
              <Button type="submit" disabled={pending || !newName.trim()}>
                {pending ? "Creating..." : "Create"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <WorkspaceModal open={manageOpen} onOpenChange={setManageOpen} />
    </>
  );
};
