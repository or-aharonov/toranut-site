// Liveness probe for uptime monitoring. A database check is added in segment 2.
export const dynamic = "force-dynamic";

export function GET() {
  return Response.json({ status: "ok", time: new Date().toISOString() });
}
