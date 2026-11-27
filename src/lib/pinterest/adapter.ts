import type { MediaItem, MediaKind, MediaVariant, SourceKind } from "./types";
import { type ParsedSource } from "./validator";

/**
 * PinFetch — source adapter.
 *
 * Everything here runs in the browser. Media is only resolved through:
 *   1. Direct i.pinimg.com / v.pinimg.com media URLs (Pinterest's public CDN).
 *   2. Pinterest's public oEmbed endpoint for Pin pages — used only when the
 *      browser is actually allowed to reach it. No hidden endpoints, no
 *      scraping, no login bypasses. When a source is inaccessible, we say so.
 *   3. Files that live on the user's device.
 *   4. Same-origin samples hosted by PinFetch.
 */

export type AdapterErrorCode =
  | "inaccessible" // browser couldn't read the source (CORS / network / private)
  | "unsupported" // wrong format / kind of link
  | "no-variants"; // source reachable but no usable media found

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
const OEMBED_TIMEOUT_MS = 8_000;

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
    video.referrerPolicy = "no-referrer";
    video.src = url;
  });
}

/** HEAD request for a content-length; resolves undefined when not exposed. */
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

/** Size segments offered by the public pinimg CDN, largest first. */
const PINIMG_IMAGE_CANDIDATES = ["originals", "1200x", "736x", "564x", "474x", "236x"];

function withSizeSegment(url: URL, segment: string): string {
  const clone = new URL(url.toString());
  const parts = clone.pathname.split("/").filter(Boolean);
  if (parts.length >= 2) {
    parts[parts.length - 2] = segment;
    clone.pathname = `/${parts.join("/")}`;
  }
  return clone.toString();
}

async function resolvePinimgImage(source: Extract<ParsedSource, { kind: "pinimg-image" }>): Promise<MediaItem[]> {
  const url = new URL(source.url);
  const candidates = Array.from(new Set([source.sizeSegment, ...PINIMG_IMAGE_CANDIDATES]));
  const probes = await Promise.all(candidates.map((segment) => probeImage(withSizeSegment(url, segment))));

  const variants: MediaVariant[] = [];
  candidates.forEach((segment, index) => {
    const probe = probes[index];
    if (!probe) return;
    variants.push({
      id: segment,
      label: segment === "originals" ? "Original" : `${probe.width} × ${probe.height}`,
      kind: "remote",
      url: withSizeSegment(url, segment),
      width: probe.width,
      height: probe.height,
      isOriginal: segment === "originals" || segment === source.sizeSegment,
    });
  });

  if (variants.length === 0) {
    throw new SourceInaccessibleError(
      "inaccessible",
      "Your browser couldn't load this image from i.pinimg.com.",
      "The file may be private, removed, or unreachable from your network. If you can see it on Pinterest, right-click it and drag the file here instead.",
    );
  }

  // Keep the user's exact URL first, then everything by area, largest first.
  variants.sort((a, b) => (b.width ?? 0) * (b.height ?? 0) - (a.width ?? 0) * (a.height ?? 0));

  const original = variants.find((v) => v.id === source.sizeSegment) ?? variants[0];
  original.sizeBytes = await probeRemoteSize(original.url as string);

  return [
    {
      id: uid("pinimg"),
      kind: "image",
      source: "pinimg",
      title: source.fileBase,
      sourceUrl: source.url,
      variants,
      resolvedAt: Date.now(),
    },
  ];
}

async function resolvePinimgVideo(source: Extract<ParsedSource, { kind: "pinimg-video" }>): Promise<MediaItem[]> {
  const probe = await probeVideo(source.url);
  const sizeBytes = await probeRemoteSize(source.url);
  if (!probe) {
    throw new SourceInaccessibleError(
      "inaccessible",
      "Your browser couldn't load this video from v.pinimg.com.",
      "The video may be private, expired, or unreachable from your network. Drop the video file here to save it directly.",
    );
  }
  const variant: MediaVariant = {
    id: "original",
    label: "Original",
    kind: "remote",
    url: source.url,
    width: probe.width,
    height: probe.height,
    sizeBytes,
    isOriginal: true,
  };
  return [
    {
      id: uid("pinvideo"),
      kind: "video",
      source: "pinimg",
      title: source.fileBase,
      sourceUrl: source.url,
      variants: [variant],
      resolvedAt: Date.now(),
    },
  ];
}

interface OembedPayload {
  thumbnail_url?: string;
  title?: string;
  width?: number;
  height?: number;
}

async function resolvePinPage(source: Extract<ParsedSource, { kind: "pin-page" }>): Promise<MediaItem[]> {
  let payload: OembedPayload;
  try {
    const res = await fetch(
      `https://www.pinterest.com/oembed.json?url=${encodeURIComponent(source.url)}`,
      { signal: AbortSignal.timeout(OEMBED_TIMEOUT_MS), referrerPolicy: "no-referrer" },
    );
    if (!res.ok) {
      throw new Error(String(res.status));
    }
    payload = (await res.json()) as OembedPayload;
  } catch {
    throw new SourceInaccessibleError(
      "inaccessible",
      "This Pin page can't be read directly by a web app.",
      "Browsers block cross-site reads of Pinterest pages. Instead: right-click the Pin's image or video and copy its address (an i.pinimg.com or v.pinimg.com link), then paste it above — or drop the file here.",
    );
  }

  const thumb = payload.thumbnail_url;
  if (!thumb) {
    throw new SourceInaccessibleError(
      "no-variants",
      "Pinterest returned a page without media we can use.",
      "The Pin may be a story or an idea pin with protected media. Try copying the image or video address directly.",
    );
  }

  const probe = await probeImage(thumb);
  const variant: MediaVariant = {
    id: "oembed",
    label: "Original",
    kind: "remote",
    url: thumb,
    width: probe?.width ?? payload.width,
    height: probe?.height ?? payload.height,
    isOriginal: true,
  };
  const title = (payload.title ?? source.pinId ?? "pinterest-pin").slice(0, 60).trim();
  return [
    {
      id: uid("pinpage"),
      kind: "image",
      source: "pin-page",
      title: title.toLowerCase().replace(/\s+/g, "-"),
      sourceUrl: source.url,
      variants: [variant],
      resolvedAt: Date.now(),
    },
  ];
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
  if (kind === "image") {
    const probe = await probeImage(previewUrl);
    width = probe?.width;
    height = probe?.height;
  } else {
    const probe = await probeVideo(previewUrl);
    width = probe?.width;
    height = probe?.height;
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
  for (const v of def.variants) {
    const probe = def.kind === "image" ? await probeImage(v.url) : await probeVideo(v.url);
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
  return [
    {
      id: uid("sample"),
      kind: def.kind,
      source: "sample",
      title: def.title,
      posterUrl: def.kind === "video" ? def.poster : undefined,
      variants: variantList,
      resolvedAt: Date.now(),
    },
  ];
}

export const adapter: PinterestSourceAdapter = {
  async resolveUrl(source: ParsedSource) {
    switch (source.kind) {
      case "pinimg-image":
        return resolvePinimgImage(source);
      case "pinimg-video":
        return resolvePinimgVideo(source);
      case "pin-page":
        return resolvePinPage(source);
      default:
        return [];
    }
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
      throw new SourceInaccessibleError("unsupported", "Those files couldn't be read.", "Try a standard image or video file.");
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
    case "local":
      return "This device";
    case "sample":
      return "PinFetch sample";
  }
}
