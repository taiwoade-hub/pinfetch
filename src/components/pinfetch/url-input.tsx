"use client";

import { forwardRef } from "react";
import { motion } from "framer-motion";
import { ArrowRight, ClipboardPaste, Link2, Loader2, X } from "lucide-react";
import { usePinfetch } from "@/lib/store";
import { extractUrl, validateInput } from "@/lib/pinterest/validator";
import { usePasteButtonHandler } from "@/hooks/useClipboard";
import { Button } from "@/components/ui/button";
import { shake } from "@/lib/animations";
import { cn } from "@/lib/utils";

interface UrlInputProps {
  autoFocus?: boolean;
  compact?: boolean;
}

export const UrlInput = forwardRef<HTMLInputElement, UrlInputProps>(
  function UrlInput({ autoFocus, compact }, ref) {
    const inputUrl = usePinfetch((s) => s.inputUrl);
    const inputError = usePinfetch((s) => s.inputError);
    const resolving = usePinfetch((s) => s.resolving);
    const autoResolvePaste = usePinfetch((s) => s.settings.autoResolvePaste);
    const setInputUrl = usePinfetch((s) => s.setInputUrl);
    const submitUrl = usePinfetch((s) => s.submitUrl);
    const resolveUrl = usePinfetch((s) => s.resolveUrl);
    const onPasteClick = usePasteButtonHandler();

    const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
      if (!autoResolvePaste || resolving) return;
      const pasted = e.clipboardData?.getData("text/plain")?.trim();
      if (!pasted) return;
      const extracted = extractUrl(pasted) ?? pasted;
      const check = validateInput(extracted);
      if (check.ok) {
        e.preventDefault();
        setInputUrl(extracted);
        void resolveUrl(extracted);
      }
    };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === "Escape" && inputUrl) {
        e.preventDefault();
        setInputUrl("");
      }
    };

    if (compact) {
      return (
        <form
          className={cn(
            "flex w-full items-center gap-1.5 rounded-xl border bg-card p-1 transition-colors",
            inputError
              ? "border-destructive focus-within:border-destructive"
              : "border-border focus-within:border-foreground/40",
          )}
          onSubmit={(e) => {
            e.preventDefault();
            if (!resolving) void submitUrl();
          }}
        >
          <div className="flex min-w-0 flex-1 items-center">
            <Link2 className="pointer-events-none ml-2.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <input
              ref={ref}
              value={inputUrl}
              onChange={(e) => setInputUrl(e.target.value)}
              onKeyDown={handleKeyDown}
              onPaste={handlePaste}
              spellCheck={false}
              autoComplete="off"
              inputMode="url"
              placeholder="Paste another pin.it link…"
              aria-label="Pinterest link"
              aria-invalid={Boolean(inputError)}
              className="h-9 w-full min-w-0 bg-transparent px-2.5 text-sm text-foreground outline-none placeholder:text-muted-foreground sm:h-8"
            />
            {inputUrl.length > 0 && !resolving ? (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Clear link"
                onClick={() => setInputUrl("")}
                className="size-7 shrink-0 rounded-lg text-muted-foreground hover:text-foreground"
              >
                <X className="size-3.5" />
              </Button>
            ) : null}
          </div>
          <Button
            type="submit"
            disabled={resolving || inputUrl.trim().length === 0}
            size="sm"
            className="h-9 shrink-0 rounded-lg px-3.5 text-xs font-medium sm:h-8"
          >
            {resolving ? <Loader2 className="size-3.5 animate-spin" /> : "Fetch"}
          </Button>
        </form>
      );
    }

    return (
      <div className="w-full">
        {/* Two-tier tactile card on mobile; sleek single-row bar on sm+ */}
        <form
          className={cn(
            "mx-auto flex w-full max-w-2xl flex-col overflow-hidden rounded-2xl border bg-card transition-colors sm:flex-row sm:items-center sm:gap-1.5 sm:p-1.5",
            inputError
              ? "border-destructive focus-within:border-destructive"
              : "border-border focus-within:border-foreground/40",
          )}
          onSubmit={(e) => {
            e.preventDefault();
            if (!resolving) void submitUrl();
          }}
        >
          <div className="flex min-w-0 flex-1 items-center px-1.5 pt-1.5 sm:p-0">
            <Link2
              className="pointer-events-none ml-2.5 size-4 shrink-0 text-muted-foreground sm:ml-3"
              aria-hidden="true"
            />
            <input
              ref={ref}
              value={inputUrl}
              onChange={(e) => setInputUrl(e.target.value)}
              onKeyDown={handleKeyDown}
              onPaste={handlePaste}
              autoFocus={autoFocus}
              spellCheck={false}
              autoComplete="off"
              inputMode="url"
              placeholder="Paste a pin.it or pinterest.com link"
              aria-label="Pinterest link"
              aria-invalid={Boolean(inputError)}
              className="h-12 w-full min-w-0 bg-transparent px-2.5 text-[15px] text-foreground outline-none placeholder:text-muted-foreground sm:h-11"
            />
            {inputUrl.length > 0 && !resolving ? (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Clear link"
                onClick={() => setInputUrl("")}
                className="mr-1 size-8 shrink-0 rounded-lg text-muted-foreground hover:text-foreground sm:mr-0 sm:size-7"
              >
                <X className="size-4 sm:size-3.5" />
              </Button>
            ) : null}
          </div>

          {/* Mobile bottom action bar / Desktop inline buttons */}
          <div className="grid grid-cols-2 gap-1.5 border-t border-border p-1.5 sm:flex sm:shrink-0 sm:items-center sm:border-t-0 sm:p-0">
            <Button
              type="button"
              variant="secondary"
              onClick={onPasteClick}
              className="h-11 rounded-xl text-sm font-medium sm:h-9 sm:rounded-lg sm:bg-transparent sm:px-2.5 sm:text-xs sm:text-muted-foreground sm:hover:bg-secondary sm:hover:text-foreground"
            >
              <ClipboardPaste className="size-4 sm:size-3.5" />
              <span>Paste</span>
            </Button>

            <Button
              type="submit"
              disabled={resolving || inputUrl.trim().length === 0}
              className="h-11 rounded-xl px-5 text-sm font-medium sm:h-11"
            >
              {resolving ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  <span>Fetching</span>
                </>
              ) : (
                <>
                  <span>Fetch</span>
                  <ArrowRight className="size-4" />
                </>
              )}
            </Button>
          </div>
        </form>

        <div className="mx-auto mt-2.5 w-full max-w-2xl" aria-live="polite">
          {inputError ? (
            <motion.div
              key={inputError.message}
              variants={shake}
              initial="hidden"
              animate="show"
              className="rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-2.5 text-left"
            >
              <p className="text-sm font-medium text-destructive">{inputError.message}</p>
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
