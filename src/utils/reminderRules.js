// v33: öğün ve supplement saat hatırlatmaları — doğrulama (saf; birim testi var). Saatler Türkiye saatidir.
export const REMINDER_MAX = 12;
export const SUPP_SLOTS = ["morning", "m2", "m3", "m4", "m5", "m6", "m7", "last", "noon", "evening", "pre", "intra", "post", "meal", "night"];   // v36: öğün yuvaları
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const SLOT_RE = /^(meal:[0-7]|supp:[a-z0-9]+)$/;

export function slotUrl(slot) { return slot.startsWith("supp:") ? "/panel/takviye" : "/panel/beslenme"; }   // panel adresleri: AVF.KIND slug

/** times: [{ slot, label, time }] → { times } | { error } */
export function remindersIn(raw) {
  if (!Array.isArray(raw)) return { error: "Saat listesi geçersiz." };
  if (raw.length > REMINDER_MAX) return { error: `En fazla ${REMINDER_MAX} hatırlatma kurulabilir.` };
  const seen = new Set(), out = [];
  for (const t of raw) {
    const slot = String(t && t.slot || ""), time = String(t && t.time || "");
    if (!SLOT_RE.test(slot) || (slot.startsWith("supp:") && !SUPP_SLOTS.includes(slot.slice(5)))) return { error: "Hatırlatma türü geçersiz." };
    if (!TIME_RE.test(time)) return { error: "Saat SS:DD biçiminde olmalıdır (ör. 08:30)." };
    if (seen.has(slot)) return { error: "Aynı öğün ya da zaman için iki hatırlatma kurulamaz." };
    seen.add(slot);
    const label = String(t.label || "").replace(/[\u0000-\u001F\u007F]/g, "").trim().slice(0, 60) || (slot.startsWith("supp:") ? "Supplement" : "Öğün");
    out.push({ slot, label, time, url: slotUrl(slot) });
  }
  out.sort((a, b) => a.time.localeCompare(b.time));
  return { times: out };
}

/** Türkiye saatine göre { day: 'YYYY-MM-DD', from: 'SS:DD', to: 'SS:DD' } — son `lagMin` dakikalık pencere (aynı gün içinde). */
export function reminderWindow(now = new Date(), lagMin = 4) {
  const fmt = (d) => Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Istanbul", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(d).map((x) => [x.type, x.value]));
  const a = fmt(now), b = fmt(new Date(now.getTime() - lagMin * 60000));
  const day = `${a.year}-${a.month}-${a.day}`, to = `${a.hour}:${a.minute}`;
  const from = `${b.year}-${b.month}-${b.day}` === day ? `${b.hour}:${b.minute}` : "00:00";
  return { day, from, to };
}
