// v41: "Dikkat gereken üyeler" kuralları — saf fonksiyon (birim testli). Sorgu: src/services/coachInsights.js
const dayDiff = (a, b) => Math.round((Date.parse(a + "T12:00:00Z") - Date.parse(b + "T12:00:00Z")) / 864e5);

/** Kurallar (önem 1–3):
 *  - Haftalık kontrol: en az 1 haftadır koçlukta ve geçen haftanın formu yok (hiç göndermediyse "hiç göndermedi").
 *  - Antrenman kaydı: antrenman erişimi var; önceki 14 günde ≥ 3 gün kayıt varken son 14 günde yarısına ya da altına düştüyse; ya da 10+ gündür kayıt yoksa.
 *  - Planlar: yayınlanmış planların en geç bitişi geçtiyse (3) ya da 7 gün içindeyse (2).
 *  - Koçluk dönemi: 7 gün içinde bitiyorsa (1). */
export function attentionFlags(r) {
  const f = [], t = r.today;
  if (dayDiff(t, r.since) >= 7) {
    if (!r.last_ck) f.push({ k: "checkin", sev: 2, c: "ck_never" });
    else if (dayDiff(r.week, r.last_ck) > 7) f.push({ k: "checkin", sev: dayDiff(r.week, r.last_ck) >= 21 ? 3 : 2, c: "ck_weeks", n: dayDiff(r.week, r.last_ck) / 7 });
  }
  if (r.training) {
    if (r.last_wl && dayDiff(t, r.last_wl) >= 10) f.push({ k: "training", sev: dayDiff(t, r.last_wl) >= 21 ? 3 : 2, c: "wl_days", n: dayDiff(t, r.last_wl) });
    else if (r.wl_prev >= 3 && r.wl_recent <= r.wl_prev / 2) f.push({ k: "training", sev: 1, c: "wl_drop", n: r.wl_recent, m: r.wl_prev });
  }
  if (r.plan_end) {
    const d = dayDiff(r.plan_end, t);
    if (d < 0) f.push({ k: "plan", sev: 3, c: "plan_over", n: -d });
    else if (d <= 7) f.push({ k: "plan", sev: 2, c: "plan_soon", n: d });
  }
  if (r.ends_on) {
    const d = dayDiff(r.ends_on, t);
    if (d >= 0 && d <= 7) f.push({ k: "period", sev: 1, c: "period_soon", n: d });
  }
  return f;
}
