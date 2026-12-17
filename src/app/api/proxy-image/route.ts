import { NextRequest, NextResponse } from "next/server";
import sharp from "sharp";

// 1x1 transparent WebP fallback buffer
const TRANSPARENT_WEBP = Buffer.from(
  "UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==",
  "base64"
);

const ALLOWED_HOSTS = [
  "enka.network",
  "static.nanoka.cc",
  "upload-os-bbs.hoyolab.com",
  "fastly.jsdelivr.net",
  "raw.githubusercontent.com",
  "ambr.top",
  "gi.yatta.top",
  "homdgcat.wiki",
  "shinshin.moe",
  "genshin.jmp.blue",
  "api.ambr.top",
];

function emptyWebpResponse() {
  return new NextResponse(TRANSPARENT_WEBP, {
    headers: {
      "Content-Type": "image/webp",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'",
    },
  });
}

const MAX_IMAGE_BYTES = 15 * 1024 * 1024;
const MAX_REDIRECT_HOPS = 2;
const SAFE_IMAGE_MIME_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);

function isAllowedImageUrl(parsed: URL): boolean {
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return false;
  }
  if (parsed.username || parsed.password) {
    return false;
  }
  const host = parsed.hostname.toLowerCase();
  if (
    host === "localhost" ||
    host.startsWith("[") ||
    /^\d{1,3}(\.\d{1,3}){3}$/.test(host)
  ) {
    return false;
  }
  return ALLOWED_HOSTS.some((allowed) => host === allowed || host.endsWith(`.${allowed}`));
}

function buildImageHeaders(contentType: string): Record<string, string> {
  return {
    "Content-Type": contentType,
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'",
    "Cache-Control": "public, max-age=604800, immutable",
  };
}

async function fetchValidatedImage(initialUrl: URL, signal: AbortSignal): Promise<Response | null> {
  let current = initialUrl;

  for (let hop = 0; hop <= MAX_REDIRECT_HOPS; hop += 1) {
    const response = await fetch(current.toString(), {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
      },
      redirect: "manual",
      signal,
    });

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location || hop === MAX_REDIRECT_HOPS) return null;
      const nextUrl = new URL(location, current);
      if (!isAllowedImageUrl(nextUrl)) return null;
      current = nextUrl;
      continue;
    }

    return response;
  }

  return null;
}

export async function GET(req: NextRequest) {
  const url = req.nextUrl.searchParams.get("url");
  if (!url || url.length > 2048) {
    return new NextResponse("Missing or invalid url parameter", { status: 400 });
  }
  const widthParam = Number(req.nextUrl.searchParams.get("w"));
  const targetWidth =
    Number.isFinite(widthParam) && widthParam > 0
      ? Math.min(Math.max(Math.round(widthParam), 64), 1600)
      : undefined;
  const qualityParam = Number(req.nextUrl.searchParams.get("q"));
  const targetQuality =
    Number.isFinite(qualityParam) && qualityParam > 0
      ? Math.min(Math.max(Math.round(qualityParam), 50), 92)
      : targetWidth
        ? 82
        : 90;

  try {
    const parsed = new URL(url);
    if (!isAllowedImageUrl(parsed)) {
      return emptyWebpResponse();
    }

    const response = await fetchValidatedImage(parsed, AbortSignal.timeout(8000));
    if (!response || !response.ok) {
      return emptyWebpResponse();
    }

    const contentLength = Number(response.headers.get("content-length"));
    if (Number.isFinite(contentLength) && contentLength > MAX_IMAGE_BYTES) {
      return emptyWebpResponse();
    }

    const rawContentType = (response.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
    const arrayBuffer = await response.arrayBuffer();
    if (arrayBuffer.byteLength > MAX_IMAGE_BYTES) {
      return emptyWebpResponse();
    }
    const inputBuffer = Buffer.from(arrayBuffer);

    const isAlreadyWebp =
      rawContentType === "image/webp" || parsed.pathname.toLowerCase().endsWith(".webp");

    if (isAlreadyWebp && !targetWidth && (!rawContentType || SAFE_IMAGE_MIME_TYPES.has(rawContentType))) {
      return new NextResponse(inputBuffer, {
        headers: buildImageHeaders("image/webp"),
      });
    }

    try {
      const pipeline = targetWidth
        ? sharp(inputBuffer).resize({ width: targetWidth, withoutEnlargement: true })
        : sharp(inputBuffer);
      const webpBuffer = await pipeline
        .webp({ quality: targetQuality, alphaQuality: 95, effort: 4 })
        .toBuffer();

      return new NextResponse(new Uint8Array(webpBuffer), {
        headers: buildImageHeaders("image/webp"),
      });
    } catch {
      // Never reflect raw HTML/SVG payloads back on our origin if sharp rejects input
      if (!SAFE_IMAGE_MIME_TYPES.has(rawContentType)) {
        return emptyWebpResponse();
      }
      return new NextResponse(inputBuffer, {
        headers: buildImageHeaders(rawContentType),
      });
    }
  } catch {
    return emptyWebpResponse();
  }
}
