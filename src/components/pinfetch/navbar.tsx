"use client";

import { motion } from "framer-motion";
import { History, Home, Moon, Settings, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { usePinfetch, type ViewKind } from "@/lib/store";
import { Button } from "@/components/ui/button";
import { Logo } from "./logo";
import { cn } from "@/lib/utils";

const NAV: { view: ViewKind; label: string; icon: typeof Home }[] = [
  { view: "home", label: "Home", icon: Home },
  { view: "history", label: "History", icon: History },
  { view: "settings", label: "Settings", icon: Settings },
];

function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();

  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label="Toggle theme"
      onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
      className="rounded-lg"
    >
      <Sun className="hidden size-4 dark:block" />
      <Moon className="block size-4 dark:hidden" />
    </Button>
  );
}

export function Navbar() {
  const view = usePinfetch((s) => s.view);
  const setView = usePinfetch((s) => s.setView);
  const historyCount = usePinfetch((s) => s.history.length);

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background">
      <div className="mx-auto flex h-16 w-full max-w-4xl items-center justify-between px-4 sm:px-6">
        <button
          type="button"
          onClick={() => setView("home")}
          className="rounded-lg outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40"
          aria-label="PinFetch home"
        >
          <Logo />
        </button>

        <nav aria-label="Primary" className="flex items-center gap-1 sm:gap-2">
          {NAV.map(({ view: item, label, icon: Icon }) => {
            const active = view === item;
            return (
              <button
                key={item}
                type="button"
                onClick={() => setView(item)}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative flex h-9 items-center gap-2 rounded-lg px-2.5 text-sm font-medium transition-colors outline-none sm:px-3",
                  "focus-visible:ring-[3px] focus-visible:ring-ring/40",
                  active
                    ? "text-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <Icon className="size-4" />
                <span className="hidden sm:inline">{label}</span>
                {item === "history" && historyCount > 0 ? (
                  <span className="rounded-full bg-secondary px-1.5 text-[11px] font-semibold text-secondary-foreground">
                    {historyCount > 99 ? "99+" : historyCount}
                  </span>
                ) : null}
                {active ? (
                  <motion.span
                    layoutId="nav-underline"
                    className="absolute inset-x-2 -bottom-[1px] h-0.5 rounded-full bg-primary"
                    transition={{ type: "spring", stiffness: 400, damping: 32 }}
                  />
                ) : null}
              </button>
            );
          })}
          <span className="mx-1 hidden h-5 w-px bg-border sm:block" aria-hidden="true" />
          <ThemeToggle />
        </nav>
      </div>
    </header>
  );
}
