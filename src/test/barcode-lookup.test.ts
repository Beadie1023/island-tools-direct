import { afterEach, describe, expect, it, vi } from "vitest";
import { barcodeVariants, resolveBarcode, serperFailureNote } from "@/lib/barcode.server";
import type { Product } from "@/lib/shop";

afterEach(() => vi.unstubAllGlobals());
const code = "0853572007218";
const product: Product = { id: "saved", slug: "bolt", name: "Bolt", category: "bolts", category_name: "Bolts", size: "", price: null, in_stock: false, barcode: code, image_url: null };

describe("barcode lookup", () => {
  it("returns saved items without spending online lookups", async () => {
    const fetcher = vi.fn(); vi.stubGlobal("fetch", fetcher);
    expect((await resolveBarcode(code, product, "test-key")).existing).toEqual(product);
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("matches the same UPC with different leading zeros", () => {
    expect(barcodeVariants(code)).toContain("853572007218");
    expect(barcodeVariants("853572007218")).toContain(code);
  });
  it("uses only Serper directly and trims the configured key", async () => {
    const fetcher = vi.fn().mockResolvedValue(Response.json({ organic: [{ title: "Hardware part", snippet: `UPC ${code}` }] }));
    vi.stubGlobal("fetch", fetcher);
    const result = await resolveBarcode(code, null, " test-key \n");
    expect(result.found.name).toBe("Hardware part");
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher).toHaveBeenCalledWith("https://google.serper.dev/search", expect.objectContaining({ headers: { "X-API-KEY": "test-key", "Content-Type": "application/json" } }));
  });
  it("reports no match rather than a limit for unrelated results", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ organic: [{ title: "Unrelated part", snippet: "12345678" }] })));
    const result = await resolveBarcode(code, null, "test-key");
    expect(result.found.name).toBe("");
    expect(result.note).toContain("no matching barcode");
    expect(result.note).not.toContain("limit");
  });
  it.each([401, 403])("reports a rejected key for HTTP %s", async (status) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ message: "Unauthorized." }, { status })));
    expect((await resolveBarcode(code, null, "test-key")).note).toContain("rejected the API key");
  });
  it("reports exhausted credits separately from a rejected key", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ message: "Not enough credits" }, { status: 400 })));
    expect((await resolveBarcode(code, null, "test-key")).note).toContain("no searches remaining");
  });
  it("reports temporary rate limits without claiming credits are exhausted", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("", { status: 429 })));
    expect((await resolveBarcode(code, null, "test-key")).note).toContain("searches too quickly");
  });
  it("reports missing configuration without sending a request", async () => {
    const fetcher = vi.fn(); vi.stubGlobal("fetch", fetcher);
    expect((await resolveBarcode(code, null, " ")).note).toContain("not configured");
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("keeps manual entry available when Serper cannot be reached", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("Unavailable")));
    const result = await resolveBarcode(code, null, "test-key");
    expect(result.found.name).toBe("");
    expect(result.note).toContain("could not be reached");
    expect(result.note).toContain("still enter the details");
  });
  it("does not search external services for store labels", async () => {
    const fetcher = vi.fn(); vi.stubGlobal("fetch", fetcher);
    await resolveBarcode("STORE-123", null, "test-key");
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("does not expose raw upstream errors", async () => {
    expect(await serperFailureNote(Response.json({ message: "private provider details" }, { status: 500 }))).toBe("Serper could not complete the search. Please try again shortly.");
  });
});
