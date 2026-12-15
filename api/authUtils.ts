import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { eq, and, gt } from "drizzle-orm";
import { getDb } from "./queries/connection";
import { env } from "./lib/env";
import { sessions, users, type User } from "@db/schema";

export const SESSION_COOKIE = "checkin_session";
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 天

/* ---------- password hashing (scrypt) ---------- */

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 32).toString("hex");
  return `s1:${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [tag, salt, hash] = stored.split(":");
  if (tag !== "s1" || !salt || !hash) return false;
  const candidate = scryptSync(password, salt, 32);
  const expected = Buffer.from(hash, "hex");
  return candidate.length === expected.length && timingSafeEqual(candidate, expected);
}

/* ---------- cookies ---------- */

function parseCookies(req: Request): Record<string, string> {
  const header = req.headers.get("cookie") ?? "";
  const out: Record<string, string> = {};
  for (const part of header.split(";")) {
    const i = part.indexOf("=");
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

export function readSessionToken(req: Request): string | null {
  return parseCookies(req)[SESSION_COOKIE] ?? null;
}

export function sessionCookieHeader(token: string, maxAgeSeconds: number): string {
  return `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSeconds}`;
}

export function clearSessionCookieHeader(): string {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}

/* ---------- session lifecycle ---------- */

export async function createSession(userId: number): Promise<{ token: string; maxAge: number }> {
  const token = randomBytes(32).toString("base64url");
  await getDb()
    .insert(sessions)
    .values({ token, userId, expiresAt: new Date(Date.now() + SESSION_TTL_MS) });
  return { token, maxAge: SESSION_TTL_MS / 1000 };
}

export async function destroySession(token: string): Promise<void> {
  await getDb().delete(sessions).where(eq(sessions.token, token));
}

/** 从请求 cookie 解析出当前登录用户；未登录 / 会话过期返回 null */
export async function getSessionUser(req: Request): Promise<User | null> {
  if (!env.hasDatabase) return null;
  const token = readSessionToken(req);
  if (!token) return null;
  const db = getDb();
  const session = await db.query.sessions.findFirst({
    where: and(eq(sessions.token, token), gt(sessions.expiresAt, new Date())),
  });
  if (!session) return null;
  const user = await db.query.users.findFirst({ where: eq(users.id, session.userId) });
  return user ?? null;
}
