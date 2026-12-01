/**
 * PinFetch — browser download engine.
 *
 * Streams remote pinimg.com files through PinFetch's `/api/download` route so
 * browser CORS never blocks saving the original file and byte progress is
 * reported accurately. Same-origin assets and local File objects are read
 * directly.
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

const PINIMG_REMOTE_RE = /^https?:\/\/(?:i|v\d*)\.pinimg\.com\//i;

/** Route pinimg.com URLs through the same-origin streaming proxy to avoid CORS blocks. */
export function toStreamUrl(url: string, filename?: string): string {
  if (PINIMG_REMOTE_RE.test(url)) {
    const params = new URLSearchParams({ url });
    if (filename) params.set("filename", filename);
    return `/api/download?${params.toString()}`;
  }
  return url;
}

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
export async function fetchBlob(
  url: string,
  onProgress?: ProgressHandler,
  signal?: AbortSignal,
  filename?: string,
): Promise<Blob> {
  const fetchTarget = toStreamUrl(url, filename);
  let res: Response;
  try {
    res = await fetch(fetchTarget, {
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
      "Couldn't download this file right now.",
      "You can open the direct link to save it from your browser, or try again.",
      url,
    );
  }

  if (!res.ok) {
    throw new DownloadError(
      "http",
      `The source responded with ${res.status}.`,
      "The file may have been removed. Try opening the direct link.",
      url,
    );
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
