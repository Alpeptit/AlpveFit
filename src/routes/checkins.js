// v31: haftalık kontrol formu (üye tarafı). Yalnız koçluk üyeleri (en az bir plan bölümü açık) doldurabilir.
// Hafta Pazartesi başlar (Türkiye saati). Koç yanıt verene kadar form düzenlenebilir; yanıt verilince kilitlenir.
import express from "express";
import { withAsyncErrors } from "../utils/asyncRoutes.js";
import { pool } from "../db/pool.js";
import { requireAuth } from "../middleware/auth.js";
import { checkHourlyActionLimit } from "../utils/rateLimit.js";
import { CHECKIN_SLA_H } from "../utils/checkinRules.js";
import { coachingState } from "../services/coachingState.js";

export const checkinsRouter = withAsyncErrors(express.Router());

export const WEEK_SQL = `date_trunc('week', now() AT TIME ZONE 'Europe/Istanbul')::date`;
export const CHECKIN_COLS = `id, to_char(week_start, 'YYYY-MM-DD') AS week_start, weight_kg::float AS weight_kg, adherence_nutrition, adherence_training,
  sleep_hours::float AS sleep_hours, energy, hunger, stress, note, created_at, updated_at, reviewed_at, coach_reply`;
const SCALES = ["adherence_nutrition", "adherence_training", "energy", "hunger", "stress"];
const BODY_KEYS = { adherence_nutrition: "adherenceNutrition", adherence_training: "adherenceTraining", energy: "energy", hunger: "hunger", stress: "stress" };

const clean = (v, max) => (typeof v === "string" ? v.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim().slice(0, max) : "");

/** Gövdeyi doğrular: { values } | { error } */
export function checkinIn(b) {
  b = b || {};
  const v = {};
  for (const col of SCALES) {
    const n = Number(b[BODY_KEYS[col]]);
    if (!Number.isInteger(n) || n < 1 || n > 5) return { error: "Lütfen tüm soruları 1 ile 5 arasında puanlayın." };
    v[col] = n;
  }
  const sl = Number(b.sleepHours);
  if (!Number.isFinite(sl) || sl < 0 || sl > 16) return { error: "Ortalama uyku süresi 0–16 saat arasında olmalıdır." };
  v.sleep_hours = Math.round(sl * 2) / 2;
  if (b.weightKg === "" || b.weightKg === null || b.weightKg === undefined) v.weight_kg = null;
  else {
    const w = Number(b.weightKg);
    if (!Number.isFinite(w) || w < 30 || w > 300) return { error: "Kilo 30–300 kg arasında olmalıdır." };
    v.weight_kg = Math.round(w * 10) / 10;
  }
  v.note = clean(b.note, 1000) || null;
  return { values: v };
}

checkinsRouter.get("/checkins", requireAuth, async (req, res) => {
  const uid = req.user.sub;
  res.setHeader("Cache-Control", "no-store");
  const st = await coachingState(uid);
  if (!st.hasAccess) return res.status(403).json({ error: "Haftalık kontrol formu koçluk üyelerine açıktır.", code: "no_access" });
  const [wk, rows] = await Promise.all([
    pool.query(`SELECT to_char(${WEEK_SQL}, 'YYYY-MM-DD') AS w`),
    pool.query(`SELECT ${CHECKIN_COLS} FROM checkins WHERE member_id = $1 ORDER BY week_start DESC LIMIT 12`, [uid]),
  ]);
  const week = wk.rows[0].w, cur = rows.rows.find((r) => r.week_start === week) || null;
  // dönemi biten üye geçmiş formlarını görür, yenisini gönderemez (v33)
  res.json({ weekStart: week, current: cur, editable: st.active && (!cur || !cur.reviewed_at), ended: !st.active, endsAt: st.endsAt,
    history: rows.rows.filter((r) => r.week_start !== week), slaHours: CHECKIN_SLA_H });
});

checkinsRouter.put("/checkins/current", requireAuth, async (req, res) => {
  const uid = req.user.sub;
  const st = await coachingState(uid);
  if (!st.hasAccess) return res.status(403).json({ error: "Haftalık kontrol formu koçluk üyelerine açıktır.", code: "no_access" });
  if (!st.active) return res.status(403).json({ error: "Koçluk döneminiz sona erdi; haftalık kontrol formu dönem yenilenince yeniden açılır.", code: "coaching_ended" });
  if (!(await checkHourlyActionLimit(`checkin:${uid}`, "checkin_save", 30))) return res.status(429).json({ error: "Çok sık kaydettiniz. Lütfen biraz sonra tekrar deneyin." });
  const r = checkinIn(req.body);
  if (r.error) return res.status(400).json({ error: r.error });
  const v = r.values;
  const { rows } = await pool.query(
    `INSERT INTO checkins (member_id, week_start, weight_kg, adherence_nutrition, adherence_training, sleep_hours, energy, hunger, stress, note)
     VALUES ($1, ${WEEK_SQL}, $2, $3, $4, $5, $6, $7, $8, $9)
     ON CONFLICT (member_id, week_start) DO UPDATE SET weight_kg = $2, adherence_nutrition = $3, adherence_training = $4, sleep_hours = $5,
       energy = $6, hunger = $7, stress = $8, note = $9, updated_at = now()
       WHERE checkins.reviewed_at IS NULL
     RETURNING ${CHECKIN_COLS}, (xmax = 0) AS created`,
    [uid, v.weight_kg, v.adherence_nutrition, v.adherence_training, v.sleep_hours, v.energy, v.hunger, v.stress, v.note]);
  if (!rows[0]) return res.status(409).json({ error: "Koçunuz bu haftanın formunu inceledi; artık değiştirilemez.", code: "reviewed" });
  const { created, ...row } = rows[0];
  res.status(created ? 201 : 200).json(row);
});
