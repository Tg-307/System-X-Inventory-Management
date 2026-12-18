import { Miniflare } from "miniflare";
import { readFileSync, readdirSync } from "node:fs";

export async function sandbox(built = false) {
  const mf = new Miniflare({
    ...(built
      ? {
          modulesRoot: "dist/server",
          modules: [
            "index.js",
            ...readdirSync("dist/server", { recursive: true }).filter(
              (p) => p !== "index.js" && p.endsWith(".js"),
            ),
          ].map((p) => ({ type: "ESModule", path: "dist/server/" + p })),
          compatibilityFlags: ["nodejs_compat"],
        }
      : {
          modules: true,
          script: "export default {fetch(){return new Response()}}",
        }),
    cf: false,
    host: "127.0.0.1",
    port: 0,
    compatibilityDate: "2026-05-15",
    d1Databases: ["DB"],
    verbose: false,
  });
  try {
    const db = await mf.getD1Database("DB");
    const sql = readFileSync("drizzle/0000_loud_nebula.sql", "utf8");
    await db.batch(
      sql.split("--> statement-breakpoint").map((s) => db.prepare(s.trim())),
    );
    return { db, url: await mf.ready, close: () => mf.dispose() };
  } catch (error) {
    await mf.dispose();
    throw error;
  }
}
