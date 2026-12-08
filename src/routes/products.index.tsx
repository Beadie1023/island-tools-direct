import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { z } from "zod";
import { ProductBrowser } from "@/components/product-browser";
import { categoriesQuery, searchQuery } from "@/lib/queries";
import { pageMeta } from "@/lib/shop";

export const Route = createFileRoute("/products/")({
  validateSearch: z.object({
    q: z.string().optional(),
    cat: z.string().optional(),
    page: z.coerce.number().int().min(1).optional(),
  }),
  loaderDeps: ({ search }) => search,
  head: () =>
    pageMeta(
      "All Products — Screws & Tools, Nassau, Bahamas",
      "Search 3,600+ bolts, screws, nuts, fittings, sockets and tools at Screws & Tools in Nassau, Bahamas.",
      "/products",
    ),
  loader: ({ context, deps }) =>
    Promise.all([
      context.queryClient.ensureQueryData(searchQuery(deps)),
      context.queryClient.ensureQueryData(categoriesQuery),
    ]),
  errorComponent: () => <p className="text-lg">Products couldn't load. Please refresh or call us.</p>,
  notFoundComponent: () => <p className="text-lg">Products page not found.</p>,
  component: ProductsPage,
});

function ProductsPage() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const { data: cats } = useSuspenseQuery(categoriesQuery);
  return (
    <div className="space-y-4">
      <h1 className="text-5xl uppercase">Products</h1>
      <ProductBrowser search={search} categories={cats} onChange={(s) => navigate({ search: s, replace: true })} />
    </div>
  );
}
