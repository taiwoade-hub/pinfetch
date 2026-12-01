import dns from "node:dns";
import net from "node:net";
import { NextRequest, NextResponse } from "next/server";
import { isAllowedMediaCdnHost } from "@/lib/pinterest/server-resolver";

dns.setDefaultResultOrder("ipv4first");
net.setDefaultAutoSelectFamily?.(false);

export const runtime = "nodejs";

const USER_AGENT =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36";

/**
 * Streams media bytes from Pinterest's public CDN (i.pinimg.com / v*.pinimg.com)
 * back to the browser so downloads and canvas thumbnails succeed with full
 * progress reporting instead of failing due to missing upstream CORS headers.
 */
export async function GET(request: NextRequest) {
  const rawUrl = request.nextUrl.searchParams.get("url") ?? "";
  const filename = request.nextUrl.searchParams.get("filename") ?? "";

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return NextResponse.json({ error: "Invalid media URL." }, { status: 400 });
  }

  if (
    (parsed.protocol !== "https:" && parsed.protocol !== "http:") ||
    parsed.username ||
    parsed.password ||
    !isAllowedMediaCdnHost(parsed.hostname)
  ) {
    return NextResponse.json(
      { error: "Only public pinimg.com media URLs can be streamed." },
      { status: 403 },
    );
  }

  const upstreamHeaders: Record<string, string> = {
    "User-Agent": USER_AGENT,
  };
  const range = request.headers.get("range");
  if (range) {
    upstreamHeaders.Range = range;
  }

  let upstream: Response;
  try {
    upstream = await fetch(parsed.toString(), {
      method: "GET",
      headers: upstreamHeaders,
      redirect: "follow",
      signal: request.signal,
    });
  } catch {
    return NextResponse.json(
      { error: "Couldn't reach Pinterest's media CDN." },
      { status: 502 },
    );
  }

  if (!upstream.ok && upstream.status !== 206) {
    await upstream.body?.cancel().catch(() => undefined);
    return NextResponse.json(
      { error: `Media CDN responded with ${upstream.status}.` },
      { status: upstream.status },
    );
  }

  const headers = new Headers();
  const contentType = upstream.headers.get("content-type") ?? "application/octet-stream";
  headers.set("Content-Type", contentType);

  const contentLength = upstream.headers.get("content-length");
  if (contentLength) headers.set("Content-Length", contentLength);

  const contentRange = upstream.headers.get("content-range");
  if (contentRange) headers.set("Content-Range", contentRange);

  const acceptRanges = upstream.headers.get("accept-ranges");
  if (acceptRanges) headers.set("Accept-Ranges", acceptRanges);

  headers.set("Cache-Control", "public, max-age=3600");

  if (filename) {
    const asciiSafe = filename.replace(/[^\x20-\x7E]+/g, "_").replace(/["\\]/g, "_");
    headers.set(
      "Content-Disposition",
      `attachment; filename="${asciiSafe}"; filename*=UTF-8''${encodeURIComponent(filename)}`,
    );
  }

  return new NextResponse(upstream.body, {
    status: upstream.status,
    headers,
  });
}
