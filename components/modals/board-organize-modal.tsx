"use client";

import React, { useEffect, useState } from "react";
import { toast } from "sonner";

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
import {
  type BlueprintTemplate,
  fetchBoard,
  fetchSpaces,
  saveBoardAsBlueprint,
  type Space,
  updateBoard,
} from "@/lib/local-api";
import { useLocalWorkspace } from "@/providers/local-workspace-provider";

export const BoardOrganizeModal = ({
  boardId,
  boardTitle,
  mode,
  open,
  onOpenChange,
}: {
  boardId: string;
  boardTitle: string;
  mode: "organize" | "blueprint";
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) => {
  const { activeWorkspace } = useLocalWorkspace();
  const [spaces, setSpaces] = useState<Space[]>([]);
  const [spaceId, setSpaceId] = useState<string>("");
  const [tagsText, setTagsText] = useState("");

  const [bpName, setBpName] = useState(boardTitle);
  const [bpPersona, setBpPersona] =
    useState<BlueprintTemplate["persona"]>("custom");
  const [bpCategory, setBpCategory] = useState("Custom");
  const [bpDesc, setBpDesc] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setBpName(boardTitle);
    if (mode === "organize" && activeWorkspace?.id) {
      fetchSpaces(activeWorkspace.id)
        .then(setSpaces)
        .catch(() => setSpaces([]));
      fetchBoard(boardId)
        .then((b) => {
          setSpaceId(b?.spaceId || "");
          setTagsText(Array.isArray(b?.tags) ? b.tags.join(", ") : "");
        })
        .catch(() => {});
    }
  }, [open, mode, boardId, boardTitle, activeWorkspace?.id]);

  const handleSaveOrganize = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const tags = tagsText
        .split(",")
        .map((t) => t.trim().replace(/^#/, ""))
        .filter(Boolean)
        .slice(0, 8);
      await updateBoard({
        id: boardId,
        spaceId: spaceId || null,
        tags,
      });
      toast.success("Updated Space & tags.");
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save");
    } finally {
      setSaving(false);
    }
  };

  const handleSaveBlueprint = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bpName.trim()) return;
    setSaving(true);
    try {
      await saveBoardAsBlueprint({
        fromBoardId: boardId,
        name: bpName.trim(),
        persona: bpPersona,
        category: bpCategory.trim() || "Custom",
        description: bpDesc.trim(),
      });
      toast.success(`Saved "${bpName.trim()}" as a Blueprint!`);
      onOpenChange(false);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to save blueprint",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        {mode === "organize" ? (
          <>
            <DialogHeader>
              <DialogTitle>Space & Tags</DialogTitle>
              <DialogDescription>
                Assign &ldquo;{boardTitle}&rdquo; to a Space and add comma-separated tags.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSaveOrganize} className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-muted-foreground">
                  Space
                </label>
                <select
                  value={spaceId}
                  onChange={(e) => setSpaceId(e.target.value)}
                  className="w-full h-9 px-2.5 text-sm rounded-md border border-input bg-background"
                >
                  <option value="">No Space (Top-level)</option>
                  {spaces.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-muted-foreground">
                  Tags (comma-separated)
                </label>
                <Input
                  value={tagsText}
                  onChange={(e) => setTagsText(e.target.value)}
                  placeholder="e.g. algorithms, exam, research"
                />
              </div>
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => onOpenChange(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={saving}>
                  Save
                </Button>
              </DialogFooter>
            </form>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>Save Board as Blueprint</DialogTitle>
              <DialogDescription>
                Turn this board into a reusable template in your Persona Blueprints Library.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSaveBlueprint} className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-muted-foreground">
                  Blueprint Name
                </label>
                <Input
                  required
                  value={bpName}
                  onChange={(e) => setBpName(e.target.value)}
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-muted-foreground">
                    Persona
                  </label>
                  <select
                    value={bpPersona}
                    onChange={(e) =>
                      setBpPersona(e.target.value as BlueprintTemplate["persona"])
                    }
                    className="w-full h-9 px-2 text-sm rounded-md border border-input bg-background"
                  >
                    <option value="custom">Custom</option>
                    <option value="student">Student</option>
                    <option value="scholar">Scholar</option>
                    <option value="entrepreneur">Entrepreneur</option>
                    <option value="leader">Leader & Thinker</option>
                    <option value="creator">Content Creator</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-muted-foreground">
                    Category
                  </label>
                  <Input
                    value={bpCategory}
                    onChange={(e) => setBpCategory(e.target.value)}
                    placeholder="Workflow"
                  />
                </div>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-muted-foreground">
                  Description
                </label>
                <Input
                  value={bpDesc}
                  onChange={(e) => setBpDesc(e.target.value)}
                  placeholder="When to use this template..."
                />
              </div>
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => onOpenChange(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={saving}>
                  Save Blueprint
                </Button>
              </DialogFooter>
            </form>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
};
