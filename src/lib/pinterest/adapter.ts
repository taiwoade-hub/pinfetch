import type { MediaItem, MediaKind, MediaVariant, SourceKind } from "./types";
import { type ParsedSource } from "./validator";

/**
 * PinFetch — source adapter.
 *
 * Resolves:
 *   1. Pinterest URLs (`pin.it` short links, `pinterest.*` Pin pages, and direct
 *      `i.pinimg.com` / `v*.pinimg.com` CDN links) through `/api/resolve`.
 *   2. Files that live on the user's device.
 *   3. Same-origin samples hosted by PinFetch.
 */

export type AdapterErrorCode =
  | "inaccessible"
  | "unsupported"
  | "no-variants";

export class SourceInaccessibleError extends Error {
  code: AdapterErrorCode;
  guidance: string;
  constructor(code: AdapterErrorCode, message: string, guidance: string) {
    super(message);
    this.name = "SourceInaccessibleError";
    this.code = code;
    this.guidance = guidance;
  }
}

export interface PinterestSourceAdapter {
  resolveUrl(source: ParsedSource): Promise<MediaItem[]>;
  resolveFiles(files: File[]): Promise<MediaItem[]>;
  resolveSample(sampleId: string): Promise<MediaItem[]>;
}

/** Max size we're willing to pull into memory as a Blob. */
export const MAX_DOWNLOAD_BYTES = 512 * 1024 * 1024;

const PROBE_TIMEOUT_MS = 7_000;
const RESOLVE_API_TIMEOUT_MS = 35_000;

export interface ImageProbe {
  width: number;
  height: number;
}

export interface VideoProbe {
  width: number;
  height: number;
  duration: number;
}

export function probeImage(url: string): Promise<ImageProbe | null> {
  if (typeof window === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    const timer = window.setTimeout(() => {
      img.src = "";
      resolve(null);
    }, PROBE_TIMEOUT_MS);
    img.onload = () => {
      window.clearTimeout(timer);
      const probe: ImageProbe = { width: img.naturalWidth, height: img.naturalHeight };
      if (!probe.width || !probe.height) {
        resolve(null);
        return;
      }
      resolve(probe);
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(null);
    };
    img.referrerPolicy = "no-referrer";
    img.src = url;
  });
}

export function probeVideo(url: string): Promise<VideoProbe | null> {
  if (typeof document === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    const video = document.createElement("video");
    const timer = window.setTimeout(() => {
      video.src = "";
      resolve(null);
    }, PROBE_TIMEOUT_MS);
    const finish = (probe: VideoProbe | null) => {
      window.clearTimeout(timer);
      video.removeAttribute("src");
      resolve(probe);
    };
    video.preload = "metadata";
    video.onloadedmetadata = () =>
      finish(
        video.videoWidth && video.videoHeight
          ? { width: video.videoWidth, height: video.videoHeight, duration: video.duration }
          : null,
      );
    video.onerror = () => finish(null);
    video.src = url;
  });
}

/** HEAD request for same-origin sample sizes. */
async function probeRemoteSize(url: string): Promise<number | undefined> {
  try {
    const res = await fetch(url, { method: "HEAD", referrerPolicy: "no-referrer" });
    const len = res.headers.get("content-length");
    return len ? Number(len) : undefined;
  } catch {
    return undefined;
  }
}

function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

async function resolveViaServerApi(source: ParsedSource): Promise<MediaItem[]> {
  let res: Response | null = null;
  let lastErr: unknown;

  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      res = await fetch("/api/resolve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: source.url }),
        cache: "no-store",
        signal: AbortSignal.timeout(RESOLVE_API_TIMEOUT_MS),
      });
      break;
    } catch (err) {
      lastErr = err;
      if (attempt < 2) {
        await new Promise((r) => setTimeout(r, 400));
      }
    }
  }

  if (!res) {
    const isTimeout =
      lastErr instanceof Error &&
      (lastErr.name === "TimeoutError" || lastErr.name === "AbortError");
    throw new SourceInaccessibleError(
      "inaccessible",
      isTimeout
        ? "Pinterest took too long to respond."
        : "Couldn't reach the PinFetch resolver.",
      isTimeout
        ? "Please try clicking Find media again."
        : "Make sure the PinFetch server is running and reload this page.",
    );
  }

  let data: {
    items?: MediaItem[];
    error?: string;
    guidance?: string;
    code?: AdapterErrorCode;
  };
  try {
    data = (await res.json()) as typeof data;
  } catch {
    throw new SourceInaccessibleError(
      "inaccessible",
      "Received an invalid response while resolving that link.",
      "Please try again in a moment.",
    );
  }

  if (!res.ok || !data.items) {
    throw new SourceInaccessibleError(
      data.code ?? "inaccessible",
      data.error ?? "Couldn't read media from that Pinterest link.",
      data.guidance ?? "Make sure the Pin is public and try again.",
    );
  }

  // Fill video metadata client-side when pasting a direct MP4 link that had no Pidgets dimensions.
  const enriched = await Promise.all(
    data.items.map(async (item) => {
      if (item.kind === "video") {
        const primary = item.variants[0];
        if (primary?.url && (!primary.width || !primary.height || !item.durationSeconds)) {
          const vProbe = await probeVideo(`/api/download?url=${encodeURIComponent(primary.url)}`);
          if (vProbe) {
            return {
              ...item,
              durationSeconds: item.durationSeconds ?? vProbe.duration,
              variants: item.variants.map((v, idx) =>
                idx === 0
                  ? { ...v, width: v.width ?? vProbe.width, height: v.height ?? vProbe.height }
                  : v,
              ),
            };
          }
        }
      }
      return item;
    }),
  );

  return enriched;
}

const SUPPORTED_FILE_PREFIXES = ["image/", "video/"];

export function isSupportedFile(file: File): boolean {
  if (!SUPPORTED_FILE_PREFIXES.some((prefix) => file.type.startsWith(prefix))) return false;
  if (file.size > MAX_DOWNLOAD_BYTES) return false;
  return true;
}

async function resolveFile(file: File): Promise<MediaItem | null> {
  const kind: MediaKind = file.type.startsWith("video/") ? "video" : "image";
  const previewUrl = URL.createObjectURL(file);
  const title = file.name.replace(/\.[a-z0-9]+$/i, "");

  let width: number | undefined;
  let height: number | undefined;
  let durationSeconds: number | undefined;
  if (kind === "image") {
    const probe = await probeImage(previewUrl);
    width = probe?.width;
    height = probe?.height;
  } else {
    const probe = await probeVideo(previewUrl);
    width = probe?.width;
    height = probe?.height;
    durationSeconds = probe?.duration;
  }

  const variant: MediaVariant = {
    id: "original",
    label: "Original",
    kind: "local",
    file,
    url: previewUrl,
    width,
    height,
    sizeBytes: file.size,
    isOriginal: true,
  };
  return {
    id: uid("local"),
    kind,
    source: "local",
    title,
    previewUrl,
    durationSeconds,
    variants: [variant],
    resolvedAt: Date.now(),
  };
}

/** Same-origin samples used to demonstrate the complete flow. */
export interface SampleDef {
  id: string;
  title: string;
  kind: MediaKind;
  poster: string;
  variants: { url: string; label: string; isOriginal: boolean }[];
}

export const SAMPLES: SampleDef[] = [
  {
    id: "interior",
    title: "scandinavian-bedroom",
    kind: "image",
    poster: "/samples/sample-1-600.jpg",
    variants: [
      { url: "/samples/sample-1.jpg", label: "Original", isOriginal: true },
      { url: "/samples/sample-1-600.jpg", label: "Small", isOriginal: false },
    ],
  },
  {
    id: "mountains",
    title: "misty-mountain-sunrise",
    kind: "image",
    poster: "/samples/sample-2-600.jpg",
    variants: [
      { url: "/samples/sample-2.jpg", label: "Original", isOriginal: true },
      { url: "/samples/sample-2-600.jpg", label: "Small", isOriginal: false },
    ],
  },
  {
    id: "ceramics",
    title: "ceramic-flat-lay",
    kind: "image",
    poster: "/samples/sample-3-600.jpg",
    variants: [
      { url: "/samples/sample-3.jpg", label: "Original", isOriginal: true },
      { url: "/samples/sample-3-600.jpg", label: "Small", isOriginal: false },
    ],
  },
  {
    id: "motion",
    title: "red-motion-study",
    kind: "video",
    poster: "/samples/sample-video-poster.jpg",
    variants: [{ url: "/samples/sample-video.mp4", label: "Original", isOriginal: true }],
  },
];

async function resolveSampleDef(def: SampleDef): Promise<MediaItem[]> {
  const variantList: MediaVariant[] = [];
  let durationSeconds: number | undefined;
  for (const v of def.variants) {
    if (def.kind === "image") {
      const probe = await probeImage(v.url);
      variantList.push({
        id: v.label.toLowerCase(),
        label: v.label,
        kind: "remote",
        url: v.url,
        width: probe?.width,
        height: probe?.height,
        sizeBytes: await probeRemoteSize(v.url),
        isOriginal: v.isOriginal,
      });
    } else {
      const probe = await probeVideo(v.url);
      durationSeconds = probe?.duration;
      variantList.push({
        id: v.label.toLowerCase(),
        label: v.label,
        kind: "remote",
        url: v.url,
        width: probe?.width,
        height: probe?.height,
        sizeBytes: await probeRemoteSize(v.url),
        isOriginal: v.isOriginal,
      });
    }
  }
  return [
    {
      id: uid("sample"),
      kind: def.kind,
      source: "sample",
      title: def.title,
      posterUrl: def.kind === "video" ? def.poster : undefined,
      durationSeconds,
      variants: variantList,
      resolvedAt: Date.now(),
    },
  ];
}

export const adapter: PinterestSourceAdapter = {
  async resolveUrl(source: ParsedSource) {
    return resolveViaServerApi(source);
  },

  async resolveFiles(files) {
    const supported = files.filter(isSupportedFile);
    if (supported.length === 0) {
      throw new SourceInaccessibleError(
        "unsupported",
        "None of those files are supported.",
        "PinFetch accepts images and videos (up to 512 MB each) — the originals are saved untouched.",
      );
    }
    const items = (await Promise.all(supported.map(resolveFile))).filter(
      (item): item is MediaItem => item !== null,
    );
    if (items.length === 0) {
      throw new SourceInaccessibleError(
        "unsupported",
        "Those files couldn't be read.",
        "Try a standard image or video file.",
      );
    }
    return items;
  },

  async resolveSample(sampleId) {
    const def = SAMPLES.find((s) => s.id === sampleId);
    if (!def) throw new SourceInaccessibleError("unsupported", "Unknown sample.", "");
    return resolveSampleDef(def);
  },
};

export function sourceLabel(source: SourceKind): string {
  switch (source) {
    case "pinimg":
      return "pinterest.com CDN";
    case "pin-page":
      return "pinterest.com";
    case "pin-it":
      return "pin.it → pinterest.com";
    case "local":
      return "This device";
    case "sample":
      return "PinFetch sample";
  }
}
