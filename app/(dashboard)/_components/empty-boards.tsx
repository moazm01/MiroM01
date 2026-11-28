"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { useApiMutation } from "@/hooks/use-api-mutation";
import { createBoard } from "@/lib/local-api";
import { useLocalWorkspace } from "@/providers/local-workspace-provider";

export const EmptyBoards = () => {
  const router = useRouter();
  const { mutate, pending } = useApiMutation(createBoard);
  const { activeWorkspace, userId } = useLocalWorkspace();

  const onClick = () => {
    if (!activeWorkspace) return;

    mutate({
      orgId: activeWorkspace.id,
      title: "Untitled",
      userId,
    })
      .then((id) => {
        toast.success("Board created.");
        router.push(`/board/${id}`);
      })
      .catch(() => toast.error("Failed to create board."));
  };
  return (
    <div className="h-full flex flex-col items-center justify-center">
      <Image src="/empty-boards.svg" alt="Empty" height={110} width={110} />
      <h2 className="text-2xl font-semibold mt-6">Create your first board.</h2>

      <p className="text-muted-foreground text-sm mt-2">
        Start by creating a board for your workspace.
      </p>

      <div className="mt-6">
        <Button
          disabled={pending}
          aria-disabled={pending}
          onClick={onClick}
          size="lg"
        >
          Create board
        </Button>
      </div>
    </div>
  );
};
