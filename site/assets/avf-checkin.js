/* AlpveFit — Haftalık Kontrol (panel, v31): koçluk üyesi her hafta kilo, plana uyum, uyku, enerji, açlık, stres ve not girer.
   Koç 24 saat içinde inceleyip yanıt verir; yanıt verilen hafta kilitlenir. Geçmiş haftalar koçun yanıtıyla birlikte listelenir. */
(function () {
  "use strict";
  var AVF = window.AVF, h = AVF.h;
  function T(s) { return AVF.t ? AVF.t(s) : s; }
  function EN() { return AVF.lang === "en"; }
  // [alan, gövde anahtarı, soru, simge, 1 = …, 5 = …]
  var SCALES = [
    ["adherence_nutrition", "adherenceNutrition", "Beslenme planına uyum", "apple", "Hiç uyamadım", "Tamamen uydum"],
    ["adherence_training", "adherenceTraining", "Antrenman planına uyum", "dumb", "Hiç uyamadım", "Tamamen uydum"],
    ["energy", "energy", "Enerji", "flame", "Çok düşük", "Çok yüksek"],
    ["hunger", "hunger", "Açlık", "utensils", "Hiç aç değilim", "Sürekli açım"],
    ["stress", "stress", "Stres", "pulse", "Çok düşük", "Çok yüksek"],
  ];
  function nf(n, d) { return n == null ? "—" : Number(n).toLocaleString(EN() ? "en-US" : "tr-TR", { maximumFractionDigits: d === undefined ? 1 : d }); }
  function weekText(ws) {
    var a = new Date(ws + "T12:00:00Z"), b = new Date(a.getTime() + 6 * 864e5), loc = EN() ? "en-GB" : "tr-TR";
    var o = { day: "numeric", month: "long", timeZone: "UTC" };
    return a.toLocaleDateString(loc, o) + " – " + b.toLocaleDateString(loc, o);
  }

  function scaleInput(def, val, onPick) {
    var cur = val || null, btns = [];
    var grp = h("div", { class: "ck-sc", role: "radiogroup", "aria-label": T(def[2]) }, [1, 2, 3, 4, 5].map(function (n) {
      var b = h("button", { type: "button", role: "radio", "aria-checked": String(cur === n), class: cur === n ? "on" : "", "data-v": String(n), "data-notr": "", text: String(n),
        onclick: function () { cur = n; btns.forEach(function (x, i) { var on = i + 1 === n; x.classList.toggle("on", on); x.setAttribute("aria-checked", String(on)); }); onPick(n); } });
      b.addEventListener("keydown", function (e) {
        var k = e.key === "ArrowRight" || e.key === "ArrowUp" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowDown" ? -1 : 0; if (!k) return;
        e.preventDefault(); var nx = Math.min(5, Math.max(1, (cur || n) + k)); btns[nx - 1].click(); btns[nx - 1].focus();
      });
      btns.push(b); return b;
    }));
    return h("div", { class: "ck-q", "data-q": def[0] },
      h("div", { class: "ck-ql" }, h("span", { class: "tile" }, AVF.icon(def[3])), h("b", { text: def[2] })), grp,
      h("div", { class: "ck-ends" }, h("small", { text: "1 · " + T(def[4]), "data-notr": "" }), h("small", { text: "5 · " + T(def[5]), "data-notr": "" })));
  }

  function summary(r) {
    return h("div", { class: "ck-sum" },
      h("div", { class: "ck-sg" },
        r.weight_kg != null ? stat("scale", "Kilo", nf(r.weight_kg) + " kg") : null,
        stat("moon", "Ortalama uyku", nf(r.sleep_hours) + (EN() ? " h" : " sa")),
        SCALES.map(function (s) { return stat(s[3], s[2], r[s[0]] + " / 5"); })),
      r.note ? h("p", { class: "pl-note" }, AVF.icon("notes"), h("span", { "data-notr": "", text: r.note })) : null,
      r.reviewed_at ? h("div", { class: "ck-reply" }, h("b", null, AVF.icon("msg"), h("span", { text: "Koçunuzun yanıtı" })),
        h("p", { "data-notr": "", text: r.coach_reply || "" }), h("small", { class: "hint", "data-notr": "", text: AVF.fmtDateTime(r.reviewed_at) })) : null);
  }
  function stat(icon, k, v) { return h("span", { class: "pl-st" }, AVF.icon(icon), h("small", { text: k }), h("b", { "data-notr": "", text: v })); }

  function form(box, data, reload) {
    var cur = data.current || {}, vals = {};
    SCALES.forEach(function (s) { vals[s[1]] = cur[s[0]] || null; });
    var w = AVF.numInput({ id: "ck-w", class: "inp", placeholder: "kg", "aria-label": T("Kilo (kg)") }, 1); w.value = cur.weight_kg != null ? String(cur.weight_kg) : "";
    var sl = AVF.numInput({ id: "ck-s", class: "inp", placeholder: EN() ? "hours" : "saat", "aria-label": T("Ortalama uyku (saat)") }, 1); sl.value = cur.sleep_hours != null ? String(cur.sleep_hours) : "";
    var note = h("textarea", { id: "ck-n", class: "inp", rows: "3", maxlength: "1000", placeholder: T("Bu hafta nasıl geçti? Zorlandığınız öğün, ağrı, sakatlık, uyku düzeni…") }); note.value = cur.note || "";
    var msg = h("div", { "aria-live": "polite" });
    var send = h("button", { type: "submit", class: "btn" }, AVF.icon("check", "bico"), h("span", { text: data.current ? "Formu güncelle" : "Formu gönder" }));
    var f = h("form", { class: "stack ck-f", novalidate: "" },
      h("div", { class: "ck-two" }, AVF.field("Kilo (kg)", w, { optional: true, icon: "scale", hint: "Sabah, aç karnına tartıldığınız değer." }),
        AVF.field("Ortalama uyku (saat)", sl, { icon: "moon", hint: "Bu haftaki gecelik ortalama." })),
      SCALES.map(function (s) { return scaleInput(s, vals[s[1]], function (n) { vals[s[1]] = n; }); }),
      AVF.field("Not", note, { optional: true, icon: "notes" }), msg, h("div", { class: "row" }, send));
    f.addEventListener("submit", function (e) {
      e.preventDefault();
      var miss = SCALES.filter(function (s) { return !vals[s[1]]; });
      if (miss.length || sl.value.trim() === "") {
        AVF.mount(msg, h("div", { class: "note err", role: "alert", "data-notr": "", text: T("Lütfen tüm soruları yanıtlayın") + ": " + (sl.value.trim() === "" ? [T("Ortalama uyku (saat)")] : []).concat(miss.map(function (s) { return T(s[2]); })).join(", ") + "." }));
        return;
      }
      var body = { weightKg: w.value.trim() === "" ? null : Number(w.value.replace(",", ".")), sleepHours: Number(sl.value.replace(",", ".")), note: note.value };
      SCALES.forEach(function (s) { body[s[1]] = vals[s[1]]; });
      send.disabled = true;
      AVF.api("PUT", "/checkins/current", body).then(function () { AVF.toast(T("Formunuz koçunuza iletildi.")); reload(); },
        function (er) { send.disabled = false; AVF.mount(msg, h("div", { class: "note err", role: "alert", text: AVF.errText(er) })); });
    });
    AVF.mount(box, f);
  }

  AVF.checkinView = function (el) {
    function load() {
      AVF.mount(el, h("h2", { class: "ptitle", text: "Haftalık Kontrol" }), AVF.skeleton(2));
      AVF.api("GET", "/checkins").then(function (d) {
        var cur = d.current, box = h("div");
        var st = d.ended && !cur ? ["Dönem sona erdi", "lock", "wait"] : !cur ? ["Henüz gönderilmedi", "clock", "wait"] : cur.reviewed_at ? ["Koçunuz yanıtladı", "check", "done"] : ["Gönderildi · koçunuz inceliyor", "send", "sent"];
        AVF.mount(el, h("h2", { class: "ptitle", text: "Haftalık Kontrol" }),
          h("p", { class: "hint", text: "Her hafta bir kez doldurun. Koçunuz 24 saat içinde inceleyip yanıt verir; yanıt gelene kadar formu güncelleyebilirsiniz." }),
          h("section", { class: "card ck-cur" },
            h("div", { class: "ck-h" }, h("span", { class: "tile" }, AVF.icon("clipboard")),
              h("div", { style: "flex:1;min-width:0" }, h("b", { text: "Bu hafta" }), h("small", { "data-notr": "", text: weekText(d.weekStart) })),
              h("span", { class: "chip ck-st " + st[2] }, AVF.icon(st[1]), h("span", { text: st[0] }))),
            box),
          d.history.length ? h("section", { class: "stack ck-hist" }, h("h3", { text: "Önceki haftalar" }), d.history.map(function (r) {
            return h("details", { class: "card ck-old" }, h("summary", null, h("b", { "data-notr": "", text: weekText(r.week_start) }),
              h("small", { "data-notr": "", text: [r.weight_kg != null ? nf(r.weight_kg) + " kg" : null, r.reviewed_at ? T("yanıtlandı") : T("yanıt bekliyor")].filter(Boolean).join(" · ") })), summary(r));
          })) : null);
        if (d.ended) AVF.mount(box, h("div", { class: "note" }, h("b", { text: "Koçluk döneminiz sona erdi." }), " ",
          h("span", { "data-notr": "", text: (d.endsAt ? (EN() ? "Ended " + AVF.fmtDate(d.endsAt) + ". " : AVF.fmtDate(d.endsAt) + " tarihinde sona erdi. ") : "") + T("Planlarınızı görmeye devam edebilirsiniz; haftalık kontrol formu dönem yenilenince yeniden açılır.") }),
          " ", h("a", { href: "/paketler", "data-link": "", text: "Paketleri incele" })), cur ? summary(cur) : null);
        else if (d.editable) form(box, d, load); else AVF.mount(box, summary(cur));
      }, function (e) {
        var c = e && e.data && e.data.code;
        AVF.mount(el, h("h2", { class: "ptitle", text: "Haftalık Kontrol" }), c === "no_access"
          ? AVF.state("lock", "Bu bölüm hesabınız için etkin değil", "Koçluk hizmetiniz başladığında haftalık kontrol formu açılır.")
          : AVF.state("alert", "Form yüklenemedi", AVF.errText(e), h("button", { class: "btn", type: "button", onclick: load }, "Tekrar dene")));
      });
    }
    load();
  };
})();
