"use client";

import { useCallback, useEffect } from "react";
import { toast } from "sonner";
import { usePinfetch } from "@/lib/store";
import { extractUrl, validateInput } from "@/lib/pinterest/validator";

/**
 * PinFetch — clipboard integration.
 *
 * A Pinterest link pasted anywhere on the page (not inside another field)
 * lands in the input and, unless the user opted out, resolves immediately.
 */

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName.toLowerCase();
  return tag === "input" || tag === "textarea" || tag === "select";
}

export function useClipboard(): void {
  const setInputUrl = usePinfetch((s) => s.setInputUrl);
  const inputRef = usePinfetch((s) => s.inputUrl);
  const inputErrorRef = usePinfetch((s) => s.inputError);
  const viewRef = usePinfetch((s) => s.view);

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      if (isEditableTarget(e.target)) return;
      const text = e.clipboardData?.getData("text/plain");
      if (!text) return;
      const url = extractUrl(text);
      if (!url) return;

      const validation = validateInput(url);
      if (validation.ok) {
        setInputUrl(url);
        const { resolveUrl, settings } = usePinfetch.getState();
        if (settings.autoResolvePaste) {
          void resolveUrl(url, { silent: true });
        } else {
          toast("Pinterest link pasted", {
            description: "Press Find media to resolve it.",
          });
        }
      } else if (viewRef === "home" && !inputRef && !inputErrorRef) {
        // Not a supported link — put it in the field so the inline hint explains why.
        setInputUrl(url);
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [setInputUrl, inputRef, inputErrorRef, viewRef]);
}

export function readClipboardAndSubmit(): void {
  const setInputUrl = usePinfetch.getState().setInputUrl;
  const resolveUrl = usePinfetch.getState().resolveUrl;
  navigator.clipboard
    .readText()
    .then((text) => {
      const url = extractUrl(text.trim());
      if (!url) {
        toast.error("No link found in your clipboard.", {
          description: "Copy a Pinterest Pin link or a pinimg.com media address first.",
        });
        return;
      }
      setInputUrl(url);
      void resolveUrl(url);
    })
    .catch(() => {
      toast.error("Clipboard access was blocked by your browser.", {
        description: "Click the input and paste with Ctrl/Cmd + V instead.",
      });
    });
}

/** Used by the paste button — keeps the call site tiny. */
export function usePasteButtonHandler(): () => void {
  return useCallback(() => readClipboardAndSubmit(), []);
}
