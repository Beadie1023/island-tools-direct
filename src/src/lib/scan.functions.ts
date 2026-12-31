import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { checkAdmin } from "@/lib/products.server";
import type { Product } from "@/lib/shop";

const pw = z.string().min(1).max(200);

export const lookupBarcode = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ password: pw, code: z.string().trim().min(1).max(64) }).parse(d))
  .handler(async ({ data }) => {
    checkAdmin(data.password);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { barcodeVariants, resolveBarcode } = await import("@/lib/barcode.server");
    const { data: existing, error } = await supabaseAdmin.from("products")
      .select("id, slug, name, category, category_name, size, price, in_stock, image_url, barcode")
      .in("barcode", barcodeVariants(data.code)).limit(1).maybeSingle();
    if (error) throw new Error(error.message);
    return resolveBarcode(data.code, existing as Product | null, process.env["SERPER_API_KEY"]);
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
    const key = process.env["SERPER_API_KEY"]?.trim();
    if (!key) throw new Error("Add the SERPER_API_KEY secret first");
    const res = await fetch("https://google.serper.dev/images", {
      method: "POST",
      headers: { "X-API-KEY": key, "Content-Type": "application/json" },
      body: JSON.stringify({ q: data.q }),
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) {
      const { serperFailureNote } = await import("@/lib/barcode.server");
      throw new Error(await serperFailureNote(res));
    }
    const { images = [] } = (await res.json()) as { images?: { imageUrl?: string }[] };
    return images.map((i) => i.imageUrl ?? "").filter((u) => u.startsWith("https://") && u.length <= 1000).slice(0, 8);
  });
