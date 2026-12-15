import "dotenv/config";

function optional(name: string): string {
  return process.env[name] ?? "";
}

export const env = {
  appId: optional("APP_ID"),
  appSecret: optional("APP_SECRET"),
  isProduction: process.env.NODE_ENV === "production",
  databaseUrl: optional("DATABASE_URL"),
  /** 平台数据库未注入时服务不崩溃，tRPC 走无库降级分支 */
  hasDatabase: Boolean(process.env.DATABASE_URL),
};
