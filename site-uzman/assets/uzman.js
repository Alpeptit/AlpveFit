/* AlpveFit — Uzman / Yönetici paneli. Bu dosya yalnız oturumu açık uzman veya yöneticiye sunulur (sunucu denetler).
   Uzman: kendisine atanmış üyeler + yetkili olduğu plan türleri. Yönetici: tüm üyeler/türler + kullanıcı, erişim ve atama yönetimi.
   Plan içeriğini YALNIZ buradan insanlar girer; sistem hiçbir içerik üretmez veya önermez. Her yetki sunucuda ayrıca denetlenir. */
(function () {
  "use strict";
  var AVF = window.AVF, h = AVF.h;
  var me = null, view, tab = "uyeler", sel = null, hub = null, hubTab = "hesap", memberOpenTl = false, navCount = { orders: 0, tickets: 0, checkins: 0 };
  var KINDS = Object.keys(AVF.KIND);
  var PKG = { starter: "Başlangıç Paketi", advanced: "İleri Seviye Program", competitor: "Yarışmacı Paketi" };
  var OSTATUS = { pending: "Ödeme bekleniyor", paid: "Ödendi", expired: "Süresi doldu", cancelled: "İptal edildi" };
  function pkgText(o) { return o ? (PKG[o.package_key] || o.package_key) + " · " + o.weeks + " hafta" : ""; }
  var STATUS = { draft: ["Üyede görünmüyor", "chip lime"], published: ["Üyede görünüyor", "chip"], archived: ["Arşiv", "chip lime"] };

  function langSwitch() {
    var wrap = h("div", { class: "lang", role: "group", "aria-label": "Dil seçimi", "data-notr": "", "data-on": AVF.lang }, h("span", { class: "lang-pill", "aria-hidden": "true" }));
    ["tr", "en"].forEach(function (l) { wrap.appendChild(h("button", { type: "button", lang: l, "aria-pressed": String(AVF.lang === l), onclick: function () { wrap.setAttribute("data-on", l); setTimeout(function () { AVF.setLang(l); }, 140); } }, l.toUpperCase())); });
    return wrap;
  }
  AVF.onLangChange = AVF.onLangChange || [];
  AVF.onLangChange.push(function () { if (me) { var keep = sel; shell(); sel = keep; render(); } });
  // tema değişince yalnız üst çubuk düğmesi yenilenir (açık formlar kaybolmaz)
  AVF.renderChrome = function () { var t = document.querySelector("header.top .thm"); if (t && AVF.themeButton) t.parentNode.replaceChild(AVF.themeButton(), t); };
  function shell() {
    view = h("main");
    AVF.mount(document.getElementById("app"),
      h("header", { class: "top" }, h("div", { class: "wrap" }, h("a", { class: "logolink", href: "/", "aria-label": "AlpveFit ana sayfa" }, AVF.logo(false)), h("div", { class: "nav" }, h("a", { href: "/panel" }, AVF.icon("user"), "Üye paneli")),
        h("div", { class: "tools" }, langSwitch(), AVF.themeButton ? AVF.themeButton() : null, h("button", { class: "ibtn", type: "button", "aria-label": "Çıkış yap", onclick: function () { AVF.api("POST", "/account/logout", {}).then(null, function () {}).then(function () { location.href = "/"; }); } }, AVF.icon("out"))))), view,
      h("footer", { class: "foot" }, h("div", { class: "wrap" }, h("span", { "data-notr": "" }, "© " + new Date().getFullYear() + " AlpveFit"), h("span", null, " · "), h("span", null, "Uzman paneli"))));
  }
  function money(n) { return Number(n).toLocaleString(AVF.lang === "en" ? "en-US" : "tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function api(m, p, b) { return AVF.api(m, "/admin" + p, b); }
  function err(box, e) { AVF.mount(box, h("div", { class: "note err", role: "alert", text: AVF.errText(e) })); }

  function frame(content) {
    // v25: koçluk üyeleri ile forum üyeleri ayrı listelenir; forum yönetimi (şikâyet, yasak, kategori, kayıt) panelin içinde
    // v29: tek üye listesi (koçluk ve forum üyeleri ayrımı yok); Forum Yönetimi, Denetim Kaydı'nın hemen üstünde
    var tabs = [["uyeler", "users", "Üyeler"]];
    if (me.role === "admin") tabs.push(["siparisler", "tag", "Siparişler"], ["destek", "headset", "Destek Talepleri"], ["kontroller", "clipboard", "Haftalık Kontroller"], ["analiz", "chart", "Ziyaret Analizi"], ["forum", "msg", "Forum Yönetimi"], ["denetim", "list", "Denetim Kaydı"]);
    var menu = h("nav", { class: "card menu", "aria-label": "Uzman menüsü" }, tabs.map(function (t) {
      var b = h("a", { href: "#", onclick: function (e) { e.preventDefault(); tab = t[0]; sel = null; hub = null; render(); } }, AVF.icon(t[1]), t[2]), badge = t[0] === "siparisler" ? navCount.orders : t[0] === "destek" ? navCount.tickets : t[0] === "kontroller" ? navCount.checkins : 0;
      if (badge) b.appendChild(h("span", { class: "badge", "data-notr": "", text: badge > 9 ? "9+" : String(badge) }));
      if (t[0] === tab) b.setAttribute("aria-current", "page"); return b;
    }));
    AVF.mount(view, h("section", { class: "hero pagehero" }, h("div", { class: "wrap" }, h("div", { class: "eyebrow", text: "Çalışma alanı" }), h("h1", { text: me.role === "admin" ? "Yönetici Paneli" : "Uzman Paneli" }),
      h("p", { text: me.name + " · " + (me.role === "admin" ? "Tam yetki" : "Yetkili olduğunuz türler: " + (me.kinds.length ? me.kinds.map(function (k) { return AVF.KIND[k].label; }).join(", ") : "henüz tanımlı değil")) }))),
      h("div", { class: "wrap pbody" }, h("aside", { class: "side" }, menu), content));
  }

  function render() {
    var c = h("div");
    frame(c);
    if (tab === "siparisler") return ordersView(c);
    if (tab === "destek") return supportView(c);
    if (tab === "kontroller") return checkinsView(c);
    if (tab === "forum") return forumView(c);
    if (tab === "forum-uyeler") { tab = "uyeler"; }
    if (hub && me.role === "admin") return memberHub(c, hub);
    if (tab === "analiz") return visitsView(c);
    if (tab === "denetim") return auditView(c);
    if (sel) return memberView(c, sel);
    return me.role === "admin" ? membersAdminView(c) : clientsView(c);
  }

  // ---------- üyeler ----------
  function clientsView(c) {
    var due = duePanel(), body = h("div");
    AVF.mount(c, due, attentionPanel(), body); c = body;
    AVF.mount(c, h("h2", { class: "ptitle", text: "Üyeler" }), AVF.skeleton(3));
    api("GET", "/clients").then(function (rows) {
      if (!rows.length) return AVF.mount(c, h("h2", { class: "ptitle", text: "Üyeler" }), AVF.state("users", me.role === "admin" ? "Henüz üye yok" : "Size atanmış üye yok", me.role === "admin" ? "" : "Yönetici size üye atadığında burada görünür."));
      AVF.mount(c, h("h2", { class: "ptitle", text: "Üyeler" }), h("div", { class: "stack" }, rows.map(function (r) {
        var sub = [r.user_code, r.package ? pkgText(r.package) + " · Teslim: " + AVF.fmtDate(r.package.plans_due_at) : "Paket yok", "Erişim: " + (r.access.length ? r.access.map(function (k) { return AVF.KIND[k].label; }).join(", ") : "yok")].filter(Boolean).join(" · ");
        return h("button", { class: "card", type: "button", style: "display:flex;align-items:center;gap:14px;padding:16px 18px;text-align:left;width:100%", onclick: function () { sel = r; render(); } },
          h("span", { class: "tile" }, AVF.icon("user")), h("span", { style: "flex:1;min-width:0" }, h("b", { style: "display:block", text: r.full_name }), h("small", { style: "color:var(--muted)", text: sub })), AVF.icon("chev", "chev"));
      })));
    }, function (e) { AVF.mount(c, h("h2", { class: "ptitle", text: "Üyeler" }), AVF.state("alert", "Üyeler yüklenemedi", AVF.errText(e), h("button", { class: "btn", type: "button", onclick: render }, "Tekrar dene"))); });
  }

  // ---------- ortak: filtre çubuğu ----------
  // fields: [{ key, type: "search"|"select"|"date", label, icon, options: [[value, label]], placeholder }]; onChange(values)
  function filterBar(fields, onChange) {
    var vals = {}, t = null;
    var bar = h("form", { class: "fbar", role: "search", onsubmit: function (e) { e.preventDefault(); onChange(vals); } }, fields.map(function (f) {
      var inp;
      if (f.type === "select") { inp = h("select", { class: "inp", "aria-label": f.label }, f.options.map(function (o) { return h("option", { value: o[0], text: o[1] }); })); vals[f.key] = f.options[0][0]; }
      else { inp = AVF.input(f.type === "date" ? "date" : "search", { placeholder: f.placeholder || "", "aria-label": f.label, maxlength: "80" }); vals[f.key] = ""; }
      inp.addEventListener(f.type === "search" ? "input" : "change", function () {
        vals[f.key] = inp.value.trim(); clearTimeout(t); t = setTimeout(function () { onChange(vals); }, f.type === "search" ? 320 : 0);
      });
      return h("label", { class: "fb-f" + (f.type === "search" ? " grow" : "") }, h("span", { class: "fb-l" }, AVF.icon(f.icon || "list"), f.label), inp);
    }));
    bar.values = vals; return bar;
  }
  function yesNo(v, yes, no) { return h("span", { class: "yn " + (v ? "ok" : "no"), title: v ? yes : no }, AVF.icon(v ? "check" : "x"), h("span", { text: v ? yes : no })); }

  // ---------- DESTEK TALEPLERİ (yalnız yönetici) ----------
  var supSel = null;
  var TST = { open: ["Yanıt bekliyor", "chip dk", "clock"], answered: ["Yanıtlandı", "chip", "reply"], closed: ["Çözüldü", "chip mute", "check"] };
  var SUBJECTS = ["Hesap ve Güvenlik Ayarları", "Teknik Sorunlar", "Ödeme Sorunları", "Plan ve Programım", "Revizasyon Ayı", "Diğer"];
  function supportView(c) {
    var body = h("div"), summary = h("p", { class: "hint", style: "margin:-6px 0 14px" });
    AVF.mount(c, h("h2", { class: "ptitle" }, AVF.icon("headset"), " Destek talepleri"), summary, h("p", { class: "hint", style: "margin:-8px 0 14px", text: "Yanıt bekleyen her talep için 8 saatlik yanıt süresi işler (üyenin yanıtsız ilk mesajından itibaren); süresi en az kalan en üstte." }), body);
    api("GET", "/support/summary").then(function (s) { summary.textContent = "Yanıt bekleyen talep: " + s.tickets; }, function () {});
    return ticketsPane(body);
  }
  // ---------- v31: haftalık kontrol formları — 24 saatlik inceleme kuyruğu ----------
  var CK_SCALES = [["adherence_nutrition", "Beslenmeye uyum", "apple"], ["adherence_training", "Antrenmana uyum", "dumb"], ["energy", "Enerji", "flame"], ["hunger", "Açlık", "utensils"], ["stress", "Stres", "pulse"]], ckTab = "open";
  function ckWeek(ws) { var a = new Date(ws + "T12:00:00Z"), b = new Date(a.getTime() + 6 * 864e5), o = { day: "numeric", month: "short", timeZone: "UTC" }, l = AVF.lang === "en" ? "en-GB" : "tr-TR"; return a.toLocaleDateString(l, o) + " – " + b.toLocaleDateString(l, o); }
  function ckNum(n) { return n == null ? "—" : Number(n).toLocaleString(AVF.lang === "en" ? "en-US" : "tr-TR", { maximumFractionDigits: 1 }); }
  function checkinsView(c) {
    var body = h("div"), tabsEl = h("div", { class: "ftabs", role: "tablist", "aria-label": "Kontrol formları" });
    AVF.mount(c, h("h2", { class: "ptitle" }, AVF.icon("clipboard"), " Haftalık kontroller"),
      h("p", { class: "hint", style: "margin:-8px 0 14px", text: "Üyelerin haftalık formları. Her form için gönderildiği andan itibaren 24 saatlik inceleme süresi işler; süresi en az kalan en üstte. Yanıt verdiğinizde üyeye bildirim gider ve o haftanın formu kilitlenir." }),
      tabsEl, body);
    function paintTabs() {
      AVF.mount(tabsEl, [["open", "clock", "İnceleme bekleyen"], ["reviewed", "check", "İncelenen"]].map(function (t) {
        return h("button", { type: "button", role: "tab", class: "ftab", "aria-selected": String(ckTab === t[0]), onclick: function () { ckTab = t[0]; paintTabs(); load(); } }, AVF.icon(t[1]), h("span", { text: t[2] }));
      }));
    }
    function load() {
      AVF.mount(body, AVF.skeleton(3));
      api("GET", "/checkins?status=" + ckTab).then(function (d) {
        if (ckTab === "open") { navCount.checkins = d.rows.length; }
        if (!d.rows.length) return AVF.mount(body, AVF.state("clipboard", ckTab === "open" ? "İnceleme bekleyen form yok" : "Henüz incelenen form yok", ckTab === "open" ? "Üyeler haftalık formu gönderdiğinde burada görünür." : ""));
        AVF.mount(body, h("div", { class: "stack" }, d.rows.map(function (r) { return ckItem(r, load); })));
      }, function (e) { AVF.mount(body, AVF.state("alert", "Formlar yüklenemedi", AVF.errText(e), h("button", { class: "btn", type: "button", onclick: load }, "Tekrar dene"))); });
    }
    paintTabs(); load();
  }
  function ckItem(r, reload) {
    var open = !r.reviewed_at, eb = h("div");
    var dw = r.weight_kg != null && r.prev_weight_kg != null ? Math.round((r.weight_kg - r.prev_weight_kg) * 10) / 10 : null;
    var ta = h("textarea", { class: "inp", rows: "3", maxlength: "2000", placeholder: "Üyeye yanıtınız (ör. bu haftaki gelişim, plandaki değişiklik, dikkat edilecekler)…", "aria-label": "Yanıt" });
    var send = h("button", { class: "btn sm", type: "submit" }, AVF.icon("send", "bico"), h("span", { text: "Yanıtla ve incelendi say" }));
    var content = [
      open ? h("div", { class: "cd-box" }, countdown(r.due_at, 24), h("p", { class: "hint", text: "İnceleme süresi: 24 saat · Gönderilme: " + AVF.fmtDateTime(r.created_at) + (r.updated_at && r.updated_at !== r.created_at ? " · son güncelleme: " + AVF.fmtDateTime(r.updated_at) : "") })) : null,
      h("div", { class: "kv" },
        kv("scale", "Kilo", r.weight_kg != null ? ckNum(r.weight_kg) + " kg" + (dw !== null ? " (" + (dw > 0 ? "+" : "") + ckNum(dw) + " kg, önceki forma göre)" : "") : "Girilmedi"),
        kv("moon", "Ortalama uyku", ckNum(r.sleep_hours) + " saat"),
        CK_SCALES.map(function (s) { return kv(s[2], s[1], r[s[0]] + " / 5"); })),
      r.note ? h("p", { class: "pl-note" }, AVF.icon("notes"), h("span", { "data-notr": "", text: r.note })) : null,
      open ? h("form", { novalidate: true, class: "stack", style: "margin-top:12px", onsubmit: function (e) {
        e.preventDefault(); AVF.mount(eb, null);
        if (ta.value.trim().length < 2) return err(eb, { data: { error: "Üyeye kısa bir yanıt yazın." } });
        AVF.busy(send, true, "Gönderiliyor…");
        api("POST", "/checkins/" + r.id + "/review", { reply: ta.value.trim() }).then(function () { AVF.toast("Yanıt gönderildi; üyeye bildirim gitti."); navCount.checkins = Math.max(0, navCount.checkins - 1); reload(); }, function (er) { AVF.busy(send, false); err(eb, er); });
      } }, AVF.field("Yanıtınız", ta), eb, h("div", { class: "row" }, send))
        : h("div", { class: "ck-reply" }, h("b", null, AVF.icon("msg"), h("span", { text: "Yanıtınız" })), h("p", { "data-notr": "", text: r.coach_reply || "" }), h("small", { class: "hint", "data-notr": "", text: AVF.fmtDateTime(r.reviewed_at) })),
      h("div", { class: "row" }, h("button", { class: "btn ghost sm", type: "button", onclick: function () { tab = "uyeler"; hub = r.member_id; hubTab = "kocluk"; render(); } }, AVF.icon("user", "bico"), h("span", { text: "Üye ayrıntısı" })))];
    var acc = AVF.accordion({ icon: "clipboard", title: r.full_name + " · " + ckWeek(r.week_start), sub: [r.user_code, r.weight_kg != null ? ckNum(r.weight_kg) + " kg" : null, open ? AVF.t("İnceleme bekliyor") : (AVF.lang === "en" ? "Reviewed " : "İncelendi ") + AVF.fmtDateTime(r.reviewed_at)].filter(Boolean).join(" · "), subData: true, titleData: true, content: content });
    if (open) { var hd = acc.querySelector("button"); if (hd) hd.insertBefore(countdown(r.due_at, 24, true), hd.lastChild); }
    return acc;
  }
  function attList(list) {
    if (!list || !list.length) return null;
    return h("div", { class: "batt" }, list.map(function (a) {
      var img = /^image\//.test(a.mime), url = "/api/admin/attachments/" + a.id;
      return h("a", { class: "batt-i" + (img ? " img" : ""), href: url, target: "_blank", rel: "noopener", title: a.filename }, img ? h("img", { src: url, alt: "", loading: "lazy" }) : [AVF.icon("file"), h("span", { "data-notr": "", text: a.filename })]);
    }));
  }
  function thread(msgs) {
    return h("div", { class: "tthread" }, msgs.map(function (m) {
      var mine = m.from_role === "support";
      return h("div", { class: "msg" + (mine ? " mine" : " theirs") }, h("div", { class: "bub-w" }, h("div", { class: "bub", "data-notr": "", text: m.body }), attList(m.attachments), h("span", { class: "t", text: (mine ? "Destek · " : "Üye · ") + AVF.fmtDateTime(m.created_at) })));
    }));
  }
  function replyForm(onSend) {
    var ta = h("textarea", { class: "inp", rows: "3", maxlength: "1444", placeholder: "Yanıtınızı yazın…", "aria-label": "Yanıt" }), eb = h("div"), cnt = h("span", { class: "cnt", text: "0/1444" });
    var files = AVF.fileBox({ scope: "ticket", base: "/api/admin/attachments/" });
    ta.addEventListener("input", function () { cnt.textContent = ta.value.length + "/1444"; });
    var b = h("button", { class: "btn sm", type: "submit" }, AVF.icon("send", "bico"), "Gönder");
    return h("form", { novalidate: true, style: "margin-top:12px", onsubmit: function (e) {
      e.preventDefault(); AVF.mount(eb, null);
      if (!ta.value.trim()) return err(eb, { data: { error: "Mesaj boş olamaz." } });
      if (files.busy()) return err(eb, { data: { error: "Dosyalar yükleniyor; lütfen yükleme bitince gönderin." } });
      AVF.busy(b, true, "Gönderiliyor…");
      onSend(ta.value.trim(), files.ids()).then(null, function (er) { AVF.busy(b, false); err(eb, er); });
    } }, ta, h("div", { class: "row between", style: "margin:6px 0" }, AVF.emojiPicker(ta), cnt), files, eb, h("div", { class: "row", style: "margin-top:10px" }, b));
  }
  function ticketsPane(box) {
    if (supSel && supSel.ticket_number) {
      var t0 = supSel, tb = h("div", { class: "card", style: "padding:18px" }, AVF.skeleton(2));
      AVF.mount(box, h("button", { class: "btn ghost sm", type: "button", style: "margin-bottom:12px", onclick: function () { supSel = null; ticketsPane(box); } }, AVF.icon("back", "bico"), "Taleplere dön"), tb);
      var load = function () {
        api("GET", "/tickets/" + t0.id).then(function (t) {
          var st = TST[t.status] || TST.open;
          AVF.mount(tb, h("div", { class: "row between", style: "gap:10px;flex-wrap:wrap" }, h("b", { "data-notr": "", text: t.ticket_number + " · " + t.title }), h("span", { class: st[1] }, AVF.icon(st[2]), st[0])),
            t.status === "open" && t0.reply_due_at ? h("div", { class: "cd-box" }, countdown(t0.reply_due_at, 8), h("p", { class: "hint", text: "Yanıt süresi: 8 saat" })) : null,
            h("div", { class: "kv" },
              kv("id", "Ad Soyad", t.full_name), kv("user", "Kullanıcı adı", "@" + t.username), kv("mail", "E-posta", t.email), kv("list", "Konu", t.subject), t.plan_kind && AVF.KIND[t.plan_kind] ? kv(AVF.KIND[t.plan_kind].icon, "İlgili plan", AVF.t(AVF.KIND[t.plan_kind].label)) : null,
              kv("clock", "Gönderilme", AVF.fmtFull ? AVF.fmtFull(t.created_at) : AVF.fmtDateTime(t.created_at)), t.status === "closed" ? kv("check", "Çözüldü olarak işaretleyen", t.closed_by === "admin" ? "AlpveFit Destek" : "Üye") : null),
            thread(t.messages),
            t.status !== "closed" ? [replyForm(function (v, ids) { return api("POST", "/tickets/" + t.id + "/reply", { message: v, attachments: ids }).then(load); }),
              h("button", { class: "btn ghost sm", type: "button", style: "margin-top:10px", onclick: function () {
                AVF.confirmDialog({ icon: "check", title: "Talep çözüldü olarak işaretlensin mi?", text: "Talep kapatılır ve üyeye bildirim gider. Üye yeni mesaj gönderemez; gerekirse yeni talep açar.", confirm: "Evet, çözüldü", cancel: "Vazgeç" }).then(function (y) {
                  if (y) api("PATCH", "/tickets/" + t.id + "/close", { confirmed: true }).then(function () { AVF.toast("Talep çözüldü olarak işaretlendi."); load(); }, function (e) { AVF.toast(AVF.errText(e), "err"); });
                });
              } }, AVF.icon("check", "bico"), "Çözüldü olarak işaretle")]
              : h("div", { class: "note", style: "margin-top:12px" }, "Bu destek talebi çözüldü olarak kapatıldı."));
        }, function (e) { err(tb, e); });
      };
      return load();
    }
    var list = h("div", { class: "stack" }, AVF.skeleton(2));
    var bar = filterBar([
      { key: "q", type: "search", label: "Ara", icon: "list", placeholder: "Talep no, başlık, ad, kullanıcı adı, e-posta" },
      { key: "status", type: "select", label: "Durum", icon: "clock", options: [["", "Tümü"], ["open", "Yanıt bekliyor"], ["answered", "Yanıtlandı"], ["closed", "Çözüldü"]] },
      { key: "subject", type: "select", label: "Konu", icon: "tag", options: [["", "Tümü"]].concat(SUBJECTS.map(function (x) { return [x, x]; })) },
      { key: "from", type: "date", label: "Başlangıç", icon: "calendar" }, { key: "to", type: "date", label: "Bitiş", icon: "calendar" }], load);
    AVF.mount(box, bar, list);
    function load(v) {
      v = v || bar.values; AVF.mount(list, AVF.skeleton(2));
      var qs = Object.keys(v).filter(function (k) { return v[k]; }).map(function (k) { return k + "=" + encodeURIComponent(v[k]); }).join("&");
      api("GET", "/tickets" + (qs ? "?" + qs : "")).then(function (rows) {
        if (!rows.length) return AVF.mount(list, AVF.state("list", "Sonuç yok", "Filtrelere uyan destek talebi bulunamadı."));
        AVF.mount(list, h("div", { class: "card tbl-w" }, h("table", { class: "t stackm" },
          h("thead", null, h("tr", null, ["Talep", "Ad Soyad", "Kullanıcı adı", "E-posta", "Gönderilme", "Yanıt süresi", "Durum", ""].map(function (x) { return h("th", { text: x }); }))),
          h("tbody", null, rows.map(function (t) {
            var st = TST[t.status] || TST.open;
            return h("tr", { class: "rowlink", tabindex: "0", onclick: function () { supSel = t; ticketsPane(box); }, onkeydown: function (e) { if (e.key === "Enter") { supSel = t; ticketsPane(box); } } },
              h("td", null, h("b", { "data-notr": "", text: t.ticket_number }), h("small", { class: "sub", "data-notr": "", text: t.title }), h("small", { class: "sub", text: t.subject + (t.plan_kind && AVF.KIND[t.plan_kind] ? " · " + AVF.t(AVF.KIND[t.plan_kind].label) : "") })),
              h("td", { "data-notr": "", text: t.full_name }), h("td", { "data-notr": "", text: "@" + t.username }), h("td", { "data-notr": "", text: t.email }),
              h("td", { "data-l": "Gönderilme" }, h("span", { class: "nw", text: AVF.fmtDate(t.created_at) }), h("small", { class: "sub", "data-notr": "", text: new Date(t.created_at).toLocaleTimeString(AVF.lang === "en" ? "en-GB" : "tr-TR") })),
              h("td", { "data-l": "Yanıt süresi" }, t.reply_due_at ? countdown(t.reply_due_at, 8, true) : h("span", { class: "sub", text: "—" })),
              h("td", null, h("span", { class: st[1] }, AVF.icon(st[2]), st[0])), h("td", null, AVF.icon("chev", "chev")));
          })))));
      }, function (e) { err(list, e); });
    }
    load();
  }
  /** E-postayı iki satırda gösterir (kullanıcı adı / @alan adı); sütuna taşmadan oturur, tamamı başlıkta ve kopyalanabilir. */
  function emailCell(e) {
    var i = String(e || "").lastIndexOf("@");
    return h("span", { class: "em", "data-notr": "" }, h("span", { class: "em-u", text: i > 0 ? e.slice(0, i) : e }), i > 0 ? h("span", { class: "em-d", text: e.slice(i) }) : null);
  }
  function kv(icon, k, v) { return v === null || v === undefined || v === "" ? null : h("div", { class: "kv-i" }, AVF.icon(icon), h("span", { class: "k", text: k }), h("b", { "data-notr": "", text: String(v) })); }
  function memberView(c, m, opt) {
    opt = opt || {};
    var head = opt.embedded ? null : h("div", { class: "row between", style: "margin-bottom:14px" }, h("div", null, h("h2", { class: "ptitle", style: "margin:0", text: m.full_name }), h("small", { style: "color:var(--muted)", text: m.user_code })),
      h("button", { class: "btn ghost sm", type: "button", onclick: function () { sel = null; render(); } }, AVF.icon("back", "bico"), "Üyelere dön"));
    var infoBox = h("div"), adminBox = h("div"), list = h("div", { class: "stack" }, AVF.skeleton(2)), box = h("div");
    AVF.mount(c, head, infoBox, adminBox, box, h("div", { class: "row between", style: "margin:18px 0 10px" }, h("h3", { text: "Planlar" }), newPlanBtn()), list);
    if (me.role === "admin") adminTools(adminBox, m);
    memberInfo(infoBox, m);
    // v40: eski "Ağırlık takibi" bölümü kaldırıldı — kayıtlar Antrenman kaydına taşındı (Koçluk sekmesinde, etkileşimli gelişim paneli)
    // Gelişim (kilo / bel): yalnız üye "Ölçülerimi uzmanımla paylaş" seçeneğini açtıysa; açılınca yüklenir (her görüntüleme denetim kaydına yazılır)
    var trBox = h("div", { class: "tr-box" }, AVF.skeleton(2)), trLoaded = false;
    if (!opt.embedded) {
      var tlBox = h("div"), tlLoaded = false, tlAcc = AVF.accordion({ icon: "calendar", title: AVF.t("Zaman çizelgesi"), sub: AVF.t(me.role === "admin" ? "Kilo, haftalık kontroller, rekorlar ve plan değişiklikleri tarih sırasıyla" : "Kilo, rekorlar ve plan değişiklikleri tarih sırasıyla"),
        open: memberOpenTl, onOpen: function () { if (!tlLoaded) { tlLoaded = true; timelinePane(tlBox, m.id); } }, content: [tlBox] });
      infoBox.parentNode.insertBefore(tlAcc, box);
      if (memberOpenTl) { memberOpenTl = false; tlLoaded = true; timelinePane(tlBox, m.id); }
    }
    infoBox.parentNode.insertBefore(AVF.accordion({ icon: "scale", title: AVF.t("Gelişim: kilo ve bel"), sub: AVF.t("Üyenin Gelişim Günlüğü'nde girdiği ölçüler — yalnız üye paylaşmayı seçtiyse"),
      onOpen: function () { if (!trLoaded) { trLoaded = true; trendView(trBox, m); } }, content: [trBox] }), box);

    function newPlanBtn() {
      var avail = KINDS.filter(function (k) { return me.role === "admin" || me.kinds.indexOf(k) >= 0; });
      return h("button", { class: "btn sm", type: "button", onclick: function () { editor(null, avail); } }, AVF.icon("plus"), "Yeni plan");
    }
    function load() {
      Promise.all([api("GET", "/clients/" + m.id + "/plans"), AVF.planCatalog(true).catch(function () { return null; })]).then(function (r) { var rows = r[0];
        if (!rows.length) return AVF.mount(list, AVF.state("list", "Bu üye için plan yok", "“Yeni plan” ile bir plan hazırlayabilirsiniz."));
        AVF.mount(list, rows.map(function (p) {
          var st = STATUS[p.status];
          return AVF.accordion({ icon: AVF.KIND[p.kind].icon, title: p.title, sub: AVF.KIND[p.kind].label + " · " + st[0] + " · Hazırlayan: " + p.author_name, content: [
            h("div", { class: "meta" }, h("span", { class: st[1], text: st[0] }), h("span", null, "Oluşturma: " + AVF.fmtDateTime(p.created_at)), h("span", null, "Güncelleme: " + AVF.fmtDateTime(p.updated_at)), p.published_at ? h("span", null, "Üyeye eklendi: " + AVF.fmtDateTime(p.published_at) + " (" + (p.published_by_name || "—") + ")") : null),
            p.data && AVF.planDataView ? AVF.planDataView(p.kind, p.data) : null, p.body || !p.data ? h("div", { class: "plan-body", text: p.body || "(içerik yok)" }) : null,
            h("div", { class: "row", style: "margin-top:14px" },
              p.status !== "archived" ? h("button", { class: "btn ghost sm", type: "button", onclick: function () { editor(p, [p.kind]); } }, "Düzenle") : null,
              (p.data || p.body) && AVF.printPlan ? AVF.printButton(function () { AVF.printPlan({ kind: p.kind, plan: p, member: m.full_name }); }) : null,
              p.status === "draft" ? h("button", { class: "btn sm", type: "button", onclick: function () { act(p, "publish", "Plan üyenin paneline eklenecek. Onaylıyor musunuz?"); } }, "Üyeye göster") : null,
              p.status === "published" ? h("button", { class: "btn ghost sm", type: "button", onclick: function () { act(p, "unpublish", "Plan üyenin panelinden hemen kalkacak (silinmez). Onaylıyor musunuz?"); } }, "Üyeden gizle") : null,
              p.status === "published" ? h("button", { class: "btn ghost sm", type: "button", onclick: function () { act(p, "archive", "Plan arşivlenecek ve üyenin panelinden kalkacak. Onaylıyor musunuz?"); } }, "Arşivle") : null,
              p.status === "draft" || me.role === "admin" ? h("button", { class: "btn danger sm", type: "button", onclick: function () { act(p, null, "Plan kalıcı olarak silinecek. Onaylıyor musunuz?"); } }, "Sil") : null)] });
        }));
      }, function (e) { AVF.mount(list, AVF.state("alert", "Planlar yüklenemedi", AVF.errText(e), h("button", { class: "btn", type: "button", onclick: load }, "Tekrar dene"))); });
    }
    function act(p, verb, q) {
      if (!window.confirm(q)) return;
      (verb ? api("POST", "/plans/" + p.id + "/" + verb, {}) : api("DELETE", "/plans/" + p.id)).then(function () { AVF.toast("İşlem tamamlandı."); load(); }, function (e) { err(box, e); });
    }
    function editor(p, avail) {
      // Taslak koruma: her değişiklik bu cihazda saklanır; sayfa yanlışlıkla kapanırsa açılışta geri yükleme önerilir. Kaydedince silinir.
      var dkey = "avf_pdraft:" + m.id + ":" + (p ? p.id : "new");
      function readDraft() { try { var x = JSON.parse(localStorage.getItem(dkey) || "null"); return x && Date.now() - x.at < 14 * 864e5 ? x : null; } catch (e) { return null; } }
      function clearDraft() { try { localStorage.removeItem(dkey); } catch (e) {} dirty = false; }
      var dirty = false, saveT = null, restored = readDraft();
      var kind = h("select", { class: "inp", id: "k" + Date.now(), disabled: !!p }, avail.map(function (k) { return h("option", { value: k, text: AVF.KIND[k].label, selected: p && p.kind === k }); }));
      var title = AVF.input("text", { maxlength: "140", value: p ? p.title : "", placeholder: "Plan başlığı" });
      // v29: önce başlangıç tarihi seçilir (bugün ve sonrası — cihazın yerel takvimine göre); bitiş, başlangıçtan önce olamaz
      var nowD = new Date(), today = nowD.getFullYear() + "-" + String(nowD.getMonth() + 1).padStart(2, "0") + "-" + String(nowD.getDate()).padStart(2, "0");
      var s0 = p && p.starts_on ? String(p.starts_on).slice(0, 10) : "", e0 = p && p.ends_on ? String(p.ends_on).slice(0, 10) : "";
      var s = AVF.input("date", { value: s0, min: s0 && s0 < today ? s0 : today, "aria-label": "Başlangıç" }), e2 = AVF.input("date", { value: e0, min: s0 || today, disabled: s0 ? null : "", "aria-label": "Bitiş" });
      var dHint = h("small", { class: "hint pl-dh" });
      function paintDates() {
        e2.disabled = !s.value; e2.min = s.value || today;
        if (e2.value && s.value && e2.value < s.value) { e2.value = ""; }
        dHint.textContent = !s.value ? AVF.t("Önce başlangıç tarihini seçin; ardından bitiş tarihi açılır.") : AVF.t("Bitiş tarihi başlangıçtan önce olamaz.") + " " + AVF.t("Bugün") + ": " + AVF.fmtDate(today + "T12:00:00");
      }
      s.addEventListener("change", paintDates); paintDates();
      var profP = api("GET", "/clients/" + m.id + "/profile").catch(function () { return null; });
      var body = h("textarea", { class: "inp", id: "b" + Date.now(), maxlength: "20000", placeholder: "Ek açıklama (isteğe bağlı; siz yazarsınız, sistem içerik üretmez)" }); body.value = p ? p.body : "";
      // v33: yayındaki plan güncellenirken üyeye kısa "ne değişti" notu (isteğe bağlı; üye planın üstünde 21 gün görür)
      var chg = p && p.status === "published" ? h("textarea", { class: "inp", id: "chg" + Date.now(), rows: "2", maxlength: "500", placeholder: "ör. Kahvaltıdaki yulafı 60 g'dan 80 g'a çıkardım; Çarşamba antrenmanına barfiks ekledim." }) : null;
      var ebox = h("div"), rbox = h("div"), btn = h("button", { class: "btn", type: "submit" }, AVF.icon("save", "bico"), "Kaydet"), bld = h("div", { class: "pl-bld" }, AVF.skeleton(2)), ed = null, initData = p ? p.data : null;
      function snapshot() { return { at: Date.now(), kind: kind.value, title: title.value, body: body.value, s: s.value, e: e2.value, data: ed ? ed.get() : null, txt: ed && ed.text ? ed.text() : "" }; }
      function touch() {
        dirty = true; clearTimeout(saveT);
        saveT = setTimeout(function () { try { localStorage.setItem(dkey, JSON.stringify(snapshot())); } catch (e) {} }, 400);
      }
      function build(data, txt) {
        Promise.all([AVF.planCatalog(true), profP]).then(function (rr) {
          ed = AVF.planEditor(kind.value, data !== undefined ? data : (p && p.kind === kind.value ? initData : null), touch, { profile: rr[1] || null });
          if (txt && ed.setText) ed.setText(txt);
          AVF.mount(bld, h("h4", { class: "pl-bh" }, AVF.icon(AVF.KIND[kind.value].icon), AVF.KIND[kind.value].label + " oluşturucu"), ed);
        }, function (er) { ed = null; AVF.mount(bld, h("div", { class: "note err", role: "alert", text: "Plan kataloğu yüklenemedi: " + AVF.errText(er) })); });
      }
      kind.addEventListener("change", function () { if (!ed || window.confirm(AVF.t("Tür değişirse oluşturucudaki seçimler silinir. Devam edilsin mi?"))) { build(null); touch(); } });
      [title, s, e2, body].forEach(function (x) { x.addEventListener("input", touch); x.addEventListener("change", touch); });
      function onLeave(ev) { if (dirty) { ev.preventDefault(); ev.returnValue = ""; return ""; } }
      window.addEventListener("beforeunload", onLeave);
      function close() { window.removeEventListener("beforeunload", onLeave); clearTimeout(saveT); AVF.mount(box, null); }
      if (restored) {
        AVF.mount(rbox, h("div", { class: "note warn", role: "status" }, AVF.icon("refresh", "bico"), h("span", { text: "Bu plan için kaydedilmemiş bir çalışmanız var (" + AVF.fmtDateTime(new Date(restored.at).toISOString()) + ")." }),
          h("button", { class: "btn sm", type: "button", onclick: function () {
            kind.value = restored.kind || kind.value; title.value = restored.title || ""; body.value = restored.body || ""; s.value = restored.s || ""; e2.value = restored.e || ""; paintDates();
            build(restored.data, restored.txt); dirty = true; AVF.mount(rbox, null); AVF.toast(AVF.t("Kaydedilmemiş çalışma geri yüklendi."));
          } }, "Geri yükle"), h("button", { class: "btn ghost sm", type: "button", onclick: function () { clearDraft(); AVF.mount(rbox, null); } }, "Yok say")));
      }
      AVF.mount(box, h("form", { class: "card pl-form", novalidate: true, onsubmit: function (ev) {
        ev.preventDefault(); AVF.mount(ebox, null);
        if (!title.value.trim()) { title.focus(); return err(ebox, { data: { error: "Plan başlığı gerekli." } }); }
        if (e2.value && !s.value) { s.focus(); return err(ebox, { data: { error: "Önce başlangıç tarihini seçin." } }); }
        if (s.value && e2.value && e2.value < s.value) { e2.focus(); return err(ebox, { data: { error: "Bitiş tarihi başlangıç tarihinden önce olamaz." } }); }
        if (!p && s.value && s.value < today) { s.focus(); return err(ebox, { data: { error: "Başlangıç tarihi bugünden önce olamaz." } }); }
        // v37: "Yazıyla gir"e yazılıp plana aktarılmamış metin kaydederken kaybolmasın
        var pt = ed && ed.pendingText ? ed.pendingText() : null;
        if (pt) {
          if (pt.errors) { ed.revealText(); return err(ebox, { data: { error: AVF.t("“Yazıyla gir” alanındaki metin henüz plana aktarılmadı ve düzeltilmesi gereken satırlar var. Satırları düzeltip “Plana aktar”a basın ya da metni silin; sonra kaydedin.") } }); }
          if (!pt.count) { ed.revealText(); return err(ebox, { data: { error: AVF.t("“Yazıyla gir” alanındaki metinde plana aktarılacak kalem bulunamadı. Metni tamamlayın ya da silin; sonra kaydedin.") } }); }
          if (pt.editorHasData && !window.confirm(AVF.t("“Yazıyla gir” alanındaki metin henüz plana aktarılmadı. Metin plana aktarılıp öyle kaydedilsin mi?\n\nTamam: aktar ve kaydet · İptal: kaydetmeyi durdur (hiçbir şey silinmez)"))) return;
          if (!ed.applyText()) { ed.revealText(); return; }
          return setTimeout(function () { ev.target.requestSubmit ? ev.target.requestSubmit() : btn.click(); }, 0);   // oluşturucu yeniden çizildi; kurallar yeniden denetlenir
        }
        if (ed && ed.validate && ed.validate().length) return err(ebox, { data: { error: "Planda düzeltilmesi gereken alanlar var (yukarıda kırmızı ile gösterildi)." } });
        AVF.busy(btn, true, "Kaydediliyor…");
        var pl = { title: title.value.trim(), body: body.value, startsOn: s.value || null, endsOn: e2.value || null };
        if (ed) pl.data = ed.get();
        if (chg && chg.value.trim()) pl.changeNote = chg.value.trim();
        var rq = p ? api("PATCH", "/plans/" + p.id, pl) : api("POST", "/plans", Object.assign({ memberId: m.id, kind: kind.value }, pl));
        rq.then(function (r) {
          clearDraft(); close();
          AVF.toast(r && r.status === "draft" ? AVF.t("Kaydedildi. Plan henüz boş olduğu için üyeye gösterilmiyor.") : AVF.t("Kaydedildi ve üyenin panelinde güncellendi. Üyeye tek bir bildirim gider."));
          load();
        }, function (er) { AVF.busy(btn, false); err(ebox, er); });
      } }, h("h3", { style: "margin-bottom:12px", text: p ? "Planı düzenle" : "Yeni plan" }), rbox,
        h("p", { class: "hint", text: "Kaydettiğinizde plan üyenin panelinde hemen güncellenir. Art arda yaptığınız değişiklikler için üyeye tek bir e-posta gider." }),
        AVF.field("Tür", kind, { optional: true }), AVF.field("Başlık", title, { optional: true }),
        h("div", { class: "row" }, h("div", { style: "flex:1;min-width:150px" }, AVF.field("Başlangıç", s, { optional: true, icon: "calendar" })), h("div", { style: "flex:1;min-width:150px" }, AVF.field("Bitiş", e2, { optional: true, icon: "calendar" }))), dHint,
        bld, AVF.field("Ek açıklama", body, { optional: true, icon: "notes" }),
        chg ? AVF.field("Üyeye değişiklik notu", chg, { optional: true, icon: "spark", hint: "Üye planın üstünde “Bu güncellemede ne değişti?” başlığıyla 21 gün görür; bildirimde de yer alır." }) : null, ebox,
        h("div", { class: "row pl-actions" }, btn, h("button", { class: "btn ghost", type: "button", onclick: function () { if (dirty && !window.confirm(AVF.t("Kaydedilmemiş değişiklikler silinsin mi?"))) return; clearDraft(); close(); } }, "Vazgeç"))));
      build(); box.scrollIntoView({ block: "start", behavior: "smooth" }); setTimeout(function () { title.focus({ preventScroll: true }); }, 250);
    }
    load();
  }

  // ---------- üyenin paylaştığı gelişim grafiği ----------
  function nf(n, u) { return n == null ? "—" : String(Math.round(n * 10) / 10).replace(".", ",") + (u ? " " + u : ""); }
  function trendView(box, m) {
    api("GET", "/clients/" + m.id + "/journal").then(function (d) {
      if (!d.shared) return AVF.mount(box, AVF.state("lock", "Üye ölçülerini paylaşmıyor", "Üye, panelindeki Gelişim Günlüğüm bölümünden “Ölçülerimi uzmanımla paylaş” seçeneğini açtığında kilo ve bel grafiği burada görünür. Fotoğraflar ve notlar paylaşılmaz."));
      var metric = "weight";
      var tabs = h("div", { class: "fseg", role: "group", "aria-label": "Ölçü" }), out = h("div");
      function series(k) { return d.entries.filter(function (e) { return e[k] != null; }).map(function (e) { return { date: e.date, v: e[k] }; }); }
      function stat(label, val, sub) { return h("div", { class: "tr-st" }, h("small", { text: label }), h("b", { "data-notr": "", text: val }), sub ? h("span", { "data-notr": "", text: sub }) : null); }
      function paint() {
        AVF.mount(tabs, [["weight", "Kilo"], ["waist", "Bel"]].map(function (k) { return h("button", { type: "button", class: metric === k[0] ? "on" : "", "data-m": k[0], "aria-pressed": metric === k[0] ? "true" : "false", onclick: function () { metric = k[0]; paint(); } }, k[1]); }));
        var pts = series(metric), unit = metric === "weight" ? "kg" : "cm";
        if (!pts.length) return AVF.mount(out, AVF.state("chart", "Henüz kayıt yok", metric === "weight" ? "Üye henüz kilo kaydı girmedi." : "Üye henüz bel ölçüsü girmedi."));
        var first = pts[0], last = pts[pts.length - 1], cut = new Date(Date.parse(last.date) - 30 * 864e5).toISOString().slice(0, 10);
        var base30 = pts.filter(function (p) { return p.date >= cut; })[0], d30 = base30 && base30 !== last ? last.v - base30.v : null, tot = pts.length > 1 ? last.v - first.v : null;
        function sign(x) { return x == null ? "—" : (x > 0 ? "+" : "") + nf(x, unit); }
        AVF.mount(out, h("div", { class: "tr-stats" }, stat("Son kayıt", nf(last.v, unit), AVF.fmtDate(last.date)), stat("Son 30 gün", sign(d30), null), stat("İlk kayıttan beri", sign(tot), AVF.fmtDate(first.date)), stat("Kayıt", String(pts.length), null)),
          AVF.journalChart ? AVF.journalChart(pts, unit) : null,
          h("p", { class: "hint", text: "Kalın çizgi 7 günlük ortalamadır. Üye paylaşımı kapatırsa bu grafik hemen gizlenir." }));
      }
      AVF.mount(box, h("p", { class: "hint", "data-notr": "", text: AVF.t("Paylaşım tarihi") + ": " + AVF.fmtDate(d.since) }), tabs, out); paint();
    }, function (e) { AVF.mount(box, AVF.state("alert", "Yüklenemedi", AVF.errText(e))); });
  }

  // ---------- v29: canlı geri sayım (sipariş teslimi 24 saat, destek yanıtı 8 saat) ----------
  // Tüm sayaçlar tek bir saniyelik zamanlayıcıyla güncellenir; sayfadan kalkan sayaçlar kendiliğinden düşer.
  var clocks = [], clockT = null;
  function two(n) { return String(n).padStart(2, "0"); }
  function paintClock(k) {
    var ms = k.due - Date.now(), late = ms < 0, a = Math.abs(ms), hh = Math.floor(a / 36e5), mm = Math.floor(a % 36e5 / 6e4), ss = Math.floor(a % 6e4 / 1e3);
    var txt = (hh >= 48 ? Math.floor(hh / 24) + AVF.t(" gün ") + two(hh % 24) : two(hh)) + ":" + two(mm) + ":" + two(ss);
    k.t.textContent = txt; k.s.textContent = AVF.t(late ? "gecikti" : "kaldı");
    var frac = Math.max(0, Math.min(1, ms / k.span));
    k.bar.style.width = (late ? 100 : Math.round((1 - frac) * 100)) + "%";
    var cls = "cd " + (late ? "late" : frac < 0.25 ? "soon" : "ok") + (k.sm ? " sm" : "");
    if (k.el.className !== cls) k.el.className = cls;
  }
  function countdown(dueIso, totalH, sm) {
    var t = h("b", { class: "cd-t", "data-notr": "" }), s0 = h("small", { class: "cd-s" }), bar = h("i"), el = h("span", { class: "cd", role: "timer", "aria-live": "off", title: AVF.fmtFull ? AVF.fmtFull(dueIso) : AVF.fmtDateTime(dueIso) },
      AVF.icon("clock"), h("span", { class: "cd-v" }, t, s0), h("span", { class: "cd-bar", "aria-hidden": "true" }, bar));
    var k = { el: el, t: t, s: s0, bar: bar, due: Date.parse(dueIso), span: totalH * 36e5, sm: !!sm };
    paintClock(k); clocks.push(k);
    if (!clockT) clockT = setInterval(function () { clocks = clocks.filter(function (x) { return x.el.isConnected; }); clocks.forEach(paintClock); if (!clocks.length) { clearInterval(clockT); clockT = null; } }, 1000);
    return el;
  }

  // ---------- teslim bekleyen planlar (ödenmiş, "Teslim edildi" işaretlenmemiş) ----------
  function dueLeft(iso) {
    var ms = Date.parse(iso) - Date.now(), hrs = Math.round(Math.abs(ms) / 36e5);
    var span = hrs < 1 ? "1 saatten az" : hrs < 48 ? hrs + " saat" : Math.round(hrs / 24) + " gün";
    return ms < 0 ? { cls: "late", text: span + " gecikti" } : { cls: ms < 6 * 36e5 ? "soon" : "", text: span + " kaldı" };
  }
  function duePanel() {
    var box = h("section", { class: "card due", hidden: "" });
    api("GET", "/due-plans").then(function (rows) {
      if (!rows.length) return;
      var late = rows.filter(function (r) { return Date.parse(r.plans_due_at) < Date.now(); }).length;
      box.removeAttribute("hidden");
      AVF.mount(box, h("div", { class: "due-h" }, h("span", { class: "tile" }, AVF.icon("clock")), h("div", null, h("h3", { text: "Teslim bekleyen planlar" }),
        h("p", { class: "hint", text: rows.length + " sipariş" + (late ? " · " + late + " gecikmiş" : "") + " · Planları yayınlayıp siparişi “Teslim edildi” olarak işaretleyin." }))),
        h("div", { class: "due-l" }, rows.map(function (r) {
          var t = dueLeft(r.plans_due_at), st = DST[r.delivery_status] || DST.waiting;
          return h("button", { type: "button", class: "due-i " + t.cls, disabled: r.member_id ? null : "", onclick: function () { openMember(r.member_id); } },
            h("span", { class: "due-m" }, h("b", { "data-notr": "", text: r.member_name || "Silinmiş üye" }), h("small", { "data-notr": "", text: [r.order_number, pkgText(r), st[0], "Yayınlanan plan: " + r.plans_published].join(" · ") })),
            h("span", { class: "due-t" }, countdown(r.plans_due_at, 24, true), h("small", { text: AVF.fmtDateTime(r.plans_due_at) })));
        })));
    }, function () {});
    return box;
  }
  // v41: dikkat gereken üyeler — haftalık kontrol aksayan, antrenman kaydı düşen, planı biten / bitmek üzere olan üyeler
  var ATT = { checkin: ["clipboard", "Kontrol"], training: ["dumb", "Antrenman"], plan: ["notes", "Plan"], period: ["calendar", "Dönem"] }, attOpen = false;
  function EN() { return AVF.lang === "en"; }
  function flagText(f) {
    var n = f.n, e = EN();
    switch (f.c) {
      case "ck_never": return e ? "Has never sent a weekly check-in" : "Hiç haftalık kontrol göndermedi";
      case "ck_weeks": return e ? "Last weekly check-in " + n + " weeks ago" : "Son haftalık kontrol " + n + " hafta önce";
      case "wl_days": return e ? "No workout logged for " + n + " days" : n + " gündür antrenman kaydı yok";
      case "wl_drop": return e ? "Fewer workout logs: " + n + " days in the last 14 (previous 14: " + f.m + ")" : "Antrenman kaydı azaldı: son 14 günde " + n + " gün (önceki 14 günde " + f.m + ")";
      case "plan_over": return e ? "Plans expired " + n + " days ago" : "Planların süresi " + n + " gün önce doldu";
      case "plan_soon": return n === 0 ? (e ? "Plans expire today" : "Planların süresi bugün doluyor") : e ? "Plans expire in " + n + " days" : "Planların süresi " + n + " gün içinde doluyor";
      case "period_soon": return n === 0 ? (e ? "Coaching period ends today" : "Koçluk dönemi bugün bitiyor") : e ? "Coaching period ends in " + n + " days" : "Koçluk dönemi " + n + " gün içinde bitiyor";
    }
    return "";
  }
  function tlNum(v, d) { return Number(v).toLocaleString(EN() ? "en-US" : "tr-TR", { maximumFractionDigits: d == null ? 1 : d }); }
  // zaman çizelgesi olayının başlığı ve ayrıntısı (sunucu dilden bağımsız veri döner)
  function tlText(e) {
    var d = e.d || {}, en = EN(), K = AVF.KIND[d.kind] ? AVF.t(AVF.KIND[d.kind].label) : d.kind;
    switch (e.k) {
      case "checkin": return [en ? "Sent a weekly check-in" : "Haftalık kontrol gönderdi", [d.w != null ? tlNum(d.w) + " kg" : null,
        (en ? "nutrition adherence " : "beslenme uyumu ") + d.an + "/5", (en ? "training adherence " : "antrenman uyumu ") + d.at + "/5", (en ? "energy " : "enerji ") + d.en + "/5", (en ? "sleep " : "uyku ") + tlNum(d.sl) + (en ? " h" : " sa")].filter(Boolean).join(" · ")];
      case "reply": return [en ? "Weekly check-in answered" : "Haftalık kontrole yanıt verildi", ""];
      case "body": return [en ? "Measurement" : "Ölçü kaydı", [d.w != null ? tlNum(d.w) + " kg" + (d.diff ? " (" + (d.diff > 0 ? "+" : "−") + tlNum(Math.abs(d.diff)) + ")" : "") : null, d.waist != null ? (en ? "waist " : "bel ") + tlNum(d.waist) + " cm" : null].filter(Boolean).join(" · ")];
      case "training": return [en ? "First workout log" : "İlk antrenman kaydı", (d.ex || []).join(", ")];
      case "pr": return [(en ? "Personal record: " : "Kişisel rekor: ") + d.ex, d.m === "reps" ? d.v + (en ? " reps (previous " : " tekrar (önceki ") + d.prev + ")"
        : (d.m === "e1rm" ? (en ? "estimated 1RM " : "tahmini 1TM ") : "") + tlNum(d.v, d.m === "e1rm" ? 1 : 2) + " kg (" + (en ? "previous " : "önceki ") + tlNum(d.prev, d.m === "e1rm" ? 1 : 2) + ")"];
      case "plan": return d.act === "upd" ? [en ? K + " plan updated" : K + " planı güncellendi", d.note || ""] : [en ? K + " plan published" : K + " planı yayınlandı", d.title || ""];
      case "order": return [en ? "Package paid" : "Paket ödendi", (PKG[d.pkg] ? AVF.t(PKG[d.pkg]) : d.pkg) + " · " + d.weeks + (en ? " weeks" : " hafta")];
    }
    return ["", ""];
  }
  function attentionPanel() {
    var box = h("section", { class: "card att", hidden: "" });
    api("GET", "/attention").then(function (rows) {
      if (!rows.length) return;
      box.removeAttribute("hidden");
      var hi = rows.filter(function (r) { return r.flags.some(function (f) { return f.sev >= 3; }); }).length, LIM = 6;
      function paint() {
        AVF.mount(box, h("div", { class: "due-h" }, h("span", { class: "tile" }, AVF.icon("alert")), h("div", null, h("h3", { text: "Dikkat gereken üyeler" }),
          h("p", { class: "hint", "data-notr": "", text: AVF.t("Üye") + ": " + rows.length + (hi ? " · " + AVF.t("acil") + ": " + hi : "") + " · " + AVF.t(me.role === "admin" ? "Haftalık kontrol, antrenman kaydı ve plan süresine göre" : "Antrenman kaydı ve plan süresine göre") }))),
          h("div", { class: "due-l" }, (attOpen ? rows : rows.slice(0, LIM)).map(function (r) {
            var top = r.flags.reduce(function (a, f) { return Math.max(a, f.sev); }, 0);
            return h("button", { type: "button", class: "att-i s" + top, onclick: function () { openMember(r.id, "zaman"); } },
              h("span", { class: "due-m" }, h("b", { "data-notr": "", text: r.full_name }), h("small", { "data-notr": "", text: r.user_code })),
              h("span", { class: "att-f" }, r.flags.map(function (f) { return h("span", { class: "att-c s" + f.sev, title: ATT[f.k] ? AVF.t(ATT[f.k][1]) : "" }, AVF.icon(ATT[f.k] ? ATT[f.k][0] : "alert"), h("span", { "data-notr": "", text: flagText(f) })); })));
          })), rows.length > LIM ? h("button", { class: "btn ghost sm", type: "button", style: "margin-top:10px", onclick: function () { attOpen = !attOpen; paint(); } }, h("span", { text: attOpen ? "Daha az göster" : AVF.t("Tümünü göster") + " (" + rows.length + ")" })) : null);
      }
      paint();
    }, function () {});
    return box;
  }
  // v41: üye zaman çizelgesi — kilo (paylaşıldıysa), haftalık kontroller, rekorlar ve plan değişiklikleri tarih sırasıyla
  var TL = { checkin: ["clipboard", "Kontrol"], reply: ["msg", "Yanıt"], body: ["scale", "Ölçü"], training: ["dumb", "Antrenman"], pr: ["trophy", "Rekor"], plan: ["notes", "Plan"], order: ["card", "Paket"] };
  function timelinePane(box, memberId) {
    var flt = "", data = null;
    AVF.mount(box, AVF.skeleton(3));
    api("GET", "/clients/" + memberId + "/timeline").then(function (ev) { data = ev; paint(); }, function (e) { err(box, e); });
    function paint() {
      var kinds = Object.keys(TL).filter(function (k) { return data.some(function (e) { return e.k === k; }); });
      var rows = data.filter(function (e) { return !flt || e.k === flt || (flt === "checkin" && e.k === "reply"); }), groups = [], last = null;
      rows.forEach(function (e) { var mo = e.at.slice(0, 7); if (mo !== last) { groups.push({ mo: mo, ev: [] }); last = mo; } groups[groups.length - 1].ev.push(e); });
      AVF.mount(box, h("p", { class: "hint", text: "Son 180 gün. Kilo ve bel kayıtları yalnız üye Gelişim Günlüğü'nü koçuyla paylaştıysa görünür. Her görüntüleme denetim kaydına yazılır." }), me.role === "admin" ? null : h("p", { class: "hint", text: "Haftalık kontrol formları yalnız yönetici panelinde görünür." }),
        data.length ? h("div", { class: "ftabs", role: "group", "aria-label": AVF.t("Olay türü") }, [["", "list", "Tümü"]].concat(kinds.filter(function (k) { return k !== "reply"; }).map(function (k) { return [k, TL[k][0], TL[k][1]]; })).map(function (t) {
          return h("button", { type: "button", class: "ftab" + (flt === t[0] ? " on" : ""), "aria-pressed": String(flt === t[0]), onclick: function () { flt = t[0]; paint(); } }, AVF.icon(t[1]), h("span", { text: t[2] }));
        })) : null,
        rows.length ? groups.map(function (g) {
          var d = new Date(g.mo + "-15T12:00:00Z");
          return h("section", { class: "tl-g" }, h("h4", { "data-notr": "", text: d.toLocaleDateString(AVF.lang === "en" ? "en-GB" : "tr-TR", { month: "long", year: "numeric", timeZone: "UTC" }) }),
            h("ol", { class: "tl" }, g.ev.map(function (e) {
              var t = TL[e.k] || ["calendar", ""], tx = tlText(e);
              return h("li", { class: "tl-i k-" + e.k }, h("span", { class: "tl-d", "aria-hidden": "true" }, AVF.icon(t[0])),
                h("div", { class: "tl-c" }, h("div", { class: "tl-t" }, h("b", { "data-notr": "", text: tx[0] }), h("time", { datetime: e.at, "data-notr": "", text: AVF.fmtDate(e.at + "T12:00:00Z") })), tx[1] ? h("p", { "data-notr": "", text: tx[1] }) : null));
            })));
        }) : AVF.state("calendar", "Kayıt yok", "Bu üye için son 180 günde zaman çizelgesine girecek bir olay yok."));
    }
  }
  function openMember(id, tabName) {
    if (!id) return;
    if (tabName && me.role === "admin") { tab = "uyeler"; sel = null; hub = id; hubTab = tabName; render(); window.scrollTo(0, 0); return; }
    api("GET", "/clients" + (me.role === "admin" ? "?id=" + encodeURIComponent(id) : "")).then(function (rows) {
      var r = rows.filter(function (x) { return x.id === id; })[0];
      if (!r) return AVF.toast("Üye bulunamadı.", "err");
      tab = "uyeler"; sel = r; memberOpenTl = tabName === "zaman"; render(); window.scrollTo(0, 0);
    }, function (e) { AVF.toast(AVF.errText(e), "err"); });
  }

  // Yönetici: üyenin erişim izinleri + uzman ataması
  function adminTools(box, m) {
    var access = (m.access || []).slice();
    var chks = KINDS.map(function (k) { var i = h("input", { type: "checkbox", checked: access.indexOf(k) >= 0, "data-k": k }); return h("label", { class: "check", style: "margin:4px 0" }, i, AVF.KIND[k].label); });
    var eb = h("div"), sb = h("button", { class: "btn sm", type: "button", onclick: function () {
      var kinds = chks.map(function (l) { return l.firstChild; }).filter(function (i) { return i.checked; }).map(function (i) { return i.getAttribute("data-k"); });
      api("PUT", "/members/" + m.id + "/access", { kinds: kinds }).then(function () { m.access = kinds; AVF.toast("Erişim izinleri kaydedildi."); }, function (e) { err(eb, e); });
    } }, "Erişimi kaydet");
    // Uzman seçimi: önce "Siz" (yönetici de koçluk yapar), ardından varsa diğer uzmanlar.
    var coachSel = h("select", { class: "inp", id: "cs", "aria-label": "Uzman" }, h("option", { value: me.id, text: AVF.t("Siz") + " — " + me.name }));
    api("GET", "/users?role=coach").then(function (rows) { rows.forEach(function (r) { if (r.id !== me.id) coachSel.appendChild(h("option", { value: r.id, "data-notr": "", text: r.full_name + " (" + r.user_code + ")" })); }); });
    var current = (m.coaches || []).map(function (c) { return c.coachName; }).join(" · ") || "Atanmış uzman yok";
    AVF.mount(box, h("div", { class: "card", style: "padding:18px;margin-bottom:14px" }, h("h3", { style: "margin-bottom:8px", text: "Yönetim" }),
      h("p", { class: "hint", text: "Üyenin panelinde hangi plan bölümlerinin görüneceğini siz belirlersiniz." }), h("div", null, chks), h("div", { class: "row", style: "margin:8px 0 16px" }, sb), eb,
      h("p", { class: "hint", text: "Uzman ataması: " + current }), h("div", { class: "row" }, h("div", { style: "flex:1;min-width:180px" }, coachSel),
        h("button", { class: "btn sm", type: "button", onclick: function () {
          api("PUT", "/assignments", { coachId: coachSel.value, memberId: m.id }).then(function () { AVF.toast("Atama kaydedildi."); clientsRefresh(); }, function (e) { err(eb, e); });
        } }, "Ata"))));
    function clientsRefresh() { api("GET", "/clients").then(function (rows) { var r = rows.filter(function (x) { return x.id === m.id; })[0]; if (r) { sel = r; render(); } }); }
  }


  // Üyenin paketi ve (varsa) üyenin kendi girdiği kişisel bilgiler. Bilgiler üyenin açık rızasıyla paylaşılır; kullanıcı içeriği çevrilmez.
  function memberInfo(box, m) {
    var rows = [];
    if (m.package) rows.push(h("p", null, h("b", { text: "Paket: " }), pkgText(m.package), " · Ödeme: " + AVF.fmtDate(m.package.paid_at) + " · Planların teslim tarihi: " + AVF.fmtDate(m.package.plans_due_at) + " · " + (m.package.pharmacology ? "Farmakoloji desteği var" : "Farmakoloji desteği yok")));
    else rows.push(h("p", { class: "hint", text: "Bu üyenin ödenmiş paketi yok." }));
    var pf = h("div", { class: "card", style: "padding:18px;margin-bottom:14px" }, h("h3", { style: "margin-bottom:8px", text: "Paket ve kişisel bilgiler" }), rows, h("div", { class: "pinfo" }, AVF.skeleton(1)));
    AVF.mount(box, pf);
    var slot = pf.querySelector(".pinfo");
    api("GET", "/clients/" + m.id + "/profile").then(function (P) {
      if (!P) return AVF.mount(slot, h("p", { class: "hint", text: "Üye henüz kişisel bilgi paylaşmadı (isteğe bağlıdır)." }));
      var age = P.birth_date ? (function (d) { var n = new Date(), a = n.getFullYear() - d[0]; if (n.getMonth() + 1 < d[1] || (n.getMonth() + 1 === d[1] && n.getDate() < d[2])) a--; return a; })(P.birth_date.split("-").map(Number)) : P.birth_year ? new Date().getFullYear() - P.birth_year : "";
      // v29: her bilgi simgesiyle (boy, kilo, kol çevresi …) — göz gezdirerek okunur
      var items = [["ruler", "Boy", P.height_cm, "cm"], ["scale", "Kilo", P.weight_kg, "kg"], ["m_arm", "Kol çevresi", P.arm_cm, "cm"], ["m_chest", "Omuz genişliği", P.shoulder_cm, "cm"], ["m_waist", "Bel çevresi", P.waist_cm, "cm"], ["ruler", "Boyun çevresi", P.neck_cm, "cm"],
        [P.gender === "female" ? "female" : P.gender === "male" ? "male" : "user", "Cinsiyet", P.gender === "female" ? AVF.t("Kadın") : P.gender === "male" ? AVF.t("Erkek") : P.gender === "unspecified" ? AVF.t("Belirtmek istemiyor") : "", ""],
        ["calendar", "Yaş", age, ""], ["drop", "Kan grubu", P.blood_type, ""], ["apple", "Günlük öğün", P.meals_per_day, ""], ["moon", "Oruç", P.fasting ? AVF.t("Tutuyor — en fazla 2 öğün (Sahur, İftar)") : "", ""], ["dumb", "Haftalık antrenman günü", P.training_days, ""],
        ["steps", "Günlük adım aralığı", String(P.steps_range || "").replace("-", "–"), ""], ["steps", "Günlük adım", P.daily_steps, ""], ["building", "Meslek", P.occupation, ""],
        ["clock", "Çalışma saati", AVF.workText ? AVF.workText(P.work_hours, P.work_schedule, P.work_note) : P.work_hours, ""]].filter(function (x) { return x[2] !== null && x[2] !== undefined && x[2] !== ""; });
      AVF.mount(slot, h("div", { class: "pinf-g" }, items.map(function (x) { return h("div", { class: "pinf" + (x[1] === "Çalışma saati" || x[1] === "Meslek" ? " wide" : "") }, h("span", { class: "tile sm" }, AVF.icon(x[0])), h("span", { class: "pinf-t" }, h("small", { text: x[1] }), h("b", { "data-notr": "", text: String(x[2]) + (x[3] ? " " + x[3] : "") }))); })),
        P.goal ? h("p", null, h("b", { text: "Hedef: " }), h("span", { "data-notr": "", text: AVF.goalText ? AVF.goalText(P.goal) : P.goal })) : null,
        P.health_notes ? h("p", null, h("b", { text: "Sağlık / sakatlık notları: " }), h("span", { "data-notr": "", text: P.health_notes })) : null,
        h("div", { class: "pfiles" }),
        h("p", { class: "hint", text: "Bu bilgiler üyenin açık rızasıyla paylaşılmıştır; yalnızca program hazırlama amacıyla kullanın." }));
      var fs = slot.querySelector(".pfiles");
      api("GET", "/clients/" + m.id + "/files").then(function (list) {
        var docs = list.filter(function (x) { return x.scope === "profile"; }), body = list.filter(function (x) { return x.scope === "body"; }), blood = list.filter(function (x) { return x.scope === "blood"; });
        AVF.mount(fs, body.length ? [h("p", null, h("b", { text: "Vücut formu:" })), AVF.bodyForm({ files: body, readOnly: true, base: "/api/admin/attachments/" })] : null,
          blood.length ? [h("p", null, h("b", { text: "Kan tahlili:" })), AVF.fileBox({ scope: "blood", files: blood, readOnly: true, max: 2, base: "/api/admin/attachments/" })] : null,
          docs.length ? [h("p", null, h("b", { text: "Sağlık / sakatlık dosyaları:" })), AVF.fileBox({ files: docs, readOnly: true, max: 4, base: "/api/admin/attachments/" })] : null);
      }, function () { /* sessiz */ });
    }, function () { AVF.mount(slot, h("p", { class: "hint", text: "Kişisel bilgiler yüklenemedi." })); });
  }

  // ---------- yönetici: ÜYELER (arama, filtre, yönetim) ----------
  var STATE = { active: ["Aktif", "chip", "check"], blocked: ["Engelli", "chip warn", "lock"], banned: ["Süreli yasaklı", "chip warn", "clock"], locked: ["Kilitli", "chip mute", "lock"] };
  var ROLES = { user: "Üye", coach: "Uzman", admin: "Yönetici" };
  var forumLevels = null;
  function membersAdminView(c) {
    var list = h("div"), count = h("span", { class: "hint" }), pager = h("nav", { class: "mpager", "aria-label": "Sayfalar" }), page = 1;
    var bar = filterBar([
      { key: "q", type: "search", label: "Ara", icon: "users", placeholder: "Ad soyad, kullanıcı adı, e-posta, üye kodu" },
      { key: "segment", type: "select", label: "Kapsam", icon: "notes", options: [["", "Tüm üyeler"], ["coaching", "Koçluk üyeleri"], ["forum", "Forum üyeleri"]] },
      { key: "state", type: "select", label: "Hesap durumu", icon: "shield", options: [["", "Tümü"], ["active", "Aktif"], ["blocked", "Engelli"], ["banned", "Süreli yasaklı"], ["locked", "Kilitli"]] },
      { key: "forumBan", type: "select", label: "Forum durumu", icon: "lock", options: [["", "Tümü"], ["any", "Uzaklaştırılmış"], ["temp", "Süreli uzaklaştırma"], ["permanent", "Kalıcı uzaklaştırma"]] },
      { key: "verified", type: "select", label: "Doğrulama", icon: "mail", options: [["", "Tümü"], ["yes", "Doğrulanmış"], ["no", "Doğrulanmamış"]] },
      { key: "totp", type: "select", label: "Google Auth", icon: "key", options: [["", "Tümü"], ["on", "Açık"], ["off", "Kapalı"]] },
      { key: "role", type: "select", label: "Yetki", icon: "cog", options: [["", "Tümü"], ["user", "Üye"], ["coach", "Uzman"], ["admin", "Yönetici"]] },
      { key: "sort", type: "select", label: "Sırala", icon: "list", options: [["new", "En yeni kayıt"], ["old", "En eski kayıt"], ["name", "Ada göre"], ["seen", "Forumda son görülen"], ["posts", "En çok forum içeriği"], ["reports", "En çok şikâyet"]] }], function () { page = 1; load(); });
    AVF.mount(c, duePanel(), attentionPanel(), h("div", { class: "row between", style: "margin-bottom:12px" }, h("h2", { class: "ptitle", style: "margin:0" }, AVF.icon("users"), " Üyeler"), count),
      h("p", { class: "hint", style: "margin:-4px 0 12px", text: "Tüm hesaplar tek listede. Bir üyeye tıklayınca hesap ve güvenlik, koçluk (paket, verilen hizmet, planlar) ve forum etkinliği aynı sayfada açılır." }), bar, list, pager);
    if (!forumLevels) api("GET", "/forum/levels").then(function (l) { forumLevels = l; }, function () {});
    function load() {
      var v = bar.values; AVF.mount(list, AVF.skeleton(3)); AVF.mount(pager, null);
      var o = Object.assign({}, v, { paged: "1", page: String(page) });
      var qs = Object.keys(o).filter(function (k) { return o[k]; }).map(function (k) { return k + "=" + encodeURIComponent(o[k]); }).join("&");
      api("GET", "/members?" + qs).then(function (r) {
        page = r.page; count.textContent = AVF.lang === "en" ? r.total + (r.total === 1 ? " member" : " members") + (r.pages > 1 ? " · page " + r.page + " / " + r.pages : "") : r.total + " üye" + (r.pages > 1 ? " · sayfa " + r.page + " / " + r.pages : "");
        if (!r.rows.length) return AVF.mount(list, AVF.state("users", "Sonuç yok", "Filtrelere uyan üye bulunamadı."));
        AVF.mount(list, h("div", { class: "card tbl-w" }, h("table", { class: "t stackm mtab mall" },
          h("thead", null, h("tr", null, ["Üye", "Kayıt", "Güvenlik", "Koçluk", "Forum", "Durum", ""].map(function (x) { return h("th", { text: x }); }))),
          h("tbody", null, r.rows.map(memberRow)))));
        paintPager(r);
      }, function (e) { err(list, e); });
    }
    function paintPager(r) {
      if (r.pages < 2) return AVF.mount(pager, null);
      function pb(n, label, dis, cur) { return h("button", { type: "button", class: "pg-b" + (cur ? " on" : ""), disabled: dis ? "" : null, "aria-current": cur ? "page" : null, "aria-label": label ? AVF.t(label) : AVF.t("Sayfa") + " " + n, onclick: function () { page = n; load(); window.scrollTo({ top: list.getBoundingClientRect().top + window.scrollY - 90, behavior: "smooth" }); } }, label ? AVF.icon(label === "Önceki sayfa" ? "back" : "arrow") : String(n)); }
      var nums = [], from = Math.max(1, r.page - 2), to = Math.min(r.pages, from + 4); from = Math.max(1, to - 4);
      if (from > 1) nums.push(pb(1), from > 2 ? h("span", { class: "pg-gap", text: "…" }) : null);
      for (var i = from; i <= to; i++) nums.push(pb(i, null, false, i === r.page));
      if (to < r.pages) nums.push(to < r.pages - 1 ? h("span", { class: "pg-gap", text: "…" }) : null, pb(r.pages));
      AVF.mount(pager, pb(r.page - 1, "Önceki sayfa", r.page <= 1), nums, pb(r.page + 1, "Sonraki sayfa", r.page >= r.pages));
    }
    function memberRow(m) {
      var st = STATE[m.state] || STATE.active;
      function open() { hub = m.id; hubTab = "hesap"; render(); window.scrollTo(0, 0); }
      return h("tr", { class: "rowlink", tabindex: "0", onclick: function (e) { if (!e.target.closest("button")) open(); }, onkeydown: function (e) { if (e.key === "Enter" && e.target === e.currentTarget) open(); } },
        h("td", { "data-l": "Üye" }, h("b", { "data-notr": "", text: m.full_name }), h("small", { class: "sub", "data-notr": "", text: "@" + m.username + " · " + m.user_code }), h("small", { class: "sub em1", "data-notr": "", text: m.email }),
          m.role !== "user" ? h("span", { class: "chip lime", text: ROLES[m.role] }) : m.forum_role === "moderator" ? h("span", { class: "chip lime", text: "Moderatör" }) : null),
        h("td", { "data-l": "Kayıt" }, h("span", { class: "nw", text: AVF.fmtDate(m.created_at) }), h("small", { class: "sub", text: AVF.fmtTime(m.created_at) })),
        h("td", { "data-l": "Güvenlik" }, yesNo(m.verified, "E-posta doğrulandı", "E-posta doğrulanmadı"), h("br"), yesNo(m.totp_enabled, "Google Auth açık", "Google Auth kapalı")),
        h("td", { "data-l": "Koçluk" }, coachCell(m)),
        h("td", { "data-l": "Forum" }, m.forum_joined ? [h("span", { class: "lvl" }, AVF.icon("award"), h("span", { text: m.forumLevel.name })),
          h("span", { class: "fstats" }, h("span", { title: AVF.t("Konu") }, AVF.icon("file"), String(m.topics)), h("span", { title: AVF.t("Mesaj") }, AVF.icon("chat"), String(m.posts)), m.reports_received ? h("span", { title: AVF.t("Alınan şikâyet") }, AVF.icon("flag"), String(m.reports_received)) : null),
          m.forum_ban ? fbanChip(m) : null] : h("span", { class: "sub", text: "Foruma katılmadı" })),
        h("td", { "data-l": "Durum" }, h("span", { class: st[1] }, AVF.icon(st[2]), st[0]), m.state === "banned" && m.locked_until ? h("small", { class: "sub", text: "Bitiş: " + AVF.fmtDateTime(m.locked_until) }) : null, unbanBtn(m, load)),
        h("td", { class: "mact" }, h("button", { class: "btn sm", type: "button", onclick: open }, AVF.icon("id", "bico"), "Ayrıntı")));
    }
    load();
  }
  var GSRC = { free: ["Ücretsiz", "spark"], guest: ["Misafir", "users"], external: ["Harici ödeme", "card"] };
  function coachCell(m) {
    if (m.role !== "user") return h("span", { class: "sub", text: "—" });
    var out = [];
    if (m.package) out.push(h("span", { class: "chip lime" }, AVF.icon("tag"), h("span", { text: PKG[m.package.package_key] || m.package.package_key })));
    if (m.grant_active) { var g = GSRC[m.grant_active.source] || GSRC.free; out.push(h("span", { class: "chip" }, AVF.icon(g[1]), h("span", { text: g[0] })), h("small", { class: "sub", text: AVF.t("Bitiş") + ": " + AVF.fmtDate(m.grant_active.ends_at) })); }
    if (!out.length) out.push(m.coaching ? h("span", { class: "chip" }, AVF.icon("notes"), h("span", { text: "Koçluk üyesi" })) : h("span", { class: "sub", text: "Koçluk yok" }));
    return out;
  }

  // ---------- v29: ÜYE AYRINTISI — hesap ve güvenlik, koçluk, forum tek sayfada ----------
  var HUB_TABS = [["hesap", "shield", "Hesap ve güvenlik"], ["kocluk", "notes", "Koçluk"], ["zaman", "calendar", "Zaman çizelgesi"], ["forum", "msg", "Forum"]];
  function memberHub(c, id) {
    var back = h("button", { class: "btn ghost sm", type: "button", onclick: function () { hub = null; render(); } }, AVF.icon("back", "bico"), "Üyelere dön");
    AVF.mount(c, back, AVF.skeleton(3));
    function reload() { memberHub(c, id); }
    api("GET", "/members/" + id + "/overview").then(function (d) {
      var m = d.member, S = d.security, st = STATE[m.state] || STATE.active, last = S.logins[0];
      var head = h("section", { class: "card hub-h" }, h("span", { class: "hub-av" }, AVF.icon("user")),
        h("div", { class: "hub-id" }, h("h2", { "data-notr": "", text: m.full_name }), h("p", null, h("span", { "data-notr": "", text: "@" + m.username + " · " + m.user_code }),
          h("span", { class: "chip lime", text: ROLES[m.role] }), h("span", { class: st[1] }, AVF.icon(st[2]), st[0]), m.forum_ban ? fbanChip(m) : null)),
        h("div", { class: "hub-tiles" },
          tile("calendar", "Kayıt", AVF.fmtDate(m.created_at)), tile("out", "Son giriş", last ? AVF.fmtDateTime(last.at) : "—"),
          tile("key", "Google Auth", S.totpEnabled ? "Açık" : "Kapalı", S.totpEnabled ? "ok" : "no"), tile("notes", "Koçluk", coachState(m, d), m.coaching ? "ok" : ""),
          tile("award", "Forum", m.forum_joined ? m.forumLevel.name : "Katılmadı")));
      var tabsEl = h("div", { class: "ftabs hub-tabs", role: "tablist", "aria-label": "Üye ayrıntısı bölümleri" }), body = h("div", { class: "hub-b" });
      function paintTabs() {
        AVF.mount(tabsEl, HUB_TABS.map(function (t) {
          var on = t[0] === hubTab;
          return h("button", { type: "button", role: "tab", class: "ftab" + (on ? " on" : ""), "aria-selected": String(on), onclick: function () { hubTab = t[0]; paintTabs(); show(); } }, AVF.icon(t[1]), h("span", { text: t[2] }));
        }));
      }
      function show() {
        if (hubTab === "kocluk") return coachingPane(body, m, d, reload);
        if (hubTab === "forum") return forumPane(body, m, d, reload);
        if (hubTab === "zaman") return m.role === "user" ? timelinePane(body, m.id) : AVF.mount(body, AVF.state("calendar", "Zaman çizelgesi yalnız üyeler içindir", ""));
        return accountPane(body, m, d, reload);
      }
      AVF.mount(c, back, head, tabsEl, body); paintTabs(); show();
    }, function (e) { AVF.mount(c, back, AVF.state("alert", "Üye yüklenemedi", AVF.errText(e), h("button", { class: "btn", type: "button", onclick: reload }, "Tekrar dene"))); });
  }
  function tile(icon, label, val, cls) { return h("div", { class: "hub-t" + (cls ? " " + cls : "") }, AVF.icon(icon), h("small", { text: label }), h("b", { text: val })); }
  function coachState(m, d) {
    if (m.role !== "user") return "—";
    if (m.grant_active) return (GSRC[m.grant_active.source] || GSRC.free)[0];
    if (m.package) return PKG[m.package.package_key] || "Paket";
    return d.coaching.access.length ? "Erişim var" : "Yok";
  }
  function accountPane(box, m, d, reload) {
    var S = d.security, cell = h("div");
    AVF.mount(box,
      h("div", { class: "hub-g" },
        h("section", { class: "card hub-s" }, h("h3", null, AVF.icon("id"), h("span", { text: "Hesap bilgileri" })), h("div", { class: "kv" },
          kv("id", "Ad Soyad", m.full_name), kv("user", "Kullanıcı adı", "@" + m.username), kv("mail", "E-posta", m.email), kv("tag", "Üye kodu", m.user_code),
          kv("calendar", "Kayıt", AVF.fmtFull ? AVF.fmtFull(m.created_at) : AVF.fmtDateTime(m.created_at)), kv("cog", "Yetki", AVF.t(ROLES[m.role])), kv("globe", "Dil", S.lang === "en" ? "English" : "Türkçe"))),
        h("section", { class: "card hub-s" }, h("h3", null, AVF.icon("shield"), h("span", { text: "Güvenlik ve doğrulama" })),
          h("ul", { class: "hub-sec" },
            h("li", { class: S.emailVerifiedAt ? "ok" : "no" }, AVF.icon(S.emailVerifiedAt ? "check" : "x"), h("span", null, h("b", { text: "E-posta doğrulaması" }), h("small", { text: S.emailVerifiedAt ? AVF.t("Doğrulandı") + " · " + AVF.fmtDateTime(S.emailVerifiedAt) : "Doğrulanmadı" }))),
            h("li", { class: S.totpEnabled ? "ok" : "no" }, AVF.icon(S.totpEnabled ? "check" : "x"), h("span", null, h("b", { text: "Google Authenticator (iki adımlı doğrulama)" }), h("small", { text: S.totpEnabled ? AVF.t("Açık") + " · " + AVF.t("kalan yedek kod") + ": " + S.backupCodesLeft : "Kapalı" }))),
            h("li", { class: S.failedLogins30d ? "warn" : "ok" }, AVF.icon(S.failedLogins30d ? "alert" : "check"), h("span", null, h("b", { text: "Başarısız giriş denemesi (son 30 gün)" }), h("small", { "data-notr": "", text: String(S.failedLogins30d) })))),
          h("h4", { class: "hub-sub", text: "Son girişler" }),
          S.logins.length ? h("ul", { class: "hub-log" }, S.logins.map(function (l) { return h("li", null, AVF.icon("out"), h("span", { "data-notr": "", text: AVF.fmtFull ? AVF.fmtFull(l.at) : AVF.fmtDateTime(l.at) }), h("small", { "data-notr": "", text: l.device + (l.ip ? " · " + l.ip : "") })); }))
            : h("p", { class: "hint", text: "Kayıtlı giriş yok." }))),
      h("h3", { class: "hub-sh", text: "Hesap işlemleri" }), cell);
    manage(cell, m, "account", reload);
  }
  // v32: üyenin antrenman kaydı (hareket başına son oturum ve tahmini 1TM değişimi) ve son haftalık kontrolleri
  function progressSec(m) {
    var wBox = h("div", null, AVF.skeleton(1)), cBox = h("div", null, AVF.skeleton(1)), pick = null;
    var sec = h("div", { class: "stack hub-prog" },   // v40: antrenman paneli tam genişlik
      h("section", { class: "card hub-s" }, h("h3", null, AVF.icon("dumb"), h("span", { text: "Antrenman kaydı" })), wBox),
      h("section", { class: "card hub-s" }, h("h3", null, AVF.icon("clipboard"), h("span", { text: "Haftalık kontroller" })), cBox));
    function fd(d) { var p = d.split("-"); return p[2] + "." + p[1] + "." + p[0]; }
    function st(sets) { return sets.map(function (x) { return String(x.w).replace(".", ",") + "×" + x.r; }).join(", "); }
    api("GET", "/clients/" + m.id + "/workouts").then(function (rows) {
      if (!rows.length) return AVF.mount(wBox, h("p", { class: "hint", text: "Üye henüz antrenman kaydı girmedi." }));
      AVF.mount(wBox, AVF.workoutPanel(rows, { readOnly: true }));
    }, function (e) { AVF.mount(wBox, h("p", { class: "hint", text: AVF.errText(e) })); });
    Promise.all([api("GET", "/checkins?status=open&member=" + m.id), api("GET", "/checkins?status=reviewed&member=" + m.id)]).then(function (x) {
      var rows = x[0].rows.concat(x[1].rows).sort(function (a, b) { return b.week_start.localeCompare(a.week_start); }).slice(0, 6);
      if (!rows.length) return AVF.mount(cBox, h("p", { class: "hint", text: "Üye henüz haftalık kontrol formu göndermedi." }));
      AVF.mount(cBox, h("ul", { class: "glist" }, rows.map(function (r) {
        return h("li", null, h("span", { class: "tile sm" }, AVF.icon(r.reviewed_at ? "check" : "clock")), h("div", { class: "gl-t" },
          h("b", null, h("span", { "data-notr": "", text: ckWeek(r.week_start) }), h("span", { class: r.reviewed_at ? "chip lime" : "chip mute", text: r.reviewed_at ? "İncelendi" : "İnceleme bekliyor" })),
          h("small", { "data-notr": "", text: [r.weight_kg != null ? ckNum(r.weight_kg) + " kg" : null, AVF.t("Beslenmeye uyum") + " " + r.adherence_nutrition + "/5", AVF.t("Antrenmana uyum") + " " + r.adherence_training + "/5", AVF.t("Enerji") + " " + r.energy + "/5"].filter(Boolean).join(" · ") })));
      })), h("div", { class: "row" }, h("button", { class: "btn ghost sm", type: "button", onclick: function () { tab = "kontroller"; hub = null; render(); } }, AVF.icon("clipboard", "bico"), h("span", { text: "Kontrol kuyruğuna git" }))));
    }, function (e) { AVF.mount(cBox, h("p", { class: "hint", text: AVF.errText(e) })); });
    return sec;
  }
  function coachingPane(box, m, d, reload) {
    if (m.role !== "user") return AVF.mount(box, AVF.state("notes", "Koçluk yalnız üye hesaplarında", "Bu hesap " + AVF.t(ROLES[m.role]).toLocaleLowerCase("tr") + " hesabıdır."));
    var C = d.coaching, eb = h("div"), act = C.grants.filter(function (g) { return g.active; });
    // hizmet ver
    var src = "free", srcSeg = h("div", { class: "fseg gsrc", role: "radiogroup", "aria-label": "Hizmet türü" });
    function paintSrc() { AVF.mount(srcSeg, Object.keys(GSRC).map(function (k) { return h("button", { type: "button", role: "radio", class: k === src ? "on" : "", "aria-checked": String(k === src), onclick: function () { src = k; paintSrc(); refBox.hidden = k !== "external"; } }, AVF.icon(GSRC[k][1]), h("span", { text: GSRC[k][0] })); })); }
    var kchk = KINDS.map(function (k) { return h("label", { class: "check kchk" }, h("input", { type: "checkbox", checked: ["nutrition", "training", "supplement", "notes"].indexOf(k) >= 0, "data-k": k }), AVF.icon(AVF.KIND[k].icon), h("span", { text: AVF.KIND[k].label })); });
    var weeks = h("select", { class: "inp", "aria-label": "Süre" }, [1, 2, 4, 8, 12, 16, 24, 52].map(function (w) { return h("option", { value: String(w), text: w + " hafta", selected: w === 4 }); }).concat([h("option", { value: "date", text: "Bitiş tarihi seç…" })]));
    var tmr = new Date(Date.now() + 864e5), minD = tmr.getFullYear() + "-" + String(tmr.getMonth() + 1).padStart(2, "0") + "-" + String(tmr.getDate()).padStart(2, "0");
    var endD = AVF.input("date", { min: minD, "aria-label": "Bitiş tarihi" }), endBox = h("div", { hidden: "" }, AVF.field("Bitiş tarihi", endD, { optional: true }));
    var endTxt = h("p", { class: "hint gend" });
    function paintEnd() { endBox.hidden = weeks.value !== "date"; var t = weeks.value === "date" ? (endD.value ? new Date(endD.value + "T23:59:59") : null) : new Date(Date.now() + Number(weeks.value) * 7 * 864e5); endTxt.textContent = t ? AVF.t("Hizmetin bitişi") + ": " + AVF.fmtDate(t.toISOString()) : ""; }
    weeks.addEventListener("change", paintEnd); endD.addEventListener("change", paintEnd);
    var note = AVF.input("text", { maxlength: "300", placeholder: "Not (isteğe bağlı; ör. kampanya, tanıdık, deneme)" }), ref = AVF.input("text", { maxlength: "80", placeholder: "Ödeme referansı / açıklaması (isteğe bağlı)" });
    var refBox = h("div", { hidden: "" }, AVF.field("Ödeme bilgisi", ref, { optional: true }));
    var gb = h("button", { class: "btn", type: "button", onclick: function () {
      AVF.mount(eb, null);
      var kinds = kchk.map(function (l) { return l.firstChild; }).filter(function (i) { return i.checked; }).map(function (i) { return i.getAttribute("data-k"); });
      if (!kinds.length) return err(eb, { data: { error: "En az bir plan bölümü seçin." } });
      if (weeks.value === "date" && !endD.value) return err(eb, { data: { error: "Bitiş tarihini seçin." } });
      var body = { source: src, kinds: kinds, note: note.value.trim() || undefined, paymentRef: src === "external" ? ref.value.trim() || undefined : undefined };
      if (weeks.value === "date") body.endsOn = endD.value; else body.weeks = Number(weeks.value);
      AVF.confirmDialog({ icon: "spark", title: "Koçluk hizmeti verilsin mi?", text: m.full_name + " · " + GSRC[src][0] + " · " + endTxt.textContent, confirm: "Hizmeti ver", cancel: "Vazgeç" }).then(function (y) {
        if (!y) return; AVF.busy(gb, true, "Kaydediliyor…");
        api("POST", "/members/" + m.id + "/coaching", body).then(function () { AVF.toast(AVF.t("Koçluk hizmeti verildi; üyeye bildirim gitti.")); reload(); }, function (e) { AVF.busy(gb, false); err(eb, e); });
      });
    } }, AVF.icon("spark", "bico"), "Koçluk hizmeti ver");
    paintSrc(); paintEnd();
    var grantSec = h("section", { class: "card hub-s" }, h("h3", null, AVF.icon("spark"), h("span", { text: "Koçluk hizmeti ver" })),
      h("p", { class: "hint", text: "Üye sistemden satın almamış olsa da hizmeti açabilirsiniz (ücretsiz, misafir ya da başka yoldan ödenmiş). Süre dolunca koçluk hizmeti (haftalık kontrol, koç yanıtları) kendiliğinden kapanır; üye planlarını görmeye devam eder. Erişimi hemen kaldırmak için hizmeti geri alın." }),
      h("p", { class: "fs-subh", text: "Hizmet türü" }), srcSeg, h("p", { class: "fs-subh", text: "Açılacak plan bölümleri" }), h("div", { class: "kgrid" }, kchk),
      h("div", { class: "row", style: "gap:12px;align-items:flex-end;flex-wrap:wrap" }, h("div", { style: "flex:1;min-width:180px" }, AVF.field("Süre", weeks, { optional: true })), h("div", { style: "flex:1;min-width:180px" }, endBox)), endTxt,
      refBox, AVF.field("Not", note, { optional: true }), eb, h("div", { class: "row" }, gb));
    // hizmet geçmişi
    var hist = h("section", { class: "card hub-s" }, h("h3", null, AVF.icon("list"), h("span", { text: "Verilen hizmetler" })),
      C.grants.length ? h("ul", { class: "glist" }, C.grants.map(function (g) {
        var s0 = GSRC[g.source] || GSRC.free, state = g.active ? ["Etkin", "chip lime"] : g.revoked_at ? ["Geri alındı", "chip mute"] : ["Süresi doldu", "chip mute"];
        return h("li", { class: g.active ? "on" : "" }, h("span", { class: "tile sm" }, AVF.icon(s0[1])),
          h("div", { class: "gl-t" }, h("b", null, h("span", { text: s0[0] }), h("span", { class: state[1], text: state[0] })),
            h("small", { "data-notr": "", text: AVF.fmtDate(g.starts_at) + " → " + AVF.fmtDate(g.ends_at) + " · " + g.kinds.map(function (k) { return AVF.t(AVF.KIND[k] ? AVF.KIND[k].label : k); }).join(", ") }),
            g.note || g.payment_ref ? h("small", { "data-notr": "", text: [g.note, g.payment_ref].filter(Boolean).join(" · ") }) : null,
            h("small", { text: AVF.t("Veren") + ": " + (g.granted_by_name || "—") })),
          g.active ? h("button", { class: "btn ghost sm", type: "button", onclick: function () {
            AVF.confirmDialog({ icon: "x", danger: true, title: "Hizmet geri alınsın mı?", text: "Bu hizmete bağlı plan bölümleri üyenin panelinden kalkar (etkin paketi varsa korunur). Planlar silinmez.", confirm: "Geri al", cancel: "Vazgeç" }).then(function (y) {
              if (y) api("DELETE", "/members/" + m.id + "/coaching/" + g.id).then(function () { AVF.toast(AVF.t("Hizmet geri alındı.")); reload(); }, function (e) { AVF.toast(AVF.errText(e), "err"); });
            });
          } }, AVF.icon("x", "bico"), "Geri al") : null);
      })) : h("p", { class: "hint", text: "Bu üyeye henüz elle hizmet verilmedi." }),
      C.orders.length ? [h("h4", { class: "hub-sub", text: "Siparişler" }), h("ul", { class: "glist" }, C.orders.map(function (o) {
        return h("li", null, h("span", { class: "tile sm" }, AVF.icon("tag")), h("div", { class: "gl-t" }, h("b", null, h("span", { "data-notr": "", text: o.order_number }), h("span", { class: o.status === "paid" ? "chip lime" : "chip mute", text: OSTATUS[o.status] || o.status })),
          h("small", { "data-notr": "", text: pkgText(o) + " · " + (AVF.fmtFull ? AVF.fmtFull(o.created_at) : AVF.fmtDateTime(o.created_at)) })));
      }))] : null);
    var plansBox = h("div");
    AVF.mount(box, act.length ? h("div", { class: "note ok", role: "status" }, AVF.icon("check", "bico"), h("span", { text: AVF.t("Etkin hizmet") + ": " + GSRC[act[0].source][0] + " · " + AVF.t("bitiş") + " " + AVF.fmtDate(act[0].ends_at) })) : null,
      h("div", { class: "hub-g" }, grantSec, hist), progressSec(m), h("h3", { class: "hub-sh", text: "Planlar, kişisel bilgiler ve erişim" }), plansBox);
    AVF.mount(plansBox, AVF.skeleton(2));
    api("GET", "/clients?id=" + m.id).then(function (rows) { var r = rows.filter(function (x) { return x.id === m.id; })[0]; if (r) memberView(plansBox, r, { embedded: true }); else AVF.mount(plansBox, null); }, function (e) { err(plansBox, e); });
  }
  function forumPane(box, m, d, reload) {
    var cont = h("div"), cell = h("div");
    var F = d.forum;
    AVF.mount(box,
      m.forum_joined ? h("div", { class: "hub-fs" },
        tile("award", "Seviye", m.forumLevel.name + (m.forumLevel.manual ? " (" + AVF.t("elle") + ")" : "")),
        tile("file", "Konu", String(m.topics)), tile("chat", "Mesaj", String(m.posts)), tile("like", "Beğeni", String(m.likes)), tile("dislike", "Beğenmeme", String(m.dislikes)),
        tile("flag", "Şikâyet (haklı)", m.reports_received + " (" + m.reports_upheld + ")", m.reports_upheld ? "no" : ""), tile("star", "Rozet", String(F.badges)), tile("users", "Arkadaş", String(F.friends)),
        tile("calendar", "Katılım", m.forum_since ? AVF.fmtDate(m.forum_since) : "—"), tile("pulse", "Son görülme", m.forum_seen ? AVF.fmtDateTime(m.forum_seen) : "—"))
        : h("div", { class: "note", role: "status" }, AVF.icon("lock", "bico"), h("span", { text: "Bu üye forum kurallarını henüz onaylamadı (foruma katılmadı). Forum ayarları yine de aşağıdan yönetilebilir." })),
      h("h3", { class: "hub-sh", text: "Forum yönetimi" }), cell, h("h3", { class: "hub-sh", text: "Forum içerikleri" }), cont);
    manage(cell, m, "forum", reload);
    if (m.forum_joined) forumContent(cont, m); else AVF.mount(cont, h("p", { class: "hint", text: "İçerik yok." }));
  }
  /** Üye yönetimi — scope: "coaching" (yetki, hesap engeli/yasağı, silme) ya da "forum" (seviye, forum yasağı, forum kimliği, hesap engeli/yasağı). */
  function manage(cell, m, scope, load) {
      var eb = h("div");
      function done(msg) { AVF.toast(msg); load(); }
      function fail(e) { err(eb, e); }
      // yetki
      var KINDS2 = KINDS, role = h("select", { class: "inp", "aria-label": "Yetki" }, Object.keys(ROLES).map(function (r) { return h("option", { value: r, text: ROLES[r], selected: m.role === r }); }));
      var chks = KINDS2.map(function (k) { return h("label", { class: "check", style: "margin:2px 0" }, h("input", { type: "checkbox", checked: (m.plan_kinds || []).indexOf(k) >= 0, "data-k": k }), AVF.KIND[k].label); });
      var kbox = h("div", { style: m.role === "coach" ? "" : "display:none" }, h("p", { class: "hint", text: "Uzmanın plan hazırlayabileceği bölümler:" }), chks);
      role.addEventListener("change", function () { kbox.style.display = role.value === "coach" ? "" : "none"; });
      var roleSec = msec("cog", "Yetki değişikliği", "Rol değişince kullanıcının tüm oturumları kapanır. Uzman ve yöneticide Google Authenticator zorunludur.", [role, kbox,
        h("button", { class: "btn sm", type: "button", onclick: function () {
          var kinds = chks.map(function (l) { return l.firstChild; }).filter(function (i) { return i.checked; }).map(function (i) { return i.getAttribute("data-k"); });
          AVF.confirmDialog({ icon: "cog", title: "Yetki değiştirilsin mi?", text: m.full_name + " → " + ROLES[role.value], confirm: "Değiştir", cancel: "Vazgeç" }).then(function (y) {
            if (y) api("PUT", "/users/" + m.id + "/role", { role: role.value, planKinds: kinds }).then(function () { done("Yetki güncellendi."); }, fail);
          });
        } }, AVF.icon("save", "bico"), "Yetkiyi kaydet")]);
      // forum
      var lv = h("select", { class: "inp", "aria-label": "Forum seviyesi" }, h("option", { value: "", text: "Otomatik (etkinliğe göre)" }), (forumLevels || []).map(function (l) { return h("option", { value: String(l.n), text: l.n + " · " + l.name, selected: m.level_override === l.n }); }));
      var mod = h("input", { type: "checkbox", checked: m.forum_role === "moderator" });
      var forumSec = msec("award", "Forum seviyesi", "Elle verilen seviye, etkinliğe göre hesaplanan seviyeden bağımsızdır. Moderatörlük yalnız atamayla verilir.", [lv,
        h("label", { class: "check" }, mod, "Moderatör olarak ata"),
        h("p", { class: "hint", text: "Şu anki: " + m.forumLevel.name + (m.forumLevel.score !== undefined ? " · puan " + m.forumLevel.score : "") + " · konu " + m.topics + " · mesaj " + m.posts }),
        h("button", { class: "btn sm", type: "button", onclick: function () {
          api("PUT", "/members/" + m.id + "/forum", { levelOverride: lv.value || null, forumRole: mod.checked ? "moderator" : "member" }).then(function () { done("Forum ayarı kaydedildi."); }, fail);
        } }, AVF.icon("save", "bico"), "Forum ayarını kaydet")]);
      // durum: engelle / süreli yasak / kaldır
      var reason = AVF.input("text", { maxlength: "300", "aria-label": AVF.t("Gerekçe"), placeholder: "Gerekçe (denetim kaydına yazılır)" });
      var hours = h("select", { class: "inp", "aria-label": "Süre" }, [1, 2, 3, 6, 12, 24, 36, 48].map(function (x) { return h("option", { value: String(x), text: x + " saat" }); }));
      var isAdm = m.role === "admin";
      var stateSec = msec("shield", "Engelleme ve süreli yasak", "Engel süresizdir; süreli yasak en fazla 48 saattir ve süre dolunca kendiliğinden kalkar. Her ikisinde de üyenin açık oturumları kapanır ve şifre sıfırlamayla kaldırılamaz.", isAdm ? [h("p", { class: "hint", text: "Yönetici hesaplarına uygulanamaz." })] : [reason,
        h("div", { class: "row", style: "gap:8px;flex-wrap:wrap" },
          h("button", { class: "btn ghost sm", type: "button", onclick: function () {
            AVF.confirmDialog({ icon: "lock", danger: true, title: "Üye engellensin mi?", text: m.full_name + " siz kaldırana kadar giriş yapamaz.", confirm: "Engelle", cancel: "Vazgeç" }).then(function (y) {
              if (y) api("POST", "/members/" + m.id + "/block", { reason: reason.value }).then(function () { done("Üye engellendi."); }, fail);
            });
          } }, AVF.icon("lock", "bico"), "Engelle"),
          h("span", { class: "row", style: "gap:6px" }, hours, h("button", { class: "btn ghost sm", type: "button", onclick: function () {
            AVF.confirmDialog({ icon: "clock", danger: true, title: "Süreli yasak uygulansın mı?", text: m.full_name + " · " + hours.value + " saat", confirm: "Yasakla", cancel: "Vazgeç" }).then(function (y) {
              if (y) api("POST", "/members/" + m.id + "/ban", { hours: Number(hours.value), reason: reason.value }).then(function () { done("Süreli yasak uygulandı."); }, fail);
            });
          } }, AVF.icon("clock", "bico"), "Süreli yasakla")),
          m.state !== "active" ? h("button", { class: "btn sm", type: "button", onclick: function () {
            api("POST", "/members/" + m.id + "/unblock", {}).then(function () { done("Engel / yasak kaldırıldı."); }, fail);
          } }, AVF.icon("check", "bico"), "Engeli / yasağı kaldır") : null)]);
      // kalıcı yasak
      var preason = AVF.input("text", { maxlength: "300", "aria-label": AVF.t("Gerekçe"), placeholder: "Gerekçe (en az 10 karakter)" }), code = AVF.codeInput({ "aria-label": "Google Authenticator kodunuz" });
      var permaSec = msec("trash", "Üye silme (kalıcı yasak)", "Hesap ve tüm verileri kalıcı olarak silinir; bu e-posta adresiyle yeniden kayıt olunamaz. Geri alınamaz — Google Authenticator kodunuz gerekir.", isAdm ? [h("p", { class: "hint", text: "Yönetici hesaplarına uygulanamaz." })] : [preason, AVF.field("Google Authenticator kodunuz", code, { optional: true }),
        h("button", { class: "btn danger sm", type: "button", onclick: function () {
          AVF.confirmDialog({ icon: "trash", danger: true, title: "Üye kalıcı olarak silinsin mi?", text: m.full_name + " (@" + m.username + ") ve tüm verileri silinecek. Bu işlem geri alınamaz.", confirm: "Kalıcı olarak sil", cancel: "Vazgeç" }).then(function (y) {
            if (y) api("DELETE", "/members/" + m.id, { reason: preason.value, token: code.value }).then(function () { done("Üye kalıcı olarak silindi ve yasaklandı."); }, fail);
          });
        } }, AVF.icon("trash", "bico"), "Kalıcı olarak sil")]);
      // forum kimliği: avatar, imza, bağlantılar — kurala aykırıysa gerekçeyle kaldırılır (üyeye bildirim gider)
      var fidBox = h("div", { class: "fid" }, AVF.skeleton(1)), freason = AVF.input("text", { maxlength: "300", placeholder: "Kaldırma gerekçesi (üyeye iletilir)", "aria-label": "Kaldırma gerekçesi" });
      function rmItem(item, label) {
        return h("button", { class: "btn ghost sm", type: "button", onclick: function () {
          if (freason.value.trim().length < 5) return err(eb, { data: { error: "Kaldırma gerekçesi en az 5 karakter olmalıdır." } });
          AVF.confirmDialog({ icon: "trash", danger: true, title: label + " kaldırılsın mı?", text: "Üyeye gerekçeyle birlikte bildirim gönderilir.", confirm: "Kaldır", cancel: "Vazgeç" }).then(function (y) {
            if (y) api("DELETE", "/members/" + m.id + "/forum/" + item, { reason: freason.value.trim() }).then(function () { AVF.toast("Kaldırıldı."); paintFid(); }, fail);
          });
        } }, AVF.icon("x", "bico"), label + " kaldır");
      }
      function paintFid() {
        api("GET", "/members/" + m.id + "/forum").then(function (f) {
          var socs = Object.keys(f.socials || {});
          AVF.mount(fidBox, h("div", { class: "fid-row" }, f.avatar_id ? h("img", { class: "fid-av", src: "/api/forum/media/" + f.avatar_id, alt: "Avatar" }) : h("span", { class: "hint", text: "Avatar yok" }),
            h("div", { class: "fid-t" }, f.signature ? h("p", { "data-notr": "", text: f.signature }) : h("span", { class: "hint", text: "İmza yok" }), f.sig_image_id ? h("img", { class: "fid-sig", src: "/api/forum/media/" + f.sig_image_id, alt: "İmza görseli" }) : null,
              socs.length ? h("small", { "data-notr": "", text: socs.map(function (k) { return k + ": " + f.socials[k]; }).join(" · ") }) : null)),
            f.avatar_id || f.signature || f.sig_image_id || socs.length ? [freason, h("div", { class: "row" }, f.avatar_id ? rmItem("avatar", "Avatarı") : null, f.signature ? rmItem("signature", "İmzayı") : null, f.sig_image_id ? rmItem("sig", "İmza görselini") : null, socs.length ? rmItem("socials", "Bağlantıları") : null)] : null);
        }, function (e2) { err(fidBox, e2); });
      }
      if (scope === "forum") paintFid();
      var fidSec = msec("image", "Forum kimliği", "Avatar, imza ve bağlantılar herkese açıktır. Müstehcen, siyasi/ideolojik veya reklam içerenleri gerekçe yazarak kaldırın.", [fidBox]);
      AVF.mount(cell, h("div", { class: "mman" }, eb, h("div", { class: "mgrid" }, scope === "forum" ? [forumSec, forumBanSec(m, load, eb), fidSec] : scope === "account" ? [roleSec, stateSec, tfaSec(m, load, eb), permaSec] : [roleSec, stateSec, permaSec])));
    }
  /** v29: üye Authenticator cihazını kaybettiyse iki adımlı doğrulamayı sıfırla (yöneticinin kodu + gerekçe). */
  function tfaSec(m, load, eb) {
    if (m.role !== "user") return msec("key", "İki adımlı doğrulama", "Uzman ve yönetici hesaplarında zorunludur; sıfırlanamaz.", [h("p", { class: "hint", text: m.totp_enabled ? "Açık" : "Kapalı" })]);
    if (!m.totp_enabled) return msec("key", "İki adımlı doğrulama", "Üyenin Google Authenticator'ı kapalı. Üye hesap ayarlarından kendisi açabilir.", [h("p", { class: "hint", text: "Sıfırlanacak bir kurulum yok." })]);
    var why = AVF.input("text", { maxlength: "300", placeholder: "Gerekçe (en az 10 karakter; ör. telefonunu kaybetti, kimliği doğrulandı)" }), code = AVF.codeInput({ "aria-label": "Google Authenticator kodunuz" });
    return msec("key", "İki adımlı doğrulamayı sıfırla", "Yalnız üyenin kimliğini doğruladıktan sonra kullanın (ör. telefonunu kaybetti). Üyenin tüm oturumları kapanır ve bildirim alır; üye yeniden kurabilir.", [why, AVF.field("Google Authenticator kodunuz", code, { optional: true }),
      h("button", { class: "btn ghost sm", type: "button", onclick: function () {
        AVF.confirmDialog({ icon: "key", danger: true, title: "İki adımlı doğrulama sıfırlansın mı?", text: "@" + m.username + " · " + AVF.t("oturumları kapanır"), confirm: "Sıfırla", cancel: "Vazgeç" }).then(function (y) {
          if (y) api("POST", "/members/" + m.id + "/reset-2fa", { reason: why.value.trim(), token: code.value }).then(function () { AVF.toast(AVF.t("İki adımlı doğrulama sıfırlandı.")); load(); }, function (e) { err(eb, e); });
        });
      } }, AVF.icon("refresh", "bico"), "Sıfırla")]);
  }
  /** Tek tıkla hesap engeli / süreli yasak / kilit kaldırma (onay penceresiyle) — koçluk ve forum listelerinde ortak. */
  function unbanBtn(m, load) {
    if (m.state === "active") return null;
    return h("button", { class: "btn ghost sm unban", type: "button", onclick: function (e) {
      var b = e.currentTarget;
      AVF.confirmDialog({ icon: "unlock", title: (m.state === "banned" ? "Süreli yasak" : m.state === "blocked" ? "Engel" : "Kilit") + " kaldırılsın mı?", text: "@" + m.username + " hesabına hemen yeniden giriş yapabilir. İşlem denetim kaydına yazılır.", confirm: "Evet, kaldır", cancel: "Vazgeç" }).then(function (y) {
        if (!y) return; AVF.busy(b, true, "Kaldırılıyor…");
        api("POST", "/members/" + m.id + "/unblock", {}).then(function () { AVF.toast(AVF.t("Engel / yasak kaldırıldı.")); load(); }, function (er) { AVF.busy(b, false); AVF.toast(AVF.errText(er)); });
      });
    } }, AVF.icon("unlock", "bico"), m.state === "banned" ? "Yasağı kaldır" : m.state === "blocked" ? "Engeli kaldır" : "Kilidi aç");
  }
  function msec(icon, title, hint, kids) { return h("section", { class: "msec" }, h("h4", null, h("span", { class: "tile" }, AVF.icon(icon)), title), hint ? h("p", { class: "hint", text: hint }) : null, h("div", { class: "msec-b" }, kids)); }

  // ---------- yönetici: SİPARİŞLER ----------
  var DST = { waiting: ["Bekliyor", "clock"], preparing: ["Hazırlanıyor", "refresh"], delivered: ["Teslim edildi", "check"] };
  function ordersView(c) {
    var list = h("div");
    var bar = filterBar([
      { key: "q", type: "search", label: "Ara", icon: "tag", placeholder: "Sipariş no, ad soyad, kullanıcı adı, e-posta" },
      { key: "status", type: "select", label: "Ödeme", icon: "card", options: [["", "Tümü"], ["pending", "Ödeme bekleniyor"], ["paid", "Ödendi"], ["expired", "Süresi doldu"], ["cancelled", "İptal"]] },
      { key: "delivery", type: "select", label: "Teslim", icon: "check", options: [["", "Tümü"], ["waiting", "Bekliyor"], ["preparing", "Hazırlanıyor"], ["delivered", "Teslim edildi"]] },
      { key: "from", type: "date", label: "Başlangıç", icon: "calendar" }, { key: "to", type: "date", label: "Bitiş", icon: "calendar" }], load);
    AVF.mount(c, h("h2", { class: "ptitle" }, AVF.icon("tag"), " Siparişler"), h("p", { class: "hint", style: "margin:-6px 0 12px", text: "Teslim bekleyen siparişler en üstte; teslim süresi en az kalan (veya geçmiş) ilk sırada. Sayaç ödeme onayından itibaren 24 saattir." }), bar, list);
    function load(v) {
      v = v || bar.values; AVF.mount(list, AVF.skeleton(3));
      var qs = Object.keys(v).filter(function (k) { return v[k]; }).map(function (k) { return k + "=" + encodeURIComponent(v[k]); }).join("&");
      api("GET", "/orders" + (qs ? "?" + qs : "")).then(function (rows) {
        if (!rows.length) return AVF.mount(list, AVF.state("tag", "Sonuç yok", "Filtrelere uyan sipariş bulunamadı."));
        AVF.mount(list, h("div", { class: "stack" }, rows.map(orderRow)));
      }, function (e) { AVF.mount(list, AVF.state("alert", "Yüklenemedi", AVF.errText(e), h("button", { class: "btn", type: "button", onclick: function () { load(); } }, "Tekrar dene"))); });
    }
    function orderRow(o) {
      var eb = h("div"), reason = AVF.input("text", { maxlength: "300", "aria-label": AVF.t("Gerekçe"), placeholder: "Gerekçe (en az 10 karakter)" }), tx = AVF.input("text", { maxlength: "80", "aria-label": AVF.t("Ödeme referansı (isteğe bağlı)"), placeholder: "Ödeme referansı (isteğe bağlı)" });
      var canApprove = o.status !== "paid" && o.status !== "cancelled";
      var defKinds = ["nutrition", "training", "supplement", "notes"].concat(o.pharmacology ? ["pharmacology"] : []);
      var kchk = KINDS.map(function (k) { return h("label", { class: "check", style: "margin:2px 0" }, h("input", { type: "checkbox", checked: defKinds.indexOf(k) >= 0, "data-k": k }), AVF.icon(AVF.KIND[k].icon), AVF.KIND[k].label); });
      var dsel = h("select", { class: "inp", "aria-label": "Teslim durumu", disabled: o.status !== "paid" }, Object.keys(DST).map(function (k) { return h("option", { value: k, text: DST[k][0], selected: o.delivery_status === k }); }));
      var ds = DST[o.delivery_status] || DST.waiting;
      var openDel = o.status === "paid" && o.delivery_status !== "delivered" && o.plans_due_at;
      var acc = AVF.accordion({ icon: "tag", title: o.order_number + " · " + (OSTATUS[o.status] || o.status) + (o.status === "paid" ? " · " + ds[0] : ""), sub: [o.member_name || o.buyer_name, o.username ? "@" + o.username : "", AVF.fmtDateTime(o.created_at)].filter(Boolean).join(" · "), subData: true, content: [
        openDel ? h("div", { class: "cd-box" }, countdown(o.plans_due_at, 24), h("p", { class: "hint", text: "Ödeme onayından itibaren 24 saat içinde planlar teslim edilmelidir. Teslim zamanı: " + (AVF.fmtFull ? AVF.fmtFull(o.plans_due_at) : AVF.fmtDateTime(o.plans_due_at)) })) : null,
        h("div", { class: "kv" }, kv("id", "Ad Soyad", o.member_name || o.buyer_name), kv("user", "Kullanıcı adı", o.username ? "@" + o.username : "—"), kv("mail", "E-posta", o.buyer_email),
          kv("clock", "Sipariş zamanı", AVF.fmtFull ? AVF.fmtFull(o.created_at) : AVF.fmtDateTime(o.created_at)), kv("list", "Paket", pkgText(o)), o.paid_at ? kv("card", "Ödeme zamanı", AVF.fmtFull ? AVF.fmtFull(o.paid_at) : AVF.fmtDateTime(o.paid_at)) : null,
          kv("coin", "Tutar", AVF.moneyC ? AVF.moneyC(o.subtotal, o.currency) : money(o.subtotal) + " " + o.currency), 
          o.plans_due_at ? kv("calendar", "Plan teslim zamanı", AVF.fmtFull ? AVF.fmtFull(o.plans_due_at) : AVF.fmtDateTime(o.plans_due_at)) : null, o.status === "paid" ? kv("check", "Yayınlanan plan", o.plans_published) : null,
          o.delivered_at ? kv("check", "Teslim edildi", AVF.fmtFull ? AVF.fmtFull(o.delivered_at) : AVF.fmtDateTime(o.delivered_at)) : null, o.payment_ref ? kv("tag", "Ödeme referansı", o.payment_ref) : null),
        o.status === "paid" ? msec("check", "Paketin teslim durumu", "“Teslim edildi” seçildiğinde üyeye bildirim gider.", [h("div", { class: "row", style: "gap:8px" }, dsel,
          h("button", { class: "btn sm", type: "button", onclick: function () { api("PATCH", "/orders/" + o.id + "/delivery", { status: dsel.value }).then(function () { AVF.toast("Teslim durumu güncellendi."); load(); }, function (e) { err(eb, e); }); } }, AVF.icon("save", "bico"), "Kaydet"))]) : null,
        canApprove ? msec("card", "Elle ödeme onayı", "Elle onay yalnız doğrulanmış ödemeler (ör. havale) için kullanılmalıdır; gerekçe denetim kaydına yazılır. Aşağıda üyenin panelinde açılacak plan bölümlerini seçin.", [
          h("div", { class: "kgrid" }, kchk), AVF.field("Gerekçe", reason), AVF.field("Ödeme referansı", tx, { optional: true }),
          h("button", { class: "btn sm", type: "button", onclick: function () {
            var kinds = kchk.map(function (l) { return l.firstChild; }).filter(function (i) { return i.checked; }).map(function (i) { return i.getAttribute("data-k"); });
            AVF.confirmDialog({ icon: "card", title: "Sipariş onaylansın mı?", text: "Sipariş ödenmiş olarak işaretlenecek ve seçilen plan bölümleri üyeye açılacak.", confirm: "Onayla", cancel: "Vazgeç" }).then(function (y) {
              if (y) api("POST", "/orders/" + o.id + "/approve", { reason: reason.value, paymentRef: tx.value.trim() || undefined, kinds: kinds }).then(function () { AVF.toast("Sipariş onaylandı."); load(); }, function (e) { err(eb, e); });
            });
          } }, AVF.icon("check", "bico"), "Elle onayla")]) : null, eb] });
      // kapalıyken de görünsün: başlık satırında küçük sayaç
      if (openDel) { var hd = acc.querySelector("button"); if (hd) hd.insertBefore(countdown(o.plans_due_at, 24, true), hd.lastChild); }
      return acc;
    }
    load();
  }

  // ---------- yönetici: FORUM ÜYELERİ — her üyenin içerikleri, forum yasağı ve hesap engeli/yasağı aynı satırda ----------
  function bapi(m, p, b) { return AVF.api(m, "/board" + p, b); }
  var FBAN_H = [[1, "1 saat"], [6, "6 saat"], [24, "1 gün"], [72, "3 gün"], [168, "7 gün"], [720, "30 gün"], [2160, "90 gün"]];
  function fbanChip(m) {
    if (m.forum_ban === "permanent") return h("span", { class: "chip warn" }, AVF.icon("lock"), h("span", { text: "Kalıcı uzaklaştırıldı" }));
    if (m.forum_ban === "temp") return [h("span", { class: "chip warn" }, AVF.icon("clock"), h("span", { text: "Süreli uzaklaştırıldı" })), h("small", { class: "sub", text: "Bitiş: " + AVF.fmtDateTime(m.forum_ban_until) })];
    return h("span", { class: "chip" }, AVF.icon("check"), h("span", { text: "Yazabilir" }));
  }
  /** Forum yasağı (uzaklaştırma): süreli (1 saat – 90 gün) ya da kalıcı; giriş engeli değildir, üye forumu okuyabilir ama yazamaz. */
  function forumBanSec(m, load, eb) {
    var reason = AVF.input("text", { maxlength: "200", placeholder: "Gerekçe (üyeye bildirilir)", "aria-label": "Forum yasağı gerekçesi" });
    var dur = h("select", { class: "inp", "aria-label": "Forum yasağı süresi" }, FBAN_H.map(function (x) { return h("option", { value: String(x[0]), text: x[1] }); }).concat([h("option", { value: "perm", text: "Kalıcı" })]));
    var isAdm = m.role === "admin";
    return msec("lock", "Forum yasağı (uzaklaştırma)", "Üye giriş yapabilir ve forumu okuyabilir; yasak süresince konu açamaz, yazamaz, tepki veremez. Süre dolunca kendiliğinden kalkar. Üyeye gerekçeyle bildirim gider.", isAdm ? [h("p", { class: "hint", text: "Yönetici hesaplarına uygulanamaz." })] : [
      m.forum_ban ? h("p", { class: "note warn", text: (m.forum_ban === "permanent" ? "Kalıcı forum yasağı" : "Süreli forum yasağı · bitiş: " + AVF.fmtDateTime(m.forum_ban_until)) + (m.forum_ban_reason ? " · Gerekçe: " + m.forum_ban_reason : "") }) : null,
      reason, h("div", { class: "row", style: "gap:8px;flex-wrap:wrap" }, dur,
        h("button", { class: "btn ghost sm", type: "button", onclick: function () {
          if (reason.value.trim().length < 3) return err(eb, { data: { error: "Gerekçe yazın." } });
          var perm = dur.value === "perm";
          AVF.confirmDialog({ icon: "lock", danger: true, title: "Forumdan uzaklaştırılsın mı?", text: "@" + m.username + " · " + (perm ? "Kalıcı" : dur.options[dur.selectedIndex].text), confirm: "Uzaklaştır", cancel: "Vazgeç" }).then(function (y) {
            if (y) bapi("POST", "/mod/ban/" + m.username, perm ? { permanent: true, reason: reason.value.trim() } : { hours: Number(dur.value), reason: reason.value.trim() }).then(function () { AVF.toast(AVF.t("Forum yasağı uygulandı.")); load(); }, function (e) { err(eb, e); });
          });
        } }, AVF.icon("lock", "bico"), "Forumdan uzaklaştır"),
        m.forum_ban ? h("button", { class: "btn sm", type: "button", onclick: function () {
          bapi("DELETE", "/mod/ban/" + m.username).then(function () { AVF.toast(AVF.t("Forum yasağı kaldırıldı.")); load(); }, function (e) { err(eb, e); });
        } }, AVF.icon("unlock", "bico"), "Forum yasağını kaldır") : null)]);
  }
  /** Bir üyenin forum içerikleri (kaldırılanlar dahil): konu ve mesajlar; gerekçeyle kaldır / geri getir. */
  function forumContent(cell, m) {
    var eb = h("div"), why = AVF.input("text", { maxlength: "200", placeholder: "Kaldırma gerekçesi (üyeye iletilir)", "aria-label": "Kaldırma gerekçesi" }), box = h("div", null, AVF.skeleton(2));
    AVF.mount(cell, h("div", { class: "fcont" }, eb, box));
    function act(kind, id, hide) {
      if (hide && why.value.trim().length < 3) { why.focus(); return err(eb, { data: { error: "Kaldırma gerekçesi yazın." } }); }
      AVF.mount(eb, null);
      bapi("POST", (kind === "t" ? "/t/" : "/posts/") + id + "/mod", { action: hide ? "hide" : "restore", reason: hide ? why.value.trim() : "" }).then(function () { AVF.toast(AVF.t(hide ? "Kaldırıldı." : "Geri getirildi.")); paint(); }, function (e) { err(eb, e); });
    }
    function paint() {
      bapi("GET", "/mod/u/" + encodeURIComponent(m.username) + "/content").then(function (r) {
        var tl = r.topics.map(function (t) {
          return h("li", { class: t.hidden ? "off" : "" }, h("span", { class: "tile" }, AVF.icon(t.category.icon || "msg")),
            h("div", { class: "fc-t" }, h("a", { href: "/forum/konu/" + t.id, target: "_blank", rel: "noopener", "data-notr": "", text: t.title }),
              h("small", { text: t.category.name + " · " + AVF.fmtDateTime(t.at) + " · " + t.replies + " yanıt · " + t.likes + " beğeni · " + t.views + " görüntülenme" }), t.hidden ? h("span", { class: "chip", text: "Kaldırıldı" }) : null),
            h("button", { class: "btn ghost sm", type: "button", onclick: function () { act("t", t.id, !t.hidden); } }, AVF.icon(t.hidden ? "refresh" : "x", "bico"), t.hidden ? "Geri getir" : "Kaldır"));
        });
        var pl = r.posts.map(function (p) {
          return h("li", { class: p.hidden || p.topicHidden ? "off" : "" }, h("span", { class: "tile" }, AVF.icon("chat")),
            h("div", { class: "fc-t" }, h("p", { "data-notr": "", text: p.excerpt || "(görsel)" }), h("small", null, h("a", { href: "/forum/konu/" + p.topicId + "#m" + p.id, target: "_blank", rel: "noopener", "data-notr": "", text: p.title }), h("span", { text: " · " + AVF.fmtDateTime(p.at) + " · " + p.likes + " beğeni" })),
              p.openReports ? h("span", { class: "chip warn", text: p.openReports + " açık şikâyet" }) : null, p.hidden ? h("span", { class: "chip", text: "Kaldırıldı" }) : p.topicHidden ? h("span", { class: "chip", text: "Konusu kaldırıldı" }) : null),
            p.topicHidden ? null : h("button", { class: "btn ghost sm", type: "button", onclick: function () { act("p", p.id, !p.hidden); } }, AVF.icon(p.hidden ? "refresh" : "x", "bico"), p.hidden ? "Geri getir" : "Kaldır"));
        });
        AVF.mount(box, r.ban ? h("p", { class: "note warn", text: (r.ban.permanent ? "Kalıcı forum yasağı" : "Forum yasağı · bitiş: " + AVF.fmtDateTime(r.ban.until)) + (r.ban.reason ? " · " + r.ban.reason : "") }) : null,
          tl.length || pl.length ? AVF.field("Kaldırma gerekçesi", why, { optional: true }) : null,
          h("div", { class: "fc-g" },
            h("section", null, h("h4", null, AVF.icon("file"), h("span", { text: "Konular" }), h("small", { "data-notr": "", text: String(r.topics.length) })), tl.length ? h("ul", { class: "fc-l" }, tl) : h("p", { class: "hint", text: "Konu yok." })),
            h("section", null, h("h4", null, AVF.icon("chat"), h("span", { text: "Mesajlar" }), h("small", { "data-notr": "", text: String(r.posts.length) })), pl.length ? h("ul", { class: "fc-l" }, pl) : h("p", { class: "hint", text: "Mesaj yok." }))));
      }, function (e) { err(box, e); });
    }
    paint();
  }
  // ---------- yönetici: FORUM YÖNETİMİ — şikâyet kuyruğu, yasaklar, kategoriler ve ayarlar, moderasyon kaydı, ölçümler (hepsi bu sayfada) ----------
  var FTABS = [["sikayet", "flag", "Şikâyet kuyruğu"], ["yasak", "lock", "Forum yasakları"], ["kategori", "cog", "Kategoriler ve ayarlar"], ["kayit", "list", "Moderasyon kaydı"], ["olcum", "chart", "Ölçümler"]], ftab = "sikayet", REASONS = null;
  function forumView(c) {
    var body = h("div"), head = h("div");
    AVF.mount(c, h("div", { class: "row between", style: "margin-bottom:12px;flex-wrap:wrap;gap:8px" }, h("h2", { class: "ptitle", style: "margin:0" }, AVF.icon("msg"), " Forum Yönetimi"),
      h("a", { class: "btn ghost sm", href: "/forum", target: "_blank", rel: "noopener" }, AVF.icon("msg", "bico"), "Forumu aç")), head, body);
    var tabsEl = h("div", { class: "ftabs", role: "tablist", "aria-label": "Forum yönetimi bölümleri" });
    function paintTabs(st) {
      AVF.mount(tabsEl, FTABS.map(function (t) {
        var on = t[0] === ftab, n = t[0] === "sikayet" && st ? st.openReports : null;
        return h("button", { type: "button", role: "tab", class: "ftab" + (on ? " on" : ""), "aria-selected": String(on), onclick: function () { ftab = t[0]; paintTabs(st); show(); } },
          AVF.icon(t[1]), h("span", { text: t[2] }), n ? h("b", { class: "badge", "data-notr": "", text: String(n) }) : null);
      }));
    }
    var stats = h("div");
    AVF.mount(head, stats, tabsEl);
    function refreshStats() {
      bapi("GET", "/home").then(function (H) {
        var st = H.stats, me2 = H.me, tile = function (icon, label, val) { return h("div", { class: "card ftile" }, h("span", { class: "tile" }, AVF.icon(icon)), h("div", null, h("small", { text: label }), h("b", { "data-notr": "", text: String(val) }))); };
        AVF.mount(stats, h("div", { class: "fstat-g" }, tile("flag", "Açık şikâyet", me2.openReports), tile("file", "Konu", st.topics), tile("chat", "Mesaj", st.posts), tile("users", "Forum üyesi", st.members), tile("pulse", "Şu an çevrimiçi", st.online)));
        paintTabs({ openReports: me2.openReports }); H.categories && (forumView.cats = H.categories);
      }, function (e) { err(stats, e); paintTabs(null); });
    }
    paintTabs(null); refreshStats();
    if (!REASONS) AVF.api("GET", "/board/rules").then(function (r) { REASONS = {}; (r.reasons || []).forEach(function (x) { REASONS[x[0]] = x[1]; }); }, function () {});
    function show() {
      AVF.mount(body, AVF.skeleton(2));
      if (ftab === "sikayet") return reportsPane(body, refreshStats);
      if (ftab === "yasak") return bansPane(body);
      if (ftab === "kategori") return catsPane(body);
      if (ftab === "kayit") return modLogPane(body);
      return metricsPane(body);
    }
    show();
  }
  function reportsPane(box, after) {
    var status = "open", list = h("div", { class: "stack" });
    var seg = h("div", { class: "fseg", role: "group", "aria-label": "Şikâyet durumu" });
    function paintSeg() { AVF.mount(seg, [["open", "Açık"], ["upheld", "Haklı bulunan"], ["dismissed", "Reddedilen"]].map(function (x) { return h("button", { type: "button", class: x[0] === status ? "on" : "", "aria-pressed": String(x[0] === status), onclick: function () { status = x[0]; paintSeg(); load(); } }, x[1]); })); }
    paintSeg();
    AVF.mount(box, seg, list);
    function load() {
      AVF.mount(list, AVF.skeleton(2));
      bapi("GET", "/mod/reports?status=" + status).then(function (rows) {
        if (!rows.length) return AVF.mount(list, AVF.state("flag", status === "open" ? "Açık şikâyet yok" : "Kayıt yok", status === "open" ? "Yeni şikâyetler burada görünür; üyeler bildirim alır." : ""));
        AVF.mount(list, rows.map(function (r) {
          var eb = h("div"), why = AVF.input("text", { maxlength: "200", placeholder: "Gerekçe (isteğe bağlı; içerik sahibine iletilir)", "aria-label": "Gerekçe" });
          function decide(a) {
            AVF.confirmDialog({ icon: a === "uphold" ? "trash" : "check", danger: a === "uphold", title: a === "uphold" ? "Şikâyet haklı bulunsun mu?" : "Şikâyet reddedilsin mi?", text: a === "uphold" ? "İçerik kaldırılır; içerik sahibine ve şikâyet edenlere bildirim gider." : "İçerik yayında kalır; şikâyet edenlere bildirim gider.", confirm: a === "uphold" ? "Haklı bul ve kaldır" : "Reddet", cancel: "Vazgeç" }).then(function (y) {
              if (y) bapi("POST", "/mod/reports/" + r.postId, { action: a, reason: why.value.trim() }).then(function () { AVF.toast(AVF.t(a === "uphold" ? "İçerik kaldırıldı." : "Şikâyet reddedildi.")); load(); after && after(); }, function (e) { err(eb, e); });
            });
          }
          return h("article", { class: "card frep" },
            h("div", { class: "frep-h" }, h("span", { class: "tile" }, AVF.icon(r.first ? "file" : "chat")), h("div", { style: "flex:1;min-width:0" },
              h("a", { href: "/forum/konu/" + r.topicId + "#m" + r.postId, target: "_blank", rel: "noopener", "data-notr": "", text: r.title }),
              h("small", { text: (r.first ? "Konunun ilk mesajı" : "Yanıt") + " · @" + (r.author || "silinmiş üye") + " · " + AVF.fmtDateTime(r.postAt) })),
              r.hidden ? h("span", { class: "chip", text: "Kaldırıldı" }) : null),
            h("blockquote", { class: "frep-b", "data-notr": "", text: plain(r.body).slice(0, 600) }),
            h("ul", { class: "frep-l" }, r.reports.map(function (x) {
              return h("li", null, AVF.icon("flag"), h("b", { text: (REASONS && REASONS[x.reason]) || x.reason }), x.note ? h("span", { "data-notr": "", text: " — " + x.note }) : null,
                h("small", { text: " · @" + (x.by || "—") + " · " + AVF.fmtDateTime(x.at) + (x.handledBy ? " · işlem: @" + x.handledBy : "") }));
            })),
            status === "open" ? [why, h("div", { class: "row", style: "gap:8px;flex-wrap:wrap;margin-top:8px" },
              h("button", { class: "btn danger sm", type: "button", onclick: function () { decide("uphold"); } }, AVF.icon("trash", "bico"), "Haklı bul ve kaldır"),
              h("button", { class: "btn ghost sm", type: "button", onclick: function () { decide("dismiss"); } }, AVF.icon("check", "bico"), "Reddet"),
              r.author ? h("button", { class: "btn ghost sm", type: "button", onclick: function () { openMemberByUsername(r.author, "forum"); } }, AVF.icon("user", "bico"), "Üyeyi aç") : null)] : null, eb);
        }));
      }, function (e) { err(list, e); });
    }
    load();
  }
  // Metin özeti: içerik ETKİSİZ bir belgede ayrıştırılır (DOMParser) — görsel yüklenmez, olay işleyicisi çalışmaz; canlı sayfaya hiç HTML yazılmaz.
  function plain(html) { var d; try { d = new DOMParser().parseFromString(String(html || ""), "text/html"); } catch (e) { return String(html || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim(); } [].forEach.call(d.querySelectorAll("script,style"), function (x) { x.remove(); }); return ((d.body && d.body.textContent) || "").replace(/\s+/g, " ").trim(); }
  // v34: kullanıcı adı alanında anlık üye arama — ad, kullanıcı adı, e-posta ya da üye koduyla; seçilince kullanıcı adı yazılır
  function userPicker(inp, onPick) {
    var list = h("ul", { class: "upick", role: "listbox", hidden: "" }), t = null, seq = 0, items = [], idx = -1;
    var wrap = h("div", { class: "upick-w" }, inp, list);
    inp.setAttribute("role", "combobox"); inp.setAttribute("aria-autocomplete", "list"); inp.setAttribute("aria-expanded", "false");
    function close() { list.hidden = true; inp.setAttribute("aria-expanded", "false"); idx = -1; }
    function pick(r) { inp.value = r.username; close(); if (onPick) onPick(r); }
    function paint() {
      AVF.mount(list, items.length ? items.map(function (r, i) {
        return h("li", { role: "option", class: i === idx ? "on" : "", "aria-selected": String(i === idx), onmousedown: function (e) { e.preventDefault(); pick(r); } },
          h("b", { "data-notr": "", text: "@" + r.username }), h("small", { "data-notr": "", text: r.full_name + (r.user_code ? " · " + r.user_code : "") }));
      }) : h("li", { class: "none", text: AVF.t("Eşleşen üye yok.") }));
      list.hidden = false; inp.setAttribute("aria-expanded", "true");
    }
    inp.addEventListener("input", function () {
      clearTimeout(t); var q = inp.value.trim().replace(/^@/, "");
      if (q.length < 2) { items = []; return close(); }
      t = setTimeout(function () {
        var my = ++seq;
        api("GET", "/members?paged=1&page=1&q=" + encodeURIComponent(q)).then(function (d) { if (my !== seq) return; items = (d.rows || d).slice(0, 8); idx = items.length ? 0 : -1; paint(); }, function () { if (my === seq) close(); });
      }, 220);
    });
    inp.addEventListener("keydown", function (e) {
      if (list.hidden || !items.length) return;
      if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); idx = (idx + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length; paint(); }
      else if (e.key === "Enter") { e.preventDefault(); pick(items[Math.max(0, idx)]); }
      else if (e.key === "Escape") close();
    });
    inp.addEventListener("blur", function () { setTimeout(close, 120); });
    return wrap;
  }
  /** Kullanıcı adıyla üye ayrıntısını açar (forum sekmesinde). */
  function openMemberByUsername(un, hubT) {
    api("GET", "/members?paged=1&page=1&q=" + encodeURIComponent(un)).then(function (d) {
      var r = (d.rows || d).filter(function (x) { return x.username === un; })[0];
      if (!r) return AVF.toast(AVF.t("Üye bulunamadı."), "err");
      tab = "uyeler"; sel = null; hub = r.id; hubTab = hubT || "forum"; render(); window.scrollTo(0, 0);
    }, function (e) { AVF.toast(AVF.errText(e), "err"); });
  }
  function bansPane(box) {
    var eb = h("div"), list = h("div");
    var un = AVF.input("text", { maxlength: "80", placeholder: "Kullanıcı adı, ad soyad ya da e-posta", "aria-label": "Kullanıcı adı", autocomplete: "off" }), reason = AVF.input("text", { maxlength: "200", placeholder: "Gerekçe (üyeye bildirilir)", "aria-label": "Gerekçe" });
    var dur = h("select", { class: "inp", "aria-label": "Süre" }, FBAN_H.map(function (x) { return h("option", { value: String(x[0]), text: x[1] }); }).concat([h("option", { value: "perm", text: "Kalıcı" })]));
    AVF.mount(box, msec("lock", "Yeni forum yasağı", "Üye giriş yapabilir ve forumu okuyabilir; süre boyunca yazamaz. Kullanıcı adını yazmaya başlayınca üyeler listelenir. Hesap engeli için Üyeler › Ayrıntı › Hesap ve güvenlik bölümünü kullanın.", [
      h("div", { class: "row", style: "gap:8px;flex-wrap:wrap" }, h("div", { style: "flex:1;min-width:160px" }, userPicker(un)), dur), reason,
      h("button", { class: "btn sm", type: "button", onclick: function () {
        var u = un.value.trim().replace(/^@/, "").toLowerCase(), perm = dur.value === "perm";
        if (!/^[a-z0-9._]{3,20}$/.test(u)) return err(eb, { data: { error: "Geçerli bir kullanıcı adı yazın." } });
        if (reason.value.trim().length < 3) return err(eb, { data: { error: "Gerekçe yazın." } });
        bapi("POST", "/mod/ban/" + u, perm ? { permanent: true, reason: reason.value.trim() } : { hours: Number(dur.value), reason: reason.value.trim() }).then(function () { AVF.toast(AVF.t("Forum yasağı uygulandı.")); un.value = ""; reason.value = ""; AVF.mount(eb, null); load(); }, function (e) { err(eb, e); });
      } }, AVF.icon("lock", "bico"), "Forumdan uzaklaştır"), eb]), h("h3", { style: "margin:18px 0 10px", text: "Yürürlükteki yasaklar" }), list);
    function load() {
      AVF.mount(list, AVF.skeleton(1));
      bapi("GET", "/mod/bans").then(function (rows) {
        if (!rows.length) return AVF.mount(list, AVF.state("lock", "Yürürlükte forum yasağı yok", ""));
        AVF.mount(list, h("div", { class: "card tbl-w" }, h("table", { class: "t stackm" }, h("thead", null, h("tr", null, ["Üye", "Süre", "Gerekçe", ""].map(function (x) { return h("th", { text: x }); }))),
          h("tbody", null, rows.map(function (b) {
            return h("tr", null, h("td", { "data-l": "Üye" }, h("b", { "data-notr": "", text: "@" + b.username })), h("td", { "data-l": "Süre", text: b.permanent ? "Kalıcı" : "Bitiş: " + AVF.fmtDateTime(b.until) }),
              h("td", { "data-l": "Gerekçe" }, h("span", { "data-notr": "", text: b.reason || "—" })),
              h("td", { class: "mact" }, h("button", { class: "btn ghost sm", type: "button", onclick: function () {
                AVF.confirmDialog({ icon: "unlock", title: "Forum yasağı kaldırılsın mı?", text: "@" + b.username + " yeniden yazabilir; üyeye bildirim gider.", confirm: "Kaldır", cancel: "Vazgeç" }).then(function (y) {
                  if (y) bapi("DELETE", "/mod/ban/" + b.username).then(function () { AVF.toast(AVF.t("Forum yasağı kaldırıldı.")); load(); }, function (e) { err(list, e); });
                });
              } }, AVF.icon("unlock", "bico"), "Yasağı kaldır")));
          })))));
      }, function (e) { err(list, e); });
    }
    load();
  }
  function catsPane(box) {
    Promise.all([bapi("GET", "/home"), forumLevels ? forumLevels : api("GET", "/forum/levels").then(function (l) { forumLevels = l; return l; })]).then(function (x) {
      var cats = []; x[0].categories.forEach(function (c) { cats.push(c); (c.children || []).forEach(function (k) { cats.push(k); }); });
      AVF.mount(box, h("p", { class: "hint", text: "Bu ayarlar forumun içindeki moderasyon sayfasıyla aynıdır; burada yapılan değişiklik anında foruma yansır ve denetim kaydına yazılır. Duyurular bölümünde yalnız yönetim ve moderatörler konu açar ve yazar." }),
        h("div", { class: "stack" }, cats.map(function (c) {
          var eb = h("div"), name = AVF.input("text", { maxlength: "60", value: c.name, "aria-label": "Kategori adı" }), desc = h("textarea", { class: "inp", maxlength: "240", rows: "2", "aria-label": "Açıklama" }), notice = h("textarea", { class: "inp", maxlength: "400", rows: "2", "aria-label": "Kategori duyurusu", placeholder: "Kategori sayfasının üstünde görünen not (isteğe bağlı)" });
          desc.value = c.description || ""; notice.value = c.notice || "";
          var lvl = h("select", { class: "inp", "aria-label": "Konu açmak için en düşük seviye", disabled: c.kind === "announce" }, x[1].map(function (l) { return h("option", { value: String(l.n), text: l.n + " · " + l.name, selected: c.minLevel === l.n }); }));
          var lock = h("input", { type: "checkbox", checked: !!c.isLocked });
          return AVF.accordion({ icon: c.icon || "msg", title: c.name + (c.parentId ? " (alt kategori)" : ""), sub: (c.kind === "announce" ? "Duyuru · yalnız yönetim yazar" : "En düşük seviye: " + ((x[1][c.minLevel - 1] || {}).name || c.minLevel)) + (c.isLocked ? " · Yeni konulara kapalı" : "") + " · " + (c.topics || 0) + " konu", content: [
            AVF.field("Ad", name), AVF.field("Açıklama", desc, { optional: true }), AVF.field("Kategori notu", notice, { optional: true }),
            c.kind === "announce" ? h("p", { class: "hint", text: "Duyurular: üyeler konu açamaz, yanıt yazamaz; yalnız okur." }) : AVF.field("Konu açmak için en düşük seviye", lvl),
            h("label", { class: "check" }, lock, "Yeni konu ve mesajlara kapat (moderatörler yazabilir)"), eb,
            h("button", { class: "btn sm", type: "button", onclick: function (e) {
              var b = e.currentTarget; AVF.busy(b, true, "Kaydediliyor…");
              bapi("PUT", "/mod/categories/" + c.id, { name: name.value.trim(), description: desc.value, notice: notice.value, minLevel: Number(lvl.value), isLocked: lock.checked }).then(function () { AVF.busy(b, false); AVF.toast(AVF.t("Kategori kaydedildi.")); AVF.mount(eb, null); }, function (er) { AVF.busy(b, false); err(eb, er); });
            } }, AVF.icon("save", "bico"), "Kaydet")] });
        })),
        h("div", { class: "card", style: "padding:18px;margin-top:14px" }, h("h3", { style: "margin-bottom:6px" }, "Seviye kuralları"),
          h("p", { class: "hint", text: "Kullanıcılar arası mesajlaşma Pump Avcısı seviyesinde açılır. Moderatör ve Admin yalnız atamayla verilir. Üyenin seviyesi ve moderatörlüğü Forum Üyeleri › Yönet bölümündedir." }),
          h("ol", { class: "lvl-list" }, x[1].map(function (l) { return h("li", null, h("span", { class: "tile" }, AVF.icon("award")), h("b", { text: l.name }), h("small", { text: l.min + "+ puan" })); }),
            h("li", null, h("span", { class: "tile" }, AVF.icon("shield")), h("b", { text: "Moderatör" }), h("small", { text: "atama ile" })),
            h("li", null, h("span", { class: "tile" }, AVF.icon("key")), h("b", { text: "AlpveFit" }), h("small", { text: "yönetici · atama ile" })))));
    }, function (e) { err(box, e); });
  }
  var MODLOG = { forum_topic_pin: "Konu sabitlendi", forum_topic_unpin: "Sabitleme kaldırıldı", forum_topic_move: "Konu taşındı", forum_topic_kind: "Konu türü değişti", forum_topic_hide: "Konu kaldırıldı", forum_topic_restore: "Konu geri getirildi",
    forum_post_hide: "Mesaj kaldırıldı", forum_post_restore: "Mesaj geri getirildi", forum_post_edit_mod: "Mesaj düzenlendi", forum_report_uphold: "Şikâyet haklı bulundu", forum_report_dismiss: "Şikâyet reddedildi",
    forum_ban: "Forumdan uzaklaştırma", forum_unban: "Uzaklaştırma kaldırıldı", forum_category_update: "Kategori güncellendi", forum_blocked_filter: "Filtre: gönderi engellendi", dm_blocked_filter: "Filtre: mesaj engellendi", member_forum_set: "Seviye / moderatörlük" };
  function modLogPane(box) {
    bapi("GET", "/mod/log").then(function (rows) {
      if (!rows.length) return AVF.mount(box, AVF.state("list", "Kayıt yok", ""));
      AVF.mount(box, h("ul", { class: "card fc-l mlog" }, rows.map(function (r) {
        return h("li", null, h("span", { class: "tile" }, AVF.icon(/ban/.test(r.action) ? "lock" : /report/.test(r.action) ? "flag" : /filter/.test(r.action) ? "shield" : "bolt")),
          h("div", { class: "fc-t" }, h("b", { text: MODLOG[r.action] || r.action }), h("small", { text: AVF.fmtDateTime(r.at) + " · " + (r.actor ? "@" + r.actor : "Sistem") }), r.reason ? h("small", { "data-notr": "", text: r.reason }) : null),
          r.topic ? h("a", { class: "btn ghost sm", href: "/forum/konu/" + r.topic, target: "_blank", rel: "noopener" }, AVF.icon("arrow", "bico"), "Konu") : null);
      })));
    }, function (e) { err(box, e); });
  }
  function metricsPane(box) {
    api("GET", "/forum/metrics").then(function (m) {
      function delta(a, b) { if (b == null || a == null) return ""; var d = a - b; return d === 0 ? " (=)" : " (" + (d > 0 ? "+" : "") + d + ")"; }
      function mt(icon, label, val, sub) { return h("div", { class: "card", style: "padding:12px;display:flex;gap:10px;align-items:flex-start" }, h("span", { class: "tile" }, AVF.icon(icon)), h("div", null, h("small", { style: "display:block;color:var(--muted);font-weight:600", text: label }), h("b", { style: "font-size:20px", text: val == null ? "—" : String(val) }), sub ? h("small", { style: "display:block;color:var(--muted)", text: sub }) : null)); }
      var fr = m.firstReply.medianMinutes, frt = fr == null ? null : fr < 60 ? fr + " dk" : Math.round(fr / 6) / 10 + " sa", u = m.usage;
      AVF.mount(box, h("h3", { style: "margin-bottom:10px" }, "Forum ölçümleri (son 7 gün)"),
        h("div", { style: "display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:10px" },
          mt("users", "Etkin üye", m.week.active, "önceki hafta " + m.prevWeek.active + delta(m.week.active, m.prevWeek.active)),
          mt("refresh", "Geri dönen üye", m.returning, m.returningRate == null ? "önceki hafta etkin üye yok" : "önceki haftanın %" + m.returningRate + "'i"),
          mt("file", "Yeni konu", m.week.topics, "önceki hafta " + m.prevWeek.topics + delta(m.week.topics, m.prevWeek.topics)),
          mt("chat", "Yanıt", m.week.replies, m.repliesPerTopic == null ? "" : "konu başına " + String(m.repliesPerTopic).replace(".", ",")),
          mt("clock", "İlk yanıt süresi (medyan)", frt, m.firstReply.answered + " / " + m.firstReply.total + " konu yanıt aldı"),
          mt("plus", "Foruma katılan", m.week.joined, "önceki hafta " + m.prevWeek.joined),
          mt("bell", "Cihaz bildirimi açık", u.push_users, u.members + " forum üyesinden"),
          mt("mail", "Haftalık özet açık", u.digest_users, ""),
          mt("shield", "KVKK açık rızası", u.consent_users, u.members + " forum üyesinden"),
          mt("pulse", "Gelişim günlüğü (7 gün)", u.journal_users, "kayıt giren üye"),
          mt("flame", "Meydan okuma (7 gün)", u.challenge_users, u.badges_week + " rozet kazanıldı"),
          mt("flag", "Açık şikâyet / filtre", u.open_reports, u.filtered_week + " gönderi filtreye takıldı")),
        m.top.length ? h("div", { class: "card", style: "padding:16px;margin-top:14px" }, h("b", { text: "Haftanın öne çıkan konuları" }), h("ol", { style: "margin:8px 0 0;padding-left:20px" }, m.top.map(function (t) {
          return h("li", { style: "margin:4px 0" }, h("a", { href: "/forum/konu/" + t.id, target: "_blank", rel: "noopener", "data-notr": "", text: t.title }), h("small", { style: "color:var(--muted)" }, " · ", h("span", { text: t.reply_count + " yanıt · " + t.like_count + " beğeni · " + t.view_count + " görüntülenme" })));
        }))) : null);
    }, function (e) { err(box, e); });
  }

  // ---------- yönetici: ZİYARET ANALİZİ — kim, hangi sayfada, ne kadar süre (yalnız ölçüme izin veren ziyaretçiler) ----------
  var vdays = 7;
  function dur(ms) {
    var sec = Math.round((ms || 0) / 1000), hh = Math.floor(sec / 3600), mm = Math.floor((sec % 3600) / 60), ss = sec % 60, EN = AVF.lang === "en";
    if (hh) return hh + (EN ? " h " : " sa ") + mm + (EN ? " min" : " dk");
    if (mm) return mm + (EN ? " min " : " dk ") + ss + (EN ? " s" : " sn");
    return ss + (EN ? " s" : " sn");
  }
  var REF_TR = { direct: "Doğrudan", internal: "Site içi", search: "Arama motoru", social: "Sosyal medya", other: "Diğer siteler" };
  function visitsView(c) {
    var body = h("div", null, AVF.skeleton(3)), seg = h("div", { class: "fseg", role: "group", "aria-label": "Dönem" });
    function paintSeg() { AVF.mount(seg, [[1, "Bugün"], [7, "7 gün"], [30, "30 gün"], [90, "90 gün"]].map(function (x) { return h("button", { type: "button", "data-days": String(x[0]), class: x[0] === vdays ? "on" : "", "aria-pressed": String(x[0] === vdays), onclick: function () { vdays = x[0]; paintSeg(); load(); } }, x[1]); })); }
    paintSeg();
    AVF.mount(c, h("h2", { class: "ptitle" }, AVF.icon("chart"), " Ziyaret Analizi"),
      h("p", { class: "hint", style: "margin:-4px 0 12px", text: "Yalnız çerez bildiriminde ölçüme izin veren ziyaretçiler sayılır; sekme arka plandayken geçen süre sayılmaz. IP ve sorgu dizesi saklanmaz; kayıtlar 90 gün sonra silinir." }), seg, body);
    function load() {
      AVF.mount(body, AVF.skeleton(3));
      api("GET", "/analytics?days=" + vdays).then(function (d) {
        var sm = d.summary, tile = function (icon, label, val, sub) { return h("div", { class: "card ftile" }, h("span", { class: "tile" }, AVF.icon(icon)), h("div", null, h("small", { text: label }), h("b", { "data-notr": "", text: String(val) }), sub ? h("small", { "data-notr": "", text: sub }) : null)); };
        if (!sm.views) return AVF.mount(body, AVF.state("chart", "Bu dönemde ölçüm yok", "Ziyaretçiler ölçüme izin verdikçe veriler burada görünür."), funnelView(d));
        var maxH = Math.max.apply(null, d.hours.map(function (x) { return x.views; }).concat([1])), H = {}; d.hours.forEach(function (x) { H[x.h] = x.views; });
        AVF.mount(body,
          h("div", { class: "fstat-g" }, tile("eye", "Görüntülenme", sm.views), tile("refresh", "Oturum", sm.sessions), tile("users", "Giriş yapmış üye", sm.members),
            tile("clock", "Toplam süre", dur(sm.total_ms)), tile("pulse", "Sayfa başına ort.", dur(sm.avg_ms)), tile("phone", "Mobil", Math.round(sm.mobile / Math.max(1, sm.views) * 100) + "%", (AVF.lang === "en" ? "desktop " : "masaüstü ") + sm.desktop + " · " + (AVF.lang === "en" ? "mobile " : "mobil ") + sm.mobile)),
          funnelView(d),
          h("div", { class: "vgrid" },
            h("section", { class: "card vcard" }, h("h3", { text: "Ziyaret saatleri" }), h("div", { class: "vhours", role: "img", "aria-label": "Saatlere göre görüntülenme" }, Array.from({ length: 24 }, function (_, i) {
              var v = H[i] || 0; return h("div", { class: "vh", title: i + ":00 · " + v }, h("i", { style: "height:" + Math.round(v / maxH * 100) + "%" }), i % 3 === 0 ? h("small", { "data-notr": "", text: String(i) }) : h("small", { text: "" }));
            }))),
            h("section", { class: "card vcard" }, h("h3", { text: "Nereden geldiler" }), h("ul", { class: "vrefs" }, d.refs.filter(function (r) { return r.ref !== "internal"; }).map(function (r) { return h("li", null, h("span", { text: REF_TR[r.ref] || r.ref }), h("b", { "data-notr": "", text: String(r.sessions) })); })))),
          h("section", { class: "card vcard" }, h("h3", { text: "Sayfalar — nerede ne kadar vakit geçirildi" }), h("div", { class: "tbl-w" }, h("table", { class: "t stackm" },
            h("thead", null, h("tr", null, ["Sayfa", "Görüntülenme", "Oturum", "Toplam süre", "Ortalama"].map(function (x) { return h("th", { text: x }); }))),
            h("tbody", null, d.pages.map(function (p) { return h("tr", null, h("td", { "data-l": "Sayfa" }, h("code", { "data-notr": "", text: p.path })), h("td", { "data-l": "Görüntülenme", "data-notr": "", text: String(p.views) }), h("td", { "data-l": "Oturum", "data-notr": "", text: String(p.sessions) }), h("td", { "data-l": "Toplam süre", text: dur(p.total_ms) }), h("td", { "data-l": "Ortalama", text: dur(p.avg_ms) })); }))))),
          h("section", { class: "card vcard" }, h("h3", { text: "Üyeler — kim ne kadar vakit geçirdi" }), d.members.length ? h("div", { class: "tbl-w" }, h("table", { class: "t stackm" },
            h("thead", null, h("tr", null, ["Üye", "Oturum", "Toplam süre", "En çok vakit", "Son görülme", "Cihaz"].map(function (x) { return h("th", { text: x }); }))),
            h("tbody", null, d.members.map(function (m) { return h("tr", null, h("td", { "data-l": "Üye" }, h("b", { "data-notr": "", text: m.full_name }), h("small", { class: "sub", "data-notr": "", text: "@" + m.username }), m.coaching ? h("span", { class: "chip lime", text: "Koçluk üyesi" }) : null),
              h("td", { "data-l": "Oturum", "data-notr": "", text: String(m.sessions) }), h("td", { "data-l": "Toplam süre", text: dur(m.total_ms) }), h("td", { "data-l": "En çok vakit" }, h("code", { "data-notr": "", text: m.top_path || "—" })),
              h("td", { "data-l": "Son görülme", text: AVF.fmtDateTime(m.last_seen) }), h("td", { "data-l": "Cihaz", text: m.device === "mobile" ? "Mobil" : "Masaüstü" })); }))))
            : h("p", { class: "hint", text: "Bu dönemde giriş yapmış üye ölçümü yok." })),
          h("section", { class: "card vcard" }, h("h3", { text: "Son oturumlar — nasıl gezindi" }), h("ul", { class: "vsess" }, d.sessions.map(function (x) {
            return h("li", null, h("div", { class: "vs-h" }, h("b", { "data-notr": "", text: x.username ? "@" + x.username : "" }), x.username ? null : h("b", { text: "Misafir" }),
              h("small", { text: AVF.fmtDateTime(x.started) + " · " + (x.device === "mobile" ? "Mobil" : "Masaüstü") + " · " + (REF_TR[x.ref] || REF_TR.internal) + " · " + dur(x.total_ms) })),
              h("ol", { class: "vs-p" }, x.paths.map(function (pp, i) { return h("li", null, h("code", { "data-notr": "", text: pp }), h("small", { text: dur(x.durations[i]) })); })));
          }))));
      }, function (e) { err(body, e); });
    }
    load();
  }

  // Paket → satın alma hunisi (ölçüme izin veren oturumlar) + tüm siparişlerin sonucu (izinden bağımsız)
  function pct(a, b) { return b ? Math.round(a / b * 100) : 0; }
  function funnelView(d) {
    var f = d.funnel || {}, o = d.orders || {};
    var steps = [["Ölçülen oturum", f.sessions], ["Paketler sayfasını gördü", f.packages], ["Paket seçti (sipariş penceresi)", f.selected], ["Sipariş oluşturdu", f.ordered], ["Ödemesi onaylandı", f.paid]];
    var top = Math.max(1, f.sessions || 0);
    return h("div", { class: "vgrid" },
      h("section", { class: "card vcard", id: "avf-funnel" }, h("h3", { text: "Paketler → satın alma dönüşümü" }),
        h("p", { class: "hint", text: "Ölçüme izin veren oturumlar. Her adım oturum başına bir kez sayılır; oran bir önceki adıma göredir." }),
        h("div", { class: "fun" }, steps.map(function (st, i) {
          var v = st[1] || 0, prev = i ? steps[i - 1][1] || 0 : null;
          return h("div", { class: "fun-r" }, h("span", { class: "fun-l", text: st[0] }), h("b", { "data-notr": "", text: String(v) }),
            h("span", { class: "fun-b" }, h("i", { style: "width:" + Math.max(v ? 2 : 0, Math.round(v / top * 100)) + "%" })),
            h("small", { "data-notr": "", text: i ? "%" + pct(v, prev) : "" }));
        })),
        f.packages ? h("p", { class: "hint", "data-notr": "", text: AVF.t("Paketleri görenlerin satın alma oranı") + ": %" + pct(f.paid || 0, f.packages) }) : null),
      h("section", { class: "card vcard", id: "avf-orders" }, h("h3", { text: "Sipariş sonuçları (tüm siparişler)" }),
        h("p", { class: "hint", text: "Bu dönemde oluşturulan siparişler; ölçüm izninden bağımsızdır." }),
        h("ul", { class: "vrefs" }, [["Oluşturulan", o.created], ["Ödenen", o.paid], ["Ödeme bekleyen", o.waiting], ["Ödenmeden kapanan", o.lost]].map(function (r, i) {
          return h("li", null, h("span", { text: r[0] }), h("b", { "data-notr": "", text: String(r[1] || 0) + (i && o.created ? " · %" + pct(r[1] || 0, o.created) : "") }));
        }))));
  }

  // ---------- yönetici: DENETİM KAYDI (arama, filtre, her kaydın ayrıntısı) ----------
  var ACTION_TR = { member_block: "Üye engellendi", member_ban: "Süreli yasak", member_unblock: "Engel kaldırıldı", member_perma_ban: "Kalıcı yasak (üye silindi)", member_forum_set: "Forum seviyesi / rolü",
    user_role_set: "Yetki değişikliği", member_access_set: "Plan bölümü erişimi", assignment_set: "Uzman ataması", assignment_remove: "Uzman ataması kaldırıldı", order_delivery_set: "Teslim durumu", journal_share_on: "Gelişim paylaşımı açıldı (üye)", journal_share_off: "Gelişim paylaşımı kapatıldı (üye)", journal_trend_view: "Üyenin gelişim grafiği görüntülendi",
    ticket_reply: "Destek yanıtı", ticket_close: "Destek talebi çözüldü", profile_update: "Kişisel bilgi güncellendi", profile_delete: "Kişisel bilgi silindi", password_reset: "Şifre sıfırlandı", account_locked: "Hesap kilitlendi",
    forum_topic_create: "Forum: konu açıldı", forum_post_edit_mod: "Forum: mesaj düzenlendi (moderatör)", forum_post_hide: "Forum: mesaj kaldırıldı", forum_post_restore: "Forum: mesaj geri getirildi",
    forum_topic_pin: "Forum: konu sabitlendi", forum_topic_unpin: "Forum: sabitleme kaldırıldı", forum_topic_lock: "Forum: konu kilitlendi", forum_topic_unlock: "Forum: kilit açıldı", forum_topic_move: "Forum: konu taşındı",
    forum_topic_kind: "Forum: konu türü değişti", forum_topic_hide: "Forum: konu kaldırıldı", forum_topic_restore: "Forum: konu geri getirildi", forum_report_uphold: "Forum: şikâyet haklı bulundu", forum_report_dismiss: "Forum: şikâyet reddedildi",
    forum_ban: "Forum: üye uzaklaştırıldı", forum_unban: "Forum: uzaklaştırma kaldırıldı", forum_category_update: "Forum: kategori güncellendi",
    plan_create: "Plan oluşturuldu", plan_update: "Plan güncellendi", plan_publish: "Plan yayınlandı", plan_unpublish: "Plan yayından kaldırıldı", plan_archive: "Plan arşivlendi", plan_delete: "Plan silindi", order_paid: "Sipariş ödendi" };
  function auditView(c) {
    var list = h("div"), more = h("div", { style: "margin-top:12px" }), last = null, acts = [["", "Tümü"]];
    var bar = filterBar([
      { key: "q", type: "search", label: "Ara", icon: "list", placeholder: "Kişi, kullanıcı adı, hedef, IP veya ayrıntı" },
      { key: "action", type: "select", label: "İşlem", icon: "bolt", options: acts },
      { key: "from", type: "date", label: "Başlangıç", icon: "calendar" }, { key: "to", type: "date", label: "Bitiş", icon: "calendar" }], function () { load(false); });
    AVF.mount(c, h("h2", { class: "ptitle" }, AVF.icon("list"), " Denetim kaydı"), bar, list, more);
    api("GET", "/audit/actions").then(function (rows) {
      var sel2 = bar.querySelectorAll("select")[0];
      rows.forEach(function (r) { sel2.appendChild(h("option", { value: r.action, text: (ACTION_TR[r.action] || r.action) + " (" + r.n + ")" })); });
    }, function () {});
    function load(append) {
      var v = bar.values; if (!append) { AVF.mount(list, AVF.skeleton(3)); last = null; }
      var p = Object.keys(v).filter(function (k) { return v[k]; }).map(function (k) { return k + "=" + encodeURIComponent(v[k]); });
      if (append && last) p.push("before=" + encodeURIComponent(last));
      api("GET", "/audit" + (p.length ? "?" + p.join("&") : "")).then(function (rows) {
        if (!append) AVF.mount(list, rows.length ? h("div", { class: "stack" }) : AVF.state("list", "Kayıt yok", "Filtrelere uyan kayıt bulunamadı."));
        var box = list.firstChild; rows.forEach(function (r) { if (box && box.appendChild) box.appendChild(auditRow(r)); });
        last = rows.length ? rows[rows.length - 1].created_at : last;
        AVF.mount(more, rows.length === 100 ? h("button", { class: "btn ghost sm", type: "button", onclick: function () { load(true); } }, AVF.icon("plus", "bico"), "Daha eski kayıtları yükle") : null);
      }, function (e) { err(list, e); });
    }
    function auditRow(r) {
      var d = r.details || {}, keys = Object.keys(d);
      return AVF.accordion({ icon: /member_|user_role/.test(r.action) ? "shield" : /ticket/.test(r.action) ? "headset" : /order/.test(r.action) ? "tag" : /plan/.test(r.action) ? "list" : "bolt",
        title: (ACTION_TR[r.action] || r.action), sub: AVF.fmtDateTime(r.created_at) + " · " + (r.actor_name ? r.actor_name + (r.actor_username ? " (@" + r.actor_username + ")" : "") : AVF.t("Sistem")) + (r.target_name ? " → " + r.target_name : ""), subData: true,
        content: [h("div", { class: "kv" }, kv("clock", "Zaman", AVF.fmtFull ? AVF.fmtFull(r.created_at) : AVF.fmtDateTime(r.created_at)), kv("user", "İşlemi yapan", r.actor_name ? r.actor_name + (r.actor_username ? " (@" + r.actor_username + ")" : "") + (r.actor_role ? " · " + (ROLES[r.actor_role] || r.actor_role) : "") : "Sistem"),
          kv("bolt", "İşlem kodu", r.action), kv("tag", "Hedef türü", r.target_type), kv("id", "Hedef", r.target_name ? r.target_name + (r.target_username ? " (@" + r.target_username + ")" : "") : r.target_id), kv("globe", "IP adresi", r.ip_address)),
          keys.length ? h("div", { class: "card", style: "padding:12px;margin-top:10px;background:var(--paper)" }, h("b", { text: "Ayrıntılar" }), h("dl", { class: "adl" }, keys.map(function (k) {
            var val = d[k]; return [h("dt", { "data-notr": "", text: k }), h("dd", { "data-notr": "", text: typeof val === "object" ? JSON.stringify(val) : String(val) })];
          }))) : null] });
    }
    load(false);
  }
  // ---------- açılış ----------
  function boot() {
    shell();
    AVF.mount(view, h("div", { class: "wrap section" }, AVF.skeleton(3)));
    api("GET", "/me").then(function (r) {
      me = r;
      if (me.role !== "admin") return render();
      // menü sayaçları: teslim bekleyen sipariş ve yanıt bekleyen destek talebi
      Promise.all([api("GET", "/due-plans").catch(function () { return []; }), api("GET", "/support/summary").catch(function () { return { tickets: 0 }; }), api("GET", "/checkins/summary").catch(function () { return { open: 0 }; })]).then(function (x) {
        navCount = { orders: x[0].length, tickets: x[1].tickets || 0, checkins: x[2].open || 0 }; render();
      });
    }, function (e) {
      var d = e.data || {};
      AVF.mount(view, h("div", { class: "wrap section" }, d.requiresTotpSetup
        ? AVF.state("shield", "Google Authenticator kurulumu gerekli", "Uzman ve yönetici paneli için iki adımlı doğrulama zorunludur. Hesap ayarlarından etkinleştirip tekrar deneyin.", h("a", { class: "btn", href: "/panel/hesap" }, "Hesap ayarlarına git"))
        : AVF.state("lock", "Panele erişilemedi", AVF.errText(e), h("a", { class: "btn", href: "/" }, "Ana sayfa"))));
    });
  }
  AVF.onSessionEnd = function () { location.href = "/"; };
  boot();
})();
