import { createServiceClient } from "@/lib/supabase/service";
import { renderNotification } from "@/domain/notifications";
import { DICTS } from "@/lib/i18n/dicts";
import { makeTranslator } from "@/lib/i18n/translate";

export type NewNotification = {
  orgId: string;
  doctorId: string;
  kind: "shift_assigned" | "schedule_updated" | "pto_approved";
  dedupeKey: string;
  payload: Record<string, unknown>;
};

/** Queues notifications. Idempotent (unique org_id + dedupe_key). Never throws: a mail problem must not block scheduling. */
export async function enqueue(items: NewNotification[]): Promise<void> {
  if (items.length === 0) return;
  const db = createServiceClient();
  if (!db) return;
  try {
    await db.from("notifications").upsert(
      items.map((i) => ({ org_id: i.orgId, doctor_id: i.doctorId, kind: i.kind, dedupe_key: i.dedupeKey, payload: i.payload })),
      { onConflict: "org_id,dedupe_key", ignoreDuplicates: true },
    );
  } catch {
    /* best effort */
  }
}

const MAX_ATTEMPTS = 5;

/** Sends queued notifications through Resend. Without RESEND_API_KEY nothing is touched, so the queue simply waits. */
export async function dispatchPending(limit = 50): Promise<{ sent: number; failed: number; skipped?: string }> {
  const key = process.env.RESEND_API_KEY;
  const db = createServiceClient();
  if (!db) return { sent: 0, failed: 0, skipped: "no service role key" };
  if (!key) return { sent: 0, failed: 0, skipped: "no RESEND_API_KEY" };

  const from = process.env.MAIL_FROM ?? "Toranut <no-reply@toranut.co.il>";
  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "https://toranut.co.il";

  const { data: rows } = await db
    .from("notifications")
    .select("id, org_id, doctor_id, kind, payload, attempts")
    .eq("status", "queued")
    .lt("attempts", MAX_ATTEMPTS)
    .order("created_at")
    .limit(limit);
  const queue = (rows ?? []) as { id: string; org_id: string; doctor_id: string | null; kind: string; payload: Record<string, string[] | string>; attempts: number }[];
  if (queue.length === 0) return { sent: 0, failed: 0 };

  const ids = [...new Set(queue.map((q) => q.doctor_id).filter((x): x is string => !!x))];
  const { data: docs } = await db.from("doctors").select("id, email, active").in("id", ids);
  const emailBy = new Map(((docs ?? []) as { id: string; email: string; active: boolean }[]).map((d) => [d.id, d]));

  let sent = 0;
  let failed = 0;
  for (const n of queue) {
    const doc = n.doctor_id ? emailBy.get(n.doctor_id) : undefined;
    if (!doc || !doc.active) {
      await db.from("notifications").update({ status: "failed", error: "recipient missing or inactive", attempts: n.attempts + 1 }).eq("id", n.id);
      failed++;
      continue;
    }
    // Doctors are in Israel: mail goes out in Hebrew. Month names arrive as English ("January 2027").
    const tHe = makeTranslator("he", DICTS.he);
    const p = n.payload as { monthLabel?: string };
    const payload = p.monthLabel ? { ...n.payload, monthLabel: p.monthLabel.replace(/^[A-Za-z]+/, (m) => tHe(m)) } : n.payload;
    const msg = renderNotification(n.kind, payload as never, appUrl, "he");
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "Idempotency-Key": n.id },
        body: JSON.stringify({ from, to: [doc.email], subject: msg.subject, text: msg.text }),
        signal: AbortSignal.timeout(10_000),
      });
      if (res.ok) {
        await db.from("notifications").update({ status: "sent", sent_at: new Date().toISOString(), attempts: n.attempts + 1, error: null }).eq("id", n.id);
        sent++;
      } else {
        const body = (await res.text()).slice(0, 300);
        const attempts = n.attempts + 1;
        await db.from("notifications").update({ attempts, error: `${res.status} ${body}`, status: attempts >= MAX_ATTEMPTS ? "failed" : "queued" }).eq("id", n.id);
        failed++;
      }
    } catch (e) {
      const attempts = n.attempts + 1;
      await db.from("notifications").update({ attempts, error: String(e).slice(0, 300), status: attempts >= MAX_ATTEMPTS ? "failed" : "queued" }).eq("id", n.id);
      failed++;
    }
  }
  return { sent, failed };
}
