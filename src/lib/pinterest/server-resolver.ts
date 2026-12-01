import dns from "node:dns";
import net from "node:net";
import sharp from "sharp";
import type { MediaItem, MediaVariant, SourceKind } from "./types";
import {
  extractPinIdFromPath,
  PIN_HOST_RE,
  PIN_SHORT_HOST_RE,
  PINIMG_IMAGE_HOST_RE,
  PINIMG_VIDEO_HOST_RE,
  validateInput,
  type ParsedSource,
} from "./validator";

// Prefer IPv4 first and disable Happy Eyeballs family autoselection so hosts without IPv6 routing never stall on CDN AAAA records.
dns.setDefaultResultOrder("ipv4first");
net.setDefaultAutoSelectFamily?.(false);

/**
 * PinFetch — fast server-side Pinterest media resolver.
 *
 * Uses only public Pinterest endpoints (direct url_shortener redirect, public
 * Pidgets API, public oEmbed API, and public i.pinimg.com / v*.pinimg.com CDNs)
 * with strict hostname allowlisting and short-lived in-memory caching.
 */

const USER_AGENT =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36";

const FETCH_TIMEOUT_MS = 8_000;
const PROBE_TIMEOUT_MS = 5_000;
const MAX_REDIRECT_HOPS = 6;

const IMAGE_PROBE_BYTES = 16_384; // 16 KB is plenty for JPEG/PNG/WebP/GIF headers
const PINIMG_IMAGE_SIZES = ["originals", "1200x", "736x", "564x", "236x"] as const;
const ORIGINAL_EXT_CANDIDATES = ["jpg", "png", "webp", "gif", "jpeg"] as const;

/** Short-lived in-memory cache for instant repeat resolutions. */
const CACHE_TTL_MS = 5 * 60 * 1000;
const MAX_CACHE_ENTRIES = 200;

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const resolveCache = new Map<string, CacheEntry<MediaItem[]>>();
const shortLinkCache = new Map<string, CacheEntry<{ finalUrl: string; pinId?: string }>>();

function cacheGet<T>(map: Map<string, CacheEntry<T>>, key: string): T | null {
  const entry = map.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    map.delete(key);
    return null;
  }
  // Refresh LRU order.
  map.delete(key);
  map.set(key, entry);
  return entry.value;
}

function cacheSet<T>(map: Map<string, CacheEntry<T>>, key: string, value: T): void {
  if (map.size >= MAX_CACHE_ENTRIES) {
    const oldest = map.keys().next().value;
    if (oldest !== undefined) map.delete(oldest);
  }
  map.set(key, { value, expiresAt: Date.now() + CACHE_TTL_MS });
}

export class ResolverError extends Error {
  code: "inaccessible" | "unsupported" | "no-variants";
  guidance: string;
  status: number;

  constructor(
    code: "inaccessible" | "unsupported" | "no-variants",
    message: string,
    guidance: string,
    status = 422,
  ) {
    super(message);
    this.name = "ResolverError";
    this.code = code;
    this.guidance = guidance;
    this.status = status;
  }
}

export function isAllowedPinterestHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return (
    PIN_SHORT_HOST_RE.test(host) ||
    PIN_HOST_RE.test(host) ||
    PINIMG_IMAGE_HOST_RE.test(host) ||
    PINIMG_VIDEO_HOST_RE.test(host)
  );
}

export function isAllowedMediaCdnHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return PINIMG_IMAGE_HOST_RE.test(host) || PINIMG_VIDEO_HOST_RE.test(host);
}

function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&#(\d+);/g, (_, dec: string) => {
      const code = Number(dec);
      return Number.isFinite(code) ? String.fromCodePoint(code) : _;
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : _;
    })
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, " ");
}

function cleanPinTitle(candidates: Array<string | null | undefined>, fallback: string): string {
  for (const raw of candidates) {
    if (!raw) continue;
    const decoded = decodeHtmlEntities(raw).trim();
    if (!decoded) continue;
    const lines = decoded
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const meaningful = lines.find((l) => !/^(?:#\S+\s*)+$/.test(l)) ?? lines[0];
    if (!meaningful) continue;
    const stripped = meaningful
      .replace(/(?:\s+#[^\s#]+)+\s*$/g, "")
      .replace(/[^\p{L}\p{N}\s\-_]+/gu, " ")
      .trim()
      .slice(0, 64)
      .trim();
    if (stripped) {
      return stripped.toLowerCase().replace(/\s+/g, "-");
    }
  }
  return fallback;
}

interface ImageProbeInfo {
  status: "ok" | "not-found" | "timeout";
  url: string;
  width?: number;
  height?: number;
  sizeBytes?: number;
}

/**
 * Probe a remote pinimg image via a tiny 16 KB Range request to extract both
 * total file size (Content-Range) and exact pixel dimensions (sharp metadata).
 */
async function probeRemoteImageServer(url: string, attempt = 1): Promise<ImageProbeInfo> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      method: "GET",
      headers: {
        "User-Agent": USER_AGENT,
        Range: `bytes=0-${IMAGE_PROBE_BYTES - 1}`,
      },
      redirect: "follow",
      signal: controller.signal,
    });

    if (!res.ok && res.status !== 206) {
      await res.body?.cancel().catch(() => undefined);
      return { status: "not-found", url };
    }

    let sizeBytes: number | undefined;
    const contentRange = res.headers.get("content-range");
    if (contentRange) {
      const totalMatch = contentRange.match(/\/(\d+)$/);
      if (totalMatch) sizeBytes = Number(totalMatch[1]);
    }
    if (!sizeBytes) {
      const cl = res.headers.get("content-length");
      if (cl && res.status === 200) sizeBytes = Number(cl);
    }

    const chunks: Uint8Array[] = [];
    let collected = 0;
    if (res.body) {
      const reader = res.body.getReader();
      while (collected < IMAGE_PROBE_BYTES) {
        const { done, value } = await reader.read();
        if (done || !value) break;
        chunks.push(value);
        collected += value.byteLength;
      }
      await reader.cancel().catch(() => undefined);
    }

    let width: number | undefined;
    let height: number | undefined;
    if (collected > 0) {
      const buffer = Buffer.concat(chunks);
      try {
        const meta = await sharp(buffer, { failOn: "none" }).metadata();
        width = meta.width;
        height = meta.height;
      } catch {
        // Header wasn't enough for exotic container; dimensions remain optional.
      }
    }

    return { status: "ok", url, width, height, sizeBytes };
  } catch {
    clearTimeout(timer);
    if (attempt < 2) {
      return probeRemoteImageServer(url, attempt + 1);
    }
    return { status: "timeout", url };
  } finally {
    clearTimeout(timer);
  }
}

async function probeRemoteHeadSize(
  url: string,
  attempt = 1,
): Promise<{ status: "ok" | "not-found" | "timeout"; sizeBytes?: number }> {
  try {
    const res = await fetch(url, {
      method: "HEAD",
      headers: { "User-Agent": USER_AGENT },
      redirect: "follow",
      signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
    });
    if (!res.ok) return { status: "not-found" };
    const len = res.headers.get("content-length");
    return { status: "ok", sizeBytes: len ? Number(len) : undefined };
  } catch {
    if (attempt < 2) {
      return probeRemoteHeadSize(url, attempt + 1);
    }
    return { status: "timeout" };
  }
}

function replacePinimgSegment(rawUrl: string, sizeSegment: string, extOverride?: string): string {
  const clone = new URL(rawUrl);
  const parts = clone.pathname.split("/").filter(Boolean);
  if (parts.length >= 2) {
    parts[0] = sizeSegment;
    if (extOverride) {
      parts[parts.length - 1] = parts[parts.length - 1].replace(/\.[a-z0-9]+$/i, `.${extOverride}`);
    }
    clone.pathname = `/${parts.join("/")}`;
  }
  return clone.toString();
}

async function buildImageVariantsFromPinimg(
  seedUrl: string,
  preferredSegment?: string,
): Promise<MediaVariant[]> {
  const parsed = new URL(seedUrl);
  const seedExt = parsed.pathname.split(".").pop()?.toLowerCase() ?? "jpg";
  const segments = Array.from(new Set([preferredSegment, ...PINIMG_IMAGE_SIZES].filter(Boolean))) as string[];

  const initialProbes = await Promise.all(
    segments.map(async (seg) => {
      const candidateUrl = seg === preferredSegment ? seedUrl : replacePinimgSegment(seedUrl, seg);
      const info = await probeRemoteImageServer(candidateUrl);
      return { seg, info };
    }),
  );

  // If "originals" with the thumbnail extension returned 403/404, check PNG/WebP/GIF on originals/.
  const origEntry = initialProbes.find((p) => p.seg === "originals");
  if (origEntry && origEntry.info.status === "not-found") {
    const altExts = ORIGINAL_EXT_CANDIDATES.filter((e) => e !== seedExt);
    const altResults = await Promise.all(
      altExts.map((ext) => probeRemoteImageServer(replacePinimgSegment(seedUrl, "originals", ext))),
    );
    const workingAlt = altResults.find((r) => r.status === "ok");
    if (workingAlt) {
      origEntry.info = workingAlt;
    }
  }

  const seenKeys = new Set<string>();
  const rawVariants: MediaVariant[] = [];

  for (const { seg, info } of initialProbes) {
    if (info.status !== "ok") continue;
    const dedupeKey =
      info.width && info.height
        ? `${info.width}x${info.height}:${info.sizeBytes ?? ""}`
        : info.url;
    if (seenKeys.has(dedupeKey)) continue;
    seenKeys.add(dedupeKey);

    const isOriginal = seg === "originals";
    rawVariants.push({
      id: seg,
      label: isOriginal
        ? "Original"
        : info.width && info.height
          ? `${info.width} × ${info.height}`
          : seg,
      kind: "remote",
      url: info.url,
      width: info.width,
      height: info.height,
      sizeBytes: info.sizeBytes,
      isOriginal,
    });
  }

  rawVariants.sort((a, b) => {
    if (a.isOriginal !== b.isOriginal) {
      const areaA = (a.width ?? 0) * (a.height ?? 0);
      const areaB = (b.width ?? 0) * (b.height ?? 0);
      if (areaA === areaB) return a.isOriginal ? -1 : 1;
    }
    return (b.width ?? 0) * (b.height ?? 0) - (a.width ?? 0) * (a.height ?? 0);
  });

  if (rawVariants.length > 0 && !rawVariants.some((v) => v.isOriginal)) {
    rawVariants[0].isOriginal = true;
    rawVariants[0].label = "Original";
  }

  return rawVariants;
}

interface ExtractedVideoStream {
  key: string;
  url: string;
  width?: number;
  height?: number;
  durationSeconds?: number;
  thumbnail?: string;
}

function collectMp4Streams(
  node: unknown,
  keyHint = "video",
  out: Map<string, ExtractedVideoStream> = new Map(),
): ExtractedVideoStream[] {
  if (!node || typeof node !== "object") return Array.from(out.values());

  const record = node as Record<string, unknown>;
  if (typeof record.url === "string") {
    try {
      const parsed = new URL(record.url);
      if (
        isAllowedMediaCdnHost(parsed.hostname) &&
        /\.(mp4|m4v|mov)(\?|$)/i.test(parsed.pathname)
      ) {
        const rawDur = typeof record.duration === "number" ? record.duration : undefined;
        const durationSeconds =
          rawDur && rawDur > 0 ? (rawDur > 300 ? rawDur / 1000 : rawDur) : undefined;

        const existing = out.get(record.url);
        const width = typeof record.width === "number" ? record.width : existing?.width;
        const height = typeof record.height === "number" ? record.height : existing?.height;
        const thumbnail =
          typeof record.thumbnail === "string" ? record.thumbnail : existing?.thumbnail;

        out.set(record.url, {
          key: keyHint,
          url: record.url,
          width,
          height,
          durationSeconds: durationSeconds ?? existing?.durationSeconds,
          thumbnail,
        });
      }
    } catch {
      // Ignore malformed URLs.
    }
  }

  for (const [k, v] of Object.entries(record)) {
    if (v && typeof v === "object") {
      collectMp4Streams(v, k, out);
    }
  }

  return Array.from(out.values());
}

async function buildVideoItem(
  streams: ExtractedVideoStream[],
  opts: {
    title: string;
    source: SourceKind;
    sourceUrl: string;
    fallbackPoster?: string;
  },
): Promise<MediaItem | null> {
  if (streams.length === 0) return null;

  const sorted = [...streams].sort(
    (a, b) => (b.width ?? 0) * (b.height ?? 0) - (a.width ?? 0) * (a.height ?? 0),
  );

  const headChecks = await Promise.all(sorted.map((s) => probeRemoteHeadSize(s.url)));

  const variants: MediaVariant[] = [];
  sorted.forEach((stream, idx) => {
    const head = headChecks[idx];
    if (head.status === "not-found") return;
    const isTop = variants.length === 0;
    const resLabel =
      stream.width && stream.height ? `${stream.width} × ${stream.height}` : stream.key;
    variants.push({
      id: isTop ? "original" : `variant-${idx}`,
      label: isTop ? "Original" : resLabel,
      kind: "remote",
      url: stream.url,
      width: stream.width,
      height: stream.height,
      sizeBytes: head.sizeBytes,
      isOriginal: isTop,
    });
  });

  if (variants.length === 0) return null;

  const primary = sorted[0];
  return {
    id: uid("pinvideo"),
    kind: "video",
    source: opts.source,
    title: opts.title,
    sourceUrl: opts.sourceUrl,
    posterUrl: primary.thumbnail ?? opts.fallbackPoster,
    durationSeconds: primary.durationSeconds,
    variants,
    resolvedAt: Date.now(),
  };
}

/**
 * Expand a `pin.it` or Pinterest redirect URL hop-by-hop with strict hostname
 * validation. For `pin.it/<code>`, queries Pinterest's direct url_shortener
 * endpoint first to skip an extra TLS + 308 redirect hop.
 */
async function expandToPinTarget(
  initialUrl: string,
  shortCode?: string,
): Promise<{ finalUrl: string; pinId?: string }> {
  const cached = cacheGet(shortLinkCache, initialUrl);
  if (cached) return cached;

  // Fast path: skip the pin.it -> api.pinterest.com 308 hop directly.
  let current = shortCode
    ? `https://api.pinterest.com/url_shortener/${encodeURIComponent(shortCode)}/redirect/`
    : initialUrl;

  for (let hop = 0; hop < MAX_REDIRECT_HOPS; hop++) {
    const parsed = new URL(current);
    if (!isAllowedPinterestHost(parsed.hostname)) {
      throw new ResolverError(
        "unsupported",
        "That short link redirected outside of Pinterest.",
        "Only links that point to Pinterest Pins are supported.",
      );
    }

    if (PIN_HOST_RE.test(parsed.hostname)) {
      const nextParam = parsed.searchParams.get("next");
      if (nextParam) {
        const nextUrl = new URL(nextParam, `${parsed.protocol}//${parsed.host}`);
        const nextPinId = extractPinIdFromPath(nextUrl.pathname);
        if (nextPinId) {
          const result = {
            finalUrl: `https://www.pinterest.com/pin/${nextPinId}/`,
            pinId: nextPinId,
          };
          cacheSet(shortLinkCache, initialUrl, result);
          return result;
        }
      }

      const pinId = extractPinIdFromPath(parsed.pathname);
      if (pinId) {
        const result = {
          finalUrl: `https://www.pinterest.com/pin/${pinId}/`,
          pinId,
        };
        cacheSet(shortLinkCache, initialUrl, result);
        return result;
      }
    }

    let res: Response | null = null;
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        res = await fetch(current, {
          method: "GET",
          redirect: "manual",
          headers: {
            "User-Agent": USER_AGENT,
            Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
          },
          signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
        });
        break;
      } catch {
        if (attempt === 2) {
          // If direct url_shortener failed, fall back to initialUrl once.
          if (shortCode && current !== initialUrl) {
            return expandToPinTarget(initialUrl, undefined);
          }
          throw new ResolverError(
            "inaccessible",
            "Couldn't reach Pinterest to expand that link.",
            "Check your internet connection and try again.",
          );
        }
      }
    }
    if (!res) break;

    await res.body?.cancel().catch(() => undefined);

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get("location");
      if (!location) break;
      current = new URL(location, current).toString();
      continue;
    }

    // If direct url_shortener returned non-3xx, fall back to original pin.it URL.
    if (shortCode && hop === 0 && current !== initialUrl) {
      return expandToPinTarget(initialUrl, undefined);
    }

    break;
  }

  const finalParsed = new URL(current);
  const pinId = PIN_HOST_RE.test(finalParsed.hostname)
    ? extractPinIdFromPath(finalParsed.pathname)
    : undefined;

  const result = {
    finalUrl: pinId ? `https://www.pinterest.com/pin/${pinId}/` : current,
    pinId,
  };
  cacheSet(shortLinkCache, initialUrl, result);
  return result;
}

interface OembedData {
  title?: string;
  author_name?: string;
  thumbnail_url?: string;
  width?: number;
  height?: number;
  html?: string;
}

async function fetchOembed(pinUrl: string): Promise<OembedData | null> {
  try {
    const res = await fetch(
      `https://www.pinterest.com/oembed.json?url=${encodeURIComponent(pinUrl)}`,
      {
        headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      },
    );
    if (!res.ok) return null;
    return (await res.json()) as OembedData;
  } catch {
    return null;
  }
}

interface PidgetImageMap {
  [sizeKey: string]: { url?: string; width?: number; height?: number } | undefined;
}

interface PidgetStoryBlock {
  type?: string;
  video?: unknown;
  video_data?: unknown;
  video_data_v2?: unknown;
  image?: { images?: PidgetImageMap };
}

interface PidgetStoryPage {
  video?: unknown;
  image_adjusted?: { images?: PidgetImageMap };
  image?: { images?: PidgetImageMap };
  blocks?: PidgetStoryBlock[];
}

interface PidgetPin {
  id?: string;
  title?: string;
  description?: string;
  is_video?: boolean;
  images?: PidgetImageMap;
  videos?: unknown;
  rich_metadata?: {
    title?: string;
    article?: { name?: string; description?: string };
  } | null;
  story_pin_data?: {
    metadata?: { pin_title?: string };
    pages?: PidgetStoryPage[];
  } | null;
  carousel_data?: {
    carousel_slots?: Array<{ images?: PidgetImageMap }>;
  } | null;
}

async function fetchPidgetPin(pinId: string, attempt = 1): Promise<PidgetPin | null> {
  try {
    const res = await fetch(
      `https://widgets.pinterest.com/v3/pidgets/pins/info/?pin_ids=${encodeURIComponent(pinId)}`,
      {
        headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      },
    );
    if (!res.ok) return null;
    const json = (await res.json()) as { status?: string; data?: PidgetPin[] };
    const pin = json.data?.[0];
    if (!pin || !pin.id) return null;
    return pin;
  } catch {
    if (attempt < 2) {
      return fetchPidgetPin(pinId, attempt + 1);
    }
    return null;
  }
}

function bestImageUrlFromMap(images: PidgetImageMap | undefined): string | undefined {
  if (!images) return undefined;
  for (const key of ["originals", "1200x", "750x", "736x", "564x", "474x", "236x"]) {
    const u = images[key]?.url;
    if (u) return u;
  }
  for (const val of Object.values(images)) {
    if (val?.url) return val.url;
  }
  return undefined;
}

function hasUsablePidgetTitle(pin: PidgetPin | null): boolean {
  if (!pin) return false;
  const candidates = [
    pin.story_pin_data?.metadata?.pin_title,
    pin.title,
    pin.description,
    pin.rich_metadata?.title,
    pin.rich_metadata?.article?.name,
  ];
  return candidates.some((c) => Boolean(c && c.trim().length > 0));
}

async function resolvePinPageOrShortLink(
  initialUrl: string,
  sourceKind: "pin-page" | "pin-it",
  knownPinId?: string,
  shortCode?: string,
): Promise<MediaItem[]> {
  let pinId = knownPinId;
  let canonicalUrl = initialUrl;

  if (!pinId || sourceKind === "pin-it") {
    const expanded = await expandToPinTarget(initialUrl, shortCode);
    canonicalUrl = expanded.finalUrl;
    pinId = expanded.pinId;
  } else {
    canonicalUrl = `https://www.pinterest.com/pin/${pinId}/`;
  }

  let oembed: OembedData | null = null;
  if (!pinId) {
    oembed = await fetchOembed(canonicalUrl);
    const idFromEmbed = oembed?.html?.match(/embed\.html\?id=(\d+)/)?.[1];
    if (idFromEmbed) {
      pinId = idFromEmbed;
      canonicalUrl = `https://www.pinterest.com/pin/${pinId}/`;
    }
  }

  const pidgetPin = pinId ? await fetchPidgetPin(pinId) : null;

  // Only call oEmbed if Pidgets didn't return data or lacked a human title — saves an extra round trip!
  if (!oembed && (!pidgetPin || !hasUsablePidgetTitle(pidgetPin))) {
    oembed = await fetchOembed(canonicalUrl);
  }

  if (!pidgetPin && !oembed?.thumbnail_url) {
    throw new ResolverError(
      "inaccessible",
      "Couldn't find public media for that Pinterest link.",
      "Make sure the Pin is public and hasn't been deleted, then try again.",
      404,
    );
  }

  const baseTitle = cleanPinTitle(
    [
      pidgetPin?.story_pin_data?.metadata?.pin_title,
      pidgetPin?.title,
      oembed?.title,
      pidgetPin?.description,
      pidgetPin?.rich_metadata?.title,
      pidgetPin?.rich_metadata?.article?.name,
      pidgetPin?.rich_metadata?.article?.description,
    ],
    pinId ? `pin-${pinId}` : "pinterest-pin",
  );

  const items: MediaItem[] = [];

  // 1) Story / Idea Pins (single-page or multi-page video/image blocks)
  const storyPages = pidgetPin?.story_pin_data?.pages ?? [];
  if (storyPages.length > 0) {
    const multi = storyPages.length > 1;
    const resolvedPages = await Promise.all(
      storyPages.map(async (page, i) => {
        const pageTitle = multi ? `${baseTitle}-${i + 1}` : baseTitle;
        const pageCover =
          bestImageUrlFromMap(page.image_adjusted?.images) ??
          bestImageUrlFromMap(page.image?.images) ??
          bestImageUrlFromMap(pidgetPin?.images) ??
          oembed?.thumbnail_url;

        const pageStreams = collectMp4Streams({
          pageVideo: page.video,
          blocks: page.blocks?.map((b) => ({
            video: b.video,
            video_data: b.video_data,
            video_data_v2: b.video_data_v2,
          })),
        });

        if (pageStreams.length > 0) {
          const videoItem = await buildVideoItem(pageStreams, {
            title: pageTitle,
            source: sourceKind,
            sourceUrl: canonicalUrl,
            fallbackPoster: pageCover,
          });
          if (videoItem) return videoItem;
        }

        const blockImg = page.blocks?.map((b) => bestImageUrlFromMap(b.image?.images)).find(Boolean);
        const seedImg =
          blockImg ??
          bestImageUrlFromMap(page.image_adjusted?.images) ??
          bestImageUrlFromMap(page.image?.images);
        if (seedImg) {
          const variants = await buildImageVariantsFromPinimg(seedImg);
          if (variants.length > 0) {
            return {
              id: uid("pinpage"),
              kind: "image" as const,
              source: sourceKind,
              title: pageTitle,
              sourceUrl: canonicalUrl,
              variants,
              resolvedAt: Date.now(),
            };
          }
        }
        return null;
      }),
    );

    for (const item of resolvedPages) {
      if (item) items.push(item);
    }
    if (items.length > 0) return items;
  }

  // 2) Standard Video Pins
  if (pidgetPin?.videos) {
    const streams = collectMp4Streams(pidgetPin.videos);
    const poster = bestImageUrlFromMap(pidgetPin.images) ?? oembed?.thumbnail_url;
    const videoItem = await buildVideoItem(streams, {
      title: baseTitle,
      source: sourceKind,
      sourceUrl: canonicalUrl,
      fallbackPoster: poster,
    });
    if (videoItem) return [videoItem];
  }

  // 3) Carousel Pins
  const carouselSlots = pidgetPin?.carousel_data?.carousel_slots ?? [];
  if (carouselSlots.length > 0) {
    const multi = carouselSlots.length > 1;
    const resolvedSlots = await Promise.all(
      carouselSlots.map(async (slot, i) => {
        const slotImg = bestImageUrlFromMap(slot.images);
        if (!slotImg) return null;
        const variants = await buildImageVariantsFromPinimg(slotImg);
        if (variants.length === 0) return null;
        return {
          id: uid("pincarousel"),
          kind: "image" as const,
          source: sourceKind,
          title: multi ? `${baseTitle}-${i + 1}` : baseTitle,
          sourceUrl: canonicalUrl,
          variants,
          resolvedAt: Date.now(),
        };
      }),
    );
    for (const item of resolvedSlots) {
      if (item) items.push(item);
    }
    if (items.length > 0) return items;
  }

  // 4) Standard Image Pins (from Pidgets image map or oEmbed thumbnail)
  const seedImage = bestImageUrlFromMap(pidgetPin?.images) ?? oembed?.thumbnail_url;
  if (seedImage) {
    let variants = await buildImageVariantsFromPinimg(seedImage);
    if (variants.length === 0 && pidgetPin?.images) {
      variants = Object.entries(pidgetPin.images)
        .filter(([, val]) => Boolean(val?.url))
        .map(([key, val], idx) => ({
          id: `${key}-${idx}`,
          label: val?.width && val?.height ? `${val.width} × ${val.height}` : key,
          kind: "remote" as const,
          url: val!.url!,
          width: val?.width,
          height: val?.height,
          isOriginal: idx === 0,
        }))
        .sort((a, b) => (b.width ?? 0) * (b.height ?? 0) - (a.width ?? 0) * (a.height ?? 0));
      if (variants[0]) {
        variants[0].isOriginal = true;
        variants[0].label = "Original";
      }
    }
    if (variants.length > 0) {
      return [
        {
          id: uid("pinpage"),
          kind: "image",
          source: sourceKind,
          title: baseTitle,
          sourceUrl: canonicalUrl,
          variants,
          resolvedAt: Date.now(),
        },
      ];
    }
  }

  throw new ResolverError(
    "no-variants",
    "Pinterest returned a Pin without downloadable media.",
    "The Pin may be private or have restricted media.",
  );
}

async function resolveDirectPinimgImage(
  source: Extract<ParsedSource, { kind: "pinimg-image" }>,
): Promise<MediaItem[]> {
  const variants = await buildImageVariantsFromPinimg(source.url, source.sizeSegment);
  if (variants.length === 0) {
    throw new ResolverError(
      "inaccessible",
      "Couldn't load that image from i.pinimg.com.",
      "The file may have been removed or restricted.",
      404,
    );
  }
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

async function resolveDirectPinimgVideo(
  source: Extract<ParsedSource, { kind: "pinimg-video" }>,
): Promise<MediaItem[]> {
  const head = await probeRemoteHeadSize(source.url);
  if (head.status === "not-found") {
    throw new ResolverError(
      "inaccessible",
      "Couldn't load that video from pinimg.com.",
      "The video link may have expired or been removed.",
      404,
    );
  }
  return [
    {
      id: uid("pinvideo"),
      kind: "video",
      source: "pinimg",
      title: source.fileBase,
      sourceUrl: source.url,
      variants: [
        {
          id: "original",
          label: "Original",
          kind: "remote",
          url: source.url,
          sizeBytes: head.sizeBytes,
          isOriginal: true,
        },
      ],
      resolvedAt: Date.now(),
    },
  ];
}

export async function resolvePinterestInputServer(rawUrl: string): Promise<MediaItem[]> {
  const validation = validateInput(rawUrl);
  if (!validation.ok) {
    throw new ResolverError("unsupported", validation.error, validation.hint ?? "", 400);
  }

  const { source } = validation;
  const cacheKey = source.url;
  const cached = cacheGet(resolveCache, cacheKey);
  if (cached) {
    return cached.map((item) => ({ ...item, id: uid(item.kind === "video" ? "pinvideo" : "pinpage") }));
  }

  let items: MediaItem[];
  switch (source.kind) {
    case "pin-it":
      items = await resolvePinPageOrShortLink(source.url, "pin-it", undefined, source.code);
      break;
    case "pin-page":
      items = await resolvePinPageOrShortLink(source.url, "pin-page", source.pinId);
      break;
    case "pinimg-image":
      items = await resolveDirectPinimgImage(source);
      break;
    case "pinimg-video":
      items = await resolveDirectPinimgVideo(source);
      break;
  }

  cacheSet(resolveCache, cacheKey, items);
  return items;
}
