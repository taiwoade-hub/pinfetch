/**
 * PinFetch Chrome Extension — fast, standalone Pinterest media resolver.
 * Runs directly in the extension context (no external backend required).
 */

const PIN_SHORT_HOST_RE = /^(?:www\.)?pin\.it$/i;
const PIN_HOST_RE = /^(?:[a-z0-9-]+\.)?pinterest\.[a-z]{2,3}(?:\.[a-z]{2})?$/i;
const PINIMG_IMAGE_HOST_RE = /^i\.pinimg\.com$/i;
const PINIMG_VIDEO_HOST_RE = /^v\d*\.pinimg\.com$/i;

const IMAGE_EXT = new Set(["jpg", "jpeg", "png", "webp", "gif", "avif"]);
const VIDEO_EXT = new Set(["mp4", "m4v", "mov", "webm"]);
const PINIMG_IMAGE_SIZES = ["originals", "1200x", "736x", "564x", "236x"];
const ORIGINAL_EXT_CANDIDATES = ["jpg", "png", "webp", "gif", "jpeg"];

const CACHE_TTL_MS = 5 * 60 * 1000;
const resolveCache = new Map();

export function extractPinIdFromPath(pathname) {
  const direct = pathname.match(/^\/pin\/(\d+)(?:\/|$)/i);
  if (direct) return direct[1];
  const slugged = pathname.match(/^\/pin\/[^/]*?--(\d+)(?:\/|$)/i);
  if (slugged) return slugged[1];
  const trailing = pathname.match(/^\/pin\/[^/]*?-(\d{10,})(?:\/|$)/i);
  if (trailing) return trailing[1];
  return undefined;
}

export function validatePinterestUrl(raw) {
  if (!raw || typeof raw !== "string") {
    return { ok: false, error: "Paste a Pinterest link first." };
  }
  const trimmed = raw.trim().replace(/[.,;)!?\]>]+$/, "");
  if (!trimmed) return { ok: false, error: "Paste a Pinterest link first." };

  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let url;
  try {
    url = new URL(candidate);
  } catch {
    return { ok: false, error: "That doesn't look like a valid link." };
  }

  if ((url.protocol !== "http:" && url.protocol !== "https:") || url.username || url.password) {
    return { ok: false, error: "That doesn't look like a valid link." };
  }

  const host = url.hostname.toLowerCase();

  if (PIN_SHORT_HOST_RE.test(host)) {
    const codeMatch = url.pathname.match(/^\/([a-zA-Z0-9_-]{3,})/);
    if (!codeMatch) return { ok: false, error: "That pin.it short link is incomplete." };
    return { ok: true, source: { kind: "pin-it", url: url.toString(), code: codeMatch[1] } };
  }

  if (PIN_HOST_RE.test(host)) {
    if (/^\/login\/?$/i.test(url.pathname) && url.searchParams.get("next")) {
      try {
        const unwrapped = new URL(url.searchParams.get("next"), `${url.protocol}//${url.host}`);
        return validatePinterestUrl(unwrapped.toString());
      } catch {
        // fall through
      }
    }
    const pinId = extractPinIdFromPath(url.pathname);
    if (pinId) {
      return { ok: true, source: { kind: "pin-page", url: url.toString(), pinId } };
    }
    if (/^\/pin\/([a-zA-Z0-9_-]+)\/?/.test(url.pathname)) {
      return { ok: true, source: { kind: "pin-page", url: url.toString() } };
    }
    return { ok: false, error: "Open a single Pin page or paste a pin.it link." };
  }

  if (PINIMG_IMAGE_HOST_RE.test(host)) {
    const ext = url.pathname.split(".").pop()?.toLowerCase() ?? "";
    if (!IMAGE_EXT.has(ext)) return { ok: false, error: "Unsupported i.pinimg.com file type." };
    const parts = url.pathname.split("/").filter(Boolean);
    const fileBase = (parts.pop() ?? "pin").replace(/\.[a-z0-9]+$/i, "");
    const sizeSegment = parts.pop() ?? "originals";
    return { ok: true, source: { kind: "pinimg-image", url: url.toString(), fileBase, ext, sizeSegment } };
  }

  if (PINIMG_VIDEO_HOST_RE.test(host)) {
    const ext = url.pathname.split(".").pop()?.toLowerCase() ?? "";
    if (!VIDEO_EXT.has(ext)) return { ok: false, error: "Unsupported video stream format." };
    const parts = url.pathname.split("/").filter(Boolean);
    const fileBase = (parts.pop() ?? "pin-video").replace(/\.[a-z0-9]+$/i, "");
    return { ok: true, source: { kind: "pinimg-video", url: url.toString(), fileBase, ext } };
  }

  return { ok: false, error: "Only Pinterest links (pin.it, pinterest.com, pinimg.com) are supported." };
}

function decodeHtmlEntities(input) {
  return input
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = Number(dec);
      return Number.isFinite(code) ? String.fromCodePoint(code) : _;
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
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

function cleanPinTitle(candidates, fallback) {
  for (const raw of candidates) {
    if (!raw) continue;
    const decoded = decodeHtmlEntities(raw).trim();
    if (!decoded) continue;
    const lines = decoded.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const meaningful = lines.find((l) => !/^(?:#\S+\s*)+$/.test(l)) ?? lines[0];
    if (!meaningful) continue;
    const stripped = meaningful
      .replace(/(?:\s+#[^\s#]+)+\s*$/g, "")
      .replace(/[^\p{L}\p{N}\s\-_]+/gu, " ")
      .trim()
      .slice(0, 64)
      .trim();
    if (stripped) return stripped.toLowerCase().replace(/\s+/g, "-");
  }
  return fallback;
}

export function buildFilename(title, url, kind, isOriginal, width, height) {
  const cleanUrl = (url || "").split(/[?#]/)[0];
  const rawExt = cleanUrl.split(".").pop()?.toLowerCase();
  const ext = rawExt && /^[a-z0-9]{2,5}$/.test(rawExt) && rawExt !== "com"
    ? rawExt
    : kind === "video"
      ? "mp4"
      : "jpg";
  const base = (title || "pinfetch")
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/gi, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64) || "pinfetch";
  const suffix = !isOriginal && width && height ? `-${width}x${height}` : "";
  return `${base}${suffix}.${ext}`;
}

export function formatBytes(bytes) {
  if (!bytes || bytes <= 0 || !Number.isFinite(bytes)) return null;
  const units = ["B", "KB", "MB", "GB"];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value >= 100 || unit === 0 ? Math.round(value) : value.toFixed(1)} ${units[unit]}`;
}

export function formatDuration(seconds) {
  if (!seconds || !Number.isFinite(seconds) || seconds <= 0) return null;
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

function replacePinimgSegment(rawUrl, sizeSegment, extOverride) {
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

async function headProbe(url) {
  try {
    const res = await fetch(url, { method: "HEAD", signal: AbortSignal.timeout(5000) });
    if (!res.ok) return { ok: false };
    const len = res.headers.get("content-length");
    return { ok: true, sizeBytes: len ? Number(len) : undefined };
  } catch {
    return { ok: false };
  }
}

async function buildImageVariants(seedUrl, preferredSegment, knownMap) {
  const parsed = new URL(seedUrl);
  const seedExt = parsed.pathname.split(".").pop()?.toLowerCase() ?? "jpg";
  const segments = Array.from(new Set([preferredSegment, ...PINIMG_IMAGE_SIZES].filter(Boolean)));

  const probes = await Promise.all(
    segments.map(async (seg) => {
      const candidateUrl = seg === preferredSegment ? seedUrl : replacePinimgSegment(seedUrl, seg);
      const head = await headProbe(candidateUrl);
      const known = knownMap?.[seg];
      return {
        seg,
        url: candidateUrl,
        ok: head.ok,
        sizeBytes: head.sizeBytes,
        width: known?.width,
        height: known?.height,
      };
    }),
  );

  const orig = probes.find((p) => p.seg === "originals");
  if (orig && !orig.ok) {
    const altExts = ORIGINAL_EXT_CANDIDATES.filter((e) => e !== seedExt);
    const alts = await Promise.all(
      altExts.map(async (ext) => {
        const altUrl = replacePinimgSegment(seedUrl, "originals", ext);
        const head = await headProbe(altUrl);
        return { url: altUrl, ...head };
      }),
    );
    const found = alts.find((a) => a.ok);
    if (found) {
      orig.ok = true;
      orig.url = found.url;
      orig.sizeBytes = found.sizeBytes;
    }
  }

  const variants = probes
    .filter((p) => p.ok)
    .map((p) => ({
      id: p.seg,
      label: p.seg === "originals" ? "Original" : p.seg,
      url: p.url,
      width: p.width,
      height: p.height,
      sizeBytes: p.sizeBytes,
      isOriginal: p.seg === "originals",
    }));

  if (variants.length > 0 && !variants.some((v) => v.isOriginal)) {
    variants[0].isOriginal = true;
    variants[0].label = "Original";
  }
  return variants;
}

function collectMp4Streams(node, keyHint = "video", out = new Map()) {
  if (!node || typeof node !== "object") return Array.from(out.values());
  if (typeof node.url === "string") {
    try {
      const parsed = new URL(node.url);
      if (
        (PINIMG_IMAGE_HOST_RE.test(parsed.hostname) || PINIMG_VIDEO_HOST_RE.test(parsed.hostname)) &&
        /\.(mp4|m4v|mov)(\?|$)/i.test(parsed.pathname)
      ) {
        const rawDur = typeof node.duration === "number" ? node.duration : undefined;
        const durationSeconds = rawDur && rawDur > 0 ? (rawDur > 300 ? rawDur / 1000 : rawDur) : undefined;
        const existing = out.get(node.url);
        out.set(node.url, {
          key: keyHint,
          url: node.url,
          width: typeof node.width === "number" ? node.width : existing?.width,
          height: typeof node.height === "number" ? node.height : existing?.height,
          durationSeconds: durationSeconds ?? existing?.durationSeconds,
          thumbnail: typeof node.thumbnail === "string" ? node.thumbnail : existing?.thumbnail,
        });
      }
    } catch {
      // ignore
    }
  }
  for (const [k, v] of Object.entries(node)) {
    if (v && typeof v === "object") collectMp4Streams(v, k, out);
  }
  return Array.from(out.values());
}

async function expandShortLink(code, fallbackUrl) {
  let current = `https://api.pinterest.com/url_shortener/${encodeURIComponent(code)}/redirect/`;
  for (let hop = 0; hop < 6; hop++) {
    const parsed = new URL(current);
    if (PIN_HOST_RE.test(parsed.hostname)) {
      const nextParam = parsed.searchParams.get("next");
      if (nextParam) {
        const nextUrl = new URL(nextParam, `${parsed.protocol}//${parsed.host}`);
        const pinId = extractPinIdFromPath(nextUrl.pathname);
        if (pinId) return { finalUrl: `https://www.pinterest.com/pin/${pinId}/`, pinId };
      }
      const pinId = extractPinIdFromPath(parsed.pathname);
      if (pinId) return { finalUrl: `https://www.pinterest.com/pin/${pinId}/`, pinId };
    }
    const res = await fetch(current, { redirect: "manual", signal: AbortSignal.timeout(7000) });
    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get("location");
      if (!loc) break;
      current = new URL(loc, current).toString();
      continue;
    }
    if (hop === 0 && current !== fallbackUrl) {
      current = fallbackUrl;
      continue;
    }
    break;
  }
  const finalParsed = new URL(current);
  const pinId = extractPinIdFromPath(finalParsed.pathname);
  return { finalUrl: pinId ? `https://www.pinterest.com/pin/${pinId}/` : current, pinId };
}

async function fetchPidget(pinId) {
  try {
    const res = await fetch(
      `https://widgets.pinterest.com/v3/pidgets/pins/info/?pin_ids=${encodeURIComponent(pinId)}`,
      { signal: AbortSignal.timeout(8000) },
    );
    if (!res.ok) return null;
    const json = await res.json();
    return json?.data?.[0] ?? null;
  } catch {
    return null;
  }
}

async function fetchOembed(pinUrl) {
  try {
    const res = await fetch(
      `https://www.pinterest.com/oembed.json?url=${encodeURIComponent(pinUrl)}`,
      { signal: AbortSignal.timeout(8000) },
    );
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

function bestImageFromMap(images) {
  if (!images) return undefined;
  for (const key of ["originals", "1200x", "750x", "736x", "564x", "474x", "236x"]) {
    if (images[key]?.url) return images[key].url;
  }
  for (const val of Object.values(images)) {
    if (val?.url) return val.url;
  }
  return undefined;
}

export async function resolvePinterestUrl(rawUrl) {
  const check = validatePinterestUrl(rawUrl);
  if (!check.ok) throw new Error(check.error);

  const { source } = check;
  const cached = resolveCache.get(source.url);
  if (cached && Date.now() < cached.expiresAt) return cached.items;

  let items = [];

  if (source.kind === "pinimg-image") {
    const variants = await buildImageVariants(source.url, source.sizeSegment);
    if (variants.length === 0) throw new Error("Couldn't access that image on pinimg.com.");
    items = [{
      kind: "image",
      title: source.fileBase,
      sourceUrl: source.url,
      variants,
    }];
  } else if (source.kind === "pinimg-video") {
    const head = await headProbe(source.url);
    if (!head.ok) throw new Error("Couldn't access that video on pinimg.com.");
    items = [{
      kind: "video",
      title: source.fileBase,
      sourceUrl: source.url,
      variants: [{
        id: "original",
        label: "Original",
        url: source.url,
        sizeBytes: head.sizeBytes,
        isOriginal: true,
      }],
    }];
  } else {
    let pinId = source.pinId;
    let canonicalUrl = source.url;

    if (source.kind === "pin-it") {
      const expanded = await expandShortLink(source.code, source.url);
      canonicalUrl = expanded.finalUrl;
      pinId = expanded.pinId;
    } else if (pinId) {
      canonicalUrl = `https://www.pinterest.com/pin/${pinId}/`;
    }

    let oembed = null;
    if (!pinId) {
      oembed = await fetchOembed(canonicalUrl);
      const idFromEmbed = oembed?.html?.match(/embed\.html\?id=(\d+)/)?.[1];
      if (idFromEmbed) {
        pinId = idFromEmbed;
        canonicalUrl = `https://www.pinterest.com/pin/${pinId}/`;
      }
    }

    const pidget = pinId ? await fetchPidget(pinId) : null;
    const hasTitle = Boolean(
      pidget?.story_pin_data?.metadata?.pin_title ||
      pidget?.title ||
      pidget?.description?.trim() ||
      pidget?.rich_metadata?.title,
    );
    if (!oembed && (!pidget || !hasTitle)) {
      oembed = await fetchOembed(canonicalUrl);
    }

    if (!pidget && !oembed?.thumbnail_url) {
      throw new Error("Couldn't find public media for that Pinterest link.");
    }

    const title = cleanPinTitle(
      [
        pidget?.story_pin_data?.metadata?.pin_title,
        pidget?.title,
        oembed?.title,
        pidget?.description,
        pidget?.rich_metadata?.title,
      ],
      pinId ? `pin-${pinId}` : "pinterest-pin",
    );

    const storyPages = pidget?.story_pin_data?.pages ?? [];
    if (storyPages.length > 0) {
      const multi = storyPages.length > 1;
      for (let i = 0; i < storyPages.length; i++) {
        const page = storyPages[i];
        const pageTitle = multi ? `${title}-${i + 1}` : title;
        const streams = collectMp4Streams({ pageVideo: page.video, blocks: page.blocks });
        if (streams.length > 0) {
          streams.sort((a, b) => (b.width ?? 0) * (b.height ?? 0) - (a.width ?? 0) * (a.height ?? 0));
          const head = await headProbe(streams[0].url);
          items.push({
            kind: "video",
            title: pageTitle,
            sourceUrl: canonicalUrl,
            posterUrl: streams[0].thumbnail ?? bestImageFromMap(page.image?.images),
            durationSeconds: streams[0].durationSeconds,
            variants: streams.map((s, idx) => ({
              id: idx === 0 ? "original" : `v-${idx}`,
              label: idx === 0 ? "Original" : `${s.width ?? ""}×${s.height ?? ""}`,
              url: s.url,
              width: s.width,
              height: s.height,
              sizeBytes: idx === 0 ? head.sizeBytes : undefined,
              isOriginal: idx === 0,
            })),
          });
          continue;
        }
        const seedImg =
          bestImageFromMap(page.image_adjusted?.images) ??
          bestImageFromMap(page.image?.images);
        if (seedImg) {
          const variants = await buildImageVariants(seedImg, undefined, page.image?.images);
          if (variants.length > 0) {
            items.push({ kind: "image", title: pageTitle, sourceUrl: canonicalUrl, variants });
          }
        }
      }
    }

    if (items.length === 0 && pidget?.videos) {
      const streams = collectMp4Streams(pidget.videos);
      if (streams.length > 0) {
        streams.sort((a, b) => (b.width ?? 0) * (b.height ?? 0) - (a.width ?? 0) * (a.height ?? 0));
        const head = await headProbe(streams[0].url);
        items.push({
          kind: "video",
          title,
          sourceUrl: canonicalUrl,
          posterUrl: streams[0].thumbnail ?? bestImageFromMap(pidget.images) ?? oembed?.thumbnail_url,
          durationSeconds: streams[0].durationSeconds,
          variants: streams.map((s, idx) => ({
            id: idx === 0 ? "original" : `v-${idx}`,
            label: idx === 0 ? "Original" : `${s.width ?? ""}×${s.height ?? ""}`,
            url: s.url,
            width: s.width,
            height: s.height,
            sizeBytes: idx === 0 ? head.sizeBytes : undefined,
            isOriginal: idx === 0,
          })),
        });
      }
    }

    if (items.length === 0) {
      const seedImg = bestImageFromMap(pidget?.images) ?? oembed?.thumbnail_url;
      if (seedImg) {
        const variants = await buildImageVariants(seedImg, undefined, pidget?.images);
        if (variants.length > 0) {
          items.push({ kind: "image", title, sourceUrl: canonicalUrl, variants });
        }
      }
    }

    if (items.length === 0) {
      throw new Error("No downloadable media found on that Pin.");
    }
  }

  resolveCache.set(source.url, { items, expiresAt: Date.now() + CACHE_TTL_MS });
  return items;
}
