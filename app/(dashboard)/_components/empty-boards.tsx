"use client";

import { Sparkles } from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { useApiMutation } from "@/hooks/use-api-mutation";
import { createBoard } from "@/lib/local-api";
import { useLocalWorkspace } from "@/providers/local-workspace-provider";

export const EmptyBoards = ({
  spaceId,
  onOpenBlueprints,
}: {
  spaceId?: string | null;
  onOpenBlueprints?: () => void;
}) => {
  const router = useRouter();
  const { mutate, pending } = useApiMutation(createBoard);
  const { activeWorkspace, userId } = useLocalWorkspace();

  const onClick = () => {
    if (!activeWorkspace) return;

    mutate({
      orgId: activeWorkspace.id,
      title: "Untitled",
      userId,
      spaceId,
    })
      .then((id) => {
        toast.success("Board created.");
        router.push(`/board/${id}`);
      })
      .catch(() => toast.error("Failed to create board."));
  };
  return (
    <div className="h-full flex flex-col items-center justify-center p-4">
      <div className="surface-card rounded-2xl p-6 sm:p-8 max-w-md w-full flex flex-col items-center text-center">
        <Image src="/empty-boards.svg" alt="Empty" height={110} width={110} />
        <h2 className="text-2xl font-semibold tracking-[-0.025em] mt-6 text-foreground">
          Create your first board.
        </h2>

        <p className="text-muted-foreground text-sm mt-2">
          Start blank or launch from a Student, Scholar, Entrepreneur, Leader, or Creator Blueprint.
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <Button
            disabled={pending}
            aria-disabled={pending}
            onClick={onClick}
            size="lg"
            className="rounded-xl"
          >
            Create board
          </Button>
          {onOpenBlueprints && (
            <Button
              type="button"
              variant="outline"
              size="lg"
              onClick={onOpenBlueprints}
              className="rounded-xl"
            >
              <Sparkles className="h-4 w-4 mr-2 text-primary" />
              Persona Blueprints
            </Button>
          )}
        </div>
      </div>
    </div>
  );
};
