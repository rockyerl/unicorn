import { NextRequest, NextResponse } from "next/server";

const FALLBACK_BACKEND =
  process.env.NEXT_PUBLIC_API_BASE_URL || "https://backend-unicorn.sundawa.net";

function buildTargetUrl(req: NextRequest, pathSegments: string[]): string {
  const rawBase =
    req.headers.get("x-backend-url") || req.nextUrl.searchParams.get("_base") || FALLBACK_BACKEND;
  const cleanBase = rawBase.trim().replace(/\/+$/, "");
  const joinedPath = pathSegments.join("/");

  const forwardParams = new URLSearchParams(req.nextUrl.searchParams);
  forwardParams.delete("_base");
  const qs = forwardParams.toString();

  return `${cleanBase}/${joinedPath}${qs ? `?${qs}` : ""}`;
}

export async function GET(req: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  try {
    const { path } = await context.params;
    const targetUrl = buildTargetUrl(req, path);
    const upstream = await fetch(targetUrl, {
      method: "GET",
      headers: {
        Accept: req.headers.get("accept") || "*/*",
      },
      cache: "no-store",
    });

    const contentType = upstream.headers.get("content-type") || "application/octet-stream";
    const body = await upstream.arrayBuffer();
    return new NextResponse(body, {
      status: upstream.status,
      headers: { "Content-Type": contentType },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Proxy request failed" },
      { status: 502 }
    );
  }
}

export async function POST(req: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  try {
    const { path } = await context.params;
    const targetUrl = buildTargetUrl(req, path);
    const rawBody = await req.text();
    const upstream = await fetch(targetUrl, {
      method: "POST",
      headers: {
        "Content-Type": req.headers.get("content-type") || "application/json",
        Accept: "application/json",
      },
      body: rawBody,
      cache: "no-store",
    });

    const contentType = upstream.headers.get("content-type") || "application/json";
    const body = await upstream.arrayBuffer();
    return new NextResponse(body, {
      status: upstream.status,
      headers: { "Content-Type": contentType },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Proxy request failed" },
      { status: 502 }
    );
  }
}
