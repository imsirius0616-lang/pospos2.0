import { drizzle } from "drizzle-orm/vercel-postgres";
import { sql } from "@vercel/postgres";
import { env } from "../lib/env";
import * as schema from "@db/schema";
import * as relations from "@db/relations";

const fullSchema = { ...schema, ...relations };

let instance: ReturnType<typeof drizzle<typeof fullSchema>>;

export function getDb() {
  if (!env.hasDatabase) {
    throw new Error("DATABASE_URL 未配置，当前发布环境已走无库降级");
  }
  if (!instance) {
    instance = drizzle(sql, { schema: fullSchema });
  }
  return instance;
}
