"use client";

import { Search } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import qs from "query-string";
import { type ChangeEvent, useEffect, useState } from "react";
import { useDebounceValue } from "usehooks-ts";

import { Input } from "@/components/ui/input";

export const SearchInput = () => {
  const router = useRouter();
  const searchParams = useSearchParams();
  const currentSearch = searchParams.get("search") || "";
  const favourites = searchParams.get("favourites") || undefined;
  const view = searchParams.get("view") || undefined;

  const [value, setValue] = useState(currentSearch);
  const [debouncedValue] = useDebounceValue(value, 350);

  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    setValue(e.target.value);
  };

  useEffect(() => {
    const normalizedDebounced = debouncedValue.trim();
    if (normalizedDebounced === currentSearch) return;

    const url = qs.stringifyUrl(
      {
        url: "/",
        query: {
          search: normalizedDebounced || undefined,
          favourites,
          view,
        },
      },
      { skipEmptyString: true, skipNull: true },
    );

    router.push(url);
  }, [debouncedValue, currentSearch, favourites, view, router]);

  return (
    <div className="w-full max-w-[460px] min-w-0 relative">
      <Search className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground h-4 w-4" />
      <Input
        className="w-full h-9 pl-9 rounded-xl bg-card border-border focus-visible:shadow-[shadow:var(--glow-focus)]"
        placeholder="Search boards"
        onChange={handleChange}
        value={value}
      />
    </div>
  );
};
