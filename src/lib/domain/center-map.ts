// Only keep the map URL, never markup or attributes pasted with the iframe.
export function mapInput(value: string) {
  const match = value.trim().match(/^<iframe\b[^>]*?\ssrc\s*=\s*["']([^"']+)["']/i);
  return match ? match[1].replace(/&amp;/gi, "&") : value.trim();
}

export function mapEmbed(value?: string | null) {
  if (!value) return null;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.username || url.password || url.port) return null;
  const { hostname, pathname, searchParams } = url;
  if (!["www.google.com", "google.com", "maps.google.com"].includes(hostname)) return null;
  if (/^\/maps\/(?:d\/(?:u\/\d+\/)?)?embed(?:\/|$)/.test(pathname)) return url.href;
  if (!/^\/maps(?:\/|$)/.test(pathname) && !(hostname === "maps.google.com" && pathname === "/")) return null;
  const pin = pathname.match(/!3d(-?[\d.]+)!4d(-?[\d.]+)/);
  const target = searchParams.get("q") || searchParams.get("query") || (pin && pin[1] + "," + pin[2]);
  if (!target) return null;
  return "https://www.google.com/maps?" + new URLSearchParams({ q: target, output: "embed" });
}
