"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { usePinfetch } from "@/lib/store";
import { isSupportedFile } from "@/lib/pinterest/adapter";
import { extractUrl, validateInput } from "@/lib/pinterest/validator";

/**
 * PinFetch — hidden drag-and-drop.
 *
 * A clean overlay appears only while dragging over the window and clears
 * immediately after a drop (or as soon as media is shown), never sticking on
 * screen.
 */

export type DragPhase = "idle" | "active" | "accepted" | "rejected";

const ACCEPT_FLASH_MS = 280;
const REJECT_FLASH_MS = 550;

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName.toLowerCase();
  return tag === "input" || tag === "textarea" || tag === "select";
}

export function useDragDrop(): DragPhase {
  const [phase, setPhase] = useState<DragPhase>("idle");
  const phaseRef = useRef<DragPhase>("idle");
  const depth = useRef(0);
  const cancelled = useRef(false);
  const flashTimer = useRef<number | null>(null);

  const resolve = usePinfetch((s) => s.resolveUrl);
  const resolveFiles = usePinfetch((s) => s.resolveFiles);
  const setInputUrl = usePinfetch((s) => s.setInputUrl);
  const items = usePinfetch((s) => s.items);
  const resolving = usePinfetch((s) => s.resolving);

  const setPhaseSync = useCallback((next: DragPhase) => {
    phaseRef.current = next;
    setPhase(next);
  }, []);

  const clearFlashTimer = useCallback(() => {
    if (flashTimer.current !== null) {
      window.clearTimeout(flashTimer.current);
      flashTimer.current = null;
    }
  }, []);

  const dismiss = useCallback(() => {
    clearFlashTimer();
    depth.current = 0;
    setPhaseSync("idle");
  }, [clearFlashTimer, setPhaseSync]);

  const flash = useCallback(
    (next: "accepted" | "rejected") => {
      clearFlashTimer();
      depth.current = 0;
      setPhaseSync(next);
      flashTimer.current = window.setTimeout(
        () => {
          flashTimer.current = null;
          depth.current = 0;
          setPhaseSync("idle");
        },
        next === "accepted" ? ACCEPT_FLASH_MS : REJECT_FLASH_MS,
      );
    },
    [clearFlashTimer, setPhaseSync],
  );

  // If media finishes resolving while the brief "accepted" state is showing, dismiss immediately.
  useEffect(() => {
    if (!resolving && items.length > 0 && phaseRef.current === "accepted") {
      clearFlashTimer();
      depth.current = 0;
      phaseRef.current = "idle";
      const id = window.requestAnimationFrame(() => setPhase("idle"));
      return () => window.cancelAnimationFrame(id);
    }
  }, [resolving, items, clearFlashTimer]);

  // Cleanup timer only on unmount (never on phase changes).
  useEffect(() => clearFlashTimer, [clearFlashTimer]);

  useEffect(() => {
    const onDragEnter = (e: DragEvent) => {
      if (isEditableTarget(e.target)) return;
      e.preventDefault();
      cancelled.current = false;
      depth.current += 1;
      if (phaseRef.current === "idle") {
        setPhaseSync("active");
      }
    };

    const onDragOver = (e: DragEvent) => {
      if (isEditableTarget(e.target)) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = "copy";
    };

    const onDragLeave = (e: DragEvent) => {
      if (isEditableTarget(e.target)) return;
      e.preventDefault();
      depth.current = Math.max(0, depth.current - 1);
      if (depth.current === 0 && phaseRef.current === "active") {
        setPhaseSync("idle");
      }
    };

    const onDragEnd = () => {
      if (phaseRef.current === "active") {
        dismiss();
      }
    };

    const onWindowBlur = () => {
      if (phaseRef.current === "active") {
        dismiss();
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
        dismiss();
        return;
      }

      // 1) Local files — images, GIFs, and videos.
      const files = Array.from(dt.files ?? []);
      if (files.length > 0) {
        const supported = files.filter(isSupportedFile);
        const rejected = files.length - supported.length;
        if (supported.length > 0) {
          flash("accepted");
          void resolveFiles(supported);
          if (rejected > 0) {
            toast.warning(`${rejected} file${rejected > 1 ? "s were" : " was"} skipped`, {
              description: "PinFetch accepts images, GIFs, and videos up to 512 MB.",
            });
          }
        } else {
          flash("rejected");
          toast.error("Unsupported file type", {
            description: "PinFetch accepts image, GIF, and video files.",
            duration: 7000,
          });
        }
        return;
      }

      // 2) Links — uri-list first, then plain text containing a URL.
      const uriList = dt.getData("text/uri-list");
      const plain = dt.getData("text/plain");
      const text = uriList || plain;
      const url = text ? extractUrl(text) : null;

      if (!url) {
        flash("rejected");
        toast.error("That item doesn't contain a link", {
          description: "Drop a Pinterest link, an image, a GIF, or a video.",
          duration: 7000,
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
          duration: 8000,
        });
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === "Escape" && phaseRef.current !== "idle") {
        cancelled.current = true;
        dismiss();
      }
    };

    window.addEventListener("dragenter", onDragEnter);
    window.addEventListener("dragover", onDragOver);
    window.addEventListener("dragleave", onDragLeave);
    window.addEventListener("dragend", onDragEnd);
    window.addEventListener("blur", onWindowBlur);
    window.addEventListener("drop", onDrop);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("dragenter", onDragEnter);
      window.removeEventListener("dragover", onDragOver);
      window.removeEventListener("dragleave", onDragLeave);
      window.removeEventListener("dragend", onDragEnd);
      window.removeEventListener("blur", onWindowBlur);
      window.removeEventListener("drop", onDrop);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [dismiss, flash, resolve, resolveFiles, setInputUrl, setPhaseSync]);

  return phase;
}
