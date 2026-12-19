"use client";

import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { useApiMutation } from "@/hooks/use-api-mutation";
import { createBoard } from "@/lib/local-api";
import { cn } from "@/lib/utils";
import { useLocalWorkspace } from "@/providers/local-workspace-provider";

type NewBoardButtonProps = {
  orgId: string;
  spaceId?: string | null;
  disabled?: boolean;
};

export const NewBoardButton = ({
  orgId,
  spaceId,
  disabled,
}: NewBoardButtonProps) => {
  const router = useRouter();
  const { userId } = useLocalWorkspace();
  const { mutate, pending } = useApiMutation(createBoard);

  const onClick = () => {
    mutate({
      orgId,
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
    <button
      type="button"
      disabled={pending || disabled}
      aria-disabled={pending || disabled}
      onClick={onClick}
      className={cn(
        "group relative col-span-1 aspect-[100/127] rounded-2xl surface-card overflow-hidden flex flex-col items-center justify-center p-6 transition-[transform,box-shadow,border-color] duration-150 ease-out",
        pending || disabled
          ? "opacity-60 cursor-not-allowed"
          : "hover:-translate-y-0.5 hover:shadow-[shadow:var(--shadow-elevated),var(--surface-specular),var(--glow-hover)] active:scale-[0.97] motion-reduce:hover:translate-y-0",
      )}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-primary/[0.08] to-transparent"
      />
      <div className="relative h-12 w-12 rounded-2xl bg-primary text-primary-foreground flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform duration-150 motion-reduce:group-hover:scale-100">
        <Plus className="h-6 w-6 stroke-[2]" />
      </div>
      <p className="relative mt-3 text-sm font-medium text-foreground">
        New board
      </p>
      <p className="relative mt-0.5 text-[11px] text-muted-foreground">
        Blank canvas
      </p>
    </button>
  );
};
