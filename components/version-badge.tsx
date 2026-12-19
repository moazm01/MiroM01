"use client";

import { useEffect, useState } from "react";

type VersionBadgeProps = {
  initialVersion?: string;
};

export const VersionBadge = ({
  initialVersion = "dev",
}: VersionBadgeProps) => {
  const [version, setVersion] = useState(initialVersion || "dev");

  useEffect(() => {
    setVersion(initialVersion || "dev");
    if (initialVersion && initialVersion !== "dev" && initialVersion !== "local") {
      return;
    }

    let cancelled = false;
    fetch("/api/health", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { version?: string } | null) => {
        if (!cancelled && data?.version) {
          setVersion(data.version);
        }
      })
      .catch(() => {
        // ignore network errors
      });

    return () => {
      cancelled = true;
    };
  }, [initialVersion]);

  return (
    <footer
      data-testid="app-version"
      aria-label={`Application version ${version}`}
      className="pointer-events-none select-none fixed bottom-2.5 right-3 z-30 rounded-full border border-border/60 bg-background/80 px-2.5 py-0.5 font-mono text-[11px] leading-4 text-muted-foreground backdrop-blur-sm"
    >
      {version}
    </footer>
  );
};
