import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { checkAdmin } from "./products.server";
import type { Product } from "./shop";

const pw = z.string().min(1).max(200);

// Scanners and spreadsheets disagree about leading zeros on UPC/EAN numbers.
const variants = (code: string) => {
  if (!/^\d{8,14}$/.test(code)) return [code];
  const bare = code.replace(/^0+/, "");
  return [code, bare, ...[12, 13, 14].map((n) => bare.padStart(n, "0"))];
};

export const lookupBarcode = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ password: pw, code: z.string().trim().min(1).max(64) }).parse(d))
  .handler(async ({ data }) => {
    checkAdmin(data.password);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: existing, error } = await supabaseAdmin.from("products")
      .select("id, slug, name, category, category_name, size, price, in_stock, image_url, barcode")
      .in("barcode", variants(data.code)).limit(1).maybeSingle();
    if (error) throw new Error(error.message);
    const blank = { name: "", size: "", image: "" };
    const isUpc = /^(\d{8}|\d{12,14})$/.test(data.code);
    if (existing && (existing.image_url || !isUpc))
      return { existing: existing as Product, found: blank, note: "Already on your site. Edit it below." };
    // Only UPC/EAN numbers exist in the online database; store codes don't.
    if (!isUpc)
      return { existing: null, found: blank, note: "New store label. Fill this in once and the next scan will find it." };
    const res = await fetch(`https://api.upcitemdb.com/prod/trial/lookup?upc=${data.code}`);
    const item = res.ok ? ((await res.json()) as { items?: { title?: string; size?: string; images?: string[] }[] }).items?.[0] : undefined;
    const image = item?.images?.find((u) => u.startsWith("https://")) ?? "";
    const note = res.status === 429 ? "Lookup limit reached. Take a photo or try later."
      : existing ? (image ? "On your site. Check the picture found online, then publish." : "On your site. No picture found online, so take a photo.")
      : item ? "Found online. Check the details before publishing."
      : "No online match. Type the details and take a photo.";
    return { existing: existing as Product | null, found: { name: item?.title ?? "", size: item?.size ?? "", image }, note };
  });

export const uploadPhoto = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ password: pw, base64: z.string().max(1_500_000) }).parse(d))
  .handler(async ({ data }) => {
    checkAdmin(data.password);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const bucket = supabaseAdmin.storage.from("product-images");
    const path = `${crypto.randomUUID()}.jpg`;
    const { error } = await bucket.upload(path, Buffer.from(data.base64, "base64"), { contentType: "image/jpeg" });
    if (error) throw new Error(error.message);
    return { url: bucket.getPublicUrl(path).data.publicUrl };
  });

export const searchPhotos = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ password: pw, q: z.string().trim().min(2).max(300) }).parse(d))
  .handler(async ({ data }) => {
    checkAdmin(data.password);
    const key = process.env["SERPER_API_KEY"];
    if (!key) throw new Error("Add the SERPER_API_KEY secret first");
    const res = await fetch("https://google.serper.dev/images", {
      method: "POST",
      headers: { "X-API-KEY": key, "Content-Type": "application/json" },
      body: JSON.stringify({ q: data.q }),
    });
    if (!res.ok) throw new Error("Photo search failed. Check your Serper key and remaining searches.");
    const { images = [] } = (await res.json()) as { images?: { imageUrl?: string }[] };
    return images.map((i) => i.imageUrl ?? "").filter((u) => u.startsWith("https://") && u.length <= 1000).slice(0, 8);
  });
