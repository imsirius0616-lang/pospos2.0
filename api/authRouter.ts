import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { eq } from "drizzle-orm";
import { createRouter, publicQuery } from "./middleware";
import { getDb } from "./queries/connection";
import { users } from "@db/schema";
import {
  clearSessionCookieHeader,
  createSession,
  destroySession,
  getSessionUser,
  hashPassword,
  readSessionToken,
  sessionCookieHeader,
  verifyPassword,
} from "./authUtils";
import { env } from "./lib/env";

const FALLBACK_USER = { id: 0, username: "" };

const credentialsInput = z.object({
  username: z
    .string()
    .trim()
    .min(2, "账号名至少 2 个字符")
    .max(32, "账号名最多 32 个字符")
    .regex(/^[\w一-龥-]+$/, "账号名只能包含中英文、数字、下划线和短横线"),
  password: z.string().min(4, "密码至少 4 位").max(64, "密码最多 64 位"),
});

export const authRouter = createRouter({
  /** 当前登录用户；未登录返回 null。无数据库的发布环境返回静默访客，保证页面可用。 */
  me: publicQuery.query(async ({ ctx }) => {
    if (!env.hasDatabase) return FALLBACK_USER;
    const user = await getSessionUser(ctx.req);
    return user ? { id: user.id, username: user.username } : null;
  }),

  /** 注册并直接登录 */
  register: publicQuery.input(credentialsInput).mutation(async ({ ctx, input }) => {
    if (!env.hasDatabase) {
      throw new TRPCError({ code: "BAD_REQUEST", message: "当前环境未配置数据库" });
    }
    const db = getDb();
    const existing = await db.query.users.findFirst({
      where: eq(users.username, input.username),
    });
    if (existing) {
      throw new TRPCError({ code: "CONFLICT", message: "这个账号名已经被注册了" });
    }
    const [{ id }] = await db
      .insert(users)
      .values({ username: input.username, passwordHash: hashPassword(input.password) })
      .$returningId();
    const { token, maxAge } = await createSession(id);
    ctx.resHeaders.append("Set-Cookie", sessionCookieHeader(token, maxAge));
    return { id, username: input.username };
  }),

  /** 登录 */
  login: publicQuery.input(credentialsInput).mutation(async ({ ctx, input }) => {
    if (!env.hasDatabase) {
      throw new TRPCError({ code: "BAD_REQUEST", message: "当前环境未配置数据库" });
    }
    const db = getDb();
    const user = await db.query.users.findFirst({
      where: eq(users.username, input.username),
    });
    if (!user || !verifyPassword(input.password, user.passwordHash)) {
      throw new TRPCError({ code: "UNAUTHORIZED", message: "账号名或密码不正确" });
    }
    const { token, maxAge } = await createSession(user.id);
    ctx.resHeaders.append("Set-Cookie", sessionCookieHeader(token, maxAge));
    return { id: user.id, username: user.username };
  }),

  /** 退出登录 */
  logout: publicQuery.mutation(async ({ ctx }) => {
    ctx.resHeaders.append("Set-Cookie", clearSessionCookieHeader());
    if (!env.hasDatabase) return { ok: true };
    const token = readSessionToken(ctx.req);
    if (token) await destroySession(token);
    return { ok: true };
  }),
});
