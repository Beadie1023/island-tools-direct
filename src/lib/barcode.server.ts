import type { Product } from "./shop";

export function barcodeVariants(code: string) {
  if (!/^\d{8,14}$/.test(code)) return [code];
  const bare = code.replace(/^0+/, "");
  return [...new Set([code, bare, ...[12, 13, 14].map((n) => bare.padStart(n, "0"))])];
}

/** Saved inventory wins; external search results are suggestions, never stock or prices. */
export async function resolveBarcode(code: string, existing: Product | null, searchKey?: string) {
  const blank = { name: "", size: "", image: "" };
  if (existing) return { existing, found: blank, note: "Already on your site. Edit it below. Use Find photo by name if you need a picture." };
  if (!/^(\d{8}|\d{12,14})$/.test(code))
    return { existing: null, found: blank, note: "New store label. Fill this in once and the next scan will find it." };

  let limited = false;
  try {
    const res = await fetch(`https://api.upcitemdb.com/prod/trial/lookup?upc=${encodeURIComponent(code)}`, { signal: AbortSignal.timeout(6000) });
    limited = res.status === 429;
    if (res.ok) {
      const body = await res.json() as { items?: { title?: string; size?: string; images?: string[] }[] };
      const item = body.items?.[0];
      if (item?.title) return {
        existing: null,
        found: { name: item.title.slice(0, 300), size: (item.size ?? "").slice(0, 200), image: item.images?.find((u) => u.startsWith("https://")) ?? "" },
        note: "Found online. Check the details before publishing.",
      };
    }
  } catch { /* An unavailable provider must not prevent manual inventory entry. */ }

  if (searchKey) {
    try {
      const res = await fetch("https://google.serper.dev/search", {
        method: "POST",
        headers: { "X-API-KEY": searchKey, "Content-Type": "application/json" },
        body: JSON.stringify({ q: `"${code}"`, num: 5 }),
        signal: AbortSignal.timeout(6000),
      });
      if (res.ok) {
        const body = await res.json() as { organic?: { title?: string; snippet?: string; link?: string }[] };
        const codes = barcodeVariants(code);
        const match = body.organic?.find((r) => r.title && codes.some((c) =>
          [...`${r.title} ${r.snippet ?? ""} ${r.link ?? ""}`.matchAll(/\d+/g)].some(([n]) => n === c)));
        if (match?.title) return {
          existing: null, found: { ...blank, name: match.title.slice(0, 300) },
          note: "Possible match from web search. Confirm the product name and size, then add a photo before publishing.",
        };
      }
    } catch { /* Keep the entry form usable when both services are unavailable. */ }
  }
  return { existing: null, found: blank, note: limited
    ? "The online barcode service has reached its limit and no backup match was found. You can still enter the details and publish. Once saved, this barcode will open your item directly."
    : "No online match available. Enter the details and take a photo. Once saved, this barcode will open your item directly." };
}