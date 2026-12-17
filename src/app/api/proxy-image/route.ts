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
      "Access-Control-Allow-Origin": "*",
    },
  });
}

const MAX_IMAGE_BYTES = 15 * 1024 * 1024;

function isAllowedImageUrl(parsed: URL): boolean {
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return false;
  }
  const host = parsed.hostname.toLowerCase();
  return ALLOWED_HOSTS.some((allowed) => host === allowed || host.endsWith(`.${allowed}`));
}

export async function GET(req: NextRequest) {
  const url = req.nextUrl.searchParams.get("url");
  if (!url) {
    return new NextResponse("Missing url parameter", { status: 400 });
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

    const response = await fetch(parsed.toString(), {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
      },
      signal: AbortSignal.timeout(8000),
    });

    if (!response.ok) {
      return emptyWebpResponse();
    }

    const contentLength = Number(response.headers.get("content-length"));
    if (Number.isFinite(contentLength) && contentLength > MAX_IMAGE_BYTES) {
      return emptyWebpResponse();
    }

    const contentType = response.headers.get("content-type") || "";
    const arrayBuffer = await response.arrayBuffer();
    if (arrayBuffer.byteLength > MAX_IMAGE_BYTES) {
      return emptyWebpResponse();
    }
    const inputBuffer = Buffer.from(arrayBuffer);

    const isAlreadyWebp =
      contentType.toLowerCase().includes("image/webp") ||
      parsed.pathname.toLowerCase().endsWith(".webp");

    if (isAlreadyWebp && !targetWidth) {
      return new NextResponse(inputBuffer, {
        headers: {
          "Content-Type": "image/webp",
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Methods": "GET, OPTIONS",
          "Cache-Control": "public, max-age=604800, immutable",
        },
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
        headers: {
          "Content-Type": "image/webp",
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Methods": "GET, OPTIONS",
          "Cache-Control": "public, max-age=604800, immutable",
        },
      });
    } catch {
      return new NextResponse(inputBuffer, {
        headers: {
          "Content-Type": contentType || "image/png",
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Methods": "GET, OPTIONS",
          "Cache-Control": "public, max-age=604800, immutable",
        },
      });
    }
  } catch {
    return emptyWebpResponse();
  }
}
