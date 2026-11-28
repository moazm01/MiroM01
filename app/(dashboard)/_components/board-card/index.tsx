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
};

export const BoardCard = ({
  id,
  title,
  imageUrl,
  authorId,
  authorName,
  createdAt,
  isFavourite,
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
    <div className="group aspect-[100/127] border border-border rounded-lg flex flex-col justify-between overflow-hidden relative">
      <div className="relative flex-1 bg-amber-50 dark:bg-neutral-800">
        <Link
          href={`/board/${id}`}
          aria-label={`Open ${title}`}
          className="block relative h-full w-full"
        >
          <Image src={imageUrl} alt={title} fill className="object-fit" />
          <Overlay />
        </Link>
        <Actions id={id} title={title} side="right">
          <button
            type="button"
            aria-label="Board actions"
            className="absolute top-1 right-1 z-10 opacity-0 group-hover:opacity-100 transition-opacity px-3 py-2 outline-none"
          >
            <MoreHorizontal className="text-white opacity-75 hover:opacity-100 transition-opacity" />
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
    <div className="aspect-[100/127] rounded-lg flex overflow-hidden">
      <Skeleton className="h-full w-full" />
    </div>
  );
};
