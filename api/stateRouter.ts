import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { eq } from "drizzle-orm";
import { createRouter, publicQuery } from "./middleware";
import { getDb } from "./queries/connection";
import { userStates } from "@db/schema";
import { getSessionUser } from "./authUtils";
import { env } from "./lib/env";
import type { TrpcContext } from "./context";

/** 要求登录，返回用户 id；未登录抛 UNAUTHORIZED。无库降级返回访客 id 0。 */
async function requireUserId(ctx: TrpcContext): Promise<number> {
  if (!env.hasDatabase) return 0;
  const user = await getSessionUser(ctx.req);
  if (!user) throw new TRPCError({ code: "UNAUTHORIZED", message: "请先登录" });
  return user.id;
}

export const stateRouter = createRouter({
  /** 读取当前账号的云端状态；从未同步过返回 null */
  get: publicQuery.query(async ({ ctx }) => {
    const userId = await requireUserId(ctx);
    if (!env.hasDatabase) return null;
    const row = await getDb().query.userStates.findFirst({
      where: eq(userStates.userId, userId),
    });
    return row ? (row.data as Record<string, unknown>) : null;
  }),

  /** 覆盖式保存当前账号的完整状态快照 */
  save: publicQuery
    .input(z.object({ data: z.record(z.string(), z.unknown()) }))
    .mutation(async ({ ctx, input }) => {
      const userId = await requireUserId(ctx);
      if (!env.hasDatabase) return { ok: true };
      await getDb()
        .insert(userStates)
        .values({ userId, data: input.data, updatedAt: new Date() })
        .onDuplicateKeyUpdate({ set: { data: input.data, updatedAt: new Date() } });
      return { ok: true };
    }),
});
