/**
 * Shared asset cache-busting revision for static artwork under /images, /mascot, and /logo.
 * Bump this token whenever in-place artwork files are replaced with the same filenames so
 * browser HTTP caches (Canvas <img>) and Next.js Image Optimization (/_next/image) stay 100% synced.
 */
export const DALTO_ASSET_VERSION = "nb3";

const VERSIONED_ASSET_PREFIXES = ["/images/", "/mascot/", "/logo/"] as const;

export function withAssetVersion(src: string): string {
  if (!src) return src;
  if (src.startsWith("data:") || src.startsWith("blob:")) return src;
  if (!VERSIONED_ASSET_PREFIXES.some((prefix) => src.startsWith(prefix))) {
    return src;
  }
  if (/[?&]v=/.test(src)) return src;
  const separator = src.includes("?") ? "&" : "?";
  return `${src}${separator}v=${DALTO_ASSET_VERSION}`;
}
