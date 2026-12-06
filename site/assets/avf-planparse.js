/* AlpveFit — YAZIYLA PLAN GİRİŞİ (v25). Uzman / yönetici planı serbest metin olarak yazar; bu modül satırları katalogdaki
   kalemlere çevirir (beslenme, antrenman, supplement). Sonuç her zaman ÖNİZLENİR ve manuel düzenleme ekranına aktarılır;
   tanınmayan satırlar satır numarasıyla hata olarak gösterilir, hiçbir şey sessizce atılmaz. Sunucu doğrulaması (utils/planData.js)
   aynen geçerlidir. Farmakoloji ve değerli notlar yazıyla çözümlenmez (yalnız manuel giriş).
   Tarayıcıda AVF.planParse, Node testlerinde module.exports olarak kullanılır. */
(function (root, factory) {
  var P = factory();
  if (typeof module === "object" && module.exports) module.exports = P;
  if (root && root.AVF) root.AVF.planParse = P;
})(typeof window !== "undefined" ? window : this, function () {
  "use strict";
  var TR = { "ç": "c", "ğ": "g", "ı": "i", "ö": "o", "ş": "s", "ü": "u", "â": "a", "î": "i", "û": "u" };
  function fold(s) {
    return String(s || "").replace(/İ/g, "i").replace(/I/g, "ı").toLowerCase().replace(/[çğıöşüâîû]/g, function (c) { return TR[c]; })
      .replace(/[“”"'’`]/g, "").replace(/[()\[\]{},;:!?]/g, " ").replace(/\s+/g, " ").trim();
  }
  function has(hay, needle) { return (" " + hay + " ").indexOf(" " + needle + " ") >= 0; }
  function numOf(s) { return Number(String(s).replace(",", ".")); }
  var NUM = "(\\d+(?:[.,]\\d+)?)";

  // ------------------------------------------------------------------ ortak: gün başlıkları
  var DAY_RX = /^(pazartesi|sali|carsamba|persembe|cuma|cumartesi|pazar|hafta ici|hafta sonu|her gun|antrenman gunu|antrenmansiz gun|dinlenme gunu|off gun|off|monday|tuesday|wednesday|thursday|friday|saturday|sunday|rest day|training day|\d{1,2}\s*\.?\s*gun|gun\s*\d{1,2}|day\s*\d{1,2})\b/;
  function isDay(fl) { return DAY_RX.test(fl); }
  function cleanTitle(line) { return line.replace(/[:\-–—]+\s*$/, "").trim().slice(0, 60); }
  // v29: "pazartesi", "PAZARTESİ — Göğüs" … → "Pazartesi" (gün adları sabittir)
  var WD_F = [["pazartesi", "Pazartesi"], ["sali", "Salı"], ["carsamba", "Çarşamba"], ["persembe", "Perşembe"], ["cumartesi", "Cumartesi"], ["cuma", "Cuma"], ["pazar", "Pazar"],
    ["monday", "Pazartesi"], ["tuesday", "Salı"], ["wednesday", "Çarşamba"], ["thursday", "Perşembe"], ["friday", "Cuma"], ["saturday", "Cumartesi"], ["sunday", "Pazar"]];
  function weekdayOf(fl) { var f = " " + fl + " "; for (var i = 0; i < WD_F.length; i++) if (f.indexOf(" " + WD_F[i][0] + " ") === 0 || new RegExp("^" + WD_F[i][0] + "\\b").test(fl)) return WD_F[i][1]; return null; }
  function dayTitle(t) { var w = weekdayOf(fold(t)); return w || cleanTitle(t); }
  // v37: GÜN GRUPLARI — "Pazartesi - Cuma", "Hafta içi", "Hafta sonu", "Pazartesi, Çarşamba ve Cuma" ya da art arda yazılan gün başlıkları
  // aynı içeriği paylaşır. dayList(t) → { days: ["Pazartesi", …], tail: "— Göğüs" } (tek gün de döner) ya da null.
  var WD_ORDER = ["Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi", "Pazar"];
  function wdExact(w) { var f = fold(w).replace(/[^a-z]/g, ""); for (var i = 0; i < WD_F.length; i++) if (f === WD_F[i][0]) return WD_F[i][1]; return null; }
  function dayList(t) {
    var fl = fold(t);
    if (/^hafta ici\b/.test(fl)) return { days: WD_ORDER.slice(0, 5), tail: t.replace(/^\s*\S+\s+\S+/, "") };
    if (/^hafta sonu\b/.test(fl)) return { days: WD_ORDER.slice(5), tail: t.replace(/^\s*\S+\s+\S+/, "") };
    var m = /^\s*([^\s,\-–—:]+)\s*(?:[-–—]|\.\.\.?)\s*([^\s,\-–—:]+)\s*(?:arası|arasi)?(.*)$/i.exec(t), a = m && wdExact(m[1]), b = m && wdExact(m[2]);
    if (a && b) {
      var i0 = WD_ORDER.indexOf(a), i1 = WD_ORDER.indexOf(b), out = [];
      for (var k = 0; k < 7; k++) { var x = (i0 + k) % 7; out.push(WD_ORDER[x]); if (x === i1) break; }
      return { days: out, tail: m[3] };
    }
    var toks = t.trim().split(/(\s*,\s*|\s+)/), days = [], used = 0;
    for (var j = 0; j < toks.length; j++) {
      var tk = toks[j]; if (!tk.trim() || /^\s*,\s*$/.test(tk)) { used += tk.length; continue; }
      if (fold(tk) === "ve" || fold(tk) === "and") { used += tk.length; continue; }
      var w = wdExact(tk.replace(/[:.]+$/, "")); if (!w) break;
      if (days.indexOf(w) < 0) days.push(w); used += tk.length;
    }
    return days.length ? { days: days, tail: t.slice(used) } : null;
  }
  // v29: başka türün kalemi yazıldıysa (ör. antrenmana besin) açıkça reddedilir
  function suppNameIn(fl, cat) { var hit = null; (cat.supps || []).forEach(function (g) { g.items.forEach(function (x) { var k = fold(x.replace(/\(.*?\)/g, "")); if (k.length > 2 && has(fl, k)) hit = x; }); }); Object.keys(SUPP_ALIAS).forEach(function (a) { if (has(fl, a)) hit = hit || SUPP_ALIAS[a]; }); return hit; }
  function exNameIn(fl, cat) { var hit = null; (cat.groups || []).forEach(function (g) { g.exercises.forEach(function (x) { var k = fold(x.replace(/\(.*?\)/g, "")); if (k.length > 3 && has(fl, k)) hit = x; }); }); return hit; }
  var COOKED_RX = /\b(haslanmis|haslama|pismis|pisirilmis|cooked|boiled)\b/, RAW_RX = /\b(cig|raw)\b/;
  // v36: satırdaki parantez içi yazı o kaleme özel NOT olur — "100 g baldo pirinç (yağsız haşlayın)", "3 g limon (1 çay kaşığı)".
  // Katalog adlarının parçası olan parantezler (ör. "Dips (Göğüs)", "Omega-3 (Balık Yağı)") ve yumurta boyu (L / M) not sayılmaz.
  var KEEP_PAREN = null;
  function keepParens(cat) {
    if (KEEP_PAREN && KEEP_PAREN.cat === cat) return KEEP_PAREN.set;
    var set = { l: 1, m: 1, s: 1, xl: 1, large: 1, medium: 1, buyuk: 1, orta: 1, kucuk: 1 };
    function add(n) { String(n || "").replace(/\(([^()]*)\)/g, function (_, x) { set[fold(x)] = 1; return ""; }); }
    (cat.foods || []).forEach(function (f) { add(f.name); });
    (cat.groups || []).forEach(function (g) { g.exercises.forEach(add); });
    (cat.supps || []).forEach(function (g) { g.items.forEach(add); });
    KEEP_PAREN = { cat: cat, set: set }; return set;
  }
  function noteOf(t, cat) {
    var keep = keepParens(cat || {}), notes = [];
    var out = String(t).replace(/\s*\(([^()]*)\)/g, function (all, x) { var f = fold(x); if (!f || keep[f]) return all; notes.push(x.replace(/\s+/g, " ").trim()); return " "; });
    return { text: out.replace(/\s+/g, " ").trim(), note: notes.join(" · ").slice(0, 200) };
  }
  function lines(text) { return String(text || "").replace(/\r\n?/g, "\n").split("\n"); }

  // ------------------------------------------------------------------ BESLENME
  var FOOD_ALIAS = {
    chicken_breast: ["tavuk gogus", "tavuk gogsu", "tavuk gogus eti", "tavuk", "chicken breast", "chicken"],
    beef_lean: ["yagsiz kiyma", "yagsiz dana kiyma", "kiyma %5", "%5 kiyma", "kiyma", "lean beef"],
    beef_low: ["az yagli kiyma", "kiyma %10", "kiyma %15", "%10 kiyma", "%15 kiyma"],
    salmon: ["somon", "norvec somonu", "somon baligi", "salmon"], tuna: ["ton baligi", "ton", "tuna"], tilapia: ["tilapya", "tilapya baligi", "tilapia"],
    whiting: ["mezgit", "mezgit baligi", "whiting"], greek_yogurt: ["suzme yogurt", "suzme", "yogurt", "greek yogurt"], lor: ["lor peyniri", "lor", "cottage cheese"],
    sweet_potato: ["tatli patates", "sweet potato"], potato: ["sari patates", "patates", "potato"], oats: ["yulaf ezmesi", "yulaf", "oats", "oat"],
    rice_basmati: ["basmati pirinc", "basmati pirinci", "basmati"], rice_jasmine: ["yasemin pirinci", "yasemin pirinc", "yasemin", "jasmine"], rice_baldo: ["baldo pirinc", "baldo pirinci", "baldo"],
    rye_bread: ["cavdar ekmegi", "cavdar ekmek", "cavdar"], ww_bread: ["tam bugday ekmegi", "tam bugday ekmek", "tam bugday"],
    banana: ["muz", "banana"], pineapple: ["ananas", "pineapple"], apple_green: ["yesil elma", "green apple"], apple_red: ["kirmizi elma", "red apple"],
    blueberry: ["yaban mersini", "yabanmersini", "blueberry"], raspberry: ["ahududu", "frambuaz", "raspberry"], blackberry: ["bogurtlen", "blackberry"], honey: ["bal", "honey"],
    olive_oil: ["zeytinyagi", "zeytin yagi", "sizma zeytinyagi", "olive oil"], coconut_oil: ["hindistan cevizi yagi", "hindistancevizi yagi", "coconut oil"], avocado: ["avokado", "avocado"],
    peanut_butter: ["fistik ezmesi", "yer fistigi ezmesi", "yerfistigi ezmesi", "peanut butter"], almond_butter: ["badem ezmesi", "almond butter"],
    watercress: ["tere"], arugula: ["roka"], parsley: ["maydanoz"], dill: ["dereotu", "dere otu"], artichoke: ["enginar"], asparagus: ["kuskonmaz"], broccoli: ["brokoli"],
    cauliflower: ["karnibahar"], zucchini: ["sakiz kabagi", "sakiz kabak", "kabak", "sakiz"], spinach: ["ispanak"], lettuce: ["marul"], cucumber: ["salatalik", "hiyar"],
    green_beans: ["taze fasulye", "yesil fasulye"], brussels: ["bruksel lahanasi"], cabbage: ["lahana"], mushroom: ["mantar"], green_pepper: ["yesil biber", "biber"],
    celery: ["kereviz sapi", "kereviz"], leek: ["pirasa"],
    // v36
    turkey_breast: ["hindi gogus", "hindi gogsu", "hindi gogus eti", "hindi", "turkey breast", "turkey"], sea_bass: ["levrek", "levrek baligi", "sea bass"], shrimp: ["karides", "shrimp"],
    tuna_can: ["konserve ton", "konserve ton baligi", "ton baligi konserve", "ton konserve", "canned tuna"],
    rice_brown: ["esmer pirinc", "kahverengi pirinc", "brown rice"], rice_black: ["siyah pirinc", "black rice"], rice_cake: ["pirinc patlagi", "pirinc patlak", "rice cake", "rice cakes"],
    rice_flour: ["pirinc unu", "tatlandiricili pirinc unu", "rice flour"],
    corn_flakes: ["misir gevregi", "sekersiz misir gevregi", "sade misir gevregi", "corn flakes", "cornflakes"], pasta: ["makarna", "pasta", "spagetti", "penne"],
    pasta_ww: ["tam bugday makarna", "tam bugday makarnasi", "tam tahilli makarna", "whole wheat pasta"], bulgur: ["bulgur", "pilavlik bulgur"], quinoa: ["kinoa", "quinoa"],
    chickpeas: ["nohut", "kuru nohut", "chickpeas"], lentils: ["yesil mercimek", "mercimek", "lentils"],
    pomegranate: ["nar", "nar tanesi", "pomegranate"], grapefruit: ["greyfurt", "grapefruit"], orange: ["portakal", "orange"], mandarin: ["mandalina", "mandarin"], strawberry: ["cilek", "strawberry"],
    kiwi: ["kivi", "kiwi"], pear: ["armut", "pear"], watermelon: ["karpuz", "watermelon"], grapes: ["uzum", "grapes"], cherries: ["kiraz", "cherries"], dates: ["hurma", "medjool", "dates"],
    almond_raw: ["badem", "cig badem", "almond", "almonds"], hazelnut_raw: ["findik", "cig findik", "hazelnut", "hazelnuts"], cashew_raw: ["kaju", "cig kaju", "cashew"],
    peanut_raw: ["fistik", "cig fistik", "yer fistigi", "cig yer fistigi", "peanut", "peanuts"], pistachio_raw: ["antep fistigi", "cig antep fistigi", "pistachio"], walnut: ["ceviz", "ceviz ici", "walnut", "walnuts"],
    pumpkin: ["bal kabagi", "balkabagi", "pumpkin"], tomato: ["domates", "tomato"], carrot: ["havuc", "carrot"], eggplant: ["patlican", "eggplant"], onion: ["sogan", "kuru sogan", "onion"],
    bell_green: ["dolma biber", "yesil dolma biber", "bell pepper"], bell_red: ["kirmizi dolma biber", "red bell pepper"], red_pepper: ["kirmizi biber", "kapya", "kapya biber", "red pepper"],
    lemon: ["limon", "limon suyu", "lemon"]
  };
  FOOD_ALIAS.green_pepper = FOOD_ALIAS.green_pepper.concat(["sivri biber", "carliston", "carliston biber"]);
  FOOD_ALIAS.cucumber = FOOD_ALIAS.cucumber.concat(["silor", "silor salatalik"]);
  // tür belirtilmeden yazılınca varsayılan + uyarı
  var FOOD_DEFAULT = [["pirinc", "rice_basmati", "Pirinç türü yazılmadı; Basmati seçildi."], ["ekmek", "ww_bread", "Ekmek türü yazılmadı; Tam Buğday seçildi."], ["elma", "apple_green", "Elma türü yazılmadı; Yeşil Elma seçildi."]];
  var MEAL_RX = /^(sahur|iftar|sabah kahvaltisi|kahvalti|sabah|ogle yemegi|ogle|aksam yemegi|aksam|ara ogun|son ogun|yatmadan once|gece|antrenman oncesi|antrenman sonrasi|pre ?workout|post ?workout|\d{1,2}\s*\.?\s*ogun|ogun\s*\d{1,2}|meal\s*\d{1,2}|breakfast|lunch|dinner|snack)\b/;
  var STD_MEAL = /^(sahur|iftar|sabah kahvaltisi|kahvalti|\d{1,2}\s*\.?\s*ogun|ogun\s*\d{1,2}|ara ogun|son ogun|meal\s*\d{1,2}|breakfast)$/;

  function matchFood(name, foods) {
    var n = fold(name).replace(/[.,;:!?]+/g, " ").replace(/\s+/g, " ").trim(), best = null, bestLen = 0;   // v37: "fıstık ezmesi." sondaki nokta adı bölmesin
    if (/\byumurta\b|\begg\b/.test(n)) {
      var white = /\bbeyaz/.test(n) || /\bwhite\b/.test(n);
      var size = /(^| )(l|large|buyuk)( |$)/.test(n) ? "l" : /(^| )(m|medium|orta)( |$)/.test(n) ? "m" : null;
      return { key: (white ? "egg_white_" : "egg_whole_") + (size || "m"), warn: size ? null : "Yumurta boyu yazılmadı; M seçildi." };
    }
    Object.keys(FOOD_ALIAS).forEach(function (k) {
      FOOD_ALIAS[k].forEach(function (a) { if (a.length > bestLen && has(n, a)) { best = k; bestLen = a.length; } });
    });
    if (best && foods[best]) return { key: best };
    for (var i = 0; i < FOOD_DEFAULT.length; i++) if (has(n, FOOD_DEFAULT[i][0])) return { key: FOOD_DEFAULT[i][1], warn: FOOD_DEFAULT[i][2] };
    // katalog adının kendisi (parantezsiz) — yeni eklenen besinler için
    for (var key in foods) { var nm = fold(foods[key].name.replace(/\(.*?\)/g, "")); if (nm && has(n, nm)) return { key: key }; }
    return null;
  }
  // "75 gram yulaf ezmesi" · "yulaf ezmesi 75 g" · "5 yumurta beyazı m" · "yumurta beyazı (L) x5" · "200g tavuk göğsü"
  function itemOf(raw) {
    var t = raw.replace(/^[\s•\-*–]+/, "").trim();
    var m = new RegExp("^" + NUM + "\\s*(kg|gr|gram|gramm|g|adet|tane|ad|ml|x)?\\.?\\s+(.+)$", "i").exec(t)
      || new RegExp("^(.+?)\\s*[:=\\-–]?\\s*(?:x\\s*)?" + NUM + "\\s*(kg|gr|gram|gramm|g|adet|tane|ad|ml)?\\.?$", "i").exec(t);
    if (!m) return null;
    var qty, unit, name;
    if (/^\d/.test(t)) { qty = numOf(m[1]); unit = (m[2] || "").toLowerCase(); name = m[3]; }
    else { name = m[1]; qty = numOf(m[2]); unit = (m[3] || "").toLowerCase(); }
    if (unit === "x") unit = "adet";
    if (/\d/.test(name)) return null;   // "1 elma 150" gibi iki sayılı satır belirsizdir
    return { qty: qty, unit: unit, name: name.trim() };
  }

  function expandDays(days, clone, errors) {
    var out = [], seen = {};
    days.forEach(function (d) { (d.titles && d.titles.length > 1 ? d.titles : [d.title]).forEach(function (t) {
      if (t && WD_ORDER.indexOf(t) >= 0) { if (seen[t]) { errors.push({ line: 0, text: t, msg: t + " birden fazla kez yazıldı; her gün yalnız bir kez yazılabilir." }); return; } seen[t] = 1; }
      out.push(d.titles && d.titles.length > 1 ? clone(d, t) : d);
    }); });
    if (out.length > 1 && out.every(function (d) { return WD_ORDER.indexOf(d.title) >= 0; })) out.sort(function (a, b) { return WD_ORDER.indexOf(a.title) - WD_ORDER.indexOf(b.title); });   // haftanın sırasıyla
    return out;
  }
  function nutrition(text, cat) {
    var foods = {}; (cat.foods || []).forEach(function (f) { foods[f.key] = f; });
    var mealsMax = cat.mealsMax || 8, daysMax = cat.nutritionDaysMax || 7;
    var days = [], day = null, meal = null, general = [], errors = [], warnings = [], count = 0, trace = [];
    function err(ln, t, msg) { errors.push({ line: ln, text: t, msg: msg }); trace.push({ line: ln, kind: "error", msg: msg }); }
    function newDay(title, ln, raw) {
      var dl = raw ? dayList(raw) : null, titles = dl && dl.days.length > 1 ? dl.days : [title];
      // art arda yazılan gün başlıkları (araya öğün / besin yazılmadan) aynı beslenmeyi paylaşır
      if (day && day.head && !day.meals.length && !day.note) { titles.forEach(function (x) { if (day.titles.indexOf(x) < 0) day.titles.push(x); }); day.title = day.titles[0]; trace.push({ line: ln, kind: "day", name: titles.join(", "), joined: true }); return; }
      day = { title: titles[0], titles: titles.slice(), meals: [], note: "", head: !!raw }; days.push(day); meal = null; trace.push({ line: ln, kind: "day", name: titles.join(", ") });
    }
    function newMeal(header, ln) { if (!day) newDay(null, 0); meal = { items: [], note: header && !STD_MEAL.test(fold(header)) ? cleanTitle(header) : "" }; day.meals.push(meal); trace.push({ line: ln, kind: "meal", name: header ? cleanTitle(header) : "", n: day.meals.length }); }
    lines(text).forEach(function (line, i) {
      var ln = i + 1, t = line.trim(); if (!t) return;
      var fl = fold(t);
      var nm = /^(not|note)\s*[:\-]\s*(.+)$/i.exec(t);
      if (nm) { var note = nm[2].trim().slice(0, 500); if (meal) meal.note = (meal.note ? meal.note + " · " : "") + note; else if (day) day.note = (day.note ? day.note + " · " : "") + note; else general.push(note); trace.push({ line: ln, kind: "note" }); return; }
      var pn = noteOf(t, cat);
      if (pn.note && /\d/.test(pn.text)) {
        // parantez besin adının parçasıysa (ör. "ton balığı (konserve)") not sayılmaz
        var i0 = itemOf(t), i1 = itemOf(pn.text), m0 = i0 && matchFood(i0.name, foods), m1 = i1 && matchFood(i1.name, foods);
        if ((m0 && (!m1 || m0.key !== m1.key)) || /^(haslanmis|haslama|pismis|cooked|boiled|cig|raw)( agirlik)?$/.test(fold(pn.note))) pn.note = ""; else { t = pn.text; fl = fold(t); }
      } else pn.note = "";
      var maybe = itemOf(t), food = maybe && matchFood(maybe.name, foods);
      if (isDay(fl) && !food) { newDay(dayTitle(t), ln, t); return; }
      if (!/\d/.test(t)) {
        if (!MEAL_RX.test(fl) && !/:\s*$/.test(t) && matchFood(t, foods)) { err(ln, t, "Miktar yazılmadı (ör. “100 g " + t.toLowerCase() + "”)."); return; }
        if (!MEAL_RX.test(fl) && !/:\s*$/.test(t) && (suppNameIn(fl, cat) || exNameIn(fl, cat))) { err(ln, t, suppNameIn(fl, cat) ? "Bu bir supplement; beslenme planına yazılamaz (Supplement Planlaması bölümüne girin)." : "Bu bir hareket; beslenme planına yazılamaz."); return; }
        newMeal(t, ln); return;
      }
      if (MEAL_RX.test(fl) && !food && !fl.replace(MEAL_RX, "").trim()) { newMeal(t, ln); return; }
      var it = itemOf(t);
      if (!it) { var ex0 = exNameIn(fl, cat), sp0 = !ex0 && suppNameIn(fl, cat); err(ln, t, ex0 ? "“" + ex0 + "” bir hareket; beslenme planına yazılamaz." : sp0 ? "“" + sp0 + "” bir supplement; beslenme planına yazılamaz." : "Miktar ve besin anlaşılamadı (ör. “75 g yulaf ezmesi” ya da “5 yumurta beyazı M”)."); return; }
      var fm = matchFood(it.name, foods);
      if (!fm) {
        var sup = suppNameIn(fold(it.name), cat), ex = !sup && exNameIn(fold(it.name), cat);
        err(ln, t, sup ? "“" + sup + "” bir supplement; beslenme planına yazılamaz." : ex ? "“" + ex + "” bir hareket; beslenme planına yazılamaz." : "Besin listede bulunamadı: “" + it.name + "”."); return;
      }
      var basis = COOKED_RX.test(fl) ? "cooked" : "raw";
      var f = foods[fm.key], qty = it.qty;
      if (f.unit === "adet") {
        if (it.unit && it.unit !== "adet") { err(ln, t, f.name + " adet ile yazılır (ör. “3 " + f.name.toLowerCase() + "”)."); return; }
        if (!(qty >= 1 && qty <= 30 && Math.round(qty) === qty)) { err(ln, t, f.name + ": adet 1–30 arasında tam sayı olmalıdır."); return; }
      } else {
        if (it.unit === "adet") { err(ln, t, f.name + " gram ile yazılır (ör. “100 g " + f.name.toLowerCase() + "”)."); return; }
        if (it.unit === "kg") qty = qty * 1000;
        if (it.unit === "ml") { if (f.key === "olive_oil" || f.key === "coconut_oil") { qty = Math.round(qty * 0.92 * 10) / 10; warnings.push({ line: ln, text: t, msg: "mL, grama çevrildi (" + qty + " g)." }); } else { err(ln, t, f.name + " gram ile yazılır."); return; } }
        if (!it.unit && it.unit !== "ml") warnings.push({ line: ln, text: t, msg: "Birim yazılmadı; gram kabul edildi." });
        if (basis === "cooked" && !f.cook) { err(ln, t, f.name + " haşlanmış ağırlıkla yazılamaz; çiğ ağırlığını yazın."); return; }
        var hi = basis === "cooked" ? 5000 : 2000;
        if (!(qty >= 1 && qty <= hi)) { err(ln, t, f.name + ": miktar 1–" + hi + " g arasında olmalıdır."); return; }
        qty = Math.round(qty * 10) / 10;
      }
      if (f.unit === "adet") basis = "raw";
      if (fm.warn) warnings.push({ line: ln, text: t, msg: fm.warn });
      if (!meal) newMeal(null, 0);
      // v29: aynı besin aynı öğüne yeniden yazıldıysa miktarlar birleştirilir (farklı öğünlerde serbest)
      var same = meal.items.filter(function (x) { return x.food === f.key && (x.basis || "raw") === basis; })[0];
      if (same) { if (pn.note) same.note = [same.note, pn.note].filter(Boolean).join(" · ").slice(0, 200); same.qty = Math.round((same.qty + qty) * 10) / 10; warnings.push({ line: ln, text: t, msg: f.name + " aynı öğünde tekrar yazıldı; miktarlar birleştirildi (" + same.qty + (f.unit === "adet" ? " adet" : " g") + ")." }); trace.push({ line: ln, kind: "item", key: f.key, name: f.name, qty: qty, unit: f.unit, basis: basis, merged: true }); return; }
      if (meal.items.length >= 30) { err(ln, t, "Bir öğüne en fazla 30 besin eklenebilir."); return; }
      var item = { food: f.key, qty: qty, note: pn.note }; if (basis === "cooked") item.basis = "cooked";
      meal.items.push(item); count++;
      trace.push({ line: ln, kind: "item", key: f.key, name: f.name, qty: qty, unit: f.unit, basis: basis, note: pn.note });
    });
    days.forEach(function (d, i) { if (d.meals.length > mealsMax) errors.push({ line: 0, text: d.title || "", msg: (d.title ? d.title + ": " : "") + "En fazla " + mealsMax + " öğün yazılabilir." }); if (!d.title) d.title = days.length > 1 ? (i + 1) + ". Gün" : ""; });
    days = days.filter(function (d) { return d.meals.some(function (m) { return m.items.length; }) || d.note; });
    days.forEach(function (d) {
      var empty = d.meals.filter(function (m) { return !m.items.length; }).length;
      if (empty) warnings.push({ line: 0, text: d.title || "", msg: (d.title ? d.title + ": " : "") + empty + " boş öğün atlandı (öğün başlığının altına besin yazılmadı)." });
      d.meals = d.meals.filter(function (m) { return m.items.length; });
      // v29: en az 2 öğün (Sabah Kahvaltısı + Son Öğün)
      if (d.meals.length && d.meals.length < 2) errors.push({ line: 0, text: d.title || "", msg: (d.title ? d.title + ": " : "") + "En az 2 öğün yazın (Sabah Kahvaltısı ve Son Öğün). Öğün başlığı yazarak ayırın." });
    });
    // v37: gün grupları her güne ayrı kopyalanır (üye her gün için kendi sekmesini görür); aynı gün iki kez yazıldıysa hata
    days = expandDays(days, function (d, t) { return { title: t, meals: JSON.parse(JSON.stringify(d.meals)), note: d.note }; }, errors);
    if (days.length > daysMax) errors.push({ line: 0, text: "", msg: "En fazla " + daysMax + " gün yazılabilir." });
    var data = days.length > 1 || (days[0] && days[0].title && isDay(fold(days[0].title)))
      ? { days: days.map(function (d) { return { title: d.title, meals: d.meals, note: d.note }; }), note: general.join(" · ") }
      : { meals: days[0] ? days[0].meals : [], note: [general.join(" · "), days[0] ? days[0].note : ""].filter(Boolean).join(" · ") };
    return { data: data, errors: errors, warnings: warnings, count: count, trace: trace };
  }

  // ------------------------------------------------------------------ ANTRENMAN
  var GROUP_WORDS = [["chest", /\b(gogus|chest|pec)/], ["shoulder", /\b(omuz|shoulder|delt)/], ["back", /\b(sirt|back|lat)\b/], ["legs", /\b(bacak|leg|kalca|glute|baldir|calf)/], ["abs", /\b(karin|abs|core)\b/],
    ["biceps", /\b(on kol|onkol|biceps|bicep)\b/], ["triceps", /\b(arka kol|arkakol|triceps|tricep)\b/], ["cardio", /\b(kardiyo|cardio)\b/]];
  function groupsIn(fl) { return GROUP_WORDS.filter(function (g) { return g[1].test(fl); }).map(function (g) { return g[0]; }); }
  function exIndex(cat) {
    var idx = [];
    (cat.groups || []).forEach(function (g) { g.exercises.forEach(function (x) {
      var base = fold(x), plain = fold(x.replace(/\(.*?\)/g, ""));
      idx.push({ group: g.key, name: x, keys: base === plain ? [base] : [base, plain] });
    }); });
    return idx;
  }
  function matchEx(name, idx, ctxGroups) {
    var n = fold(name), best = null, bestLen = 0, exact = null;
    idx.forEach(function (e) { e.keys.forEach(function (k) {
      if (k === n && (!exact || ctxGroups.indexOf(e.group) >= 0)) exact = e;
      if (k.length > bestLen && has(n, k)) { best = e; bestLen = k.length; }
      else if (k.length === bestLen && best && has(n, k) && ctxGroups.indexOf(e.group) >= 0) best = e;
    }); });
    return exact || best;
  }
  function training(text, cat) {
    var idx = exIndex(cat), daysMax = cat.daysMax || 7, exMax = cat.exercisesMax || 20, SMAX = cat.setsMax || 5, RMIN = cat.repsMin || 3, RMAX = cat.repsMax || 20;
    var foods = {}; (cat.foods || []).forEach(function (f) { foods[f.key] = f; });
    var days = [], day = null, general = [], errors = [], warnings = [], count = 0, trace = [];
    var errors0 = errors; errors = { push: function (e) { errors0.push(e); trace.push({ line: e.line, kind: "error", msg: e.msg }); } };
    function newDay(title, ln, raw) {
      var dl = raw ? dayList(raw) : null, w = weekdayOf(fold(title)), titles = dl && dl.days.length > 1 ? dl.days : [w || title], g = groupsIn(fold(dl ? dl.tail : title));
      // v37: art arda yazılan gün başlıkları (ör. "Pazartesi" ve altına "Çarşamba — Bacak") aynı antrenmanı paylaşır
      if (day && day.head && !day.exercises.length && !day.note) { titles.forEach(function (x) { if (day.titles.indexOf(x) < 0) day.titles.push(x); }); g.forEach(function (x) { if (day.hint.indexOf(x) < 0) { day.hint.push(x); day.groups.push(x); } }); trace.push({ line: ln || 0, kind: "day", name: titles.join(", "), joined: true }); return; }
      day = { title: titles[0], titles: titles.slice(), groups: g.slice(), exercises: [], note: "", hint: g.slice(), head: !!raw }; days.push(day); trace.push({ line: ln || 0, kind: "day", name: titles.join(", ") });
    }
    // v29: besin veya supplement yazılırsa açıkça reddedilir
    function foreign(t) { var fl = fold(t), it = itemOf(t), fm = it && matchFood(it.name, foods); if (fm || (!/\d/.test(t) && matchFood(t, foods) && !isDay(fl))) return "Bu bir besin; antrenman planına yazılamaz (Beslenme Programı bölümüne girin)."; var sp = suppNameIn(fl, cat); if (sp && !exNameIn(fl, cat)) return "“" + sp + "” bir supplement; antrenman planına yazılamaz."; return null; }
    // v37: SÜPER SET — aynı satırda "+" ile bağlanan hareketler: "Bench Press 4x10 + Dumbbell Fly 4x12" (her birinin kendi set × tekrarı)
    var SRX = /(\d{1,2})\s*(?:set)?\s*[x×*]\s*(\d{1,3}(?:\s*-\s*\d{1,3})?|max|tukenis|tükeniş)\b|(\d{1,2})\s*set\b/i, ssN = 0;
    lines(text).forEach(function (line, i) {
      var ln = i + 1, t0 = line.trim().replace(/^[\s•\-*–]+/, ""); if (!t0) return;
      var parts = t0.split(/\s+[+&]\s+/);
      if (parts.length > 1 && parts.every(function (x) { return SRX.test(x); })) {
        if (parts.length > 3) { errors.push({ line: ln, text: t0, msg: "Süper sette en fazla 3 hareket olabilir." }); return; }
        var tag = "ABCDEFGH".charAt(ssN++ % 8), n0 = day ? day.exercises.length : 0;
        parts.forEach(function (x) { one(ln, x.trim(), tag); });
        if (!day || day.exercises.length - n0 !== parts.length) { if (day) day.exercises.slice(n0).forEach(function (e) { delete e.ss; }); }   // biri hatalıysa süper set kurulmaz
        else trace.push({ line: ln, kind: "superset", n: parts.length });
        return;
      }
      one(ln, t0, null);
    });
    function one(ln, t, ss) {
      var fl = fold(t), nm = /^(not|note)\s*[:\-]\s*(.+)$/i.exec(t);
      if (nm) { if (day && day.exercises.length) day.exercises[day.exercises.length - 1].note = nm[2].trim().slice(0, 200); else if (day) day.note = nm[2].trim().slice(0, 500); else general.push(nm[2].trim()); trace.push({ line: ln, kind: "note" }); return; }
      var pn = noteOf(t, cat); if (pn.note && /\d/.test(pn.text)) { t = pn.text; fl = fold(t); } else pn.note = "";
      var fx = foreign(t); if (fx) { errors.push({ line: ln, text: t, msg: fx }); return; }
      var sr = /(\d{1,2})\s*(?:set)?\s*[x×*]\s*(\d{1,3}(?:\s*-\s*\d{1,3})?|max|tukenis|tükeniş)\b/i.exec(t)
        || /(\d{1,2})\s*set\b[^\d]*(\d{1,3}(?:\s*-\s*\d{1,3})?)\s*(?:tekrar|rep|reps)?\b/i.exec(t);
      var cm = /(\d{1,3})\s*(dk|dakika|min|minute|minutes)\b/i.exec(t);
      if (!sr && !cm) {
        var exact = idx.some(function (e) { return e.keys.indexOf(fl) >= 0; });
        if (exact && !isDay(fl)) { errors.push({ line: ln, text: t, msg: "Set × tekrar yazın (ör. “" + t + " 4x10”)." }); return; }
        if (isDay(fl) || !/\d/.test(t) || /:\s*$/.test(t)) { newDay(cleanTitle(t), ln, isDay(fl) ? t : null); return; }
        errors.push({ line: ln, text: t, msg: "Set × tekrar (ör. “Bench Press 4x10”) ya da süre (ör. “Eliptik 20 dk”) yazın." }); return;
      }
      if (!day) newDay("1. Gün", 0);
      var rest = (sr ? t.replace(sr[0], " ") : t.replace(cm[0], " ")).replace(/\b(set|tekrar|reps?)\b/gi, " ").replace(/[:=\-–,]+/g, " ").replace(/\s+/g, " ").trim();
      var ctx = day.hint.concat(groupsIn(fold(rest)));
      var e = matchEx(rest, idx, ctx), group, name, custom = false;
      if (e) { group = e.group; name = e.name; }
      else {
        var gs = groupsIn(fold(rest)); if (!gs.length) gs = day.hint;
        if (cm && !sr) gs = ["cardio"];
        if (gs.length !== 1 || !rest) { errors.push({ line: ln, text: t, msg: "Hareket listede bulunamadı: “" + rest + "”. Gün başlığına kas grubunu yazın (ör. “Pazartesi — Göğüs”) ya da listedeki adı kullanın." }); return; }
        group = gs[0]; name = rest.slice(0, 60); custom = true;
        warnings.push({ line: ln, text: t, msg: "“" + name + "” listede yok; " + group + " grubunda özel hareket olarak eklendi." });
      }
      if (day.exercises.length >= exMax) { errors.push({ line: ln, text: t, msg: "Bir güne en fazla " + exMax + " hareket eklenebilir." }); return; }
      if (day.exercises.some(function (x) { return fold(x.name) === fold(name); })) { errors.push({ line: ln, text: t, msg: "“" + name + "” bu güne zaten yazıldı; aynı hareket aynı güne iki kez eklenemez." }); return; }
      if (group === "cardio") {
        var min = cm ? Number(cm[1]) : null;
        if (!(min >= 1 && min <= 300)) { errors.push({ line: ln, text: t, msg: "Kardiyo için süre yazın (ör. “20 dk”)." }); return; }
        day.exercises.push({ group: group, name: name, custom: custom, minutes: min, note: pn.note }); if (ss) day.exercises[day.exercises.length - 1].ss = ss;
      } else {
        if (!sr) { errors.push({ line: ln, text: t, msg: "Set × tekrar yazın (ör. 4x10 ya da 3 set 8-12)." }); return; }
        var sets = Number(sr[1]), reps = fold(sr[2]).replace(/\s+/g, "");
        if (!(sets >= 1 && sets <= SMAX)) { errors.push({ line: ln, text: t, msg: "Set sayısı 1–" + SMAX + " olmalıdır." }); return; }
        var rm = /^(\d{1,3})(?:-(\d{1,3}))?$/.exec(reps), ok = function (x) { return x >= RMIN && x <= RMAX; };
        if (!rm || !ok(+rm[1]) || (rm[2] && (!ok(+rm[2]) || +rm[2] < +rm[1]))) { errors.push({ line: ln, text: t, msg: "Tekrar " + RMIN + "–" + RMAX + " arasında olmalıdır (ör. 10 veya 8-12)." }); return; }
        day.exercises.push({ group: group, name: name, custom: custom, sets: sets, reps: reps, note: pn.note }); if (ss) day.exercises[day.exercises.length - 1].ss = ss;
      }
      if (day.groups.indexOf(group) < 0) day.groups.push(group);
      trace.push({ line: ln, kind: "ex", name: name, group: group, custom: custom, sets: sr ? Number(sr[1]) : null, reps: sr ? fold(sr[2]).replace(/\s+/g, "") : null, minutes: cm ? Number(cm[1]) : null, note: pn.note });
      count++;
    }
    days.forEach(function (d) { if (!d.exercises.length && !d.note) warnings.push({ line: 0, text: d.title || "", msg: (d.titles || [d.title]).join(", ") + ": hareket yazılmadı; gün atlandı." }); });
    var kept = expandDays(days.filter(function (d) { return d.exercises.length || d.note; }), function (d, t) { return { title: t, groups: d.groups.slice(), exercises: JSON.parse(JSON.stringify(d.exercises)), note: d.note }; }, errors0);
    if (kept.length > daysMax) errors.push({ line: 0, text: "", msg: "En fazla " + daysMax + " antrenman günü yazılabilir." });
    // v37: her antrenman gününde en az MIN hareket (kardiyo dâhil)
    var EXMIN = cat.exercisesMin || 3;
    kept.forEach(function (d) { if (d.exercises.length && d.exercises.length < EXMIN) errors.push({ line: 0, text: d.title || "", msg: (d.title || "Gün") + ": her antrenman gününe en az " + EXMIN + " hareket yazın (şu an " + d.exercises.length + ")." }); });
    var out = kept.map(function (d, i) { return { title: d.title || (i + 1) + ". Gün", groups: d.groups, exercises: d.exercises, note: d.note }; });
    return { data: { days: out, note: general.join(" · ") }, errors: errors0, warnings: warnings, count: count, trace: trace };
  }

  // ------------------------------------------------------------------ SUPPLEMENT
  var SUPP_ALIAS = { "omega 3": "Omega-3 (Balık Yağı)", "omega3": "Omega-3 (Balık Yağı)", "balik yagi": "Omega-3 (Balık Yağı)", "fish oil": "Omega-3 (Balık Yağı)",
    "whey": "Whey Protein", "whey protein": "Whey Protein", "izolat": "Whey Protein İzolat", "whey izolat": "Whey Protein İzolat", "kazein": "Kazein",
    "kreatin": "Kreatin Monohidrat", "creatine": "Kreatin Monohidrat", "magnezyum": "Magnezyum (Sitrat / Bisglisinat)", "magnesium": "Magnezyum (Sitrat / Bisglisinat)",
    "d3": "Vitamin D3", "d vitamini": "Vitamin D3", "vitamin d": "Vitamin D3", "d3 k2": "Vitamin D3 + K2", "d3+k2": "Vitamin D3 + K2", "c vitamini": "Vitamin C", "vitamin c": "Vitamin C",
    "b12": "Vitamin B12", "b kompleks": "Vitamin B Complex", "b complex": "Vitamin B Complex", "vitamin b complex": "Vitamin B Complex", "b vitamin kompleks": "Vitamin B Complex", "b vitamini kompleksi": "Vitamin B Complex", "multi vitamin": "Multivitamin", "cinko": "Çinko", "zinc": "Çinko", "demir": "Demir", "potasyum": "Potasyum",
    "glutamin": "L-Glutamin", "karnitin": "L-Karnitin", "l karnitin": "L-Karnitin", "sitrulin": "L-Sitrülin Malat", "arjinin": "L-Arjinin", "kafein": "Kafein", "pre workout": "Pre-Workout",
    "elektrolit": "Elektrolit", "kolajen": "Kolajen", "collagen": "Kolajen", "probiyotik": "Probiyotik", "q10": "Koenzim Q10", "coq10": "Koenzim Q10", "zerdecal": "Zerdeçal (Kurkumin)", "kurkumin": "Zerdeçal (Kurkumin)",
    "psyllium": "Psyllium (Lif)", "melatonin": "Melatonin", "ashwagandha": "Ashwagandha", "nac": "NAC", "ala": "Alfa Lipoik Asit", "beta alanin": "Beta-Alanin", "taurin": "Taurin", "bcaa": "BCAA", "eaa": "EAA" };
  var UNIT_RX = /^(g|gr|gram|mg|mcg|µg|μg|iu|iu|ui|kapsul|kapsül|softgel|tablet|tb|olcek|ölçek|scoop|ml|damla)$/i;
  function unitOf(u) {
    var f = fold(u);
    if (/^(g|gr|gram)$/.test(f)) return "g"; if (f === "mg") return "mg"; if (/^(mcg|µg|μg)$/.test(f)) return "mcg"; if (/^(iu|ui)$/.test(f)) return "IU";
    if (/^(kapsul|softgel)$/.test(f)) return "kapsül"; if (/^(tablet|tb)$/.test(f)) return "tablet"; if (/^(olcek|scoop)$/.test(f)) return "ölçek"; if (f === "ml") return "mL"; if (f === "damla") return "damla";
    return null;
  }
  var WHEN = [["pre", /\b(antrenman oncesi|antrenmandan once|pre ?workout|pre)\b/], ["intra", /\b(antrenman sirasinda|antrenman esnasinda|intra)\b/], ["post", /\b(antrenman sonrasi|antrenmandan sonra|post ?workout|post)\b/],
    ["night", /\b(yatmadan once|yatarken|gece|night|bedtime)\b/], ["evening", /\b(aksam|evening)\b/], ["noon", /\b(ogle|ogleyin|noon|lunch)\b/], ["meal", /\b(ogunle|yemekle|yemekten sonra|with meal)\b/]];
  // v36: öğün yuvaları — Sabah (1. öğün) ve Son Öğün sabit, aradakiler 2.–7. öğün
  var ORD = { ikinci: 2, ucuncu: 3, dorduncu: 4, besinci: 5, altinci: 6, yedinci: 7 };
  var MEAL_SLOT_RX = /\b(iftar(?:da|ta)?|sahur(?:da|ta)?|son ogun(?:le|de|da)?|last meal|sabah kahvaltisi|kahvalti|breakfast|sabah|morning|ilk ogun(?:le|de|da)?|birinci ogun(?:le|de|da)?|1\s*\.?\s*ogun(?:le|de|da)?|ogun\s*1|meal\s*1|(\d{1,2})\s*\.?\s*ogun(?:le|de|da)?|ogun\s*(\d{1,2})|meal\s*(\d{1,2})|(ikinci|ucuncu|dorduncu|besinci|altinci|yedinci)\s+ogun(?:le|de|da)?)\b/g;
  function mealSlots(fl) {
    var out = [], bad = null, m; MEAL_SLOT_RX.lastIndex = 0;
    while ((m = MEAL_SLOT_RX.exec(fl))) {
      var w = m[1], n = m[2] || m[3] || m[4] || (m[5] && ORD[m[5]]);
      var k = /^(son ogun(le|de|da)?|last meal|iftar(da|ta)?)$/.test(w) ? "last" : n ? (+n >= 2 && +n <= 7 ? "m" + n : (bad = +n, null)) : "morning";
      if (k && out.indexOf(k) < 0) out.push(k);
    }
    return { keys: out, bad: bad };
  }
  var STATE_RX = /\b(ac karnina|ac karna|aclik|fasted|tok karnina|tok karna|tokluk|yemekle|ogunle|fed)\b/;
  function stateOf(fl) { return /\b(ac karnina|ac karna|aclik|fasted)\b/.test(fl) ? "fasted" : /\b(tok karnina|tok karna|tokluk|yemekle|ogunle|fed)\b/.test(fl) ? "fed" : null; }
  function timingOf(fl) {
    var ms = mealSlots(fl), when = ms.keys.slice(), rest = fl.replace(MEAL_SLOT_RX, " ");   // "2. öğünle" → 2. Öğün (ayrıca "öğünle" sayılmaz)
    WHEN.forEach(function (w) { if (w[1].test(rest) && when.indexOf(w[0]) < 0) when.push(w[0]); });
    return { when: when, bad: ms.bad };
  }
  function stripTiming(fl) {
    var r = fl.replace(MEAL_SLOT_RX, " ");
    WHEN.forEach(function (w) { r = r.replace(new RegExp(w[1].source, "g"), " "); });
    return r.replace(new RegExp(STATE_RX.source, "g"), " ").replace(/\b(once|sonra|ile)\b/g, " ").replace(/\s+/g, " ").trim();
  }
  // "Sabah tok karna:" · "2. Öğün" · "Son öğün: supp yok" — zaman başlığı (altındaki satırlar bu zamana yazılır)
  function headerOf(raw) {
    var fl = fold(raw); if (!fl) return null;
    var tm = timingOf(fl); if (!tm.when.length && !stateOf(fl) && !tm.bad) return null;
    var rest = stripTiming(fl).replace(/\b(supplement|supp|takviye)?\s*(yok|kullanilmaz|bos|none)\b/g, " ").replace(/\b(supplementleri|supplementler|takviyeler)\b/g, " ").replace(/[.\-–—]/g, " ").trim();
    if (rest) return null;
    return { when: tm.when, state: stateOf(fl), bad: tm.bad, none: /\b(yok|none)\b/.test(fl) };
  }
  function suppIndex(cat) {
    var idx = [];
    (cat.supps || []).forEach(function (g) { g.items.forEach(function (x) { idx.push({ group: g.key, name: x, keys: [fold(x), fold(x.replace(/\(.*?\)/g, ""))] }); }); });
    return idx;
  }
  function supplement(text, cat) {
    var idx = suppIndex(cat), byName = {}; idx.forEach(function (e) { byName[e.name] = e; });
    var foods = {}; (cat.foods || []).forEach(function (f) { foods[f.key] = f; });
    var UM = cat.suppUnitMap || {}, trace = [];
    var items = [], errors0 = [], warnings = [], general = [], count = 0, max = cat.itemsMax || 40, ctx = null, dctx = [], lastDay = false;   // v37: dctx = gün dizinleri (boş = her gün)
    function sameDays(a, b) { return a.length === b.length && a.every(function (x, i) { return x === b[i]; }); }
    function daysMeet(a, b) { return !a.length || !b.length || a.some(function (x) { return b.indexOf(x) >= 0; }); }
    var errors = { push: function (e) { errors0.push(e); trace.push({ line: e.line, kind: "error", msg: e.msg }); } };
    function setHeader(hd, ln, t) {
      if (hd.bad) { errors.push({ line: ln, text: t, msg: hd.bad + ". öğün yok: Sabah, 2.–7. öğün ve Son Öğün yazılabilir." }); ctx = null; return; }
      ctx = { when: hd.when, state: hd.state }; trace.push({ line: ln, kind: "slot", name: t.replace(/[:\s]+$/, "") });
    }
    function itemLine(ln, t, full) {
      var pn = noteOf(t, cat); t = pn.text;
      var fl = fold(t);
      var tm = timingOf(fl), when = tm.when;
      if (tm.bad) { errors.push({ line: ln, text: full, msg: tm.bad + ". öğün yok: Sabah, 2.–7. öğün ve Son Öğün yazılabilir." }); return; }
      if (!when.length && ctx) when = ctx.when.slice();
      var state = stateOf(fl) || (ctx && ctx.state) || "any";
      var tmx = /\bgunde\s*(\d)\b/.exec(fl) || /\b(\d)\s*(kez|defa|kere|times)\b/.exec(fl) || /\bx\s*(\d)\b/.exec(fl);
      var am = new RegExp(NUM + "\\s*(mg|mcg|µg|μg|iu|ui|g|gr|gram|kapsul|kapsül|softgel|tablet|tb|olcek|ölçek|scoop|ml|damla)\\b", "i").exec(t);
      var rest = fl.replace(/\bgunde\s*\d\b|\b\d\s*(kez|defa|kere|times)\b|\bx\s*\d\b/g, " ");
      if (am) rest = rest.replace(fold(am[0]), " ");
      rest = stripTiming(rest);
      var e = null, bestLen = 0;
      Object.keys(SUPP_ALIAS).forEach(function (a) { if (a.length > bestLen && has(rest, a) && byName[SUPP_ALIAS[a]]) { e = byName[SUPP_ALIAS[a]]; bestLen = a.length; } });
      idx.forEach(function (x) { x.keys.forEach(function (k) { if (k && k.length > bestLen && has(rest, k)) { e = x; bestLen = k.length; } }); });
      if (!e) {
        var it0 = itemOf(t), fm0 = (it0 && matchFood(it0.name, foods)) || matchFood(rest || t, foods);
        errors.push({ line: ln, text: full, msg: fm0 ? "Bu bir besin; supplement planına yazılamaz (Beslenme Programı bölümüne girin)." : exNameIn(fl, cat) ? "Bu bir hareket; supplement planına yazılamaz." : "Supplement listede bulunamadı: “" + (rest || t) + "”." }); return;
      }
      var amount = am ? numOf(am[1]) : null, unit = am ? unitOf(am[2]) : null, U = UM[e.name] || cat.suppUnits || ["g"];
      if (!am) { errors.push({ line: ln, text: full, msg: e.name + ": miktar ve birim yazın (ör. “" + e.name + " 5 " + U[0] + "”)." }); return; }
      if (!(amount > 0 && amount <= 100000)) { errors.push({ line: ln, text: full, msg: "Miktar geçersiz." }); return; }
      if (U.indexOf(unit) < 0) { errors.push({ line: ln, text: full, msg: e.name + " " + U.join(" / ") + " ile yazılır." }); return; }
      if (!when.length) { errors.push({ line: ln, text: full, msg: e.name + ": kullanım zamanını yazın (Sabah, 2. öğün … Son öğün, antrenman öncesi / sonrası, yatmadan önce) ya da üstüne zaman başlığı yazın." }); return; }
      var times = tmx ? Number(tmx[1]) : null;
      if (times !== null && !(times >= 1 && times <= 6)) { errors.push({ line: ln, text: full, msg: "Günde kullanım 1–6 olmalıdır." }); return; }
      var same = items.filter(function (x) { return x.name === e.name; });
      var clash = same.filter(function (x) { return daysMeet(x.days, dctx) && x.when.some(function (w) { return when.indexOf(w) >= 0; }); })[0];
      if (clash) { errors.push({ line: ln, text: full, msg: e.name + " aynı zamana iki kez yazılamaz." }); return; }
      // aynı supplement aynı miktar ve aynı açlık/tokluk durumuyla başka zamana yazıldıysa tek kalemde birleştirilir (ör. Sabah + 3. Öğün)
      var prev = same.filter(function (x) { return x.amount === amount && x.unit === unit && x.state === state && x.note === pn.note && sameDays(x.days, dctx); })[0];
      if (prev && !tmx) {
        when.forEach(function (w) { if (prev.when.indexOf(w) < 0) prev.when.push(w); });
        prev.times = Math.min(6, Math.max(prev.times + 1, prev.when.length));
        trace.push({ line: ln, kind: "supp", name: e.name, amount: amount, unit: unit, merged: true, note: pn.note });
        return;
      }
      if (items.length >= max) { errors.push({ line: ln, text: full, msg: "En fazla " + max + " kalem eklenebilir." }); return; }
      items.push({ group: e.group, name: e.name, amount: amount, unit: unit, times: Math.min(6, Math.max(times || 1, when.length)), state: state, when: when, days: dctx.slice(), note: pn.note });
      trace.push({ line: ln, kind: "supp", name: e.name, amount: amount, unit: unit, note: pn.note });
      count++;
    }
    lines(text).forEach(function (line, i) {
      var ln = i + 1, t = line.trim().replace(/^[\s•\-*–]+/, ""); if (!t) return;
      var nm = /^(not|note)\s*[:\-]\s*(.+)$/i.exec(t);
      if (nm) { if (items.length) items[items.length - 1].note = nm[2].trim().slice(0, 200); else general.push(nm[2].trim()); trace.push({ line: ln, kind: "note" }); return; }
      // v37: gün başlığı — "Pazartesi - Cuma", "Hafta sonu", "Pazartesi, Çarşamba" (altındaki supplementler yalnız o günlere); "Her gün" tümü
      var tf = fold(t);
      if (/^her gun\b/.test(tf) && !/\d/.test(t)) { dctx = []; ctx = null; trace.push({ line: ln, kind: "day", name: "Her gün" }); var rest0 = t.replace(/^\s*her\s+g[üu]n\s*[:\-–—]?\s*/i, ""); if (rest0) { var h0 = headerOf(rest0.replace(/:\s*$/, "")); if (h0) setHeader(h0, ln, rest0); } return; }
      var dl0 = isDay(tf) ? dayList(t.replace(/:\s*$/, "")) : null;
      if (dl0) {
        var tail = dl0.tail.replace(/^[\s:–—\-]+/, "").replace(/:\s*$/, "").trim(), hdT = tail ? headerOf(tail) : null;
        if (!tail || hdT) {
          var nd = dl0.days.map(function (x) { return WD_ORDER.indexOf(x); });
          if (lastDay && dctx.length) nd = dctx.concat(nd.filter(function (x) { return dctx.indexOf(x) < 0; }));   // art arda gün başlıkları birleşir
          nd.sort(); dctx = nd.length === 7 ? [] : nd; ctx = null; lastDay = !hdT;
          trace.push({ line: ln, kind: "day", name: dl0.days.join(", ") }); if (hdT) setHeader(hdT, ln, tail); return;
        }
      }
      lastDay = false;
      var hd = headerOf(t.replace(/:\s*$/, ""));
      if (hd) { setHeader(hd, ln, t); return; }
      // "Sabah tok karna: Vitamin D3 2000 IU, Omega-3 2 kapsül" — başlık ve kalemler aynı satırda
      var ci = t.indexOf(":"), hd2 = ci > 0 && headerOf(t.slice(0, ci));
      if (hd2) { setHeader(hd2, ln, t.slice(0, ci)); t.slice(ci + 1).split(/\s*[,;+]\s*(?![^()]*\))/).forEach(function (part) { if (part.trim()) itemLine(ln, part.trim(), t); }); return; }
      if (!/\d/.test(t) && /:\s*$/.test(t)) return;   // başlık satırı (ör. "Supplement programı:")
      itemLine(ln, t, t);
    });
    return { data: { items: items, note: general.join(" · ") }, errors: errors0, warnings: warnings, count: count, trace: trace };
  }

  /** v29: otomatik tamamlama — yazılan kelimelere uyan katalog adları (beslenme: besinler, antrenman: hareketler, supplement: supplementler). */
  function suggest(kind, q, cat) {
    var fq = fold(q); if (fq.length < 2) return [];
    var words = fq.split(" "), out = [];
    function hit(name, aliases) {
      var hay = [fold(name)].concat(aliases || []);
      return hay.some(function (x) { var xs = x.split(" "); return words.every(function (w) { return xs.some(function (y) { return y.indexOf(w) === 0; }); }); });
    }
    if (kind === "nutrition") (cat.foods || []).forEach(function (f) { if (hit(f.name, FOOD_ALIAS[f.key])) out.push({ key: f.key, name: f.name, kind: "food" }); });
    if (kind === "training") (cat.groups || []).forEach(function (g) { g.exercises.forEach(function (x) { if (hit(x)) out.push({ key: g.key, name: x, kind: "ex", icon: g.icon }); }); });
    if (kind === "supplement") (cat.supps || []).forEach(function (g) { g.items.forEach(function (x) { var al = Object.keys(SUPP_ALIAS).filter(function (a) { return SUPP_ALIAS[a] === x; }); if (hit(x, al)) out.push({ key: g.key, name: x, kind: "supp" }); }); });
    out.sort(function (a, b) { return (fold(a.name).indexOf(fq) === 0 ? 0 : 1) - (fold(b.name).indexOf(fq) === 0 ? 0 : 1) || a.name.length - b.name.length; });
    return out.slice(0, 7);
  }
  return { nutrition: nutrition, training: training, supplement: supplement, suggest: suggest, fold: fold, kinds: ["nutrition", "training", "supplement"] };
});
