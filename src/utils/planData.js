// Plan yapılandırılmış verisi (plans.data, JSONB) — türe göre doğrulama ve temizleme.
// Kural: yalnız katalogdaki (utils/planCatalog.js) kalemler, sınırlı sayılar ve kısa düz metin notlar kabul edilir; bilinmeyen alanlar atılır.
import { FOOD_BY_KEY, MEALS_MAX, MEALS_MIN, FIRST_MEAL, LAST_MEAL, FAST_MEALS, NUTRITION_DAYS_MAX, GROUP_BY_KEY, DAYS_MAX, EXERCISES_PER_DAY_MAX, EXERCISES_PER_DAY_MIN, SETS_MAX, REPS_MIN, REPS_MAX,
  PHARMA_RENAMED, PHARMA_LEGACY, SUPP_RENAMED,
  SUPP_GROUPS, SUPP_UNITS, SUPP_UNIT_MAP, SUPP_STATE, SUPP_WHEN, ITEMS_MAX,
  PHARMA_GROUPS, PHARMA_FREQ, DOSE_UNITS, NOTE_FIELDS, NOTE_LEGACY, NOTE_MAX } from "./planCatalog.js";

const text = (v, max = NOTE_MAX) => (typeof v === "string" ? v.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim().slice(0, max) : "");
const num = (v, lo, hi, dec = 2) => { const n = Number(v); if (!Number.isFinite(n) || n < lo || n > hi) return null; const f = 10 ** dec; return Math.round(n * f) / f; };
const int = (v, lo, hi) => { const n = Number(v); return Number.isInteger(n) && n >= lo && n <= hi ? n : null; };
const arr = (v) => (Array.isArray(v) ? v : []);
class PlanDataError extends Error {}
const fail = (m) => { throw new PlanDataError(m); };

// v25: beslenme günlere bölünebilir: { days: [{ title, meals, note }], note }. Tek günlük (eski) biçim { meals, note } aynen geçerlidir.
// v37: oruç tutan üye (opts.fasting) — en fazla 2 öğün (Sahur, İftar); veri "fast: true" ile işaretlenir, görünümler öğün adlarını buna göre yazar.
function nutrition(d, opts = {}) {
  const fast = !!opts.fasting;
  let out;
  if (Array.isArray(d.days)) {
    const days = d.days;
    if (!days.length) fail("En az bir gün olmalıdır.");
    if (days.length > NUTRITION_DAYS_MAX) fail(`En fazla ${NUTRITION_DAYS_MAX} beslenme günü eklenebilir.`);
    out = withTarget({ days: days.map((dy, i) => { const title = text(dy && dy.title, 60) || `${i + 1}. Gün`; return { title, meals: mealsOf(dy && dy.meals, title + ": ", fast), note: text(dy && dy.note) }; }), note: text(d.note) }, d.target);
  } else out = withTarget({ meals: mealsOf(d.meals, "", fast), note: text(d.note) }, d.target);
  if (fast) out.fast = true;
  return out;
}
// v31: koçun belirlediği günlük hedef (isteğe bağlı) — üyeye "günlük hedef" olarak gösterilir, toplamla karşılaştırılır.
function withTarget(out, t) {
  if (t == null || t === "") return out;
  if (typeof t !== "object") fail("Günlük hedef geçersiz.");
  const kcal = int(t.kcal, 800, 6000), p = int(t.p, 0, 600), c = int(t.c, 0, 900), f = int(t.f, 0, 400);
  if (kcal === null) fail("Günlük hedef kalori 800–6000 kcal arasında olmalıdır.");
  if (p === null || c === null || f === null) fail("Hedef makrolar tam sayı olmalıdır (protein 0–600 g, karbonhidrat 0–900 g, yağ 0–400 g).");
  const fromMacros = p * 4 + c * 4 + f * 9;
  if (Math.abs(fromMacros - kcal) > Math.max(60, kcal * 0.05)) fail(`Hedef makrolar ${fromMacros} kcal ediyor; hedef kaloriyle (${kcal} kcal) uyuşmuyor.`);
  out.target = { kcal, p, c, f };
  return out;
}
const mealLabel = (i, n) => (i === 0 ? FIRST_MEAL : i === n - 1 ? LAST_MEAL : `${i + 1}. Öğün`);
function mealsOf(raw, pre, fast) {
  const meals = arr(raw);
  if (fast && meals.length > FAST_MEALS.length) fail(`${pre}Üye şu anda oruç tutuyor: en fazla ${FAST_MEALS.length} öğün yazılabilir (${FAST_MEALS.join(" ve ")}).`);
  if (meals.length > MEALS_MAX) fail(`En fazla ${MEALS_MAX} öğün eklenebilir.`);
  // v29: en az 2 öğün (Sabah Kahvaltısı ve Son Öğün sabittir, kaldırılamaz)
  if (meals.length < MEALS_MIN) fail(`${pre}En az ${MEALS_MIN} öğün olmalıdır (${FIRST_MEAL} ve ${LAST_MEAL}).`);
  const out = meals.map((m, i) => {
      const items = arr(m && m.items);
      if (items.length > 30) fail("Bir öğüne en fazla 30 besin eklenebilir.");
      const seen = new Set();
      return {
        items: items.map((it) => {
          const f = FOOD_BY_KEY[it && it.food]; if (!f) fail("Listede olmayan bir besin seçildi.");
          // v29: ağırlık türü — çiğ (varsayılan) ya da haşlanmış (yalnız pişirilebilen besinler; makro çiğ eşdeğerden hesaplanır)
          const basis = it.basis === "cooked" ? "cooked" : "raw";
          if (basis === "cooked" && !f.cook) fail(`${f.name} haşlanmış ağırlıkla yazılamaz.`);
          const qty = f.unit === "adet" ? int(it.qty, 1, 30) : num(it.qty, 1, basis === "cooked" ? 5000 : 2000, 1);
          if (qty === null) fail(f.unit === "adet" ? `${f.name}: adet 1–30 arasında olmalıdır.` : `${f.name}: miktar 1–${basis === "cooked" ? 5000 : 2000} g arasında olmalıdır.`);
          const k = f.key + ":" + basis;
          if (seen.has(k)) fail(`${pre}${mealLabel(i, meals.length)}: ${f.name} aynı öğüne iki kez yazılamaz; miktarını güncelleyin.`);
          seen.add(k);
          return basis === "cooked" ? { food: f.key, qty, basis, note: text(it.note, 200) } : { food: f.key, qty, note: text(it.note, 200) };
        }),
        note: text(m && m.note),
      };
  });
  // v29: öğün eklendiyse içine en az bir besin girilmelidir (tamamen boş taslak hariç)
  if (out.some((m) => m.items.length)) {
    const empty = out.map((m, i) => (m.items.length ? null : mealLabel(i, out.length))).filter(Boolean);
    if (empty.length) fail(`${pre}${empty.join(", ")} boş. Her öğüne en az bir besin ekleyin ya da boş ara öğünü silin.`);
  }
  return out;
}

function training(d) {
  const days = arr(d.days);
  if (days.length > DAYS_MAX) fail(`En fazla ${DAYS_MAX} antrenman günü eklenebilir.`);
  return {
    days: days.map((dy, i) => {
      const groups = [...new Set(arr(dy && dy.groups).filter((g) => GROUP_BY_KEY[g]))];
      const ex = arr(dy && dy.exercises);
      if (ex.length > EXERCISES_PER_DAY_MAX) fail(`Bir güne en fazla ${EXERCISES_PER_DAY_MAX} hareket eklenebilir.`);
      const title = text(dy && dy.title, 60) || `${i + 1}. Gün`, seen = new Set();
      // v37: her antrenman gününde en az 3 hareket (boş gün ayrıca "trainingFilled" ile reddedilir)
      if (ex.length && ex.length < EXERCISES_PER_DAY_MIN) fail(`${title}: her antrenman gününe en az ${EXERCISES_PER_DAY_MIN} hareket ekleyin (şu an ${ex.length}).`);
      return {
        title,
        groups,
        exercises: superset(ex.map((e) => {
          const g = GROUP_BY_KEY[e && e.group]; if (!g) fail("Geçersiz kas grubu.");
          const name = text(e.name, 60);
          if (!name) fail("Hareket adı gerekli.");
          if (!e.custom && !g.exercises.includes(name)) fail(`"${name}" bu grubun listesinde yok.`);
          const nk = name.toLocaleLowerCase("tr-TR");
          if (seen.has(nk)) fail(`${title}: "${name}" aynı güne iki kez eklenemez.`);
          seen.add(nk);
          if (g.key === "cardio") {
            const minutes = int(e.minutes, 1, 300); if (minutes === null) fail(`${name}: süre 1–300 dakika olmalıdır.`);
            return { group: g.key, name, custom: !!e.custom, minutes, note: text(e.note, 200), ss: e.ss };
          }
          const sets = int(e.sets, 1, SETS_MAX); if (sets === null) fail(`${name}: set sayısı 1–${SETS_MAX} olmalıdır.`);
          const reps = String(e.reps ?? "").trim(), rm = /^(\d{1,2})(?:-(\d{1,2}))?$/.exec(reps);
          const okR = (x) => x >= REPS_MIN && x <= REPS_MAX;
          if (!rm || !okR(+rm[1]) || (rm[2] && (!okR(+rm[2]) || +rm[2] < +rm[1]))) fail(`${name}: tekrar ${REPS_MIN}–${REPS_MAX} arasında olmalıdır (ör. 10 veya 8-12).`);
          // Antrenman planında ağırlık (kg) tutulmaz; üye ağırlıklarını "Ağırlık takibi"nden kendisi girer.
          return { group: g.key, name, custom: !!e.custom, sets, reps: reps.toUpperCase(), note: text(e.note, 200), ss: e.ss };
        }), title),
        note: text(dy && dy.note),
      };
    }),
    note: text(d.note),
  };
}
/** v37: SÜPER SET — art arda gelen 2–3 hareket aynı harfle (A–H) işaretlenir; her hareketin kendi set × tekrarı vardır.
 *  Tek kalan ya da ardışık olmayan işaretler atılır; harfler gün içinde sırayla yeniden verilir. */
function superset(list, title) {
  const out = list.map((e) => { const x = { ...e }; delete x.ss; return x; });
  let i = 0, n = 0;
  while (i < list.length) {
    const tag = typeof list[i].ss === "string" && /^[A-H]$/.test(list[i].ss) ? list[i].ss : null;
    let j = i + 1; if (tag) while (j < list.length && list[j].ss === tag) j++;
    if (tag && j - i >= 2) {
      if (j - i > 3) fail(`${title}: bir süper sette en fazla 3 hareket olabilir.`);
      const L = "ABCDEFGH".charAt(n++); for (let k = i; k < j; k++) out[k].ss = L;
    }
    i = tag ? j : i + 1;
  }
  return out;
}
/** v29: planda hareket varsa her antrenman gününe en az bir hareket girilmiş olmalıdır. */
function trainingFilled(t) {
  if (!t.days.some((dy) => dy.exercises.length)) return t;
  const empty = t.days.filter((dy) => !dy.exercises.length).map((dy) => dy.title);
  if (empty.length) fail(`${empty.join(", ")}: hareket girilmedi. Her antrenman gününü doldurun ya da günü kaldırın.`);
  return t;
}

const SUPP_BY = Object.fromEntries(SUPP_GROUPS.map((g) => [g.key, g]));
function supplement(d) {
  const items = arr(d.items); if (items.length > ITEMS_MAX) fail(`En fazla ${ITEMS_MAX} kalem eklenebilir.`);
  const states = SUPP_STATE.map((x) => x[0]), whens = SUPP_WHEN.map((x) => x[0]);
  return {
    items: items.map((it) => {
      if (it && SUPP_RENAMED[it.name]) it = { ...it, name: SUPP_RENAMED[it.name] };   // v44: adı değişen ürün yeni adıyla
      const g = SUPP_BY[it && it.group]; if (!g || !g.items.includes(it.name)) fail("Listede olmayan bir supplement seçildi.");
      // v29: miktar, ürüne uygun birim ve en az bir kullanım zamanı ZORUNLU
      const amount = num(it.amount, 0.001, 100000, 3);
      if (amount === null) fail(`${it.name}: miktar girin.`);
      const units = SUPP_UNIT_MAP[it.name] || SUPP_UNITS;
      if (!units.includes(it.unit)) fail(`${it.name}: birim ${units.join(" / ")} olmalıdır.`);
      const when = [...new Set(arr(it.when).filter((w) => whens.includes(w)))];
      if (!when.length) fail(`${it.name}: kullanım zamanını seçin (sabah, antrenman sonrası, yatmadan önce…).`);
      const times = int(it.times, 1, 6); if (times === null) fail(`${it.name}: günde kullanım 1–6 olmalıdır.`);
      if (times < when.length) fail(`${it.name}: günde kullanım sayısı seçilen zaman sayısından az olamaz.`);
      const state = states.includes(it.state) ? it.state : "any";
      const days = [...new Set(arr(it.days).map(Number).filter((x) => Number.isInteger(x) && x >= 0 && x <= 6))].sort();
      return { group: g.key, name: it.name, amount, unit: it.unit, times, state, when, days: days.length === 7 ? [] : days, note: text(it.note, 200) };
    }),
    note: text(d.note),
  };
}
/** v29: aynı supplement aynı kullanım zamanına (ve aynı güne) iki kez yazılamaz; farklı zamanlara yazılabilir. */
function suppNoDup(o) {
  const seen = new Map();
  for (const it of o.items) {
    const days = it.days.length ? it.days : [0, 1, 2, 3, 4, 5, 6];
    for (const w of it.when) for (const dd of days) {
      const k = it.name + "|" + w + "|" + dd;
      if (seen.has(k)) fail(`${it.name}: aynı zamana (${(SUPP_WHEN.find((x) => x[0] === w) || [w, w])[1]}) iki kez yazılamaz; miktarı tek kalemde girin.`);
      seen.set(k, 1);
    }
  }
  return o;
}

const PH_BY = Object.fromEntries(PHARMA_GROUPS.map((g) => [g.key, g]));
function pharmacology(d) {
  const items = arr(d.items); if (items.length > ITEMS_MAX) fail(`En fazla ${ITEMS_MAX} kalem eklenebilir.`);
  const freqs = PHARMA_FREQ.map((x) => x[0]);
  return {
    items: items.map((it) => {
      const g = PH_BY[it && it.group], nm = it && (PHARMA_RENAMED[it.name] || it.name);   // v37: adı değişen madde yeni adıyla
      if (!g || !(g.items.includes(nm) || (PHARMA_LEGACY[g.key] || []).includes(nm))) fail("Listede olmayan bir madde seçildi.");
      it = { ...it, name: nm };
      const dose = it.dose === "" || it.dose == null ? null : num(it.dose, 0.0001, 100000, 4);
      if (it.dose !== "" && it.dose != null && dose === null) fail(`${it.name}: doz geçersiz.`);
      const unit = DOSE_UNITS.includes(it.unit) ? it.unit : "mg";
      const freq = freqs.includes(it.freq) ? it.freq : "custom";
      const weeks = it.weeks === "" || it.weeks == null ? null : int(it.weeks, 1, 52);
      if (it.weeks !== "" && it.weeks != null && weeks === null) fail(`${it.name}: süre 1–52 hafta olmalıdır.`);
      const out = { group: g.key, name: it.name, dose, unit, freq, weeks, note: text(it.note, 200) };
      if (g.mode === "inj") { out.conc = it.conc === "" || it.conc == null ? null : num(it.conc, 0.1, 1000, 2); if (it.conc !== "" && it.conc != null && out.conc === null) fail(`${it.name}: konsantrasyon (mg/mL) geçersiz.`); }
      if (g.mode === "oral") { out.tabMg = it.tabMg === "" || it.tabMg == null ? null : num(it.tabMg, 0.01, 1000, 2); if (it.tabMg !== "" && it.tabMg != null && out.tabMg === null) fail(`${it.name}: tablet mg değeri geçersiz.`); }
      if (g.mode === "pep") {
        out.vialMg = it.vialMg === "" || it.vialMg == null ? null : num(it.vialMg, 0.01, 10000, 2);
        out.bacMl = it.bacMl === "" || it.bacMl == null ? null : num(it.bacMl, 0.1, 10, 2);
        if ((it.vialMg !== "" && it.vialMg != null && out.vialMg === null) || (it.bacMl !== "" && it.bacMl != null && out.bacMl === null)) fail(`${it.name}: şişe miktarı veya BAC hacmi geçersiz.`);
      }
      return out;
    }),
    note: text(d.note),
  };
}

function notes(d) {
  const out = { values: {}, notes: {}, note: text(d.note) };
  for (const [k, f] of Object.entries(NOTE_FIELDS)) {
    const v = d.values && d.values[k];
    if (v !== undefined && v !== "" && v !== null) { if (!f.options.includes(v) && !(NOTE_LEGACY[k] || []).includes(v)) fail(`${f.label}: listeden bir seçenek seçin.`); out.values[k] = v; }
    const t = text(d.notes && d.notes[k]); if (t) out.notes[k] = t;
  }
  return out;
}

const BY_KIND = { nutrition, training: (d) => trainingFilled(training(d)), supplement: (d) => suppNoDup(supplement(d)), pharmacology, notes };
/** @returns {{ data } | { error }} — data null ise yapılandırılmış veri yok (yalnız metin plan). */
export function validatePlanData(kind, raw, opts = {}) {
  if (raw === undefined || raw === null) return { data: null };
  if (typeof raw !== "object" || Array.isArray(raw)) return { error: "Plan verisi geçersiz." };
  if (JSON.stringify(raw).length > 200000) return { error: "Plan verisi çok büyük." };
  try { return { data: BY_KIND[kind](raw, opts) }; } catch (e) { if (e instanceof PlanDataError) return { error: e.message }; throw e; }
}

/** Kaydedilmiş veride üyeye gösterilecek en az bir kalem/değer/not var mı? (boş plan yayınlanmaz) */
export function planDataHasContent(kind, d) {
  if (!d || typeof d !== "object") return false;
  if (d.note) return true;
  if (kind === "nutrition") return (d.days ? d.days.flatMap((dy) => dy.note ? [{ note: dy.note }].concat(dy.meals || []) : dy.meals || []) : d.meals || []).some((m) => (m.items || []).length || m.note);
  if (kind === "training") return (d.days || []).some((dy) => (dy.exercises || []).length || dy.note);
  if (kind === "supplement" || kind === "pharmacology") return (d.items || []).length > 0;
  if (kind === "notes") return Object.keys(d.values || {}).length > 0 || Object.keys(d.notes || {}).length > 0;
  return false;
}
