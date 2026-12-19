import { Star } from "lucide-react";
import Link from "next/link";

import { cn } from "@/lib/utils";

type FooterProps = {
  href: string;
  title: string;
  authorLabel: string;
  createdAtLabel: string;
  isFavourite: boolean;
  onClick: () => void;
  disabled: boolean;
};

export const Footer = ({
  href,
  title,
  authorLabel,
  createdAtLabel,
  isFavourite,
  onClick,
  disabled,
}: FooterProps) => {
  const handleClick = (e: React.MouseEvent<HTMLButtonElement, MouseEvent>) => {
    e.stopPropagation();
    e.preventDefault();

    onClick();
  };

  return (
    <div className="relative bg-card text-card-foreground px-3.5 py-3">
      <Link href={href} className="block pr-6">
        <p className="text-[13px] font-medium tracking-[-0.01em] truncate text-foreground">
          {title}
        </p>
        <p className="opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity text-[11px] text-muted-foreground truncate tabular-nums mt-0.5">
          {authorLabel}, {createdAtLabel}
        </p>
      </Link>
      <button
        type="button"
        aria-label={isFavourite ? "Remove from favourites" : "Add to favourites"}
        disabled={disabled}
        aria-disabled={disabled}
        onClick={handleClick}
        className={cn(
          "opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-primary rounded-md p-0.5 transition absolute top-3 right-3 text-muted-foreground hover:text-primary",
          isFavourite && "opacity-100",
          disabled && "cursor-not-allowed opacity-75",
        )}
      >
        <Star
          className={cn(
            "h-4 w-4",
            isFavourite && "fill-primary text-primary",
          )}
        />
      </button>
    </div>
  );
};
