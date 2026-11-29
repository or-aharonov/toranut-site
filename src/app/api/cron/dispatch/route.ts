import { NextResponse } from "next/server";
import { dispatchPending } from "@/lib/notify";

export const dynamic = "force-dynamic";

/** Vercel Cron calls this with `Authorization: Bearer $CRON_SECRET`. It is also the retry path for failed sends. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  return NextResponse.json(await dispatchPending());
}
