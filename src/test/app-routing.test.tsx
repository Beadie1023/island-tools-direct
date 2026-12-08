import { QueryClient } from "@tanstack/react-query";
import { createRouter, rootRouteId } from "@tanstack/react-router";
import { describe, expect, it } from "vitest";

import { routeTree } from "@/routeTree.gen";
import { getRouter } from "@/router";

// Match routes without running loaders or rendering: loaders may need a server or
// network the test run lacks, and jsdom never loads the stylesheets React waits on.
describe("App routing", () => {
  it("restores catalogue data before the first browser render", async () => {
    const router = getRouter();
    const hydrate = router.options.hydrate;
    if (!hydrate) throw new Error("Missing query hydration");
    await hydrate({ queryClient: JSON.stringify({ mutations: [], queries: [{
      queryKey: ["categories"],
      queryHash: '["categories"]',
      state: {
        data: [{ slug: "bolts", name: "Bolts", product_count: 297 }],
        dataUpdateCount: 1, dataUpdatedAt: 1, error: null,
        errorUpdateCount: 0, errorUpdatedAt: 0, fetchFailureCount: 0,
        fetchFailureReason: null, fetchMeta: null, isInvalidated: false,
        status: "success", fetchStatus: "idle",
      },
    }] }) });
    expect(router.options.context?.queryClient.getQueryData(["categories"])).toEqual([
      { slug: "bolts", name: "Bolts", product_count: 297 },
    ]);
  });

  it("matches a page for / instead of falling back to not found", () => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });

    const matches = router.matchRoutes("/");

    expect(matches.at(-1)?.routeId).not.toBe(rootRouteId);
  });
});
