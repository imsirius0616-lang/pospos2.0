import {
  pgTable,
  serial,
  varchar,
  bigint,
  json,
  timestamp,
  index,
} from "drizzle-orm/pg-core";

/** 账号：用户名 + scrypt 密码哈希 */
export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  username: varchar("username", { length: 64 }).notNull().unique(),
  passwordHash: varchar("passwordHash", { length: 255 }).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

/** 登录会话：随机 token，30 天有效 */
export const sessions = pgTable(
  "sessions",
  {
    id: serial("id").primaryKey(),
    token: varchar("token", { length: 64 }).notNull().unique(),
    userId: bigint("userId", { mode: "number" }).notNull(),
    expiresAt: timestamp("expiresAt").notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (table) => ({
    userIdx: index("sessions_user_idx").on(table.userId),
  }),
);

/** 每个账号一份完整的应用状态（JSON 快照） */
export const userStates = pgTable("user_states", {
  userId: bigint("userId", { mode: "number" }).primaryKey(),
  data: json("data").notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().notNull(),
});

export type User = typeof users.$inferSelect;
export type Session = typeof sessions.$inferSelect;
export type UserState = typeof userStates.$inferSelect;
