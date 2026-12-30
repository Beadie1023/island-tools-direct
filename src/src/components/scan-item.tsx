import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { InventoryCategoryField } from "@/components/inventory-category-field";
import { saveProduct } from "@/lib/products.functions";
import { categoriesQuery } from "@/lib/queries";
import { lookupBarcode, searchPhotos, uploadPhoto } from "@/lib/scan.functions";
import type { Product } from "@/lib/shop";

const input = "min-h-12 w-full rounded-lg border-2 border-input bg-card px-3 text-lg";
const btn = "min-h-12 rounded-lg px-5 font-bold disabled:opacity-50";
const READER = "https://cdn.jsdelivr.net/npm/barcode-detector@3.0.5/ponyfill/+esm";

async function shrink(file: File) {
  const img = await createImageBitmap(file);
  const k = Math.min(1, 800 / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = img.width * k;
  c.height = img.height * k;
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.8).split(",")[1]!;
}

type Draft = { id: string | null; code: string; name: string; size: string; image: string; category: string; price: number | null; in_stock: boolean };

export function ScanItem({ pw, onSaved }: { pw: string; onSaved: () => void }) {
  const lookup = useServerFn(lookupBarcode);
  const upload = useServerFn(uploadPhoto);
  const save = useServerFn(saveProduct);
  const search = useServerFn(searchPhotos);
  const [choices, setChoices] = useState<string[]>([]);
  const categories = useQuery(categoriesQuery);
  const video = useRef<HTMLVideoElement>(null);
  const stop = useRef<() => void>(() => {});
  const [scanning, setScanning] = useState(false);
  const [code, setCode] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const fail = (e: unknown) => toast.error(e instanceof Error ? e.message : "Something went wrong");
  const end = () => { stop.current(); setScanning(false); };

  async function find(value: string) {
    setBusy(true);
    setDraft(null);
    setChoices([]);
    try {
      const r = await lookup({ data: { password: pw, code: value } });
      const p: Product | null = r.existing;
      setNote(r.note);
      setDraft({
        id: p?.id ?? null, code: value,
        name: p?.name ?? r.found.name, size: p?.size ?? r.found.size,
        image: p?.image_url ?? r.found.image, category: p?.category_name ?? "",
        price: p?.price ?? null, in_stock: p?.in_stock ?? true,
      });
    } catch (e) { fail(e); }
    setBusy(false);
  }

  async function scan() {
    setScanning(true);
    let live = true;
    let stream: MediaStream | undefined;
    stop.current = () => { live = false; stream?.getTracks().forEach((t) => t.stop()); };
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment", width: { ideal: 1920 }, height: { ideal: 1080 } },
      });
      if (!live) return stop.current();
      video.current!.srcObject = stream;
      await video.current!.play();
      const { BarcodeDetector } = await import(/* @vite-ignore */ READER);
      const detector = new BarcodeDetector({ formats: ["upc_a", "upc_e", "ean_13", "ean_8", "itf", "code_128", "code_39", "codabar", "qr_code"] });
      while (live) {
        const [hit] = await detector.detect(video.current!);
        if (hit) {
          end();
          setCode(hit.rawValue);
          void find(hit.rawValue);
          return;
        }
        await new Promise((r) => setTimeout(r, 150));
      }
    } catch {
      if (!live) return;
      end();
      toast.error("Scanner couldn't start. Type the barcode instead.");
    }
  }

  return (
    <section className="space-y-3 rounded-lg border bg-card p-5">
      <h2 className="text-2xl uppercase">Scan item</h2>
      <button type="button" onClick={scanning ? end : scan} className={`${btn} w-full bg-primary text-primary-foreground`}>
        {scanning ? "Stop camera" : "Scan barcode"}
      </button>
      <video ref={video} muted playsInline className={scanning ? "w-full rounded-lg" : "hidden"} />
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void find(code.trim()); }}>
        <input value={code} onChange={(e) => setCode(e.target.value)} maxLength={64} required aria-label="Barcode number" placeholder="Or type the barcode or item code" className={input} />
        <button disabled={busy} className={`${btn} bg-secondary`}>{busy ? "Working…" : "Look up"}</button>
      </form>
      {draft && (
        <form
          key={draft.code}
          className="grid gap-3 sm:grid-cols-2"
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const price = String(f.get("price")).trim();
            setBusy(true);
            try {
              await save({ data: { password: pw, id: draft.id, product: {
                name: String(f.get("name")), category: String(f.get("category")), size: String(f.get("size")),
                price: price ? Number(price) : null, in_stock: f.get("in_stock") === "on",
                barcode: draft.code, image_url: draft.image || null,
              } } });
              toast.success("Published");
              setDraft(null);
              setCode("");
              onSaved();
            } catch (err) { fail(err); }
            setBusy(false);
          }}
        >
          <p className="sm:col-span-2">{note}</p>
          {draft.image && <img src={draft.image} alt="Preview" className="max-h-56 object-contain sm:col-span-2" />}
          <button type="button" disabled={busy} className={`${btn} bg-secondary sm:col-span-2`} onClick={async (e) => {
            const f = new FormData(e.currentTarget.form!);
            setBusy(true);
            try {
              const found = await search({ data: { password: pw, q: `${f.get("name")} ${f.get("size")}`.trim() } });
              setChoices(found);
              if (!found.length) toast.error("No pictures found. Try a fuller name.");
            } catch (err) { fail(err); }
            setBusy(false);
          }}>Find photo by name</button>
          {choices.length > 0 && (
            <div className="grid grid-cols-2 gap-2 sm:col-span-2 sm:grid-cols-4">
              {choices.map((url) => (
                <button type="button" key={url} aria-pressed={draft.image === url} onClick={() => setDraft({ ...draft, image: url })}
                  className={`rounded-lg border-4 ${draft.image === url ? "border-primary" : "border-transparent"}`}>
                  <img src={url} alt="Photo choice" className="aspect-square w-full object-contain" onError={() => setChoices((c) => c.filter((u) => u !== url))} />
                </button>
              ))}
            </div>
          )}
          <label className="space-y-1 sm:col-span-2"><span>Take or choose your own photo</span>
            <input type="file" accept="image/*" capture="environment" className="block w-full" onChange={async (e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              setBusy(true);
              try {
                const { url } = await upload({ data: { password: pw, base64: await shrink(file) } });
                setDraft((d) => d && { ...d, image: url });
              } catch (err) { fail(err); }
              setBusy(false);
            }} />
          </label>
          <label className="space-y-1"><span>Name</span><input name="name" required maxLength={300} defaultValue={draft.name} className={input} /></label>
          <InventoryCategoryField categories={categories.data ?? []} initialCategory={draft.category} loading={categories.isPending} />
          <label className="space-y-1"><span>Size / spec</span><input name="size" maxLength={200} defaultValue={draft.size} className={input} /></label>
          <label className="space-y-1"><span>Price (BSD)</span><input name="price" type="number" step="0.01" min="0" defaultValue={draft.price ?? ""} className={input} /></label>
          <label className="flex min-h-12 items-center gap-3"><input name="in_stock" type="checkbox" defaultChecked={draft.in_stock} className="h-6 w-6" /> In stock</label>
          <button disabled={busy || categories.isPending} className={`${btn} bg-primary text-primary-foreground`}>Publish</button>
        </form>
      )}
    </section>
  );
}
