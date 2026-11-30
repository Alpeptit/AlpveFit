// v31: haftalık kontrol formu ortak kuralları (üye ve yönetici uçları).
export const CHECKIN_SLA_H = 24;   // koçun inceleme süresi (saat), formun ilk gönderildiği andan itibaren

const TZ = "Europe/Istanbul";
/** Pazartesi 09:00 – Salı 23:59 (Türkiye) penceresinde mi? */
export function inCheckinWindow(date = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: TZ, weekday: "short", hour: "numeric", hourCycle: "h23" }).formatToParts(date).map((x) => [x.type, x.value]));
  return (p.weekday === "Mon" && Number(p.hour) >= 9) || p.weekday === "Tue";
}

