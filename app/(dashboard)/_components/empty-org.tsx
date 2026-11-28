"use client";

import { Loader2Icon, PlusIcon } from "lucide-react";
import Image from "next/image";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useLocalWorkspace } from "@/providers/local-workspace-provider";

export const EmptyOrg = () => {
  const { isLoaded, createWorkspace } = useLocalWorkspace();
  const [name, setName] = useState("Personal Studio");
  const [isPending, startTransition] = useTransition();

  const handleCreateOrganization = () => {
    const trimmed = name.trim();
    if (!trimmed) {
      toast.error("Workspace name is required.");
      return;
    }
    startTransition(async () => {
      try {
        await createWorkspace(trimmed);
        toast.success("Workspace created.");
      } catch (err) {
        toast.error(
          err instanceof Error ? err.message : "Unable to create workspace!",
        );
      }
    });
  };

  return (
    <div className="h-full flex flex-col items-center justify-center">
      <Image src="/elements.svg" alt="Empty" height={200} width={200} />

      <h2 className="text-2xl font-semibold mt-6">Welcome to Miro</h2>
      <p className="text-sm text-muted-foreground mt-2">
        Create a local workspace to get started.
      </p>

      <div className="mt-6 flex items-center gap-2">
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Workspace name"
          className="w-52"
          disabled={isPending || !isLoaded}
        />
        <Button
          size="lg"
          onClick={handleCreateOrganization}
          disabled={isPending || !isLoaded}
        >
          {isPending ? (
            <Loader2Icon
              className="size-4 animate-spin mr-2"
              strokeWidth={2.5}
            />
          ) : (
            <PlusIcon className="size-4 mr-1.5" strokeWidth={2.5} />
          )}
          Create workspace
        </Button>
      </div>
    </div>
  );
};
