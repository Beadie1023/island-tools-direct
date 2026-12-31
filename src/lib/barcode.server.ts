import type { Product } from "./shop";

export function barcodeVariants(code: string) {
  if (!/^\d{8,14}$/.test(code)) return [code];
  const bare = code.replace(/^0+/, "");
  return [...new Set([code, bare, ...[12, 13, 14].map((n) => bare.padStart(n, "0"))])];
}

/** Return safe, actionable messages, never the provider's raw response. */
export async function serperFailureNote(res: Response) {
  let message = "";
  try {
    const body = await res.json() as { message?: unknown };
    if (typeof body.message === "string") message = body.message;
  } catch { /* Non-JSON errors still have an HTTP status. */ }
  if (/not enough credits|insufficient credits|out of credits|credits (?:exhausted|expired)/i.test(message))
    return "Serper has no searches remaining. Check your remaining credits in your Serper account.";
  if (res.status === 401 || res.status === 403)
    return "Serper rejected the API key. Check the SERPER_API_KEY secret in Project Settings and make sure it is a Serper key.";
  if (res.status === 429)
    return "Serper is receiving searches too quickly. Please try again shortly; this does not necessarily mean your credits are used up.";
  return "Serper could not complete the search. Please try again shortly.";
}

/** Saved inventory wins; external search results are suggestions, never stock or prices. */
export async function resolveBarcode(code: string, existing: Product | null, searchKey?: string) {
  const blank = { name: "", size: "", image: "" };
  if (existing) return { existing, found: blank, note: "Already on your site. Edit it below. Use Find photo by name if you need a picture." };
  if (!/^(\d{8}|\d{12,14})$/.test(code))
    return { existing: null, found: blank, note: "New store label. Fill this in once and the next scan will find it." };

  const manual = "You can still enter the details and take a photo. Once saved, this barcode will open your item directly.";
  const key = searchKey?.trim();
  if (!key) return { existing: null, found: blank, note: `Serper is not configured. Add the SERPER_API_KEY secret in Project Settings. ${manual}` };
  try {
    const res = await fetch("https://google.serper.dev/search", {
      method: "POST",
      headers: { "X-API-KEY": key, "Content-Type": "application/json" },
      body: JSON.stringify({ q: `"${code}"`, num: 5 }),
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return { existing: null, found: blank, note: `${await serperFailureNote(res)} ${manual}` };
    const body = await res.json() as { organic?: { title?: string; snippet?: string; link?: string }[] };
    const codes = barcodeVariants(code);
    const match = body.organic?.find((r) => r.title && codes.some((c) =>
      [...`${r.title} ${r.snippet ?? ""} ${r.link ?? ""}`.matchAll(/\d+/g)].some(([n]) => n === c)));
    if (match?.title) return {
      existing: null, found: { ...blank, name: match.title.slice(0, 300) },
      note: "Possible match from Serper web search. Confirm the product name and size, then add a photo before publishing.",
    };
    return { existing: null, found: blank, note: `Serper completed the search but no matching barcode was found. ${manual}` };
  } catch {
    return { existing: null, found: blank, note: `Serper could not be reached or the search timed out. Please try again. ${manual}` };
  }
}
