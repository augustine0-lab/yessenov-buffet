export function getBasePath(): string {
  const raw =
    (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ??
    "/";
  return raw.endsWith("/") ? raw : `${raw}/`;
}

export function resolveAssetUrl(url: string): string {
  if (!url || !url.startsWith("/") || url.startsWith("//")) {
    return url;
  }
  const base = getBasePath();
  if (base === "/" || url.startsWith(base)) {
    return url;
  }
  return `${base.slice(0, -1)}${url}`;
}
