"use client";

import { Check, ChevronsUpDown, Settings2 } from "lucide-react";
import { useState } from "react";

import { WorkspaceModal } from "@/components/modals/workspace-modal";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useLocalWorkspace } from "@/providers/local-workspace-provider";

export const WorkspaceSwitcher = ({ maxWidth }: { maxWidth?: string }) => {
  const { workspaces, activeWorkspace, setActiveWorkspaceId } =
    useLocalWorkspace();
  const [manageOpen, setManageOpen] = useState(false);

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            style={maxWidth ? { maxWidth } : undefined}
            className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border border-border bg-background hover:bg-accent text-sm font-medium transition"
          >
            <span className="flex items-center gap-2 truncate">
              <span
                className="w-6 h-6 rounded-md text-white text-xs font-semibold flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: activeWorkspace?.color || "#2563EB",
                }}
              >
                {(activeWorkspace?.name || "P").charAt(0).toUpperCase()}
              </span>
              <span className="truncate">
                {activeWorkspace?.name || "Personal Studio"}
              </span>
            </span>
            <ChevronsUpDown className="w-4 h-4 text-muted-foreground shrink-0" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-56">
          {workspaces.map((ws) => (
            <DropdownMenuItem
              key={ws.id}
              onClick={() => setActiveWorkspaceId(ws.id)}
              className="flex items-center justify-between cursor-pointer"
            >
              <span className="flex items-center gap-2 truncate">
                <span
                  className="w-5 h-5 rounded text-white text-[11px] font-semibold flex items-center justify-center shrink-0"
                  style={{ backgroundColor: ws.color }}
                >
                  {ws.name.charAt(0).toUpperCase()}
                </span>
                <span className="truncate">{ws.name}</span>
              </span>
              {activeWorkspace?.id === ws.id && (
                <Check className="w-4 h-4 text-blue-600 shrink-0" />
              )}
            </DropdownMenuItem>
          ))}
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onClick={() => setManageOpen(true)}
            className="cursor-pointer"
          >
            <Settings2 className="w-4 h-4 mr-2" />
            Manage / Rename / Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <WorkspaceModal open={manageOpen} onOpenChange={setManageOpen} />
    </>
  );
};
