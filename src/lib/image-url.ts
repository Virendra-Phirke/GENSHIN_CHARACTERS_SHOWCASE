export const ALLOWED_IMAGE_HOSTS = [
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
] as const;

export function isAllowedImageUrl(parsed: URL): boolean {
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
  return ALLOWED_IMAGE_HOSTS.some((allowed) => host === allowed || host.endsWith(`.${allowed}`));
}
