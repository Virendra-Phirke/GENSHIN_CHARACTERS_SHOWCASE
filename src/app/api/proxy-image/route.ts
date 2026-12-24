import { NextRequest, NextResponse } from "next/server";
import sharp from "sharp";
import { isAllowedImageUrl } from "@/lib/image-url";

// 1x1 transparent WebP fallback buffer
const TRANSPARENT_WEBP = Buffer.from(
  "UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==",
  "base64"
);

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
const MAX_CACHE_ENTRIES = 80;
const MAX_CACHE_BYTES = 12 * 1024 * 1024;

type CachedImage = { bytes: Uint8Array; contentType: string };
const imageCache = new Map<string, CachedImage>();
const inFlightImages = new Map<string, Promise<CachedImage | null>>();
let cachedBytesTotal = 0;

function readCachedImage(key: string): CachedImage | undefined {
  const entry = imageCache.get(key);
  if (!entry) return undefined;
  // Refresh LRU recency
  imageCache.delete(key);
  imageCache.set(key, entry);
  return entry;
}

function storeCachedImage(key: string, entry: CachedImage) {
  if (entry.bytes.byteLength > 2 * 1024 * 1024) return;
  const existing = imageCache.get(key);
  if (existing) {
    cachedBytesTotal -= existing.bytes.byteLength;
    imageCache.delete(key);
  }
  while (
    (imageCache.size >= MAX_CACHE_ENTRIES ||
      cachedBytesTotal + entry.bytes.byteLength > MAX_CACHE_BYTES) &&
    imageCache.size > 0
  ) {
    const oldestKey = imageCache.keys().next().value;
    if (oldestKey === undefined) break;
    const oldest = imageCache.get(oldestKey);
    if (oldest) cachedBytesTotal -= oldest.bytes.byteLength;
    imageCache.delete(oldestKey);
  }
  imageCache.set(key, entry);
  cachedBytesTotal += entry.bytes.byteLength;
}

function buildImageHeaders(contentType: string, cacheStatus?: "HIT" | "MISS"): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Type": contentType,
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'",
    "Cache-Control": "public, max-age=604800, immutable",
  };
  if (cacheStatus) headers["X-Proxy-Cache"] = cacheStatus;
  return headers;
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

async function loadAndEncodeImage(
  parsed: URL,
  targetWidth: number | undefined,
  targetQuality: number,
): Promise<CachedImage | null> {
  const response = await fetchValidatedImage(parsed, AbortSignal.timeout(8000));
  if (!response || !response.ok) return null;

  const contentLength = Number(response.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > MAX_IMAGE_BYTES) return null;

  const rawContentType = (response.headers.get("content-type") || "")
    .split(";")[0]
    .trim()
    .toLowerCase();
  const arrayBuffer = await response.arrayBuffer();
  if (arrayBuffer.byteLength > MAX_IMAGE_BYTES) return null;

  const inputBuffer = Buffer.from(arrayBuffer);
  const isAlreadyWebp =
    rawContentType === "image/webp" || parsed.pathname.toLowerCase().endsWith(".webp");

  if (
    isAlreadyWebp &&
    !targetWidth &&
    (!rawContentType || SAFE_IMAGE_MIME_TYPES.has(rawContentType))
  ) {
    return { bytes: new Uint8Array(inputBuffer), contentType: "image/webp" };
  }

  try {
    const pipeline = targetWidth
      ? sharp(inputBuffer).resize({ width: targetWidth, withoutEnlargement: true })
      : sharp(inputBuffer);
    const webpBuffer = await pipeline
      .webp({ quality: targetQuality, alphaQuality: 95, effort: 4 })
      .toBuffer();

    return { bytes: new Uint8Array(webpBuffer), contentType: "image/webp" };
  } catch {
    // Never reflect raw HTML/SVG payloads back on our origin if sharp rejects input
    if (!SAFE_IMAGE_MIME_TYPES.has(rawContentType)) return null;
    return { bytes: new Uint8Array(inputBuffer), contentType: rawContentType };
  }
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

    const cacheKey = `${parsed.toString()}|${targetWidth ?? 0}|${targetQuality}`;
    const hit = readCachedImage(cacheKey);
    if (hit) {
      return new NextResponse(new Uint8Array(hit.bytes), {
        headers: buildImageHeaders(hit.contentType, "HIT"),
      });
    }

    let pending = inFlightImages.get(cacheKey);
    if (!pending) {
      pending = loadAndEncodeImage(parsed, targetWidth, targetQuality).finally(() => {
        inFlightImages.delete(cacheKey);
      });
      inFlightImages.set(cacheKey, pending);
    }

    const encoded = await pending;
    if (!encoded) {
      return emptyWebpResponse();
    }

    storeCachedImage(cacheKey, encoded);
    return new NextResponse(new Uint8Array(encoded.bytes), {
      headers: buildImageHeaders(encoded.contentType, "MISS"),
    });
  } catch {
    return emptyWebpResponse();
  }
}
