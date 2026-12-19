import Image from "next/image";

export const EmptyFavourites = () => {
  return (
    <div className="h-full flex flex-col items-center justify-center p-4">
      <div className="surface-card rounded-2xl p-6 sm:p-8 max-w-md w-full flex flex-col items-center text-center">
        <Image src="/empty-favourites.svg" alt="Empty" height={140} width={140} />
        <h2 className="text-2xl font-semibold tracking-[-0.025em] mt-6 text-foreground">
          No favourite boards.
        </h2>

        <p className="text-muted-foreground text-sm mt-2">
          Try favouriting a board.
        </p>
      </div>
    </div>
  );
};
