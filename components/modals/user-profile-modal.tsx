"use client";

import { Check, Plus, Trash2, UserCheck } from "lucide-react";
import { type FormEvent, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useLocalWorkspace } from "@/providers/local-workspace-provider";

const USER_COLORS = [
  "#2563EB",
  "#7C3AED",
  "#059669",
  "#D97706",
  "#DB2777",
  "#0891B2",
  "#DC2626",
];

export const UserProfileModal = ({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) => {
  const {
    users,
    activeUser,
    setActiveUserId,
    createUser,
    editUser,
    removeUser,
  } = useLocalWorkspace();

  const [editName, setEditName] = useState(activeUser.name);
  const [editColor, setEditColor] = useState(activeUser.color);
  const [newName, setNewName] = useState("");
  const [pending, setPending] = useState(false);

  const handleSaveCurrent = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = editName.trim();
    if (!trimmed) return;
    setPending(true);
    try {
      await editUser(activeUser.id, trimmed, editColor);
      toast.success("Profile updated.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Update failed.");
    } finally {
      setPending(false);
    }
  };

  const handleCreateUser = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    setPending(true);
    try {
      const created = await createUser(trimmed);
      setEditName(created.name);
      setEditColor(created.color);
      setNewName("");
      toast.success(`Switched to ${created.name}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create user.");
    } finally {
      setPending(false);
    }
  };

  const handleDeleteUser = async (id: string) => {
    setPending(true);
    try {
      await removeUser(id);
      toast.success("User removed.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to remove user.");
    } finally {
      setPending(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setEditName(activeUser.name);
          setEditColor(activeUser.color);
        }
        onOpenChange(next);
      }}
    >
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <UserCheck className="h-5 w-5 text-blue-600" />
            Local User Profiles
          </DialogTitle>
          <DialogDescription>
            Switch profiles, customize your cursor name &amp; color, or create
            additional local users. Stored locally in SQLite.
          </DialogDescription>
        </DialogHeader>

        {/* Active profile editor */}
        <form
          onSubmit={handleSaveCurrent}
          className="space-y-3 rounded-lg border border-border p-3 bg-muted/30"
        >
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Active Profile
          </p>
          <div className="flex items-center gap-2">
            <Input
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              placeholder="Display name"
              maxLength={40}
              required
              disabled={pending}
            />
            <Button type="submit" size="sm" disabled={pending || !editName.trim()}>
              Save
            </Button>
          </div>
          <div className="flex items-center gap-1.5">
            {USER_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setEditColor(c)}
                className="w-6 h-6 rounded-full flex items-center justify-center border border-black/15"
                style={{ backgroundColor: c }}
                aria-label={`Color ${c}`}
              >
                {editColor === c && <Check className="h-3.5 w-3.5 text-white" />}
              </button>
            ))}
          </div>
        </form>

        {/* Switch user list */}
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Switch User ({users.length})
          </p>
          <div className="max-h-40 overflow-y-auto space-y-1.5">
            {users.map((u) => {
              const isCurrent = u.id === activeUser.id;
              return (
                <div
                  key={u.id}
                  className="flex items-center justify-between rounded-md border border-border px-2.5 py-1.5"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setActiveUserId(u.id);
                      setEditName(u.name);
                      setEditColor(u.color);
                      toast.success(`Active user: ${u.name}`);
                    }}
                    className="flex items-center gap-2 text-sm flex-1 text-left"
                  >
                    <span
                      className="w-6 h-6 rounded-full text-white text-xs font-semibold flex items-center justify-center shrink-0"
                      style={{ backgroundColor: u.color }}
                    >
                      {u.name[0]?.toUpperCase()}
                    </span>
                    <span className="truncate font-medium">{u.name}</span>
                    {isCurrent && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300">
                        Active
                      </span>
                    )}
                  </button>
                  {users.length > 1 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-muted-foreground hover:text-red-600"
                      disabled={pending}
                      onClick={() => handleDeleteUser(u.id)}
                      aria-label={`Delete ${u.name}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Create new user */}
        <form onSubmit={handleCreateUser} className="flex items-center gap-2 pt-1">
          <Input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="New user name..."
            maxLength={40}
            disabled={pending}
          />
          <Button
            type="submit"
            variant="outline"
            size="sm"
            disabled={pending || !newName.trim()}
          >
            <Plus className="h-4 w-4 mr-1" />
            Add
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
};
