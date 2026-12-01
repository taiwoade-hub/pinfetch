import { get, set } from "idb-keyval";
import type { HistoryEntry } from "@/lib/pinterest/types";
import { toStreamUrl } from "@/lib/downloader/download";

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
 * Build a small thumbnail (data URL) for history rows from an image URL or
 * video poster image URL. Routes pinimg.com URLs through `/api/download` so
 * canvas readback succeeds cleanly without CORS taint.
 */
export async function makeThumb(sourceUrl: string): Promise<string | undefined> {
  if (!sourceUrl) return undefined;
  const isBlobUrl = sourceUrl.startsWith("blob:");
  const loadUrl = isBlobUrl ? sourceUrl : toStreamUrl(sourceUrl);
  try {
    const img = new Image();
    if (!isBlobUrl) {
      img.crossOrigin = "anonymous";
    }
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
      img.src = loadUrl;
    });
    if (!loaded || !img.naturalWidth) {
      return isBlobUrl ? undefined : sourceUrl;
    }
    const scale = Math.min(1, 128 / Math.max(img.naturalWidth, img.naturalHeight));
    const width = Math.max(1, Math.round(img.naturalWidth * scale));
    const height = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return isBlobUrl ? undefined : sourceUrl;
    ctx.drawImage(img, 0, 0, width, height);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.72);
    return dataUrl.length < 200_000 ? dataUrl : isBlobUrl ? undefined : sourceUrl;
  } catch {
    return isBlobUrl ? undefined : sourceUrl;
  }
}
