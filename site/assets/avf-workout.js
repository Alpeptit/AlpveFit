/* AlpveFit — Antrenman Kaydı (panel, v32): üye her harekette kaldırdığı ağırlığı ve tekrarı set set kaydeder.
   Antrenman programındaki her hareketin yanında "Kaydet" düğmesi; "Antrenman Kaydı" sayfasında hareket başına gelişim
   (en ağır set ve tahmini 1 tekrar maksimumu, Epley) grafiği ve oturum listesi. Bugün ve son 30 gün kaydedilebilir. */
(function () {
  "use strict";
  var AVF = window.AVF, h = AVF.h, NS = "http://www.w3.org/2000/svg";
  function T(s) { return AVF.t ? AVF.t(s) : s; }
  function EN() { return AVF.lang === "en"; }
  function nf(n, d) { return n == null ? "—" : Number(n).toLocaleString(EN() ? "en-US" : "tr-TR", { maximumFractionDigits: d === undefined ? 1 : d }); }
  function fdate(d) { var p = d.split("-"); return p[2] + "." + p[1] + "." + p[0]; }
  function addDays(d, k) { var x = new Date(d + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() + k); return x.toISOString().slice(0, 10); }
  function setsText(sets) { return sets.map(function (s) { return nf(s.w, 2) + "×" + s.r; }).join(", "); }

  // Son 120 günün kaydı sayfa başına bir kez alınır; kayıttan sonra güncellenir.
  var cache = null;
  function load(force) {
    if (cache && !force) return cache;
    cache = AVF.api("GET", "/workouts").catch(function (e) { cache = null; throw e; });
    return cache;
  }
  function lastOf(rows, name, before) { return rows.filter(function (r) { return r.exercise === name && (!before || r.log_date < before); })[0] || null; }

  function dialog(e) {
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
      var sets = [];
      var repLo = parseInt(String(e.reps || "").split("-")[0], 10) || 10;
      function fill() {
        var cur = d.rows.filter(function (r) { return r.exercise === e.name && r.log_date === date; })[0], last = lastOf(d.rows, e.name, date);
        if (cur) sets = cur.sets.map(function (s) { return { w: s.w, r: s.r }; });
        else { var n = Math.max(1, Math.min(10, e.sets || 3)); sets = []; for (var i = 0; i < n; i++) { var ls = last && (last.sets[i] || last.sets[last.sets.length - 1]); sets.push({ w: ls ? ls.w : "", r: ls ? ls.r : repLo }); } }
        note.value = cur && cur.note ? cur.note : "";
        AVF.mount(lastEl, last ? h("p", { class: "wl-last" }, AVF.icon("clock"), h("span", { "data-notr": "", text: (EN() ? "Last time (" : "Geçen sefer (") + fdate(last.log_date) + "): " + setsText(last.sets) + " · " + (EN() ? "est. 1RM " : "tahmini 1TM ") + nf(last.e1rm_kg) + " kg" }))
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
        AVF.api("PUT", "/workouts", body).then(function () { AVF.toast(T(okText)); load(true); close(); },
          function (er) { save.disabled = del.disabled = false; AVF.mount(msg, h("div", { class: "note err", role: "alert", text: AVF.errText(er) })); });
      }
      save.addEventListener("click", function () {
        var bad = sets.some(function (s) { return s.w === "" || s.r === "" || isNaN(Number(s.w)) || isNaN(Number(s.r)); });
        if (bad) return AVF.mount(msg, h("div", { class: "note err", role: "alert", text: T("Her sette ağırlık ve tekrar girin (vücut ağırlığı için 0 kg).") }));
        send({ date: date, exercise: e.name, note: note.value, sets: sets.map(function (s) { return { weightKg: Number(String(s.w).replace(",", ".")), reps: parseInt(s.r, 10) }; }) }, "Antrenman kaydedildi.");
      });
      del.addEventListener("click", function () { send({ date: date, exercise: e.name, sets: [] }, "Kayıt silindi."); });
      dIn.addEventListener("change", function () { if (dIn.value && dIn.value <= today && dIn.value >= dIn.min) { date = dIn.value; AVF.mount(msg, null); fill(); } });
      AVF.mount(box, h("div", { class: "wl-h" }, h("span", { class: "tile" }, AVF.icon("dumb")), h("div", { style: "flex:1;min-width:0" }, h("h3", { id: "wl-t", "data-notr": "", text: e.name }),
          h("small", { "data-notr": "", text: (EN() ? "Plan: " : "Plan: ") + e.sets + " × " + e.reps })),
          h("button", { type: "button", class: "ibtn plain", "aria-label": T("Kapat"), onclick: close }, AVF.icon("x"))),
        AVF.field("Tarih", dIn, { icon: "calendar" }), lastEl, rowsEl, h("div", { class: "row" }, add), AVF.field("Not", note, { optional: true, icon: "notes" }), msg,
        h("div", { class: "row wl-act" }, save, del));
      fill(); setTimeout(function () { var f = rowsEl.querySelector("input"); if (f) f.focus(); }, 40);
    }, function (er) {
      AVF.mount(box, AVF.state("alert", "Kayıt açılamadı", AVF.errText(er), h("button", { class: "btn", type: "button", onclick: close }, "Kapat")));
    });
  }

  AVF.workoutButton = function (e) {
    return h("button", { type: "button", class: "btn ghost sm wl-btn", title: T("Bu hareketin bugünkü setlerini kaydet"), onclick: function () { dialog(e); } }, AVF.icon("pen", "bico"), h("span", { text: "Kaydet" }));
  };

  // ---- gelişim grafiği: en ağır set (ince) ve tahmini 1TM (kalın), tarih ekseninde
  function chart(rows) {
    var pts = rows.slice().reverse(), W = 640, H = 220, L = 44, R = 12, Tp = 14, B = 28;
    if (pts.length < 2) return h("p", { class: "hint", text: "Grafik için en az iki gün kayıt gerekir." });
    var t0 = Date.parse(pts[0].log_date), t1 = Date.parse(pts[pts.length - 1].log_date), vals = [];
    pts.forEach(function (p) { vals.push(p.best_kg, p.e1rm_kg || p.best_kg); });
    var mn = Math.min.apply(null, vals), mx = Math.max.apply(null, vals), raw = Math.max(1, (mx - mn) * 1.2) / 4, mag = Math.pow(10, Math.floor(Math.log10(raw)));
    var step = [1, 2, 2.5, 5, 10].map(function (k) { return k * mag; }).filter(function (k) { return k >= raw; })[0] || 10 * mag;
    var lo = Math.max(0, Math.floor((mn - step * 0.4) / step) * step), hi = lo + step * 4;
    while (hi < mx) hi += step;   // eksen yuvarlak adımlarla (ör. 60, 65, 70…)
    function x(d) { return L + (t1 === t0 ? 0.5 : (Date.parse(d) - t0) / (t1 - t0)) * (W - L - R); }
    function y(v) { return Tp + (1 - (v - lo) / (hi - lo || 1)) * (H - Tp - B); }
    function el(tag, a) { var e = document.createElementNS(NS, tag); for (var k in a) e.setAttribute(k, a[k]); return e; }
    var svg = el("svg", { viewBox: "0 0 " + W + " " + H, class: "wl-chart", role: "img", "aria-label": T("Gelişim grafiği") });
    for (var g = 0; g <= Math.round((hi - lo) / step); g++) { var v = lo + step * g, yy = y(v); svg.appendChild(el("line", { x1: L, x2: W - R, y1: yy, y2: yy, class: "wl-grid" })); var tx = el("text", { x: L - 6, y: yy + 4, class: "wl-ax", "text-anchor": "end" }); tx.textContent = nf(v, 0); svg.appendChild(tx); }
    [[pts[0].log_date, "start"], [pts[pts.length - 1].log_date, "end"]].forEach(function (a) { var tx = el("text", { x: x(a[0]), y: H - 8, class: "wl-ax", "text-anchor": a[1] }); tx.textContent = fdate(a[0]).slice(0, 5); svg.appendChild(tx); });
    function line(key, cls) { svg.appendChild(el("polyline", { points: pts.map(function (p) { return x(p.log_date) + "," + y(p[key] || p.best_kg); }).join(" "), class: cls })); }
    line("best_kg", "wl-l best"); line("e1rm_kg", "wl-l e1");
    pts.forEach(function (p) { var c = el("circle", { cx: x(p.log_date), cy: y(p.e1rm_kg || p.best_kg), r: 3.5, class: "wl-pt" }); var ti = el("title", {}); ti.textContent = fdate(p.log_date) + " · " + setsText(p.sets); c.appendChild(ti); svg.appendChild(c); });
    return h("figure", { class: "wl-fig" }, svg, h("figcaption", { class: "wl-lg" }, h("span", { class: "k e1" }, h("i"), h("span", { text: "Tahmini 1 tekrar maksimumu" })), h("span", { class: "k best" }, h("i"), h("span", { text: "En ağır set" }))));
  }

  AVF.workoutView = function (el) {
    var pick = null;
    function render() {
      AVF.mount(el, h("h2", { class: "ptitle", text: "Antrenman Kaydı" }), AVF.skeleton(2));
      load(true).then(function (d) {
        var by = {}; d.rows.forEach(function (r) { (by[r.exercise] = by[r.exercise] || []).push(r); });
        var names = Object.keys(by).sort(function (a, b) { return by[b][0].log_date.localeCompare(by[a][0].log_date) || a.localeCompare(b, "tr"); });
        var intro = h("p", { class: "hint", text: "Antrenman programınızdaki her hareketin yanındaki “Kaydet” düğmesiyle setlerinizi girin. Burada her hareketin gelişimini görürsünüz; koçunuz da bu kayıtları görür." });
        if (!names.length) return AVF.mount(el, h("h2", { class: "ptitle", text: "Antrenman Kaydı" }), intro,
          AVF.state("dumb", "Henüz kayıt yok", "İlk antrenmanınızdan sonra setlerinizi kaydedin.", h("a", { class: "btn", href: "/panel/antrenman", "data-link": "" }, AVF.icon("dumb", "bico"), h("span", { text: "Antrenman programına git" }))));
        if (!pick || !by[pick]) pick = names[0];
        var list = h("div", { class: "wl-list", role: "list" }, names.map(function (n) {
          var r = by[n], first = r[r.length - 1], last = r[0], diff = Math.round((last.e1rm_kg - first.e1rm_kg) * 10) / 10;
          return h("button", { type: "button", role: "listitem", class: "wl-it" + (n === pick ? " on" : ""), "aria-pressed": String(n === pick), onclick: function () { pick = n; render(); } },
            h("b", { "data-notr": "", text: n }), h("small", { "data-notr": "", text: r.length + (EN() ? " sessions · last " : " oturum · son ") + fdate(last.log_date) }),
            r.length > 1 && diff ? h("em", { class: diff > 0 ? "up" : "down", "data-notr": "", text: (diff > 0 ? "+" : "") + nf(diff) + " kg" }) : null);
        }));
        var rows = by[pick];
        var detail = h("section", { class: "card wl-det" }, h("div", { class: "wl-h" }, h("span", { class: "tile" }, AVF.icon("chart")), h("div", null, h("h3", { "data-notr": "", text: pick }),
            h("small", { "data-notr": "", text: (EN() ? "Best est. 1RM: " : "En iyi tahmini 1TM: ") + nf(Math.max.apply(null, rows.map(function (r) { return r.e1rm_kg; }))) + " kg" }))),
          chart(rows.slice(0, 40)),
          h("ul", { class: "pl-list wl-ses" }, rows.slice(0, 20).map(function (r) {
            return h("li", null, h("span", { class: "pl-n" }, h("b", { "data-notr": "", text: fdate(r.log_date) })), h("b", { class: "pl-q", "data-notr": "", text: setsText(r.sets) }),
              h("small", { class: "pl-m", "data-notr": "", text: (EN() ? "Heaviest " : "En ağır ") + nf(r.best_kg) + " kg · " + (EN() ? "est. 1RM " : "tahmini 1TM ") + nf(r.e1rm_kg) + " kg · " + (EN() ? "volume " : "hacim ") + nf(r.volume_kg, 0) + " kg" }),
              r.note ? h("small", { class: "pl-in", "data-notr": "", text: r.note }) : null);
          })),
          h("small", { class: "hint", text: "Tahmini 1 tekrar maksimumu Epley formülüyle hesaplanır (12 tekrara kadar olan setlerden); gerçek bir maksimum denemesi değildir." }));
        AVF.mount(el, h("h2", { class: "ptitle", text: "Antrenman Kaydı" }), intro, h("div", { class: "wl-grid2" }, list, detail));
      }, function (e) {
        var c = e && e.data && e.data.code;
        AVF.mount(el, h("h2", { class: "ptitle", text: "Antrenman Kaydı" }), c === "no_access"
          ? AVF.state("lock", "Bu bölüm hesabınız için etkin değil", "Antrenman programınız tanımlandığında antrenman kaydı açılır.")
          : AVF.state("alert", "Kayıtlar yüklenemedi", AVF.errText(e), h("button", { class: "btn", type: "button", onclick: render }, "Tekrar dene")));
      });
    }
    render();
  };
  AVF.workoutChart = chart;
})();
