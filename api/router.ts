import { createRouter, publicQuery } from "./middleware";
import { authRouter } from "./authRouter";
import { stateRouter } from "./stateRouter";

export const appRouter = createRouter({
  ping: publicQuery.query(() => ({ ok: true, ts: Date.now() })),
  auth: authRouter,
  state: stateRouter,
});

export type AppRouter = typeof appRouter;
