import Image from "next/image";

export const EmptySearch = () => {
  return (
    <div className="h-full flex flex-col items-center justify-center p-4">
      <div className="surface-card rounded-2xl p-6 sm:p-8 max-w-md w-full flex flex-col items-center text-center">
        <Image src="/empty-search.svg" alt="Empty" height={140} width={140} />
        <h2 className="text-2xl font-semibold tracking-[-0.025em] mt-6 text-foreground">
          No results found.
        </h2>

        <p className="text-muted-foreground text-sm mt-2">
          Try searching for something else.
        </p>
      </div>
    </div>
  );
};
