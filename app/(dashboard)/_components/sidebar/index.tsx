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

import { List } from "./list";
import { NewButton } from "./new-button";

export const Sidebar = () => {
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

  return (
    <aside className="fixed z-[1] left-0 bg-blue-950 h-full w-[60px] flex p-3 flex-col justify-between text-white">
      <div className="flex flex-col gap-y-4">
        <List />
        <NewButton />
      </div>

      <div className="aspect-square">
        <Dialog onOpenChange={(open) => open && loadStatus()}>
          <Hint
            label="Local Vault & Backups"
            side="right"
            align="start"
            sideOffset={18}
          >
            <DialogTrigger asChild>
              <button
                type="button"
                aria-label="Local Vault and Backups"
                className="size-full flex items-center justify-center rounded-md bg-white/10 opacity-80 hover:opacity-100 hover:bg-white/20 transition"
              >
                <ShieldCheck className="h-5 w-5 text-emerald-300" />
              </button>
            </DialogTrigger>
          </Hint>

          <DialogContent>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-emerald-600" />
                Local Vault &amp; Board Safety
              </DialogTitle>
              <DialogDescription>
                All boards, layers, and workspaces are stored strictly on your
                machine in WAL-mode SQLite with automatic integrity checks and
                rolling backups. Nothing leaves localhost.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-3 text-sm">
              <div className="rounded-md bg-neutral-100 p-3 space-y-1">
                <p>
                  <span className="font-medium">Database:</span>{" "}
                  <code className="text-xs break-all">
                    {status?.dbPath || "data/miro.db"}
                  </code>
                </p>
                <p>
                  <span className="font-medium">Stored snapshots:</span>{" "}
                  {status?.backupCount ?? "..."}
                </p>
                <p>
                  <span className="font-medium">Last snapshot:</span>{" "}
                  {status?.lastBackupAt
                    ? new Date(status.lastBackupAt).toLocaleString()
                    : "On startup"}
                </p>
              </div>

              <Button
                onClick={handleManualBackup}
                disabled={backingUp}
                className="w-full"
              >
                <DatabaseBackup className="h-4 w-4 mr-2" />
                {backingUp ? "Creating snapshot..." : "Create backup snapshot now"}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </aside>
  );
};
