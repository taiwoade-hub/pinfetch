import { get, set } from "idb-keyval";
import type { HistoryEntry } from "@/lib/pinterest/types";

/**
 * PinFetch — local download history.
 *
 * Metadata only, in IndexedDB, on this device. No media blobs, no temporary
 * object URLs, nothing that leaves the browser.
 */

const HISTORY_KEY = "pinfetch:history";
const MAX_ENTRIES = 200;

export async function getHistory(): Promise<HistoryEntry[]> {
  try {
    const entries = (await get<HistoryEntry[]>(HISTORY_KEY)) ?? [];
    return Array.isArray(entries) ? entries : [];
  } catch {
    return [];
  }
}

export async function saveHistory(entries: HistoryEntry[]): Promise<void> {
  try {
    await set(HISTORY_KEY, entries.slice(0, MAX_ENTRIES));
  } catch {
    // Storage quota or private mode — history is a nicety, never a blocker.
  }
}

export async function addHistoryEntry(entry: HistoryEntry): Promise<HistoryEntry[]> {
  const entries = await getHistory();
  const next = [entry, ...entries].slice(0, MAX_ENTRIES);
  await saveHistory(next);
  return next;
}

export async function removeHistoryEntry(id: string): Promise<HistoryEntry[]> {
  const entries = (await getHistory()).filter((entry) => entry.id !== id);
  await saveHistory(entries);
  return entries;
}

export async function clearHistory(): Promise<HistoryEntry[]> {
  await saveHistory([]);
  return [];
}

/**
 * Build a small thumbnail (data URL) for history rows. Cross-origin sources
 * without CORS headers taint the canvas, so we fall back to the remote URL —
 * never a blob URL, which would die with the page.
 */
export async function makeThumb(sourceUrl: string, kind: "image" | "video"): Promise<string | undefined> {
  if (kind === "video") return undefined;
  try {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.referrerPolicy = "no-referrer";
    const loaded = await new Promise<boolean>((resolve) => {
      const timer = window.setTimeout(() => resolve(false), 6_000);
      img.onload = () => {
        window.clearTimeout(timer);
        resolve(true);
      };
      img.onerror = () => {
        window.clearTimeout(timer);
        resolve(false);
      };
      img.src = sourceUrl;
    });
    if (!loaded || !img.naturalWidth) return sourceUrl;
    const scale = Math.min(1, 128 / Math.max(img.naturalWidth, img.naturalHeight));
    const width = Math.max(1, Math.round(img.naturalWidth * scale));
    const height = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return sourceUrl;
    ctx.drawImage(img, 0, 0, width, height);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.7);
    return dataUrl.length < 200_000 ? dataUrl : sourceUrl;
  } catch {
    return sourceUrl;
  }
}
