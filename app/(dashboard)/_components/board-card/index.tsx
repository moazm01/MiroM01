"use client";

import { formatDistanceToNow } from "date-fns";
import { MoreHorizontal } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { toast } from "sonner";

import { Actions } from "@/components/actions";
import { Skeleton } from "@/components/ui/skeleton";
import { useApiMutation } from "@/hooks/use-api-mutation";
import { favouriteBoard, unfavouriteBoard } from "@/lib/local-api";
import { useLocalWorkspace } from "@/providers/local-workspace-provider";

import { Footer } from "./footer";
import { Overlay } from "./overlay";

type BoardCardProps = {
  id: string;
  title: string;
  imageUrl: string;
  authorId: string;
  authorName: string;
  createdAt: number;
  orgId: string;
  isFavourite: boolean;
  tags?: string[];
};

export const BoardCard = ({
  id,
  title,
  imageUrl,
  authorId,
  authorName,
  createdAt,
  isFavourite,
  tags = [],
}: BoardCardProps) => {
  const { userId } = useLocalWorkspace();

  const authorLabel = userId === authorId ? "You" : authorName;
  const createdAtLabel = formatDistanceToNow(createdAt, {
    addSuffix: true,
  });

  const { mutate: onFavourite, pending: pendingFavourite } = useApiMutation(
    (boardId: string) => favouriteBoard(boardId, userId),
  );
  const { mutate: onUnfavourite, pending: pendingUnfavourite } = useApiMutation(
    (boardId: string) => unfavouriteBoard(boardId, userId),
  );

  const toggleFavourite = () => {
    if (isFavourite)
      onUnfavourite(id).catch(() => toast.error("Failed to unfavourite."));
    else onFavourite(id).catch(() => toast.error("Failed to favourite."));
  };

  return (
    <div className="group aspect-[100/127] rounded-2xl surface-card flex flex-col justify-between overflow-hidden relative hover:-translate-y-0.5 hover:shadow-[shadow:var(--shadow-elevated),var(--surface-specular),var(--glow-hover)] transition-[transform,box-shadow] duration-150 ease-out motion-reduce:hover:translate-y-0">
      <div className="relative flex-1 bg-neutral-100 dark:bg-[#111114] border-b border-border/60 overflow-hidden">
        <Link
          href={`/board/${id}`}
          aria-label={`Open ${title}`}
          className="block relative h-full w-full"
        >
          <Image src={imageUrl} alt={title} fill className="object-contain p-3" />
          <Overlay />
          {tags.length > 0 && (
            <div className="absolute bottom-2.5 left-2.5 right-2.5 flex flex-wrap gap-1 pointer-events-none">
              {tags.slice(0, 3).map((tag) => (
                <span
                  key={tag}
                  className="px-2 py-0.5 rounded-full bg-[#141416] text-white border border-white/15 text-[10px] font-medium"
                >
                  #{tag}
                </span>
              ))}
            </div>
          )}
        </Link>
        <Actions id={id} title={title} side="right">
          <button
            type="button"
            aria-label="Board actions"
            className="absolute top-2 right-2 z-10 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-primary rounded-lg bg-[#141416]/90 text-white border border-white/15 transition-opacity p-1.5 outline-none"
          >
            <MoreHorizontal className="h-4 w-4 text-white/85 hover:text-white transition-colors" />
          </button>
        </Actions>
      </div>

      <Footer
        href={`/board/${id}`}
        isFavourite={isFavourite}
        title={title}
        authorLabel={authorLabel}
        createdAtLabel={createdAtLabel}
        onClick={toggleFavourite}
        disabled={pendingFavourite || pendingUnfavourite}
      />
    </div>
  );
};

BoardCard.Skeleton = function BoardCardSkeleton() {
  return (
    <div className="aspect-[100/127] rounded-2xl surface-card flex overflow-hidden">
      <Skeleton className="h-full w-full rounded-none" />
    </div>
  );
};
