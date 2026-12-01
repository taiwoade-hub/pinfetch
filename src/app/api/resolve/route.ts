import { NextRequest, NextResponse } from "next/server";
import { ResolverError, resolvePinterestInputServer } from "@/lib/pinterest/server-resolver";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function handleResolve(url: string) {
  if (!url.trim()) {
    return NextResponse.json(
      {
        error: "Paste a Pinterest link first.",
        code: "unsupported",
      },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const items = await resolvePinterestInputServer(url);
    return NextResponse.json({ items }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    if (err instanceof ResolverError) {
      return NextResponse.json(
        {
          error: err.message,
          guidance: err.guidance,
          code: err.code,
        },
        { status: err.status, headers: { "Cache-Control": "no-store" } },
      );
    }
    return NextResponse.json(
      {
        error: "Something went wrong while reading that Pinterest link.",
        guidance: "Check the link and try again.",
        code: "inaccessible",
      },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}

export async function GET(request: NextRequest) {
  const url = request.nextUrl.searchParams.get("url") ?? "";
  return handleResolve(url);
}

export async function POST(request: NextRequest) {
  let url = "";
  try {
    const body = (await request.json()) as { url?: string };
    url = typeof body?.url === "string" ? body.url : "";
  } catch {
    url = request.nextUrl.searchParams.get("url") ?? "";
  }
  return handleResolve(url);
}
