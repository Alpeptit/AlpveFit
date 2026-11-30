// v33: öğün / supplement saat hatırlatması işi (dakikada bir). Son 4 dakikalık penceredeki saatler için gönderim kaydı atomik
// yazılır (aynı gün aynı saat için bir kez); kaydı yazılan üyeye içeriksiz itme gider, metin /api/push/latest'ten okunur.
import { pool } from "../db/pool.js";
import { pushUser } from "../utils/webpush.js";
import { reminderWindow } from "../utils/reminderRules.js";

export async function runPlanReminders(now = new Date()) {
  const w = reminderWindow(now);
  const { rows } = await pool.query(
    `INSERT INTO plan_reminder_sends (member_id, day, slot, label, url)
     SELECT r.member_id, $1::date, t->>'slot', t->>'label', t->>'url'
       FROM plan_reminders r CROSS JOIN LATERAL jsonb_array_elements(r.times) t JOIN users u ON u.id = r.member_id
      WHERE r.enabled AND u.locked_at IS NULL AND (t->>'time') >= $2::text AND (t->>'time') <= $3::text
        AND EXISTS (SELECT 1 FROM push_subscriptions s WHERE s.user_id = r.member_id)
     ON CONFLICT DO NOTHING RETURNING member_id`, [w.day, w.from, w.to]);
  const ids = [...new Set(rows.map((r) => r.member_id))];
  for (const id of ids) await pushUser(id, { force: true }).catch(() => {});
  return ids.length;
}
export async function cleanupPlanReminderSends() {
  await pool.query(`DELETE FROM plan_reminder_sends WHERE sent_at < now() - interval '3 days'`);
}

let timer = null;
export function startPlanReminderJob() {
  if (timer) return;
  let n = 0;
  timer = setInterval(() => {
    runPlanReminders().catch((e) => console.error("[plan-reminder]", e.message));
    if (++n % 60 === 0) cleanupPlanReminderSends().catch(() => {});
  }, 60 * 1000);
  timer.unref?.();
}
