/**
 * Normalizes Next.js static export basePath (e.g. "/geo-vis" on GitHub Pages,
 * "" on local dev/Nginx). Must reference `process.env.NEXT_PUBLIC_BASE_PATH`
 * statically so Next.js inlines it into client bundles at build time.
 */
export const BASE_PATH = (process.env.NEXT_PUBLIC_BASE_PATH || "").replace(
  /\/+$/,
  ""
);

export function withBasePath(path: string): string {
  if (!path || /^https?:\/\//i.test(path)) return path;
  const normalized = path.startsWith("/") ? path : `/${path}`;
  if (!BASE_PATH) return normalized;
  if (normalized === BASE_PATH || normalized.startsWith(`${BASE_PATH}/`)) {
    return normalized;
  }
  return `${BASE_PATH}${normalized}`;
}
