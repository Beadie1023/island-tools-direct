<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

## Project rules
- Product data lives in the backend `products` table; categories come from the `categories` view (derived from products) so a CSV upload is the single source of truth.
- Public reads go through server functions in `src/lib/products.functions.ts` using a publishable-key client; owner writes check the `ADMIN_PASSWORD` secret server-side before using the admin client.
- Admin CSV/Excel upload replaces the entire product list; slugs are made unique with `assignSlugs` (name, name-2, …).
- Product search and paging are done server-side (48 per page) to keep pages fast with thousands of items.
- The chat helper calls the AI gateway from a server function and links its suggestions to real catalogue products.
- Serialize awaited loader query caches through Router's dehydrate/hydrate hooks with the existing root provider so data is restored before the first client render, preventing duplicate reads and hydration errors.
- Public settings reads must allow only the catalogue update timestamp; other setting keys stay private to prevent future settings from being exposed.
- Inventory category selection reuses the catalogue categories query and submits display names through the existing product save flow; new categories are derived from saved products, not a separate category write.
