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
      className="size-9 rounded-lg text-muted-foreground hover:text-foreground sm:size-8"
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
    <>
      <header className="sticky top-0 z-40 border-b border-border bg-background">
        <div className="mx-auto flex h-13 w-full max-w-5xl items-center justify-between px-4 sm:h-14 sm:px-6">
          <button
            type="button"
            onClick={() => setView("home")}
            className="rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
            aria-label="PinFetch home"
          >
            <Logo />
          </button>

          {/* Desktop navigation */}
          <nav aria-label="Primary" className="hidden items-center gap-1 sm:flex">
            {NAV.map(({ view: item, label, icon: Icon }) => {
              const active = view === item || (item === "home" && view === "preview");
              return (
                <button
                  key={item}
                  type="button"
                  onClick={() => setView(item)}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "relative flex h-8 items-center gap-1.5 rounded-lg px-3 text-sm font-medium transition-colors outline-none",
                    "focus-visible:ring-2 focus-visible:ring-ring/40",
                    active
                      ? "bg-secondary text-foreground"
                      : "text-muted-foreground hover:bg-secondary/60 hover:text-foreground",
                  )}
                >
                  <Icon className="size-3.5" />
                  <span>{label}</span>
                  {item === "history" && historyCount > 0 ? (
                    <span className="rounded-md border border-border bg-background px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-foreground">
                      {historyCount > 99 ? "99+" : historyCount}
                    </span>
                  ) : null}
                  {active ? (
                    <motion.span
                      layoutId="nav-indicator"
                      className="absolute inset-x-2.5 -bottom-[11px] h-0.5 bg-primary"
                      transition={{ duration: 0.14 }}
                    />
                  ) : null}
                </button>
              );
            })}
            <span className="mx-1.5 h-4 w-px bg-border" aria-hidden="true" />
            <ThemeToggle />
          </nav>

          {/* Mobile right action: crisp theme toggle only (nav lives in thumb dock) */}
          <div className="flex items-center gap-1 sm:hidden">
            <ThemeToggle />
          </div>
        </div>
      </header>

      {/* Mobile thumb-zone floating flat dock */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-40 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2 sm:hidden"
      >
        <div className="mx-auto grid max-w-sm grid-cols-3 gap-1 rounded-2xl border border-border bg-card p-1">
          {NAV.map(({ view: item, label, icon: Icon }) => {
            const active = view === item || (item === "home" && view === "preview");
            return (
              <button
                key={item}
                type="button"
                onClick={() => setView(item)}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative flex h-11 items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-medium transition-colors outline-none",
                  "focus-visible:ring-2 focus-visible:ring-ring/40",
                  active
                    ? "bg-foreground text-background"
                    : "text-muted-foreground active:bg-secondary",
                )}
              >
                <Icon className="size-4 shrink-0" />
                <span>{label}</span>
                {item === "history" && historyCount > 0 ? (
                  <span
                    className={cn(
                      "rounded-md px-1 py-0.5 font-mono text-[10px] font-semibold leading-none tabular-nums",
                      active
                        ? "bg-background/20 text-background"
                        : "bg-secondary text-foreground",
                    )}
                  >
                    {historyCount > 99 ? "99+" : historyCount}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}
