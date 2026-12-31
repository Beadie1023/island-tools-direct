import { afterEach, describe, expect, it, vi } from "vitest";
import { barcodeVariants, resolveBarcode } from "@/lib/barcode.server";
import type { Product } from "@/lib/shop";

afterEach(() => vi.unstubAllGlobals());
const code = "0853572007218";
const product: Product = { id: "saved", slug: "bolt", name: "Bolt", category: "bolts", category_name: "Bolts", size: "", price: null, in_stock: false, barcode: code, image_url: null };

describe("barcode lookup", () => {
  it("returns saved items even without photos, without spending online lookups", async () => {
    const fetcher = vi.fn(); vi.stubGlobal("fetch", fetcher);
    const result = await resolveBarcode(code, product, "test-key");
    expect(result.existing).toEqual(product);
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("matches the same UPC with different leading zeros", () => {
    expect(barcodeVariants(code)).toContain("853572007218");
    expect(barcodeVariants("853572007218")).toContain(code);
  });
  it("falls back to Serper when the barcode provider reaches its limit", async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(new Response("", { status: 429 }))
      .mockResolvedValueOnce(Response.json({ organic: [{ title: "Hardware part", snippet: `UPC ${code}` }] }));
    vi.stubGlobal("fetch", fetcher);
    const result = await resolveBarcode(code, null, "test-key");
    expect(result.found.name).toBe("Hardware part");
    expect(result.note).toContain("Possible match");
    expect(fetcher.mock.calls[1]?.[0]).toBe("https://google.serper.dev/search");
  });
  it("rejects backup results which do not contain the barcode", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(new Response("", { status: 429 }))
      .mockResolvedValueOnce(Response.json({ organic: [{ title: "Unrelated part", snippet: "12345678" }] })));
    const result = await resolveBarcode(code, null, "test-key");
    expect(result.found.name).toBe("");
    expect(result.note).toContain("still enter the details");
  });
  it("keeps manual entry available when both services fail", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("Unavailable")));
    const result = await resolveBarcode(code, null, "test-key");
    expect(result.existing).toBeNull();
    expect(result.found.name).toBe("");
    expect(result.note).toContain("Enter the details");
  });
  it("does not search external services for store labels", async () => {
    const fetcher = vi.fn(); vi.stubGlobal("fetch", fetcher);
    await resolveBarcode("STORE-123", null, "test-key");
    expect(fetcher).not.toHaveBeenCalled();
  });
});