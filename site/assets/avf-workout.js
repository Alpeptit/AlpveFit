/* AlpveFit — Antrenman Kaydı (panel, v32 · v40): üye her harekette kaldırdığı ağırlığı ve tekrarı set set kaydeder (isteğe bağlı RPE).
   Antrenman programındaki her hareketin yanında "Kaydet" düğmesi; "Antrenman Kaydı" sayfasında "Kayıt ekle" ve hareket başına
   etkileşimli gelişim paneli (tahmini 1TM / en ağır set / hacim / tekrar, zaman aralığı, kişisel rekorlar, oturum tablosu).
   Eski "Ağırlık Takibi" kayıtları da buraya taşındı (tek kaynak). Bugün ve son 30 gün kaydedilebilir. */
(function () {
  "use strict";
  var AVF = window.AVF, h = AVF.h, NS = "http://www.w3.org/2000/svg";
  function T(s) { return AVF.t ? AVF.t(s) : s; }
  function EN() { return AVF.lang === "en"; }
  function nf(n, d) { return n == null ? "—" : Number(n).toLocaleString(EN() ? "en-US" : "tr-TR", { maximumFractionDigits: d === undefined ? 1 : d }); }
  function fdate(d) { var p = d.split("-"); return p[2] + "." + p[1] + "." + p[0]; }
  function addDays(d, k) { var x = new Date(d + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() + k); return x.toISOString().slice(0, 10); }
  function setsText(sets) { return sets.map(function (s) { return (s.w > 0 ? nf(s.w, 2) : (EN() ? "BW" : "VA")) + "×" + s.r; }).join(", "); }

  // Son 120 günün kaydı sayfa başına bir kez alınır; kayıttan sonra güncellenir.
  var cache = null;
  function load(force) {
    if (cache && !force) return cache;
    cache = AVF.api("GET", "/workouts").catch(function (e) { cache = null; throw e; });
    return cache;
  }
  function lastOf(rows, name, before) { return rows.filter(function (r) { return r.exercise === name && (!before || r.log_date < before); })[0] || null; }

  function dialog(e, after) {
    var prev = document.activeElement, closed = false;
    var box = h("div", { class: "wl-dlg", role: "dialog", "aria-modal": "true", "aria-labelledby": "wl-t" }, AVF.skeleton(2));
    var ov = h("div", { class: "cov" }, box);
    function close() { if (closed) return; closed = true; ov.classList.add("out"); document.removeEventListener("keydown", key); setTimeout(function () { if (ov.parentNode) ov.parentNode.removeChild(ov); AVF.lockScroll(false); try { prev && prev.focus && prev.focus(); } catch (x) { /* yok */ } }, 180); }
    function key(ev) {
      if (ev.key === "Escape") { ev.preventDefault(); close(); return; }
      if (ev.key !== "Tab") return;
      var f = Array.prototype.slice.call(box.querySelectorAll("button, input, textarea")).filter(function (x) { return !x.disabled; });
      if (!f.length) return; var i = f.indexOf(document.activeElement);
      if (ev.shiftKey && i <= 0) { ev.preventDefault(); f[f.length - 1].focus(); } else if (!ev.shiftKey && i === f.length - 1) { ev.preventDefault(); f[0].focus(); }
    }
    ov.addEventListener("mousedown", function (ev) { if (ev.target === ov) close(); });
    document.addEventListener("keydown", key); AVF.lockScroll(true); document.body.appendChild(ov);

    load().then(function (d) {
      var today = d.today, date = today, rowsEl = h("div", { class: "wl-sets" }), msg = h("div", { "aria-live": "polite" }), lastEl = h("div");
      var dIn = h("input", { type: "date", class: "inp", id: "wl-d", min: addDays(today, -d.backDays), max: today, value: today, "aria-label": T("Tarih") });
      var note = h("input", { type: "text", class: "inp", id: "wl-n", maxlength: "300", placeholder: T("Not (isteğe bağlı; ör. form, ağrı, makine ayarı)") });
      var sets = [], rpe = null, rpeBox = h("div", { class: "useg wl-rpe", role: "radiogroup", "aria-label": T("Zorlanma düzeyi (RPE)") });
      function paintRpe() { AVF.mount(rpeBox, [6, 7, 8, 9, 10].map(function (v) { return h("button", { type: "button", role: "radio", "aria-checked": String(rpe === v), "aria-pressed": String(rpe === v), onclick: function () { rpe = rpe === v ? null : v; paintRpe(); } }, h("b", { "data-notr": "", text: String(v) })); })); }
      var dumb = /dumbbell|dambıl|dambil/i.test(e.name);
      var repLo = parseInt(String(e.reps || "").split("-")[0], 10) || 10;
      function fill() {
        var cur = d.rows.filter(function (r) { return r.exercise === e.name && r.log_date === date; })[0], last = lastOf(d.rows, e.name, date);
        if (cur) sets = cur.sets.map(function (s) { return { w: s.w, r: s.r }; });
        else { var n = Math.max(1, Math.min(10, e.sets || 3)); sets = []; for (var i = 0; i < n; i++) { var ls = last && (last.sets[i] || last.sets[last.sets.length - 1]); sets.push({ w: ls ? ls.w : "", r: ls ? ls.r : repLo }); } }
        note.value = cur && cur.note ? cur.note : ""; rpe = cur && cur.rpe ? cur.rpe : null; paintRpe();
        AVF.mount(lastEl, last ? h("p", { class: "wl-last" }, AVF.icon("clock"), h("span", { "data-notr": "", text: (EN() ? "Last time (" : "Geçen sefer (") + fdate(last.log_date) + "): " + setsText(last.sets) + (last.e1rm_kg != null ? " · " + (EN() ? "est. 1RM " : "tahmini 1TM ") + nf(last.e1rm_kg) + " kg" : "") }))
          : h("p", { class: "wl-last", text: "Bu hareket için ilk kaydınız." }));
        del.style.display = cur ? "" : "none"; paint();
      }
      function paint() {
        AVF.mount(rowsEl, sets.map(function (s, i) {
          var w = AVF.numInput({ class: "inp", "aria-label": (EN() ? "Set " : "Set ") + (i + 1) + " " + T("ağırlık (kg)"), placeholder: "kg" }, 2); w.value = s.w === "" ? "" : String(s.w);
          var r = AVF.numInput({ class: "inp", "aria-label": (EN() ? "Set " : "Set ") + (i + 1) + " " + T("tekrar"), placeholder: EN() ? "reps" : "tekrar" }, 0); r.value = String(s.r);
          w.addEventListener("input", function () { s.w = w.value; }); r.addEventListener("input", function () { s.r = r.value; });
          return h("div", { class: "wl-row" }, h("b", { "data-notr": "", text: (i + 1) + "." }), h("label", null, w, h("small", { text: "kg" })), h("span", { class: "wl-x", text: "×" }),
            h("label", null, r, h("small", { text: EN() ? "reps" : "tekrar" })),
            sets.length > 1 ? h("button", { type: "button", class: "ibtn plain", "aria-label": T("Seti kaldır"), title: T("Seti kaldır"), onclick: function () { sets.splice(i, 1); paint(); } }, AVF.icon("x")) : null);
        }));
      }
      var add = h("button", { type: "button", class: "btn ghost sm", onclick: function () { if (sets.length >= 10) return; var l = sets[sets.length - 1] || { w: "", r: repLo }; sets.push({ w: l.w, r: l.r }); paint(); } }, AVF.icon("plus", "bico"), h("span", { text: "Set ekle" }));
      var save = h("button", { type: "button", class: "btn" }, AVF.icon("check", "bico"), h("span", { text: "Kaydet" }));
      var del = h("button", { type: "button", class: "btn ghost danger" }, AVF.icon("trash", "bico"), h("span", { text: "Bu günün kaydını sil" }));
      function send(body, okText) {
        save.disabled = del.disabled = true;
        AVF.api("PUT", "/workouts", body).then(function () { AVF.toast(T(okText)); load(true); close(); if (after) after(); },
          function (er) { save.disabled = del.disabled = false; AVF.mount(msg, h("div", { class: "note err", role: "alert", text: AVF.errText(er) })); });
      }
      save.addEventListener("click", function () {
        var bad = sets.some(function (s) { return s.w === "" || s.r === "" || isNaN(Number(s.w)) || isNaN(Number(s.r)); });
        if (bad) return AVF.mount(msg, h("div", { class: "note err", role: "alert", text: T("Her sette ağırlık ve tekrar girin (vücut ağırlığı için 0 kg).") }));
        send({ date: date, exercise: e.name, note: note.value, rpe: rpe, sets: sets.map(function (s) { return { weightKg: Number(String(s.w).replace(",", ".")), reps: parseInt(s.r, 10) }; }) }, "Antrenman kaydedildi.");
      });
      del.addEventListener("click", function () { send({ date: date, exercise: e.name, sets: [] }, "Kayıt silindi."); });
      dIn.addEventListener("change", function () { if (dIn.value && dIn.value <= today && dIn.value >= dIn.min) { date = dIn.value; AVF.mount(msg, null); fill(); } });
      AVF.mount(box, h("div", { class: "wl-h" }, h("span", { class: "tile" }, AVF.icon("dumb")), h("div", { style: "flex:1;min-width:0" }, h("h3", { id: "wl-t", "data-notr": "", text: e.name }),
          e.sets ? h("small", { "data-notr": "", text: (EN() ? "Plan: " : "Plan: ") + e.sets + " × " + e.reps }) : null),
          h("button", { type: "button", class: "ibtn plain", "aria-label": T("Kapat"), onclick: close }, AVF.icon("x"))),
        AVF.field("Tarih", dIn, { icon: "calendar" }), lastEl, rowsEl,
        h("small", { class: "hint wl-hint", text: (dumb ? T("Dambıl hareketlerinde tek dambılın ağırlığını girin.") + " " : "") + T("Vücut ağırlığıyla yapılan setlerde 0 kg girin; ek yük kullandıysanız yalnız ek yükü yazın.") }),
        h("div", { class: "row" }, add), AVF.field("Zorlanma düzeyi (RPE)", rpeBox, { optional: true, icon: "flame", hint: "6 rahat · 8 zorlayıcı · 10 tükeniş" }), AVF.field("Not", note, { optional: true, icon: "notes" }), msg,
        h("div", { class: "row wl-act" }, save, del));
      fill(); setTimeout(function () { var f = rowsEl.querySelector("input"); if (f) f.focus(); }, 40);
    }, function (er) {
      AVF.mount(box, AVF.state("alert", "Kayıt açılamadı", AVF.errText(er), h("button", { class: "btn", type: "button", onclick: close }, "Kapat")));
    });
  }

  AVF.workoutButton = function (e, after) {
    return h("button", { type: "button", class: "btn ghost sm wl-btn", title: T("Bu hareketin bugünkü setlerini kaydet"), onclick: function () { dialog(e, after); } }, AVF.icon("pen", "bico"), h("span", { text: "Kaydet" }));
  };

  // ---- v40: gelişim paneli — ölçü seçimi (tahmini 1TM / en ağır set / hacim / tekrar), zaman aralığı, özet kutuları,
  // etkileşimli grafik (dikey imleç + açıklama, klavyeyle gezinme, kişisel rekor işaretleri) ve oturum tablosu.
  // Üye ve koç aynı bileşeni kullanır (koç salt okunur).
  function isBW(rows) { return rows.every(function (r) { return !(r.best_kg > 0); }); }
  function repsSum(r) { return r.sets.reduce(function (a, s) { return a + s.r; }, 0); }
  function repsTop(r) { return r.sets.reduce(function (a, s) { return Math.max(a, s.r); }, 0); }
  function metricsFor(rows) {
    var KG = "kg", REP = EN() ? "reps" : "tekrar";
    if (isBW(rows)) return [
      { k: "top", label: "En iyi set (tekrar)", unit: REP, d: 0, get: repsTop },
      { k: "reps", label: "Toplam tekrar", unit: REP, d: 0, get: repsSum }];
    var m = [
      { k: "e1rm", label: "Tahmini 1TM", unit: KG, d: 1, get: function (r) { return r.e1rm_kg; } },
      { k: "best", label: "En ağır set", unit: KG, d: 2, get: function (r) { return r.best_kg; } },
      { k: "vol", label: "Hacim (tonaj)", unit: KG, d: 0, get: function (r) { return r.volume_kg; } },
      { k: "reps", label: "Toplam tekrar", unit: REP, d: 0, get: repsSum }];
    // 1TM yalnız 12 tekrara kadar olan ağırlıklı setlerden hesaplanır; en az iki oturumda yoksa listeden çıkar
    if (rows.filter(function (r) { return r.e1rm_kg != null; }).length < 2) m.shift();
    return m;
  }
  function setsLabel(sets) { return sets.map(function (s) { return (s.w > 0 ? nf(s.w, 2) : (EN() ? "BW" : "VA")) + "×" + s.r; }).join(", "); }
  function niceStep(raw) { var mag = Math.pow(10, Math.floor(Math.log10(raw))); return [1, 2, 2.5, 5, 10].map(function (k) { return k * mag; }).filter(function (k) { return k >= raw; })[0] || 10 * mag; }
  function stepDec(step) { return Math.abs(step - Math.round(step)) < 1e-9 ? 0 : Math.abs(step * 10 - Math.round(step * 10)) < 1e-9 ? 1 : 2; }   // 2,5 → 1 ondalık
  function sparkline(vals) {
    if (vals.length < 2) return null;
    var W = 64, H = 22, mn = Math.min.apply(null, vals), mx = Math.max.apply(null, vals), sp = mx - mn || 1;
    var svg = svgEl("svg", { viewBox: "0 0 " + W + " " + H, class: "wl-spark", "aria-hidden": "true" });
    svg.appendChild(svgEl("polyline", { points: vals.map(function (v, i) { return (2 + i * (W - 4) / (vals.length - 1)).toFixed(1) + "," + (H - 3 - (v - mn) / sp * (H - 6)).toFixed(1); }).join(" ") }));
    return svg;
  }
  function svgEl(tag, a) { var e = document.createElementNS(NS, tag); for (var k in a) e.setAttribute(k, a[k]); return e; }

  /** Etkileşimli çizgi grafik: pts = [{ date, v, row, pr }] (eskiden yeniye), m = ölçü */
  function lineChart(pts, m) {
    // dar ekranda ayrı ölçü: yazılar küçülüp okunmaz hale gelmesin (SVG genişliğe göre ölçeklenir)
    var narrow = window.innerWidth < 640, W = narrow ? 360 : 640, H = narrow ? 230 : 240, L = narrow ? 40 : 50, R = narrow ? 12 : 18, Tp = 16, B = 30;
    var vals = pts.map(function (p) { return p.v; }), mn = Math.min.apply(null, vals), mx = Math.max.apply(null, vals);
    var step = niceStep(Math.max(mx - mn, mx * 0.04, m.d ? 0.5 : 1) / 4), lo = Math.floor((mn - step * 0.5) / step) * step, hi = Math.ceil((mx + step * 0.5) / step) * step;
    if (lo < 0) lo = 0;
    var dec = stepDec(step), t0 = Date.parse(pts[0].date), t1 = Date.parse(pts[pts.length - 1].date), one = t1 === t0;
    function x(d) { return L + (one ? 0.5 : (Date.parse(d) - t0) / (t1 - t0)) * (W - L - R); }
    function y(v) { return Tp + (1 - (v - lo) / (hi - lo || 1)) * (H - Tp - B); }
    var svg = svgEl("svg", { viewBox: "0 0 " + W + " " + H, class: "wl-chart", role: "img", tabindex: "0",
      "aria-label": T(m.label) + " — " + (EN() ? "progress chart; use the arrow keys to move between sessions" : "gelişim grafiği; oturumlar arasında ok tuşlarıyla gezinin") });
    for (var v = lo; v <= hi + step / 2; v += step) {
      var yy = y(v); svg.appendChild(svgEl("line", { x1: L, x2: W - R, y1: yy, y2: yy, class: "wl-grid" }));
      var tx = svgEl("text", { x: L - 8, y: yy + 4, class: "wl-ax", "text-anchor": "end" }); tx.textContent = nf(v, dec); svg.appendChild(tx);
    }
    // tarih ekseni: en fazla 5 eşit aralıklı etiket (aynı gün tekrar etmez)
    var ticks = [], n = one ? 1 : Math.min(narrow ? 3 : 5, pts.length), seen = {};
    for (var i = 0; i < n; i++) { var tt = one ? t0 : t0 + (t1 - t0) * i / (n - 1), ds = new Date(tt).toISOString().slice(0, 10); if (!seen[ds]) { seen[ds] = 1; ticks.push(ds); } }
    ticks.forEach(function (d, i) { var t = svgEl("text", { x: x(d), y: H - 8, class: "wl-ax", "text-anchor": one ? "middle" : i === 0 ? "start" : i === ticks.length - 1 ? "end" : "middle" }); t.textContent = fdate(d).slice(0, 5); svg.appendChild(t); });
    var path = pts.map(function (p, i) { return (i ? "L" : "M") + x(p.date).toFixed(1) + " " + y(p.v).toFixed(1); }).join(" ");
    if (pts.length > 1) {
      svg.appendChild(svgEl("path", { d: path + " L" + x(pts[pts.length - 1].date).toFixed(1) + " " + (H - B) + " L" + x(pts[0].date).toFixed(1) + " " + (H - B) + " Z", class: "wl-area" }));
      svg.appendChild(svgEl("path", { d: path, class: "wl-l" }));
    }
    var guide = svgEl("line", { y1: Tp, y2: H - B, class: "wl-guide", visibility: "hidden" }); svg.appendChild(guide);
    var dots = pts.map(function (p) {
      var g = svgEl("g", { class: "wl-dot" + (p.pr ? " pr" : "") });
      g.appendChild(svgEl("circle", { cx: x(p.date), cy: y(p.v), r: p.pr ? 5.5 : 4 }));
      svg.appendChild(g); return g;
    });
    // en son rekor: doğrudan etiket ("Rekor")
    var lastPr = null; pts.forEach(function (p, i) { if (p.pr) lastPr = i; });
    if (lastPr !== null) { var lp = pts[lastPr], lx = x(lp.date), ly = y(lp.v) - 12, lt = svgEl("text", { x: lx, y: Math.max(12, ly), class: "wl-prl", "text-anchor": lx > W - 60 ? "end" : lx < L + 30 ? "start" : "middle" }); lt.textContent = (EN() ? "PR " : "Rekor ") + nf(lp.v, m.d) + " " + m.unit; svg.appendChild(lt); }
    var tip = h("div", { class: "wl-tip", role: "status", "aria-live": "polite", hidden: true });
    var fig = h("figure", { class: "wl-fig" }, svg, tip), cur = -1;
    function show(i) {
      if (i < 0 || i >= pts.length) return; cur = i;
      var p = pts[i], px = x(p.date), py = y(p.v);
      guide.setAttribute("x1", px); guide.setAttribute("x2", px); guide.setAttribute("visibility", "visible");
      dots.forEach(function (d, k) { d.classList.toggle("on", k === i); });
      AVF.mount(tip, h("b", { "data-notr": "", text: nf(p.v, m.d) + " " + m.unit }), h("span", { text: T(m.label) }),
        h("small", { "data-notr": "", text: fdate(p.date) + (p.row && p.row.sets ? " · " + setsLabel(p.row.sets) + (p.row.rpe ? " · RPE " + p.row.rpe : "") : p.sub ? " · " + p.sub : "") }),
        p.pr ? h("em", { text: "Kişisel rekor" }) : null);
      tip.hidden = false;
      var r = svg.getBoundingClientRect(), k = r.width / W, left = px * k, top = py * k;
      tip.style.left = Math.min(Math.max(left, 90), r.width - 90) + "px"; tip.style.top = Math.max(top - 12, 0) + "px";
    }
    function hide() { cur = -1; tip.hidden = true; guide.setAttribute("visibility", "hidden"); dots.forEach(function (d) { d.classList.remove("on"); }); }
    function nearest(ev) {
      var r = svg.getBoundingClientRect(), vx = (ev.clientX - r.left) * W / r.width, bi = 0, bd = Infinity;
      pts.forEach(function (p, i) { var dd = Math.abs(x(p.date) - vx); if (dd < bd) { bd = dd; bi = i; } });
      return bi;
    }
    svg.addEventListener("pointermove", function (ev) { show(nearest(ev)); });
    svg.addEventListener("pointerdown", function (ev) { show(nearest(ev)); });
    svg.addEventListener("pointerleave", function (ev) { if (ev.pointerType === "mouse") hide(); });
    svg.addEventListener("focus", function () { show(cur < 0 ? pts.length - 1 : cur); });
    svg.addEventListener("blur", hide);
    svg.addEventListener("keydown", function (ev) {
      if (ev.key === "ArrowLeft" || ev.key === "ArrowRight") { ev.preventDefault(); show(Math.max(0, Math.min(pts.length - 1, (cur < 0 ? pts.length - 1 : cur) + (ev.key === "ArrowLeft" ? -1 : 1)))); }
      else if (ev.key === "Home") { ev.preventDefault(); show(0); } else if (ev.key === "End") { ev.preventDefault(); show(pts.length - 1); } else if (ev.key === "Escape") hide();
    });
    return fig;
  }

  /** Bir hareketin gelişim paneli. rows: o hareketin oturumları (yeniden eskiye). st: { metric, range } (seçimler hatırlanır) */
  function exercisePanel(name, rows, st) {
    var ms = metricsFor(rows);
    if (!ms.some(function (m) { return m.k === st.metric; })) st.metric = ms[0].k;
    var m = ms.filter(function (x) { return x.k === st.metric; })[0], latest = rows[0].log_date;
    var RANGES = [[28, "4 hafta"], [84, "12 hafta"], [0, "Tümü"]];
    // aralık bugünden geriye sayılır (ör. "4 hafta" = bugün dahil son 28 gün)
    var now = new Date(); now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
    var from = st.range ? addDays(now.toISOString().slice(0, 10), -st.range + 1) : "0000";
    var inRange = rows.filter(function (r) { return r.log_date >= from; });
    // kişisel rekor: tüm geçmişe göre (aralıktan bağımsız) o güne kadarki en yüksek değeri aşan oturum
    var asc = rows.slice().reverse(), best = -Infinity, prSet = {};
    asc.forEach(function (r) { var v = m.get(r); if (v != null && v > best) { if (best > -Infinity) prSet[r.log_date] = true; best = v; } });
    var pts = inRange.slice().reverse().filter(function (r) { return m.get(r) != null; }).map(function (r) { return { date: r.log_date, v: m.get(r), row: r, pr: !!prSet[r.log_date] }; });
    function seg(list, key, labelOf) {
      return h("div", { class: "useg wl-seg wl-seg-" + key, role: "radiogroup", "aria-label": T(key === "metric" ? "Gösterilen değer" : "Zaman aralığı") }, list.map(function (x) {
        var val = key === "metric" ? x.k : x[0], on = st[key] === val;
        return h("button", { type: "button", role: "radio", "aria-checked": String(on), "aria-pressed": String(on), class: on ? "on" : "", onclick: function () { st[key] = val; st.repaint(); } }, h("span", { text: labelOf(x) }));
      }));
    }
    var allBest = rows.reduce(function (a, r) { var v = m.get(r); return v != null && (a === null || v > a.v) ? { v: v, d: r.log_date } : a; }, null);
    var first = pts[0], last = pts[pts.length - 1], diff = pts.length > 1 ? last.v - first.v : null;
    var pct = diff !== null && first.v ? diff / first.v * 100 : null;
    var rpes = inRange.filter(function (r) { return r.rpe; }).map(function (r) { return r.rpe; });
    function tile(label, val, sub, cls) { return h("div", { class: "wl-stat" + (cls ? " " + cls : "") }, h("small", { text: label }), h("b", { "data-notr": "", text: val }), sub ? h("span", { "data-notr": "", text: sub }) : null); }
    var stats = h("div", { class: "wl-stats" },
      tile("Son oturum", last ? nf(last.v, m.d) + " " + m.unit : "—", last ? fdate(last.date) : ""),
      tile("Değişim", diff === null ? "—" : (diff > 0 ? "+" : diff < 0 ? "−" : "") + nf(Math.abs(diff), m.d) + " " + m.unit, diff === null ? T("en az iki oturum gerekir") : (pct !== null ? (pct > 0 ? "+" : pct < 0 ? "−" : "") + nf(Math.abs(pct), 1) + " % · " : "") + fdate(first.date).slice(0, 5) + " → " + fdate(last.date).slice(0, 5), diff > 0 ? "up" : diff < 0 ? "down" : ""),
      tile("Kişisel rekor", allBest ? nf(allBest.v, m.d) + " " + m.unit : "—", allBest ? fdate(allBest.d) : ""),
      tile("Oturum", String(inRange.length), rpes.length ? (EN() ? "avg. RPE " : "ort. RPE ") + nf(rpes.reduce(function (a, b) { return a + b; }, 0) / rpes.length, 1) : (st.range ? (EN() ? "in range" : "seçili aralıkta") : (EN() ? "all time" : "tüm kayıtlar"))));
    var body = pts.length >= 2 ? lineChart(pts, m) : h("p", { class: "hint wl-empty", text: rows.filter(function (r) { return m.get(r) != null; }).length < 2 ? "Grafik ikinci oturumdan sonra görünür." : pts.length ? "Grafik için bu aralıkta en az iki oturum gerekir; aralığı genişletin." : "Bu aralıkta kayıt yok." });
    var table = h("div", { class: "tbl-w wl-tw" }, h("table", { class: "t wl-t" },
      h("caption", { class: "sr", text: T("Oturumlar") }),
      h("thead", null, h("tr", null, ["Tarih", "Setler", T(m.label), "RPE", "Not"].map(function (c) { return h("th", { scope: "col", text: c }); }))),
      h("tbody", null, inRange.slice(0, 40).map(function (r) {
        var v = m.get(r);
        return h("tr", { class: prSet[r.log_date] ? "pr" : "" }, h("td", { "data-notr": "", text: fdate(r.log_date) }), h("td", { "data-notr": "", text: setsLabel(r.sets) }),
          h("td", null, h("b", { "data-notr": "", text: v == null ? "—" : nf(v, m.d) + " " + m.unit }), prSet[r.log_date] ? h("span", { class: "wl-prb", text: "Rekor" }) : null),
          h("td", { "data-notr": "", text: r.rpe ? String(r.rpe) : "—" }), h("td", { "data-notr": "", class: "wl-note", text: r.note || "" }));
      }))));
    var notes = [];
    if (m.k === "e1rm") notes.push("Tahmini 1TM: 1 tekrarlık sette kaldırılan ağırlık, 2–12 tekrarda Epley formülü (ağırlık × (1 + tekrar ÷ 30)); 12'den fazla tekrarlı setler hesaba girmez. Gerçek bir maksimum denemesi değildir.");
    if (m.k === "vol") notes.push("Hacim (tonaj): setlerdeki ağırlık × tekrar toplamı. Dambıl hareketlerinde tek dambılın ağırlığı esas alınır.");
    if (isBW(rows)) notes.push("Vücut ağırlığıyla yapılan harekette gelişim tekrar sayısıyla izlenir (VA = vücut ağırlığı).");
    return h("section", { class: "card wl-det" },
      h("div", { class: "wl-h" }, h("span", { class: "tile" }, AVF.icon(isBW(rows) ? "body" : "dumb")), h("div", { style: "flex:1;min-width:0" }, h("h3", { "data-notr": "", text: name }),
        h("small", { "data-notr": "", text: rows.length + (EN() ? " sessions · last " : " oturum · son ") + fdate(rows[0].log_date) + (isBW(rows) ? " · " + T("vücut ağırlığı") : "") })), st.action || null),
      h("div", { class: "wl-filters" }, seg(ms, "metric", function (x) { return T(x.label); }), seg(RANGES, "range", function (x) { return T(x[1]); })),
      stats, body, table, notes.length ? h("small", { class: "hint", text: notes.map(T).join(" ") }) : null);
  }

  /** Üye ve koç ortak görünümü. opts: { readOnly, exercises, onAdd(exName) } */
  function workoutPanel(rows, opts) {
    opts = opts || {};
    var wrap = h("div", { class: "wl-wrap" }), by = {}, st = { metric: "e1rm", range: 84, pick: null };
    rows.forEach(function (r) { (by[r.exercise] = by[r.exercise] || []).push(r); });
    var names = Object.keys(by).sort(function (a, b) { return by[b][0].log_date.localeCompare(by[a][0].log_date) || a.localeCompare(b, "tr"); });
    st.repaint = paint;
    function paint() {
      if (!st.pick || !by[st.pick]) st.pick = names[0];
      var list = h("div", { class: "wl-list", role: "list" }, names.map(function (n) {
        var r = by[n], ms = metricsFor(r), m0 = ms[0], asc = r.slice().reverse().map(m0.get).filter(function (v) { return v != null; });
        var d = asc.length > 1 ? asc[asc.length - 1] - asc[0] : 0;
        return h("button", { type: "button", role: "listitem", class: "wl-it" + (n === st.pick ? " on" : ""), "aria-pressed": String(n === st.pick), onclick: function () { st.pick = n; paint(); } },
          h("b", { "data-notr": "", text: n }), h("small", { "data-notr": "", text: r.length + (EN() ? " sessions · last " : " oturum · son ") + fdate(r[0].log_date) }),
          h("span", { class: "wl-it-r" }, sparkline(asc.slice(-12)), d ? h("em", { class: d > 0 ? "up" : "down", "data-notr": "", title: T(m0.label), text: (d > 0 ? "+" : "−") + nf(Math.abs(d), m0.d) + " " + m0.unit }) : null));
      }));
      st.action = opts.readOnly ? null : h("button", { type: "button", class: "btn ghost sm", onclick: function () { opts.onAdd && opts.onAdd(st.pick); } }, AVF.icon("plus", "bico"), h("span", { text: "Bu harekete kayıt ekle" }));
      AVF.mount(wrap, h("div", { class: "wl-grid2" }, list, exercisePanel(st.pick, by[st.pick], st)));
    }
    if (names.length) paint();
    return wrap;
  }

  // Hareket seçimi (programdaki hareketler) ve kayıt penceresi
  function pickExercise(exs, done) {
    var sel = h("select", { class: "inp", "aria-label": T("Hareket") }, exs.map(function (x) { return h("option", { value: x.name, "data-notr": "", text: x.name }); }));
    AVF.confirmDialog({ icon: "dumb", title: "Hangi hareketi kaydedeceksiniz?", text: "Koçunuzun antrenman programındaki hareketler listelenir.", body: AVF.field("Hareket", sel, { icon: "dumb" }), confirm: "Devam", cancel: "Vazgeç" })
      .then(function (y) { if (y) done(exs.filter(function (x) { return x.name === sel.value; })[0] || { name: sel.value }); });
  }

  AVF.workoutView = function (el) {
    function render() {
      AVF.mount(el, h("h2", { class: "ptitle", text: "Antrenman Kaydı" }), AVF.skeleton(2));
      load(true).then(function (d) {
        var exs = (d.exercises || []).slice();
        function addFor(name) {
          var e = exs.filter(function (x) { return x.name === name; })[0] || (name ? { name: name } : null);
          if (e) return dialog(e, render);
          if (!exs.length) return AVF.toast(T("Antrenman programınızda kaydedilecek hareket yok."));
          pickExercise(exs, function (x) { dialog(x, render); });
        }
        var addBtn = exs.length ? h("button", { type: "button", class: "btn", onclick: function () { addFor(null); } }, AVF.icon("plus", "bico"), h("span", { text: "Kayıt ekle" })) : null;
        var head = h("div", { class: "row between wl-top" }, h("h2", { class: "ptitle", text: "Antrenman Kaydı" }), addBtn);
        var intro = h("p", { class: "hint", text: "Her hareket için setlerinizi (ağırlık × tekrar) kaydedin; gelişiminizi grafikte ve tabloda görün. Koçunuz da bu kayıtları görür." });
        if (!d.rows.length) return AVF.mount(el, head, intro,
          AVF.state("dumb", "Henüz kayıt yok", "İlk antrenmanınızdan sonra setlerinizi kaydedin.", addBtn ? h("button", { type: "button", class: "btn", onclick: function () { addFor(null); } }, AVF.icon("plus", "bico"), h("span", { text: "İlk kaydı ekle" }))
            : h("a", { class: "btn", href: "/panel/antrenman", "data-link": "" }, AVF.icon("dumb", "bico"), h("span", { text: "Antrenman programına git" }))));
        AVF.mount(el, head, intro, workoutPanel(d.rows, { exercises: exs, onAdd: addFor }));
      }, function (e) {
        var c = e && e.data && e.data.code;
        AVF.mount(el, h("h2", { class: "ptitle", text: "Antrenman Kaydı" }), c === "no_access"
          ? AVF.state("lock", "Bu bölüm hesabınız için etkin değil", "Antrenman programınız tanımlandığında antrenman kaydı açılır.")
          : AVF.state("alert", "Kayıtlar yüklenemedi", AVF.errText(e), h("button", { class: "btn", type: "button", onclick: render }, "Tekrar dene")));
      });
    }
    render();
  };
  AVF.workoutPanel = workoutPanel;

  // ---- v41: CANLI ANTRENMAN MODU — günün hareketleri sırayla: set set giriş, dinlenme sayacı, her hareket bitince otomatik kayıt,
  // ekran açık kalır (Wake Lock), yarıda kalırsa bu cihazda kaldığı yerden devam eder, sonunda süre / hacim / rekor özeti.
  var LIVE_KEY = "avf_live", REST_KEY = "avf_rest";
  function lsGet(k) { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch (e) { return null; } }
  function lsSet(k, v) { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* depolama yok */ } }
  function mmss(s) { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ":" + ("0" + (s % 60)).slice(-2); }
  function beep() {
    try { var C = window.AudioContext || window.webkitAudioContext; if (!C) return; var c = new C(), o = c.createOscillator(), g = c.createGain(); o.frequency.value = 880; g.gain.setValueAtTime(0.0001, c.currentTime);
      g.gain.exponentialRampToValueAtTime(0.2, c.currentTime + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 0.35); o.connect(g); g.connect(c.destination); o.start(); o.stop(c.currentTime + 0.4); setTimeout(function () { c.close && c.close(); }, 600); } catch (e) { /* ses yok */ }
    try { navigator.vibrate && navigator.vibrate([180, 80, 180]); } catch (e) { /* titreşim yok */ }
  }
  /** Bugünün oturumu: { date, title, startedAt, ex: [{ name, group, plan, ss, sets: [{ w, r, done }], saved }], cur } */
  AVF.liveWorkout = function (day, opts) {
    opts = opts || {};
    var prev = document.activeElement, closed = false, lock = null, tick = null, rest = null;
    var restLen = (lsGet(REST_KEY) || 90);
    var box = h("div", { class: "lw", role: "dialog", "aria-modal": "true", "aria-labelledby": "lw-t" }, AVF.skeleton(3));
    document.body.appendChild(box); AVF.lockScroll(true);
    function wake() { try { if (navigator.wakeLock && document.visibilityState === "visible") navigator.wakeLock.request("screen").then(function (l) { lock = l; }, function () {}); } catch (e) { /* desteklenmiyor */ } }
    function onVis() { if (document.visibilityState === "visible" && !closed) wake(); }
    document.addEventListener("visibilitychange", onVis); wake();
    function close() {
      if (closed) return; closed = true; clearInterval(tick); document.removeEventListener("visibilitychange", onVis); document.removeEventListener("keydown", key);
      try { lock && lock.release(); } catch (e) { /* yok */ }
      if (box.parentNode) box.parentNode.removeChild(box); AVF.lockScroll(false); try { prev && prev.focus && prev.focus(); } catch (e) { /* yok */ }
      if (opts.onClose) opts.onClose();
    }
    function key(ev) { if (ev.key === "Escape" && !document.querySelector(".cov")) { ev.preventDefault(); askClose(); } }   // açık onay penceresi kendi Escape'ini işler
    document.addEventListener("keydown", key);

    load(true).then(function (d) {
      var today = d.today, S = lsGet(LIVE_KEY), hist = d.rows;
      var list = day.exercises.filter(function (e) { return e.group !== "cardio"; });
      if (!S || S.date !== today || S.title !== day.title || S.ex.length !== list.length || S.ex.some(function (x, i) { return x.name !== list[i].name; })) {
        S = { date: today, title: day.title, startedAt: Date.now(), cur: 0, ex: list.map(function (e) {
          var cur = d.rows.filter(function (r) { return r.exercise === e.name && r.log_date === today; })[0], last = lastOf(d.rows, e.name, today);
          var lo = parseInt(String(e.reps || "").split("-")[0], 10) || 10, n = Math.max(1, Math.min(10, e.sets || 3)), sets = [];
          if (cur) sets = cur.sets.map(function (s) { return { w: s.w, r: s.r, done: true }; });
          else for (var i = 0; i < n; i++) { var ls = last && (last.sets[i] || last.sets[last.sets.length - 1]); sets.push({ w: ls ? ls.w : "", r: ls ? ls.r : lo, done: false }); }
          return { name: e.name, group: e.group, plan: e.sets + " × " + e.reps, ss: e.ss || null, note: e.note || "", sets: sets, saved: !!cur };
        }) };
        var firstOpen = S.ex.findIndex ? S.ex.findIndex(function (x) { return !x.saved; }) : 0; S.cur = firstOpen < 0 ? 0 : firstOpen;
      }
      // geçmiş rekorlar (bugünden önce): tahmini 1TM, yoksa en ağır set; vücut ağırlığında tekrar
      function prevBest(name) {
        var rs = hist.filter(function (r) { return r.exercise === name && r.log_date < today; });
        return { e1: rs.reduce(function (a, r) { return r.e1rm_kg != null && r.e1rm_kg > a ? r.e1rm_kg : a; }, 0), top: rs.reduce(function (a, r) { return Math.max(a, r.best_kg || 0); }, 0),
          reps: rs.reduce(function (a, r) { return Math.max(a, r.sets.reduce(function (b, s) { return Math.max(b, s.r); }, 0)); }, 0), n: rs.length };
      }
      function e1(w, r) { return w > 0 && r >= 1 && r <= 12 ? (r === 1 ? w : w * (1 + r / 30)) : null; }
      function persist() { lsSet(LIVE_KEY, S); }
      var msg = h("div", { "aria-live": "polite" });
      function saveEx(x) {
        var done = x.sets.filter(function (s) { return s.done; });
        if (!done.length) return Promise.resolve(true);
        return AVF.api("PUT", "/workouts", { date: today, exercise: x.name, sets: done.map(function (s) { return { weightKg: Number(String(s.w).replace(",", ".")) || 0, reps: parseInt(s.r, 10) }; }) })
          .then(function (row) { x.saved = true; persist(); var i = hist.findIndex(function (r) { return r.exercise === x.name && r.log_date === today; }); if (i >= 0) hist[i] = row; else hist.unshift(row); return true; },
            function (er) { AVF.mount(msg, h("div", { class: "note err", role: "alert", text: AVF.errText(er) })); return false; });
      }
      function askClose() {
        var x = S.ex[S.cur], pend = x && x.sets.some(function (s) { return s.done; }) && !x.saved;
        if (!pend) { if (S.ex.every(function (y) { return y.saved; })) lsSet(LIVE_KEY, null); return close(); }
        AVF.confirmDialog({ icon: "alert", title: "Antrenmandan çıkılsın mı?", text: "Bu hareketin tamamlanan setleri kaydedilip çıkılır. Antrenmana daha sonra kaldığınız yerden devam edebilirsiniz.", confirm: "Kaydet ve çık", cancel: "Devam et" })
          .then(function (y) { if (y) saveEx(x).then(function (ok) { if (ok) close(); }); });
      }
      function startRest(sec) {
        rest = { end: Date.now() + sec * 1000, len: sec }; persist(); paint();
      }
      function partnerNext(i) { var a = S.ex[i], b = S.ex[i + 1]; return a.ss && b && b.ss === a.ss; }
      function finish() {
        clearInterval(tick); rest = null;
        var mins = Math.round((Date.now() - S.startedAt) / 60000), sets = 0, vol = 0, prs = [];
        S.ex.forEach(function (x) {
          var dn = x.sets.filter(function (s) { return s.done; }); sets += dn.length;
          dn.forEach(function (s) { vol += (Number(s.w) || 0) * (Number(s.r) || 0); });
          if (!dn.length) return; var pb = prevBest(x.name); if (!pb.n) return;
          var e = Math.max.apply(null, dn.map(function (s) { return e1(Number(s.w), Number(s.r)) || 0; })), top = Math.max.apply(null, dn.map(function (s) { return Number(s.w) || 0; })), rp = Math.max.apply(null, dn.map(function (s) { return Number(s.r) || 0; }));
          if (top === 0 && pb.top === 0 && rp > pb.reps) prs.push(x.name + ": " + rp + " " + T("tekrar"));
          else if (e && e > pb.e1 + 0.01) prs.push(x.name + ": " + T("tahmini 1TM") + " " + nf(e, 1) + " kg");
          else if (top > pb.top) prs.push(x.name + ": " + nf(top, 2) + " kg");
        });
        lsSet(LIVE_KEY, null);
        AVF.mount(box, h("div", { class: "lw-in lw-end" },
          h("span", { class: "lw-medal" }, AVF.icon("trophy")), h("h2", { id: "lw-t", text: "Antrenman tamamlandı" }), h("p", { class: "hint", "data-notr": "", text: S.title }),
          h("div", { class: "lw-sum" }, [["timer", "Süre", mins + (EN() ? " min" : " dk")], ["layers", "Set", String(sets)], ["scale", "Hacim", nf(vol, 0) + " kg"], ["dumb", "Hareket", S.ex.filter(function (x) { return x.saved; }).length + "/" + S.ex.length]]
            .map(function (c) { return h("div", null, AVF.icon(c[0]), h("small", { text: c[1] }), h("b", { "data-notr": "", text: c[2] })); })),
          prs.length ? h("div", { class: "lw-prs" }, h("b", null, AVF.icon("trophy"), h("span", { text: (EN() ? "New personal records" : "Yeni kişisel rekorlar") + " (" + prs.length + ")" })), h("ul", null, prs.map(function (p) { return h("li", { "data-notr": "", text: p }); }))) : null,
          h("p", { class: "hint", text: "Tüm setler Antrenman Kaydı'na işlendi; koçunuz da görür." }),
          h("div", { class: "row" }, h("button", { type: "button", class: "btn", onclick: close }, h("span", { text: "Kapat" })), h("a", { class: "btn ghost", href: "/panel/antrenman-kaydi", "data-link": "", onclick: function () { close(); } }, h("span", { text: "Gelişimimi gör" })))));
        setTimeout(function () { var b = box.querySelector(".btn"); if (b) b.focus(); }, 30);
      }
      function next() {
        var x = S.ex[S.cur];
        saveEx(x).then(function (ok) {
          if (!ok) return;
          var j = -1; for (var k = S.cur + 1; k < S.ex.length; k++) if (!S.ex[k].saved) { j = k; break; }
          if (j < 0) for (var k2 = 0; k2 < S.cur; k2++) if (!S.ex[k2].saved) { j = k2; break; }
          if (j < 0) return finish();
          S.cur = j; rest = null; persist(); paint(true);
        });
      }
      function paint(focus) {
        var x = S.ex[S.cur], last = lastOf(hist, x.name, today), dn = x.sets.filter(function (s) { return s.done; }).length;
        var ci = x.sets.findIndex ? x.sets.findIndex(function (s) { return !s.done; }) : -1;
        var dots = h("ol", { class: "lw-dots", "aria-label": T("Hareketler") }, S.ex.map(function (y, i) {
          return h("li", null, h("button", { type: "button", class: (i === S.cur ? "on " : "") + (y.saved ? "ok" : ""), "aria-current": i === S.cur ? "step" : null, title: y.name,
            "aria-label": (i + 1) + ". " + y.name + (y.saved ? " — " + T("kaydedildi") : ""), onclick: function () { if (i === S.cur) return; var cx = S.ex[S.cur]; (cx.sets.some(function (s) { return s.done; }) && !cx.saved ? saveEx(cx) : Promise.resolve(true)).then(function (ok) { if (ok) { S.cur = i; rest = null; persist(); paint(true); } }); } }, h("span", { "data-notr": "", text: String(i + 1) })));
        }));
        var setRows = x.sets.map(function (s, i) {
          var w = AVF.numInput({ class: "inp", "aria-label": (i + 1) + ". set " + T("ağırlık (kg)"), placeholder: "kg" }, 2); w.value = s.w === "" ? "" : String(s.w);
          var r = AVF.numInput({ class: "inp", "aria-label": (i + 1) + ". set " + T("tekrar"), placeholder: EN() ? "reps" : "tekrar" }, 0); r.value = String(s.r);
          w.addEventListener("input", function () { s.w = w.value; persist(); }); r.addEventListener("input", function () { s.r = r.value; persist(); });
          var ok = h("button", { type: "button", class: "lw-ok" + (s.done ? " on" : ""), "aria-pressed": String(!!s.done), "aria-label": (i + 1) + ". " + T(s.done ? "set tamamlandı — geri al" : "seti tamamla") }, AVF.icon("check"));
          ok.addEventListener("click", function () {
            if (!s.done && (s.w === "" || isNaN(Number(String(s.w).replace(",", "."))) || !(parseInt(s.r, 10) >= 1))) { AVF.mount(msg, h("div", { class: "note err", role: "alert", text: T("Ağırlık ve tekrar girin (vücut ağırlığı için 0 kg).") })); return; }
            AVF.mount(msg, null); s.done = !s.done; x.saved = false;
            // bir sonraki set boşsa aynı değerlerle doldurulur
            var nx = x.sets[i + 1]; if (s.done && nx && !nx.done && nx.w === "") { nx.w = s.w; nx.r = s.r; }
            persist();
            if (s.done) { var allDone = x.sets.every(function (q) { return q.done; }); if (partnerNext(S.cur) && !allDone) { AVF.toast(T("Süper set: dinlenmeden sonraki harekete geçin.")); } if (!allDone || S.cur < S.ex.length - 1) { if (!partnerNext(S.cur)) return startRest(restLen); } }
            paint();
          });
          return h("li", { class: "lw-set" + (s.done ? " done" : "") + (i === ci ? " cur" : "") }, h("b", { "data-notr": "", text: String(i + 1) }),
            h("label", null, w, h("small", { text: "kg" })), h("span", { class: "wl-x", text: "×" }), h("label", null, r, h("small", { text: EN() ? "reps" : "tekrar" })), ok);
        });
        var restEl = null;
        if (rest) {
          var left = (rest.end - Date.now()) / 1000, R = 54, C = 2 * Math.PI * R;
          var ring = document.createElementNS(NS, "svg"); ring.setAttribute("viewBox", "0 0 128 128"); ring.setAttribute("class", "lw-ring"); ring.setAttribute("aria-hidden", "true");
          ring.innerHTML = '<circle cx="64" cy="64" r="' + R + '" class="bg"/><circle cx="64" cy="64" r="' + R + '" class="fg" stroke-dasharray="' + C.toFixed(1) + '" stroke-dashoffset="' + (C * (1 - Math.max(0, left) / rest.len)).toFixed(1) + '"/>';
          restEl = h("div", { class: "lw-rest", role: "timer", "aria-live": "off" }, h("div", { class: "lw-rc" }, ring, h("b", { class: "lw-rt", "data-notr": "", text: mmss(left) }), h("small", { text: "Dinlenme" })),
            h("div", { class: "row" }, h("button", { type: "button", class: "btn ghost sm noico", "aria-label": T("Dinlenmeyi 15 saniye kısalt"), onclick: function () { rest.end -= 15000; paint(); } }, h("span", { "data-notr": "", text: "−15 sn" })),
              h("button", { type: "button", class: "btn ghost sm noico", "aria-label": T("Dinlenmeyi 15 saniye uzat"), onclick: function () { rest.end += 15000; rest.len += 15; paint(); } }, h("span", { "data-notr": "", text: "+15 sn" })),
              h("button", { type: "button", class: "btn sm noico", onclick: function () { rest = null; paint(true); } }, AVF.icon("play", "bico"), h("span", { text: "Dinlenmeyi bitir" }))));
        }
        var restSel = h("div", { class: "useg lw-rsel", role: "radiogroup", "aria-label": T("Set arası dinlenme") }, [45, 60, 90, 120, 180].map(function (v) {
          return h("button", { type: "button", role: "radio", "aria-checked": String(restLen === v), "aria-pressed": String(restLen === v), onclick: function () { restLen = v; lsSet(REST_KEY, v); paint(); } }, h("span", { "data-notr": "", text: v < 60 ? v + (EN() ? " s" : " sn") : nf(v / 60, 1) + (EN() ? " min" : " dk") }));
        }));
        var allDone = x.sets.every(function (q) { return q.done; }), remaining = S.ex.filter(function (y, i) { return !y.saved && i !== S.cur; }).length;
        var nextBtn = h("button", { type: "button", class: "btn lw-next", disabled: !dn, onclick: next }, h("span", { text: remaining ? (allDone ? "Kaydet ve sonraki harekete geç" : "Bu kadar — kaydet ve geç") : "Kaydet ve antrenmanı bitir" }), AVF.icon(remaining ? "arrow" : "check", "bico"));
        var el = Math.round((Date.now() - S.startedAt) / 1000);
        AVF.mount(box, h("div", { class: "lw-in" },
          h("header", { class: "lw-top" }, h("div", { style: "flex:1;min-width:0" }, h("small", { "data-notr": "", text: S.title }), h("b", { class: "lw-el", "data-notr": "", text: (EN() ? "Elapsed " : "Süre ") + mmss(el) })),
            h("button", { type: "button", class: "ibtn plain", "aria-label": T("Antrenmandan çık"), onclick: askClose }, AVF.icon("x"))),
          dots,
          h("section", { class: "lw-ex" },
            h("div", { class: "lw-exh" }, h("span", { class: "tile" }, AVF.muscleIcon ? AVF.muscleIcon(x.group, 30) : AVF.icon("dumb")), h("div", { style: "flex:1;min-width:0" },
              h("small", { "data-notr": "", text: (S.cur + 1) + " / " + S.ex.length + (x.ss ? " · " + T("Süper set") + " " + x.ss : "") }), h("h2", { id: "lw-t", "data-notr": "", text: x.name }),
              h("p", { "data-notr": "", text: (EN() ? "Plan: " : "Plan: ") + x.plan + (x.note ? " · " + x.note : "") })), AVF.moveButton ? AVF.moveButton(x.name, x.group) : null),
            h("p", { class: "wl-last" }, AVF.icon("clock"), h("span", { "data-notr": "", text: last ? (EN() ? "Last time (" : "Geçen sefer (") + fdate(last.log_date) + "): " + setsText(last.sets) : T("Bu hareket için ilk kaydınız.") })),
            x.ss && partnerNext(S.cur) ? h("p", { class: "note", text: T("Süper set: bu hareketin setinden sonra dinlenmeden sıradaki harekete geçin; dinlenmeyi grubun sonunda verin.") }) : null,
            restEl, h("ol", { class: "lw-sets" }, setRows),
            h("div", { class: "row lw-sa" }, h("button", { type: "button", class: "btn ghost sm", onclick: function () { if (x.sets.length >= 10) return; var l = x.sets[x.sets.length - 1] || { w: "", r: 10 }; x.sets.push({ w: l.w, r: l.r, done: false }); x.saved = false; persist(); paint(); } }, AVF.icon("plus", "bico"), h("span", { text: "Set ekle" })),
              x.sets.length > 1 && !x.sets[x.sets.length - 1].done ? h("button", { type: "button", class: "btn ghost sm", onclick: function () { x.sets.pop(); persist(); paint(); } }, AVF.icon("x", "bico"), h("span", { text: "Son seti kaldır" })) : null),
            h("div", { class: "lw-rrow" }, h("small", { text: "Set arası dinlenme" }), restSel), msg),
          h("footer", { class: "lw-foot" }, nextBtn)));
        if (focus) setTimeout(function () { var f = box.querySelector(".lw-set.cur input"); if (f) f.focus(); }, 30);
      }
      persist(); paint(true);
      tick = setInterval(function () {
        if (closed) return;
        var t = box.querySelector(".lw-el"); if (t) t.textContent = (EN() ? "Elapsed " : "Süre ") + mmss((Date.now() - S.startedAt) / 1000);
        if (!rest) return;
        var left = (rest.end - Date.now()) / 1000;
        if (left <= 0) { rest = null; beep(); AVF.toast(T("Dinlenme bitti — sıradaki set!")); paint(true); return; }
        var rt = box.querySelector(".lw-rt"); if (rt) rt.textContent = mmss(left);
        var fg = box.querySelector(".lw-ring .fg"); if (fg) { var C = 2 * Math.PI * 54; fg.setAttribute("stroke-dashoffset", (C * (1 - left / rest.len)).toFixed(1)); }
      }, 250);
    }, function (er) {
      AVF.mount(box, h("div", { class: "lw-in" }, AVF.state("alert", "Antrenman açılamadı", AVF.errText(er), h("button", { class: "btn", type: "button", onclick: close }, "Kapat"))));
    });
  };
  /** Bu cihazda yarım kalmış bugünkü antrenman var mı? */
  AVF.liveResume = function () { var S = lsGet(LIVE_KEY); return S && AVF.todayInfo && S.date === AVF.todayInfo().date ? S : null; };

  // ---- v41: GELİŞİMİM — kilo ve bel, kişisel rekorlar, haftalık kontroller tek sayfada
  AVF.growthView = function (el) {
    AVF.mount(el, h("h2", { class: "ptitle", text: "Gelişimim" }), AVF.skeleton(3));
    var soft = function (p) { return p.then(function (x) { return x; }, function () { return null; }); };
    Promise.all([soft(AVF.api("GET", "/journal")), soft(load(true)), soft(AVF.api("GET", "/checkins"))]).then(function (r) {
      if (!el.isConnected) return;
      var J = r[0], WK = r[1], CK = r[2], cards = [];
      // kilo / bel
      if (J) {
        var we = J.entries.filter(function (e) { return e.weight != null; }), wa = J.entries.filter(function (e) { return e.waist != null; });
        var pts = we.slice(0, 60).reverse().map(function (e) { return { date: e.date, v: e.weight }; });
        var s = J.stats, tot = s.start != null && s.latest != null ? s.latest - s.start : null, wk = s.thisWeek != null && s.lastWeek != null ? s.thisWeek - s.lastWeek : null;
        var wDiff = wa.length > 1 ? wa[0].waist - wa[wa.length - 1].waist : null;
        function sg(v, d, u) { return v === null ? "—" : (v > 0 ? "+" : v < 0 ? "−" : "") + nf(Math.abs(v), d) + " " + u; }
        cards.push(h("section", { class: "card gr-card gr-w" }, h("div", { class: "gr-h" }, h("span", { class: "tile" }, AVF.icon("scale")), h("h3", { text: "Kilo ve ölçüler" }), h("a", { class: "lnk sm", href: "/panel/gelisim", "data-link": "" }, h("span", { text: "Günlüğe git" }), AVF.icon("arrow", "bico"))),
          we.length ? [h("div", { class: "wl-stats" },
            h("div", { class: "wl-stat" }, h("small", { text: "Son kilo" }), h("b", { "data-notr": "", text: nf(we[0].weight, 1) + " kg" }), h("span", { "data-notr": "", text: fdate(we[0].date) })),
            h("div", { class: "wl-stat" }, h("small", { text: "Başlangıçtan beri" }), h("b", { "data-notr": "", text: sg(tot, 1, "kg") }), h("span", { "data-notr": "", text: s.start != null ? (EN() ? "start " : "başlangıç ") + nf(s.start, 1) + " kg" : "" })),
            h("div", { class: "wl-stat" }, h("small", { text: "Haftalık ortalama" }), h("b", { "data-notr": "", text: s.thisWeek != null ? nf(s.thisWeek, 1) + " kg" : "—" }), h("span", { "data-notr": "", text: wk !== null ? sg(wk, 1, "kg") + (EN() ? " vs last week" : " geçen haftaya göre") : "" })),
            h("div", { class: "wl-stat" }, h("small", { text: "Bel çevresi" }), h("b", { "data-notr": "", text: wa.length ? nf(wa[0].waist, 1) + " cm" : "—" }), h("span", { "data-notr": "", text: wDiff !== null ? sg(wDiff, 1, "cm") + (EN() ? " since first" : " ilk ölçüme göre") : "" }))),
            pts.length >= 2 ? lineChart(pts, { label: "Kilo", unit: "kg", d: 1 }) : h("p", { class: "hint", text: "Grafik ikinci kilo kaydından sonra görünür." })]
            : AVF.state("scale", "Henüz kilo kaydı yok", "Gelişim Günlüğü'ne kilonuzu ve ölçülerinizi ekleyin.", h("a", { class: "btn", href: "/panel/gelisim", "data-link": "" }, h("span", { text: "İlk kaydı ekle" })))));
      }
      // kişisel rekorlar
      if (WK) {
        var by = {}, prs = [];
        WK.rows.slice().reverse().forEach(function (r) {
          var b = by[r.exercise] || (by[r.exercise] = { e1: 0, top: 0, reps: 0, n: 0 }), bw = !(r.best_kg > 0), reps = r.sets.reduce(function (a, s) { return Math.max(a, s.r); }, 0);
          var val = bw ? reps : r.e1rm_kg != null ? r.e1rm_kg : r.best_kg, prevV = bw ? b.reps : r.e1rm_kg != null ? b.e1 : b.top;
          if (b.n && val > prevV) prs.push({ ex: r.exercise, date: r.log_date, txt: bw ? reps + " " + T("tekrar") : r.e1rm_kg != null ? T("tahmini 1TM") + " " + nf(r.e1rm_kg, 1) + " kg" : nf(r.best_kg, 2) + " kg", up: val - prevV, unit: bw ? T("tekrar") : "kg", bw: bw });
          b.n++; b.e1 = Math.max(b.e1, r.e1rm_kg || 0); b.top = Math.max(b.top, r.best_kg || 0); b.reps = Math.max(b.reps, reps);
        });
        prs.reverse();
        var weekAgo = addDays(WK.today, -6), sessions = {}; WK.rows.forEach(function (r) { if (r.log_date >= weekAgo) sessions[r.log_date] = 1; });
        cards.push(h("section", { class: "card gr-card" }, h("div", { class: "gr-h" }, h("span", { class: "tile" }, AVF.icon("trophy")), h("h3", { text: "Kişisel rekorlar" }), h("a", { class: "lnk sm", href: "/panel/antrenman-kaydi", "data-link": "" }, h("span", { text: "Antrenman Kaydı" }), AVF.icon("arrow", "bico"))),
          h("p", { class: "hint", "data-notr": "", text: (EN() ? "Training days in the last 7 days: " : "Son 7 günde antrenman günü: ") + Object.keys(sessions).length + " · " + (EN() ? "exercises tracked: " : "izlenen hareket: ") + Object.keys(by).length }),
          prs.length ? h("ol", { class: "gr-prs" }, prs.slice(0, 8).map(function (p) {
            return h("li", null, h("span", { class: "wl-prb", text: "Rekor" }), h("div", { style: "flex:1;min-width:0" }, h("b", { "data-notr": "", text: p.ex }), h("small", { "data-notr": "", text: fdate(p.date) })),
              h("span", { class: "gr-v" }, h("b", { "data-notr": "", text: p.txt }), h("em", { "data-notr": "", text: "+" + nf(p.up, p.bw ? 0 : 1) + " " + p.unit })));
          })) : h("p", { class: "hint", text: WK.rows.length ? "Henüz rekor yok; aynı hareketi tekrar kaydettiğinizde gelişiminiz burada görünür." : "Antrenman kaydı eklediğinizde rekorlarınız burada listelenir." })));
      }
      // haftalık kontroller
      if (CK) {
        var all = (CK.current ? [CK.current] : []).concat(CK.history || []).slice(0, 8);
        function sc(v) { return v ? v + "/5" : "—"; }
        cards.push(h("section", { class: "card gr-card" }, h("div", { class: "gr-h" }, h("span", { class: "tile" }, AVF.icon("clipboard")), h("h3", { text: "Haftalık kontroller" }), h("a", { class: "lnk sm", href: "/panel/haftalik-kontrol", "data-link": "" }, h("span", { text: CK.editable && !CK.current ? "Bu haftayı doldur" : "Kontrollere git" }), AVF.icon("arrow", "bico"))),
          all.length ? h("div", { class: "tbl-w" }, h("table", { class: "t gr-ck" }, h("caption", { class: "sr", text: T("Haftalık kontroller") }),
            h("thead", null, h("tr", null, ["Hafta", "Kilo", "Beslenme uyumu", "Antrenman uyumu", "Uyku", "Enerji", "Koç"].map(function (c) { return h("th", { scope: "col", text: c }); }))),
            h("tbody", null, all.map(function (c) {
              return h("tr", null, h("td", { "data-notr": "", text: fdate(c.week_start) }), h("td", { "data-notr": "", text: c.weight_kg != null ? nf(c.weight_kg, 1) + " kg" : "—" }), h("td", { "data-notr": "", text: sc(c.adherence_nutrition) }),
                h("td", { "data-notr": "", text: sc(c.adherence_training) }), h("td", { "data-notr": "", text: c.sleep_hours != null ? nf(c.sleep_hours, 1) + (EN() ? " h" : " sa") : "—" }), h("td", { "data-notr": "", text: sc(c.energy) }),
                h("td", null, c.reviewed_at ? h("span", { class: "ck-ok" }, AVF.icon("check"), h("span", { text: "Yanıtlandı" })) : h("span", { class: "muted", text: "Bekliyor" })));
            })))) : h("p", { class: "hint", text: "Henüz haftalık kontrol göndermediniz." })));
      }
      AVF.mount(el, h("h2", { class: "ptitle", text: "Gelişimim" }), h("p", { class: "hint", text: "Kilo ve ölçüleriniz, antrenman rekorlarınız ve haftalık kontrolleriniz tek sayfada." }),
        cards.length ? h("div", { class: "gr-grid" }, cards) : AVF.state("chart", "Henüz veri yok", "Gelişim Günlüğü'ne ilk kaydınızı ekleyerek başlayın."));
    });
  };
})();
