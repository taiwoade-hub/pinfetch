"use client";

import { forwardRef } from "react";
import { motion } from "framer-motion";
import { ArrowRight, ClipboardPaste, Link2, Loader2 } from "lucide-react";
import { usePinfetch } from "@/lib/store";
import { usePasteButtonHandler } from "@/hooks/useClipboard";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { shake } from "@/lib/animations";

export const UrlInput = forwardRef<HTMLInputElement, { autoFocus?: boolean }>(
  function UrlInput({ autoFocus }, ref) {
    const inputUrl = usePinfetch((s) => s.inputUrl);
    const inputError = usePinfetch((s) => s.inputError);
    const resolving = usePinfetch((s) => s.resolving);
    const setInputUrl = usePinfetch((s) => s.setInputUrl);
    const submitUrl = usePinfetch((s) => s.submitUrl);
    const onPasteClick = usePasteButtonHandler();

    return (
      <div className="w-full">
        <form
          className="mx-auto flex w-full max-w-2xl flex-col gap-2.5 sm:flex-row sm:items-center"
          onSubmit={(e) => {
            e.preventDefault();
            if (!resolving) void submitUrl();
          }}
        >
          <div className="relative flex-1">
            <Link2
              className="pointer-events-none absolute left-3.5 top-1/2 size-4.5 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              ref={ref}
              value={inputUrl}
              onChange={(e) => setInputUrl(e.target.value)}
              autoFocus={autoFocus}
              spellCheck={false}
              autoComplete="off"
              inputMode="url"
              placeholder="Paste a Pinterest link or a pinimg.com media address"
              aria-label="Pinterest link"
              aria-invalid={Boolean(inputError)}
              className="h-13 rounded-xl border-border bg-card pl-10.5 pr-24 text-[15px] shadow-xs transition-all duration-200 placeholder:text-muted-foreground focus-visible:border-primary focus-visible:ring-primary/25"
            />
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onPasteClick}
              className="absolute right-2 top-1/2 h-8.5 -translate-y-1/2 rounded-lg text-muted-foreground hover:text-foreground"
            >
              <ClipboardPaste className="size-4" />
              <span className="text-xs font-medium">Paste</span>
            </Button>
          </div>

          <Button
            type="submit"
            disabled={resolving || inputUrl.trim().length === 0}
            size="lg"
            className="h-13 rounded-xl px-6 text-[15px]"
          >
            {resolving ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Looking…
              </>
            ) : (
              <>
                Find media
                <ArrowRight className="size-4" />
              </>
            )}
          </Button>
        </form>

        <div className="mx-auto mt-3 w-full max-w-2xl" aria-live="polite">
          {inputError ? (
            <motion.div
              key={inputError.message}
              variants={shake}
              initial="hidden"
              animate="show"
              className="rounded-xl border border-destructive/25 bg-destructive/5 px-4 py-2.5"
            >
              <p className="text-sm font-medium text-destructive">
                {inputError.message}
              </p>
              {inputError.hint ? (
                <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                  {inputError.hint}
                </p>
              ) : null}
            </motion.div>
          ) : null}
        </div>
      </div>
    );
  },
);
