import { db } from "@/server/db/client";
import { checkDeployConfig } from "@/server/deploy-config";

export const dynamic = "force-dynamic";

/**
 * Uptime check for the host or a monitor: 200 when the app can reach its
 * database and has the settings it needs, 503 otherwise. Never shows data
 * or setting values.
 */
export async function GET() {
  const started = Date.now();
  let database: "ok" | "unreachable" = "ok";
  let migrations: number | null = null;
  try {
    const rows = await db.$queryRaw<{ n: bigint }[]>`SELECT count(*) AS n FROM "_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL`;
    migrations = Number(rows[0]?.n ?? 0);
  } catch {
    database = "unreachable";
  }
  const config = checkDeployConfig();
  const healthy = database === "ok" && !config.some((c) => c.severity === "error");
  return Response.json(
    {
      status: healthy ? "ok" : "degraded",
      database,
      databaseMs: Date.now() - started,
      migrationsApplied: migrations,
      config: config.map(({ setting, severity }) => ({ setting, severity })),
      version: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? null,
    },
    { status: healthy ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}
