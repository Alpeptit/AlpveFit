// Günlük enerji ve makro TAHMİNİ (koçun plan yazarken başvuracağı referans; üyeye öneri olarak gösterilmez).
// Bazal: Mifflin–St Jeor (1990). Aktivite çarpanı: beyan edilen günlük adım aralığı + haftalık antrenman günü.
// Hedef düzeltmesi: yağ yakımı %20 açık, kas kazanımı %10 fazla, güç artışı %5 fazla. Protein ve yağ kiloya göre, karbonhidrat kalan enerji.
// Cinsiyet belirtilmemişse iki formülün ortalaması kullanılır. Eksik veri (boy, kilo, yaş) varsa tahmin yapılmaz.

const STEP_PAL = { "0-2000": 1.2, "2000-4000": 1.3, "4000-6000": 1.375, "6000-8000": 1.45, "8000-10000": 1.55, "10000+": 1.65 };
const GOAL = {
  "Yağ Yakımı": { adj: -0.2, p: 2.2, f: 0.8 },
  "Kas Kazanımı": { adj: 0.1, p: 1.8, f: 1.0 },
  "Güç Artışı": { adj: 0.05, p: 1.8, f: 1.0 },
};
const MAINT = { adj: 0, p: 1.8, f: 0.9 };

export function ageOf(p, now = new Date()) {
  if (p.birth_date) {
    const b = new Date(p.birth_date + "T00:00:00Z");
    let a = now.getUTCFullYear() - b.getUTCFullYear();
    if (now.getUTCMonth() < b.getUTCMonth() || (now.getUTCMonth() === b.getUTCMonth() && now.getUTCDate() < b.getUTCDate())) a--;
    return a;
  }
  return p.birth_year ? now.getUTCFullYear() - p.birth_year : null;
}
const round = (v, step) => Math.round(v / step) * step;

/** p: member_profiles satırı. Dönüş: null (veri eksik) | { bmr, pal, tdee, kcal, p, c, f, age, goal, missing[] } */
export function estimateEnergy(p, now = new Date()) {
  if (!p) return null;
  const w = Number(p.weight_kg), h = Number(p.height_cm), age = ageOf(p, now);
  if (!(w >= 30 && w <= 300) || !(h >= 100 && h <= 250) || !(age >= 14 && age <= 100)) return null;
  const sexK = p.gender === "male" ? 5 : p.gender === "female" ? -161 : -78;
  const bmr = 10 * w + 6.25 * h - 5 * age + sexK;
  const missing = [];
  let pal = STEP_PAL[p.steps_range];
  if (!pal) { pal = 1.3; missing.push("steps"); }
  const td = Number(p.training_days) || 0;
  if (!td) missing.push("training_days");
  pal = Math.min(1.9, pal + 0.03 * Math.min(td, 6));
  if (!p.gender || p.gender === "unspecified") missing.push("gender");
  const g = GOAL[p.goal] || MAINT;
  if (!GOAL[p.goal]) missing.push("goal");
  const tdee = bmr * pal, kcal = round(tdee * (1 + g.adj), 10);
  const prot = round(w * g.p, 5), fat = Math.max(round(w * g.f, 5), round((kcal * 0.2) / 9, 5));
  const carb = Math.max(0, round((kcal - prot * 4 - fat * 9) / 4, 5));
  return { bmr: Math.round(bmr), pal: Math.round(pal * 100) / 100, tdee: round(tdee, 10), kcal, p: prot, c: carb, f: fat, age, goal: p.goal || null, missing };
}
