"use client";

import { Laptop, Moon, Sun } from "lucide-react";

import { Hint } from "@/components/hint";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useLocalWorkspace } from "@/providers/local-workspace-provider";
import type { UITheme } from "@/types/canvas";

export const ThemeToggle = ({ compact = false }: { compact?: boolean }) => {
  const { session, setUiThemePreference } = useLocalWorkspace();
  const current = session?.uiTheme || "system";

  const Icon = current === "dark" ? Moon : current === "light" ? Sun : Laptop;

  const select = (next: UITheme) => {
    setUiThemePreference(next);
  };

  return (
    <DropdownMenu>
      <Hint label="App theme (Light / Dark / System)" side="bottom">
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant={compact ? "board" : "outline"}
            size={compact ? "icon" : "sm"}
            aria-label="Toggle app theme"
          >
            <Icon className="h-4 w-4" />
            {!compact && (
              <span className="ml-1.5 capitalize hidden md:inline">
                {current}
              </span>
            )}
          </Button>
        </DropdownMenuTrigger>
      </Hint>
      <DropdownMenuContent align="end" className="w-36">
        <DropdownMenuItem
          onClick={() => select("light")}
          className="cursor-pointer"
        >
          <Sun className="h-4 w-4 mr-2" />
          Light
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => select("dark")}
          className="cursor-pointer"
        >
          <Moon className="h-4 w-4 mr-2" />
          Dark
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => select("system")}
          className="cursor-pointer"
        >
          <Laptop className="h-4 w-4 mr-2" />
          System
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
