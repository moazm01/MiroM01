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
    <div className="h-full flex flex-col items-center justify-center p-4">
      <div className="surface-card rounded-2xl p-6 sm:p-8 max-w-md w-full flex flex-col items-center text-center">
        <Image src="/elements.svg" alt="Empty" height={180} width={180} />

        <h2 className="text-2xl font-semibold tracking-[-0.025em] mt-6 text-foreground">
          Welcome to Miro M01
        </h2>
        <p className="text-sm text-muted-foreground mt-2">
          Create a local workspace to get started.
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-2 w-full">
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Workspace name"
            className="w-full sm:w-52 rounded-xl"
            disabled={isPending || !isLoaded}
          />
          <Button
            size="lg"
            onClick={handleCreateOrganization}
            disabled={isPending || !isLoaded}
            className="rounded-xl w-full sm:w-auto"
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
    </div>
  );
};
