import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";
import { installOfflineFetch } from "@/lib/offline/net";

export const getRouter = () => {
  // Browser only: save accounts on the phone and queue entries made without internet.
  if (typeof window !== "undefined") installOfflineFetch();

  const queryClient = new QueryClient({
    defaultOptions: {
      // Our offline layer answers from the phone's saved copy, so let queries run without internet.
      queries: { networkMode: "always", retry: 1 },
      mutations: { networkMode: "always" },
    },
  });

  const router = createRouter({
    routeTree,
    context: { queryClient },
    scrollRestoration: true,
    defaultPreloadStaleTime: 0,
  });

  return router;
};
