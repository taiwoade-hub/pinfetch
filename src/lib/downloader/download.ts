/**
 * PinFetch — browser download engine.
 *
 * Two paths, both local to the browser:
 *   1. Permitted blob fetch (streamed, with progress) — used when the source
 *      allows cross-origin reads.
 *   2. A local File the user already provided.
 * When a remote fetch is blocked, we surface an explicit error with a
 * navigation fallback rather than pretending the download worked.
 */

import { MAX_DOWNLOAD_BYTES } from "@/lib/pinterest/adapter";

export type DownloadErrorCode = "network" | "http" | "too-large" | "aborted";

export class DownloadError extends Error {
  code: DownloadErrorCode;
  fallbackUrl?: string;
  guidance: string;
  constructor(code: DownloadErrorCode, message: string, guidance: string, fallbackUrl?: string) {
    super(message);
    this.name = "DownloadError";
    this.code = code;
    this.guidance = guidance;
    this.fallbackUrl = fallbackUrl;
  }
}

export interface DownloadProgressEvent {
  received: number;
  total: number | null;
  /** 0..1, or -1 while the total size is unknown. */
  fraction: number;
}

export type ProgressHandler = (event: DownloadProgressEvent) => void;

/** Revoke a temporary object URL once the browser has consumed it. */
const REVOKE_DELAY_MS = 20_000;

export function saveBlob(blob: Blob, filename: string): void {
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = objectUrl;
  anchor.download = filename;
  anchor.rel = "noopener";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), REVOKE_DELAY_MS);
}

/** Streamed fetch with progress. Throws DownloadError with actionable info. */
export async function fetchBlob(url: string, onProgress?: ProgressHandler, signal?: AbortSignal): Promise<Blob> {
  let res: Response;
  try {
    res = await fetch(url, {
      signal,
      credentials: "omit",
      referrerPolicy: "no-referrer",
    });
  } catch (err) {
    if ((err as Error)?.name === "AbortError") {
      throw new DownloadError("aborted", "Download cancelled.", "The download was cancelled.");
    }
    throw new DownloadError(
      "network",
      "Your browser blocked direct access to this file.",
      "The source doesn't allow web apps to fetch it (CORS). You can still open the direct link and save it from there, or drag the file into PinFetch.",
      url,
    );
  }

  if (!res.ok) {
    throw new DownloadError("http", `The source responded with ${res.status}.`, "The file may have been removed. Try the direct link.", url);
  }

  const totalHeader = res.headers.get("content-length");
  const total = totalHeader ? Number(totalHeader) : null;
  if (total !== null && total > MAX_DOWNLOAD_BYTES) {
    throw new DownloadError(
      "too-large",
      "This file is larger than PinFetch's 512 MB in-browser limit.",
      "Open the direct link and save it with your browser's own downloader instead.",
      url,
    );
  }

  if (!res.body) {
    return res.blob();
  }

  const reader = res.body.getReader();
  const chunks: BlobPart[] = [];
  let received = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      chunks.push(value as unknown as BlobPart);
      received += value.byteLength;
      if (received > MAX_DOWNLOAD_BYTES) {
        reader.cancel().catch(() => undefined);
        throw new DownloadError(
          "too-large",
          "This file is larger than PinFetch's 512 MB in-browser limit.",
          "Open the direct link and save it with your browser's own downloader instead.",
          url,
        );
      }
      onProgress?.({
        received,
        total,
        fraction: total ? Math.min(1, received / total) : -1,
      });
    }
  }

  return new Blob(chunks, { type: res.headers.get("content-type") ?? "application/octet-stream" });
}

export function openDirect(url: string): void {
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.target = "_blank";
  anchor.rel = "noopener noreferrer";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
}
