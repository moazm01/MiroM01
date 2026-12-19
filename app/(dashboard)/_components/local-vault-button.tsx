"use client";

import { DatabaseBackup, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Hint } from "@/components/hint";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  fetchBackupStatus,
  triggerBackup,
  type BackupStatus,
} from "@/lib/local-api";
import { cn } from "@/lib/utils";

export const LocalVaultButton = ({
  collapsed = false,
}: {
  collapsed?: boolean;
}) => {
  const [status, setStatus] = useState<BackupStatus | null>(null);
  const [backingUp, setBackingUp] = useState(false);

  const loadStatus = async () => {
    try {
      setStatus(await fetchBackupStatus());
    } catch {
      // ignore
    }
  };

  const handleManualBackup = async () => {
    setBackingUp(true);
    try {
      const res = await triggerBackup();
      if (res.ok) {
        toast.success(`Snapshot saved (${res.backupCount} backups stored).`);
        await loadStatus();
      } else {
        toast.error("Backup snapshot failed.");
      }
    } catch {
      toast.error("Failed to create backup snapshot.");
    } finally {
      setBackingUp(false);
    }
  };

  const triggerButton = (
    <button
      type="button"
      aria-label="Local Vault and Backups"
      className={cn(
        "flex items-center rounded-xl border border-border bg-card/80 hover:bg-accent active:scale-[0.98] transition-[transform,background-color,border-color] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        collapsed
          ? "w-10 h-10 justify-center mx-auto"
          : "w-full h-9 px-2.5 gap-2.5 text-[13px] font-medium text-muted-foreground hover:text-foreground",
      )}
    >
      <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
      {!collapsed && <span className="truncate">Local Vault &amp; Backups</span>}
    </button>
  );

  return (
    <Dialog onOpenChange={(open) => open && loadStatus()}>
      {collapsed ? (
        <Hint
          label="Local Vault & Backups"
          side="right"
          align="center"
          sideOffset={14}
        >
          <DialogTrigger asChild>{triggerButton}</DialogTrigger>
        </Hint>
      ) : (
        <DialogTrigger asChild>{triggerButton}</DialogTrigger>
      )}

      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
            Local Vault &amp; Board Safety
          </DialogTitle>
          <DialogDescription>
            All boards, layers, and workspaces are stored strictly on your
            machine in WAL-mode SQLite with automatic integrity checks and
            rolling backups. Nothing leaves localhost.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 text-sm">
          <div className="rounded-xl border border-border bg-muted/50 p-3.5 space-y-1.5">
            <p>
              <span className="font-medium">Database:</span>{" "}
              <code className="text-xs break-all">
                {status?.dbPath || "data/miro.db"}
              </code>
            </p>
            <p className="tabular-nums">
              <span className="font-medium">Stored snapshots:</span>{" "}
              {status?.backupCount ?? "..."}
            </p>
            <p className="tabular-nums">
              <span className="font-medium">Last snapshot:</span>{" "}
              {status?.lastBackupAt
                ? new Date(status.lastBackupAt).toLocaleString()
                : "On startup"}
            </p>
          </div>

          <Button
            onClick={handleManualBackup}
            disabled={backingUp}
            className="w-full rounded-xl"
          >
            <DatabaseBackup className="h-4 w-4 mr-2" />
            {backingUp ? "Creating snapshot..." : "Create backup snapshot now"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};
