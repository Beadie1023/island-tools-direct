import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { checkAdmin } from "./products.server";
import type { Product } from "./shop";

const pw = z.string().min(1).max(200);

export const lookupBarcode = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ password: pw, code: z.string().regex(/^\d{8,14}$/) }).parse(d))
  .handler(async ({ data }) => {
    checkAdmin(data.password);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: existing, error } = await supabaseAdmin.from("products")
      .select("id, slug, name, category, category_name, size, price, in_stock, image_url, barcode")
      .eq("barcode", data.code).limit(1).maybeSingle();
    if (error) throw new Error(error.message);
    const blank = { name: "", size: "", image: "" };
    if (existing) return { existing: existing as Product, found: blank, note: "Already on your site. Edit it below." };
    const res = await fetch(`https://api.upcitemdb.com/prod/trial/lookup?upc=${data.code}`);
    if (res.status === 429) return { existing: null, found: blank, note: "Lookup limit reached. Try later or type the details." };
    const item = res.ok ? ((await res.json()) as { items?: { title?: string; size?: string; images?: string[] }[] }).items?.[0] : undefined;
    if (!item) return { existing: null, found: blank, note: "No online match. Type the details and take a photo." };
    return {
      existing: null,
      found: { name: item.title ?? "", size: item.size ?? "", image: item.images?.find((u) => u.startsWith("https://")) ?? "" },
      note: "Found online. Check the name, size and picture before publishing.",
    };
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
