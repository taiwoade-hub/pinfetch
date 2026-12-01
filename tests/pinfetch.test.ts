import { describe, expect, test } from "bun:test";
import { extractPinIdFromPath, extractUrl, validateInput } from "../src/lib/pinterest/validator";
import { buildFilename, extensionFromUrl, formatBytes, formatDuration, sanitizeBase } from "../src/lib/downloader/filename";
import { decodeHtmlEntities, isAllowedMediaCdnHost, isAllowedPinterestHost, resolvePinterestInputServer } from "../src/lib/pinterest/server-resolver";

describe("URL validator", () => {
  test("accepts pin.it short links", () => {
    const r1 = validateInput("https://pin.it/29J5SmjmA");
    expect(r1.ok).toBe(true);
    if (r1.ok) {
      expect(r1.source.kind).toBe("pin-it");
    }

    const r2 = validateInput("pin.it/75o8pBAiJ");
    expect(r2.ok).toBe(true);
  });

  test("accepts pinterest.com pin pages including slugged and /sent/ links", () => {
    const r1 = validateInput("https://www.pinterest.com/pin/4595712428988973632/sent/?invite_code=abc");
    expect(r1.ok).toBe(true);
    if (r1.ok && r1.source.kind === "pin-page") {
      expect(r1.source.pinId).toBe("4595712428988973632");
    }

    expect(extractPinIdFromPath("/pin/cool-artwork--701717185720534660/")).toBe("701717185720534660");
  });

  test("accepts i.pinimg.com images and v/v1.pinimg.com MP4 videos", () => {
    const img = validateInput("https://i.pinimg.com/originals/56/e7/69/56e769e623d43051637b32c055f16a44.jpg");
    expect(img.ok).toBe(true);
    if (img.ok) expect(img.source.kind).toBe("pinimg-image");

    const vid = validateInput("https://v1.pinimg.com/videos/iht/720p/79/f4/4d/79f44d0826b4684beb8b2e6f220d39c2.mp4");
    expect(vid.ok).toBe(true);
    if (vid.ok) expect(vid.source.kind).toBe("pinimg-video");
  });

  test("rejects non-Pinterest hosts and SSRF targets", () => {
    expect(validateInput("https://example.com/image.jpg").ok).toBe(false);
    expect(isAllowedPinterestHost("127.0.0.1")).toBe(false);
    expect(isAllowedMediaCdnHost("evil.com")).toBe(false);
    expect(isAllowedMediaCdnHost("v1.pinimg.com")).toBe(true);
  });

  test("extractUrl strips trailing punctuation", () => {
    expect(extractUrl("Check this out: https://pin.it/6taQtE6br!")).toBe("https://pin.it/6taQtE6br");
  });
});

describe("Filename & formatting helpers", () => {
  test("builds clean filenames and formats bytes/durations", () => {
    expect(sanitizeBase("  Hello World!! ", "fallback")).toBe("hello world");
    expect(extensionFromUrl("https://v1.pinimg.com/videos/abc.mp4?token=1", "video")).toBe("mp4");
    expect(buildFilename({ base: "intelligence", ext: "mp4", prefix: "pin", kind: "video" })).toBe("pin-intelligence.mp4");
    expect(formatBytes(2473598)).toBe("2.4 MB");
    expect(formatDuration(11.333)).toBe("0:11");
    expect(decodeHtmlEntities("36 degr&#233;s &amp; art")).toBe("36 degrés & art");
  });
});

describe("Live Pinterest resolution for the 3 test links", () => {
  test("resolves https://pin.it/29J5SmjmA (Image Pin)", async () => {
    const items = await resolvePinterestInputServer("https://pin.it/29J5SmjmA");
    expect(items.length).toBeGreaterThanOrEqual(1);
    const item = items[0];
    expect(item.kind).toBe("image");
    expect(item.source).toBe("pin-it");
    expect(item.variants.length).toBeGreaterThanOrEqual(2);
    expect(item.variants[0].isOriginal).toBe(true);
    expect(item.variants[0].url).toContain("i.pinimg.com");
    expect(item.variants[0].width).toBeGreaterThan(500);
    expect(item.variants[0].sizeBytes).toBeGreaterThan(10_000);
  }, 20_000);

  test("resolves https://pin.it/75o8pBAiJ (Story/Idea Video Pin)", async () => {
    const items = await resolvePinterestInputServer("https://pin.it/75o8pBAiJ");
    expect(items.length).toBeGreaterThanOrEqual(1);
    const item = items[0];
    expect(item.kind).toBe("video");
    expect(item.source).toBe("pin-it");
    expect(item.variants[0].url).toContain(".mp4");
    expect(item.variants[0].width).toBe(1080);
    expect(item.variants[0].height).toBe(1350);
    expect(item.variants[0].sizeBytes).toBeGreaterThan(1_000_000);
    expect(item.durationSeconds).toBeCloseTo(6.2, 1);
  }, 20_000);

  test("resolves https://pin.it/6taQtE6br (Standard Video Pin)", async () => {
    const items = await resolvePinterestInputServer("https://pin.it/6taQtE6br");
    expect(items.length).toBeGreaterThanOrEqual(1);
    const item = items[0];
    expect(item.kind).toBe("video");
    expect(item.source).toBe("pin-it");
    expect(item.variants[0].url).toContain(".mp4");
    expect(item.variants[0].width).toBe(720);
    expect(item.variants[0].height).toBe(1280);
    expect(item.variants[0].sizeBytes).toBeGreaterThan(1_000_000);
    expect(item.durationSeconds).toBeCloseTo(11.33, 1);
  }, 20_000);
});
