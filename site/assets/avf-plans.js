/* AlpveFit — yapılandırılmış planlar: gösterim (üye paneli + uzman önizlemesi) ve oluşturucu (uzman / yönetici paneli).
   Katalog sunucudan gelir (GET /api/plan-catalog veya /api/admin/plan-catalog). Hesaplar (makro, hacim, mL, tablet) burada yalnız
   GÖSTERİM içindir; kaydedilen veri sunucuda ayrıca doğrulanır. Sistem doz önermez: tüm seçimleri ve değerleri planı hazırlayan uzman girer.
   Ön dolu gelen konsantrasyon / tablet mg / şişe mg değerleri ürün sunumudur (etiket bilgisi), uzman değiştirebilir. */
(function () {
  "use strict";
  var AVF = window.AVF, h = AVF.h;
  var CAT = null, catP = null;
  AVF.planCatalog = function (admin) {
    if (CAT) return Promise.resolve(CAT);
    if (!catP) catP = AVF.api("GET", (admin ? "/admin" : "") + "/plan-catalog").then(function (c) { CAT = c; return c; }, function (e) { catP = null; throw e; });
    return catP;
  };
  function nf(x, d) { if (x === null || x === undefined || !isFinite(x)) return "—"; try { return new Intl.NumberFormat(AVF.lang === "en" ? "en-US" : "tr-TR", { maximumFractionDigits: d === undefined ? 1 : d }).format(x); } catch (e) { return String(x); } }
  var LB = 453.59237;
  function EN() { return AVF.lang === "en"; }
  function T(x) { return AVF.t ? AVF.t(x) : x; }
  var Z = { g: 0, kcal: 0, p: 0, c: 0, f: 0, fib: 0 };
  function foodOf(k) { return (CAT.foods || []).filter(function (f) { return f.key === k; })[0]; }
  // v25: sebzeler yalnız lif sayılır (makro 0); fib = lif (g)
  // v29: basis "cooked" → haşlanmış (pişmiş) ağırlık; makro, çiğ eşdeğerden (ağırlık ÷ pişme verimi) hesaplanır
  function rawG(f, qty, basis) { return f.unit === "adet" ? qty * f.pieceG : basis === "cooked" && f.cook ? qty / f.cook : qty; }
  function macro(f, qty, basis) { var g = rawG(f, qty, basis), r = g / 100; return { g: g, kcal: f.kcal * r, p: f.protein * r, c: f.carb * r, f: f.fat * r, fib: (f.fiber || 0) * r }; }
  function sum(list) { return list.reduce(function (a, m) { return { g: a.g + m.g, kcal: a.kcal + m.kcal, p: a.p + m.p, c: a.c + m.c, f: a.f + m.f, fib: a.fib + (m.fib || 0) }; }, Z); }
  /** v25: HER ÜYEYE GİDEN, DEĞİŞTİRİLEMEZ NOT (katalogdan; planla saklanmaz) */
  // v29: sabit notlar listesi (simgeli); "short" ile beslenmede ilk 3 not, değerli notlarda tamamı
  AVF.fixedNote = function (all) {
    if (!CAT) return null;
    var list = CAT.fixedNotes || (CAT.fixedNote ? [["scale", CAT.fixedNote]] : []);
    if (!list.length) return null;
    if (!all) list = list.slice(0, 3);
    return h("div", { class: "pl-fixed", role: "note" }, h("span", { class: "tile" }, AVF.icon("alert")), h("div", null, h("b", { text: "Önemli notlar" }),
      h("ul", { class: "pl-fx" }, list.map(function (x) { return h("li", { class: x[2] === "warn" ? "warn" : "" }, AVF.icon(x[0]), h("span", { text: x[1] })); }))));
  };
  // v25: bugünün gün adı (beslenme / antrenman günlerinde bugünkü sekme açık gelir)
  var WD = [["pazar", "sunday"], ["pazartesi", "monday"], ["sali", "tuesday"], ["carsamba", "wednesday"], ["persembe", "thursday"], ["cuma", "friday"], ["cumartesi", "saturday"]];
  function foldTr(x) { return String(x || "").toLocaleLowerCase("tr").replace(/[çğıöşü]/g, function (c) { return { "ç": "c", "ğ": "g", "ı": "i", "ö": "o", "ş": "s", "ü": "u" }[c]; }); }
  function todayIndex(titles) {
    var w = WD[new Date().getDay()];
    for (var i = 0; i < titles.length; i++) { var f = " " + foldTr(titles[i]).replace(/[^a-z0-9]+/g, " ") + " "; if (f.indexOf(" " + w[0] + " ") >= 0 || f.indexOf(" " + w[1] + " ") >= 0) return i; }
    return -1;
  }
  /** Gün sekmeleri (üye görünümü): bugünün günü seçili gelir; yazdırmada tüm günler alt alta. */
  // v37: PDF'te içeriği aynı olan günler tek sayfada ("Pazartesi – Cuma"), farklı olanlar ayrı sayfada
  function dayRange(ts) {
    var W = WK(), ix = ts.map(function (t) { return W.indexOf(t); });
    var run = ix.every(function (x, k) { return x >= 0 && (k === 0 || x === ix[k - 1] + 1); });
    return ts.length > 2 && run ? T(ts[0]) + " – " + T(ts[ts.length - 1]) : ts.map(T).join(ts.length === 2 && run ? " – " : ", ");
  }
  AVF.dayGroups = function (titles, sigs) {
    var groups = [], by = {};
    titles.forEach(function (t, i) { var k = sigs ? sigs[i] : String(i); if (by[k]) by[k].titles.push(t); else { by[k] = { titles: [t], idx: i }; groups.push(by[k]); } });
    return groups;
  };
  function dayTabs(titles, renderDay, print, sigs) {
    if (print && sigs && titles.length > 1) {
      var gs = AVF.dayGroups(titles, sigs), merged = gs.some(function (g) { return g.titles.length > 1; });
      return [merged ? h("p", { class: "pr-merge" }, AVF.icon("info"), h("span", { "data-notr": "", text: T("Aynı olan günler tek sayfada birleştirildi") + ": " + gs.filter(function (g) { return g.titles.length > 1; }).map(function (g) { return dayRange(g.titles); }).join(" · ") })) : null]
        .concat(gs.map(function (g, k) { return h("div", { class: "pr-page" + (k ? " brk" : "") }, h("h3", { class: "pl-dayh", "data-notr": "", text: dayRange(g.titles) }), renderDay(g.idx)); }));
    }
    if (print || titles.length < 2) return titles.map(function (t, i) { return [titles.length > 1 ? h("h3", { class: "pl-dayh", "data-notr": "", text: t }) : null, renderDay(i)]; });
    var today = todayIndex(titles), cur = Math.max(0, today), body = h("div");
    var bar = h("div", { class: "pl-days", role: "tablist", "aria-label": "Günler" });
    function paint() {
      AVF.mount(bar, titles.map(function (t, i) {
        return h("button", { type: "button", role: "tab", class: "pl-day" + (i === cur ? " on" : ""), "aria-selected": String(i === cur), onclick: function () { cur = i; paint(); } },
          h("span", { "data-notr": "", text: t }), i === today ? h("small", { text: "Bugün" }) : null);
      }));
      AVF.mount(body, renderDay(cur));
    }
    paint();
    return [bar, body];
  }
  // v37: oruç tutan üyenin planında (data.fast) öğünler Sahur ve İftar
  function mealName(i, n, fast) { var F = CAT.fastMeals || ["Sahur", "İftar"]; if (fast) return i === 0 ? F[0] : F[1]; return i === 0 ? CAT.firstMeal : i === n - 1 && n > 1 ? CAT.lastMeal : (EN() ? "Meal " + (i + 1) : (i + 1) + ". Öğün"); }
  function groupOf(k) { return (CAT.groups || []).filter(function (g) { return g.key === k; })[0]; }
  function phGroup(k) { return (CAT.pharma || []).filter(function (g) { return g.key === k; })[0]; }
  function label(list, k) { var x = (list || []).filter(function (a) { return a[0] === k; })[0]; return x ? x[1] : k; }
  function short(name) { return name.replace(" Antrenmanı", "").replace(" Egzersizi", ""); }
  function repsAvg(r) { var m = /^(\d+)(?:-(\d+))?$/.exec(String(r || "")); return m ? (m[2] ? (Number(m[1]) + Number(m[2])) / 2 : Number(m[1])) : 0; }

  /** Supplement kaleminin günlük makrosu (yalnız kalori içeren ve birimi grama çevrilebilen kalemler; tipik değer). */
  AVF.suppMacro = function (it) {
    var M = CAT.suppMacros && CAT.suppMacros[it.name]; if (!M || !it.amount) return null;
    var g = it.unit === "g" ? it.amount : it.unit === "mg" ? it.amount / 1000 : M.unitG && M.unitG[it.unit] ? it.amount * M.unitG[it.unit] : null;
    if (g === null) return null;
    var t = (it.times || 1) * g, r = t / 100;
    return { g: t, kcal: M.m[0] * r, p: M.m[1] * r, c: M.m[2] * r, f: M.m[3] * r };
  };
  function suppTotal(d) { return d && d.items ? sum(d.items.map(AVF.suppMacro).filter(Boolean)) : Z; }
  /** Farmakoloji hesabı: enjektablda uygulama başına mL; oralde tablet sayısı; peptitte konsantrasyon, mL ve U-100 ünite; haftalık toplam. */
  AVF.pharmaCalc = function (it) {
    var g = phGroup(it.group) || {}, out = {}, per = CAT.freqPerWeek[it.freq];
    if (it.dose && per) { out.weekly = it.dose * per; out.daily = out.weekly / 7; }   // v37: günlük ortalama (haftalık toplam ÷ 7)
    var mg = it.dose ? (it.unit === "mcg" ? it.dose / 1000 : it.unit === "mg" ? it.dose : null) : null, conc = null;
    if (g.mode === "inj" && it.conc) conc = it.conc;
    if (g.mode === "pep" && it.vialMg && it.bacMl) {
      conc = it.vialMg / it.bacMl; out.conc = conc;
      var info = CAT.pharmaInfo[it.name]; if (info && info[2] === "IU" && it.unit === "IU") { out.ml = it.dose / conc; out.units = out.ml * 100; return out; }
    }
    if (conc && mg) { out.ml = mg / conc; out.units = out.ml * 100; }
    if (g.mode === "oral" && it.tabMg && mg) out.tabs = mg / it.tabMg;
    return out;
  };

  // ------------------------------------------------------------------ ortak parçalar
  function macroBar(t, big) {
    return h("div", { class: "mbar" + (big ? " big" : "") },
      h("span", { class: "mb-k" }, AVF.icon("flame"), h("b", { "data-notr": "", text: nf(t.kcal, 0) }), h("small", { text: "kcal" })),
      h("span", { class: "mb-p" }, h("i", { class: "dot p" }), h("small", { text: "Protein" }), h("b", { "data-notr": "", text: nf(t.p) + " g" })),
      h("span", { class: "mb-c" }, h("i", { class: "dot c" }), h("small", { text: "Karbonhidrat" }), h("b", { "data-notr": "", text: nf(t.c) + " g" })),
      h("span", { class: "mb-f" }, h("i", { class: "dot f" }), h("small", { text: "Yağ" }), h("b", { "data-notr": "", text: nf(t.f) + " g" })));
  }
  function qtyText(f, qty, basis) {
    if (f.unit === "adet") return qty + (EN() ? " pcs" : " adet") + " · ≈ " + nf(qty * f.pieceG, 0) + " g";
    if (basis === "cooked" && f.cook) return nf(qty, 1) + " g · " + nf(qty / LB, 2) + " lbs · ≈ " + nf(qty / f.cook, 0) + (EN() ? " g raw" : " g çiğ");
    return nf(qty, 1) + " g · " + nf(qty / LB, 2) + " lbs";
  }
  function mtxt(mc) { return nf(mc.kcal, 0) + " kcal · P " + nf(mc.p) + (EN() ? " · C " : " · K ") + nf(mc.c) + (EN() ? " · F " : " · Y ") + nf(mc.f); }
  function noteBox(t) { return t ? h("p", { class: "pl-note" }, AVF.icon("notes"), h("span", { "data-notr": "", text: t })) : null; }
  function stat(icon, k, v) { return h("span", { class: "pl-st" }, AVF.icon(icon), h("small", { text: k }), h("b", { "data-notr": "", text: v })); }
  /** Yeniden çizimde sayfa kaymasın: kabın yüksekliği korunur, kaydırma konumu geri yüklenir. */
  function keepScroll(el, fn) {
    var y = window.scrollY, hgt = el.offsetHeight;
    el.style.minHeight = hgt + "px";
    try { fn(); } finally { el.style.minHeight = ""; if (Math.abs(window.scrollY - y) > 1) window.scrollTo(0, y); }
  }
  function reveal(el) { if (!el) return; var r = el.getBoundingClientRect(); if (r.top < 70 || r.bottom > window.innerHeight) el.scrollIntoView({ block: "nearest", behavior: "smooth" }); }

  // ================================================================== GÖSTERİM
  /** ctx: { supp: supplement planı verisi } — beslenmede supplement makroları genel tabloya eklenir. */
  AVF.planDataView = function (kind, d, ctx) {
    if (!d || !CAT) return null;
    var V = { nutrition: nutritionView, training: trainingView, supplement: suppView, pharmacology: pharmaView, notes: notesView }[kind];
    return V ? h("div", { class: "pl-view" }, V(d, ctx || {}), noteBox(d.note)) : null;
  };
  function nutritionView(d, ctx) {
    var days = d.days || [{ title: "", meals: d.meals || [], note: "" }];
    return [AVF.fixedNote(), nutSummary(days, ctx.supp, ctx.print), dayTabs(days.map(function (x, i) { return x.title || (days.length > 1 ? (i + 1) + ". Gün" : T("Her gün")); }), function (i) { return nutritionDay(days[i], Object.assign({}, ctx, { target: d.target, fast: d.fast }), "n" + i); }, ctx.print,
      days.map(function (x) { return JSON.stringify([x.meals, x.note || ""]); })), ctx.print ? null : shoppingList(days)];
  }
  // v29: öğünler tek tek açılıp kapanır (üye ve uzman önizlemesi); yazdırmada hepsi açık
  var mealOpen = {};
  function foldCard(key, open0, headKids, bodyKids, print) {
    if (print) return h("section", { class: "pl-card" }, h("div", { class: "pl-h" }, headKids), bodyKids);
    var open = mealOpen[key] === undefined ? open0 !== false : mealOpen[key], body = h("div", { class: "pl-fb" }, bodyKids);
    var head = h("button", { type: "button", class: "pl-h pl-fh", "aria-expanded": String(open), onclick: function () { open = !open; mealOpen[key] = open; sec.classList.toggle("shut", !open); head.setAttribute("aria-expanded", String(open)); } }, headKids, AVF.icon("chev", "pl-fc"));
    var sec = h("section", { class: "pl-card pl-fold" + (open ? "" : " shut") }, head, body);
    sec._set = function (v) { open = v; mealOpen[key] = v; sec.classList.toggle("shut", !v); head.setAttribute("aria-expanded", String(v)); };
    return sec;
  }
  function allToggle(cards) {
    if (cards.length < 2) return null;
    return h("div", { class: "pl-tog" }, h("button", { type: "button", class: "lnk sm", onclick: function () { cards.forEach(function (c) { c._set && c._set(true); }); } }, AVF.icon("plus", "bico"), h("span", { text: "Tümünü aç" })),
      h("button", { type: "button", class: "lnk sm", onclick: function () { cards.forEach(function (c) { c._set && c._set(false); }); } }, AVF.icon("x", "bico"), h("span", { text: "Tümünü kapat" })));
  }
  function basisChip(f, it) {
    if (f.unit === "adet" || f.fiberOnly && !f.cook) return null;
    var c = it.basis === "cooked";
    return h("span", { class: "pl-bas" + (c ? " cooked" : "") }, AVF.icon(c ? "flame" : "scale"), h("span", { text: c ? "Haşlanmış ağırlık · pişmiş hâliyle tartın" : "Çiğ ağırlık" }));
  }
  function nutritionDay(dy, ctx, dkey) {
    var n = dy.meals.length, all = [], prot = AVF.proteinSupps(ctx.supp, dy.title, n), extra = prot.filter(function (p) { return p.meal < 0; });
    var meals = dy.meals.map(function (m, i) {
      var rows = m.items.map(function (it) { var f = foodOf(it.food); if (!f) return null; var mc = macro(f, it.qty, it.basis); all.push(mc); return { f: f, it: it, mc: mc }; }).filter(Boolean);
      var pm = prot.filter(function (p) { return p.meal === i; }).map(function (p) { return intakeMacro(p.it); }).filter(Boolean);
      var t = sum(rows.map(function (r) { return r.mc; }).concat(pm));
      return foldCard((dkey || "d") + ":" + i, true, [h("span", { class: "tile" }, AVF.icon(i === 0 ? "sun" : i === n - 1 && n > 1 ? "moon" : "utensils")), h("div", null, h("b", { text: mealName(i, n, ctx && ctx.fast) }), h("small", { class: "pl-kc", "data-notr": "", text: nf(t.kcal, 0) + " kcal · " + rows.length + (EN() ? " items" : " besin") + (pm.length ? " + " + pm.length + " supplement" : "") + (t.fib ? " · " + nf(t.fib) + (EN() ? " g fibre" : " g lif") : "") }))],
        [h("ul", { class: "pl-list" }, prot.filter(function (p) { return p.meal === i; }).map(protRow).concat(rows.map(function (r) {
          return h("li", { class: r.it.basis === "cooked" ? "pl-ck" : null }, h("span", { class: "pl-n" }, AVF.glyph("food", r.f.key), h("span", { text: r.f.name })),
            h("b", { class: "pl-q", "data-notr": "", text: qtyText(r.f, r.it.qty, r.it.basis) }), basisChip(r.f, r.it), h("small", { class: "pl-m", "data-notr": "", text: r.f.fiberOnly ? fibTxt(r.mc) : mtxt(r.mc) }), r.it.note ? h("small", { class: "pl-in" }, AVF.icon("notes"), h("span", { "data-notr": "", text: r.it.note })) : null);
        }))), macroBar(t), noteBox(m.note)], ctx.print);
    });
    meals = [allToggle(meals)].concat(meals);
    // öğün dışı zamanlardaki (antrenman sonrası, yatmadan önce…) protein supplementi: öğünlerin altında ayrı kutuda
    if (extra.length) meals.push(h("section", { class: "pl-card pl-psup-box" }, h("div", { class: "pl-h" }, h("span", { class: "tile" }, AVF.icon("egg")), h("div", null, h("b", { text: "Öğün dışı protein supplementi" }), h("small", { class: "pl-kc", text: "Supplement planınızdan — hatırlatma" }))),
      h("ul", { class: "pl-list" }, extra.map(function (p) { var x = CAT.suppWhen.filter(function (q) { return q[0] === p.w; })[0]; var r = protRow(p); r.insertBefore(h("small", { class: "pl-m", "data-notr": "", text: T(x ? x[1] : p.w) }), r.children[2]); return r; }))));
    // v38: günlük toplam = besinler + o gün alınan kalorili supplementler (whey, karbonhidrat tozu, yağ asitleri…)
    var C = dayCalc(dy, ctx.supp), food = C.food, hasSupp = C.supp.kcal > 0;
    return [h("div", { class: "pl-total" }, h("b", { class: "pl-tt", text: hasSupp ? "Günlük toplam (besin + supplement)" : "Günlük toplam" }), macroBar(C.total, true), targetDiff(C.total, ctx.target),
      food.fib ? h("div", { class: "pl-fib" }, AVF.icon("leaf"), h("small", { text: "Toplam lif (yeşillik ve serbest sebzeler makroya eklenmez)" }), h("b", { "data-notr": "", text: nf(food.fib) + " g" })) : null,
      hasSupp ? h("div", { class: "pl-sup" }, h("small", { text: "Besinlerden" }), macroBar(food)) : null,
      hasSupp ? h("div", { class: "pl-sup" }, h("small", { "data-notr": "", text: T("Supplementlerden (tipik değer)") + ": " + C.sups.map(function (x) { return T(x.it.name) + " " + nf(x.it.amount * (x.it.times || 1), 3) + " " + T(x.it.unit); }).join(" · ") }), macroBar(C.supp)) : null,
      h("small", { class: "hint", text: "Aksi belirtilmedikçe besinler çiğ (pişirilmeden önceki) ağırlıktır; haşlanmış ağırlıkla yazılanların değeri çiğ karşılığından hesaplanır. Besin değerleri: USDA FoodData Central." })), meals, noteBox(dy.note)];
  }
  // ---- v38: gün hesabı (besin + o güne düşen supplementler) ve toplam değerler özeti
  function suppForDay(sd, title) {
    if (!sd || !sd.items) return [];
    var di = WK().indexOf(title);
    return sd.items.filter(function (it) { return !(it.days && it.days.length && di >= 0 && it.days.indexOf(di) < 0); });
  }
  function dayCalc(dy, sd) {
    var all = [];
    (dy.meals || []).forEach(function (m) { (m.items || []).forEach(function (it) { var f = foodOf(it.food); if (f) all.push(macro(f, it.qty, it.basis)); }); });
    var food = sum(all), its = suppForDay(sd, dy.title), sups = [], micros = [];
    its.forEach(function (it) { var mc = AVF.suppMacro(it); if (mc) sups.push({ it: it, mc: mc }); else if (it.amount) micros.push(it); });
    var supp = sum(sups.map(function (x) { return x.mc; }));
    // mikro besinler: besinlerden (USDA, 100 g için) + kalorili supplementlerden (whey sodyumu, omega-3 EPA / DHA)
    var mic = {}, miss = {};
    (dy.meals || []).forEach(function (m) { (m.items || []).forEach(function (it) {
      var f = foodOf(it.food); if (!f || !f.micro) return; var g = rawG(f, it.qty, it.basis);
      (CAT.microKeys || []).forEach(function (mk, i) { var v = f.micro[i]; if (v === null || v === undefined) { if (g > 0) miss[mk[0]] = true; return; } mic[mk[0]] = (mic[mk[0]] || 0) + v * g / 100; });
    }); });
    var smic = {};
    sups.forEach(function (x) { var M = CAT.suppMacros[x.it.name]; if (M && M.micro) Object.keys(M.micro).forEach(function (k) { smic[k] = (smic[k] || 0) + M.micro[k] * x.mc.g / 100; }); });
    return { food: food, supp: supp, total: sum([food, supp]), sups: sups, micros: micros, mic: mic, smic: smic, miss: miss, sig: its.map(function (it) { return [it.name, it.amount, it.unit, it.times].join("|"); }).join(",") };
  }
  /** Mikro listesi: [{ name, unit, amt }] — aynı ürün birleştirilir. v44: içeriği etiketten bilinen kombine ürün (Vitamin B Complex)
   *  adet olarak girildiyse etken maddelerine açılır; her biri alınan adetle çarpılır ve aynı adlı tekil vitaminle toplanır. */
  function microAdd(acc, it, mult) {
    var L = CAT.suppLabels && CAT.suppLabels[it.name];
    if (L && L.per.indexOf(it.unit) >= 0) {
      L.items.forEach(function (c) { microAdd(acc, { name: c[0], unit: c[2], amount: c[1] * it.amount, times: it.times }, mult); });
      return;
    }
    var k = it.name + "|" + it.unit, x = acc[k] || (acc[k] = { name: it.name, unit: it.unit, amt: 0, ord: Object.keys(acc).length });
    x.amt += it.amount * (it.times || 1) * mult;
  }
  function vadd(a, b, k) { Object.keys(b || {}).forEach(function (x) { a[x] = (a[x] || 0) + b[x] * (k === undefined ? 1 : k); }); return a; }
  function microFmt(v, u) { return nf(v, v >= 100 ? 0 : v >= 10 ? 1 : 2) + " " + u; }
  /** Mikro besin tablosu (lif + 11 mikro + EPA/DHA) ve supplement planındaki diğer miktarlar. */
  function microList(acc, fib, mic, miss) {
    var rows = Object.keys(acc).map(function (k) { return acc[k]; }).sort(function (a, b) { return a.ord - b.ord; });
    var nut = [h("li", null, AVF.icon("leaf"), h("span", { class: "ns-n", text: "Lif" }), h("b", { "data-notr": "", text: nf(fib || 0) + " g" }))];
    (CAT.microKeys || []).forEach(function (mk) { var v = (mic || {})[mk[0]] || 0, part = miss && miss[mk[0]];
      nut.push(h("li", part ? { title: T("Bazı besinlerde bu değer için kaynak verisi yok; toplam eksik olabilir.") } : null, h("span", { class: "ns-n", text: mk[1] }), h("b", { "data-notr": "", text: microFmt(v, mk[2]) + (part ? " *" : "") }))); });
    (CAT.suppMicroKeys || []).forEach(function (mk) { var v = (mic || {})[mk[0]]; if (v > 0) nut.push(h("li", null, h("span", { class: "ns-n", text: mk[1] }), h("b", { "data-notr": "", text: microFmt(v, mk[2]) }))); });
    return [h("ul", { class: "ns-mic ns-nut" }, nut),
      rows.length ? h("div", { class: "ns-sp" }, h("small", { class: "ns-st", text: "Supplement planından" }), h("ul", { class: "ns-mic" },
        rows.map(function (r) { return h("li", null, AVF.suppGlyph(CAT, r.name), h("span", { class: "ns-n", text: r.name }), h("b", { "data-notr": "", text: nf(r.amt, 2) + " " + T(r.unit) })); }))) : null];
  }
  function nutSummary(days, sd, print) {
    var titles = days.map(function (x, i) { return x.title || (days.length > 1 ? (i + 1) + ". Gün" : T("Her gün")); });
    var calcs = days.map(function (dy) { return dayCalc(dy, sd); });
    if (!calcs.some(function (c) { return c.total.kcal > 0; })) return null;
    var groups = AVF.dayGroups(titles, days.map(function (x, i) { return JSON.stringify([x.meals, calcs[i].sig]); }));
    var W = WK(), weekdays = days.length > 1 && titles.every(function (t) { return W.indexOf(t) >= 0; }), single = days.length === 1;
    // haftalık: hafta günleriyle yazılmış planda her gün bir kez; tek günlük planda besin × 7, supplement × haftada alındığı gün; diğerlerinde ortalama gün × 7
    var wk = [], wMic = {}, wFib = 0, note = "", wM = {}, wMiss = {};
    calcs.forEach(function (c) { Object.keys(c.miss).forEach(function (k) { wMiss[k] = true; }); });
    if (single) {
      var c0 = calcs[0];
      wk.push(sum([c0.food, c0.food, c0.food, c0.food, c0.food, c0.food, c0.food]));
      c0.sups.forEach(function (x) { var n = x.it.days && x.it.days.length ? x.it.days.length : 7; for (var k = 0; k < n; k++) wk.push(x.mc); });
      c0.micros.forEach(function (it) { microAdd(wMic, it, it.days && it.days.length ? it.days.length : 7); });
      wFib = c0.food.fib * 7; vadd(wM, c0.mic, 7);
      c0.sups.forEach(function (x) { var M = CAT.suppMacros[x.it.name], n = x.it.days && x.it.days.length ? x.it.days.length : 7; if (M && M.micro) Object.keys(M.micro).forEach(function (k) { wM[k] = (wM[k] || 0) + M.micro[k] * x.mc.g / 100 * n; }); });
      if (suppForDay(sd, "").some(function (it) { return it.days && it.days.length && it.days.length < 7; })) note = T("Yalnız belirli günlerde alınan supplementler haftalık toplama o gün sayısı kadar eklendi.");
    } else if (weekdays) {
      calcs.forEach(function (c) { wk.push(c.total); wFib += c.food.fib; vadd(vadd(wM, c.mic), c.smic); c.micros.forEach(function (it) { microAdd(wMic, it, 1); }); });
      if (days.length < 7) note = EN() ? "Weekly total covers the " + days.length + " days in your plan." : "Haftalık toplam plandaki " + days.length + " günü kapsar.";
    } else {
      var k7 = 7 / days.length;
      calcs.forEach(function (c) { var t = c.total; wk.push({ g: t.g * k7, kcal: t.kcal * k7, p: t.p * k7, c: t.c * k7, f: t.f * k7, fib: 0 }); wFib += c.food.fib * k7; vadd(vadd(wM, c.mic, k7), c.smic, k7); c.micros.forEach(function (it) { microAdd(wMic, it, k7); }); });
      note = T("Plan günleri hafta günlerine bağlı olmadığından haftalık değer ortalama günle hesaplandı.");
    }
    var weekly = sum(wk);
    var boxes = groups.map(function (g) {
      var c = calcs[g.idx], mic = {}; c.micros.forEach(function (it) { microAdd(mic, it, 1); });
      var head = groups.length === 1 && days.length === 1 ? T("Her gün") : dayRange(g.titles) + (g.titles.length > 1 ? " · " + g.titles.length + (EN() ? " days" : " gün") : "");
      return h("div", { class: "ns-box" }, h("div", { class: "ns-h" }, AVF.icon("sun"), h("b", { "data-notr": "", text: head }), h("small", { text: "Günlük" })), macroBar(c.total),
        c.supp.kcal > 0 ? h("small", { class: "ns-src", "data-notr": "", text: T("Besin") + " " + nf(c.food.kcal, 0) + " kcal + " + T("Supplement") + " " + nf(c.supp.kcal, 0) + " kcal" }) : null,
        microList(mic, c.food.fib, vadd(vadd({}, c.mic), c.smic), c.miss));
    });
    var wbox = h("div", { class: "ns-box wk" }, h("div", { class: "ns-h" }, AVF.icon("calendar"), h("b", { text: "Haftalık toplam" }), h("small", { text: "7 gün" })), macroBar(weekly, true), microList(wMic, wFib, wM, wMiss), note ? h("small", { class: "hint", text: note }) : null);
    return h("section", { class: "pl-card ns-sum" + (print ? " pr" : "") },
      h("div", { class: "pl-h" }, h("span", { class: "tile" }, AVF.icon("chart")), h("div", null, h("b", { text: "Toplam besin değerleri" }),
        h("small", { class: "pl-kc", text: groups.length > 1 ? "Günlük ve haftalık · farklı beslenen günler ayrı kutularda" : "Günlük ve haftalık · besin + supplement" }))),
      h("div", { class: "ns-grid" }, boxes, wbox),
      h("small", { class: "hint", text: "Besinlerin makro ve mikro değerleri USDA FoodData Central'dan (100 g çiğ ağırlık için). Whey: Scitec Nutrition 100% Whey Protein Professional etiketi; omega-3: Nature's Supreme Omega 3 1000 mg etiketi (EPA / DHA); B vitaminleri: Nature's Supreme Vitamin B Complex etiketi. Supplement planınızdaki vitamin ve mineraller ayrıca, etiket miktarıyla listelenir; besin toplamına eklenmez. * işaretli değerlerde bazı besinler için kaynak verisi yoktur." }));
  }
  // ---- v31: haftalık alışveriş listesi — plandaki gramajlar toplanır; haşlanmış yazılanlar çiğ karşılığına çevrilir (market çiğ satar).
  // Tek günlük plan 7 gün sayılır; günlere bölünmüş planda her gün haftada bir kez sayılır.
  AVF.shoppingList = function (days) {
    var mult = days.length === 1 ? 7 : 1, acc = {};
    days.forEach(function (dy) { (dy.meals || []).forEach(function (m) { (m.items || []).forEach(function (it) {
      var f = foodOf(it.food); if (!f || !(Number(it.qty) > 0)) return;
      var q = Number(it.qty) * mult, g = f.unit === "adet" ? q : it.basis === "cooked" && f.cook ? q / f.cook : q;
      (acc[f.key] = acc[f.key] || { f: f, q: 0 }).q += g;
    }); }); });
    return (CAT.foodGroups || []).map(function (gr) {
      var rows = Object.keys(acc).map(function (k) { return acc[k]; }).filter(function (r) { return r.f.group === gr[0]; }).sort(function (a, b) { return b.q - a.q; });
      return rows.length ? { key: gr[0], name: gr[1], icon: gr[2], rows: rows } : null;
    }).filter(Boolean);
  };
  function shopQty(f, q) {
    if (f.unit === "adet") return Math.ceil(q) + (EN() ? " pcs" : " adet");
    var g = Math.ceil(q / 10) * 10;
    return (g >= 1000 ? nf(g / 1000, 2) + " kg" : nf(g, 0) + " g") + " · " + nf(g / LB, 2) + " lbs";
  }
  function shoppingList(days) {
    var groups = AVF.shoppingList(days); if (!groups.length) return null;
    var lines = [];
    var body = groups.map(function (gr) {
      lines.push(T(gr.name) + ":");
      return h("div", { class: "sh-g" }, h("b", { class: "sh-h" }, AVF.icon(gr.icon), h("span", { text: gr.name })),
        h("ul", { class: "pl-list sh-l" }, gr.rows.map(function (r) {
          var qt = shopQty(r.f, r.q); lines.push("- " + T(r.f.name) + ": " + qt);
          return h("li", null, h("span", { class: "pl-n" }, AVF.glyph("food", r.f.key), h("span", { text: r.f.name })), h("b", { class: "pl-q", "data-notr": "", text: qt }));
        })));
    });
    var copy = h("button", { type: "button", class: "btn sm ghost", onclick: function () {
      var txt = T("Haftalık alışveriş listesi") + "\n\n" + lines.join("\n");
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(function () { AVF.toast(T("Liste kopyalandı.")); }, function () { AVF.toast(T("Kopyalanamadı.")); });
    } }, AVF.icon("copy", "bico"), h("span", { text: "Listeyi kopyala" }));
    var card = foldCard("shop", false, [h("span", { class: "tile" }, AVF.icon("clipboard")), h("div", null, h("b", { text: "Haftalık alışveriş listesi" }),
      h("small", { class: "pl-kc", "data-notr": "", text: days.length === 1 ? T("Planınızın 7 günlük toplamı, çiğ ağırlıkla") : EN() ? "Total for the " + days.length + " days in your plan, raw weight" : "Plandaki " + days.length + " günün toplamı, çiğ ağırlıkla" }))],
      [h("div", { class: "sh-b" }, body), h("small", { class: "hint", text: "Haşlanmış ağırlıkla yazılan besinler çiğ karşılığına çevrildi; miktarlar 10 g'a yukarı yuvarlandı. Sebze ve meyvede biraz pay bırakın." }), h("div", { class: "row" }, copy)]);
    card.classList.add("pl-shop"); return card;
  }
  function fibTxt(mc) { return (EN() ? "Fibre " : "Lif ") + nf(mc.fib) + " g" + (EN() ? " · no macros counted" : " · makroya eklenmez"); }
  function trainingView(d, ctx) {
    return dayTabs(d.days.map(function (x) { return x.title; }), function (i) { return trainingDay(d.days[i], ctx); }, ctx && ctx.print, d.days.map(function (x) { return JSON.stringify([x.exercises, x.note || "", x.groups]); }));
  }
  function trainingDay(dy, ctx) {
    var canLog = ctx && ctx.log && !ctx.print && AVF.workoutButton;   // v32: antrenman kaydı (yalnız üyenin kendi panelinde)
    return (function () {
      var sets = 0, reps = 0, perG = {}, cardio = 0;
      dy.exercises.forEach(function (e) { if (e.group === "cardio") { cardio += e.minutes || 0; return; } sets += e.sets; reps += e.sets * repsAvg(e.reps); perG[e.group] = (perG[e.group] || 0) + e.sets; });
      return h("section", { class: "pl-card" },
        h("div", { class: "pl-h" }, h("span", { class: "tile" }, AVF.icon("dumb")), h("div", { style: "flex:1;min-width:0" }, h("b", { "data-notr": "", text: dy.title }), h("small", { text: dy.groups.map(function (k) { var g = groupOf(k); return g ? short(g.name) : k; }).join(" · ") })),
          // v41: canlı antrenman modu (yalnız üyenin kendi panelinde)
          canLog && AVF.liveWorkout && dy.exercises.some(function (e) { return e.group !== "cardio"; }) ? h("button", { type: "button", class: "btn sm pl-live", onclick: function () { AVF.liveWorkout(dy); } }, AVF.icon("play", "bico"), h("span", { text: "Antrenmanı başlat" })) : null),
        // v36: günün kas grupları — her grup için çalışan bölgesi işaretli vücut simgesi
        dy.groups.length ? h("div", { class: "tg-row", role: "list", "aria-label": T("Bu günün kas grupları") }, dy.groups.map(function (k) {
          var g = groupOf(k), sets = 0, n = 0; dy.exercises.forEach(function (e) { if (e.group === k) { n++; sets += e.sets || 0; } });
          return h("span", { class: "tg", role: "listitem", "data-g": k }, AVF.muscleIcon ? AVF.muscleIcon(k, 26) : AVF.icon(g ? g.icon : "dumb"),
            h("span", null, h("b", { text: g ? short(g.name) : k }), h("small", { "data-notr": "", text: k === "cardio" ? n + (EN() ? " exercise(s)" : " egzersiz") : n + (EN() ? " exercises · " : " hareket · ") + sets + (EN() ? " sets" : " set") })));
        })) : null,
        (function () {
          // v37: süper set — art arda, aynı harfli hareketler bir kutuda; her biri kendi set × tekrarıyla
          var lis = dy.exercises.map(function (e) {
          var g = groupOf(e.group);
          return h("li", { class: e.ss ? "pl-ssi" : null }, h("span", { class: "pl-n" }, h("span", { class: "gly t-s mi" }, AVF.muscleIcon ? AVF.muscleIcon(e.group, 16) : AVF.icon(g ? g.icon : "dumb", "gly-s")), h("span", { "data-notr": "", text: e.name }), AVF.moveButton ? AVF.moveButton(e.name, e.group) : null),
            h("b", { class: "pl-q big", "data-notr": "", text: e.group === "cardio" ? e.minutes + (EN() ? " min" : " dk") : e.sets + " × " + e.reps }),
            e.group !== "cardio" ? h("small", { class: "pl-m", text: e.sets + (EN() ? " sets · " : " set · ") + e.reps + (EN() ? " reps" : " tekrar") }) : null,
            e.note ? h("small", { class: "pl-in" }, AVF.icon("notes"), h("span", { "data-notr": "", text: e.note })) : null,
            canLog && e.group !== "cardio" ? AVF.workoutButton(e) : null);
          });
          var out = [], k = 0;
          while (k < dy.exercises.length) {
            var tag = dy.exercises[k].ss, j = k + 1;
            if (tag) while (j < dy.exercises.length && dy.exercises[j].ss === tag) j++;
            if (tag && j - k >= 2) out.push(h("li", { class: "pl-ss", "data-ss": tag }, h("div", { class: "pl-ssh" }, AVF.icon("link"), h("b", { text: j - k === 2 ? "Süper set" : "Dev set (3 hareket)" }), h("span", { class: "sp-num", "data-notr": "", text: tag }),
              h("small", { text: "Hareketleri ara vermeden art arda yapın; set arası dinlenmeyi grubun sonunda verin." })), h("ul", { class: "pl-list" }, lis.slice(k, j))));
            else for (var q = k; q < j; q++) out.push(lis[q]);
            k = j;
          }
          return h("ul", { class: "pl-list" }, out);
        })(),
        h("div", { class: "pl-vol" }, stat("layers", "Toplam set", String(sets)), stat("refresh", "Toplam tekrar", nf(reps, 0)),
          Object.keys(perG).map(function (k) { var g = groupOf(k), st = stat(g ? g.icon : "dumb", g ? short(g.name) : k, perG[k] + (EN() ? " sets" : " set")); if (AVF.muscleIcon) st.replaceChild(AVF.muscleIcon(k, 14), st.firstChild); return st; }),
          cardio ? stat("pulse", "Kardiyo", cardio + (EN() ? " min" : " dk")) : null),
        noteBox(dy.note));
    })();
  }
  // v36: supplementler ÖĞÜN ÖĞÜN listelenir — Sabah ve Son Öğün sabit, aradaki öğünler sırayla; supplement olmayan öğünde "Supplement yok".
  // Öğün sayısı güncel beslenme planından (ctx.meals) ya da yazılan en büyük öğünden gelir. Antrenman ve gece zamanları öğünlerden sonra.
  /** v36: beslenme planındaki öğün sayısı (günlere bölünmüşse en kalabalık gün) — supplement öğün listesinin uzunluğu */
  AVF.mealCount = function (nd) {
    if (!nd) return 0;
    return (nd.days ? nd.days : [nd]).reduce(function (a, dy) { return Math.max(a, (dy.meals || []).length); }, 0);
  };
  // v37: açlık / tokluk belirtilmediyse "Fark etmez" (aç ya da tok alınabilir)
  function stateChip(st) {
    if (st !== "fasted" && st !== "fed") return h("span", { class: "sp-st any", title: T("Aç ya da tok karnına alınabilir") }, AVF.icon("check"), h("span", { text: "Fark etmez" }));
    return h("span", { class: "sp-st " + st }, AVF.icon(st === "fasted" ? "clock" : "utensils"), h("span", { text: st === "fasted" ? "Aç karna" : "Tok karna" }));
  }
  // v37: öğün yuvalarının adı beslenme programındakiyle aynı (Sabah Kahvaltısı · 2. Öğün · … · Son Öğün; oruçta Sahur · İftar) ve numaralı
  function slotLabel(w, fast) {
    var F = CAT.fastMeals || ["Sahur", "İftar"], m = /^m(\d)$/.exec(w[0]);
    if (w[0] === "morning") return fast ? F[0] : CAT.firstMeal;
    if (w[0] === "last") return fast ? F[1] : CAT.lastMeal;
    return m ? (EN() ? "Meal " + m[1] : m[1] + ". Öğün") : w[1];
  }
  function slotNum(w) { var m = /^m(\d)$/.exec(w[0]); return w[0] === "morning" ? "1" : m ? m[1] : w[0] === "last" ? "S" : null; }
  function unflav(name) { return (CAT.suppUnflavored || []).indexOf(name) >= 0; }
  /** v37: protein supplementi (yalnız "Protein" grubu) beslenme günündeki öğüne eşlenir: Sabah → 1. öğün, N. Öğün → N, Son Öğün → son; diğer zamanlar öğün dışı. */
  AVF.proteinSupps = function (sd, dayTitle, n) {
    if (!sd || !sd.items) return [];
    var W = (CAT && CAT.weekdays) || [], di = W.indexOf(dayTitle), out = [];
    sd.items.forEach(function (it) {
      if (it.group !== "protein") return;
      if (it.days && it.days.length && di >= 0 && it.days.indexOf(di) < 0) return;
      (it.when || []).forEach(function (w) { var m = /^m(\d)$/.exec(w), idx = w === "morning" ? 0 : w === "last" ? n - 1 : m && +m[1] - 1 < n - 1 ? +m[1] - 1 : -1; out.push({ it: it, w: w, meal: idx }); });
    });
    return out;
  };
  /** Bir alımın makrosu (günlük değer ÷ günde kaç kez). */
  function intakeMacro(it) { var m = AVF.suppMacro(it), k = it.times || 1; return m ? { g: m.g / k, kcal: m.kcal / k, p: m.p / k, c: m.c / k, f: m.f / k, fib: 0 } : null; }
  function protRow(p) {
    var mc = intakeMacro(p.it), q = nf(p.it.amount, 3) + " " + T(p.it.unit) + (mc && p.it.unit !== "g" ? " · ≈ " + nf(mc.g, 0) + " g" : "");
    return h("li", { class: "pl-psup" }, h("span", { class: "pl-n" }, AVF.suppGlyph(CAT, p.it.name), h("span", { text: p.it.name })),
      h("b", { class: "pl-q", "data-notr": "", text: q }),
      mc ? h("small", { class: "pl-m", "data-notr": "", text: mtxt(mc) }) : null,
      h("span", { class: "pl-pwarn" }, AVF.icon("check"), h("span", { text: "Supplement planınızdaki ürün — makrosu bu öğüne ve günlük toplama eklendi; ayrıca bir porsiyon daha almayın." })));
  }
  AVF.suppSlots = function (d, meals) {
    var W = CAT.suppWhen || [], used = {}, maxM = 0;
    (d.items || []).forEach(function (it) { (it.when || []).forEach(function (w) { used[w] = true; var m = /^m(\d)$/.exec(w); if (m) maxM = Math.max(maxM, +m[1]); }); });
    var n = Math.max(meals || 0, maxM + (used.last ? 1 : 0), used.morning || used.last ? 2 : 0);
    if (n > 8) n = 8;
    var out = [];
    W.forEach(function (w) {
      var mm = /^m(\d)$/.exec(w[0]);
      if (w[2] === "meal") { if (w[0] === "morning" || w[0] === "last" ? n >= 2 || used[w[0]] : +mm[1] <= n - 1 || used[w[0]]) out.push(w); }
      else if (used[w[0]]) out.push(w);
    });
    return out;
  };
  function slotIcon(k) { return k === "morning" ? "sun" : k === "last" ? "moon" : k === "night" ? "moon" : k === "pre" || k === "intra" || k === "post" ? "dumb" : /^m\d$/.test(k) ? "utensils" : "clock"; }
  /** v38: markalı değer kaynağı (whey: Scitec, omega-3: Nature's Supreme) ve bir alımdaki EPA / DHA */
  function suppSrc(it) {
    var L = CAT.suppLabels && CAT.suppLabels[it.name];
    if (L) {   // v44: etiketteki etken maddeler, bir birimde (kapsül / tablet)
      var one = L.items.map(function (c) { return c[3] + " " + nf(c[1], 0) + " " + T(c[2]); }).join(", ");
      return h("small", { class: "pl-in sp-src" }, AVF.icon("info"), h("span", { "data-notr": "", text: T("Değerler") + ": " + T(L.src) + " · " + (EN() ? "per capsule: " : "1 kapsülde: ") + one }));
    }
    var M = CAT.suppMacros && CAT.suppMacros[it.name]; if (!M || !M.src) return null;
    var mc = intakeMacro(it), ex = "";
    if (mc && M.micro && M.micro.epa) ex = " · " + (EN() ? "per intake: " : "bir alımda: ") + nf(M.micro.epa * mc.g / 100, 0) + " mg EPA, " + nf(M.micro.dha * mc.g / 100, 0) + " mg DHA";
    return h("small", { class: "pl-in sp-src" }, AVF.icon("info"), h("span", { "data-notr": "", text: T("Değerler") + ": " + T(M.src) + ex }));
  }
  function suppView(d, ctx) {
    var t = suppTotal(d), slots = AVF.suppSlots(d, ctx && ctx.meals), fast = ctx && ctx.fast;
    function row(it) {
      return h("li", null, h("span", { class: "pl-n" }, AVF.suppGlyph(CAT, it.name), h("span", { text: it.name })),
        h("b", { class: "pl-q", "data-notr": "", text: it.amount ? nf(it.amount, 3) + " " + T(it.unit) : "" }),
        h("span", { class: "sp-tags" }, stateChip(it.state), it.days && it.days.length && it.days.length < 7 ? h("span", { class: "sp-day" }, AVF.icon("calendar"), h("span", { "data-notr": "", text: daysText(it.days) })) : null,
          unflav(it.name) ? h("span", { class: "sp-aro", title: T("Aromasız (sade) ürün olarak planlanmıştır.") }, AVF.icon("info"), h("span", { text: "Aromasız" })) : null),
        it.group === "protein" && ctx && ctx.meals ? h("small", { class: "pl-in sp-dup" }, AVF.icon("alert"), h("span", { text: "Beslenme programınızda ilgili öğünde gösterilir ve günlük makro toplamına dahildir; aynı porsiyondur, bir kez alın." })) : null,
        suppSrc(it),
        it.note ? h("small", { class: "pl-in" }, AVF.icon("notes"), h("span", { "data-notr": "", text: it.note })) : null);
    }
    var cards = slots.map(function (w) {
      var list = (d.items || []).filter(function (it) { return (it.when || []).indexOf(w[0]) >= 0; });
      return h("section", { class: "pl-card sp-slot" + (list.length ? "" : " empty"), "data-slot": w[0] },
        h("div", { class: "pl-h" }, h("span", { class: "tile" }, AVF.icon(slotIcon(w[0]))), slotNum(w) ? h("span", { class: "sp-num", "data-notr": "", text: slotNum(w) }) : null, h("div", null, h("b", { text: slotLabel(w, fast) }),
          h("small", { class: "pl-kc", text: list.length ? list.length + (EN() ? " supplement(s)" : " supplement") : "Supplement yok" }))),
        list.length ? h("ul", { class: "pl-list" }, list.map(row)) : null);
    });
    var daily = h("section", { class: "pl-card sp-sum" }, h("div", { class: "pl-h" }, h("span", { class: "tile" }, AVF.icon("list")), h("b", { text: "Günlük özet" })),
      h("ul", { class: "pl-list" }, (d.items || []).map(function (it) {
        var mc = AVF.suppMacro(it);
        return h("li", null, h("span", { class: "pl-n" }, AVF.suppGlyph(CAT, it.name), h("span", { text: it.name })),
          h("b", { class: "pl-q", "data-notr": "", text: (EN() ? it.times + "× a day" : "Günde " + it.times + " kez") }),
          h("small", { class: "pl-m", "data-notr": "", text: (it.when || []).map(function (w) { var x = CAT.suppWhen.filter(function (q) { return q[0] === w; })[0]; return T(x ? slotLabel(x, fast) : w); }).join(" · ") + (it.days && it.days.length && it.days.length < 7 ? " · " + daysText(it.days) : "") + (mc ? " · " + (EN() ? "Daily: " : "Günlük: ") + mtxt(mc) : "") }));
      })));
    return h("div", { class: "stack" }, t.kcal > 0 ? h("div", { class: "pl-total" }, h("b", { class: "pl-tt", text: "Supplementlerin günlük makro değeri" }), macroBar(t, true), h("small", { class: "hint", text: "Whey değerleri Scitec Nutrition 100% Whey Protein Professional, omega-3 değerleri Nature's Supreme Omega 3 1000 mg etiketinden alınmıştır; diğer protein ve karbonhidrat tozlarında tipik ürün değeri kullanılır." })) : null,
      (d.items || []).some(function (it) { return unflav(it.name); }) ? h("small", { class: "hint sp-aro-h" }, AVF.icon("info"), h("span", { text: "Kreatin, glutamin, arjinin, taurin ve sitrülin aromasız (sade) ürün olarak planlanmıştır." })) : null,
      h("div", { class: "sp-slots" }, cards), (d.items || []).length ? daily : null);
  }
  // v36: her madde için koçun girdiği değerler açık etiketli kutucuklarla gösterilir (her uygulamada · sıklık · HAFTALIK TOPLAM · KULLANIM SÜRESİ)
  // ve tek cümlelik açıklamayla özetlenir. Sistem değer üretmez; yalnız koçun girdiğini düzenler ve haftalık toplamı hesaplar.
  var FREQ_TXT = { daily: ["her gün", "every day"], eod: ["gün aşırı (2 günde bir)", "every other day"], e3d: ["3 günde bir", "every 3 days"], w1: ["haftada 1 kez", "once a week"],
    w2: ["haftada 2 kez", "twice a week"], w3: ["haftada 3 kez", "3 times a week"], w4: ["haftada 4 kez", "4 times a week"], w5: ["haftada 5 kez", "5 times a week"], custom: ["koçunuzun notta belirttiği sıklıkla", "as described in your coach's note"] };
  function cap(x) { return x ? x.charAt(0).toLocaleUpperCase("tr-TR") + x.slice(1) : x; }
  function phTile(icon, k, v, sub, cls) {
    return h("div", { class: "ph-t" + (cls ? " " + cls : "") }, h("span", { class: "ph-k" }, AVF.icon(icon), h("span", { text: k })), h("b", { class: "ph-v", "data-notr": "", text: v }), sub ? h("small", { class: "ph-s", "data-notr": "", text: sub }) : null);
  }
  function pharmaView(d) {
    var en = EN() ? 1 : 0;
    return h("div", null, h("p", { class: "note warn" }, AVF.icon("alert", "bico"), h("span", { text: "Bu bölüm koçunuz tarafından size özel hazırlanmıştır; değerleri değiştirmeyin ve sağlığınızla ilgili her durumda hekiminize danışın." })),
      h("div", { class: "ph-list" }, d.items.map(function (it) {
        var g = phGroup(it.group) || {}, c = AVF.pharmaCalc(it), per = CAT.freqPerWeek[it.freq], ft = FREQ_TXT[it.freq] || FREQ_TXT.custom;
        var dose = it.dose ? nf(it.dose, 4) + " " + it.unit : "—";
        var how = c.ml ? (en ? "≈ " : "≈ ") + nf(c.ml, 3) + " mL" + (g.mode === "pep" ? " · " + nf(c.units, 1) + (en ? " units (U-100)" : " ünite (U-100 şırınga)") : "") + (it.conc || c.conc ? " · " + nf(it.conc || c.conc, 3) + " mg/mL" : "")
          : c.tabs ? nf(c.tabs, 2) + (en ? " tablet(s) of " + nf(it.tabMg, 2) + " mg" : " tablet (" + nf(it.tabMg, 2) + " mg'lık)") : "";
        var total = it.weeks && per ? Math.round(it.weeks * per * 10) / 10 : null;
        var months = it.weeks ? Math.round(it.weeks / 4.345 * 10) / 10 : null;
        var sentence = en
          ? "Take " + dose + " " + ft[1] + (c.weekly ? "; that is " + nf(c.weekly, 3) + " " + it.unit + " per week in total (daily average " + nf(c.daily, 3) + " " + it.unit + ")" : "") + (it.weeks ? ". Continue for " + it.weeks + " weeks" : "") + "."
          : "Her uygulamada " + dose + ", " + ft[0] + " kullanılır" + (c.weekly ? "; haftada toplam " + nf(c.weekly, 3) + " " + it.unit + " (günlük ortalama " + nf(c.daily, 3) + " " + it.unit + ") eder" : "") + (it.weeks ? ". Kullanım süresi " + it.weeks + " haftadır" : "") + ".";
        return h("section", { class: "pl-card ph-item" },
          h("div", { class: "pl-h" }, AVF.pharmaGlyph(CAT, it.group, it.name), h("div", { style: "min-width:0" }, h("b", { text: it.name }), h("small", { class: "pl-kc", text: g.name || "" }))),
          h("div", { class: "ph-grid" },
            phTile("syringe", "Her uygulamada", dose, how),
            phTile("calendar", "Ne sıklıkla", cap(en ? ft[1] : ft[0]), per ? (en ? nf(per, 2) + " applications a week" : "Haftada " + nf(per, 2) + " uygulama") : null),
            phTile("sun", "Günlük ortalama", c.daily ? nf(c.daily, 3) + " " + it.unit : "—", c.daily ? (en ? "weekly total ÷ 7" : "haftalık toplam ÷ 7 gün") : null),
            phTile("chart", "Haftalık toplam", c.weekly ? nf(c.weekly, 3) + " " + it.unit : "—", c.weekly ? (en ? "per week, all applications" : "bir haftadaki tüm uygulamaların toplamı") : (en ? "see coach's note" : "sıklık özel; notu okuyun"), "hl"),
            phTile("clock", "Kullanım süresi", it.weeks ? it.weeks + (en ? " weeks" : " hafta") : "—", it.weeks ? (en ? "≈ " + nf(months, 1) + " months" : "≈ " + nf(months, 1) + " ay") + (total ? (en ? " · " + nf(total, 1) + " applications in total" : " · toplam " + nf(total, 1) + " uygulama") : "") : (en ? "not set" : "koçunuz belirtmedi"), "dur")),
          h("p", { class: "ph-say" }, AVF.icon("info"), h("span", { "data-notr": "", text: sentence })),
          it.note ? h("small", { class: "pl-in" }, AVF.icon("notes"), h("span", { "data-notr": "", text: it.note })) : null);
      })));
  }
  function daysText(days) { var W = (CAT && CAT.weekdays) || []; return !days || !days.length || days.length === 7 ? T("Her gün") : days.map(function (i) { return T(W[i] || "").slice(0, 3); }).join(", "); }
  function notesView(d) {
    return [AVF.fixedNote(true), h("div", { class: "pl-grid" }, Object.keys(CAT.notes).map(function (k) {
      var f = CAT.notes[k], v = d.values && d.values[k], t = d.notes && d.notes[k];
      if (!v && !t) return null;
      return h("section", { class: "pl-card" }, h("div", { class: "pl-h" }, h("span", { class: "tile" }, AVF.icon(f.icon)), h("div", null, h("small", { text: f.label }), h("b", { class: "pl-big", text: v || "—" }))), noteBox(t));
    }))];
  }

  // ================================================================== PDF / YAZDIR
  // Plan, yazdırma penceresinde tek başına (site arayüzü olmadan), her zaman aydınlık renklerle A4'e dizilir. Kullanıcı yazıcıyı
  // ya da "PDF olarak kaydet"i seçer (masaüstü ve telefon tarayıcılarının hepsinde aynı pencere). Sunucuya ek istek yapılmaz.
  // o: { kind, plan, ctx, member } — member yalnız uzman ekranında (kimin planı olduğu baskıda görünsün).
  AVF.printPlan = function (o) {
    var p = o.plan || {}, m = AVF.KIND[o.kind] || {}, prev = document.getElementById("avf-print");
    if (prev) prev.remove();
    var when = p.starts_on || p.ends_on ? [p.starts_on ? AVF.fmtDate(p.starts_on) : "…", p.ends_on ? AVF.fmtDate(p.ends_on) : "…"].join(" – ") : "";
    var meta = [p.author_name ? T("Hazırlayan") + ": " + p.author_name : "", (p.updated_at || p.published_at) ? T("Güncelleme") + ": " + AVF.fmtDate(p.updated_at || p.published_at) : "", when ? T("Dönem") + ": " + when : ""].filter(Boolean);
    var box = h("div", { id: "avf-print", "data-norv": "", "aria-hidden": "true" },
      h("header", { class: "pr-head" }, h("div", { class: "pr-brand" }, h("span", { class: "pr-dia", "aria-hidden": "true" }), h("span", { "data-notr": "", text: "ALPVEFIT" })),
        h("div", { class: "pr-kind" }, AVF.icon(m.icon || "list"), h("span", { text: m.label || "" }))),
      h("h1", { class: "pr-title", "data-notr": "", text: p.title || "" }),
      o.member ? h("p", { class: "pr-member" }, h("span", { text: T("Üye") + ": " }), h("b", { "data-notr": "", text: o.member })) : null,
      meta.length ? h("p", { class: "pr-meta", "data-notr": "", text: meta.join("  ·  ") }) : null,
      p.data ? AVF.planDataView(o.kind, p.data, Object.assign({}, o.ctx || {}, { print: true })) : null,
      p.body ? h("div", { class: "plan-body", "data-notr": "", text: p.body }) : null,
      h("footer", { class: "pr-foot" }, h("span", { text: T("Bu plan size özel hazırlanmıştır; başkalarıyla paylaşmayın.") }), h("span", { "data-notr": "", text: "alpvefit.com · " + AVF.fmtDateTime(new Date()) })));
    document.body.appendChild(box);
    var root = document.documentElement, theme = root.getAttribute("data-theme"), cs = root.style.colorScheme, title = document.title, cleaned = false;
    root.setAttribute("data-theme", "light"); root.style.colorScheme = "light";
    document.body.classList.add("avf-printing");
    document.title = String((p.title || "Plan") + " - AlpveFit").replace(/[\\/:*?"<>|]+/g, " ").slice(0, 120);   // kaydedilen PDF'in dosya adı
    function done() {
      if (cleaned) return; cleaned = true;
      window.removeEventListener("afterprint", done); document.removeEventListener("pointerdown", late, true);
      box.remove(); document.body.classList.remove("avf-printing");
      if (theme) root.setAttribute("data-theme", theme); else root.removeAttribute("data-theme");
      root.style.colorScheme = cs; document.title = title;
    }
    function late() { setTimeout(done, 0); }   // "afterprint" göndermeyen tarayıcılar: pencere kapandıktan sonraki ilk dokunuşta temizlenir
    window.addEventListener("afterprint", done);
    setTimeout(function () {
      try { window.print(); } catch (e) { done(); return; }
      setTimeout(function () { if (!cleaned) document.addEventListener("pointerdown", late, true); }, 400);
    }, 80);
  };
  AVF.printButton = function (fn) {
    return h("button", { class: "btn ghost sm pr-btn", type: "button", title: T("Yazdırma penceresinde “PDF olarak kaydet”i seçerek indirebilirsiniz."), onclick: fn }, AVF.icon("printer", "bico"), h("span", { text: T("PDF indir / Yazdır") }));
  };

  // ================================================================== OLUŞTURUCU (uzman / yönetici)
  function ta(val, ph, max) { var t = h("textarea", { class: "inp", rows: "2", maxlength: String(max || 500), placeholder: ph || "Not (isteğe bağlı)" }); t.value = val || ""; return t; }
  function numIn(val, ph, w, dec) { var i = AVF.numInput({ placeholder: ph || "", style: w ? "max-width:" + w : "", "aria-label": ph || "" }, dec === undefined ? 3 : dec); i.value = val === null || val === undefined ? "" : String(val); return i; }
  function sel(opts, val, lab) { var s = h("select", { class: "inp", "aria-label": lab || "" }, opts.map(function (o) { return h("option", { value: o[0], text: o[1] }); })); if (val !== undefined && val !== null) s.value = String(val); return s; }
  function xBtn(fn, lab) { return h("button", { class: "fb-x", type: "button", "aria-label": lab || "Kaldır", title: lab || "Kaldır", onclick: fn }, AVF.icon("x")); }
  function addBtn(text, fn, icon) { return h("button", { class: "btn ghost sm", type: "button", onclick: fn }, AVF.icon(icon || "plus", "bico"), text); }
  function num(v) { return v === "" || v === null || v === undefined ? "" : Number(v); }

  /** Logolu seçim paneli: gruplar (sekme) + arama + kutucuklar. Panel durumu (açık / grup / arama) yeniden çizimlerde korunur. */
  function picker(o) {
    var st = o.state, wrap = h("div", { class: "pk" + (st.open ? " open" : "") });
    var btn = h("button", { class: "btn ghost sm pk-btn", type: "button", "aria-expanded": String(!!st.open), onclick: function () { st.open = !st.open; draw(); if (st.open) setTimeout(function () { reveal(wrap); }, 30); } }, AVF.icon(st.open ? "x" : "plus", "bico"), st.open ? "Kapat" : o.label);
    var body = h("div", { class: "pk-b" });
    function draw() {
      wrap.className = "pk" + (st.open ? " open" : ""); btn.setAttribute("aria-expanded", String(!!st.open));
      AVF.mount(btn, AVF.icon(st.open ? "x" : "plus", "bico"), st.open ? "Kapat" : o.label);
      if (!st.open) return AVF.mount(body, null);
      var q = h("input", { class: "inp pk-q", type: "search", placeholder: "Ara…", "aria-label": "Listede ara", value: st.q || "" });
      var grid = h("div", { class: "pk-grid", role: "list" });
      function paintGrid() {
        var term = (st.q || "").toLocaleLowerCase("tr-TR").trim();
        var gs = term ? o.groups : o.groups.filter(function (g) { return g.key === (st.g || o.groups[0].key); });
        var items = [];
        gs.forEach(function (g) { g.items.forEach(function (it) { if (!term || (it.label + " " + T(it.label)).toLocaleLowerCase("tr-TR").indexOf(term) >= 0) items.push([g, it]); }); });
        AVF.mount(grid, items.length ? items.map(function (x) {
          var on = o.isOn && o.isOn(x[1].value);
          return h("button", { type: "button", class: "pk-i" + (on ? " on" : ""), role: "listitem", "aria-pressed": on ? "true" : null, onclick: function () { o.onPick(x[0].key, x[1].value); paintGrid(); } }, x[1].glyph(), h("span", { class: "pk-l", text: x[1].label }), on ? h("span", { class: "pk-on", title: T("Eklendi") }, AVF.icon("check")) : null, x[1].sub ? h("small", { "data-notr": "", text: x[1].sub }) : null);
        }) : h("p", { class: "hint", text: "Sonuç yok." }));
      }
      q.addEventListener("input", function () { st.q = q.value; paintGrid(); });
      var tabs = o.groups.length > 1 ? h("div", { class: "pk-tabs", role: "tablist" }, o.groups.map(function (g) {
        var on = (st.g || o.groups[0].key) === g.key;
        return h("button", { type: "button", role: "tab", "aria-selected": String(on), class: "ch" + (on ? " on" : ""), onclick: function () { st.g = g.key; st.q = ""; draw(); } }, h("span", { class: "chi" }, AVF.icon(g.icon)), h("span", { text: g.name }));
      })) : null;
      AVF.mount(body, h("div", { class: "pk-top" }, tabs, q), grid);
      paintGrid();
    }
    draw();
    wrap.appendChild(btn); wrap.appendChild(body);
    return wrap;
  }

  AVF.planEditor = function (kind, data, onChange, ctx) {
    var E = { nutrition: nutritionEd, training: trainingEd, supplement: suppEd, pharmacology: pharmaEd, notes: notesEd }[kind];
    if (!E) return null;
    var wrap = h("div", { class: "pl-ed" }), host = h("div"), cb = onChange || function () {}, api;
    function build(dt) { api = E(host, dt ? JSON.parse(JSON.stringify(dt)) : null, cb, ctx || {}); }
    build(data);
    var P = AVF.planParse;
    // v25: yazıyla giriş — serbest metin çözümlenir, önizlenir, onayla plana aktarılır (farmakoloji bilerek hariç: elle girilir)
    var tp = P && P.kinds.indexOf(kind) >= 0 ? textPanel(kind, function () { return api.get(); }, function (dt) { build(dt); cb(); }, function () { cb(); }, ctx || {}) : null;
    if (tp) wrap.appendChild(tp);
    wrap.appendChild(host);
    wrap.get = function () { return api.get(); };
    // v37: yazıyla girişin durumu (kaydetmeden önce aktarılmamış metin kontrolü, taslağa metnin de yazılması)
    wrap.pendingText = function () { return tp ? tp.pending() : null; };
    wrap.applyText = function () { return tp ? tp.applyNow() : false; };
    wrap.revealText = function () { if (tp) tp.reveal(); };
    wrap.text = function () { return tp ? tp.text() : ""; };
    wrap.setText = function (v, wasApplied) { if (tp) tp.setText(v, wasApplied); };
    wrap.validate = function () { return api.validate ? api.validate() : []; };   // v29: kaydetmeden önce kurallar (boş öğün / gün, tekrar, birim…)
    return wrap;
  };
  var TXT_HELP = {
    nutrition: ["Sabah Kahvaltısı", "4 yumurta beyazı", "2 bütün yumurta (L)", "80 g yulaf", "", "2. Öğün", "200 g tavuk göğsü", "250 g haşlanmış basmati pirinç", "100 g brokoli", "", "Son Öğün", "150 g somon", "100 g roka", "", "Not: Su tüketimi en az 3 litre"],
    training: ["Pazartesi — Göğüs + Arka kol", "Bench Press 4x10", "Incline Dumbbell Press 3 x 8-12", "Rope Pushdown 4 set 12 tekrar", "Koşu bandı (yürüyüş) 20 dk", "", "Çarşamba — Sırt", "Lat Pulldown (Geniş) 4x12", "Barbell Row 3x10"],
    supplement: ["Whey protein 30 g antrenman sonrası", "Kreatin 5 g sabah", "Omega 3 1 kapsül sabah ve akşam", "Magnezyum 400 mg yatmadan önce", "D3 vitamini 2000 IU sabah aç karnına"]
  };
  function textPanel(kind, getCur, apply, changed, ctx) {
    var FASTT = kind === "nutrition" && !!(ctx && ctx.profile && ctx.profile.fasting), FM = CAT.fastMeals || ["Sahur", "İftar"];
    var open = false, res = null, P = AVF.planParse, big = false, applied = "";   // v37: aktarılan metin kutuda kalır; "applied" son aktarılan metin
    var box = h("section", { class: "pl-txt" }), body = h("div", { class: "pl-txt-b" });
    var ta2 = h("textarea", { class: "inp pl-txt-ta", rows: "10", maxlength: "8000", spellcheck: "false", "aria-label": "Plan metni", placeholder: TXT_HELP[kind].join("\n"), autocomplete: "off" });
    var out = h("div", { class: "pl-txt-o", "aria-live": "polite" }), live = h("ol", { class: "pl-txt-live", "aria-label": "Satırların tanınması" }), sug = h("div", { class: "pl-sug", role: "listbox", hidden: "" });
    var go = h("button", { type: "button", class: "btn sm", onclick: run }, AVF.icon("spark"), h("span", { text: "Çözümle" }));
    var imp = h("button", { type: "button", class: "btn ghost sm", disabled: "", onclick: doApply }, AVF.icon("check"), h("span", { text: "Plana aktar" }));
    var grow = h("button", { type: "button", class: "btn ghost sm pl-grow", "aria-pressed": "false", onclick: function () { big = !big; ta2.rows = big ? 24 : 10; ta2.classList.toggle("big", big); ta2.style.height = ""; grow.setAttribute("aria-pressed", String(big)); AVF.mount(grow, AVF.icon(big ? "x" : "plus", "bico"), h("span", { text: big ? "Küçült" : "Büyüt" })); } }, AVF.icon("plus", "bico"), h("span", { text: "Büyüt" }));
    // v29: sabit ifadeler — gün adları, öğün başlıkları, not; supplementte zamanlar. Tıklayınca imlecin olduğu yere satır olarak eklenir.
    function insertLine(txt) {
      var v = ta2.value, p = ta2.selectionStart || v.length, ls = v.lastIndexOf("\n", p - 1) + 1, le = v.indexOf("\n", p); if (le < 0) le = v.length;
      var curLine = v.slice(ls, le).trim(), pre = curLine ? v.slice(0, le) + "\n" : v.slice(0, ls), post = curLine ? v.slice(le) : v.slice(le);
      var add = txt + "\n"; ta2.value = pre + add + post.replace(/^\n/, ""); var np = (pre + add).length; ta2.focus(); ta2.setSelectionRange(np, np); onInput();
    }
    function insertWord(txt) { var v = ta2.value, p = ta2.selectionStart || v.length, sp = p && !/\s$/.test(v.slice(0, p)) ? " " : ""; ta2.value = v.slice(0, p) + sp + txt + " " + v.slice(p); var np = p + sp.length + txt.length + 1; ta2.focus(); ta2.setSelectionRange(np, np); onInput(); }
    function nextMeal() { var v = ta2.value.slice(0, ta2.selectionStart || ta2.value.length).split("\n"), n = 0; for (var i = v.length - 1; i >= 0; i--) { var f = P.fold(v[i]); if (/^(pazartesi|sali|carsamba|persembe|cuma|cumartesi|pazar|her gun)\b/.test(f)) break; if (/^(sabah kahvaltisi|kahvalti|\d+\s*\.?\s*ogun|ogun \d+|son ogun)/.test(f)) n++; } return n === 0 ? CAT.firstMeal : (n + 1) + ". Öğün"; }
    function chip(icon, label, fn, cls) { return h("button", { type: "button", class: "ch pl-tchip" + (cls ? " " + cls : ""), onmousedown: function (e) { e.preventDefault(); }, onclick: fn }, AVF.icon(icon), h("span", { text: label })); }
    var W = WK(), bar = h("div", { class: "pl-tbar", role: "toolbar", "aria-label": "Sabit ifadeler" },
      kind !== "supplement" ? h("div", { class: "pl-tgrp" }, h("small", { text: "Gün" }), (kind === "nutrition" ? [chip("calendar", T("Her gün"), function () { insertLine(T("Her gün")); })] : []).concat(W.map(function (w) { return chip("calendar", T(w), function () { insertLine(T(w) + (kind === "training" ? " — " : "")); }); }))) : null,
      kind === "nutrition" ? h("div", { class: "pl-tgrp" }, h("small", { text: "Öğün" }), FASTT ? [chip("sun", FM[0], function () { insertLine(T(FM[0])); }), chip("moon", FM[1], function () { insertLine(T(FM[1])); })]
          : [chip("sun", CAT.firstMeal, function () { insertLine(CAT.firstMeal); }), chip("plus", "Öğün ekle", function () { insertLine(nextMeal()); }, "on"), chip("moon", CAT.lastMeal, function () { insertLine(CAT.lastMeal); })],
        chip("flame", "Haşlanmış", function () { insertWord(T("haşlanmış")); }), chip("scale", "Çiğ", function () { insertWord(T("çiğ")); })) : null,
      kind === "training" ? h("div", { class: "pl-tgrp" }, h("small", { text: "Kas grubu" }), CAT.groups.map(function (g) { return chip(g.icon, short(g.name), function () { insertWord(short(g.name)); }); }), chip("layers", "4x10", function () { insertWord("4x10"); }), chip("layers", "3x8-12", function () { insertWord("3x8-12"); })) : null,
      kind === "supplement" ? h("div", { class: "pl-tgrp" }, h("small", { text: "Zaman" }), CAT.suppWhen.filter(function (w) { return w[2] !== "legacy"; }).map(function (w) { return chip(slotIcon(w[0]), w[1], function () { if (w[2] === "meal") insertLine(T(w[1]) + ":"); else insertWord(T(w[1]).toLocaleLowerCase("tr-TR")); }); }), chip("clock", "Aç karnına", function () { insertWord("aç karnına"); }), chip("utensils", "Tok karnına", function () { insertWord("tok karnına"); })) : null,
      h("div", { class: "pl-tgrp" }, chip("notes", "Not:", function () { insertLine("Not: "); })));
    // v29: yazarken öneri (yalnız o bölümün kalemleri: beslenmede besin, antrenmanda hareket, supplementte supplement)
    var sel2 = -1, cands = [], qInfo = null;
    function lineCtx() {
      var v = ta2.value, p = ta2.selectionStart; if (p !== ta2.selectionEnd) return null;
      var ls = v.lastIndexOf("\n", p - 1) + 1, before = v.slice(ls, p);
      if (/\d\s*[x×]\s*\d*$|\d$/.test(before)) return null;
      var words = before.replace(/^\s*[\d.,]+\s*(kg|gr|gram|g|adet|tane|ml|mg|mcg|iu|kapsül|kapsul|tablet|ölçek|olcek)?\.?\s+/i, "").split(/\s+/).filter(Boolean);
      for (var n = Math.min(3, words.length); n >= 1; n--) {
        var q = words.slice(-n).join(" "); if (q.replace(/[^a-zA-ZçğıöşüÇĞİÖŞÜ]/g, "").length < 2) continue;
        var r = P.suggest(kind, q, CAT); if (r.length) return { q: q, start: p - q.length, end: p, list: r };
      }
      return null;
    }
    function paintSug() {
      if (!cands.length) { sug.hidden = true; return; }
      sug.hidden = false;
      AVF.mount(sug, cands.map(function (c, i) {
        var ic = c.kind === "food" ? AVF.glyph("food", c.key) : c.kind === "supp" ? AVF.suppGlyph(CAT, c.name) : h("span", { class: "gly t-s mi" }, c.kind === "ex" && AVF.muscleIcon ? AVF.muscleIcon(c.key, 16) : AVF.icon(c.icon || "dumb", "gly-s"));
        return h("button", { type: "button", role: "option", class: "pl-sg" + (i === sel2 ? " on" : ""), "aria-selected": String(i === sel2), onmousedown: function (e) { e.preventDefault(); pick(i); } }, ic, h("span", { text: c.name }));
      }), h("small", { class: "pl-sgk", text: "↑ ↓ seç · Enter / Tab ekle · Esc kapat" }));
    }
    function pick(i) {
      var c = cands[i]; if (!c || !qInfo) return;
      var v = ta2.value; ta2.value = v.slice(0, qInfo.start) + c.name + v.slice(qInfo.end);
      var np = qInfo.start + c.name.length; ta2.focus(); ta2.setSelectionRange(np, np); cands = []; paintSug(); onInput(true);
    }
    var liveT = null;
    function onInput(noSug) {
      res = null; imp.disabled = true; AVF.mount(out); if (changed) changed();
      if (!noSug) { qInfo = lineCtx(); cands = qInfo ? qInfo.list : []; sel2 = cands.length ? 0 : -1; paintSug(); }
      clearTimeout(liveT); liveT = setTimeout(paintLive, 220);
    }
    // v29: satır satır anında tanıma (besin / hareket / supplement simgesiyle)
    function paintLive() {
      var t = ta2.value; if (!t.trim()) return AVF.mount(live, null);
      var r = P[kind](t, CAT), byLine = {}; (r.trace || []).forEach(function (x) { if (x.line) byLine[x.line] = x; });
      var rows = t.split("\n").map(function (ln, i) {
        var x = byLine[i + 1]; if (!ln.trim()) return null;
        var ic, txt, cls = "";
        if (!x) { ic = AVF.icon("more"); txt = ln.trim(); cls = "skip"; }
        else if (x.kind === "error") { ic = AVF.icon("alert"); txt = x.msg; cls = "bad"; }
        else if (x.kind === "day") { ic = AVF.icon("calendar"); txt = x.name || T("Gün"); cls = "hd"; }
        else if (x.kind === "meal") { ic = AVF.icon("utensils"); txt = x.name || T("Öğün"); cls = "hd"; }
        else if (x.kind === "note") { ic = AVF.icon("notes"); txt = ln.trim(); cls = "nt"; }
        else if (x.kind === "item") { ic = AVF.glyph("food", x.key); txt = x.name + " · " + nf(x.qty, 1) + (x.unit === "adet" ? " adet" : " g") + (x.basis === "cooked" ? " · " + T("haşlanmış") : ""); }
        else if (x.kind === "ex") { var g = groupOf(x.group); ic = h("span", { class: "gly t-s mi" }, AVF.muscleIcon ? AVF.muscleIcon(x.group, 16) : AVF.icon(g ? g.icon : "dumb", "gly-s")); txt = x.name + (x.minutes ? " · " + x.minutes + " dk" : " · " + x.sets + "×" + x.reps); }
        else if (x.kind === "supp") { ic = AVF.suppGlyph(CAT, x.name); txt = x.name + " · " + nf(x.amount, 3) + " " + x.unit; }
        return h("li", { class: cls }, h("b", { "data-notr": "", text: String(i + 1) }), ic, h("span", { "data-notr": "", text: txt }));
      }).filter(Boolean);
      AVF.mount(live, rows);
    }
    ta2.addEventListener("input", function () { onInput(false); });
    ta2.addEventListener("click", function () { onInput(false); });
    ta2.addEventListener("keydown", function (e) {
      if (sug.hidden || !cands.length) return;
      if (e.key === "ArrowDown") { e.preventDefault(); sel2 = (sel2 + 1) % cands.length; paintSug(); }
      else if (e.key === "ArrowUp") { e.preventDefault(); sel2 = (sel2 - 1 + cands.length) % cands.length; paintSug(); }
      else if (e.key === "Enter" || e.key === "Tab") { if (sel2 >= 0) { e.preventDefault(); pick(sel2); } }
      else if (e.key === "Escape") { cands = []; paintSug(); }
    });
    ta2.addEventListener("blur", function () { setTimeout(function () { cands = []; paintSug(); }, 120); });
    function run() {
      var t = ta2.value.trim();
      if (!t) { AVF.mount(out, h("p", { class: "hint", text: "Önce plan metnini yazın veya yapıştırın." })); return; }
      res = P[kind](t, CAT);
      var errs = res.errors || [], warns = res.warnings || [];
      AVF.mount(out,
        h("div", { class: "pl-txt-s " + (errs.length ? "bad" : "ok") }, AVF.icon(errs.length ? "x" : "check"),
          h("b", { "data-notr": "", text: errs.length ? (EN() ? errs.length + " line(s) need fixing" : errs.length + " satır düzeltilmeli") : (EN() ? res.count + " item(s) recognised" : res.count + " kalem tanındı") })),
        errs.length ? h("ul", { class: "pl-txt-l bad" }, errs.map(function (e) { return h("li", null, h("b", { "data-notr": "", text: e.line ? (EN() ? "Line " : "Satır ") + e.line : "—" }), h("code", { "data-notr": "", text: e.text }), h("span", { text: e.msg })); })) : null,
        warns.length ? h("ul", { class: "pl-txt-l warn" }, warns.map(function (e) { return h("li", null, h("b", { "data-notr": "", text: e.line ? (EN() ? "Line " : "Satır ") + e.line : "—" }), h("code", { "data-notr": "", text: e.text }), h("span", { text: e.msg })); })) : null,
        !errs.length && res.count ? h("div", { class: "pl-txt-p" }, h("small", { class: "hint", text: "Önizleme — üyenin göreceği hâli:" }), AVF.planDataView(kind, res.data, { print: false })) : null);
      imp.disabled = !!errs.length || !res.count;
    }
    function hasData(dt) {
      if (!dt) return false;
      if (kind === "nutrition") return (dt.days ? dt.days : [dt]).some(function (x) { return (x.meals || []).some(function (m) { return m.items.length; }); });
      if (kind === "training") return (dt.days || []).some(function (x) { return x.exercises.length; });
      return (dt.items || []).length > 0;
    }
    function doApply() {
      if (!res || (res.errors || []).length) return;
      if (hasData(getCur()) && !window.confirm(T("Editördeki mevcut içerik metinden çözümlenen planla değiştirilsin mi?"))) return;
      apply(res.data); res = null; imp.disabled = true; applied = ta2.value;
      AVF.mount(out, h("div", { class: "pl-txt-s ok", role: "status" }, AVF.icon("check"), h("b", { text: "Plana aktarıldı. Metin burada kalır; değiştirip yeniden aktarabilirsiniz." })));
      AVF.toast(T("Plan metinden aktarıldı. Kaydetmeden önce kontrol edebilirsiniz."));
    }
    // v37: kaydetmeden önce — metin yazılmış ama plana aktarılmamışsa (ya da aktarıldıktan sonra değiştirilmişse) bildirir
    box.pending = function () {
      var t = ta2.value.trim(); if (!t || ta2.value === applied) return null;
      var r = P[kind](t, CAT); return { errors: (r.errors || []).length, count: r.count || 0, data: r.data, editorHasData: hasData(getCur()) };
    };
    box.applyNow = function () { var r = P[kind](ta2.value.trim(), CAT); if ((r.errors || []).length || !r.count) return false; res = r; apply(r.data); res = null; applied = ta2.value; imp.disabled = true; return true; };
    box.reveal = function () { toggle(true); run(); box.scrollIntoView({ block: "start", behavior: "smooth" }); };
    box.text = function () { return ta2.value; };
    box.setText = function (v, wasApplied) { ta2.value = v || ""; if (wasApplied) applied = ta2.value; if (v) { toggle(true); paintLive(); } };
    var head = h("button", { type: "button", class: "pl-txt-h", "aria-expanded": "false", onclick: function () { toggle(!open); } },
      h("span", { class: "tile" }, AVF.icon("pen")), h("span", { class: "pl-txt-t" }, h("b", { text: "Yazıyla gir" }), h("small", { text: kind === "supplement" ? "Supplementleri tek tek seçmek yerine yazın; sistem kalemlere ayırır." : "Planı tek tek seçmek yerine yazın veya yapıştırın; sistem kalemlere ayırır." })), AVF.icon("chev", "pl-txt-c"));
    function toggle(v) { open = v; head.setAttribute("aria-expanded", String(v)); body.hidden = !v; if (v) setTimeout(function () { ta2.focus(); }, 30); }
    AVF.mount(body, bar, h("div", { class: "pl-txt-w" }, h("div", { class: "pl-txt-in" }, ta2, sug), live),
      h("small", { class: "hint", text: kind === "nutrition" ? "Her satıra bir besin: miktar + ad (ör. “200 g tavuk göğsü”, “250 g haşlanmış basmati pirinç”). Gün ve öğün başlıklarını yukarıdaki düğmelerle ekleyin; yazarken besin önerileri çıkar. “Not:” ile başlayan satır nota eklenir. Supplement ve hareket yazılamaz." : kind === "training" ? "Gün başlığı (ör. “Pazartesi — Göğüs”), ardından her satıra bir hareket: ad + set×tekrar (en fazla 5 set, tekrar 3–20; ör. 4x10, 3 x 8-12). Kardiyo için “20 dk”. Aynı güne aynı hareket bir kez yazılır; besin ve supplement yazılamaz." : "Her satıra bir supplement: ad + miktar + birim + zaman (ör. “sabah 5 g kreatin”, “2000 IU D3 sabah aç karnına”). Aynı supplement farklı zamanlara yazılabilir, aynı zamana iki kez yazılamaz. Besin yazılamaz." }),
      h("div", { class: "row" }, go, imp, grow), out);
    toggle(false);
    AVF.mount(box, head, body);
    return box;
  }

  // ---- ortak: gün adları (Pazartesi … Pazar) — v29: günler sayı yerine adla
  function WK() { return (CAT && CAT.weekdays) || ["Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi", "Pazar"]; }
  var SPREAD = { 1: [0], 2: [0, 3], 3: [0, 2, 4], 4: [0, 1, 3, 4], 5: [0, 1, 2, 3, 4], 6: [0, 1, 2, 3, 4, 5], 7: [0, 1, 2, 3, 4, 5, 6] };
  function nextFreeDay(used) { var W = WK(); for (var i = 0; i < 7; i++) if (used.indexOf(W[i]) < 0) return W[i]; return ""; }
  /** Gün adı seçimi: haftanın günleri (başka günde kullanılanlar kapalı); tek günde "Her gün" seçeneği; eski serbest ad korunur. */
  function daySelect(cur, used, single, onSet) {
    var W = WK(), opts = (single ? [["", T("Her gün")]] : []).concat(W.map(function (w) { return [w, T(w)]; }));
    if (cur && W.indexOf(cur) < 0) opts.push([cur, cur]);
    var s = h("select", { class: "inp pl-dsel", "aria-label": "Gün" }, opts.map(function (o) { return h("option", { value: o[0], text: o[1], disabled: o[0] && o[0] !== cur && used.indexOf(o[0]) >= 0 ? "" : null }); }));
    s.value = cur || ""; s.addEventListener("change", function () { onSet(s.value); });
    return s;
  }
  function profileNote(ctx, kind) {
    var P = ctx && ctx.profile; if (!P) return null;
    if (kind === "nutrition" && P.fasting) return h("p", { class: "note warn pl-prof" }, AVF.icon("moon", "bico"), h("span", { text: "Üye şu anda oruç tutuyor: en fazla 2 öğün yazılabilir — Sahur ve İftar." }));
    var t = kind === "nutrition" ? (P.meals_per_day ? T("Üyenin beyanı") + ": " + (EN() ? P.meals_per_day + " meals a day" : "günde " + P.meals_per_day + " öğün") : null)
      : P.training_days ? T("Üyenin beyanı") + ": " + (EN() ? P.training_days + " training days a week" : "haftada " + P.training_days + " gün antrenman") : null;
    return t ? h("p", { class: "pl-prof" }, AVF.icon(kind === "nutrition" ? "apple" : "dumb"), h("span", { "data-notr": "", text: t })) : null;
  }
  function errList(errs, extra) { return errs.length ? h("div", { class: "note err pl-errs", role: "alert" }, h("b", { text: "Kaydetmeden önce düzeltin:" }), h("ul", null, errs.map(function (e) { return h("li", { "data-notr": "", text: e }); })), extra || null) : null; }

  // ---- v31: günlük hedef (koç belirler; üyeye "günlük hedef" olarak gösterilir) ve tahmini ihtiyaç (yalnız koç görür)
  function targetErr(t) {
    if (!t) return null;
    var ok = function (v, lo, hi) { return Number.isInteger(v) && v >= lo && v <= hi; };
    if (!ok(t.kcal, 800, 6000)) return T("Günlük hedef kalori 800–6000 kcal arasında olmalıdır.");
    if (!ok(t.p, 0, 600) || !ok(t.c, 0, 900) || !ok(t.f, 0, 400)) return T("Hedef makrolar tam sayı olmalıdır (protein 0–600 g, karbonhidrat 0–900 g, yağ 0–400 g).");
    var m = t.p * 4 + t.c * 4 + t.f * 9;
    if (Math.abs(m - t.kcal) > Math.max(60, t.kcal * 0.05)) return (EN() ? "Target macros add up to " + m + " kcal; that doesn't match the target calories (" + t.kcal + " kcal)." : "Hedef makrolar " + m + " kcal ediyor; hedef kaloriyle (" + t.kcal + " kcal) uyuşmuyor.");
    return null;
  }
  function targetDiff(t, tg) {
    if (!tg) return null;
    function cell(lbl, cur, goal, unit, cls) {
      var dv = Math.round((cur - goal) * 10) / 10, pct = goal ? Math.round(dv / goal * 100) : 0, off = Math.abs(pct) > 10 ? " off" : Math.abs(pct) > 5 ? " near" : " ok";
      return h("span", { class: "tg-c" + off + (cls ? " " + cls : "") }, h("small", { text: lbl }), h("b", { "data-notr": "", text: nf(goal, 0) + " " + unit }),
        h("em", { "data-notr": "", text: (dv > 0 ? "+" : "") + nf(dv, unit === "kcal" ? 0 : 1) + " " + unit }));
    }
    return h("div", { class: "pl-tgd", "aria-label": T("Hedefe göre") }, h("small", { class: "tg-l" }, AVF.icon("flag"), h("span", { text: "Hedefe göre" })),
      cell("Kalori", t.kcal, tg.kcal, "kcal"), cell("Protein", t.p, tg.p, "g", "p"), cell("Karbonhidrat", t.c, tg.c, "g", "c"), cell("Yağ", t.f, tg.f, "g", "f"));
  }
  var MISS = { steps: "günlük adım aralığı", training_days: "haftalık antrenman günü", gender: "cinsiyet", goal: "hedef" };
  var MISS_EN = { steps: "daily step range", training_days: "weekly training days", gender: "sex", goal: "goal" };
  function targetCard(d, E, onChange) {
    var on = !!d.target, box = h("section", { class: "pl-card pl-tgt" });
    var t0 = d.target || (E ? { kcal: E.kcal, p: E.p, c: E.c, f: E.f } : { kcal: "", p: "", c: "", f: "" });
    var ins = { kcal: numIn(t0.kcal, "kcal", "110px", 0), p: numIn(t0.p, "g", "90px", 0), c: numIn(t0.c, "g", "90px", 0), f: numIn(t0.f, "g", "90px", 0) };
    var sumEl = h("small", { class: "hint", "data-notr": "" });
    function read() { var o = {}; Object.keys(ins).forEach(function (k) { var v = ins[k].value.trim(); o[k] = v === "" ? NaN : Number(v); }); return o; }
    function sync() {
      var o = read(), m = (o.p || 0) * 4 + (o.c || 0) * 4 + (o.f || 0) * 9;
      sumEl.textContent = EN() ? "From macros: " + nf(m, 0) + " kcal" : "Makrolardan: " + nf(m, 0) + " kcal";
      sumEl.classList.toggle("bad", !!(o.kcal && Math.abs(m - o.kcal) > Math.max(60, o.kcal * 0.05)));
      if (on) d.target = { kcal: o.kcal, p: o.p, c: o.c, f: o.f }; else delete d.target;
      Object.keys(ins).forEach(function (k) { ins[k].disabled = !on; });
      onChange();
    }
    Object.keys(ins).forEach(function (k) { ins[k].addEventListener("input", sync); });
    var cb = h("input", { type: "checkbox", class: "tg-on" }); cb.checked = on;
    cb.addEventListener("change", function () { on = cb.checked; sync(); });
    var est = E ? h("div", { class: "tg-est" },
        h("p", { "data-notr": "", text: EN() ? "Basal " + nf(E.bmr, 0) + " kcal × activity " + nf(E.pal, 2) + " = " + nf(E.tdee, 0) + " kcal maintenance" + (E.goal ? "; for “" + T(E.goal) + "” " + nf(E.kcal, 0) + " kcal" : "") + "."
          : "Bazal " + nf(E.bmr, 0) + " kcal × aktivite " + nf(E.pal, 2) + " = " + nf(E.tdee, 0) + " kcal koruma" + (E.goal ? "; “" + (AVF.goalText ? AVF.goalText(E.goal) : E.goal) + "” hedefi için " + nf(E.kcal, 0) + " kcal" : "") + "." }),
        h("p", { class: "mbar", "data-notr": "" }, h("span", null, h("small", { text: "Protein" }), h("b", { text: E.p + " g" })), h("span", null, h("small", { text: "Karbonhidrat" }), h("b", { text: E.c + " g" })), h("span", null, h("small", { text: "Yağ" }), h("b", { text: E.f + " g" }))),
        E.missing.length ? h("small", { class: "hint", "data-notr": "", text: EN() ? "Not declared by the member: " + E.missing.map(function (k) { return MISS_EN[k]; }).join(", ") + ". Average values were assumed." : "Üyenin belirtmediği: " + E.missing.map(function (k) { return MISS[k]; }).join(", ") + ". Ortalama değer kabul edildi." }) : null,
        h("button", { type: "button", class: "btn sm ghost", onclick: function () { ins.kcal.value = E.kcal; ins.p.value = E.p; ins.c.value = E.c; ins.f.value = E.f; if (!on) { on = true; cb.checked = true; } sync(); } }, AVF.icon("check", "bico"), h("span", { text: "Tahmini değerleri kullan" })))
      : h("p", { class: "hint", text: "Boy, kilo ve yaş bilgisi olmadığı için tahmin yapılamıyor; hedefi elle girebilirsiniz." });
    AVF.mount(box, h("div", { class: "pl-h" }, h("span", { class: "tile" }, AVF.icon("flag")), h("div", null, h("b", { text: "Günlük hedef" }), h("small", { text: "Tahmini ihtiyaç yalnız size gösterilir; işaretlerseniz hedef üyenin planında görünür." }))),
      est,
      h("label", { class: "chk" }, cb, h("span", { text: "Günlük hedefi plana yaz (üye görür)" })),
      h("div", { class: "tg-in" }, h("label", null, h("small", { text: "Kalori" }), ins.kcal), h("label", null, h("small", { text: "Protein" }), ins.p), h("label", null, h("small", { text: "Karbonhidrat" }), ins.c), h("label", null, h("small", { text: "Yağ" }), ins.f)),
      sumEl,
      h("small", { class: "hint", text: "Tahmin: Mifflin–St Jeor bazal metabolizma × beyan edilen günlük adım ve antrenman günü; yağ yakımında %20 açık, kas kazanımında %10, güç artışında %5 fazla. Bir başlangıç noktasıdır; üyenin haftalık gelişimine göre ayarlayın." }));
    Object.keys(ins).forEach(function (k) { ins[k].disabled = !on; });
    var o0 = read(); sumEl.textContent = EN() ? "From macros: " + nf((o0.p || 0) * 4 + (o0.c || 0) * 4 + (o0.f || 0) * 9, 0) + " kcal" : "Makrolardan: " + nf((o0.p || 0) * 4 + (o0.c || 0) * 4 + (o0.f || 0) * 9, 0) + " kcal";
    return box;
  }

  // ---- beslenme (günler adla; en az 2 öğün, ilk ve son öğün sabit; öğünler açılıp kapanır; çiğ / haşlanmış ağırlık)
  function nutritionEd(root, d, changed, ctx) {
    var P = ctx && ctx.profile, FAST = !!(P && P.fasting), nm0 = FAST ? 2 : P && P.meals_per_day >= 2 ? Math.min(CAT.mealsMax, P.meals_per_day) : 2;
    function blankMeals(n) { var a = []; for (var i = 0; i < n; i++) a.push({ items: [], note: "" }); return a; }
    d = d || { meals: blankMeals(nm0), note: "" };
    var days = d.days ? d.days : [{ title: "", meals: d.meals && d.meals.length ? d.meals : blankMeals(nm0), note: "" }];
    days.forEach(function (x) { while (x.meals.length < (CAT.mealsMin || 2)) x.meals.push({ items: [], note: "" }); });
    var cur = 0, DMAX = CAT.nutritionDaysMax || 7, shut = {};
    var total = h("div", { class: "pl-total" }), list = h("div", { class: "stack" }), dayBar = h("div", { class: "pl-dayed" }), gnote = ta(d.note, "Genel not (isteğe bağlı)"), pk = {}, ebox = h("div");
    gnote.addEventListener("input", function () { d.note = gnote.value; changed(); });
    var groups = CAT.foodGroups.map(function (gr) { return { key: gr[0], name: gr[1], icon: gr[2], items: CAT.foods.filter(function (f) { return f.group === gr[0]; }).map(function (f) {
      return { value: f.key, label: f.name, sub: f.fiberOnly ? (EN() ? "fibre " : "lif ") + nf(f.fiber) + " g/100 g" : f.unit === "adet" ? (EN() ? "by count" : "adet") : nf(f.kcal, 0) + " kcal/100 g", glyph: function () { return AVF.glyph("food", f.key); } }; }) }; });
    function dm() { return days[cur]; }
    function dayName(i) { return days[i].title || (days.length > 1 ? (i + 1) + ". Gün" : T("Her gün")); }
    function paintTotal() {
      var all = []; dm().meals.forEach(function (m) { m.items.forEach(function (it) { var f = foodOf(it.food); if (f && it.qty) all.push(macro(f, Number(it.qty) || 0, it.basis)); }); });
      var t = sum(all);
      AVF.mount(total, h("b", { class: "pl-tt", "data-notr": "", text: dayName(cur) + " — " + T("Günlük toplam") }), macroBar(t, true), targetDiff(t, d.target),
        t.fib ? h("div", { class: "pl-fib" }, AVF.icon("leaf"), h("small", { text: "Toplam lif (yeşillik ve serbest sebzeler makroya eklenmez)" }), h("b", { "data-notr": "", text: nf(t.fib) + " g" })) : null,
        h("small", { class: "hint", text: "Besinler varsayılan olarak çiğ ağırlıktır; pişirilen besinlerde “Haşlanmış” seçilirse değer çiğ karşılığından hesaplanır. Yumurta adet, diğerleri gram; üyeye gram ve lbs gösterilir." }));
    }
    function used(except) { return days.filter(function (x, i) { return i !== except && x.title; }).map(function (x) { return x.title; }); }
    function paintDays() {
      var sel2 = daySelect(dm().title, used(cur), days.length === 1, function (v) { dm().title = v; changed(); paintDays(); paintTotal(); });
      AVF.mount(dayBar,
        h("div", { class: "pl-days", role: "tablist", "aria-label": "Beslenme günleri" }, days.map(function (x, i) {
          return h("button", { type: "button", role: "tab", class: "pl-day" + (i === cur ? " on" : ""), "aria-selected": String(i === cur), onclick: function () { cur = i; pk = {}; paintAll(); } }, h("span", { text: dayName(i) }));
        })),
        h("div", { class: "pl-dayrow" }, AVF.field("Gün", sel2, { optional: true, icon: "calendar" }),
          h("div", { class: "row" },
            days.length < DMAX ? addBtn("Gün ekle", function () {
              if (days.length === 1 && !days[0].title) days[0].title = WK()[0];
              days.push({ title: nextFreeDay(used(-1)), meals: blankMeals(Math.max(2, dm().meals.length)), note: "" }); cur = days.length - 1; pk = {}; paintAll(); changed();
            }) : null,
            days.length < DMAX ? h("button", { type: "button", class: "btn ghost sm", onclick: function () {
              if (days.length === 1 && !days[0].title) days[0].title = WK()[0];
              var c = JSON.parse(JSON.stringify(dm())); c.title = nextFreeDay(used(-1)); days.splice(cur + 1, 0, c); cur++; pk = {}; paintAll(); changed();
            } }, AVF.icon("copy"), h("span", { text: "Günü kopyala" })) : null,
            days.length > 1 ? h("button", { type: "button", class: "btn ghost sm", onclick: function () { if (!window.confirm(T("Bu gün ve içindeki öğünler kaldırılsın mı?"))) return; days.splice(cur, 1); cur = Math.max(0, cur - 1); pk = {}; paintAll(); changed(); } }, AVF.icon("trash"), h("span", { text: "Günü kaldır" })) : null)),
        h("small", { class: "hint", "data-notr": "", text: EN() ? days.length + " / " + DMAX + " days · a single day (“Every day”) applies to the whole week; add days for a plan that changes day to day." : days.length + " / " + DMAX + " gün · Tek gün (“Her gün”) tüm hafta geçerlidir; günden güne değişen plan için gün ekleyin." }));
    }
    function paintAll(focusMeal) { paintDays(); paint(focusMeal); }
    function paint(focusMeal) {
      var dd = dm(), n = dd.meals.length, cards = [];
      keepScroll(list, function () {
        var mealsEl = dd.meals.map(function (m, i) {
          var fixed = i === 0 || i === n - 1, key = cur + ":" + i, mm = h("div"), kc = h("small", { class: "pl-kc", "data-notr": "" });
          function mt() { return sum(m.items.map(function (it) { var f = foodOf(it.food); return f && it.qty ? macro(f, Number(it.qty) || 0, it.basis) : Z; })); }
          function paintMeal() { var t = mt(); AVF.mount(mm, macroBar(t)); kc.textContent = m.items.length + (EN() ? " items · " : " besin · ") + nf(t.kcal, 0) + " kcal"; }
          pk[i] = pk[i] || {};
          var add = picker({ label: "Besin ekle", state: pk[i], groups: groups, isOn: function (key2) { return m.items.some(function (x) { return x.food === key2; }); }, onPick: function (g, key2) {
            var f = foodOf(key2), ex = m.items.filter(function (x) { return x.food === f.key; })[0];
            if (ex) { AVF.toast(T("Bu besin bu öğünde zaten var; miktarını güncelleyin.")); var q0 = list.querySelector('[data-meal="' + i + '"] [data-food="' + f.key + '"] input'); if (q0) { q0.focus(); q0.select(); } return; }
            m.items.push({ food: f.key, qty: f.unit === "adet" ? 1 : 100, note: "" }); shut[key] = false; paint(); changed();
          } });
          var mn = ta(m.note, "Öğün notu (isteğe bağlı)"); mn.addEventListener("input", function () { m.note = mn.value; changed(); });
          var rows = h("div", { class: "pl-rows" }, m.items.map(function (it, j) {
            var f = foodOf(it.food); if (!f) return null;
            var q = numIn(it.qty, f.unit === "adet" ? "adet" : "g", "96px", f.unit === "adet" ? 0 : 1), out = h("small", { class: "pl-m", "data-notr": "" }), nt = AVF.input("text", { maxlength: "200", placeholder: "Not", value: it.note || "", "aria-label": "Not" });
            function upd() { var v = Number(q.value) || 0, mc = macro(f, v, it.basis); out.textContent = (f.unit === "adet" ? "≈ " + nf(mc.g, 0) + " g · " : it.basis === "cooked" ? "≈ " + nf(mc.g, 0) + (EN() ? " g raw · " : " g çiğ · ") : nf(v / LB, 2) + " lbs · ") + (f.fiberOnly ? fibTxt(mc) : mtxt(mc)); }
            q.addEventListener("input", function () { it.qty = q.value === "" ? "" : Number(q.value); upd(); paintMeal(); paintTotal(); changed(); });
            nt.addEventListener("input", function () { it.note = nt.value; changed(); });
            // v29: ağırlık türü — Çiğ / Haşlanmış (yalnız pişirilen besinler)
            var bas = f.unit !== "adet" && f.cook ? h("div", { class: "useg pl-basis", role: "radiogroup", "aria-label": "Ağırlık türü" }, [["raw", "scale", "Çiğ ağırlık"], ["cooked", "flame", "Haşlanmış ağırlık"]].map(function (b) {
              var on = (it.basis || "raw") === b[0];
              return h("button", { type: "button", role: "radio", "aria-checked": String(on), "aria-pressed": String(on), title: T(b[2]), onclick: function () { if (b[0] === "raw") delete it.basis; else it.basis = "cooked"; paint(); paintTotal(); changed(); } }, AVF.icon(b[1]), h("span", { text: b[2] }));
            })) : null;
            upd();
            return h("div", { class: "pl-row", "data-food": f.key }, h("span", { class: "pl-n" }, AVF.glyph("food", f.key), h("span", { text: f.name })),
              h("label", { class: "pl-qi" }, q, h("span", { text: f.unit === "adet" ? "adet" : "g" })), bas, nt, xBtn(function () { m.items.splice(j, 1); paint(); changed(); }), out);
          }));
          var empty = !m.items.length;
          var card = h("section", { class: "pl-card pl-fold" + (shut[key] ? " shut" : "") + (empty ? " empty" : ""), "data-meal": String(i) });
          var head = h("div", { class: "pl-h pl-fh" },
            h("button", { type: "button", class: "pl-fbtn", "aria-expanded": String(!shut[key]), onclick: function () { shut[key] = !shut[key]; card.classList.toggle("shut", !!shut[key]); this.setAttribute("aria-expanded", String(!shut[key])); } },
              h("span", { class: "tile" }, AVF.icon(i === 0 ? "sun" : i === n - 1 ? "moon" : "utensils")), h("span", { class: "pl-ft" }, h("b", { text: mealName(i, n, FAST) }), kc), AVF.icon("chev", "pl-fc")),
            fixed ? h("span", { class: "chip pl-fix", title: T("İlk ve son öğün kaldırılamaz; yalnız içindekiler silinebilir.") }, AVF.icon("lock"), h("span", { text: "Sabit öğün" }))
              : xBtn(function () { if (m.items.length && !window.confirm(T("Bu öğün ve içindeki besinler kaldırılsın mı?"))) return; dd.meals.splice(i, 1); shut = {}; pk = {}; paint(); changed(); }, "Öğünü kaldır"));
          AVF.mount(card, head, h("div", { class: "pl-fb" }, empty ? h("p", { class: "pl-need", text: fixed ? "Bu öğüne en az bir besin ekleyin." : "Bu öğüne en az bir besin ekleyin; kullanmayacaksanız öğünü kaldırın." }) : null, rows, add, mm, mn));
          card._set = function (v) { shut[key] = !v; card.classList.toggle("shut", !v); };
          paintMeal(); cards.push(card);
          return card;
        });
        AVF.mount(list, allToggle(cards), mealsEl, h("div", { class: "row" }, dd.meals.length < (FAST ? 2 : CAT.mealsMax) ? addBtn("Öğün ekle", function () {
            var at = dd.meals.length - 1; dd.meals.splice(at, 0, { items: [], note: "" }); shut = {}; pk = {}; paint(at); changed();
          }) : null,
          h("small", { class: "hint", "data-notr": "", text: EN() ? dd.meals.length + " / " + CAT.mealsMax + " meals · at least 2. “" + T(CAT.firstMeal) + "” and “" + T(CAT.lastMeal) + "” are fixed; meals you add go in between." : dd.meals.length + " / " + CAT.mealsMax + " öğün · en az 2. “" + CAT.firstMeal + "” ve “" + CAT.lastMeal + "” sabittir; eklenen öğünler araya girer." })),
          (function () { var dn = ta(dd.note, days.length > 1 ? "Gün notu (isteğe bağlı)" : "Ek not (isteğe bağlı)"); dn.addEventListener("input", function () { dd.note = dn.value; changed(); }); return days.length > 1 || dd.note ? dn : null; })());
      });
      paintTotal();
      if (focusMeal !== undefined) reveal(list.querySelector('[data-meal="' + focusMeal + '"]'));
    }
    paintAll();
    var tgtBox = targetCard(d, P && P.energy, function () { changed(); paintTotal(); });
    AVF.mount(root, profileNote(ctx, "nutrition"), tgtBox, dayBar, total, list, ebox, AVF.field("Genel not", gnote, { optional: true, icon: "notes" }), AVF.fixedNote(true));
    function clean(meals) { return meals.map(function (m) { return { items: m.items.filter(function (it) { return it.qty !== "" && it.qty !== null && Number(it.qty) > 0; }).map(function (it) { var o = { food: it.food, qty: it.qty, note: it.note || "" }; if (it.basis === "cooked") o.basis = "cooked"; return o; }), note: m.note }; }); }
    function validate() {
      var errs = [], emptyMid = 0;
      days.forEach(function (x, di) {
        var any = x.meals.some(function (m) { return m.items.length; });
        if (!any) return;
        if (FAST && x.meals.length > 2) errs.push((days.length > 1 ? dayName(di) + ": " : "") + T("Üye şu anda oruç tutuyor: en fazla 2 öğün yazılabilir (Sahur ve İftar). Fazla öğünleri kaldırın."));
        x.meals.forEach(function (m, i) { if (!m.items.length) { errs.push((days.length > 1 ? dayName(di) + " · " : "") + mealName(i, x.meals.length, FAST) + ": " + T("en az bir besin ekleyin.")); if (i > 0 && i < x.meals.length - 1) emptyMid++; } });
      });
      var te = targetErr(d.target); if (te) errs.push(te);
      AVF.mount(ebox, errList(errs, emptyMid ? h("button", { type: "button", class: "btn sm", onclick: function () {
        days.forEach(function (x) { x.meals = x.meals.filter(function (m, i) { return m.items.length || i === 0 || i === x.meals.length - 1; }); }); shut = {}; pk = {}; paintAll(); changed(); AVF.mount(ebox, null);
      } }, AVF.icon("trash", "bico"), h("span", { text: "Boş ara öğünleri sil" })) : null));
      if (errs.length) reveal(ebox);
      return errs;
    }
    return { validate: validate, get: function () {
      var o = days.length === 1 && !days[0].title && !days[0].note ? { meals: clean(days[0].meals), note: d.note }
        : { days: days.map(function (x, i) { return { title: x.title || (i + 1) + ". Gün", meals: clean(x.meals), note: x.note }; }), note: d.note };
      if (d.target) o.target = d.target;
      return o;
    } };
  }

  // ---- antrenman (gün sayısı üyenin beyanına göre; günler adla; set ≤ 5, tekrar 3–20; aynı gün aynı hareket bir kez; İzle)
  function trainingEd(root, d, changed, ctx) {
    var P = ctx && ctx.profile, nd0 = P && P.training_days ? Math.min(CAT.daysMax, P.training_days) : 3, W = WK();
    function blankDay(t) { return { title: t, groups: [], exercises: [], note: "" }; }
    d = d || { days: SPREAD[nd0].map(function (i) { return blankDay(W[i]); }), note: "" };
    d.days.forEach(function (dy) { dy.exercises.forEach(function (e) { delete e.weight; }); });
    var list = h("div", { class: "stack" }), gnote = ta(d.note, "Genel not (isteğe bağlı)"), pk = {}, ebox = h("div"), cnt = h("div", { class: "pl-dcount" });
    var SMAX = CAT.setsMax || 5, RMIN = CAT.repsMin || 3, RMAX = CAT.repsMax || 20;
    gnote.addEventListener("input", function () { d.note = gnote.value; changed(); });
    function repsOk(r) { var m = /^(\d{1,2})(?:-(\d{1,2}))?$/.exec(String(r || "")); if (!m) return false; var a = +m[1], b = m[2] ? +m[2] : a; return a >= RMIN && a <= RMAX && b >= RMIN && b <= RMAX && b >= a; }
    function paintCount() {
      var s2 = h("select", { class: "inp", "aria-label": "Antrenman günü sayısı" }, [1, 2, 3, 4, 5, 6, 7].map(function (x) { return h("option", { value: String(x), text: x + (EN() ? " days" : " gün") }); }));
      s2.value = String(d.days.length);
      s2.addEventListener("change", function () {
        var n = Number(s2.value);
        if (n < d.days.length) { var cut = d.days.slice(n); if (cut.some(function (x) { return x.exercises.length; }) && !window.confirm(T("Fazla günler ve içindeki hareketler kaldırılsın mı?"))) { s2.value = String(d.days.length); return; } d.days = d.days.slice(0, n); }
        while (d.days.length < n) d.days.push(blankDay(nextFreeDay(d.days.map(function (x) { return x.title; }))));
        pk = {}; paintCount(); paint(); changed();
      });
      var diff = P && P.training_days && P.training_days !== d.days.length;
      AVF.mount(cnt, AVF.field("Antrenman günü sayısı", s2, { optional: true, icon: "calendar" }), diff ? h("p", { class: "hint warnc", text: EN() ? "The member declared " + P.training_days + " days; the plan has " + d.days.length + "." : "Üye " + P.training_days + " gün belirtti; planda " + d.days.length + " gün var." }) : null);
    }
    function paint(focusDay) {
      keepScroll(list, function () {
        AVF.mount(list, d.days.map(function (dy, i) {
          var dsel = daySelect(dy.title, d.days.filter(function (x, k) { return k !== i && x.title; }).map(function (x) { return x.title; }), false, function (v) { dy.title = v; changed(); paint(); });
          var chips = h("div", { class: "pl-gsel", role: "group", "aria-label": "Kas grupları" }, CAT.groups.map(function (g) {
            var on = dy.groups.indexOf(g.key) >= 0;
            return h("button", { type: "button", class: "ch" + (on ? " on" : ""), "aria-pressed": String(on), onclick: function () {
              if (on) { if (dy.exercises.some(function (e) { return e.group === g.key; }) && !window.confirm(T("Bu kas grubundaki hareketler de kaldırılsın mı?"))) return; dy.groups = dy.groups.filter(function (x) { return x !== g.key; }); dy.exercises = dy.exercises.filter(function (e) { return e.group !== g.key; }); } else dy.groups.push(g.key);
              paint(); changed();
            } }, h("span", { class: "chi" }, AVF.icon(g.icon)), h("span", { text: short(g.name) }));
          }));
          var vol = h("div", { class: "pl-vol" });
          function paintVol() {
            var sets = 0, reps = 0, perG = {};
            dy.exercises.forEach(function (e) { if (e.group === "cardio") return; var s = Number(e.sets) || 0, r = repsAvg(e.reps); sets += s; reps += s * r; perG[e.group] = (perG[e.group] || 0) + s; });
            AVF.mount(vol, stat("layers", "Toplam set", String(sets)), stat("refresh", "Toplam tekrar", nf(reps, 0)),
              Object.keys(perG).map(function (k) { var g = groupOf(k); return stat(g.icon, short(g.name), perG[k] + (EN() ? " sets" : " set")); }));
          }
          var has = function (x) { return dy.exercises.some(function (e) { return !e.custom && e.name === x; }); };
          var secs = dy.groups.map(function (gk) {
            var g = groupOf(gk); pk[i + gk] = pk[i + gk] || {};
            var rows = dy.exercises.map(function (e, j) { return e.group === gk ? exRow(dy, e, j, paintVol) : null; }).filter(Boolean);
            var add = picker({ label: short(g.name) + " hareketi ekle", state: pk[i + gk], isOn: has, groups: [{ key: gk, name: g.name, icon: g.icon, items: g.exercises.map(function (x) { return { value: x, label: x, glyph: function () { return h("span", { class: "gly t-s" }, AVF.icon(g.icon, "gly-s")); } }; }).concat([{ value: "__custom", label: "Listede yok — özel hareket", glyph: function () { return h("span", { class: "gly t-y" }, AVF.icon("pen", "gly-s")); } }]) }],
              onPick: function (gk2, x) {
                if (dy.exercises.length >= CAT.exercisesMax) return AVF.toast(T("Bir günde en fazla 20 hareket olabilir."));
                if (x !== "__custom" && has(x)) return AVF.toast(T("Bu hareket bu güne zaten eklendi."));
                var custom = x === "__custom";
                dy.exercises.push(gk === "cardio" ? { group: gk, name: custom ? "" : x, custom: custom, minutes: 20, note: "" } : { group: gk, name: custom ? "" : x, custom: custom, sets: 3, reps: "10", note: "" });
                paint(); changed();
              } });
            return h("div", { class: "pl-gsec" }, h("h5", null, h("span", { class: "gly t-s" }, AVF.icon(g.icon, "gly-s")), g.name), h("div", { class: "pl-rows" }, rows), add);
          });
          paintVol();
          var dn = ta(dy.note, "Gün notu (isteğe bağlı)"); dn.addEventListener("input", function () { dy.note = dn.value; changed(); });
          return h("section", { class: "pl-card" + (dy.exercises.length ? "" : " empty"), "data-day": String(i) }, h("div", { class: "pl-h" }, h("span", { class: "tile" }, AVF.icon("dumb")), dsel,
              h("span", { class: "chip", "data-notr": "", text: (i + 1) + ". " + T("antrenman") })),
            dy.exercises.length >= (CAT.exercisesMin || 3) ? null : h("p", { class: "pl-need", "data-notr": "", text: EN() ? "Add at least " + (CAT.exercisesMin || 3) + " exercises to this day (now " + dy.exercises.length + ")." : "Bu güne en az " + (CAT.exercisesMin || 3) + " hareket ekleyin (şu an " + dy.exercises.length + ")." }),
            h("p", { class: "hint", text: "Kas gruplarını seçin (birden fazla seçilebilir):" }), chips, secs, vol, dn);
        }));
      });
      if (focusDay !== undefined) reveal(list.querySelector('[data-day="' + focusDay + '"]'));
    }
    function exRow(dy, e, j, paintVol) {
      var name = e.custom ? AVF.input("text", { maxlength: "60", value: e.name, placeholder: "Hareket adı", "aria-label": "Hareket adı" }) : h("span", { text: e.name });
      if (e.custom) name.addEventListener("input", function () { e.name = name.value; changed(); });
      var nt = AVF.input("text", { maxlength: "200", placeholder: "Not", value: e.note || "", "aria-label": "Not" }); nt.addEventListener("input", function () { e.note = nt.value; changed(); });
      var rm = xBtn(function () { dy.exercises.splice(j, 1); paint(); changed(); });
      var g = groupOf(e.group), ic = h("span", { class: "gly t-s mi" }, AVF.muscleIcon ? AVF.muscleIcon(e.group, 16) : AVF.icon(g ? g.icon : "dumb", "gly-s")), mv = !e.custom && AVF.moveButton ? AVF.moveButton(e.name, e.group) : null;
      if (e.group === "cardio") {
        var mi = numIn(e.minutes, "dk", "84px", 0); mi.addEventListener("input", function () { e.minutes = num(mi.value); changed(); });
        return h("div", { class: "pl-row" }, h("span", { class: "pl-n" }, ic, name, mv), h("label", { class: "pl-qi" }, mi, h("span", { text: "dk" })), nt, rm);
      }
      if (Number(e.sets) > SMAX) e.sets = SMAX;
      var st = sel([1, 2, 3, 4, 5].slice(0, SMAX).map(function (x) { return [String(x), x + " set"]; }), e.sets, "Set");
      var rp = AVF.input("text", { maxlength: "5", value: e.reps, placeholder: "10 / 8-12", "aria-label": "Tekrar", inputmode: "numeric", style: "max-width:96px" });
      var rl = h("label", { class: "pl-qi" + (repsOk(e.reps) ? "" : " bad"), title: T("Tekrar 3–20 arasında olmalıdır (ör. 10 veya 8-12).") }, rp, h("span", { text: "tekrar" }));
      rp.addEventListener("input", function () { var v = rp.value.replace(/[^0-9-]/g, "").replace(/-+/g, "-").replace(/^-/, ""); if (v !== rp.value) rp.value = v; e.reps = v; rl.classList.toggle("bad", !repsOk(v)); changed(); paintVol(); });
      st.addEventListener("change", function () { e.sets = Number(st.value); changed(); paintVol(); });
      return h("div", { class: "pl-row" + (e.ss ? " pl-ssrow" : ""), "data-ss": e.ss || null }, h("span", { class: "pl-n" }, ic, name, mv, e.ss ? h("span", { class: "sp-num", title: T("Süper set"), "data-notr": "", text: e.ss }) : null), st, rl, nt, ssBtn(dy, e, j), rm);
    }
    // v37: SÜPER SET — hareketi listede kendisinden sonra gelen hareketle bağlar (en fazla 3 hareket); yeniden basınca çözer
    function ssBtn(dy, e, j) {
      var nx = dy.exercises[j + 1], on = !!e.ss;
      var partner = on ? dy.exercises.filter(function (x) { return x !== e && x.ss === e.ss; }).map(function (x) { return x.name; }).join(", ") : nx ? nx.name : "";
      return h("button", { type: "button", class: "btn ghost sm pl-ssb" + (on ? " on" : ""), "aria-pressed": String(on),
        title: on ? T("Süper seti çöz") + (partner ? " (" + partner + ")" : "") : nx ? T("Sonraki hareketle süper set yap") + ": " + nx.name : T("Süper set için bu hareketten sonra bir hareket daha ekleyin."),
        onclick: function () {
          if (on) { var tg = e.ss; dy.exercises.forEach(function (x) { if (x.ss === tg) delete x.ss; }); paint(); changed(); return; }
          if (!nx) return AVF.toast(T("Süper set için bu hareketten sonra bir hareket daha ekleyin."));
          var tag = nx.ss;
          if (tag && dy.exercises.filter(function (x) { return x.ss === tag; }).length >= 3) return AVF.toast(T("Bir süper sette en fazla 3 hareket olabilir."));
          if (!tag) { var used = dy.exercises.map(function (x) { return x.ss; }); tag = "ABCDEFGH".split("").filter(function (L) { return used.indexOf(L) < 0; })[0] || "A"; nx.ss = tag; }
          e.ss = tag; paint(); changed();
        } }, AVF.icon("link"), h("span", { text: on ? "Süper set " + e.ss : "Süper set" }));
    }
    function validate() {
      var errs = [];
      d.days.forEach(function (dy, i) {
        var nm = dy.title || (i + 1) + ". Gün";
        if (!dy.title) errs.push((i + 1) + ". " + T("antrenman") + ": " + T("gün seçin."));
        var nEx = dy.exercises.filter(function (e) { return e.name; }).length, MIN = CAT.exercisesMin || 3;
        if (nEx < MIN) errs.push(nm + ": " + (EN() ? "add at least " + MIN + " exercises (now " + nEx + ")." : "en az " + MIN + " hareket ekleyin (şu an " + nEx + ")."));
        dy.exercises.forEach(function (e) { if (e.group !== "cardio" && e.name && !repsOk(e.reps)) errs.push(nm + " · " + e.name + ": " + T("tekrar 3–20 arasında olmalıdır.")); if (e.custom && !e.name) errs.push(nm + ": " + T("özel hareketin adını yazın.")); });
      });
      AVF.mount(ebox, errList(errs)); if (errs.length) reveal(ebox);
      return errs;
    }
    paintCount(); paint();
    AVF.mount(root, profileNote(ctx, "training"), cnt, list, ebox, AVF.field("Genel not", gnote, { optional: true, icon: "notes" }));
    return { validate: validate, get: function () { return { days: d.days.map(function (dy) { return { title: dy.title, groups: dy.groups, exercises: dy.exercises.filter(function (e) { return e.name; }), note: dy.note }; }), note: d.note }; } };
  }

  // ---- supplement (v29: ürüne uygun birim; miktar ve zaman zorunlu; aynı supplement aynı zamana bir kez; kullanım günleri)
  function suppEd(root, d, changed) {
    d = d || { items: [], note: "" };
    var list = h("div", { class: "pl-rows" }), gnote = ta(d.note, "Genel not (isteğe bağlı)"), pk = { open: true }, tot = h("div", { class: "pl-total" }), pkBox = h("div"), ebox = h("div");
    gnote.addEventListener("input", function () { d.note = gnote.value; changed(); });
    var UM = CAT.suppUnitMap || {};
    function unitsOf(n) { return UM[n] || CAT.suppUnits; }
    d.items.forEach(function (it) { var u = unitsOf(it.name); if (u.indexOf(it.unit) < 0) it.unit = u[0]; it.days = it.days || []; });
    var groups = CAT.supps.map(function (g) { return { key: g.key, name: g.name, icon: g.icon, items: g.items.map(function (x) { return { value: x, label: x, sub: unitsOf(x).join(" / "), glyph: function () { return AVF.suppGlyph(CAT, x); } }; }) }; });
    function paintTot() { var t = suppTotal(d); AVF.mount(tot, h("b", { class: "pl-tt", text: "Supplementlerin günlük makro değeri" }), macroBar(t, true), h("small", { class: "hint", text: "Kalori içeren supplementler (protein, karbonhidrat, yağ) tipik ürün değeriyle hesaplanır; beslenme programının genel tablosuna eklenir." })); }
    function clash(it) {
      var ds = it.days && it.days.length ? it.days : [0, 1, 2, 3, 4, 5, 6];
      return d.items.some(function (o) { if (o === it || o.name !== it.name) return false; var od = o.days && o.days.length ? o.days : [0, 1, 2, 3, 4, 5, 6]; return o.when.some(function (w) { return it.when.indexOf(w) >= 0; }) && od.some(function (x) { return ds.indexOf(x) >= 0; }); });
    }
    function paint() {
      keepScroll(list, function () {
        AVF.mount(list, d.items.length ? d.items.map(function (it, i) {
          var am = numIn(it.amount, "Miktar", "96px"), U = unitsOf(it.name), un = sel(U.map(function (u) { return [u, u]; }), it.unit, "Birim"), tm = sel([1, 2, 3, 4, 5, 6].map(function (x) { return [String(x), "Günde " + x]; }), it.times, "Günde kaç kez");
          var mo = h("small", { class: "pl-m", "data-notr": "" }), row;
          function upd() {
            var mc = AVF.suppMacro(it), lb = it.unit === "g" && it.amount ? nf(it.amount / LB, 4) + " lbs" : "";
            mo.textContent = [lb, mc ? (EN() ? "Daily: " : "Günlük: ") + mtxt(mc) : ""].filter(Boolean).join(" · "); paintTot();
            if (row) { row.classList.toggle("bad", !(Number(it.amount) > 0) || !it.when.length || clash(it)); }
          }
          var stt = h("div", { class: "useg seg3", role: "radiogroup", "aria-label": "Açlık / tokluk" }, CAT.suppState.map(function (s) {
            return h("button", { type: "button", role: "radio", "aria-checked": String(it.state === s[0]), "aria-pressed": String(it.state === s[0]), onclick: function (ev) { it.state = s[0]; Array.prototype.forEach.call(ev.currentTarget.parentNode.children, function (b) { var on = b === ev.currentTarget; b.setAttribute("aria-pressed", String(on)); b.setAttribute("aria-checked", String(on)); }); changed(); } }, s[1]);
          }));
          // v36: öğün yuvaları (Sabah … Son Öğün) ve diğer zamanlar ayrı gruplarda; eski zamanlar yalnız seçiliyse gösterilir
          function wbox(w) {
            var c = h("input", { type: "checkbox", checked: it.when.indexOf(w[0]) >= 0 });
            c.addEventListener("change", function () { it.when = c.checked ? it.when.concat([w[0]]) : it.when.filter(function (x) { return x !== w[0]; }); if (it.times < it.when.length) { it.times = it.when.length; tm.value = String(it.times); } upd(); changed(); });
            return h("label", { class: "check" }, c, w[1]);
          }
          var whens = h("div", { class: "pl-when", role: "group", "aria-label": "Kullanım zamanı" },
            h("div", { class: "pl-when-g" }, h("small", { text: "Öğün" }), CAT.suppWhen.filter(function (w) { return w[2] === "meal"; }).map(wbox)),
            h("div", { class: "pl-when-g" }, h("small", { text: "Diğer zamanlar" }), CAT.suppWhen.filter(function (w) { return w[2] === "extra" || (w[2] === "legacy" && it.when.indexOf(w[0]) >= 0); }).map(wbox)));
          var W = WK(), dayEl = h("div", { class: "pl-sdays", role: "group", "aria-label": "Kullanım günleri" });
          function paintDays() {
            var every = !it.days.length || it.days.length === 7;
            AVF.mount(dayEl, h("button", { type: "button", class: "ch" + (every ? " on" : ""), "aria-pressed": String(every), onclick: function () { it.days = []; paintDays(); upd(); changed(); } }, h("span", { text: "Her gün" })),
              W.map(function (w, k) { var on = !every && it.days.indexOf(k) >= 0; return h("button", { type: "button", class: "ch" + (on ? " on" : ""), "aria-pressed": String(on), title: T(w), onclick: function () {
                var cur = every ? [] : it.days.slice(); var ix = cur.indexOf(k); if (ix >= 0) cur.splice(ix, 1); else cur.push(k); cur.sort(); it.days = cur.length === 7 ? [] : cur; paintDays(); upd(); changed(); } }, h("span", { text: T(w).slice(0, 3) })); }));
          }
          paintDays();
          var nt = AVF.input("text", { maxlength: "200", placeholder: "Not", value: it.note || "", "aria-label": "Not" });
          am.addEventListener("input", function () { it.amount = num(am.value); upd(); changed(); });
          un.addEventListener("change", function () { it.unit = un.value; upd(); changed(); });
          tm.addEventListener("change", function () { it.times = Math.max(Number(tm.value), it.when.length || 1); tm.value = String(it.times); upd(); changed(); });
          nt.addEventListener("input", function () { it.note = nt.value; changed(); });
          row = h("div", { class: "pl-row pl-wide" }, h("span", { class: "pl-n" }, AVF.suppGlyph(CAT, it.name), h("span", { text: it.name })), xBtn(function () { d.items.splice(i, 1); paint(); changed(); }),
            h("label", { class: "pl-qi" }, am, un), tm, stt, h("small", { class: "pl-lab", text: "Kullanım zamanı (zorunlu)" }), whens, h("small", { class: "pl-lab", text: "Kullanım günleri" }), dayEl, nt, mo);
          upd();
          return row;
        }) : h("p", { class: "hint", text: "Henüz kalem eklenmedi. Aşağıdaki listeden ekleyin." }));
      });
      paintTot();
    }
    function paintPk() { AVF.mount(pkBox, picker({ label: "Supplement / vitamin / mineral ekle", state: pk, groups: groups, onPick: function (g, x) {
      if (d.items.length >= CAT.itemsMax) return AVF.toast(T("En fazla 40 kalem eklenebilir."));
      var U = unitsOf(x), M = CAT.suppMacros[x], unit = M && M.unitG && M.unitG["ölçek"] && U.indexOf("ölçek") >= 0 ? "ölçek" : U[0];
      var dup = d.items.some(function (o) { return o.name === x; });
      d.items.push({ group: g, name: x, amount: "", unit: unit, times: 1, state: "any", when: [], days: [], note: "" }); paint(); changed();
      AVF.toast(T(dup ? "Eklendi. Aynı supplement için farklı bir kullanım zamanı seçin." : "Eklendi."));
    } })); }
    function validate() {
      var errs = [];
      d.items.forEach(function (it) {
        if (!(Number(it.amount) > 0)) errs.push(it.name + ": " + T("miktar girin."));
        if (!it.when.length) errs.push(it.name + ": " + T("kullanım zamanını seçin."));
        else if (clash(it)) errs.push(it.name + ": " + T("aynı zamana iki kez yazılamaz; farklı bir zaman seçin ya da tek kalemde birleştirin."));
      });
      var uniq = []; errs.forEach(function (e) { if (uniq.indexOf(e) < 0) uniq.push(e); });
      AVF.mount(ebox, errList(uniq)); if (uniq.length) reveal(ebox);
      return uniq;
    }
    paint(); paintPk();
    AVF.mount(root, tot, list, ebox, pkBox, AVF.field("Genel not", gnote, { optional: true, icon: "notes" }));
    return { validate: validate, get: function () { return { items: d.items.map(function (it) { var o = Object.assign({}, it); if (!o.days || o.days.length === 7) o.days = []; return o; }), note: d.note }; } };
  }

  // ---- farmakoloji
  function pharmaEd(root, d, changed) {
    d = d || { items: [], note: "" };
    var list = h("div", { class: "pl-rows" }), gnote = ta(d.note, "Genel not (isteğe bağlı)"), pk = { open: true }, pkBox = h("div");
    gnote.addEventListener("input", function () { d.note = gnote.value; changed(); });
    var groups = CAT.pharma.map(function (g) { return { key: g.key, name: g.name, icon: g.icon, items: g.items.map(function (x) {
      var inf = CAT.pharmaInfo[x] || [], sub = inf[1] == null ? "" : g.mode === "inj" ? inf[1] + " mg/mL" : g.mode === "oral" ? inf[1] + " mg/tb" : Array.isArray(inf[1]) ? inf[1].join(" / ") + " " + (inf[2] || "mg") : "";
      return { value: x, label: x, sub: sub, glyph: function () { return AVF.pharmaGlyph(CAT, g.key, x); } }; }) }; });
    function paint() {
      keepScroll(list, function () {
        AVF.mount(list, d.items.length ? d.items.map(function (it, i) {
          var g = phGroup(it.group) || {}, info = CAT.pharmaInfo[it.name] || [], calc = h("small", { class: "pl-m em", "data-notr": "" });
          function upd() {
            var c = AVF.pharmaCalc(it), t = [];
            if (c.conc) t.push(nf(c.conc, 3) + (info[2] === "IU" ? " IU/mL" : " mg/mL"));
            if (c.ml) t.push((EN() ? "per application " : "uygulama başına ") + nf(c.ml, 3) + " mL" + (g.mode === "pep" ? " (" + nf(c.units, 1) + (EN() ? " units)" : " ünite)") : ""));
            if (c.tabs) t.push((EN() ? "per application " : "uygulama başına ") + nf(c.tabs, 2) + (EN() ? " tablet(s)" : " tablet"));
            if (c.weekly) t.push((EN() ? "weekly " : "haftalık ") + nf(c.weekly, 3) + " " + it.unit, (EN() ? "daily average " : "günlük ortalama ") + nf(c.daily, 3) + " " + it.unit);
            calc.textContent = t.join(" · ") || T(g.mode === "inj" ? "mL hesabı için dozu girin." : g.mode === "pep" ? "mL hesabı için dozu girin." : "Tablet hesabı için dozu girin.");
          }
          var ds = numIn(it.dose, "Doz", "96px", 4), un = sel(CAT.doseUnits.map(function (u) { return [u, u]; }), it.unit, "Birim"), fq = sel(CAT.pharmaFreq, it.freq, "Sıklık"), wk = numIn(it.weeks, "hafta", "76px", 0);
          var extra = [];
          if (g.mode === "inj") { var cc = numIn(it.conc, "mg/mL", "90px", 2); cc.addEventListener("input", function () { it.conc = num(cc.value); upd(); changed(); }); extra.push(h("label", { class: "pl-qi" }, cc, h("span", { text: "mg/mL" }))); }
          if (g.mode === "oral") { var tb = numIn(it.tabMg, "mg/tb", "84px", 2); tb.addEventListener("input", function () { it.tabMg = num(tb.value); upd(); changed(); }); extra.push(h("label", { class: "pl-qi" }, tb, h("span", { text: "mg/tablet" }))); }
          if (g.mode === "pep") {
            var opts = Array.isArray(info[1]) ? info[1] : [];
            var vm = opts.length ? sel(opts.map(function (v) { return [String(v), v + " " + (info[2] || "mg")]; }).concat([["__", T("Diğer")]]), opts.indexOf(it.vialMg) >= 0 ? it.vialMg : (it.vialMg ? "__" : opts[0]), "Şişe") : null;
            var vmc = numIn(it.vialMg, "şişe", "84px", 2), bm = numIn(it.bacMl, "BAC mL", "84px", 2);
            if (vm) { vmc.hidden = opts.indexOf(it.vialMg) >= 0 || !it.vialMg ? true : false; vm.addEventListener("change", function () { if (vm.value === "__") { vmc.hidden = false; vmc.focus(); it.vialMg = num(vmc.value); } else { vmc.hidden = true; it.vialMg = Number(vm.value); } upd(); changed(); }); }
            vmc.addEventListener("input", function () { it.vialMg = num(vmc.value); upd(); changed(); });
            bm.addEventListener("input", function () { it.bacMl = num(bm.value); upd(); changed(); });
            extra.push(h("label", { class: "pl-qi" }, vm, vmc, h("span", { text: (info[2] || "mg") + " şişe" })), h("label", { class: "pl-qi" }, bm, h("span", { text: "mL BAC" })));
          }
          var nt = AVF.input("text", { maxlength: "200", placeholder: "Not", value: it.note || "", "aria-label": "Not" });
          ds.addEventListener("input", function () { it.dose = num(ds.value); upd(); changed(); });
          un.addEventListener("change", function () { it.unit = un.value; upd(); changed(); });
          fq.addEventListener("change", function () { it.freq = fq.value; upd(); changed(); });
          wk.addEventListener("input", function () { it.weeks = num(wk.value); changed(); });
          nt.addEventListener("input", function () { it.note = nt.value; changed(); });
          upd();
          return h("div", { class: "pl-row pl-wide" }, h("span", { class: "pl-n" }, AVF.pharmaGlyph(CAT, it.group, it.name), h("span", { text: it.name })), xBtn(function () { d.items.splice(i, 1); paint(); changed(); }),
            h("label", { class: "pl-qi" }, ds, un), fq, h("label", { class: "pl-qi" }, wk, h("span", { text: "hafta" })), extra, nt, calc);
        }) : h("p", { class: "hint", text: "Henüz madde eklenmedi. Aşağıdaki listeden ekleyin." }));
      });
    }
    function paintPk() { AVF.mount(pkBox, picker({ label: "Madde ekle", state: pk, groups: groups, onPick: function (gk, x) {
      if (d.items.length >= CAT.itemsMax) return AVF.toast(T("En fazla 40 kalem eklenebilir."));
      var g = phGroup(gk), info = CAT.pharmaInfo[x] || [], it = { group: gk, name: x, dose: "", unit: "mg", freq: g.mode === "inj" ? "w2" : "daily", weeks: "", note: "" };
      if (g.mode === "inj") it.conc = info[1] || "";
      if (g.mode === "oral") it.tabMg = info[1] == null ? "" : info[1];
      if (g.mode === "pep") { it.vialMg = Array.isArray(info[1]) ? info[1][0] : ""; it.bacMl = 2; it.unit = info[2] === "IU" ? "IU" : "mcg"; }
      d.items.push(it); paint(); changed(); AVF.toast(T("Eklendi."));
    } })); }
    paint(); paintPk();
    AVF.mount(root, h("p", { class: "note" }, AVF.icon("info", "bico"), h("span", { text: "Konsantrasyon (mg/mL), tablet mg ve şişe miktarı klasik piyasa sunumuyla ön dolu gelir; ürününüz farklıysa değiştirin. Doz, sıklık ve süreyi siz girersiniz; sistem doz önermez." })), list, pkBox, AVF.field("Genel not", gnote, { optional: true, icon: "notes" }));
    return { get: function () { return { items: d.items, note: d.note }; } };
  }

  // ---- değerli notlar
  function notesEd(root, d, changed) {
    d = d || { values: {}, notes: {}, note: "" }; d.values = d.values || {}; d.notes = d.notes || {};
    var gnote = ta(d.note, "Genel not (isteğe bağlı)"); gnote.addEventListener("input", function () { d.note = gnote.value; changed(); });
    AVF.mount(root, AVF.fixedNote(true), h("p", { class: "hint", text: "Yukarıdaki sabit notlar her üyeye otomatik gösterilir ve değiştirilemez. Aşağıdan üyeye özel değerleri seçin." }), h("div", { class: "pl-grid" }, Object.keys(CAT.notes).map(function (k) {
      var f = CAT.notes[k], old = d.values[k] && f.options.indexOf(d.values[k]) < 0 ? [[d.values[k], d.values[k] + " " + T("(eski seçenek)")]] : [];
      var s2 = sel([["", "Seçilmedi"]].concat(old, f.options.map(function (o) { return [o, o]; })), d.values[k] || "", f.label), t = ta(d.notes[k], f.label + " için not");
      s2.addEventListener("change", function () { if (s2.value) d.values[k] = s2.value; else delete d.values[k]; changed(); });
      t.addEventListener("input", function () { d.notes[k] = t.value; changed(); });
      return h("section", { class: "pl-card" }, h("div", { class: "pl-h" }, h("span", { class: "tile" }, AVF.icon(f.icon)), h("b", { text: f.label })), s2, t);
    })), AVF.field("Genel not", gnote, { optional: true, icon: "notes" }));
    return { get: function () { return d; } };
  }

  // ------------------------------------------------------------------ v41: BUGÜN — günün beslenmesi, antrenmanı, supplementleri, haftalık kontrol
  /** İstanbul saatine göre bugünün tarihi (YYYY-MM-DD) ve hafta günü (0 = Pazartesi) */
  AVF.todayInfo = function () {
    var d = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Istanbul" }), wd = (new Date(d + "T12:00:00Z").getUTCDay() + 6) % 7;
    return { date: d, wd: wd };
  };
  /** Plan günleri arasından bugünkü: hafta günüyle yazılmışsa o gün (yoksa null = plan dışı gün); tek günse o; numaralı / adlı günlerde
   *  üyenin bugün için seçtiği gün (hatırlanır). { idx, mode: "week" | "single" | "pick" | "off" } */
  AVF.todayPick = function (titles, key) {
    if (!titles || titles.length <= 1) return { idx: 0, mode: "single" };
    var W = WK(), ti = AVF.todayInfo(), named = titles.every(function (t) { return W.indexOf(t) >= 0; });
    if (named) { var i = titles.indexOf(W[ti.wd]); return i >= 0 ? { idx: i, mode: "week" } : { idx: -1, mode: "off" }; }
    var s = null; try { s = JSON.parse(localStorage.getItem("avf_today_" + key) || "null"); } catch (e) { /* yok */ }
    return { idx: s && s.d === ti.date && s.i < titles.length ? s.i : 0, mode: "pick", chosen: !!(s && s.d === ti.date) };
  };
  function rememberPick(key, i) { try { localStorage.setItem("avf_today_" + key, JSON.stringify({ d: AVF.todayInfo().date, i: i })); } catch (e) { /* yok */ } }
  function dayChooser(titles, cur, key, onPick) {
    return h("div", { class: "td-pick" }, h("small", { text: "Bugün programın hangi günü?" }),
      h("div", { class: "useg td-seg", role: "radiogroup", "aria-label": T("Bugün programın hangi günü?") }, titles.map(function (t, i) {
        return h("button", { type: "button", role: "radio", "aria-checked": String(i === cur), "aria-pressed": String(i === cur), onclick: function () { rememberPick(key, i); onPick(); } }, h("span", { "data-notr": "", text: t }));
      })));
  }
  function tdCard(icon, title, sub, action, body, cls) {
    return h("section", { class: "card td-card" + (cls ? " " + cls : "") },
      h("div", { class: "td-h" }, h("span", { class: "tile" }, AVF.icon(icon)), h("div", { style: "flex:1;min-width:0" }, h("h3", { text: title }), sub ? h("small", { "data-notr": "", text: sub }) : null), action || null), body);
  }
  /** Supplement "alındı" işaretleri bu cihazda, gün gün tutulur */
  function spDone(date) { try { return JSON.parse(localStorage.getItem("avf_spd_" + date) || "{}"); } catch (e) { return {}; } }
  function spSave(date, o) { try { localStorage.setItem("avf_spd_" + date, JSON.stringify(o)); Object.keys(localStorage).forEach(function (k) { if (/^avf_spd_/.test(k) && k < "avf_spd_" + date.slice(0, 8)) localStorage.removeItem(k); }); } catch (e) { /* yok */ } }

  /** o: { nut, tr, sp (plan verileri, yoksa null), wk: { rows } | null, ck: { current, editable, weekStart } | null, onStart(day) } */
  AVF.todayView = function (o, repaint) {
    var ti = AVF.todayInfo(), W = WK(), cards = [], chips = [];
    var dateTxt = new Date(ti.date + "T12:00:00Z").toLocaleDateString(EN() ? "en-GB" : "tr-TR", { day: "numeric", month: "long", timeZone: "UTC" });
    // ---- beslenme
    var nd = o.nut, nDays = nd ? (nd.days || [{ title: "", meals: nd.meals || [], note: "" }]) : [], nPick = nd ? AVF.todayPick(nDays.map(function (x) { return x.title; }), "nut") : null;
    if (nd) {
      var dy = nPick.idx >= 0 ? nDays[nPick.idx] : null, body;
      if (!dy) body = h("p", { class: "hint", text: "Beslenme programınızda bugün için ayrı bir gün yazılmamış." });
      else {
        var C = dayCalc(dy, o.sp), n = dy.meals.length, prot = AVF.proteinSupps(o.sp, dy.title, n);
        body = [nPick.mode === "pick" ? dayChooser(nDays.map(function (x, i) { return x.title || (i + 1) + ". Gün"; }), nPick.idx, "nut", repaint) : null,
          h("ol", { class: "td-meals" }, dy.meals.map(function (m, i) {
            var rows = m.items.map(function (it) { var f = foodOf(it.food); return f ? { f: f, it: it, mc: macro(f, it.qty, it.basis) } : null; }).filter(Boolean);
            var pm = prot.filter(function (p) { return p.meal === i; }), t = sum(rows.map(function (r) { return r.mc; }).concat(pm.map(function (p) { return intakeMacro(p.it); }).filter(Boolean)));
            return h("li", null, h("div", { class: "td-mh" }, h("span", { class: "sp-num", "data-notr": "", text: i === n - 1 && n > 1 ? "S" : String(i + 1) }), h("b", { text: mealName(i, n, nd.fast) }), h("small", { "data-notr": "", text: nf(t.kcal, 0) + " kcal" })),
              h("p", { "data-notr": "", text: rows.map(function (r) { return T(r.f.name) + " " + (r.f.unit === "adet" ? r.it.qty + (EN() ? " pcs" : " adet") : nf(r.it.qty, 1) + " g" + (r.it.basis === "cooked" ? (EN() ? " (cooked)" : " (pişmiş)") : "")); })
                .concat(pm.map(function (p) { return T(p.it.name) + " " + nf(p.it.amount, 3) + " " + T(p.it.unit); })).join(" · ") }));
          })), macroBar(C.total, true), targetDiff(C.total, nd.target)];
        chips.push(["flame", nf(C.total.kcal, 0) + " kcal" + (nd.target ? " / " + nf(nd.target.kcal, 0) : "")]);
      }
      cards.push(tdCard("utensils", "Beslenme", dy ? (dy.title || T("Her gün")) + " · " + dy.meals.length + (EN() ? " meals" : " öğün") : "", null,
        [body, h("a", { class: "lnk sm td-more", href: "/panel/beslenme", "data-link": "" }, h("span", { text: "Programın tamamı" }), AVF.icon("arrow", "bico"))], "td-nut"));
    }
    // ---- antrenman
    var tr = o.tr, tPick = tr && tr.days && tr.days.length ? AVF.todayPick(tr.days.map(function (x) { return x.title; }), "tr") : null;
    if (tPick) {
      var tdy = tPick.idx >= 0 ? tr.days[tPick.idx] : null, logged = {};
      ((o.wk && o.wk.rows) || []).forEach(function (r) { if (r.log_date === ti.date) logged[r.exercise] = r; });
      var tbody, act = null;
      if (!tdy) { tbody = h("div", { class: "td-rest" }, AVF.icon("moon"), h("div", null, h("b", { text: "Bugün dinlenme günü" }), h("small", { "data-notr": "", text: EN() ? "Your program has no workout for " + T(W[ti.wd]) + ". Recovery is part of progress too." : "Programınızda " + W[ti.wd] + " için antrenman yok. Toparlanma da gelişimin parçası." }))); chips.push(["moon", T("Dinlenme günü")]); }
      else {
        var ex = tdy.exercises.filter(function (e) { return e.group !== "cardio"; }), done = ex.filter(function (e) { return logged[e.name]; }).length;
        chips.push(["dumb", done + "/" + ex.length + (EN() ? " exercises logged" : " hareket kaydedildi")]);
        act = ex.length ? h("button", { type: "button", class: "btn td-go", onclick: function () { o.onStart && o.onStart(tdy); } }, AVF.icon("play", "bico"), h("span", { text: done ? (done === ex.length ? "Yeniden başlat" : "Kaldığın yerden devam et") : "Antrenmanı başlat" })) : null;
        tbody = [tPick.mode === "pick" ? dayChooser(tr.days.map(function (x) { return x.title; }), tPick.idx, "tr", repaint) : null,
          h("div", { class: "td-prog", role: "progressbar", "aria-valuemin": "0", "aria-valuemax": String(ex.length), "aria-valuenow": String(done), "aria-label": T("Kaydedilen hareketler") }, h("i", { style: "width:" + (ex.length ? Math.round(done / ex.length * 100) : 0) + "%" })),
          h("ol", { class: "td-ex" }, tdy.exercises.map(function (e) {
            var L = logged[e.name];
            return h("li", { class: L ? "done" : "" }, h("span", { class: "td-ck", "aria-hidden": "true" }, L ? AVF.icon("check") : null),
              h("div", { style: "flex:1;min-width:0" }, h("b", { "data-notr": "", text: e.name }), h("small", { "data-notr": "", text: L ? L.sets.map(function (s) { return (s.w > 0 ? nf(s.w, 2) : (EN() ? "BW" : "VA")) + "×" + s.r; }).join(", ") : e.group === "cardio" ? e.minutes + (EN() ? " min" : " dk") : e.sets + " × " + e.reps })),
              e.group !== "cardio" && AVF.workoutButton ? AVF.workoutButton(e, o.onLogged) : null);
          })), act];
      }
      cards.push(tdCard("dumb", "Antrenman", tdy ? tdy.title : W[ti.wd], null, [tbody, h("a", { class: "lnk sm td-more", href: "/panel/antrenman", "data-link": "" }, h("span", { text: "Programın tamamı" }), AVF.icon("arrow", "bico"))], "td-tr"));
    }
    // ---- supplement (bugüne düşenler, öğün sırasıyla; alındı işareti)
    var sd = o.sp;
    if (sd && sd.items && sd.items.length) {
      var dTitle = nd && nPick && nPick.idx >= 0 ? nDays[nPick.idx].title : W[ti.wd], its = suppForDay(sd, W.indexOf(dTitle) >= 0 ? dTitle : W[ti.wd]);
      var slots = AVF.suppSlots({ items: its }, AVF.mealCount(nd)), dn = spDone(ti.date), total = 0, got = 0;
      var list = h("ol", { class: "td-sp" }, slots.map(function (w) {
        var at = its.filter(function (it) { return (it.when || []).indexOf(w[0]) >= 0; });
        if (!at.length) return null;
        return h("li", null, h("div", { class: "td-mh" }, slotNum(w) ? h("span", { class: "sp-num", "data-notr": "", text: slotNum(w) }) : AVF.icon(slotIcon(w[0])), h("b", { text: slotLabel(w, nd && nd.fast) })),
          h("ul", null, at.map(function (it) {
            var k = w[0] + "|" + it.name; total++; if (dn[k]) got++;
            var cb = h("input", { type: "checkbox", checked: !!dn[k], onchange: function () { var x = spDone(ti.date); if (cb.checked) x[k] = 1; else delete x[k]; spSave(ti.date, x); repaint(); } });
            return h("li", null, h("label", { class: "td-cb" }, cb, AVF.suppGlyph(CAT, it.name), h("span", { "data-notr": "", text: T(it.name) }), h("b", { "data-notr": "", text: nf(it.amount, 3) + " " + T(it.unit) }), stateChip(it.state)));
          })));
      }));
      chips.push(["pill", got + "/" + total + (EN() ? " supplements taken" : " supplement alındı")]);
      cards.push(tdCard("pill", "Supplementler", got + "/" + total + (EN() ? " taken" : " alındı"), null, [list, h("small", { class: "hint", text: "İşaretler bu cihazda, yalnız bugün için tutulur." })], "td-sp-c"));
    }
    // ---- haftalık kontrol
    if (o.ck) {
      var cur = o.ck.current, sent = !!cur, reviewed = cur && cur.reviewed_at;
      var end = new Date(o.ck.weekStart + "T12:00:00Z"); end.setUTCDate(end.getUTCDate() + 6);
      var endTxt = end.toLocaleDateString(EN() ? "en-GB" : "tr-TR", { weekday: "long", timeZone: "UTC" });
      chips.push(["clipboard", reviewed ? T("Kontrol yanıtlandı") : sent ? T("Kontrol gönderildi") : T("Kontrol bekleniyor")]);
      cards.push(tdCard("clipboard", "Haftalık kontrol", reviewed ? T("Koçunuz yanıtladı") : sent ? T("Bu hafta gönderildi") : (EN() ? "Due by " : "Son gün: ") + endTxt,
        h("a", { class: "btn" + (sent ? " ghost" : ""), href: "/panel/haftalik-kontrol", "data-link": "" }, h("span", { text: reviewed ? "Yanıtı gör" : sent ? "Düzenle" : "Formu doldur" })),
        h("p", { class: "hint", text: reviewed ? "Koçunuzun bu haftaki yorumu hazır." : sent ? "Koçunuz formunuzu inceleyip yanıtlayacak." : "Kilonuzu, uyumunuzu, uykunuzu ve enerjinizi 1 dakikada paylaşın; koçunuz planınızı buna göre ayarlar." }), "td-ck-c" + (sent ? "" : " is-due")));
    }
    if (!cards.length) return null;
    return h("section", { class: "td", "aria-labelledby": "td-t" },
      h("div", { class: "td-top" }, h("div", null, h("h2", { class: "ptitle", id: "td-t", text: "Bugün" }), h("small", { class: "td-date", "data-notr": "", text: (EN() ? T(W[ti.wd]) : W[ti.wd]) + ", " + dateTxt })),
        h("ul", { class: "td-chips" }, chips.map(function (c) { return h("li", null, AVF.icon(c[0]), h("span", { "data-notr": "", text: c[1] })); }))),
      h("div", { class: "td-grid" }, cards));
  };
})();
