"use client";

import {
  BookOpen,
  Compass,
  Cpu,
  Layers,
  Loader2,
  Rocket,
  Sparkles,
  Trash2,
  Video,
} from "lucide-react";
import { useRouter } from "next/navigation";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  type BlueprintTemplate,
  deleteBlueprint,
  fetchBlueprints,
  instantiateBlueprint,
} from "@/lib/local-api";
import { useLocalWorkspace } from "@/providers/local-workspace-provider";

const PERSONAS: {
  id: "all" | BlueprintTemplate["persona"];
  label: string;
  icon: typeof Layers;
}[] = [
  { id: "all", label: "All", icon: Layers },
  { id: "student", label: "Student", icon: Cpu },
  { id: "scholar", label: "Scholar", icon: BookOpen },
  { id: "entrepreneur", label: "Entrepreneur", icon: Rocket },
  { id: "leader", label: "Leader & Thinker", icon: Compass },
  { id: "creator", label: "Content Creator", icon: Video },
  { id: "custom", label: "Custom", icon: Sparkles },
];

type BlueprintsModalProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  spaceId?: string | null;
};

export const BlueprintsModal = ({
  open,
  onOpenChange,
  spaceId = null,
}: BlueprintsModalProps) => {
  const router = useRouter();
  const { activeWorkspace, userId } = useLocalWorkspace();
  const [blueprints, setBlueprints] = useState<BlueprintTemplate[]>([]);
  const [personaFilter, setPersonaFilter] =
    useState<"all" | BlueprintTemplate["persona"]>("all");
  const [loading, setLoading] = useState(false);
  const [creatingId, setCreatingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const list = await fetchBlueprints();
      setBlueprints(list);
    } catch {
      toast.error("Failed to load blueprints.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open) load();
  }, [open, load]);

  const filtered = useMemo(() => {
    if (personaFilter === "all") return blueprints;
    return blueprints.filter((b) => b.persona === personaFilter);
  }, [blueprints, personaFilter]);

  const handleUse = async (bp: BlueprintTemplate) => {
    if (!activeWorkspace) return;
    setCreatingId(bp.id);
    try {
      const newBoardId = await instantiateBlueprint({
        blueprintId: bp.id,
        orgId: activeWorkspace.id,
        spaceId,
        userId,
      });
      toast.success(`Created "${bp.name}"`);
      onOpenChange(false);
      router.push(`/board/${newBoardId}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create board");
    } finally {
      setCreatingId(null);
    }
  };

  const handleDeleteCustom = async (bp: BlueprintTemplate) => {
    try {
      await deleteBlueprint(bp.id);
      setBlueprints((prev) => prev.filter((item) => item.id !== bp.id));
      toast.success("Deleted custom blueprint.");
    } catch {
      toast.error("Failed to delete blueprint.");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[86vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 tracking-[-0.025em]">
            <Sparkles className="h-5 w-5 text-primary" />
            Persona Blueprints Library
          </DialogTitle>
          <DialogDescription>
            Launch ready-made workflows tailored for Students, Scholars, Entrepreneurs, Leaders, and Content Creators — laid out locally in one click.
          </DialogDescription>
        </DialogHeader>

        {/* Persona Filter Pills */}
        <div className="flex flex-wrap items-center gap-1.5 pb-3 border-b border-border">
          {PERSONAS.map((p) => {
            const Icon = p.icon;
            const active = personaFilter === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => setPersonaFilter(p.id)}
                className={`px-3 py-1.5 rounded-full text-xs font-medium flex items-center gap-1.5 transition-colors ${
                  active
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "bg-muted hover:bg-accent text-muted-foreground hover:text-foreground border border-border/60"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {p.label}
              </button>
            );
          })}
        </div>

        {/* Gallery */}
        <div className="flex-1 overflow-y-auto py-2 pr-1">
          {loading ? (
            <div className="py-12 flex items-center justify-center text-sm text-muted-foreground gap-2">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading blueprints...
            </div>
          ) : filtered.length === 0 ? (
            <div className="py-12 text-center text-sm text-muted-foreground">
              No blueprints in this category yet. Save any board as a Blueprint from its menu!
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {filtered.map((bp) => (
                <div
                  key={bp.id}
                  className="rounded-2xl surface-card p-4 flex flex-col justify-between gap-3 hover:border-primary/40 hover:shadow-[shadow:var(--shadow-elevated),var(--surface-specular),var(--glow-hover)] transition-[border-color,box-shadow] duration-150"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-semibold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-primary/[0.12] text-primary dark:bg-primary/20 dark:text-[#409CFF]">
                        {bp.persona} • {bp.category}
                      </span>
                      {!bp.isBuiltin && (
                        <button
                          type="button"
                          onClick={() => handleDeleteCustom(bp)}
                          className="text-muted-foreground hover:text-destructive p-1 rounded-lg transition-colors"
                          title="Delete custom blueprint"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                    <h3 className="text-sm font-semibold tracking-[-0.015em]">
                      {bp.name}
                    </h3>
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      {bp.description}
                    </p>
                  </div>

                  <div className="flex justify-end">
                    <Button
                      size="sm"
                      disabled={creatingId !== null}
                      onClick={() => handleUse(bp)}
                      className="rounded-xl"
                    >
                      {creatingId === bp.id ? (
                        <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                      ) : (
                        <Sparkles className="h-3.5 w-3.5 mr-1.5" />
                      )}
                      Use Blueprint
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};
