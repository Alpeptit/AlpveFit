// Uzman ve yönetici paneli API'si (/api/admin/*). Rota katmanına girmeden önce hideAdminApi panel rolü olmayanlara genel 404 döner.
// Tüm uçlarda: requireAuth → requirePanel (rol VERİTABANINDAN, Authenticator ZORUNLU) → kapsam denetimi.
//   • Uzman (coach): yalnız KENDİSİNE atanmış üyeler ve yalnız yetkili olduğu plan türleri.
//   • Yönetici (admin): tüm üyeler ve türler; ayrıca kullanıcı rolü, uzman–üye ataması ve erişim izni yönetimi.
// Plan İÇERİĞİNİ yalnız bu uçlardan insanlar girer; sistem hiçbir plan/farmakoloji/takviye içeriği üretmez.
import express from "express";
import { withAsyncErrors } from "../utils/asyncRoutes.js";
import { pool } from "../db/pool.js";
import { requireAuth, requirePanel, requireAdmin } from "../middleware/auth.js";
import { analyticsSummary } from "./analytics.js";
import { PLAN_KINDS, KIND_LABELS, isPlanKind, canAuthorKind, normalizeKinds, FORBIDDEN } from "../utils/permissions.js";
import { isNonEmptyString } from "../utils/validate.js";
import { logAudit } from "../utils/auditLog.js";
import { sendMail } from "../utils/mailer.js";
import { planPublishedMail, ticketReplyMail, mailLang } from "../utils/emailTemplates.js";
import { markOrderPaid } from "../services/orderFulfilment.js";
import { openDeliveries } from "../services/deliveryReminder.js";
import { PROFILE_COLS } from "./profile.js";
import { FILE_COLS, sendAttachment, withAttachments, checkTicketAttachments, linkAttachments } from "./uploads.js";
import { forumLevel, LEVELS } from "../utils/forumLevels.js";
import { verifyTotpOnce } from "../utils/totpOnce.js";
import { estimateEnergy } from "../utils/energy.js";
import { CHECKIN_SLA_H } from "../utils/checkinRules.js";
import { LOG_COLS } from "../utils/workout.js";
import { attentionList, memberTimeline } from "../services/coachInsights.js";
import { isIsoDate } from "../utils/date.js";
import { checkBan, recordFailure, clearFailures, sendLocked } from "../utils/rateLimit.js";
import { validatePlanData, planDataHasContent } from "../utils/planData.js";
import { notePlanChange } from "../utils/planNotify.js";
import { syncLevel } from "../utils/levelSync.js";
import { allowedExercises, memberLogs } from "./progress.js";
import { sharedTrend } from "./journal.js";
import { catalog as planCatalog } from "../utils/planCatalog.js";
import { emit } from "../utils/live.js";
import { dropGrantAccess } from "../services/coachingGrants.js";

export const adminRouter = withAsyncErrors(express.Router());
const ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_RE = { test: isIsoDate };   // v42: takvimde var olan tarih (yalnız biçim değil; "2026-02-30" 500 veriyordu)
const TITLE_MAX = 140, BODY_MAX = 20000;
// Plan metni DÜZ METİNDİR: arayüz yalnız textContent ile yazar ve e-postaya hiç konmaz; bu yüzden HTML kaçışlanıp bozulmaz ("&", "<" olduğu gibi kalır).
// Yalnız denetim karakterleri (NUL vb.) atılır, satır sonları normalleştirilir.
const cleanText = (s) => String(s).replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim();
const ip = (req) => String(req.ip || "").slice(0, 64);
const bad = (res, msg, code) => res.status(400).json({ error: msg, ...(code ? { code } : {}) });

adminRouter.use(requireAuth, requirePanel);

/** Uzmanın bu üyeyle ilgilenme yetkisi var mı? Yönetici: her üye. Uzman: yalnız atanmış üye. */
async function canAccessMember(req, memberId) {
  if (req.adminRole === "admin") {
    const { rows } = await pool.query(`SELECT 1 FROM users WHERE id = $1 AND role = 'user'`, [memberId]);
    return rows.length > 0;
  }
  const { rows } = await pool.query(`SELECT 1 FROM coach_clients WHERE coach_id = $1 AND member_id = $2`, [req.user.sub, memberId]);
  return rows.length > 0;
}

function validatePlanFields(b, { partial = false } = {}) {
  const out = {};
  if (!partial || b.title !== undefined) {
    if (!isNonEmptyString(b.title, TITLE_MAX)) return { error: `Plan başlığı gerekli (en fazla ${TITLE_MAX} karakter).` };
    out.title = cleanText(b.title);
  }
  if (!partial || b.body !== undefined) {
    const body = typeof b.body === "string" ? b.body : "";
    if (body.length > BODY_MAX) return { error: `Plan içeriği en fazla ${BODY_MAX} karakter olabilir.` };
    out.body = cleanText(body);
  }
  for (const [k, col] of [["startsOn", "starts_on"], ["endsOn", "ends_on"]]) {
    if (b[k] === undefined && partial) continue;
    if (b[k] === null || b[k] === "" || b[k] === undefined) { out[col] = null; continue; }
    if (typeof b[k] !== "string" || !DATE_RE.test(b[k]) || Number.isNaN(Date.parse(b[k]))) return { error: "Tarih biçimi YYYY-AA-GG olmalı." };
    out[col] = b[k];
  }
  if (out.starts_on && out.ends_on && out.ends_on < out.starts_on) return { error: "Bitiş tarihi başlangıç tarihinden önce olamaz." };
  return { out };
}

// ---------- panel bilgisi ----------
adminRouter.get("/plan-catalog", (req, res) => { res.setHeader("Cache-Control", "private, max-age=300"); res.json(planCatalog()); });
adminRouter.get("/me", async (req, res) => {
  res.json({ id: req.user.sub, role: req.adminRole, name: req.panelName, kinds: req.adminRole === "admin" ? PLAN_KINDS : req.panelKinds, kindLabels: KIND_LABELS });
});

// ---------- üyeler ----------
adminRouter.get("/clients", async (req, res) => {
  const admin = req.adminRole === "admin";
  const { rows } = await pool.query(
    admin
      ? `SELECT u.id, u.full_name, u.user_code, u.email_verified_at IS NOT NULL AS verified,
                (SELECT coalesce(json_agg(kind ORDER BY kind), '[]') FROM member_access a WHERE a.member_id = u.id) AS access,
                (SELECT row_to_json(o) FROM (SELECT package_key, weeks, pharmacology, paid_at, plans_due_at FROM orders WHERE user_id = u.id AND status = 'paid' ORDER BY paid_at DESC LIMIT 1) o) AS package,
                (SELECT coalesce(json_agg(json_build_object('coachId', c.coach_id, 'coachName', cu.full_name, 'delivery', c.delivery)), '[]')
                   FROM coach_clients c JOIN users cu ON cu.id = c.coach_id WHERE c.member_id = u.id) AS coaches
           FROM users u WHERE u.role = 'user' AND ($1::text = '' OR u.id::text = $1) ORDER BY u.created_at DESC LIMIT 500`
      : `SELECT u.id, u.full_name, u.user_code, u.email_verified_at IS NOT NULL AS verified, c.delivery,
                (SELECT coalesce(json_agg(kind ORDER BY kind), '[]') FROM member_access a WHERE a.member_id = u.id) AS access,
                (SELECT row_to_json(o) FROM (SELECT package_key, weeks, pharmacology, paid_at, plans_due_at FROM orders WHERE user_id = u.id AND status = 'paid' ORDER BY paid_at DESC LIMIT 1) o) AS package
           FROM coach_clients c JOIN users u ON u.id = c.member_id WHERE c.coach_id = $1 AND u.role = 'user' ORDER BY u.full_name LIMIT 500`,
    admin ? [ID_RE.test(String(req.query.id || "")) ? String(req.query.id) : ""] : [req.user.sub]   // ?id= : tek üye (yönetim listesinden açılır)
  );
  res.json(rows);
});

// ---------- üyenin paylaştığı gelişim (kilo / bel) — yalnız üye izin verdiyse; erişim denetim kaydına yazılır ----------
adminRouter.get("/clients/:id/journal", async (req, res) => {
  if (!ID_RE.test(req.params.id) || !(await canAccessMember(req, req.params.id))) return res.status(404).json({ error: "Üye bulunamadı." });
  res.setHeader("Cache-Control", "no-store");
  const out = await sharedTrend(req.params.id);
  if (out.shared) await logAudit(req.user.sub, "journal_trend_view", "user", req.params.id, { count: out.entries.length }, ip(req));
  res.json(out);
});

// ---------- teslim bekleyen planlar (yönetici: tümü; uzman: yalnız kendisine atanmış üyeler) ----------
adminRouter.get("/due-plans", async (req, res) => {
  res.json(await openDeliveries(req.adminRole, req.user.sub));
});

// ---------- v41: dikkat gereken üyeler ve üye zaman çizelgesi (uzman: yalnız kendi üyeleri) ----------
adminRouter.get("/attention", async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.json(await attentionList(req.adminRole, req.user.sub));
});
adminRouter.get("/clients/:id/timeline", async (req, res) => {
  if (!ID_RE.test(req.params.id) || !(await canAccessMember(req, req.params.id))) return res.status(404).json({ error: "Üye bulunamadı." });
  res.setHeader("Cache-Control", "no-store");
  const events = await memberTimeline(req.params.id, { admin: req.adminRole === "admin" });
  await logAudit(req.user.sub, "member_timeline_view", "user", req.params.id, { count: events.length }, ip(req));
  res.json(events);
});

// ---------- planlar ----------
adminRouter.get("/clients/:id/plans", async (req, res) => {
  if (!ID_RE.test(req.params.id) || !(await canAccessMember(req, req.params.id))) return res.status(404).json({ error: "Üye bulunamadı." });
  const kinds = req.adminRole === "admin" ? PLAN_KINDS : req.panelKinds;
  const { rows } = await pool.query(
    `SELECT id, kind, title, body, data, starts_on, ends_on, status, author_name, published_by_name, published_at, created_at, updated_at
       FROM plans WHERE member_id = $1 AND kind = ANY($2::text[]) ORDER BY updated_at DESC LIMIT 200`,
    [req.params.id, kinds]
  );
  res.json(rows);
});

// Üyenin ağırlık takibi (yalnız görüntüleme): yönetici veya atanmış uzman.
adminRouter.get("/clients/:id/progress", async (req, res) => {
  if (!ID_RE.test(req.params.id) || !(await canAccessMember(req, req.params.id))) return res.status(404).json({ error: "Üye bulunamadı." });
  const [exercises, logs] = await Promise.all([allowedExercises(req.params.id), memberLogs(req.params.id, null)]);
  res.json({ exercises, logs });
});

adminRouter.post("/plans", async (req, res) => {
  const { memberId, kind } = req.body || {};
  if (!ID_RE.test(String(memberId || "")) || !isPlanKind(kind)) return bad(res, "Üye ve plan türü gerekli.");
  if (!canAuthorKind(req.adminRole, req.panelKinds, kind)) return res.status(403).json({ error: FORBIDDEN, code: "forbidden_kind" });
  if (!(await canAccessMember(req, memberId))) return res.status(404).json({ error: "Üye bulunamadı." });
  const acc = await pool.query(`SELECT 1 FROM member_access WHERE member_id = $1 AND kind = $2`, [memberId, kind]);
  if (!acc.rows.length) return res.status(409).json({ error: `Üyenin "${KIND_LABELS[kind]}" için erişim izni yok. Önce yönetici erişim izni vermelidir.`, code: "no_access" });
  const v = validatePlanFields(req.body);
  if (v.error) return bad(res, v.error);
  // v29: yeni planın başlangıcı geçmişte olamaz (saat dilimi farkı için 1 gün tolerans)
  if (v.out.starts_on && v.out.starts_on < new Date(Date.now() - 864e5).toISOString().slice(0, 10)) return bad(res, "Başlangıç tarihi bugünden önce olamaz.");
  if (v.out.ends_on && !v.out.starts_on) return bad(res, "Önce başlangıç tarihini seçin.");
  const pd = validatePlanData(kind, req.body.data, await planOpts(memberId, kind));
  if (pd.error) return bad(res, pd.error);
  const { rows } = await pool.query(
    `INSERT INTO plans (member_id, kind, title, body, starts_on, ends_on, author_id, author_name, data)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,
    [memberId, kind, v.out.title, v.out.body, v.out.starts_on, v.out.ends_on, req.user.sub, req.panelName, pd.data ? JSON.stringify(pd.data) : null]
  );
  await logAudit(req.user.sub, "plan_create", "plan", rows[0].id, { kind, memberId }, ip(req));
  // Kaydetmek = yayınlamak: içeriği olan plan doğrudan üyenin paneline düşer (ayrıca "yayınla" adımı yok). Bildirim birleştirilir.
  const live = (v.out.body || "").trim() || planDataHasContent(kind, pd.data);
  if (live) {
    await pool.query(`UPDATE plans SET status = 'published', published_at = now(), published_by = $2, published_by_name = $3 WHERE id = $1`, [rows[0].id, req.user.sub, req.panelName]);
    await notePlanChange(memberId, kind);
  }
  res.status(201).json({ id: rows[0].id, status: live ? "published" : "draft" });
});

/** v37: plan doğrulamasında üyeye bağlı kurallar — oruç tutan üyeye en fazla 2 öğün (Sahur, İftar). */
async function planOpts(memberId, kind) {
  if (kind !== "nutrition") return {};
  const r = await pool.query(`SELECT fasting FROM member_profiles WHERE user_id = $1`, [memberId]);
  return { fasting: !!(r.rows[0] && r.rows[0].fasting) };
}
/** Düzenlenecek/işlem yapılacak plan: kapsam (üye + tür) denetlenir; yetkisizse "bulunamadı". */
async function loadPlan(req, res) {
  if (!ID_RE.test(req.params.id)) { res.status(404).json({ error: "Plan bulunamadı." }); return null; }
  const { rows } = await pool.query(`SELECT * FROM plans WHERE id = $1`, [req.params.id]);
  const plan = rows[0];
  if (!plan || !(await canAccessMember(req, plan.member_id))) { res.status(404).json({ error: "Plan bulunamadı." }); return null; }
  if (!canAuthorKind(req.adminRole, req.panelKinds, plan.kind)) { res.status(403).json({ error: FORBIDDEN, code: "forbidden_kind" }); return null; }
  return plan;
}

adminRouter.patch("/plans/:id", async (req, res) => {
  const plan = await loadPlan(req, res); if (!plan) return;
  if (plan.status === "archived") return res.status(409).json({ error: "Arşivlenmiş plan düzenlenemez." });
  const v = validatePlanFields(req.body || {}, { partial: true });
  if (v.error) return bad(res, v.error);
  if (req.body && req.body.data !== undefined) {
    const pd = validatePlanData(plan.kind, req.body.data, await planOpts(plan.member_id, plan.kind));
    if (pd.error) return bad(res, pd.error);
    v.out.data = pd.data ? JSON.stringify(pd.data) : null;
  }
  // v33: değişiklik notu — yalnız yayındaki (ya da bu kayıtla yayına girecek) planda üyeye gösterilir
  const changeNote = typeof req.body?.changeNote === "string" ? req.body.changeNote.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim() : "";
  if (changeNote.length > 500) return bad(res, "Değişiklik notu en fazla 500 karakter olabilir.");
  const cols = Object.keys(v.out);
  if (!cols.length && !changeNote) return bad(res, "Değiştirilecek alan yok.");
  const set = cols.map((c, i) => `${c} = $${i + 2}, `).join("");
  const noteSql = changeNote ? `change_note = $${cols.length + 2}, change_note_at = now(), ` : "";
  await pool.query(`UPDATE plans SET ${set}${noteSql}updated_at = now() WHERE id = $1`, [plan.id, ...cols.map((c) => v.out[c]), ...(changeNote ? [changeNote] : [])]);
  await logAudit(req.user.sub, "plan_update", "plan", plan.id, { fields: cols, changeNote: !!changeNote }, ip(req));
  // Yayındaki plan güncellenince üye bilgilendirilir; içeriği yeni dolan taslak (erişim varsa) doğrudan yayına alınır.
  const fresh = (await pool.query(`SELECT status, body, data FROM plans WHERE id = $1`, [plan.id])).rows[0];
  let status = fresh.status;
  if (status === "draft" && ((fresh.body || "").trim() || planDataHasContent(plan.kind, fresh.data))) {
    const acc = await pool.query(`SELECT 1 FROM member_access WHERE member_id = $1 AND kind = $2`, [plan.member_id, plan.kind]);
    if (acc.rows.length) { await pool.query(`UPDATE plans SET status = 'published', published_at = now(), published_by = $2, published_by_name = $3 WHERE id = $1`, [plan.id, req.user.sub, req.panelName]); status = "published"; }
  }
  if (status === "published") await notePlanChange(plan.member_id, plan.kind, changeNote);
  res.json({ ok: true, status });
});

adminRouter.post("/plans/:id/publish", async (req, res) => {
  const plan = await loadPlan(req, res); if (!plan) return;
  if (plan.status === "published") return res.json({ ok: true, already: true });
  if (plan.status === "archived") return res.status(409).json({ error: "Arşivlenmiş plan yayınlanamaz." });
  if (!plan.body.trim() && !planDataHasContent(plan.kind, plan.data)) return bad(res, "İçeriği boş plan yayınlanamaz.");
  const acc = await pool.query(`SELECT 1 FROM member_access WHERE member_id = $1 AND kind = $2`, [plan.member_id, plan.kind]);
  if (!acc.rows.length) return res.status(409).json({ error: "Üyenin bu tür için erişim izni yok.", code: "no_access" });
  await pool.query(
    `UPDATE plans SET status = 'published', published_at = now(), published_by = $2, published_by_name = $3, updated_at = now() WHERE id = $1`,
    [plan.id, req.user.sub, req.panelName]
  );
  await notePlanChange(plan.member_id, plan.kind);
  await logAudit(req.user.sub, "plan_publish", "plan", plan.id, { kind: plan.kind, memberId: plan.member_id }, ip(req));
  res.json({ ok: true });
});

// Yayından kaldır: plan taslağa döner ve üyenin panelinden hemen kaybolur.
adminRouter.post("/plans/:id/unpublish", async (req, res) => {
  const plan = await loadPlan(req, res); if (!plan) return;
  if (plan.status !== "published") return res.status(409).json({ error: "Plan yayında değil." });
  await pool.query(`UPDATE plans SET status = 'draft', published_at = NULL, published_by = NULL, published_by_name = NULL, updated_at = now() WHERE id = $1`, [plan.id]);
  await logAudit(req.user.sub, "plan_unpublish", "plan", plan.id, { kind: plan.kind }, ip(req));
  res.json({ ok: true });
});

adminRouter.post("/plans/:id/archive", async (req, res) => {
  const plan = await loadPlan(req, res); if (!plan) return;
  if (plan.status !== "published") return res.status(409).json({ error: "Yalnız yayınlanmış plan arşivlenir." });
  await pool.query(`UPDATE plans SET status = 'archived', updated_at = now() WHERE id = $1`, [plan.id]);
  await logAudit(req.user.sub, "plan_archive", "plan", plan.id, { kind: plan.kind }, ip(req));
  res.json({ ok: true });
});

adminRouter.delete("/plans/:id", async (req, res) => {
  const plan = await loadPlan(req, res); if (!plan) return;
  if (plan.status !== "draft" && req.adminRole !== "admin") return res.status(409).json({ error: "Yayınlanmış plan silinemez; önce yayından kaldırın.", code: "not_draft" });
  await pool.query(`DELETE FROM plans WHERE id = $1`, [plan.id]);
  await logAudit(req.user.sub, "plan_delete", "plan", plan.id, { kind: plan.kind, status: plan.status }, ip(req));
  res.json({ ok: true });
});

// ================= YALNIZ YÖNETİCİ =================
adminRouter.get("/users", requireAdmin, async (req, res) => {
  const q = String(req.query.q || "").trim().slice(0, 80);
  const role = ["user", "coach", "admin"].includes(req.query.role) ? req.query.role : null;
  const { rows } = await pool.query(
    `SELECT id, full_name, username, email, role, plan_kinds, user_code, totp_enabled, email_verified_at IS NOT NULL AS verified, created_at
       FROM users WHERE ($1::text IS NULL OR role = $1)
        AND ($2 = '' OR full_name ILIKE '%' || $2 || '%' OR email ILIKE '%' || $2 || '%' OR username ILIKE '%' || $2 || '%' OR user_code ILIKE '%' || $2 || '%')
       ORDER BY created_at DESC LIMIT 200`,
    [role, q.replace(/[%_\\]/g, "")]
  );
  res.json(rows);
});

// Rol ve uzman yetkileri. Oturumlar kapanır (token_version) — yetki değişikliği anında geçerli olur. Kendi rolünü değiştiremez.
adminRouter.put("/users/:id/role", requireAdmin, async (req, res) => {
  if (!ID_RE.test(req.params.id)) return res.status(404).json({ error: "Kullanıcı bulunamadı." });
  if (req.params.id === req.user.sub) return res.status(409).json({ error: "Kendi rolünüzü değiştiremezsiniz.", code: "self" });
  const { role } = req.body || {};
  if (!["user", "coach", "admin"].includes(role)) return bad(res, "Geçersiz rol.");
  const kinds = role === "coach" ? normalizeKinds(req.body.planKinds) : [];
  const { rows } = await pool.query(
    `UPDATE users SET role = $2, plan_kinds = $3, token_version = token_version + 1 WHERE id = $1 AND email_verified_at IS NOT NULL RETURNING id`,
    [req.params.id, role, kinds]
  );
  if (!rows[0]) return res.status(404).json({ error: "Kullanıcı bulunamadı veya e-postası doğrulanmamış." });
  if (role !== "user") await pool.query(`DELETE FROM member_access WHERE member_id = $1`, [req.params.id]);
  if (role !== "coach") await pool.query(`DELETE FROM coach_clients WHERE coach_id = $1`, [req.params.id]);
  if (role !== "user") await pool.query(`DELETE FROM coach_clients WHERE member_id = $1`, [req.params.id]);
  await logAudit(req.user.sub, "user_role_set", "user", req.params.id, { role, planKinds: kinds }, ip(req));
  res.json({ ok: true });
});

// Üyenin erişebileceği plan türleri (tamamını değiştirir).
adminRouter.put("/members/:id/access", requireAdmin, async (req, res) => {
  if (!ID_RE.test(req.params.id)) return res.status(404).json({ error: "Üye bulunamadı." });
  const kinds = normalizeKinds(req.body && req.body.kinds);
  const m = await pool.query(`SELECT 1 FROM users WHERE id = $1 AND role = 'user'`, [req.params.id]);
  if (!m.rows.length) return res.status(404).json({ error: "Üye bulunamadı." });
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(`DELETE FROM member_access WHERE member_id = $1 AND NOT (kind = ANY($2::text[]))`, [req.params.id, kinds]);
    for (const k of kinds) {
      await client.query(`INSERT INTO member_access (member_id, kind, granted_by) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING`, [req.params.id, k, req.user.sub]);
    }
    await client.query("COMMIT");
  } catch (err) { await client.query("ROLLBACK").catch(() => {}); throw err; } finally { client.release(); }
  await logAudit(req.user.sub, "member_access_set", "user", req.params.id, { kinds }, ip(req));
  res.json({ ok: true, kinds });
});

// Uzman–üye ataması.
adminRouter.put("/assignments", requireAdmin, async (req, res) => {
  const { coachId, memberId } = req.body || {};
  const delivery = req.body?.delivery === undefined ? "online" : req.body.delivery;   // yalnız uzaktan eğitim (yüz yüze hizmet verilmez)
  if (!ID_RE.test(String(coachId || "")) || !ID_RE.test(String(memberId || ""))) return bad(res, "Uzman ve üye gerekli.");
  if (delivery !== "online") return bad(res, "Koçluk yalnız uzaktan (online) verilir.");
  const chk = await pool.query(`SELECT (SELECT count(*) FROM users WHERE id = $1 AND role IN ('coach', 'admin'))::int AS c, (SELECT count(*) FROM users WHERE id = $2 AND role = 'user')::int AS m`, [coachId, memberId]);
  if (!chk.rows[0].c || !chk.rows[0].m) return res.status(404).json({ error: "Uzman veya üye bulunamadı." });
  await pool.query(
    `INSERT INTO coach_clients (coach_id, member_id, delivery, created_by) VALUES ($1,$2,$3,$4)
     ON CONFLICT (coach_id, member_id) DO UPDATE SET delivery = EXCLUDED.delivery`,
    [coachId, memberId, delivery, req.user.sub]
  );
  await logAudit(req.user.sub, "assignment_set", "user", memberId, { coachId, delivery }, ip(req));
  res.json({ ok: true });
});

adminRouter.delete("/assignments", requireAdmin, async (req, res) => {
  const { coachId, memberId } = req.body || {};
  if (!ID_RE.test(String(coachId || "")) || !ID_RE.test(String(memberId || ""))) return bad(res, "Uzman ve üye gerekli.");
  await pool.query(`DELETE FROM coach_clients WHERE coach_id = $1 AND member_id = $2`, [coachId, memberId]);
  await logAudit(req.user.sub, "assignment_remove", "user", memberId, { coachId }, ip(req));
  res.json({ ok: true });
});

// Denetim kaydı: arama ve filtre (işlem, kim, tarih aralığı), sayfalama (önceki kayda göre), her kaydın tüm ayrıntıları.
adminRouter.get("/audit", requireAdmin, async (req, res) => {
  const q = String(req.query.q || "").trim().slice(0, 80).replace(/[%_\\]/g, "");
  const action = /^[a-z0-9_]{1,60}$/.test(String(req.query.action || "")) ? String(req.query.action) : null;
  const from = DATE_RE.test(String(req.query.from || "")) ? req.query.from : null, to = DATE_RE.test(String(req.query.to || "")) ? req.query.to : null;
  const before = req.query.before && !Number.isNaN(Date.parse(req.query.before)) ? new Date(req.query.before).toISOString() : null;
  const { rows } = await pool.query(
    `SELECT a.id, a.action, a.target_type, a.target_id, a.details, a.ip_address, a.created_at, u.full_name AS actor_name, u.username AS actor_username, u.role AS actor_role,
            tu.full_name AS target_name, tu.username AS target_username
       FROM audit_log a LEFT JOIN users u ON u.id = a.actor_id
       LEFT JOIN users tu ON a.target_type = 'user' AND tu.id::text = a.target_id
      WHERE ($1::text IS NULL OR a.action = $1)
        AND ($2::date IS NULL OR a.created_at >= $2::date) AND ($3::date IS NULL OR a.created_at < $3::date + 1)
        AND ($4::timestamptz IS NULL OR a.created_at < $4)
        AND ($5 = '' OR u.full_name ILIKE '%' || $5 || '%' OR u.username ILIKE '%' || $5 || '%' OR tu.full_name ILIKE '%' || $5 || '%' OR tu.username ILIKE '%' || $5 || '%'
             OR a.target_id ILIKE '%' || $5 || '%' OR a.ip_address ILIKE '%' || $5 || '%' OR a.details::text ILIKE '%' || $5 || '%')
      ORDER BY a.created_at DESC, a.id DESC LIMIT 100`, [action, from, to, before, q]);
  res.json(rows);
});
// Forum ölçüm tablosu (yönetici): son 7 gün ile önceki 7 günün karşılaştırması + özellik kullanımı.
// Etkin üye: o dönemde konu / yanıt yazan, tepki veren ya da meydan okuma işaretleyen üye. Geri dönen: önceki 7 günde etkin olup bu 7 günde de etkin olan.
adminRouter.get("/forum/metrics", requireAdmin, async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const q = async (sql, v = []) => (await pool.query(sql, v)).rows[0];
  const active = (from, to) => `SELECT user_id FROM (
      SELECT author_id AS user_id FROM forum_posts WHERE created_at >= now() - interval '${from} days' AND created_at < now() - interval '${to} days'
      UNION SELECT user_id FROM forum_reactions WHERE created_at >= now() - interval '${from} days' AND created_at < now() - interval '${to} days'
      UNION SELECT user_id FROM challenge_checkins WHERE created_at >= now() - interval '${from} days' AND created_at < now() - interval '${to} days') x`;
  const period = async (from, to) => q(`SELECT
      (SELECT count(*)::int FROM (${active(from, to)}) a) AS active,
      (SELECT count(*)::int FROM forum_topics WHERE official_key IS NULL AND created_at >= now() - interval '${from} days' AND created_at < now() - interval '${to} days') AS topics,
      (SELECT count(*)::int FROM forum_posts WHERE NOT is_first AND created_at >= now() - interval '${from} days' AND created_at < now() - interval '${to} days') AS replies,
      (SELECT count(*)::int FROM forum_profiles WHERE rules_accepted_at >= now() - interval '${from} days' AND rules_accepted_at < now() - interval '${to} days') AS joined`);
  const [cur, prev] = await Promise.all([period(7, 0), period(14, 7)]);
  const ret = await q(`SELECT count(*)::int AS n FROM (${active(7, 0)}) a WHERE a.user_id IN (${active(14, 7)})`);
  // ilk yanıt süresi: son 7 günde açılan (ekip dışı) konularda, konu sahibi dışındaki ilk yanıta kadar geçen süre (dakika, medyan)
  const fr = await q(`SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY m)::float AS median, count(*)::int AS answered,
      (SELECT count(*)::int FROM forum_topics t WHERE t.official_key IS NULL AND t.created_at >= now() - interval '7 days' AND t.hidden_at IS NULL) AS total
    FROM (SELECT extract(epoch FROM (min(p.created_at) - t.created_at)) / 60 AS m FROM forum_topics t JOIN forum_posts p ON p.topic_id = t.id AND NOT p.is_first AND p.author_id <> t.author_id
          WHERE t.official_key IS NULL AND t.created_at >= now() - interval '7 days' AND t.hidden_at IS NULL GROUP BY t.id, t.created_at) x`);
  const use = await q(`SELECT (SELECT count(DISTINCT user_id)::int FROM push_subscriptions) AS push_users,
      (SELECT count(*)::int FROM forum_profiles WHERE (notify->>'digest') = 'true') AS digest_users,
      (SELECT count(*)::int FROM forum_profiles WHERE health_consent_at IS NOT NULL) AS consent_users,
      (SELECT count(*)::int FROM forum_profiles WHERE rules_accepted_at IS NOT NULL) AS members,
      (SELECT count(DISTINCT user_id)::int FROM body_logs WHERE created_at >= now() - interval '7 days') AS journal_users,
      (SELECT count(DISTINCT user_id)::int FROM challenge_checkins WHERE created_at >= now() - interval '7 days') AS challenge_users,
      (SELECT count(*)::int FROM forum_badges WHERE earned_at >= now() - interval '7 days') AS badges_week,
      (SELECT count(*)::int FROM audit_log WHERE action IN ('forum_blocked_filter', 'dm_blocked_filter') AND created_at >= now() - interval '7 days') AS filtered_week,
      (SELECT count(*)::int FROM forum_reports WHERE status = 'open') AS open_reports`);
  const top = (await pool.query(`SELECT t.id, t.title, t.reply_count, t.view_count, fp.like_count FROM forum_topics t JOIN forum_posts fp ON fp.topic_id = t.id AND fp.is_first
      WHERE t.hidden_at IS NULL AND t.last_post_at >= now() - interval '7 days' ORDER BY (fp.like_count * 2 + t.reply_count * 3 + t.view_count / 20) DESC LIMIT 5`)).rows;
  res.json({ week: cur, prevWeek: prev, returning: ret.n, returningRate: prev.active ? Math.round(ret.n / prev.active * 100) : null,
    firstReply: { medianMinutes: fr.median == null ? null : Math.round(fr.median), answered: fr.answered, total: fr.total },
    repliesPerTopic: cur.topics ? Math.round(cur.replies / cur.topics * 10) / 10 : null, usage: use, top });
});

// v25: site kullanım ölçümü — yalnız Tam yetki (üye bazında gezinti kişisel veridir)
adminRouter.get("/analytics", requireAdmin, async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.json(await analyticsSummary(req.query.days));
});

adminRouter.get("/audit/actions", requireAdmin, async (req, res) => {
  const { rows } = await pool.query(`SELECT action, count(*)::int AS n FROM audit_log GROUP BY action ORDER BY action`);
  res.json(rows);
});

// ============ ÜYE YÖNETİMİ (YALNIZ YÖNETİCİ): arama/filtre, engelleme, süreli yasak (≤ 48 sa), kalıcı yasak, forum seviyesi ============
const MEMBER_ROW = `u.id, u.full_name, u.username, u.email, u.role, u.user_code, u.created_at, u.email_verified_at IS NOT NULL AS verified, u.totp_enabled,
  u.locked_at, u.locked_until, u.locked_reason, u.plan_kinds,
  coalesce(f.level_override, NULL) AS level_override, coalesce(f.forum_role, 'member') AS forum_role, coalesce(f.topics, 0) AS topics, coalesce(f.posts, 0) AS posts,
  coalesce(f.likes, 0) AS likes, coalesce(f.dislikes, 0) AS dislikes, coalesce(f.reports_received, 0) AS reports_received, coalesce(f.reports_upheld, 0) AS reports_upheld,
  f.rules_accepted_at IS NOT NULL AS forum_joined, f.rules_accepted_at AS forum_since, f.last_seen_at AS forum_seen,
  CASE WHEN f.ban_permanent THEN 'permanent' WHEN f.banned_until > now() THEN 'temp' END AS forum_ban, CASE WHEN f.banned_until > now() THEN f.banned_until END AS forum_ban_until, f.ban_reason AS forum_ban_reason,
  (EXISTS (SELECT 1 FROM member_access a WHERE a.member_id = u.id) OR EXISTS (SELECT 1 FROM orders o WHERE o.user_id = u.id AND o.status = 'paid') OR EXISTS (SELECT 1 FROM coach_clients cc WHERE cc.member_id = u.id)) AS coaching,
  (SELECT row_to_json(g) FROM (SELECT id, source, ends_at FROM coaching_grants WHERE member_id = u.id AND revoked_at IS NULL AND ended_at IS NULL AND starts_at <= now() AND ends_at > now() ORDER BY ends_at DESC LIMIT 1) g) AS grant_active,
  (SELECT row_to_json(o) FROM (SELECT package_key, weeks, paid_at FROM orders WHERE user_id = u.id AND status = 'paid' ORDER BY paid_at DESC LIMIT 1) o) AS package`;   // forum üye listesinde yalnız foruma girip kuralları onaylayanlar görünür
function memberOut(r) {
  const now = Date.now(), active = r.locked_at && (!r.locked_until || new Date(r.locked_until).getTime() > now);
  const admin = String(r.locked_reason || "").startsWith("admin_");
  const state = !active ? "active" : r.locked_reason === "admin_block" ? "blocked" : r.locked_reason === "admin_ban" ? "banned" : "locked";
  const { locked_reason, ...rest } = r;
  return { ...rest, state, adminLock: active && admin, forumLevel: forumLevel(r, r.role) };
}
adminRouter.get("/members", requireAdmin, async (req, res) => {
  const q = String(req.query.q || "").trim().slice(0, 80).replace(/[%_\\]/g, "");
  const st = String(req.query.state || ""), verified = String(req.query.verified || ""), totp = String(req.query.totp || ""), role = String(req.query.role || "");
  // v25: kapsam — koçluk üyeleri (paket / plan erişimi / koç ataması olanlar) ya da forum üyeleri (kuralları onaylayıp foruma girenler)
  const seg = ["coaching", "forum"].includes(req.query.segment) ? req.query.segment : "", fban = ["temp", "permanent", "any"].includes(req.query.forumBan) ? req.query.forumBan : "";
  const sort = { new: "u.created_at DESC", old: "u.created_at ASC", name: "u.full_name ASC", reports: "coalesce(f.reports_received,0) DESC, u.created_at DESC",
    posts: "coalesce(f.posts,0) + coalesce(f.topics,0) DESC, u.created_at DESC", seen: "f.last_seen_at DESC NULLS LAST" }[req.query.sort] || "u.created_at DESC";
  const { rows } = await pool.query(
    `SELECT ${MEMBER_ROW} FROM users u LEFT JOIN forum_profiles f ON f.user_id = u.id
      WHERE ($1 = '' OR u.full_name ILIKE '%' || $1 || '%' OR u.username ILIKE '%' || $1 || '%' OR u.email ILIKE '%' || $1 || '%' OR u.user_code ILIKE '%' || $1 || '%')
        AND ($2 = '' OR ($2 = 'yes') = (u.email_verified_at IS NOT NULL))
        AND ($3 = '' OR ($3 = 'on') = u.totp_enabled)
        AND ($4 = '' OR u.role = $4)
        AND ($5 = '' OR ($5 = 'forum' AND f.rules_accepted_at IS NOT NULL)
             OR ($5 = 'coaching' AND u.role = 'user' AND (EXISTS (SELECT 1 FROM member_access a WHERE a.member_id = u.id) OR EXISTS (SELECT 1 FROM orders o WHERE o.user_id = u.id AND o.status = 'paid') OR EXISTS (SELECT 1 FROM coach_clients cc WHERE cc.member_id = u.id))))
        AND ($6 = '' OR ($6 = 'permanent' AND f.ban_permanent) OR ($6 = 'temp' AND NOT coalesce(f.ban_permanent, false) AND f.banned_until > now()) OR ($6 = 'any' AND (f.ban_permanent OR f.banned_until > now())))
      ORDER BY ${sort} LIMIT 300`, [q, ["yes", "no"].includes(verified) ? verified : "", ["on", "off"].includes(totp) ? totp : "", ["user", "coach", "admin"].includes(role) ? role : "", seg, fban]);
  let out = rows.map(memberOut);
  if (["active", "blocked", "banned", "locked"].includes(st)) out = out.filter((m) => m.state === st);
  // v29: sayfalı liste (tek üye listesi: sayfa başına 12 üye)
  if (req.query.paged === "1") {
    const per = 12, pages = Math.max(1, Math.ceil(out.length / per)), page = Math.min(pages, Math.max(1, parseInt(req.query.page, 10) || 1));
    return res.json({ rows: out.slice((page - 1) * per, page * per), total: out.length, page, pages, per, capped: rows.length >= 300 });
  }
  res.json(out);
});

// v29: üye ayrıntısı — hesap ve güvenlik (doğrulama, Google Authenticator, son girişler), koçluk (paket, verilen hizmetler, erişim, uzman) ve forum etkinliği tek yerde.
const maskIp = (x) => { const v = String(x || ""); if (!v) return ""; if (v.includes(":")) return v.split(":").slice(0, 3).join(":") + ":…"; const p = v.split("."); return p.length === 4 ? p[0] + "." + p[1] + ".*.*" : v.slice(0, 8) + "…"; };
const deviceOf = (ua) => { const v = String(ua || ""); const os = /iPhone|iPad/.test(v) ? "iOS" : /Android/.test(v) ? "Android" : /Windows/.test(v) ? "Windows" : /Mac OS X|Macintosh/.test(v) ? "macOS" : /Linux/.test(v) ? "Linux" : "";
  const br = /Edg\//.test(v) ? "Edge" : /OPR\//.test(v) ? "Opera" : /Firefox\//.test(v) ? "Firefox" : /Chrome\//.test(v) ? "Chrome" : /Safari\//.test(v) ? "Safari" : ""; return [br, os].filter(Boolean).join(" · ") || "Bilinmeyen cihaz"; };
adminRouter.get("/members/:id/overview", requireAdmin, async (req, res) => {
  if (!ID_RE.test(req.params.id)) return res.status(404).json({ error: "Üye bulunamadı." });
  const id = req.params.id;
  const m = await pool.query(`SELECT ${MEMBER_ROW}, u.email_verified_at, u.two_factor_method, coalesce(array_length(u.backup_codes, 1), 0) AS backup_left, u.preferred_lang,
      u.username_changed_at, u.journal_share_coach, u.assistant_consent_at FROM users u LEFT JOIN forum_profiles f ON f.user_id = u.id WHERE u.id = $1`, [id]);
  if (!m.rows[0]) return res.status(404).json({ error: "Üye bulunamadı." });
  const [logins, failed, grants, orders, access, coaches, badges, friends] = await Promise.all([
    pool.query(`SELECT ip_address, user_agent, created_at FROM login_history WHERE user_id = $1 ORDER BY created_at DESC LIMIT 5`, [id]),
    pool.query(`SELECT count(*)::int AS n FROM audit_log WHERE action = 'login_failed' AND (actor_id = $1 OR target_id = $2) AND created_at > now() - interval '30 days'`, [id, id]),
    pool.query(`SELECT g.id, g.source, g.kinds, g.starts_at, g.ends_at, g.note, g.payment_ref, g.created_at, g.revoked_at, g.ended_at, gu.full_name AS granted_by_name,
        (g.revoked_at IS NULL AND g.ended_at IS NULL AND g.starts_at <= now() AND g.ends_at > now()) AS active
        FROM coaching_grants g LEFT JOIN users gu ON gu.id = g.granted_by WHERE g.member_id = $1 ORDER BY g.created_at DESC LIMIT 20`, [id]),
    pool.query(`SELECT id, order_number, package_key, weeks, status, subtotal, currency, created_at, paid_at, plans_due_at, delivery_status, delivered_at FROM orders WHERE user_id = $1 ORDER BY created_at DESC LIMIT 10`, [id]),
    pool.query(`SELECT kind, granted_at FROM member_access WHERE member_id = $1 ORDER BY kind`, [id]),
    pool.query(`SELECT c.coach_id, u.full_name FROM coach_clients c JOIN users u ON u.id = c.coach_id WHERE c.member_id = $1`, [id]),
    pool.query(`SELECT count(*)::int AS n FROM forum_badges WHERE user_id = $1`, [id]).catch(() => ({ rows: [{ n: 0 }] })),
    pool.query(`SELECT count(*)::int AS n FROM friendships WHERE (user_a = $1 OR user_b = $1) AND status = 'accepted'`, [id]).catch(() => ({ rows: [{ n: 0 }] })),
  ]);
  const r = m.rows[0], member = memberOut(r);
  delete member.backup_left;
  await logAudit(req.user.sub, "member_overview_view", "user", id, {}, ip(req));
  res.json({
    member,
    security: { emailVerifiedAt: r.email_verified_at, totpEnabled: r.totp_enabled, method: r.two_factor_method, backupCodesLeft: r.backup_left, lang: r.preferred_lang,
      failedLogins30d: failed.rows[0].n, logins: logins.rows.map((x) => ({ at: x.created_at, ip: maskIp(x.ip_address), device: deviceOf(x.user_agent) })) },
    coaching: { access: access.rows, grants: grants.rows, orders: orders.rows, coaches: coaches.rows.map((c) => ({ id: c.coach_id, name: c.full_name })), journalShared: r.journal_share_coach, assistantConsent: !!r.assistant_consent_at },
    forum: { badges: badges.rows[0].n, friends: friends.rows[0].n, usernameChangedAt: r.username_changed_at },
  });
});

// v29: koçluk hizmeti ver (satın alma olmadan): ücretsiz / misafir / başka yoldan ödenmiş. Süre yöneticinin beyanıdır.
const GRANT_SRC = ["free", "guest", "external"];
adminRouter.post("/members/:id/coaching", requireAdmin, async (req, res) => {
  if (!ID_RE.test(req.params.id)) return res.status(404).json({ error: "Üye bulunamadı." });
  const b = req.body || {};
  if (!GRANT_SRC.includes(b.source)) return bad(res, "Hizmet türünü seçin (ücretsiz, misafir veya harici ödeme).");
  const kinds = normalizeKinds(b.kinds);
  if (!kinds.length) return bad(res, "En az bir plan bölümü seçin.");
  let ends = null;
  if (b.weeks !== undefined && b.weeks !== null && b.weeks !== "") {
    const w = Number(b.weeks);
    if (!Number.isInteger(w) || w < 1 || w > 104) return bad(res, "Süre 1–104 hafta arasında olmalıdır.");
    ends = new Date(Date.now() + w * 7 * 864e5);
  } else if (typeof b.endsOn === "string" && DATE_RE.test(b.endsOn) && !Number.isNaN(Date.parse(b.endsOn))) {
    ends = new Date(b.endsOn + "T23:59:59Z");
    if (ends.getTime() <= Date.now()) return bad(res, "Bitiş tarihi bugünden sonra olmalıdır.");
    if (ends.getTime() > Date.now() + 104 * 7 * 864e5) return bad(res, "Süre en fazla 2 yıl olabilir.");
  } else return bad(res, "Hizmet süresini seçin (hafta ya da bitiş tarihi).");
  const note = cleanText(b.note ?? "").slice(0, 300) || null, ref = b.source === "external" && b.paymentRef ? cleanText(b.paymentRef).slice(0, 80) || null : null;
  const u = await pool.query(`SELECT id, role FROM users WHERE id = $1`, [req.params.id]);
  if (!u.rows[0]) return res.status(404).json({ error: "Üye bulunamadı." });
  if (u.rows[0].role !== "user") return res.status(409).json({ error: "Koçluk hizmeti yalnız üye hesaplarına verilebilir.", code: "not_member" });
  const client = await pool.connect();
  let g;
  try {
    await client.query("BEGIN");
    g = (await client.query(`INSERT INTO coaching_grants (member_id, source, kinds, ends_at, note, payment_ref, granted_by) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id, source, kinds, starts_at, ends_at`,
      [req.params.id, b.source, kinds, ends, note, ref, req.user.sub])).rows[0];
    // yalnız bu hizmetle YENİ açılan bölümler hizmete bağlanır (via_grant); zaten açık olan erişim olduğu gibi kalır
    for (const k of kinds) await client.query(`INSERT INTO member_access (member_id, kind, granted_by, via_grant) VALUES ($1,$2,$3,true) ON CONFLICT DO NOTHING`, [req.params.id, k, req.user.sub]);
    // uzmanı yoksa veren yönetici uzmanı olur (tek koç düzeni)
    const has = await client.query(`SELECT 1 FROM coach_clients WHERE member_id = $1`, [req.params.id]);
    if (!has.rows.length) await client.query(`INSERT INTO coach_clients (coach_id, member_id, delivery, created_by) VALUES ($1,$2,'online',$1) ON CONFLICT DO NOTHING`, [req.user.sub, req.params.id]);
    await client.query(`INSERT INTO notifications (user_id, type, text) VALUES ($1, 'coaching', $2)`,
      [req.params.id, `Koçluk hizmetiniz açıldı. Plan bölümleriniz panelinizde; hizmet ${ends.toISOString().slice(0, 10)} tarihine kadar geçerlidir.`]);
    await client.query("COMMIT");
  } catch (e) { await client.query("ROLLBACK").catch(() => {}); throw e; } finally { client.release(); }
  emit(req.params.id, "notif", { kind: "coaching" });
  await logAudit(req.user.sub, "coaching_grant", "user", req.params.id, { grantId: g.id, source: b.source, kinds, endsAt: g.ends_at, note, paymentRef: ref }, ip(req));
  res.status(201).json(g);
});
adminRouter.delete("/members/:id/coaching/:gid", requireAdmin, async (req, res) => {
  if (!ID_RE.test(req.params.id) || !ID_RE.test(req.params.gid)) return res.status(404).json({ error: "Kayıt bulunamadı." });
  const client = await pool.connect();
  let g, dropped = [];
  try {
    await client.query("BEGIN");
    g = (await client.query(`UPDATE coaching_grants SET revoked_at = now(), revoked_by = $3 WHERE id = $1 AND member_id = $2 AND revoked_at IS NULL AND ended_at IS NULL RETURNING id, member_id, kinds`,
      [req.params.gid, req.params.id, req.user.sub])).rows[0];
    if (g) dropped = await dropGrantAccess(client, g);
    await client.query("COMMIT");
  } catch (e) { await client.query("ROLLBACK").catch(() => {}); throw e; } finally { client.release(); }
  if (!g) return res.status(404).json({ error: "Etkin hizmet kaydı bulunamadı." });
  await logAudit(req.user.sub, "coaching_grant_revoke", "user", req.params.id, { grantId: g.id, dropped }, ip(req));
  res.json({ ok: true, dropped });
});

// v29: Google Authenticator'ı sıfırla (üye cihazını kaybettiyse). Yöneticinin kendi kodu ve gerekçe zorunlu; üyenin oturumları kapanır.
adminRouter.post("/members/:id/reset-2fa", requireAdmin, async (req, res) => {
  const t = await targetMember(req, res); if (!t) return;
  if (t.role !== "user") return res.status(409).json({ error: "Uzman hesaplarında iki adımlı doğrulama zorunludur; sıfırlanamaz.", code: "staff" });
  const reason = reasonOf(req.body); if (reason.length < 10) return bad(res, "Gerekçe en az 10 karakter olmalıdır.");
  if (!(await adminStepUp(req, res))) return;
  const { rows } = await pool.query(`UPDATE users SET two_factor_method = NULL, totp_enabled = false, totp_secret = NULL, backup_codes = NULL, totp_pending_secret = NULL, totp_pending_at = NULL,
      totp_last_step = NULL, token_version = token_version + 1 WHERE id = $1 AND totp_enabled RETURNING id`, [t.id]);
  if (!rows[0]) return res.status(409).json({ error: "Bu hesapta iki adımlı doğrulama zaten kapalı." });
  await lockNotice(t.id, "İki adımlı doğrulamanız AlpveFit destek tarafından sıfırlandı. Hesap ayarlarınızdan yeniden kurmanızı öneririz.");
  await logAudit(req.user.sub, "member_2fa_reset", "user", t.id, { reason }, ip(req));
  res.json({ ok: true });
});
// Geri alınamaz yönetici işlemleri için yöneticinin kendi Google Authenticator kodu. Yanlış kodlar hesabın ortak kilit merdivenine yazılır
// (art arda hatada yönetici hesabı da geçici kilitlenir); böylece ele geçirilmiş bir oturumla kod denemesi yapılamaz.
async function adminStepUp(req, res) {
  const identifier = `admin-stepup:${req.user.sub}`;
  const ban = await checkBan(identifier, "verification_code");
  if (ban.requiresRecovery) { sendLocked(res, ban.lockRow); return false; }
  if (ban.banned) { res.status(429).json({ error: "Çok fazla hatalı kod denendi. Lütfen biraz sonra tekrar deneyin.", code: "banned", bannedUntil: ban.bannedUntil }); return false; }
  const token = String((req.body && req.body.token) || "").replace(/\s/g, "");
  if (!/^\d{6}$/.test(token)) { bad(res, "Google Authenticator kodunuzu girin.", "totp_required"); return false; }
  const me = await pool.query(`SELECT totp_secret FROM users WHERE id = $1`, [req.user.sub]);
  if (!me.rows[0] || !(await verifyTotpOnce(req.user.sub, token, me.rows[0].totp_secret))) {
    const out = await recordFailure(identifier, "verification_code");
    if (out && out.requiresRecovery) sendLocked(res, out.lockRow); else bad(res, "Google Authenticator kodu doğrulanamadı.", "wrong_code");
    return false;
  }
  await clearFailures(identifier, "verification_code");
  return true;
}
async function targetMember(req, res) {
  if (!ID_RE.test(req.params.id)) { res.status(404).json({ error: "Üye bulunamadı." }); return null; }
  if (req.params.id === req.user.sub) { res.status(409).json({ error: "Bu işlemi kendi hesabınıza uygulayamazsınız.", code: "self" }); return null; }
  const { rows } = await pool.query(`SELECT id, role, email, username, full_name FROM users WHERE id = $1`, [req.params.id]);
  if (!rows[0]) { res.status(404).json({ error: "Üye bulunamadı." }); return null; }
  if (rows[0].role === "admin") { res.status(409).json({ error: "Yönetici hesaplarına bu işlem uygulanamaz; önce rolünü değiştirin.", code: "admin_target" }); return null; }
  return rows[0];
}
const reasonOf = (b) => cleanText((b && b.reason) ?? "").slice(0, 300);
async function lockNotice(userId, text) { await pool.query(`INSERT INTO notifications (user_id, type, text) VALUES ($1, 'security', $2)`, [userId, text]).catch(() => {}); }
// Engelle: süresiz; üye giriş yapamaz, açık oturumları kapanır. Kaldırılana kadar sürer.
adminRouter.post("/members/:id/block", requireAdmin, async (req, res) => {
  const t = await targetMember(req, res); if (!t) return;
  const reason = reasonOf(req.body); if (reason.length < 5) return bad(res, "Gerekçe en az 5 karakter olmalıdır.");
  await pool.query(`UPDATE users SET locked_at = now(), locked_until = NULL, locked_reason = 'admin_block', token_version = token_version + 1 WHERE id = $1`, [t.id]);
  await logAudit(req.user.sub, "member_block", "user", t.id, { reason }, ip(req));
  res.json({ ok: true });
});
// Süreli yasak: en fazla 48 saat; süre dolunca kendiliğinden kalkar. Şifre sıfırlamayla kaldırılamaz.
adminRouter.post("/members/:id/ban", requireAdmin, async (req, res) => {
  const t = await targetMember(req, res); if (!t) return;
  const hours = Number(req.body && req.body.hours);
  if (!Number.isInteger(hours) || hours < 1 || hours > 48) return bad(res, "Süreli yasak 1–48 saat arasında olmalıdır.");
  const reason = reasonOf(req.body); if (reason.length < 5) return bad(res, "Gerekçe en az 5 karakter olmalıdır.");
  const { rows } = await pool.query(`UPDATE users SET locked_at = now(), locked_until = now() + make_interval(hours => $2), locked_reason = 'admin_ban', token_version = token_version + 1 WHERE id = $1 RETURNING locked_until`, [t.id, hours]);
  await logAudit(req.user.sub, "member_ban", "user", t.id, { hours, reason, until: rows[0].locked_until }, ip(req));
  res.json({ ok: true, until: rows[0].locked_until });
});
// Engeli / yasağı / kilidi kaldır.
adminRouter.post("/members/:id/unblock", requireAdmin, async (req, res) => {
  const t = await targetMember(req, res); if (!t) return;
  await pool.query(`UPDATE users SET locked_at = NULL, locked_until = NULL, locked_reason = NULL WHERE id = $1`, [t.id]);
  await pool.query(`DELETE FROM rate_limit_state WHERE identifier = $1 OR identifier LIKE $2`, [`verify:${t.id}`, `%:${t.id}`]).catch(() => {});
  await logAudit(req.user.sub, "member_unblock", "user", t.id, {}, ip(req));
  res.json({ ok: true });
});
// Kalıcı yasak (üye silme): hesap ve tüm verileri silinir, e-postası (özet olarak) yeniden kayıt olamaz.
// Geri alınamaz — yöneticinin Google Authenticator kodu ve gerekçe zorunludur.
adminRouter.delete("/members/:id", requireAdmin, async (req, res) => {
  const t = await targetMember(req, res); if (!t) return;
  const reason = reasonOf(req.body); if (reason.length < 10) return bad(res, "Kalıcı yasak için gerekçe en az 10 karakter olmalıdır.");
  if (!(await adminStepUp(req, res))) return;
  await pool.query(`INSERT INTO banned_emails (email_hash, reason, banned_by) VALUES (encode(digest(lower($1), 'sha256'), 'hex'), $2, $3) ON CONFLICT (email_hash) DO NOTHING`, [t.email, reason, req.user.sub]);
  await logAudit(req.user.sub, "member_perma_ban", "user", t.id, { reason, username: t.username, name: t.full_name }, ip(req));
  await pool.query(`DELETE FROM users WHERE id = $1`, [t.id]);
  res.json({ ok: true });
});
// Forum: elle seviye (otomatik sistemden bağımsız; null → otomatik) ve moderatör ataması.
adminRouter.put("/members/:id/forum", requireAdmin, async (req, res) => {
  if (!ID_RE.test(req.params.id)) return res.status(404).json({ error: "Üye bulunamadı." });
  const b = req.body || {};
  const lv = b.levelOverride === null || b.levelOverride === "" || b.levelOverride === undefined ? null : Number(b.levelOverride);
  if (lv !== null && !(Number.isInteger(lv) && lv >= 1 && lv <= LEVELS.length)) return bad(res, "Geçersiz forum seviyesi.");
  const fr = b.forumRole === "moderator" ? "moderator" : "member";
  const u = await pool.query(`SELECT 1 FROM users WHERE id = $1`, [req.params.id]);
  if (!u.rows.length) return res.status(404).json({ error: "Üye bulunamadı." });
  await pool.query(`INSERT INTO forum_profiles (user_id, level_override, forum_role, updated_at) VALUES ($1, $2, $3, now())
    ON CONFLICT (user_id) DO UPDATE SET level_override = $2, forum_role = $3, updated_at = now()`, [req.params.id, lv, fr]);
  await logAudit(req.user.sub, "member_forum_set", "user", req.params.id, { levelOverride: lv, forumRole: fr }, ip(req));
  await syncLevel(req.params.id);   // yükseldiyse üye kutlama + bildirim + e-posta alır ("elle verildi" bilgisi üyeye gösterilmez)
  res.json({ ok: true });
});
adminRouter.get("/forum/levels", requireAdmin, (req, res) => res.json(LEVELS));
// ---------- özel mesaj şikâyetleri (yalnız şikâyet edilen mesaj ve öncesi/sonrası birkaç mesaj görülür; taraflara bildirilmez) ----------
adminRouter.get("/dm-reports", requireAdmin, async (req, res) => {
  const st = ["open", "upheld", "dismissed"].includes(req.query.status) ? req.query.status : "open";
  const { rows } = await pool.query(
    `SELECT r.id, r.reason, r.note, r.status, r.created_at, r.handled_at, m.id AS message_id, m.body, m.attachment_id, m.created_at AS message_at, m.removed_by_mod,
            s.id AS sender_id, s.username AS sender, s.full_name AS sender_name, t.username AS recipient, rp.username AS reporter
       FROM dm_reports r JOIN dm_messages m ON m.id = r.message_id JOIN users s ON s.id = m.sender_id JOIN users t ON t.id = m.recipient_id JOIN users rp ON rp.id = r.reporter_id
      WHERE r.status = $1 ORDER BY r.created_at DESC LIMIT 200`, [st]);
  res.json(rows);
});
adminRouter.get("/dm-reports/:id/context", requireAdmin, async (req, res) => {
  if (!ID_RE.test(req.params.id)) return res.status(404).json({ error: "Şikâyet bulunamadı." });
  const r = await pool.query(`SELECT m.sender_id, m.recipient_id, m.created_at FROM dm_reports r JOIN dm_messages m ON m.id = r.message_id WHERE r.id = $1`, [req.params.id]);
  if (!r.rows[0]) return res.status(404).json({ error: "Şikâyet bulunamadı." });
  const x = r.rows[0];
  const { rows } = await pool.query(
    `SELECT * FROM (
       (SELECT m.id, m.body, m.attachment_id, m.created_at, u.username AS sender FROM dm_messages m JOIN users u ON u.id = m.sender_id
         WHERE ((m.sender_id = $1 AND m.recipient_id = $2) OR (m.sender_id = $2 AND m.recipient_id = $1)) AND m.created_at <= $3::timestamptz ORDER BY m.created_at DESC LIMIT 6)
       UNION ALL
       (SELECT m.id, m.body, m.attachment_id, m.created_at, u.username AS sender FROM dm_messages m JOIN users u ON u.id = m.sender_id
         WHERE ((m.sender_id = $1 AND m.recipient_id = $2) OR (m.sender_id = $2 AND m.recipient_id = $1)) AND m.created_at > $3::timestamptz ORDER BY m.created_at ASC LIMIT 5)) z
     ORDER BY created_at`,
    [x.sender_id, x.recipient_id, x.created_at]);
  await logAudit(req.user.sub, "dm_report_view", "dm_report", req.params.id, {}, ip(req));
  res.json(rows.sort((a, b) => new Date(a.created_at) - new Date(b.created_at)));
});
adminRouter.get("/dm-media/:id", requireAdmin, async (req, res) => {
  if (!ID_RE.test(req.params.id)) return res.status(404).json({ error: "Bulunamadı." });
  // Yalnız şikâyet edilmiş bir sohbetteki görseller (bağlam dahil) yöneticiye açılır.
  const { rows } = await pool.query(
    `SELECT a.filename, a.mime, a.data FROM attachments a JOIN dm_messages m ON m.attachment_id = a.id
      WHERE a.id = $1 AND a.scope = 'dm' AND EXISTS (SELECT 1 FROM dm_reports r JOIN dm_messages rm ON rm.id = r.message_id
        WHERE least(rm.sender_id, rm.recipient_id) = least(m.sender_id, m.recipient_id) AND greatest(rm.sender_id, rm.recipient_id) = greatest(m.sender_id, m.recipient_id))`, [req.params.id]);
  if (!rows[0]) return res.status(404).json({ error: "Bulunamadı." });
  sendAttachment(res, rows[0]);
});
adminRouter.post("/dm-reports/:id", requireAdmin, async (req, res) => {
  if (!ID_RE.test(req.params.id)) return res.status(404).json({ error: "Şikâyet bulunamadı." });
  const action = (req.body || {}).action, remove = !!(req.body || {}).removeMessage;
  if (!["uphold", "dismiss"].includes(action)) return bad(res, "Geçersiz işlem.");
  const { rows } = await pool.query(
    `UPDATE dm_reports SET status = $2, handled_by = $3, handled_at = now() WHERE id = $1 AND status = 'open' RETURNING message_id, reporter_id`,
    [req.params.id, action === "uphold" ? "upheld" : "dismissed", req.user.sub]);
  if (!rows[0]) return res.status(409).json({ error: "Şikâyet zaten sonuçlandırılmış." });
  const m = await pool.query(`SELECT sender_id FROM dm_messages WHERE id = $1`, [rows[0].message_id]);
  if (action === "uphold" && m.rows[0]) {
    await pool.query(`INSERT INTO forum_profiles (user_id, reports_upheld) VALUES ($1, 1) ON CONFLICT (user_id) DO UPDATE SET reports_upheld = forum_profiles.reports_upheld + 1`, [m.rows[0].sender_id]);
    if (remove) await pool.query(`UPDATE dm_messages SET removed_by_mod = true WHERE id = $1`, [rows[0].message_id]);
    await syncLevel(m.rows[0].sender_id);
  }
  // Şikâyet eden yalnız "incelendi" bilgisini alır (ayrıntı verilmez).
  await pool.query(`INSERT INTO notifications (user_id, type, text, data) VALUES ($1, 'forum', 'Şikâyetiniz incelendi. Bildirdiğiniz için teşekkür ederiz.', '{}')`, [rows[0].reporter_id]).catch(() => {});
  await logAudit(req.user.sub, action === "uphold" ? "dm_report_uphold" : "dm_report_dismiss", "dm_report", req.params.id, { removeMessage: remove && action === "uphold" }, ip(req));
  res.json({ ok: true });
});
// Kurala aykırı forum kimliği öğesini kaldırma (avatar, imza görseli, imza metni, sosyal bağlantılar). Üyeye bildirim gider; denetim kaydına yazılır.
const FORUM_ITEMS = { avatar: "avatarınız", sig: "imza görseliniz", signature: "imzanız", socials: "sosyal bağlantılarınız" };
adminRouter.delete("/members/:id/forum/:item", requireAdmin, async (req, res) => {
  const item = req.params.item;
  if (!ID_RE.test(req.params.id) || !FORUM_ITEMS[item]) return res.status(404).json({ error: "Bulunamadı." });
  const reason = String((req.body || {}).reason || "").trim();
  if (reason.length < 5 || reason.length > 300) return bad(res, "Gerekçe 5–300 karakter olmalıdır.");
  const u = await pool.query(`SELECT 1 FROM users WHERE id = $1`, [req.params.id]);
  if (!u.rows.length) return res.status(404).json({ error: "Üye bulunamadı." });
  if (item === "avatar" || item === "sig") await pool.query(`DELETE FROM attachments WHERE user_id = $1 AND scope = $2 RETURNING id`, [req.params.id, item]);
  else await pool.query(`UPDATE forum_profiles SET ${item === "signature" ? "signature = ''" : "socials = '{}'::jsonb"}, updated_at = now() WHERE user_id = $1`, [req.params.id]);
  await pool.query(`INSERT INTO notifications (user_id, type, text) VALUES ($1, 'forum', $2)`, [req.params.id, `Forum ${FORUM_ITEMS[item]} kurallara aykırı bulunduğu için kaldırıldı. Gerekçe: ${reason}`]).catch(() => {});
  await logAudit(req.user.sub, "member_forum_item_remove", "user", req.params.id, { item, reason }, ip(req));
  res.json({ ok: true });
});
// Yönetici için üyenin forum kimliği (avatar, imza, bağlantılar) — denetim amaçlı görüntüleme.
adminRouter.get("/members/:id/forum", requireAdmin, async (req, res) => {
  if (!ID_RE.test(req.params.id)) return res.status(404).json({ error: "Üye bulunamadı." });
  const { rows } = await pool.query(`SELECT coalesce(f.signature, '') AS signature, coalesce(f.socials, '{}'::jsonb) AS socials,
      (SELECT id FROM attachments WHERE user_id = u.id AND scope = 'avatar') AS avatar_id, (SELECT id FROM attachments WHERE user_id = u.id AND scope = 'sig') AS sig_image_id
      FROM users u LEFT JOIN forum_profiles f ON f.user_id = u.id WHERE u.id = $1`, [req.params.id]);
  if (!rows[0]) return res.status(404).json({ error: "Üye bulunamadı." });
  res.json(rows[0]);
});


// Blog yönetimi panelden kaldırıldı (yönetim forum alanına taşınacak). Herkese açık blog yazıları yerinde durur.

adminRouter.get("/clients/:id/profile", async (req, res) => {
  if (!ID_RE.test(req.params.id) || !(await canAccessMember(req, req.params.id))) return res.status(404).json({ error: "Üye bulunamadı." });
  const { rows } = await pool.query(`SELECT ${PROFILE_COLS} FROM member_profiles WHERE user_id = $1`, [req.params.id]);
  res.setHeader("Cache-Control", "no-store");
  res.json(rows[0] ? { ...rows[0], energy: estimateEnergy(rows[0]) } : null);   // v31: koç için günlük enerji tahmini
});
// v32: üyenin antrenman kaydı (koç görür; son 120 gün)
adminRouter.get("/clients/:id/workouts", async (req, res) => {
  if (!ID_RE.test(req.params.id) || !(await canAccessMember(req, req.params.id))) return res.status(404).json({ error: "Üye bulunamadı." });
  const { rows } = await pool.query(`SELECT ${LOG_COLS} FROM workout_logs WHERE member_id = $1 AND log_date >= (now() AT TIME ZONE 'Europe/Istanbul')::date - 120 ORDER BY log_date DESC, exercise LIMIT 600`, [req.params.id]);
  res.setHeader("Cache-Control", "no-store");
  res.json(rows);
});
adminRouter.get("/clients/:id/files", async (req, res) => {
  if (!ID_RE.test(req.params.id) || !(await canAccessMember(req, req.params.id))) return res.status(404).json({ error: "Üye bulunamadı." });
  const { rows } = await pool.query(`SELECT ${FILE_COLS} FROM attachments WHERE user_id = $1 AND scope IN ('profile', 'body', 'blood') ORDER BY created_at`, [req.params.id]);
  res.json(rows);
});
// Ek görüntüleme: kişisel bilgi eki → yönetici veya üyeye atanmış uzman; destek talebi eki → yalnız yönetici (talepleri yalnız yönetici görür).
adminRouter.get("/attachments/:id", async (req, res) => {
  if (!ID_RE.test(req.params.id)) return res.status(404).json({ error: "Dosya bulunamadı." });
  const { rows } = await pool.query(`SELECT user_id, scope, message_id, filename, mime, data FROM attachments WHERE id = $1`, [req.params.id]);
  const a = rows[0];
  const ok = a && (a.scope === "profile" || a.scope === "body" || a.scope === "blood" ? await canAccessMember(req, a.user_id) : req.adminRole === "admin" && (a.message_id || a.user_id === req.user.sub));
  if (!ok) return res.status(404).json({ error: "Dosya bulunamadı." });
  sendAttachment(res, a);
});

// ---------- siparişler (yalnız yönetici) ----------
adminRouter.get("/orders", requireAdmin, async (req, res) => {
  const q = String(req.query.q || "").trim().slice(0, 80).replace(/[%_\\]/g, "");
  const status = ["pending", "paid", "expired", "cancelled"].includes(req.query.status) ? req.query.status : null;
  const delivery = ["waiting", "preparing", "delivered"].includes(req.query.delivery) ? req.query.delivery : null;
  const from = DATE_RE.test(String(req.query.from || "")) ? req.query.from : null, to = DATE_RE.test(String(req.query.to || "")) ? req.query.to : null;
  const { rows } = await pool.query(
    `SELECT o.id, o.order_number, o.buyer_name, o.buyer_email, o.user_id, u.username, u.full_name AS member_name, o.package_key, o.weeks, o.pharmacology, o.subtotal, o.currency, o.status,
            o.payment_provider, o.payment_ref, o.payment_attempts, o.paid_at, o.plans_due_at, o.created_at, o.payment_expires_at, o.delivery_status, o.delivered_at,
            (SELECT count(*)::int FROM plans p WHERE p.member_id = o.user_id AND p.status = 'published' AND p.published_at >= o.paid_at) AS plans_published
       FROM orders o LEFT JOIN users u ON u.id = o.user_id
      WHERE ($1 = '' OR o.order_number ILIKE '%' || $1 || '%' OR o.buyer_name ILIKE '%' || $1 || '%' OR o.buyer_email ILIKE '%' || $1 || '%' OR u.username ILIKE '%' || $1 || '%')
        AND ($2::text IS NULL OR o.status = $2) AND ($3::text IS NULL OR o.delivery_status = $3)
        AND ($4::date IS NULL OR o.created_at >= $4::date) AND ($5::date IS NULL OR o.created_at < $5::date + 1)
      ORDER BY (o.status = 'paid' AND o.delivery_status <> 'delivered') DESC,
               CASE WHEN o.status = 'paid' AND o.delivery_status <> 'delivered' THEN o.plans_due_at END ASC NULLS LAST, o.created_at DESC LIMIT 300`, [q, status, delivery, from, to]);
  res.setHeader("Cache-Control", "no-store");
  res.json(rows);
});
// Teslim durumu: bekliyor → hazırlanıyor → teslim edildi (yalnız ödenmiş siparişte). "Teslim edildi"de üyeye bildirim gider.
const DELIVERY_TEXT = { waiting: "Bekliyor", preparing: "Hazırlanıyor", delivered: "Teslim edildi" };
adminRouter.patch("/orders/:id/delivery", requireAdmin, async (req, res) => {
  if (!ID_RE.test(req.params.id)) return res.status(404).json({ error: "Sipariş bulunamadı." });
  const st = req.body && req.body.status;
  if (!DELIVERY_TEXT[st]) return bad(res, "Geçersiz teslim durumu.");
  const { rows } = await pool.query(
    `UPDATE orders SET delivery_status = $2, delivered_at = CASE WHEN $2 = 'delivered' THEN now() ELSE NULL END WHERE id = $1 AND status = 'paid' RETURNING id, user_id, order_number`, [req.params.id, st]);
  if (!rows[0]) return res.status(409).json({ error: "Teslim durumu yalnız ödenmiş siparişlerde değiştirilebilir." });
  if (st === "delivered") await pool.query(`DELETE FROM notifications WHERE order_id = $1 AND type = 'plan_due' AND read_at IS NULL`, [rows[0].id]).catch(() => {});
  if (st === "delivered" && rows[0].user_id) await pool.query(`INSERT INTO notifications (user_id, type, text, order_id) VALUES ($1, 'order_paid', $2, $3)`,
    [rows[0].user_id, `${rows[0].order_number} numaralı siparişinizin planları teslim edildi.`, rows[0].id]).catch(() => {});
  await logAudit(req.user.sub, "order_delivery_set", "order", req.params.id, { status: st }, ip(req));
  res.json({ ok: true });
});
// Elle ödeme onayı: gerekçe ZORUNLU; denetim kaydına yazılır. (Normalde sanal POS ödemeyi otomatik onaylar; elle onay istisnadır, ör. havale ile ödeme doğrulandığında.)
adminRouter.post("/orders/:id/approve", requireAdmin, async (req, res) => {
  if (!ID_RE.test(req.params.id)) return res.status(404).json({ error: "Sipariş bulunamadı." });
  const reason = cleanText((req.body && req.body.reason) ?? "").slice(0, 300);
  if (!reason || reason.length < 10) return bad(res, "Gerekçe en az 10 karakter olmalıdır.");
  const ref = req.body && req.body.paymentRef ? cleanText(req.body.paymentRef).slice(0, 80) : null;
  const ex = await pool.query(`SELECT status FROM orders WHERE id = $1`, [req.params.id]);
  if (!ex.rows[0]) return res.status(404).json({ error: "Sipariş bulunamadı." });
  const ok = await markOrderPaid(req.params.id, { paymentRef: ref, actorId: req.user.sub, note: reason, source: "admin_manual" }).catch((e) => {
    if (e.code === "23505") return "dup"; throw e; });
  if (ok === "dup") return res.status(409).json({ error: "Bu ödeme referansı başka bir siparişte kayıtlı." });
  if (!ok) return res.status(409).json({ error: "Bu sipariş onaylanabilir durumda değil.", code: "not_approvable" });
  // Üyenin uzmanı yoksa onaylayan yönetici uzmanı olarak atanır (tek koç düzeni; atama olmadan süreç beklemez).
  {
    const o = await pool.query(`SELECT user_id FROM orders WHERE id = $1`, [req.params.id]);
    const uid = o.rows[0] && o.rows[0].user_id;
    if (uid) {
      const has = await pool.query(`SELECT 1 FROM coach_clients WHERE member_id = $1`, [uid]);
      if (!has.rows.length) {
        await pool.query(`INSERT INTO coach_clients (coach_id, member_id, delivery, created_by) VALUES ($1,$2,'online',$1) ON CONFLICT DO NOTHING`, [req.user.sub, uid]);
        await logAudit(req.user.sub, "assignment_set", "user", uid, { coachId: req.user.sub, via: "order_approve" }, ip(req));
      }
    }
  }
  // Onayda hangi plan bölümlerinin açılacağı seçildiyse üyenin erişimi tam olarak bu seçime ayarlanır (aksi hâlde paketin varsayılanı).
  if (Array.isArray(req.body && req.body.kinds)) {
    const kinds = normalizeKinds(req.body.kinds);
    const o = await pool.query(`SELECT user_id FROM orders WHERE id = $1`, [req.params.id]);
    if (o.rows[0] && o.rows[0].user_id) {
      await pool.query(`DELETE FROM member_access WHERE member_id = $1 AND NOT (kind = ANY($2::text[]))`, [o.rows[0].user_id, kinds]);
      for (const k of kinds) await pool.query(`INSERT INTO member_access (member_id, kind, granted_by) VALUES ($1,$2,$3) ON CONFLICT (member_id, kind) DO UPDATE SET via_grant = false`, [o.rows[0].user_id, k, req.user.sub]);
      await logAudit(req.user.sub, "member_access_set", "user", o.rows[0].user_id, { kinds, via: "order_approve" }, ip(req));
    }
  }
  res.json({ ok: true });
});

// ============ DESTEK TALEPLERİ (YALNIZ YÖNETİCİ) ============
const TICKET_SLA_H = 8;
// ---- v31: haftalık kontrol formları — inceleme kuyruğu (24 saat), yanıt ve bildirim
adminRouter.get("/checkins/summary", requireAdmin, async (req, res) => {
  const { rows } = await pool.query(`SELECT count(*)::int AS open FROM checkins WHERE reviewed_at IS NULL`);
  res.json(rows[0]);
});
adminRouter.get("/checkins", requireAdmin, async (req, res) => {
  const status = req.query.status === "reviewed" ? "reviewed" : "open";
  const memberId = ID_RE.test(String(req.query.member || "")) ? req.query.member : null;
  const where = [status === "open" ? "c.reviewed_at IS NULL" : "c.reviewed_at IS NOT NULL"], args = [];
  if (memberId) { args.push(memberId); where.push(`c.member_id = $${args.length}`); }
  const { rows } = await pool.query(
    `SELECT c.id, c.member_id, u.full_name, u.user_code, to_char(c.week_start, 'YYYY-MM-DD') AS week_start, c.weight_kg::float AS weight_kg,
            c.adherence_nutrition, c.adherence_training, c.sleep_hours::float AS sleep_hours, c.energy, c.hunger, c.stress, c.note,
            c.created_at, c.updated_at, c.reviewed_at, c.coach_reply, c.created_at + make_interval(hours => ${CHECKIN_SLA_H}) AS due_at,
            (SELECT p.weight_kg::float FROM checkins p WHERE p.member_id = c.member_id AND p.week_start < c.week_start AND p.weight_kg IS NOT NULL ORDER BY p.week_start DESC LIMIT 1) AS prev_weight_kg
       FROM checkins c JOIN users u ON u.id = c.member_id
      WHERE ${where.join(" AND ")}
      ORDER BY ${status === "open" ? "c.created_at ASC" : "c.reviewed_at DESC"} LIMIT 100`, args);
  res.setHeader("Cache-Control", "no-store");
  res.json({ rows, slaHours: CHECKIN_SLA_H });
});
adminRouter.post("/checkins/:id/review", requireAdmin, async (req, res) => {
  if (!ID_RE.test(req.params.id)) return res.status(404).json({ error: "Form bulunamadı." });
  const reply = typeof req.body?.reply === "string" ? req.body.reply.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim() : "";
  if (reply.length < 2) return bad(res, "Üyeye kısa bir yanıt yazın.", "reply_required");
  if (reply.length > 2000) return bad(res, "Yanıt en fazla 2000 karakter olabilir.", "reply_too_long");
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { rows } = await client.query(
      `UPDATE checkins SET reviewed_at = now(), reviewed_by = $2, coach_reply = $3 WHERE id = $1 AND reviewed_at IS NULL
       RETURNING member_id, to_char(week_start, 'YYYY-MM-DD') AS week_start`, [req.params.id, req.user.sub, reply]);
    if (!rows[0]) { await client.query("ROLLBACK"); return res.status(409).json({ error: "Bu form zaten incelendi ya da bulunamadı.", code: "already_reviewed" }); }
    await client.query(`INSERT INTO notifications (user_id, type, text, data) VALUES ($1, 'checkin', $2, $3)`,
      [rows[0].member_id, "Koçunuz haftalık kontrol formunuzu inceledi ve yanıt verdi.", JSON.stringify({ week: rows[0].week_start })]);
    await client.query("COMMIT");
    await logAudit(req.user.sub, "checkin_review", "user", rows[0].member_id, { checkin: req.params.id, week: rows[0].week_start }, ip(req));
    res.json({ ok: true });
  } catch (e) { await client.query("ROLLBACK").catch(() => {}); throw e; } finally { client.release(); }
});
adminRouter.get("/support/summary", requireAdmin, async (req, res) => {
  const { rows } = await pool.query(`SELECT (SELECT count(*) FROM tickets WHERE status = 'open')::int AS tickets`);
  res.json(rows[0]);
});
adminRouter.get("/tickets", requireAdmin, async (req, res) => {
  const q = String(req.query.q || "").trim().slice(0, 80).replace(/[%_\\]/g, "");
  const status = ["open", "answered", "closed"].includes(req.query.status) ? req.query.status : null;
  const subject = typeof req.query.subject === "string" && req.query.subject.length <= 60 ? req.query.subject : "";
  const from = DATE_RE.test(String(req.query.from || "")) ? req.query.from : null, to = DATE_RE.test(String(req.query.to || "")) ? req.query.to : null;
  const { rows } = await pool.query(
    `SELECT t.id, t.ticket_number, t.title, t.subject, t.plan_kind, t.status, t.created_at, t.updated_at, t.closed_by, u.full_name, u.username, u.email, u.user_code,
            CASE WHEN t.status = 'open' THEN coalesce((SELECT min(m.created_at) FROM ticket_messages m WHERE m.ticket_id = t.id AND m.from_role = 'user'
                 AND m.created_at > coalesce((SELECT max(s.created_at) FROM ticket_messages s WHERE s.ticket_id = t.id AND s.from_role = 'support'), '-infinity')), t.created_at) END AS waiting_since
       FROM tickets t JOIN users u ON u.id = t.user_id
      WHERE ($1 = '' OR t.ticket_number ILIKE '%' || $1 || '%' OR t.title ILIKE '%' || $1 || '%' OR u.full_name ILIKE '%' || $1 || '%' OR u.username ILIKE '%' || $1 || '%' OR u.email ILIKE '%' || $1 || '%')
        AND ($2::text IS NULL OR t.status = $2) AND ($3 = '' OR t.subject = $3)
        AND ($4::date IS NULL OR t.created_at >= $4::date) AND ($5::date IS NULL OR t.created_at < $5::date + 1)
      ORDER BY (t.status = 'open') DESC, CASE WHEN t.status = 'open' THEN t.updated_at END ASC NULLS LAST, t.updated_at DESC LIMIT 300`, [q, status, subject, from, to]);
  // v29: yanıt bekleyen talepte 8 saatlik yanıt süresi (bekleme başlangıcı: üyenin yanıtsız ilk mesajı); en az süresi kalan en üstte
  const out = rows.map((t) => ({ ...t, reply_due_at: t.waiting_since ? new Date(new Date(t.waiting_since).getTime() + TICKET_SLA_H * 36e5).toISOString() : null }));
  out.sort((a, b) => (a.reply_due_at ? 0 : 1) - (b.reply_due_at ? 0 : 1) || (a.reply_due_at && b.reply_due_at ? a.reply_due_at.localeCompare(b.reply_due_at) : 0));
  res.setHeader("Cache-Control", "no-store");
  res.json(out);
});
adminRouter.get("/tickets/:id", requireAdmin, async (req, res) => {
  if (!ID_RE.test(req.params.id)) return res.status(404).json({ error: "Destek talebi bulunamadı." });
  const t = await pool.query(
    `SELECT t.id, t.ticket_number, t.title, t.subject, t.plan_kind, t.status, t.created_at, t.updated_at, t.closed_by, u.full_name, u.username, u.email, u.user_code
       FROM tickets t JOIN users u ON u.id = t.user_id WHERE t.id = $1`, [req.params.id]);
  if (!t.rows[0]) return res.status(404).json({ error: "Destek talebi bulunamadı." });
  const m = await pool.query(`SELECT id, from_role, body, created_at FROM ticket_messages WHERE ticket_id = $1 ORDER BY created_at ASC, id ASC`, [req.params.id]);
  res.json({ ...t.rows[0], messages: await withAttachments(m.rows) });
});
adminRouter.post("/tickets/:id/reply", requireAdmin, async (req, res) => {
  const m = req.body && req.body.message;
  if (typeof m !== "string" || !m.trim()) return bad(res, "Mesaj boş olamaz.");
  if (m.length > 1444) return bad(res, "Mesaj en fazla 1444 karakter olabilir.");
  if (!ID_RE.test(req.params.id)) return res.status(404).json({ error: "Destek talebi bulunamadı." });
  const t = await pool.query(`SELECT id, user_id, ticket_number, status FROM tickets WHERE id = $1`, [req.params.id]);
  if (!t.rows[0]) return res.status(404).json({ error: "Destek talebi bulunamadı." });
  if (t.rows[0].status === "closed") return res.status(409).json({ error: "Bu destek talebi kapatılmış; yanıt verilemez." });
  const att = await checkTicketAttachments(req.user.sub, req.body.attachments);
  if (att.error) return bad(res, att.error);
  const { rows } = await pool.query(
    `INSERT INTO ticket_messages (ticket_id, from_role, admin_id, body) VALUES ($1, 'support', $2, $3) RETURNING id, from_role, body, created_at`, [req.params.id, req.user.sub, cleanText(m)]);
  await linkAttachments(pool, req.user.sub, rows[0].id, att.ids);
  await pool.query(`UPDATE tickets SET status = 'answered', updated_at = now() WHERE id = $1 RETURNING id`, [req.params.id]);
  await pool.query(`INSERT INTO notifications (user_id, type, text, data) VALUES ($1, 'ticket', $2, $3) RETURNING id`, [t.rows[0].user_id, `${t.rows[0].ticket_number} numaralı destek talebinize yanıt verildi.`, JSON.stringify({ ticketId: req.params.id, ticketNumber: t.rows[0].ticket_number })]);
  emit(t.rows[0].user_id, "notif", { kind: "ticket" });
  pool.query(`SELECT email, preferred_lang FROM users WHERE id = $1`, [t.rows[0].user_id])
    .then(({ rows: u }) => u[0] && sendMail(u[0].email, ticketReplyMail(u[0].preferred_lang || mailLang(req), { ticketNumber: t.rows[0].ticket_number })))
    .catch(() => {});   // bildirim e-postası gönderilemezse yanıt yine kaydedilmiş olur
  await logAudit(req.user.sub, "ticket_reply", "ticket", req.params.id, { ticketNumber: t.rows[0].ticket_number, attachments: att.ids.length }, ip(req));
  res.status(201).json(rows[0]);
});
adminRouter.patch("/tickets/:id/close", requireAdmin, async (req, res) => {
  if (!req.body || req.body.confirmed !== true) return bad(res, "Destek talebini kapatmak için onay gerekir.", "confirm_required");
  if (!ID_RE.test(req.params.id)) return res.status(404).json({ error: "Destek talebi bulunamadı." });
  const { rows } = await pool.query(
    `UPDATE tickets SET status = 'closed', closed_at = now(), closed_by = 'admin', updated_at = now() WHERE id = $1 AND status <> 'closed' RETURNING id, user_id, ticket_number`, [req.params.id]);
  if (!rows[0]) return res.status(404).json({ error: "Destek talebi bulunamadı veya zaten kapatılmış." });
  await pool.query(`INSERT INTO notifications (user_id, type, text, data) VALUES ($1, 'ticket', $2, $3) RETURNING id`, [rows[0].user_id, `${rows[0].ticket_number} numaralı destek talebiniz sonuçlandırılarak kapatıldı.`, JSON.stringify({ ticketId: rows[0].id, ticketNumber: rows[0].ticket_number })]);
  emit(rows[0].user_id, "notif", { kind: "ticket" });
  await logAudit(req.user.sub, "ticket_close", "ticket", req.params.id, {}, ip(req));
  res.json({ ok: true });
});
