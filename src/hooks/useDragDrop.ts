"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { usePinfetch } from "@/lib/store";
import { isSupportedFile } from "@/lib/pinterest/adapter";
import { extractUrl, validateInput } from "@/lib/pinterest/validator";

/**
 * PinFetch — hidden drag-and-drop.
 *
 * No permanent drop zone. A full-page surface appears only while something is
 * being dragged, reads whatever the browser exposes (files, uri-list, plain
 * text), and rejects anything it can't honestly use.
 */

export type DragPhase = "idle" | "active" | "accepted" | "rejected";

const FLASH_MS = 600;

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName.toLowerCase();
  return tag === "input" || tag === "textarea" || tag === "select";
}

export function useDragDrop(): DragPhase {
  const [phase, setPhase] = useState<DragPhase>("idle");
  const depth = useRef(0);
  const cancelled = useRef(false);
  const flashTimer = useRef<number | null>(null);

  const resolve = usePinfetch((s) => s.resolveUrl);
  const resolveFiles = usePinfetch((s) => s.resolveFiles);
  const setInputUrl = usePinfetch((s) => s.setInputUrl);

  const flash = useCallback((next: "accepted" | "rejected") => {
    setPhase(next);
    if (flashTimer.current) window.clearTimeout(flashTimer.current);
    flashTimer.current = window.setTimeout(() => {
      depth.current = 0;
      setPhase("idle");
    }, FLASH_MS);
  }, []);

  useEffect(() => {
    const onDragEnter = (e: DragEvent) => {
      if (isEditableTarget(e.target)) return;
      e.preventDefault();
      cancelled.current = false;
      depth.current += 1;
      if (phase !== "accepted" && phase !== "rejected") setPhase("active");
    };

    const onDragOver = (e: DragEvent) => {
      // Required so the browser lets us receive the drop instead of navigating.
      if (isEditableTarget(e.target)) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = "copy";
    };

    const onDragLeave = (e: DragEvent) => {
      if (isEditableTarget(e.target)) return;
      e.preventDefault();
      depth.current -= 1;
      if (depth.current <= 0 && phase === "active") {
        depth.current = 0;
        setPhase("idle");
      }
    };

    const onDrop = (e: DragEvent) => {
      if (isEditableTarget(e.target)) return;
      e.preventDefault();
      e.stopPropagation();
      depth.current = 0;

      const dt = e.dataTransfer;
      if (!dt) {
        flash("rejected");
        toast.error("Nothing readable was dropped.");
        return;
      }

      if (cancelled.current) {
        cancelled.current = false;
        return;
      }

      // 1) Local files — the browser always exposes these fully.
      const files = Array.from(dt.files ?? []);
      if (files.length > 0) {
        const supported = files.filter(isSupportedFile);
        const rejected = files.length - supported.length;
        if (supported.length > 0) {
          flash("accepted");
          void resolveFiles(supported);
          if (rejected > 0) {
            toast.warning(`${rejected} file${rejected > 1 ? "s were" : " was"} skipped`, {
              description: "PinFetch accepts images and videos up to 512 MB.",
            });
          }
        } else {
          flash("rejected");
          toast.error("Unsupported file type", {
            description: "PinFetch accepts image and video files.",
            duration: 8000,
          });
        }
        return;
      }

      // 2) Links — uri-list first, then any plain text that contains a URL.
      const uriList = dt.getData("text/uri-list");
      const plain = dt.getData("text/plain");
      const text = uriList || plain;
      const url = text ? extractUrl(text) : null;

      if (!url) {
        flash("rejected");
        toast.error("That item doesn't contain a link", {
          description: "Browsers only expose dragged text and files — drop a Pinterest link, an image, or a video.",
          duration: 8000,
        });
        return;
      }

      const validation = validateInput(url);
      if (validation.ok) {
        flash("accepted");
        setInputUrl(url);
        void resolve(url, { silent: true });
      } else {
        flash("rejected");
        toast.error(validation.error, {
          description: validation.hint,
          duration: 9000,
        });
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === "Escape" && phase === "active") {
        cancelled.current = true;
        depth.current = 0;
        setPhase("idle");
      }
    };

    window.addEventListener("dragenter", onDragEnter);
    window.addEventListener("dragover", onDragOver);
    window.addEventListener("dragleave", onDragLeave);
    window.addEventListener("drop", onDrop);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("dragenter", onDragEnter);
      window.removeEventListener("dragover", onDragOver);
      window.removeEventListener("dragleave", onDragLeave);
      window.removeEventListener("drop", onDrop);
      window.removeEventListener("keyup", onKeyUp);
      if (flashTimer.current) window.clearTimeout(flashTimer.current);
    };
  }, [phase, flash, resolve, resolveFiles, setInputUrl]);

  return phase;
}
