"use client";

import { Check, Laptop, Moon, Sun } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { useLocalWorkspace } from "@/providers/local-workspace-provider";
import type { UITheme } from "@/types/canvas";

export const ThemeToggle = ({ compact = false }: { compact?: boolean }) => {
  const { session, setUiThemePreference } = useLocalWorkspace();
  const current = session?.uiTheme || "dark";

  const Icon = current === "dark" ? Moon : current === "light" ? Sun : Laptop;

  const select = (next: UITheme) => {
    // Suppress CSS transitions for 1 frame so light <-> dark swap snaps cleanly without smearing
    if (typeof document !== "undefined") {
      const style = document.createElement("style");
      style.appendChild(
        document.createTextNode(
          "*,*::before,*::after{transition:none!important}",
        ),
      );
      document.head.appendChild(style);
      setUiThemePreference(next);
      void document.body.offsetHeight;
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          style.remove();
        });
      });
      return;
    }
    setUiThemePreference(next);
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant={compact ? "board" : "outline"}
          size={compact ? "icon" : "sm"}
          aria-label="Toggle app theme"
          title="App theme (Light / Dark / System)"
          className={cn(!compact && "rounded-xl surface-card hover:bg-accent")}
        >
          <Icon className="h-4 w-4" />
          {!compact && (
            <span className="ml-1.5 capitalize hidden md:inline">
              {current}
            </span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-40">
        <DropdownMenuItem
          onClick={() => select("light")}
          className={cn(
            "cursor-pointer justify-between",
            current === "light" &&
              "bg-primary/[0.12] text-primary dark:bg-primary/20 dark:text-[#409CFF] font-medium",
          )}
        >
          <span className="flex items-center">
            <Sun className="h-4 w-4 mr-2" />
            Light
          </span>
          {current === "light" && <Check className="h-3.5 w-3.5" />}
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => select("dark")}
          className={cn(
            "cursor-pointer justify-between",
            current === "dark" &&
              "bg-primary/[0.12] text-primary dark:bg-primary/20 dark:text-[#409CFF] font-medium",
          )}
        >
          <span className="flex items-center">
            <Moon className="h-4 w-4 mr-2" />
            Dark
          </span>
          {current === "dark" && <Check className="h-3.5 w-3.5" />}
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => select("system")}
          className={cn(
            "cursor-pointer justify-between",
            current === "system" &&
              "bg-primary/[0.12] text-primary dark:bg-primary/20 dark:text-[#409CFF] font-medium",
          )}
        >
          <span className="flex items-center">
            <Laptop className="h-4 w-4 mr-2" />
            System
          </span>
          {current === "system" && <Check className="h-3.5 w-3.5" />}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
