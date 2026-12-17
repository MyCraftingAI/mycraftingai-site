/*
 * MyCraftingAI admin console.
 *
 * Uses the signed-in session cookie. The server answers 404 to anyone who
 * isn't an admin, so this page only ever shows data to admins. Every change
 * made here is written to the server's activity log.
 */
(function () {
  "use strict";
  var api = window.MCA.api, esc = window.MCA.escapeHtml;
  var A = api.admin;
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }

  var PLAN_ORDER = ["free", "builder", "pro", "studio", "enterprise"];
  var PLAN_COLOR = { free: "#6e6e7a", builder: "#8aa0ff", pro: "#4f63f5", studio: "#3dd68c", enterprise: "#f5b74a" };
  var STATUS_CHIPS = [
    ["", "Everyone"], ["paid", "Paying"], ["owes", "Owes Coins"], ["app", "Has the app"], ["no_app", "No app yet"], ["ai_paused", "AI paused"], ["disabled", "Disabled"],
    ["verified", "Verified"], ["unverified", "Unverified"], ["2fa", "2-step on"], ["custom_limit", "Custom limit"],
    ["google", "Google sign-in"], ["noted", "Has note"], ["admin", "Admins"],
    ["deleted_admin", "Deleted by admin", "gone"], ["deleted_self", "Deleted by user", "gone"]
  ];
  var ACTION_COLOR = {
    pause_ai: "#f5b74a", resume_ai: "#3dd68c", email: "#8aa0ff", broadcast: "#8aa0ff", delete_user: "#f2555a",
    set_active: "#f2555a", set_plan: "#4f63f5", bonus_tokens: "#3dd68c", clear_debt: "#3dd68c", bonus_removed: "#f5b74a", daily_limit: "#4f63f5"
  };
  var TEMPLATES = {
    welcome: ["Welcome to MyCraftingAI, {name}",
      "Hi {name},\n\nThanks for joining MyCraftingAI! You're on the {plan} plan.\n\nOpen the app, create a project and describe the mod you want - the AI writes the code, textures and everything in between. Your projects stay in normal folders on your PC.\n\nIf you get stuck, just reply to this email.\n\nHappy building!\nThe MyCraftingAI team"],
    feature: ["New in MyCraftingAI: ",
      "Hi {name},\n\nWe just shipped something new: \n\nUpdate the app (it updates itself on the next start) and give it a try.\n\nAs always, tell us what you think - just reply.\n\nThe MyCraftingAI team"],
    maintenance: ["Scheduled maintenance on ",
      "Hi {name},\n\nWe'll be doing planned maintenance on [date] from [time] to [time] UTC. During this window, AI requests and sign-in may be unavailable for a few minutes.\n\nYour projects are stored on your PC and aren't affected.\n\nThanks for your patience,\nThe MyCraftingAI team"],
    upgrade: ["More Coins for your builds, {name}",
      "Hi {name},\n\nYou've been building a lot on the {plan} plan - nice work!\n\nIf you're running into the daily limit, Builder, Pro and Studio give you far more Coins every month. Compare plans at https://mycraftingai.com/#pricing\n\nThe MyCraftingAI team"],
    support: ["Re: your MyCraftingAI question",
      "Hi {name},\n\nThanks for reaching out.\n\n\n\nIf anything else comes up, just reply to this email.\n\nBest,\nMyCraftingAI Support"]
  };

  var state = {
    view: "dashboard", me: null, days: 30, senders: [], userRange: "30d",
    users: { page: 1, pages: 1, query: "", plan: "", status: "", sort: "new", rows: [] },
    selected: {}, ev: { page: 1, pages: 1, action: "" },
    msg: { mode: "direct" }, user: null, tab: "overview", range: savedRange(), period: null
  };

  /* ---------------------------------------------------------- date range */
  /* One date picker for Dashboard, Insights, Ads and Revenue; the choice is remembered. */
  function savedRange() {
    try {
      var r = JSON.parse(localStorage.getItem("mca_admin_range") || "null");
      if (r && r.key && (r.key !== "custom" || (r.start && r.end))) return r;
    } catch (e) { /* private mode */ }
    return { key: "month" };
  }
  var RANGES = [["today", "Today"], ["7d", "7 days"], ["30d", "30 days"], ["month", "This month"], ["last_month", "Last month"],
    ["year", "This year"], ["all", "All time"], ["custom", "Custom"]];
  /* ------------------------------------------------ time zone of the charts */
  /* Every chart, table and "today" number is in the admin's time zone (this computer's, or
     the one picked in the clock chip). api.js adds it to each request with ?range=. */
  var TZ = window.MCA_TZ || { get: function () { return "UTC"; }, browser: function () { return "UTC"; }, set: function () {}, custom: function () { return false; } };
  function tzName() { return TZ.get(); }
  /** "Baku" from "Asia/Baku"; "UTC" stays "UTC". */
  function tzCity(zone) {
    zone = zone || tzName();
    return zone === "UTC" ? "UTC" : zone.split("/").pop().replace(/_/g, " ");
  }
  /** "UTC+4", "UTC−3:30", "UTC" - the zone's offset right now. */
  function tzOffset(zone) {
    zone = zone || tzName();
    try {
      var part = new Intl.DateTimeFormat("en-US", { timeZone: zone, timeZoneName: "shortOffset" }).formatToParts(new Date())
        .filter(function (x) { return x.type === "timeZoneName"; })[0];
      var text = part ? part.value.replace("GMT", "UTC") : "UTC";
      return text === "UTC" ? "UTC" : text.replace("-", "−");
    } catch (e) { return "UTC"; }
  }
  /** "Baku time (UTC+4)" or "UTC". */
  function tzLabel() {
    var zone = tzName();
    return zone === "UTC" ? "UTC" : tzCity(zone) + " time (" + tzOffset(zone) + ")";
  }
  /** Short, for chart tooltips: "Baku time" / "UTC". */
  function tzTag() { return tzName() === "UTC" ? "UTC" : tzCity() + " time"; }
  /** The wall clock in the charts' zone: "17:11". */
  function tzClock(at) {
    try {
      return new Intl.DateTimeFormat("en-GB", { timeZone: tzName(), hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(at || new Date());
    } catch (e) { return (at || new Date()).toISOString().slice(11, 16); }
  }
  /** Today's date in the charts' zone as YYYY-MM-DD. */
  function tzToday() {
    try {
      return new Intl.DateTimeFormat("en-CA", { timeZone: tzName(), year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
    } catch (e) { return new Date().toISOString().slice(0, 10); }
  }
  /** 00:00 UTC (the Free plan refill) on the admin's clock: "04:00 Baku time"; "" when the zone is UTC. */
  function utcMidnightHere() {
    if (tzName() === "UTC") return "";
    var d = new Date(); d.setUTCHours(24, 0, 0, 0);
    return tzClock(d) + " " + tzTag();
  }
  function refillText() {
    var here = utcMidnightHere();
    return "00:00 UTC" + (here ? " (" + here + ")" : "");
  }
  function zoneList() {
    var list = [];
    try { list = Intl.supportedValuesOf("timeZone").slice(); } catch (e) { list = []; }
    [TZ.browser(), tzName(), "UTC"].forEach(function (z) { if (z && list.indexOf(z) < 0) list.unshift(z); });
    return list;
  }
  function clockChip() {
    return '<button type="button" class="ad-clock" data-tz-open aria-haspopup="dialog" title="Days and hours in every chart and table use this clock. Click to change.">' +
      '<span class="ad-clock-ic" aria-hidden="true">🕒</span><b data-clock>' + esc(tzClock()) + "</b>" +
      '<span data-clock-zone>' + esc(tzLabel()) + "</span></button>";
  }
  function tickClocks() {
    var now = tzClock(), label = tzLabel();
    $$("[data-clock]").forEach(function (el) { el.textContent = now; });
    $$("[data-clock-zone]").forEach(function (el) { el.textContent = label; });
  }
  setInterval(tickClocks, 15000);
  function pickZone() {
    var current = tzName(), mine = TZ.browser();
    ask({
      title: "Clock for charts and tables",
      text: "Days start at midnight on this clock, and hour bars show this clock's hours. It's saved in this browser only. This computer is on " + tzCity(mine) + " (" + tzOffset(mine) + ").",
      fields: [{ name: "zone", label: "Time zone", type: "select", value: TZ.custom() ? current : "",
                 options: [["", "This computer: " + mine + " (" + tzOffset(mine) + ")"]].concat(zoneList().map(function (z) {
                   return [z, z.replace(/_/g, " ") + " (" + tzOffset(z) + ")"];
                 })) }],
      ok: "Use this clock"
    }).then(function (v) {
      if (!v) return;
      TZ.set(v.zone || "");
      tickClocks();
      toast("Charts now use " + tzLabel() + ".");
      setRange(state.range);
      if (state.user && state.tab === "overview") miniChart(state.user);
    });
  }
  document.addEventListener("click", function (e) {
    if (e.target.closest && e.target.closest("[data-tz-open]")) { e.preventDefault(); pickZone(); }
  });

  function rangeQuery() {
    var r = state.range;
    return "range=" + encodeURIComponent(r.key) + (r.key === "custom" ? "&start=" + encodeURIComponent(r.start) + "&end=" + encodeURIComponent(r.end) : "");
  }
  function isoDay(d) { return d.toISOString().slice(0, 10); }
  function renderRangePickers() {
    var r = state.range, today = tzToday();
    var first = r.start || today.slice(0, 8) + "01";
    $$("[data-range-picker]").forEach(function (host) {
      host.innerHTML = '<div class="ad-seg ad-range-seg" role="group" aria-label="Date range">' + RANGES.map(function (x) {
        return '<button type="button" data-range-key="' + x[0] + '"' + (r.key === x[0] ? ' class="on" aria-pressed="true"' : ' aria-pressed="false"') + ">" + x[1] + "</button>";
      }).join("") + "</div>" +
        '<div class="ad-range-custom"' + (r.key === "custom" || host.dataset.customOpen ? "" : " hidden") + ">" +
          '<input class="input" type="date" data-range-start max="' + today + '" value="' + esc(first) + '" aria-label="From">' +
          '<span class="ad-muted">to</span>' +
          '<input class="input" type="date" data-range-end max="' + today + '" value="' + esc(r.end || today) + '" aria-label="To">' +
          '<button type="button" class="btn btn-sm" data-range-apply>Apply</button></div>' +
        '<div class="ad-range-foot"><div class="ad-range-label" data-range-label>' + esc(periodLine(state.period)) + "</div>" + clockChip() + "</div>";
    });
  }
  /** "This month (December) · 1 Dec 2026 – 3 Dec 2026"; a custom range shows its dates once. */
  function periodLine(p) {
    if (!p) return "";
    return p.key === "custom" ? rangeDates(p) : p.label + " · " + rangeDates(p);
  }
  /** Short words for KPI lines: "this month", "last 7 days", or the dates of a custom range. */
  function spanText(p) {
    if (!p) return "";
    return { today: "today", "7d": "last 7 days", "30d": "last 30 days", month: "this month", last_month: "last month",
      year: "this year", all: "all time" }[p.key] || rangeDates(p);
  }
  function rangeDates(p) {
    var f = function (iso) { return new Date(iso + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }); };
    return p.start === p.end ? f(p.start) : f(p.start) + " – " + f(p.end);
  }
  /** The server's answer for the picked dates: shown under every picker. */
  function notePeriod(p) {
    if (!p) return;
    state.period = p;
    $$("[data-range-label]").forEach(function (el) { el.textContent = periodLine(p); });
  }
  function setRange(r) {
    state.range = r;
    try { localStorage.setItem("mca_admin_range", JSON.stringify(r)); } catch (e) { /* private mode */ }
    state.period = null;
    renderRangePickers();
    var reload = { dashboard: loadDashboard, insights: loadInsights, ads: loadAds, revenue: loadRevenue }[state.view];
    if (reload) reload();
  }
  /** Long ranges: one bar per month instead of hundreds of thin days. */
  function bucketDays(days, peakKeys) {
    if (days.length <= 92) return days;
    var out = [], idx = {};
    days.forEach(function (d) {
      var m = d.day.slice(0, 7), row = idx[m];
      if (!row) {
        row = idx[m] = { day: new Date(m + "-01T00:00:00Z").toLocaleDateString("en-GB", { month: "short", year: "numeric", timeZone: "UTC" }), month: true };
        out.push(row);
      }
      Object.keys(d).forEach(function (k) {
        if (k === "day" || typeof d[k] !== "number") return;
        row[k] = (peakKeys || []).indexOf(k) >= 0 ? Math.max(row[k] || 0, d[k]) : (row[k] || 0) + d[k];
      });
    });
    return out;
  }

  /** A chart bucket in words: "7 Dec 2026 · 17:00–18:00 Baku time" (hour) or "Mon 7 Dec 2026" (day).
      The keys are already on the admin's clock, so they are only formatted here (as UTC = as they are). */
  function bucketLabel(key, month) {
    if (month || !key) return key;
    var hour = /^(\d{4}-\d{2}-\d{2})T(\d{2}):00$/.exec(key);
    var d = new Date((hour ? hour[1] : key) + "T00:00:00Z");
    if (isNaN(d)) return key;
    if (hour) {
      var h = Number(hour[2]), pad = function (n) { return (n < 10 ? "0" : "") + n + ":00"; };
      return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) + " · " + pad(h) + "–" + pad((h + 1) % 24) + " " + tzTag();
    }
    return d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  }
  /** Short axis tick: "13:00", "7 Dec" or "Dec 2026". */
  function axisLabel(row) {
    if (row.month) return row.day;
    var hour = /T(\d{2}):00$/.exec(row.day || "");
    if (hour) return hour[1] + ":00";
    var d = new Date(row.day + "T00:00:00Z");
    return isNaN(d) ? row.day : d.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
  }
  function per(granularity, monthly) { return granularity === "hour" ? "hour" : monthly ? "month" : "day"; }

  /* -------------------------------------------------------------- helpers */
  function num(n) { return n == null ? "-" : Number(n).toLocaleString("en-US"); }
  function money(n, cents) { return "$" + Number(n || 0).toLocaleString("en-US", { minimumFractionDigits: cents === false ? 0 : 2, maximumFractionDigits: cents === false ? 0 : 2 }); }
  /** ``2,000`` / ``12.5`` / ``0.042`` - an amount of Coins. */
  function coinText(c) {
    var v = Number(c || 0), s = Math.abs(v);
    return v.toLocaleString("en-US", { maximumFractionDigits: s >= 100 ? 1 : s >= 1 ? 2 : 3 });
  }
  /** Provider cost in US dollars: cents for big sums, more digits for tiny ones. */
  function dollars(v) {
    var n = Number(v || 0), a = Math.abs(n);
    return "$" + n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: a >= 10 ? 2 : a >= 0.1 ? 3 : 4 });
  }
  /** Token counts short: 950, 12.4K, 3.1M. */
  function tokenCount(n) {
    var v = Number(n || 0);
    function short(x, unit, big) { return (x).toFixed(big ? 0 : 1).replace(/\.0$/, "") + unit; }
    if (v >= 1e9) return short(v / 1e9, "B", v >= 1e11);
    if (v >= 1e6) return short(v / 1e6, "M", v >= 1e8);
    if (v >= 1e3) return short(v / 1e3, "K", v >= 1e5);
    return String(Math.round(v));
  }
  /** Ledger units (milli-coins - what the server counts usage in) as Coins. */
  function fmt(units) { return units == null ? "-" : coinText(Number(units) / 1000); }
  function tokens(n) { return n == null ? "Unlimited" : fmt(n) + " Coins"; }
  function since(iso) {
    if (!iso) return "never";
    var s = (Date.now() - new Date(iso)) / 1000;
    if (s < 60) return "just now";
    if (s < 3600) return Math.floor(s / 60) + "m ago";
    if (s < 86400) return Math.floor(s / 3600) + "h ago";
    var d = Math.floor(s / 86400);
    if (d < 30) return d + "d ago";
    return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  }
  function when(iso) {
    if (!iso) return "-";
    return new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  }
  /** Small desktop icon before the name: green = has signed in to the app, red = not yet. */
  var APP_ICON = '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="1.5" y="2.5" width="13" height="8.5" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M5.5 14h5M8 11v3" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
  function appBadge(u) {
    var has = !!u.appSince;
    var label = has ? "Uses the desktop app (since " + new Date(u.appSince).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) + ")" : "Hasn't signed in to the desktop app yet";
    return '<span class="ad-app ' + (has ? "yes" : "no") + '" title="' + esc(label) + '" aria-label="' + esc(label) + '" role="img">' + APP_ICON + "</span>";
  }
  /** The desktop app version they last used ("v1.1.21"); amber when the download page has a newer one. */
  function appVer(u) {
    if (!u.appVersion) return "";
    var latest = state.latestApp || "", old = latest && versionBelow(u.appVersion, latest);
    var seen = u.appVersionAt ? " - last seen " + new Date(u.appVersionAt).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "";
    var tip = "Desktop app v" + u.appVersion + seen + (old ? " - older than the download page (v" + latest + ")" : latest ? " - up to date" : "");
    return '<span class="ad-ver' + (old ? " old" : "") + '" title="' + esc(tip) + '">v' + esc(u.appVersion) + "</span>";
  }
  /** Country flag (assets/flags, from the address they last used); a faint box when not known yet. */
  var REGION_NAMES = null;
  function countryName(code) {
    try { REGION_NAMES = REGION_NAMES || new Intl.DisplayNames(["en"], { type: "region" }); return REGION_NAMES.of(code) || code; }
    catch (e) { return code; }
  }
  function flag(u) {
    var code = String(u.country || "").toUpperCase();
    if (!/^[A-Z]{2}$/.test(code)) return '<i class="ad-flag none" title="Country not known yet - it fills in the next time they use the site or app"></i>';
    var name = countryName(code);
    return '<img class="ad-flag" src="assets/flags/' + code.toLowerCase() + '.svg" alt="' + esc(name) + '" title="' + esc(name) + '" loading="lazy" width="18" height="13.5">';
  }
  function initial(u) { return esc(((u.username || u.email || "?").charAt(0) || "?").toUpperCase()); }
  function errText(e) { return (e && e.message) || "Something went wrong."; }
  function toast(msg, isErr) {
    if (isErr && state.quiet) return;  // a background refresh that failed: the next one tries again
    var t = $("[data-toast]");
    t.textContent = msg; t.className = "ad-toast show" + (isErr ? " err" : "");
    clearTimeout(t._t); t._t = setTimeout(function () { t.className = "ad-toast"; }, isErr ? 4200 : 2600);
  }
  function busy(btn, on, label) {
    if (!btn) return;
    if (on) { btn.dataset.idle = btn.innerHTML; btn.disabled = true; btn.innerHTML = '<span class="spinner" aria-hidden="true"></span>' + esc(label || "Working"); }
    else { btn.disabled = false; if (btn.dataset.idle) btn.innerHTML = btn.dataset.idle; }
  }
  /** Run an API call from a button: spinner, toast, error message. */
  function run(btn, promise, okMsg, label) {
    busy(btn, true, label);
    return promise.then(function (r) { busy(btn, false); if (okMsg) toast(okMsg); return r; },
      function (e) { busy(btn, false); toast(errText(e), true); return new Promise(function () {}); });
  }

  /**
   * Confirmation dialog. fields: [{name, label, type, value, placeholder, options}]
   * Resolves with the values, or null when cancelled.
   */
  function ask(o) {
    return new Promise(function (resolve) {
      var m = $("[data-modal]"), form = $("[data-modal-form]"), ok = $("[data-modal-ok]");
      $("[data-modal-title]").textContent = o.title;
      $("[data-modal-text]").textContent = o.text || "";
      $("[data-modal-text]").hidden = !o.text;
      form.innerHTML = (o.fields || []).map(function (f) {
        if (f.type === "select") {
          return '<label>' + esc(f.label) + '<select name="' + f.name + '">' + f.options.map(function (op) {
            return '<option value="' + esc(op[0]) + '"' + (String(op[0]) === String(f.value || "") ? " selected" : "") + ">" + esc(op[1]) + "</option>";
          }).join("") + "</select></label>";
        }
        if (f.type === "checkbox") {
          return '<label class="ad-check"><input type="checkbox" name="' + f.name + '"' + (f.value ? " checked" : "") + "> " + esc(f.label) + "</label>";
        }
        if (f.type === "textarea") {
          return '<label>' + esc(f.label) + '<textarea name="' + f.name + '" placeholder="' + esc(f.placeholder || "") + '">' + esc(f.value || "") + "</textarea></label>";
        }
        return '<label>' + esc(f.label) + '<input class="input" name="' + f.name + '" type="' + (f.type || "text") + '" value="' + esc(f.value == null ? "" : f.value) + '" placeholder="' + esc(f.placeholder || "") + '"></label>';
      }).join("");
      form.hidden = !(o.fields && o.fields.length);
      ok.textContent = o.ok || "Confirm";
      ok.className = "btn " + (o.danger ? "btn-danger" : "btn-primary");
      m.hidden = false;
      var first = $("input, textarea, select", form); if (first) setTimeout(function () { first.focus(); }, 30);
      function values() {
        var out = {};
        $$("[name]", form).forEach(function (el) { out[el.name] = el.type === "checkbox" ? el.checked : el.value; });
        return out;
      }
      function close(result) {
        m.hidden = true; ok.onclick = null; $("[data-modal-cancel]").onclick = null; m.onclick = null; document.removeEventListener("keydown", key);
        resolve(result);
      }
      function key(e) { if (e.key === "Escape") close(null); if (e.key === "Enter" && e.target.tagName !== "TEXTAREA") { e.preventDefault(); submit(); } }
      function submit() {
        var v = values();
        if (o.confirmText && v.confirm !== o.confirmText) { toast('Type "' + o.confirmText + '" to confirm.', true); return; }
        close(v);
      }
      ok.onclick = submit;
      $("[data-modal-cancel]").onclick = function () { close(null); };
      m.onclick = function (e) { if (e.target === m) close(null); };
      document.addEventListener("keydown", key);
    });
  }

  /* ------------------------------------------------------------- routing */
  function go(view, push) {
    state.view = view;
    $$("[data-nav]").forEach(function (b) { b.classList.toggle("on", b.dataset.nav === view); });
    $$("[data-view]").forEach(function (s) { s.hidden = s.dataset.view !== view; });
    $("[data-side]").classList.remove("open");
    if (push !== false && location.hash !== "#" + view) history.replaceState(null, "", "#" + view);
    if (view === "dashboard") loadDashboard();
    if (view === "insights") loadInsights();
    if (view === "ads") loadAds();
    if (view === "revenue") loadRevenue();
    if (view === "settings") loadSettings();
    if (view === "server") loadServer();
    if (view === "pricing") loadPricing();
    if (view === "gifts") loadGifts();
    if (view === "users") loadUsers();
    if (view === "messages") loadMessages();
    if (view === "activity") loadEvents();
    if (view === "system") loadSystem();
    if (view === "community" && window.MCA.adminCommunity) window.MCA.adminCommunity.load();
    if (view === "learning" && window.MCA.adminLearning) window.MCA.adminLearning.load();
    if (view === "ai" && window.MCA.adminAi) window.MCA.adminAi.load();
    if (view === "sponsors" && window.MCA.adminSponsors) window.MCA.adminSponsors.load();
    if (view === "discord" && window.MCA.adminDiscord) window.MCA.adminDiscord.load();
    if (view === "messages" && window.MCA.adminPopups) window.MCA.adminPopups.load();
    window.scrollTo(0, 0);
  }

  /* ----------------------------------------------------------- dashboard */
  function kpi(k, v, s, warn) {
    return '<div class="ad-card ad-kpi' + (warn ? " warn" : "") + '"><div class="k">' + esc(k) + '</div><div class="v">' + esc(v) + '</div><div class="s">' + esc(s) + "</div></div>";
  }

  function loadDashboard() {
    $("[data-today]").textContent = "Live numbers · " + new Date(tzToday() + "T12:00:00Z").toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }) + " · " + tzLabel();
    if (!$("[data-range-picker] .ad-seg")) renderRangePickers();
    A.overview(rangeQuery()).then(function (o) {
      var u = o.users, t = o.tokens, keys = o.providerKeys || {}, p = o.period || {}, span = spanText(p.range);
      notePeriod(p.range);
      $("[data-count-users]").textContent = num(u.total);
      $("[data-kpis]").innerHTML = [
        kpi("Users", num(u.total), (u.onlineNow != null ? num(u.onlineNow) + " online now · " : "") + num(u.verified) + " verified"),
        kpi("New sign-ups", num(p.signups), span),
        kpi("Active accounts", num(p.active), "used the website or app · " + span),
        kpi("On a paid plan", num(u.paying), (u.subscribed != null
          ? num(u.subscribed) + " subscribed · " + num(Math.max(0, u.paying - u.subscribed)) + " given by an admin"
          : (u.total ? Math.round(u.paying / u.total * 100) + "% of all users" : "-")) + (p.newPaying ? " · +" + num(p.newPaying) + " new" : "")),
        kpi("Coins spent", coinText(p.coins != null ? p.coins : 0), num(p.requests) + " AI requests · " + num(p.aiUsers) + " users · " + tokenCount((p.provider || {}).tokens) + " tokens · " + fmt(t.allTime) + " all-time"),
        kpi("AI keys", num(keys.active || 0) + " active", num(keys.degraded || 0) + " need attention · " + num(keys.disabled || 0) + " off", (keys.degraded || 0) > 0 || !(keys.active > 0))
      ].join("");
      var usersSub = $("[data-kpis] .ad-kpi .s");  // "N online now" keeps itself current (presenceTick)
      if (usersSub && u.onlineNow != null) usersSub.innerHTML = '<span data-online-now>' + num(u.onlineNow) + "</span> online now · " + esc(num(u.verified)) + " verified";
      var total = 0; PLAN_ORDER.forEach(function (p) { total += o.plans[p] || 0; });
      $("[data-planbar]").innerHTML = PLAN_ORDER.map(function (p) {
        var c = o.plans[p] || 0; return c ? '<i style="width:' + (c / Math.max(1, total) * 100) + "%;background:" + PLAN_COLOR[p] + '" title="' + p + ": " + c + '"></i>' : "";
      }).join("");
      $("[data-planlist]").innerHTML = PLAN_ORDER.filter(function (p) { return o.plans[p] != null; }).map(function (p) {
        return '<div><span class="ad-dot" style="background:' + PLAN_COLOR[p] + '"></span><span style="text-transform:capitalize">' + p + "</span><span>" + num(o.plans[p]) + "</span></div>";
      }).join("");
      var attn = [
        ["ai_paused", "AI paused", u.aiPaused], ["disabled", "Disabled accounts", u.disabled],
        ["unverified", "Unverified emails", u.total - u.verified], ["2fa", "Using 2-step verification", u.twoFactor],
        ["admin", "Admins", u.admins]
      ];
      $("[data-attn]").innerHTML = attn.map(function (a) {
        return '<button data-goto-status="' + a[0] + '">' + esc(a[1]) + "<b>" + num(a[2]) + "</b></button>";
      }).join("");
      fillPlanFilter(o.plans);
      renderProviderSpend(p, o.providerAllTime, span);
    }, function (e) { toast(errText(e), true); });
    loadCharts();
    loadGlance();
  }

  /** Third KPI row: what the AI provider billed, the tokens behind it and how well Coins match it. */
  function renderProviderSpend(p, all, span) {
    var host = $("[data-kpis3]");
    if (!host) return;
    var v = p.provider || {}, a = all || {}, rate = v.usdPer1000Coins || a.usdPer1000Coins;
    state.coinRate = rate || state.coinRate;
    var sync = v.syncPercent, off = sync != null && Math.abs(sync - 100) > 2;
    var syncText = sync == null ? "-" : (sync >= 99.95 && sync <= 100.05 ? "100%" : sync.toFixed(1) + "%");
    var syncSub = sync == null
      ? "No calls with a recorded AI cost " + span
      : "The AI provider billed " + dollars(v.measuredUsd) + " for calls whose Coins are worth " + dollars(v.measuredUsd / (sync / 100)) + " · " + span;
    host.innerHTML = [
      kpi("Spent on AI", dollars(v.usd), (v.estimatedUsd > 0.00005 ? "≈ " + dollars(v.estimatedUsd) + " of it estimated from Coins (before costs were recorded) · " : "") + span + " · " + dollars(a.usd) + " all-time"),
      kpi("AI tokens", tokenCount(v.tokens), tokenCount(v.inputTokens) + " in (" + tokenCount(v.cachedTokens) + " cached) · " + tokenCount(v.outputTokens) + " out · " + span + " · " + tokenCount(a.tokens) + " all-time"),
      kpi("Coins vs AI cost", syncText, syncSub + (rate ? " · 1,000 Coins = $" + Number(rate).toFixed(2) + " (100 Coins = $" + (rate / 10).toFixed(3) + ")" : ""), off)
    ].join("");
    var cards = host.querySelectorAll(".ad-kpi");
    if (cards[2]) cards[2].title = "100% means the Coins charged and the AI provider bill match exactly. Above 100%: the AI provider cost more than the Coins charged (for example a broken stream charged an estimate). Below 100%: Coins charged a little more (each call is rounded up).";
  }

  /** Second KPI row: downloads, app users, ad unlocks, revenue and switches. */
  function loadGlance() {
    var host = $("[data-kpis2]");
    var bal = A.balance(false).catch(function () { return null; });
    var q = rangeQuery();
    Promise.all([A.insights(q), A.rewards(q), A.revenue(q), A.config(), bal]).then(function (r) {
      var ins = r[0], rw = r[1], rev = r[2], cfg = r[3].values, b = r[4], rec = rev.received;
      var span = spanText(ins.period);
      var granted = rw.funnel.build.granted + rw.funnel.textures.granted;
      var off = [];
      if (cfg.ai_global_pause) off.push("AI paused");
      if (!cfg.signups_open) off.push("sign-ups closed");
      if (!cfg.rewards_enabled) off.push("ad unlocks off");
      host.innerHTML = [
        kpi("Downloads", num(ins.downloads.started), span + " · " + num(ins.github.total) + " on GitHub in total"),
        kpi("App users", num(ins.active.inRange != null ? ins.active.inRange : ins.active.mau), num(ins.active.dau) + " today · " + span),
        kpi("Ad unlocks", num(granted), (rw.completion == null ? "no unlock requests" : rw.completion + "% completed") + " · " + span),
        kpi("Revenue received", rec ? usd(rec.net) : "-", rec ? usd(rec.gross) + " paid · " + usd(rec.fees) + " Dodo fees · " + span
          : money(rev.mrr) + " / month running · Dodo's report unavailable"),
        kpi("AI provider balance", b ? balanceText(b) : "-", b ? (b.low ? "running low - top up soon" : "remaining credit right now") : "couldn't check", !!(b && b.low)),
        kpi("Service", off.length ? "Attention" : "All on", off.length ? off.join(" · ") : "AI, sign-ups and ad unlocks running", !!off.length)
      ].join("");
      updateSwitchBadge(cfg);
    }, function () { host.innerHTML = ""; });
  }

  function updateSwitchBadge(cfg) {
    var badge = $("[data-switch-badge]");
    if (badge) badge.hidden = !(cfg.ai_global_pause || !cfg.signups_open || !cfg.rewards_enabled);
  }

  /** Horizontal bar list: rows = [[label, value, color, title]]. */
  function bars(rows, suffix) {
    var max = Math.max.apply(null, rows.map(function (r) { return r[1]; }).concat([1]));
    return rows.map(function (r) {
      return '<div class="ad-bar" title="' + esc(r[3] || "") + '"><span>' + esc(r[0]) + '</span><div class="track"><i style="width:' +
        (r[1] / max * 100).toFixed(1) + "%;background:" + (r[2] || "#4f63f5") + '"></i></div><b>' + num(r[1]) + (suffix || "") + "</b></div>";
    }).join("") || '<div class="ad-empty">No data yet.</div>';
  }

  function userCell(u) {
    return '<div class="ad-user-cell"><b>' + esc(u.username || "-") + "</b><span>" + esc(u.email || "") + "</span></div>";
  }

  function downloadBlob(blob, name) {
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
  }

  /* ------------------------------------------------------------ insights */
  var THINK_COLOR = { none: "#6e6e7a", low: "#8aa0ff", normal: "#4f63f5", high: "#3dd68c" };
  function loadInsights() {
    if (!$("[data-view=insights] [data-range-picker] .ad-seg")) renderRangePickers();
    if (!state.quiet) $("[data-ins-kpis]").innerHTML = '<div class="ad-skel"></div>';
    A.insights(rangeQuery()).then(function (d) {
      var dl = d.downloads, act = d.active, span = d.period ? spanText(d.period) : d.range + " days";
      notePeriod(d.period);
      d.days = bucketDays(d.days);
      var signups = d.days.reduce(function (s, x) { return s + x.signups; }, 0);
      var ai = d.days.reduce(function (s, x) { return s + x.aiRequests; }, 0);
      $("[data-ins-kpis]").innerHTML = [
        kpi("Downloads", num(dl.started), num(dl.views) + " page views · " + (dl.conversion == null ? "-" : dl.conversion + "% started")),
        kpi("Left during countdown", num(dl.paused), "visitors who switched away at least once"),
        kpi("New accounts", num(signups), span),
        kpi("App users", num(act.inRange != null ? act.inRange : act.mau), "used the desktop app · " + span),
        kpi("Today / week / month", num(act.dau) + " / " + num(act.wau) + " / " + num(act.mau), "active app accounts (rolling)"),
        kpi("AI requests", num(ai), num(d.features.textures) + " from Texture Studio")
      ].join("");
      var dlSub = $("[data-ins-dl-sub]");
      if (dlSub) dlSub.textContent = "Download page views and installer downloads started, per " + per(d.granularity, d.days.length && d.days[0].month) + " (" + tzLabel() + ")";
      chart($("[data-ins-dl]"), d.days, "downloads", "downloadViews", function (x) {
        return "<b>" + x.day + "</b><br>" + num(x.downloads) + " downloads · " + num(x.downloadViews) + " page views<br>" + num(x.signups) + " new accounts";
      }, "#3dd68c", "#8aa0ff");
      chart($("[data-ins-active]"), act.daily, "active", null, function (x) { return "<b>" + x.day + "</b><br>" + num(x.active) + " active accounts"; }, "#8aa0ff");
      $("[data-ins-versions]").innerHTML = bars(act.versions.map(function (v, i) { return ["v" + v.version, v.users, i === 0 ? "#3dd68c" : "#4f63f5"]; }), " users");
      var tTotal = 0; Object.keys(d.thinking).forEach(function (k) { tTotal += d.thinking[k]; });
      $("[data-ins-thinking]").innerHTML = bars(["none", "low", "normal", "high"].map(function (k) {
        return [k.charAt(0).toUpperCase() + k.slice(1), d.thinking[k], THINK_COLOR[k], tTotal ? Math.round(d.thinking[k] / tTotal * 100) + "%" : ""];
      }));
      $("[data-ins-features]").innerHTML =
        '<div class="r"><span>Mod Assistant requests</span><b>' + num(d.features.code) + "</b></div>" +
        '<div class="r"><span>Texture Studio requests</span><b>' + num(d.features.textures) + "</b></div>" +
        '<div class="r"><span>3D Studio requests</span><b>' + num(d.features.models || 0) + "</b></div>" +
        '<div class="r"><span>Version Converter requests</span><b>' + num(d.features.convert || 0) + "</b></div>";
      renderFeatureCoins(d.featureCoins, span);
      $("[data-ins-top]").innerHTML = d.topUsers.length ? d.topUsers.map(function (u) {
        return '<div class="r link" data-open-user="' + esc(u.id) + '">' + userCell(u) + '<span><b>' + fmt(u.tokens) + '</b><br><span class="ad-muted" style="font-size:12px">' + num(u.requests) + " req · " + esc(u.plan) + "</span></span></div>";
      }).join("") : '<div class="ad-empty">No AI use in this period.</div>';
      renderGithub(d.github);
    }, function (e) { toast(errText(e), true); });
  }

  var FEATURE_NAMES = { assistant: "Mod Assistant", model: "3D Studio", texture: "Texture Studio",
                        converter: "Version Converter", background: "Background tasks" };
  var FEATURE_SHORT = { assistant: "Assistant", model: "3D Studio", texture: "Textures",
                        converter: "Converter", background: "Background" };
  /** Insights: Coins, requests and accounts per app feature (``featureCoins`` from the server). */
  function renderFeatureCoins(rows, days) {
    var box = $("[data-ins-feature-coins]"), list = $("[data-ins-feature-rows]");
    if (!box || !list) return;
    if (!rows) {  // older server: no per-feature ledger yet
      box.innerHTML = list.innerHTML = '<div class="ad-empty">Needs the latest server update.</div>';
      return;
    }
    var total = rows.reduce(function (s, r) { return s + Number(r.coins || 0); }, 0);
    $("[data-ins-fc-sub]").textContent = coinText(total) + " Coins charged · " + (typeof days === "number" ? "last " + days + " days" : days);
    var sorted = rows.slice().sort(function (a, b) { return b.coins - a.coins; });
    box.innerHTML = total ? bars(sorted.map(function (r) {
      return [FEATURE_SHORT[r.feature] || r.feature, Math.round(Number(r.coins || 0)), "#4f63f5",
              total ? Math.round(r.coins / total * 100) + "% of all Coins" : ""];
    }), " Coins") : '<div class="ad-empty">No AI use in this period.</div>';
    list.innerHTML = sorted.map(function (r) {
      var avg = r.requests ? coinText(r.coins / r.requests) + " / request" : "-";
      return '<div class="r"><span>' + esc(FEATURE_NAMES[r.feature] || r.feature) + '<br><span class="ad-muted" style="font-size:12px">' +
        num(r.users) + (r.users === 1 ? " account" : " accounts") + " · " + avg + '</span></span><b class="ad-mono">' +
        num(r.requests) + " req</b></div>";
    }).join("");
  }

  /** User drawer: the account's Coins per feature (today ... all time). */
  function featureTable(fu) {
    if (!fu || !fu.periods) return "";
    var periods = ["today", "week", "month", "lastMonth", "all"], heads = ["Today", "Week", "Month", "Last month", "All time"];
    var body = (fu.features || Object.keys(FEATURE_NAMES)).map(function (f) {
      return "<tr><td>" + esc(FEATURE_NAMES[f] || f) + "</td>" + periods.map(function (p) {
        var c = (fu.periods[p] || {})[f] || { coins: 0, requests: 0 };
        return '<td title="' + num(c.requests) + ' requests">' + (c.coins ? coinText(c.coins) : "-") + "</td>";
      }).join("") + "</tr>";
    }).join("");
    return '<div class="ad-card"><h3>Coins by feature</h3><p class="ad-sub">UTC days · weeks start on Monday' +
      (fu.since ? " · tracked since " + esc(fu.since) : "") + "</p>" +
      '<div style="overflow-x:auto"><table class="ad-table ad-fu"><thead><tr><th>Feature</th>' +
      heads.map(function (h) { return "<th>" + h + "</th>"; }).join("") + "</tr></thead><tbody>" + body + "</tbody></table></div></div>";
  }

  function renderGithub(g) {
    $("[data-gh-sub]").textContent = g.error ? g.error : num(g.total) + " installer downloads in total · " + (g.repo || "");
    $("[data-gh-list]").innerHTML = (g.releases || []).length ? g.releases.slice(0, 8).map(function (r) {
      return '<div class="r"><span><b style="color:var(--text)">' + esc(r.name || r.tag) + '</b> <span style="font-size:12px">' + (r.published ? since(r.published) : "") + "</span></span><b class=\"ad-mono\">" + num(r.downloads) + "</b></div>";
    }).join("") : '<div class="ad-empty">' + esc(g.error || "No releases yet.") + "</div>";
  }

  /* ----------------------------------------------------------- ads & unlocks */
  var EVENT_TEXT = { requested: "asked for", started: "started watching for", granted: "unlocked", spent: "used", limit: "hit the daily limit for", admin: "was given" };
  function loadAds() {
    if (!$("[data-view=ads] [data-range-picker] .ad-seg")) renderRangePickers();
    A.rewards(rangeQuery()).then(function (d) {
      notePeriod(d.period);
      d.daily = bucketDays(d.daily);
      var f = d.funnel, granted = f.build.granted + f.textures.granted, requested = f.build.requested + f.textures.requested;
      $("[data-ads-kpis]").innerHTML = [
        kpi("Unlocks granted", num(granted), num(f.build.granted) + " Build & Run · " + num(f.textures.granted) + " Texture"),
        kpi("Requested in app", num(requested), (d.completion == null ? "-" : d.completion + "%") + " completed"),
        kpi("Sponsors vs ours", num(d.sources.sponsor || 0) + " / " + num(d.sources.house), "unlocks with sponsor banners / our notices only"),
        kpi("Build & Runs used", num(f.build.spent), num(d.live.creditsWaiting) + " unlocked but not used yet"),
        kpi("Live right now", num(d.live.textures + d.live.build), num(d.live.textures) + " Texture · " + num(d.live.build) + " Build passes"),
        kpi("Daily limit reached", num(f.build.limit + f.textures.limit), "times someone wanted more", f.build.limit + f.textures.limit > 0)
      ].join("");
      d.daily.forEach(function (x) { x.granted = x.buildGranted + x.texturesGranted; });
      var adsTitle = $("[data-ads-chart-title]");
      if (adsTitle) adsTitle.textContent = "Unlocks per " + per(d.period && d.period.granularity, d.daily.length && d.daily[0].month);
      chart($("[data-ads-chart]"), d.daily, "granted", "requested", function (x) {
        return "<b>" + x.day + "</b><br>" + num(x.buildGranted) + " Build & Run · " + num(x.texturesGranted) + " Texture<br>" + num(x.requested) + " requested · " + num(x.pageViews) + " page views";
      });
      function stage(label, value, top, color) {
        return '<div class="step"><span class="lbl">' + esc(label) + '</span><span class="val">' + num(value) + (top ? " · " + Math.round(value / top * 100) + "%" : "") +
          '</span><div class="track"><i style="width:' + (top ? Math.min(100, value / top * 100) : 0) + "%;background:" + color + '"></i></div></div>';
      }
      $("[data-ads-funnel]").innerHTML = '<div class="ad-funnel">' + ["build", "textures"].map(function (k) {
        var x = f[k], top = Math.max(1, x.requested);
        return "<h4>" + (k === "build" ? "Build & Run" : "Texture Studio") + "</h4>" +
          stage("Asked in the app", x.requested, top, "#8aa0ff") + stage("Started watching", x.started, top, "#4f63f5") +
          stage("Unlocked", x.granted, top, "#3dd68c") + (k === "build" ? stage("Used to build", x.spent, top, "#f5b74a") : "");
      }).join("") + "</div>";
      $("[data-ads-top]").innerHTML = d.topUsers.length ? d.topUsers.map(function (u) {
        return '<tr data-open-user="' + esc(u.id) + '" style="cursor:pointer"><td>' + userCell(u) + "</td><td>" + num(u.build) + "</td><td>" + num(u.textures) + '</td><td class="ad-muted">' + since(u.last) + "</td></tr>";
      }).join("") : '<tr><td colspan="4"><div class="ad-empty">No unlocks in this period.</div></td></tr>';
      $("[data-ads-feed]").innerHTML = d.recent.length ? d.recent.map(function (ev) {
        var color = ev.event === "granted" ? "#3dd68c" : ev.event === "limit" ? "#f5b74a" : ev.event === "admin" ? "#8a5cf6" : "#4f63f5";
        var what = ev.kind === "build" ? "Build & Run" : "Texture Studio";
        return '<div class="ad-ev"><i style="background:' + color + '"></i><div><div><a href="#users/' + esc(ev.userId) + '" data-open-user="' + esc(ev.userId) + '">' + esc(ev.username || ev.email) + "</a> " +
          esc(EVENT_TEXT[ev.event] || ev.event) + " " + what + (ev.source ? ' <span class="ad-tag info">' + esc(ev.source === "house" ? "our notices" : ev.source === "sponsor" ? "sponsors" : ev.source === "google" ? "Google (old)" : ev.source) + "</span>" : "") +
          '</div></div><time title="' + esc(when(ev.at)) + '">' + since(ev.at) + "</time></div>";
      }).join("") : '<div class="ad-empty">Nothing yet.</div>';
    }, function (e) { toast(errText(e), true); });
  }

  /* -------------------------------------------------------------- revenue */
  var SUB_TAG = { active: "good", pending: "info", past_due: "warn", on_hold: "bad", cancelling: "warn", cancelled: "bad",
                  expired: "bad", paused: "warn", failed: "bad" };
  /** Plain-language subscription states for the revenue tables. */
  var SUB_LABEL = { active: "Active", pending: "Starting", past_due: "Payment due", on_hold: "On hold - payment failed",
                    cancelling: "Cancelling", cancelled: "Cancelled", expired: "Ended", paused: "Paused",
                    failed: "Payment failed - never started" };
  /* Payment safety net (billing watchdog) on the Revenue page. */
  var WD_KIND = { restored: ["good", "Coins given back"], month: ["good", "Paid month applied"], state: ["info", "Status copied from Dodo"] };
  function renderWatchdog(d) {
    var last = d.lastRun, c = (last && last.counts) || {};
    var badge = $("[data-wd-badge]");
    if (badge) { badge.hidden = !d.fixesThisWeek; badge.textContent = d.fixesThisWeek || ""; badge.title = "Payment safety net fixes in the last 7 days"; }
    var lastText = !last ? "Not run yet - the first check runs about 2 minutes after the server starts"
      : last.error ? "Failed " + since(last.at) + " (" + last.error + "); it tries again in 30 minutes"
      : since(last.at) + " · checked " + num(c.checked || 0) + " subscription" + (c.checked === 1 ? "" : "s") + " with Dodo · " +
        num((c.zeroed || 0) + (c.months || 0) + (c.states || 0)) + " fixed";
    $("[data-wd-state]").innerHTML =
      '<div class="r"><span>Last check</span><span>' + esc(lastText) + "</span></div>" +
      '<div class="r"><span>Next check</span><span>' + (d.nextRunAt ? esc(when(d.nextRunAt)) : "within 30 minutes") + "</span></div>" +
      (d.dodoConnected ? "" : '<div class="r"><span>Dodo</span><span class="ad-tag warn">Not connected: only paid months showing 0 Coins are checked</span></div>');
    $("[data-wd-events]").innerHTML = d.events.length ? d.events.map(function (e) {
      var k = WD_KIND[e.kind] || ["info", e.kind];
      var who = e.username || e.email ? esc(e.username || "-") + (e.email ? " · " + esc(e.email) : "") : "account " + esc(e.userId || "-");
      return '<div class="ad-ev"' + (e.userId ? ' data-open-user="' + esc(e.userId) + '" style="cursor:pointer"' : "") + '><i></i><div><span class="ad-tag ' + k[0] + '">' + esc(k[1]) + "</span> " + esc(e.text) +
        '<div class="who">' + who + (e.subscriptionId ? " · " + esc(e.subscriptionId) : "") + "</div></div><time>" + esc(since(e.at)) + "</time></div>";
    }).join("") : '<div class="ad-empty">Nothing needed fixing. Payments and Coins are in step with Dodo.</div>';
  }
  function loadWatchdog() {
    return A.watchdog().then(renderWatchdog).catch(function () {
      $("[data-wd-state]").innerHTML = '<div class="ad-empty">The safety net status couldn\'t be read right now.</div>';
    });
  }

  function loadRevenue() {
    loadWatchdog();
    if (!$("[data-view=revenue] [data-range-picker] .ad-seg")) renderRangePickers();
    A.revenue(rangeQuery()).then(function (r) {
      var c = r.counts, running = c.active + c.pastDue, f = r.fees || {}, rec = r.received;
      var cents = function (v) { return usd(v || 0); };
      var label = r.period ? r.period.label : "This month", span = r.period ? spanText(r.period) : "this month", tp = r.topups || {};
      notePeriod(r.period);
      $("[data-rev-received-title]").textContent = "Received at Dodo · " + label;
      $("[data-rev-kpis]").innerHTML = [
        kpi("Monthly revenue", money(r.mrr), num(running) + " running subscription" + (running === 1 ? "" : "s") + " · before Dodo's fees"),
        kpi("Yours after fees", money(r.netMrr != null ? r.netMrr : r.mrr), "estimate: Dodo keeps about " + (f.estimatePercent || 6) + "% + $0.40 per payment"),
        kpi("Received", rec ? cents(rec.net) : "-", rec ? cents(rec.gross) + " paid · " + cents(rec.fees) + " Dodo fees" + (rec.refunds ? " · " + cents(rec.refunds) + " refunds" : "") + " · " + span : "Dodo's report isn't available right now"),
        kpi("Subscribers", num(running), (c.cancelling ? num(c.cancelling) + " cancelling · " : "") + (r.arpu ? money(r.arpu) + " average per month" : "no subscribers yet")),
        kpi("New subscriptions", "+" + num(r.newThisMonth), num(r.cancelledThisMonth) + " cancelled · " + num(tp.count || 0) + " top-up" + (tp.count === 1 ? "" : "s") + " sold · " + span),
        kpi("Payment problems", num(c.pastDue), c.pastDue ? "renewals Dodo is retrying" : "all renewals paid", c.pastDue > 0)
      ].join("");
      $("[data-rev-plans]").innerHTML = r.byPlan.length
        ? bars(r.byPlan.map(function (p) { return [p.name + " (" + p.subscribers + ")", Math.round(p.mrr), PLAN_COLOR[p.plan]]; })).replace(/<b>([\d,]+)<\/b>/g, "<b>$$$1</b>")
        : '<div class="ad-empty">No running subscriptions yet.</div>';
      // What Dodo really took in this month: payments, its fees, refunds and what's left.
      $("[data-rev-received]").innerHTML = rec ?
        '<div class="r"><span>Customers paid (' + num(rec.payments) + " payment" + (rec.payments === 1 ? "" : "s") + ")</span><b>" + cents(rec.gross) + "</b></div>" +
        '<div class="r"><span>Dodo fees</span><b>−' + cents(rec.fees) + "</b></div>" +
        (rec.refunds ? '<div class="r"><span>Refunds and disputes</span><b>−' + cents(rec.refunds) + "</b></div>" : "") +
        '<div class="r"><span><b>Yours (before payout)</b></span><b>' + cents(rec.net) + "</b></div>" +
        '<div class="r"><span class="ad-muted">Dodo\'s fee per payment</span><span class="ad-muted">' + (f.basePercent || 4) + "% + $0.40, +" + (f.internationalPercent || 1.5) + "% for non-US cards, +" + (f.subscriptionPercent || 0.5) + "% on subscriptions</span></div>"
        : '<div class="ad-empty">Dodo\'s balance report couldn\'t be read right now. Try again in a minute.</div>';
      var current = r.subscriptions.filter(function (s) { return s.phase !== "ended"; });
      var ended = r.subscriptions.filter(function (s) { return s.phase === "ended"; });
      var per = function (s) { return s.interval === "year" ? " / year" : " / month"; };
      $("[data-rev-subs]").innerHTML = current.length ? current.map(function (s) {
        var price = s.price == null ? "-" : "$" + Number(s.price).toFixed(2) + '<span class="ad-muted">' + per(s) + "</span>";
        var older = s.priceSource !== "list" && s.listPrice != null && s.price != null && Math.abs(s.listPrice - s.price) >= 0.005;
        var next = s.status === "cancelling" || s.status === "cancelled" ? "Ends " + when(s.endsAt) : when(s.renewsAt);
        return '<tr data-open-user="' + esc(s.userId) + '" style="cursor:pointer"><td>' + userCell(s) + '</td><td><span class="ad-tag paid">' + esc(s.planName) + "</span>" + (s.interval === "year" ? ' <span class="ad-tag info">yearly</span>' : "") + "</td>" +
          '<td><span class="ad-tag ' + (SUB_TAG[s.status] || "plan") + '">' + esc(SUB_LABEL[s.status] || s.status) + "</span></td>" +
          "<td>" + price + (older ? '<div class="ad-muted" style="font-size:12px">price today: $' + Number(s.listPrice).toFixed(2) + "</div>" : "") +
            (s.priceSource === "list" ? '<div class="ad-muted" style="font-size:12px">estimate until Dodo reports a payment</div>' : "") + "</td>" +
          "<td>" + next + '</td><td class="ad-muted">' + since(s.created) + "</td></tr>";
      }).join("") : '<tr><td colspan="6"><div class="ad-empty">No running subscriptions. They appear here as soon as someone subscribes.</div></td></tr>';
      $("[data-rev-ended-box]").hidden = !ended.length;
      $("[data-rev-ended-title]").textContent = "Ended subscriptions (" + ended.length + ")";
      $("[data-rev-ended]").innerHTML = ended.map(function (s) {
        return '<tr data-open-user="' + esc(s.userId) + '" style="cursor:pointer"><td>' + userCell(s) + '</td><td><span class="ad-tag plan">' + esc(s.planName) + "</span></td>" +
          '<td><span class="ad-tag ' + (SUB_TAG[s.status] || "plan") + '">' + esc(SUB_LABEL[s.status] || s.status) + "</span></td>" +
          "<td>" + (s.lastPaid != null ? "$" + Number(s.lastPaid).toFixed(2) : '<span class="ad-muted">-</span>') + "</td>" +
          "<td>" + (s.endsAt ? when(s.endsAt) : '<span class="ad-muted">-</span>') + '</td><td class="ad-muted">' + since(s.created) + "</td></tr>";
      }).join("");
      var foot = [];
      if (r.complimentary) foot.push(num(r.complimentary) + " account" + (r.complimentary === 1 ? " has" : "s have") + " a paid plan given by an admin (no payments, not counted here).");
      if (r.testHidden) foot.push(num(r.testHidden) + " subscription" + (r.testHidden === 1 ? "" : "s") + " from Dodo's test mode are kept for the record but left out of every figure.");
      if (r.mrrEstimated) foot.push(num(r.mrrEstimated) + " subscription" + (r.mrrEstimated === 1 ? " is" : "s are") + " counted at the list price until Dodo reports its payment.");
      $("[data-rev-foot]").textContent = foot.join(" ");
    }, function (e) { toast(errText(e), true); });
  }

  /* -------------------------------------------------------- live settings */
  var REWARD_FIELDS = [
    ["reward_texture_minutes", "Texture Studio time per ad", "minutes"],
    ["reward_build_pass_minutes", "Build pass per ad (launch + fixes)", "minutes"],
    ["reward_min_seconds", "Visible watching required", "seconds"],
    ["reward_build_daily", "Build & Run unlocks per account per day", "per day"],
    ["reward_texture_daily", "Texture unlocks per account per day", "per day"]
  ];
  function toggleRow(name, title, sub, on, danger) {
    return '<div class="r"><span><b style="color:var(--text);display:block">' + esc(title) + '</b><span style="font-size:12.5px">' + esc(sub) + "</span></span>" +
      '<label class="ad-toggle' + (danger ? " danger" : "") + '"><input type="checkbox" data-cfg-bool="' + name + '"' + (on ? " checked" : "") + '><i></i></label></div>';
  }
  function loadSettings() {
    A.config().then(renderSettings, function (e) { toast(errText(e), true); });
    loadLegal();
  }

  /* ------------------------------------------------- Terms & Privacy version */
  function loadLegal() {
    A.legal().then(renderLegal, function (e) {
      var box = $("[data-cfg-legal]");
      if (box) box.innerHTML = '<p class="ad-muted">' + esc(errText(e)) + "</p>";
    });
  }
  function renderLegal(d) {
    var box = $("[data-cfg-legal]");
    if (!box) return;
    var l = d.legal || {};
    var share = d.users ? Math.round(d.accepted / d.users * 100) : 100;
    box.innerHTML =
      '<div class="ad-status on"><span class="ic">●</span><div><b>Current version: ' + esc(l.version || "-") + "</b><span>" +
        (l.publishedAt ? "Published " + when(l.publishedAt) : "Original version") + " · " + num(d.accepted) + " of " + num(d.users) +
        " accounts agreed (" + share + "%)" + (d.pending ? " · " + num(d.pending) + " will be asked next time they sign in or open the app" : "") + "</span></div></div>" +
      (l.summary ? '<div class="ad-hint" style="white-space:pre-line">Last “what changed” note: ' + esc(l.summary) + "</div>" : "") +
      '<div class="ad-rows" style="margin:6px 0 14px">' + LEGAL_DOCS.map(function (doc) {
        return '<div class="r"><span>' + esc(doc[1]) + '</span><span class="ad-inline" style="gap:10px"><span class="ad-muted" data-legal-date="' + doc[0] + '">…</span>' +
          '<a class="btn btn-ghost btn-sm" href="' + doc[0] + '" target="_blank" rel="noopener">Open ↗</a></span></div>';
      }).join("") + "</div>" +
      '<div class="ad-hint">After you edit terms.html or privacy.html and the website is live, publish a new version here: everyone sees the note below and must accept again before AI features work.</div>' +
      '<label>What changed (shown to everyone in the agreement prompt)<textarea class="input" rows="3" maxlength="600" style="min-height:90px" data-legal-summary placeholder="e.g. We clarified who owns AI-generated mods and how long usage logs are kept."></textarea></label>' +
      '<div class="ad-row-actions" style="margin-top:-4px"><button class="btn btn-ghost btn-sm" type="button" data-legal-suggest>Use the suggested note for this update</button></div>' +
      '<label class="ad-check"><input type="checkbox" data-legal-notify> Also email every verified account about the update (recommended for important changes)</label>' +
      '<div class="ad-row-actions"><button class="btn btn-primary" data-legal-publish>Publish new version</button></div>';
    LEGAL_DOCS.forEach(function (doc) {
      fetch(doc[0], { cache: "no-store" }).then(function (r) { return r.text(); }).then(function (html) {
        var m = html.match(/class="updated">\s*(?:Effective|Last updated)\s*([^<]+)</i);
        var cell = $('[data-legal-date="' + doc[0] + '"]');
        if (cell) cell.textContent = m ? "Effective " + m[1].trim() : "Live";
      }, function () { /* the page still opens */ });
    });
  }
  var LEGAL_DOCS = [["terms.html", "Terms of Service"], ["privacy.html", "Privacy Policy"], ["community-rules.html", "Community rules"]];
  var LEGAL_SUGGESTED = "New: a clear section on how AI processing works (what is sent, Auto-fix logs, no training on your work, " +
    "random IDs instead of your name or email), Dodo Payments as our payment provider and merchant of record, and virus scanning " +
    "of every file shared in The Workshop. Sign-up now confirms you are 13 or older and accept the Community rules.";
  document.addEventListener("click", function (e) {
    if (!e.target.closest("[data-legal-suggest]")) return;
    var box = $("[data-legal-summary]");
    if (box) { box.value = LEGAL_SUGGESTED; box.focus(); }
  });
  function renderSettings(c) {
    var v = c.values, f = c.fields;
    state.cfg = c;
    updateSwitchBadge(v);
    $("[data-cfg-switches]").innerHTML =
      toggleRow("ai_global_pause", "Maintenance: pause AI for everyone", v.ai_global_pause ? "ON - AI requests are refused (admins still work)" : "Off", v.ai_global_pause, true) +
      toggleRow("signups_open", "Allow new sign-ups", v.signups_open ? "Open - email and Google sign-ups work" : "Closed - existing users can still sign in", v.signups_open) +
      toggleRow("rewards_enabled", "Ad unlocks for Free accounts", v.rewards_enabled ? "On - Build & Run and Texture Studio can be unlocked" : "Off - Free accounts see the upgrade option only", v.rewards_enabled);
    $("[data-cfg-text=ai_pause_message]").value = v.ai_pause_message || "";
    $("[data-cfg-rewards]").innerHTML = REWARD_FIELDS.map(function (r) {
      var meta = f[r[0]] || {};
      var isDefault = v[r[0]] === meta.default;
      return '<div class="ad-num"><span>' + esc(r[1]) + "<small>" + esc(r[2]) + " · " + meta.min + "-" + meta.max + (isDefault ? " · default" : " · default " + meta.default) + "</small></span>" +
        '<input class="input" type="number" min="' + meta.min + '" max="' + meta.max + '" value="' + esc(v[r[0]]) + '" data-cfg-num="' + r[0] + '">' +
        '<span class="ad-row-actions"><button class="btn btn-sm" data-cfg-save-num="' + r[0] + '">Save</button>' +
        (isDefault ? "" : '<button class="btn btn-ghost btn-sm" data-cfg-reset="' + r[0] + '">Default</button>') + "</span></div>";
    }).join("");
    renderLook(v, f);
    var a = v.announcement || {};
    var where = a.where || ["site", "app"];
    $("[data-cfg-ann]").innerHTML =
      (v.announcement ? '<div class="ad-status on"><span class="ic">●</span><div><b>Live now</b><span>Shown on ' + esc(where.join(" and ").replace("site", "the website").replace("app", "the app")) + (a.until ? " until " + when(a.until) : "") + "</span></div></div>" : "") +
      '<label>Text<input class="input" data-ann-text maxlength="300" value="' + esc(a.text || "") + '" placeholder="e.g. New: thinking modes are here - pick None, Low, Normal or High under the message box."></label>' +
      '<div class="ad-inline" style="gap:10px;flex-wrap:wrap"><label style="flex:1;min-width:150px">Style<select data-ann-level>' +
        [["info", "Information (blue)"], ["success", "Good news (green)"], ["warning", "Warning (amber)"]].map(function (o) { return '<option value="' + o[0] + '"' + (a.level === o[0] ? " selected" : "") + ">" + o[1] + "</option>"; }).join("") +
      '</select></label><label style="flex:1;min-width:150px">Show until (optional)<input class="input" type="datetime-local" data-ann-until value="' + esc((a.until || "").slice(0, 16)) + '"></label></div>' +
      '<div class="ad-inline" style="gap:10px;flex-wrap:wrap"><label style="flex:2;min-width:200px">Link (optional)<input class="input" data-ann-link value="' + esc(a.link || "") + '" placeholder="https://… or /index.html#pricing"></label>' +
      '<label style="flex:1;min-width:120px">Link text<input class="input" data-ann-linktext maxlength="40" value="' + esc(a.linkText || "") + '" placeholder="Learn more"></label></div>' +
      '<div class="ad-inline" style="gap:18px"><label class="ad-check"><input type="checkbox" data-ann-where="site"' + (where.indexOf("site") >= 0 ? " checked" : "") + "> Website banner</label>" +
      '<label class="ad-check"><input type="checkbox" data-ann-where="app"' + (where.indexOf("app") >= 0 ? " checked" : "") + "> Message in the app</label></div>" +
      '<div class="ad-hint" style="margin-bottom:0">Preview</div><div class="ad-ann-preview" data-ann-preview></div>' +
      '<div class="ad-row-actions"><button class="btn btn-primary" data-ann-publish>' + (v.announcement ? "Update announcement" : "Publish announcement") + "</button>" +
      (v.announcement ? '<button class="btn btn-ghost" data-ann-remove>Remove</button>' : "") + "</div>";
    annPreview();
  }
  /* ---------------------------------------------------- theme & promotion */
  var THEME_LOOK = {
    classic: ["◆", "#4f63f5", "#8aa0ff"], halloween: ["🎃", "#ff7a1a", "#9b5cf6"],
    black_friday: ["🏷️", "#e8b92f", "#111111"], cyber_monday: ["⚡", "#14c8e0", "#ec4899"],
    autumn: ["🍂", "#d9622b", "#f5b74a"], christmas: ["🎄", "#d93a3a", "#2fae66"],
    winter: ["❄️", "#4da3e8", "#dcebff"], new_year: ["🎆", "#9b5cf6", "#e8b92f"],
    valentines: ["💖", "#e64a86", "#ffa0be"], spring: ["🌸", "#3fbf7f", "#f48fb1"],
    easter: ["🐣", "#a78bfa", "#fde047"], summer: ["☀️", "#f5a524", "#14b8a6"]
  };
  var PROMO_LABEL = { black_friday: "Black Friday", cyber_monday: "Cyber Monday", christmas: "Christmas sale", new_year: "New Year sale",
    halloween: "Halloween sale", summer: "Summer sale", valentines: "Valentine's offer", easter: "Easter offer", spring: "Spring sale", autumn: "Autumn sale", winter: "Winter sale" };

  function renderLook(v, f) {
    var options = (f.theme && f.theme.options) || [];
    $("[data-cfg-themes]").innerHTML = options.map(function (o) {
      var look = THEME_LOOK[o.id] || THEME_LOOK.classic;
      return '<button type="button" class="ad-theme' + (v.theme === o.id ? " on" : "") + '" data-theme-pick="' + esc(o.id) + '" style="--sw:' + look[1] + ";--sw2:" + look[2] + '">' +
        '<span class="sw">' + look[0] + "</span>" + esc(o.label) + '<span class="ck">●</span></button>';
    }).join("");
    $("[data-theme-preview]").href = "index.html?theme=" + encodeURIComponent(v.theme || "classic");
    $("[data-cfg-theme-switches]").innerHTML =
      toggleRow("theme_effects", "Seasonal decorations on the website", v.theme_effects ? "On - snow, leaves, bats... drift gently (hidden for people who prefer less motion)" : "Off - colours only", v.theme_effects) +
      toggleRow("theme_app", "Use the theme in the desktop app", v.theme_app ? "On - accent colours and a title-bar badge follow the theme" : "Off - the app keeps its classic look", v.theme_app);
    renderPromo(v, f);
  }

  /** Promotions & sales (Plans & pricing): same prices, or a sale on plans and/or Coin top-ups. */
  function renderPromo(v, f) {
    if (!$("[data-cfg-promo]")) return;
    var p = v.promotion, on = state.promoMode != null ? state.promoMode : !!p;
    state.promoMode = on;
    var plans = (f.promotion && f.promotion.plans) || ["builder", "pro", "studio"];
    var per = promoPlans(p);
    var html = '<div class="ad-promo-mode">' +
      '<button type="button" data-promo-mode="0" class="' + (on ? "" : "on") + '"><b>Same prices</b>Normal prices everywhere, no code.</button>' +
      '<button type="button" data-promo-mode="1" class="' + (on ? "on" : "") + '"><b>Run a promotion</b>Sale prices on plans and/or Coin top-ups, discount applied automatically at checkout.</button></div>';
    if (on) {
      var tpct = p && p.topup ? Number(p.topup.percent) || 0 : 0;
      var live = p ? Object.keys(per).map(function (id) { return cap(id) + " " + per[id].percent + "% (" + per[id].code + ")"; })
        .concat(tpct ? ["Coin top-ups " + tpct + "%"] : []).join(" · ") : "";
      var monthsNow = p ? (p.months || "") : "";
      var monthChoices = [["", "Every month while subscribed"], [1, "First month only"], [2, "First 2 months"], [3, "First 3 months"],
                          [6, "First 6 months"], [12, "First 12 months"]];
      html +=
        (p ? '<div class="ad-status on"><span class="ic">●</span><div><b>Live: ' + esc(p.label) + "</b><span>" + esc(live) +
          (p.months ? " · first " + p.months + (p.months === 1 ? " month" : " months") : "") + (p.until ? " · until " + when(p.until) : "") + "</span></div></div>" : "") +
        '<div class="ad-inline" style="gap:10px;flex-wrap:wrap">' +
          '<label style="flex:2;min-width:180px">Name shown to people<input class="input" data-promo-label maxlength="60" value="' + esc(p ? p.label : (PROMO_LABEL[v.theme] || "")) + '" placeholder="e.g. Black Friday"></label>' +
          '<label style="flex:1;min-width:170px">Ends (optional)<input class="input" type="datetime-local" data-promo-until value="' + esc(p && p.until ? p.until.slice(0, 16) : "") + '"></label>' +
          '<label style="flex:1;min-width:190px">Discount lasts<select data-promo-months>' + monthChoices.map(function (c) {
            return '<option value="' + c[0] + '"' + (String(monthsNow) === String(c[0]) ? " selected" : "") + ">" + c[1] + "</option>";
          }).join("") + "</select></label></div>" +
        '<div class="ad-promo-table"><div class="ad-promo-row head"><span>Plan</span><span>Discount</span><span>Code (optional)</span><span>Price</span></div>' +
        plans.map(function (id) {
          var spec = per[id], enabled = p ? !!spec : true;
          return '<div class="ad-promo-row' + (enabled ? "" : " off") + '" data-promo-row="' + id + '">' +
            '<label class="ad-check"><input type="checkbox" data-promo-plan="' + id + '"' + (enabled ? " checked" : "") + "> <b>" + cap(id) + "</b></label>" +
            '<span class="ad-pct"><input class="input" type="number" min="1" max="90" data-promo-pct="' + id + '" value="' + esc(spec ? spec.percent : 30) + '"><i>%</i></span>' +
            '<input class="input" data-promo-code="' + id + '" maxlength="16" value="' + esc(spec ? spec.code : "") + '" placeholder="Automatic" style="text-transform:uppercase" title="3-16 letters and numbers. Leave empty and one is made for you.">' +
            '<span class="ad-promo-price" data-promo-price="' + id + '"></span></div>';
        }).join("") +
        // Coin top-ups: the server prices them itself, so there is no Dodo code to make.
        '<div class="ad-promo-row' + (tpct ? "" : " off") + '" data-promo-topup-row>' +
          '<label class="ad-check"><input type="checkbox" data-promo-topup' + (tpct ? " checked" : "") + "> <b>Coin top-ups</b></label>" +
          '<span class="ad-pct"><input class="input" type="number" min="1" max="90" data-promo-tpct value="' + esc(tpct || 20) + '"><i>%</i></span>' +
          '<span class="ad-muted" style="font-size:13px">No code needed - every pack and custom amount gets this % off</span>' +
          '<span class="ad-promo-price" data-promo-tprice></span></div>' +
        "</div>" +
        '<div class="ad-row-actions" style="margin-top:-4px"><button class="btn btn-ghost btn-sm" data-promo-same>Use the first plan\'s discount and code for all</button></div>' +
        '<label>Terms (optional)<input class="input" data-promo-terms maxlength="160" value="' + esc(p ? p.terms : "") + '" placeholder="e.g. First 3 months, new subscriptions only"></label>' +
        '<label class="ad-check"><input type="checkbox" data-promo-yearly' + (!p || p.yearly !== false ? " checked" : "") + '> Also discount yearly billing <small class="ad-hint">same % off the yearly price - the first year when "Discount lasts" is limited, otherwise every year</small></label>' +
        '<div class="ad-hint">Nothing to set up in Dodo Payments: when you start or update the promotion, the server creates the matching Dodo discount for each plan (same percentage, only for that plan, ending when the sale ends) and applies it to every checkout automatically. Ending the promotion removes them. Codes are optional - leave them empty and they are made for you. Coin top-ups need no discount in Dodo: the server charges the sale price itself. You can run a sale on plans only, top-ups only, or both.</div>' +
        '<div class="ad-row-actions"><button class="btn btn-primary" data-promo-save>' + (p ? "Update promotion" : "Start promotion") + "</button>" +
        (p ? '<button class="btn btn-ghost" data-promo-stop>End promotion</button>' : "") + "</div>";
    } else if (p) {
      html += '<div class="ad-row-actions"><button class="btn" data-promo-stop>End the running promotion (' + esc(p.label) + ")</button></div>";
    }
    if (p) html += "<div data-promo-notice></div>";  // optional email about the running sale
    $("[data-cfg-promo]").innerHTML = html;
    promoPreview();
    if (p) renderNotice("promotion", $("[data-promo-notice]"), !!state.promoNotify);
    state.promoNotify = false;
  }

  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

  /** {plan: {percent, code}} from a stored promotion (old or new shape). */
  function promoPlans(p) {
    if (!p) return {};
    if (!Array.isArray(p.plans)) return p.plans || {};
    var out = {};
    p.plans.forEach(function (id) { out[id] = { percent: p.percent, code: p.code }; });
    return out;
  }

  function promoPreview() {
    var plans = (window.MCA_PLANS && window.MCA_PLANS.plans) || [];
    $$("[data-promo-row]").forEach(function (row) {
      var id = row.dataset.promoRow, on = $('[data-promo-plan="' + id + '"]', row).checked;
      var pct = Math.max(0, Math.min(90, Number($('[data-promo-pct="' + id + '"]', row).value) || 0));
      var plan = plans.filter(function (x) { return x.id === id; })[0];
      row.classList.toggle("off", !on);
      $$("input.input", row).forEach(function (input) { input.disabled = !on; });
      var cell = $('[data-promo-price="' + id + '"]', row);
      if (!plan || !plan.price) { cell.textContent = ""; return; }
      cell.innerHTML = on && pct ? "<s>$" + plan.price.toFixed(2) + "</s> <b>$" + (Math.round(plan.price * (100 - pct)) / 100).toFixed(2) + "</b>"
        : "<b>$" + plan.price.toFixed(2) + "</b> <span class=\"ad-muted\">normal</span>";
    });
    var trow = $("[data-promo-topup-row]");
    if (trow) {
      var ton = $("[data-promo-topup]", trow).checked;
      var tp = Math.max(0, Math.min(90, Number($("[data-promo-tpct]", trow).value) || 0));
      var per1000 = Number(((window.MCA_PLANS || {}).topup || {}).pricePer1000Coins) || 0;
      trow.classList.toggle("off", !ton);
      $("[data-promo-tpct]", trow).disabled = !ton;
      var tcell = $("[data-promo-tprice]", trow);
      tcell.innerHTML = !per1000 ? "" : ton && tp
        ? "<s>$" + per1000.toFixed(2) + "</s> <b>$" + (Math.round(per1000 * (100 - tp)) / 100).toFixed(2) + "</b> <span class=\"ad-muted\">/ 1,000</span>"
        : "<b>$" + per1000.toFixed(2) + "</b> <span class=\"ad-muted\">/ 1,000 · normal</span>";
    }
  }
  function annPreview() {
    var box = $("[data-ann-preview]"); if (!box) return;
    var text = $("[data-ann-text]").value.trim(), lt = $("[data-ann-linktext]").value.trim(), link = $("[data-ann-link]").value.trim();
    box.className = "ad-ann-preview " + $("[data-ann-level]").value;
    box.innerHTML = text ? esc(text) + (link ? ' <u><b>' + esc(lt || "Learn more") + " →</b></u>" : "") : '<span style="opacity:.6">Your announcement appears here.</span>';
  }
  function saveConfig(btn, changes, msg) {
    return run(btn, A.setConfig(changes), msg, "Saving").then(function (c) {
      renderSettings(c);
      // Promotion saved, but Dodo isn't connected yet: say when its discounts will be made.
      var waiting = ((c && c.discounts) || []).filter(function (d) { return d.status === "not_synced"; })[0];
      if (waiting) toast(waiting.message, true);
    });
  }

  function tabUnlocks(u) {
    var r = u.rewards;
    if (!r) return '<div class="ad-card"><p class="ad-muted">Unlock data is not available.</p></div>';
    var s = r.status, b = s.build, t = s.textures, cb = r.counts.build || {}, ct = r.counts.textures || {};
    function left(sec) { return sec > 0 ? Math.floor(sec / 60) + "m " + ("0" + sec % 60).slice(-2) + "s left" : "none"; }
    return '<div class="ad-card"><h3>Ad unlocks</h3><p class="ad-sub">' + (r.eligible ? "Free account - can unlock Build & Run and Texture Studio with a sponsored unlock." : "Paid plan - includes these tools, no ads needed.") + "</p>" +
      '<div class="ad-mini">' +
        "<div><small>Build & Run credits</small><b>" + num(b.credits) + "</b></div>" +
        "<div><small>Build pass</small><b>" + left(b.secondsLeft) + "</b></div>" +
        "<div><small>Texture Studio</small><b>" + left(t.secondsLeft) + "</b></div>" +
        "<div><small>Used today</small><b>" + num(b.usedToday) + " / " + num(t.usedToday) + '</b><span class="ad-muted" style="font-size:12px">build / texture</span></div>' +
      "</div></div>" +
      '<div class="ad-card"><h3>All-time</h3><div class="ad-rows">' +
        '<div class="r"><span>Build & Run: asked / unlocked / used</span><b>' + num(cb.requested || 0) + " / " + num(cb.granted || 0) + " / " + num(cb.spent || 0) + "</b></div>" +
        '<div class="r"><span>Texture Studio: asked / unlocked</span><b>' + num(ct.requested || 0) + " / " + num(ct.granted || 0) + "</b></div>" +
        '<div class="r"><span>Daily limit reached</span><b>' + num((cb.limit || 0) + (ct.limit || 0)) + "</b></div>" +
        '<div class="r"><span>Given by admins</span><b>' + num((cb.admin || 0) + (ct.admin || 0)) + "</b></div></div></div>" +
      '<div class="ad-card"><h3>Give or remove</h3><p class="ad-sub">For support cases - logged in the activity log.</p>' +
        '<div class="ad-inline" style="flex-wrap:wrap;gap:8px">' +
        '<button class="btn btn-sm" data-rw="grant" data-rw-kind="build" data-rw-amount="1">+1 Build & Run</button>' +
        '<button class="btn btn-sm" data-rw="grant" data-rw-kind="build" data-rw-amount="3">+3 Build & Runs</button>' +
        '<button class="btn btn-sm" data-rw="grant" data-rw-kind="textures" data-rw-amount="5">+5 min Texture Studio</button>' +
        '<button class="btn btn-sm" data-rw="grant" data-rw-kind="textures" data-rw-amount="30">+30 min Texture Studio</button>' +
        '<button class="btn btn-sm" data-rw="reset_today">Reset today\'s limit</button>' +
        '<button class="btn btn-warn btn-sm" data-rw="end_passes">End unlocks now</button></div></div>' +
      '<div class="ad-card"><h3>Recent</h3>' + (r.recent.length ? '<div class="ad-timeline">' + r.recent.map(function (e) {
        return '<div class="ad-ev"><i style="background:' + (e.event === "granted" ? "#3dd68c" : "#4f63f5") + '"></i><div><div>' + esc((EVENT_TEXT[e.event] || e.event).replace(/^./, function (c) { return c.toUpperCase(); })) + " " +
          (e.kind === "build" ? "Build & Run" : "Texture Studio") + (e.source ? " · " + esc(e.source) : "") + '</div></div><time title="' + esc(when(e.at)) + '">' + since(e.at) + "</time></div>";
      }).join("") + "</div>" : '<p class="ad-muted" style="margin:8px 0 0">No unlocks yet.</p>') + "</div>";
  }

  /* ----------------------------------------------------------- Coin gifts */
  function giftWhat(g) {
    return g.mode === "daily" ? "+" + fmt(g.amount) + " Coins every day" : fmt(g.amount) + " Coins, once";
  }
  function giftState(g) {
    var tag = g.state === "active" ? "good" : g.state === "expired" ? "warn" : "plan";
    var text = g.state === "active" ? (g.endsAt ? "until " + when(g.endsAt) : "no end") : g.state === "expired" ? "finished " + since(g.endsAt) : "ended " + since(g.endedAt);
    return '<span class="ad-tag ' + tag + '">' + esc(g.state) + '</span> <span class="ad-muted" style="font-size:12.5px">' + esc(text) + "</span>";
  }

  function loadGifts() {
    renderGiftForm();
    A.gifts().then(function (d) {
      var list = d.gifts || [], active = list.filter(function (g) { return g.state === "active"; });
      var used = list.reduce(function (s, g) { return s + g.used; }, 0);
      var reach = active.reduce(function (s, g) { return s + g.recipients; }, 0);
      $("[data-gift-kpis]").innerHTML = [
        kpi("Active gifts", num(active.length), num(list.length) + " in total"),
        kpi("People with an active gift", num(reach), "counted once per gift"),
        kpi("Gift Coins used", fmt(used), "across every gift"),
        kpi("People who used gifts", num(list.reduce(function (s, g) { return s + g.usersUsed; }, 0)), "across every gift")
      ].join("");
      $("[data-gift-list]").innerHTML = list.length ? list.map(function (g) {
        var pct = g.given ? Math.min(100, Math.round(g.used / g.given * 100)) : null;
        return '<div class="ad-card ad-gift" data-gift="' + esc(g.id) + '">' +
          '<div class="ad-inline" style="justify-content:space-between;align-items:flex-start"><div><h3>' + esc(g.name) + "</h3>" +
          '<div class="ad-muted" style="font-size:13px">' + esc(giftWhat(g)) + " · " + esc(g.audience) + " · " + num(g.recipients) + " people</div></div>" +
          "<div>" + giftState(g) + "</div></div>" +
          '<div class="ad-gift-use"><div><small>Used</small><b>' + fmt(g.used) + "</b>" + (pct != null ? '<span class="ad-muted"> of ' + fmt(g.given) + "</span>" : '<span class="ad-muted"> so far</span>') + "</div>" +
          "<div><small>People who used it</small><b>" + num(g.usersUsed) + '</b><span class="ad-muted"> of ' + num(g.recipients) + "</span></div>" +
          "<div><small>Created</small><b style=\"font-size:14px\">" + since(g.created) + '</b><span class="ad-muted"> by ' + esc(g.createdBy) + "</span></div></div>" +
          (pct != null ? '<div class="get-bar" style="margin:10px 0 0"><i style="width:' + pct + '%"></i></div>' : "") +
          '<div class="ad-row-actions" style="margin-top:12px"><button class="btn btn-ghost btn-sm" data-gift-open="' + esc(g.id) + '">Who used it</button>' +
          (g.state === "active" ? '<button class="btn btn-warn btn-sm" data-gift-end="' + esc(g.id) + '">End now</button>' : "") +
          '<button class="btn btn-ghost btn-sm" data-gift-delete="' + esc(g.id) + '">Remove</button></div>' +
          '<div data-gift-people="' + esc(g.id) + '"></div></div>';
      }).join("") : '<div class="ad-card"><div class="ad-empty">No gifts yet. Create one on the left.</div></div>';
    }, function (e) { toast(errText(e), true); });
  }

  function renderGiftForm() {
    var host = $("[data-gift-form]");
    if (host.dataset.ready) return;
    host.dataset.ready = "1";
    var prefill = state.giftPrefill || [];
    state.giftPrefill = null;
    host.innerHTML =
      '<label>Name (shown to people)<input class="input" data-gift-name maxlength="80" placeholder="e.g. Christmas gift"></label>' +
      '<div><div class="ad-hint" style="margin-bottom:6px">Type</div><div class="ad-seg" data-gift-mode><button type="button" data-mode="pack" class="on">One-off pack</button><button type="button" data-mode="daily">Extra every day</button></div>' +
        '<div class="ad-hint" data-gift-mode-hint style="margin-top:6px">A pack is used once their normal daily allowance runs out, until it is spent or the gift ends.</div></div>' +
      '<label>Coins<input class="input" type="number" min="0.001" step="1" data-gift-amount placeholder="e.g. 50"></label>' +
      '<div class="ad-chips" style="margin:-4px 0 0">' + [10, 25, 50, 100, 500].map(function (n) { return '<button type="button" class="ad-chip" data-gift-pick="' + n + '">' + coinText(n) + "</button>"; }).join("") + "</div>" +
      '<div><div class="ad-hint" style="margin-bottom:6px">Who gets it</div><div class="ad-seg" data-gift-aud><button type="button" data-aud="all"' + (prefill.length ? "" : ' class="on"') + '>Everyone</button><button type="button" data-aud="plans">Plans</button><button type="button" data-aud="users"' + (prefill.length ? ' class="on"' : "") + '>Chosen people</button></div></div>' +
      '<div class="ad-inline" data-gift-plans style="gap:16px" hidden>' + PLAN_ORDER.map(function (p) { return '<label class="ad-check"><input type="checkbox" data-gift-plan="' + p + '"> ' + cap(p) + "</label>"; }).join("") + "</div>" +
      '<label data-gift-users' + (prefill.length ? "" : " hidden") + '>Emails or user IDs (one per line or comma separated)<textarea data-gift-userlist placeholder="alex@example.com&#10;steve@example.com">' + esc(prefill.join("\n")) + "</textarea></label>" +
      '<div><div class="ad-hint" style="margin-bottom:6px">How long</div><div class="ad-seg" data-gift-len><button type="button" data-len="none" class="on">No end</button><button type="button" data-len="7">7 days</button><button type="button" data-len="30">30 days</button><button type="button" data-len="custom">Until…</button></div></div>' +
      '<label data-gift-until hidden>Ends<input class="input" type="datetime-local" data-gift-until-input></label>' +
      '<label class="ad-check"><input type="checkbox" data-gift-notify checked> Email everyone who gets it (from noreply@)</label>' +
      '<label data-gift-msg>Personal note in the email (optional)<textarea data-gift-message maxlength="2000" placeholder="e.g. Merry Christmas and thanks for building with us!"></textarea></label>' +
      '<div class="ad-row-actions"><button class="btn btn-ghost" data-gift-count>Count people</button><button class="btn btn-primary" data-gift-create>Give Coins</button><span class="ad-muted" data-gift-info style="font-size:13px"></span></div>';
    if (prefill.length) { $("[data-gift-users]").hidden = false; }
  }

  function giftAudience() {
    var aud = ($("[data-gift-aud] .on") || {}).dataset ? $("[data-gift-aud] .on").dataset.aud : "all";
    if (aud === "plans") return { type: "plans", plans: $$("[data-gift-plan]").filter(function (c) { return c.checked; }).map(function (c) { return c.dataset.giftPlan; }) };
    if (aud === "users") return { type: "users", users: $("[data-gift-userlist]").value.split(/[\s,;]+/).map(function (s) { return s.trim(); }).filter(Boolean) };
    return { type: "all" };
  }
  function giftEnds() {
    var len = $("[data-gift-len] .on").dataset.len;
    if (len === "none") return null;
    if (len === "custom") { var v = $("[data-gift-until-input]").value; return v ? new Date(v).toISOString() : ""; }
    return new Date(Date.now() + Number(len) * 864e5).toISOString();
  }

  function showGiftPeople(id) {
    var box = $('[data-gift-people="' + id + '"]');
    if (box.innerHTML) { box.innerHTML = ""; return; }
    box.innerHTML = '<div class="ad-skel" style="margin-top:10px"></div>';
    A.gift(id).then(function (d) {
      var people = d.gift.people || [];
      box.innerHTML = '<div class="ad-rows" style="margin-top:10px">' + (people.length ? people.map(function (p) {
        return '<div class="r link" data-open-user="' + esc(p.id) + '">' + userCell(p) + "<b>" + fmt(p.used) + " used</b></div>";
      }).join("") : '<div class="ad-empty">Nobody has used it yet.</div>') + "</div>";
    }, function (e) { box.innerHTML = ""; toast(errText(e), true); });
  }

  /* -------------------------------------------------------------- balance */
  function money2(n, cur) {
    var sym = cur === "USD" ? "$" : cur === "CNY" ? "¥" : "";
    return sym + Number(n || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + (sym ? "" : " " + cur);
  }
  function balanceText(b) {
    var cur = Object.keys(b.totals || {});
    return cur.length ? cur.map(function (c) { return money2(b.totals[c], c); }).join(" + ") : "-";
  }
  function loadBalance(refresh, btn) {
    var p = A.balance(refresh);
    (btn ? run(btn, p, "Balance refreshed", "Checking") : p).then(function (b) {
      $("[data-balance-total]").textContent = balanceText(b);
      $("[data-balance-sub]").textContent = (b.low ? "Running low - top up soon. " : "Remaining credit on your AI provider account. ") + "Checked " + since(b.checkedAt) + ".";
      $("[data-balance-keys]").innerHTML = (b.keys || []).map(function (k) {
        var bal = k.balances && k.balances.length ? k.balances.map(function (x) { return money2(x.total, x.currency) + (x.granted ? ' <span class="ad-muted" style="font-size:12px">(' + money2(x.granted, x.currency) + " granted)</span>" : ""); }).join(", ") : "";
        return '<div class="r"><span><b style="color:var(--text)">' + esc(k.label) + '</b> <span class="ad-tag ' + (k.status === "active" ? "good" : "warn") + '">' + esc(k.status) + "</span></span>" +
          "<span>" + (k.error ? '<span class="ad-tag bad">' + esc(k.error) + "</span>" : bal || "-") + "</span></div>";
      }).join("") || '<div class="ad-empty">No AI keys on the server yet.</div>';
    }, function () { $("[data-balance-total]").textContent = "Unavailable"; });
  }

  /* -------------------------------------------------------------- health */
  function loadHealth() {
    A.health().then(function (h) {
      var up = h.uptimeSeconds, upText = up > 86400 ? Math.floor(up / 86400) + "d " + Math.floor(up % 86400 / 3600) + "h" : Math.floor(up / 3600) + "h " + Math.floor(up % 3600 / 60) + "m";
      $("[data-health]").innerHTML = [
        kpi("API", "v" + h.version, h.environment + " · Python " + h.python),
        kpi("Uptime", upText, "since the last restart"),
        kpi("Database", h.database.ms + " ms", h.database.ok ? "responding" : "problem", !h.database.ok),
        kpi("Redis", h.redis.ms + " ms", h.redis.ok ? "responding" : "problem", !h.redis.ok),
        kpi("Server time", new Date(h.serverTime).toISOString().slice(11, 16) + " UTC", tzName() === "UTC" ? new Date(h.serverTime).toISOString().slice(0, 10) : tzClock(new Date(h.serverTime)) + " " + tzLabel()),
        kpi("Switches", h.switches.aiPaused ? "AI paused" : "Normal", (h.switches.signupsOpen ? "sign-ups open" : "sign-ups closed") + " · " + (h.switches.rewardsEnabled ? "unlocks on" : "unlocks off"), h.switches.aiPaused || !h.switches.signupsOpen)
      ].join("");
      var i = h.integrations;
      function row(name, ok, okText, badText) { return '<div class="r"><span>' + esc(name) + '</span><span class="ad-tag ' + (ok ? "good" : "warn") + '">' + esc(ok ? okText : badText) + "</span></div>"; }
      $("[data-integrations]").innerHTML =
        row("Google sign-in", i.googleSignIn, "configured", "not set up") +
        row("Dodo Payments webhooks", i.dodoWebhooks, "configured", "DODO_PAYMENTS_WEBHOOK_SECRET missing") +
        row("Dodo Payments API (checkout, cancel / resume)", i.dodoApi, (i.dodoMode === "test" ? "test mode" : "live"), "DODO_PAYMENTS_API_KEY missing") +
        row("Dodo top-up product", i.dodoTopupProduct, "configured", "DODO_PRODUCT_TOPUP missing") +
        row("Outgoing email", i.email, "configured", "SMTP not set up");
    }, function (e) { toast(errText(e), true); });
  }

  /* What the bars of the first dashboard chart show (Coins, tokens or AI dollars). */
  var CHART_METRICS = {
    coins: { title: "Coins spent", sub: "Coins charged for AI and requests", name: "Coins", color: "#4f63f5" },
    aiTokens: { title: "AI tokens", sub: "Tokens sent to and received from the AI provider", name: "Tokens", color: "#e0a63b" },
    usd: { title: "Spent on AI", sub: "What the AI provider billed, in US dollars", name: "AI cost $", color: "#e5484d" }
  };
  function drawUsageChart() {
    var s = state.chartStats;
    if (!s) return;
    var key = CHART_METRICS[state.chartMetric] ? state.chartMetric : "coins", m = CHART_METRICS[key];
    var days = bucketDays(s.days, ["aiUsers"]), monthly = days.length && days[0].month, label = s.period ? s.period.label : "";
    $("[data-chart-tokens-title]").textContent = m.title;
    $("[data-chart-tokens-sub]").textContent = m.sub + " per " + per(s.granularity, monthly) + " (" + tzLabel() + ") · " + label;
    $("[data-chart-metric-name]").textContent = m.name;
    $("[data-chart-metric-dot]").style.background = m.color;
    Array.prototype.forEach.call(document.querySelectorAll("[data-chart-metric] button"), function (b) {
      b.classList.toggle("on", b.getAttribute("data-metric") === key);
    });
    chart($("[data-chart-tokens]"), days, key, "aiUsers", function (d) {
      var worth = d.coins * ((state.coinRate || 0.3) / 1000);
      return "<b>" + d.day + "</b><br>" + coinText(d.coins) + " Coins · " + num(d.requests) + " requests<br>" +
        tokenCount(d.aiTokens) + " tokens · AI cost " + dollars(d.usd) +
        (d.usd > 0 && worth > 0 ? " (" + (d.usd / worth * 100).toFixed(1) + "% of the Coins' worth)" : "") + "<br>" +
        num(d.aiUsers) + (d.month ? " users on the busiest day" : " users used AI");
    }, m.color);
  }

  function loadCharts() {
    A.stats(rangeQuery()).then(function (s) {
      state.chartStats = s;
      drawUsageChart();
      var days = bucketDays(s.days, ["aiUsers"]), monthly = days.length && days[0].month, label = s.period ? s.period.label : "";
      $("[data-chart-signups-sub]").textContent = "Accounts created per " + per(s.granularity, monthly) + " (" + tzLabel() + ") · " + label;
      chart($("[data-chart-signups]"), days, "signups", null, function (d) { return "<b>" + d.day + "</b><br>" + num(d.signups) + " new accounts"; }, "#8a5cf6");
    }, function () {});
  }

  /** Bars (+ optional line) in SVG with an HTML tooltip. */
  function chart(host, days, barKey, lineKey, tip, color, lineColor) {
    var W = 600, H = 180, n = days.length, gap = n > 60 ? 1 : 3;
    var bw = (W - gap * (n - 1)) / n;
    var maxB = Math.max.apply(null, days.map(function (d) { return d[barKey]; })) || 1;
    var maxL = lineKey ? (Math.max.apply(null, days.map(function (d) { return d[lineKey]; })) || 1) : 1;
    var bars = days.map(function (d, i) {
      var h = Math.max(d[barKey] ? 3 : 1, d[barKey] / maxB * (H - 12));
      return '<rect x="' + (i * (bw + gap)).toFixed(2) + '" y="' + (H - h).toFixed(2) + '" width="' + bw.toFixed(2) + '" height="' + h.toFixed(2) + '" rx="2" fill="' + (color || "#4f63f5") + '" opacity="' + (d[barKey] ? .9 : .25) + '"/>';
    }).join("");
    var line = "";
    if (lineKey) {
      var pts = days.map(function (d, i) { return (i * (bw + gap) + bw / 2).toFixed(1) + "," + (H - d[lineKey] / maxL * (H - 20) - 4).toFixed(1); });
      line = '<polyline points="' + pts.join(" ") + '" fill="none" stroke="' + (lineColor || "#3dd68c") + '" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round"/>';
    }
    // Ticks under the bars: every 3 hours for a day, else about six dates.
    var hourly = n && /T\d{2}:00$/.test(days[0].day || ""), step = hourly ? 3 : Math.max(1, Math.ceil(n / 6)), ticks = "";
    for (var t = 0; t < n; t += step) {
      ticks += '<span style="left:' + ((t + .5) / n * 100).toFixed(2) + '%">' + esc(axisLabel(days[t])) + "</span>";
    }
    host.innerHTML = '<svg viewBox="0 0 ' + W + " " + H + '" preserveAspectRatio="none">' +
      '<line x1="0" y1="' + H + '" x2="' + W + '" y2="' + H + '" stroke="#262630" vector-effect="non-scaling-stroke"/>' + bars + line + "</svg>" +
      '<div class="axis">' + ticks + '</div><div class="tip"></div>';
    var svg = $("svg", host), tipEl = $(".tip", host);
    svg.addEventListener("mousemove", function (e) {
      var box = svg.getBoundingClientRect(), i = Math.min(n - 1, Math.max(0, Math.floor((e.clientX - box.left) / box.width * n)));
      var row = {}; Object.keys(days[i]).forEach(function (k) { row[k] = days[i][k]; });
      row.day = bucketLabel(days[i].day, days[i].month);
      tipEl.innerHTML = tip(row);
      tipEl.style.left = ((i + .5) / n * box.width) + "px"; tipEl.style.top = "10px";
      tipEl.classList.add("show");
    });
    svg.addEventListener("mouseleave", function () { tipEl.classList.remove("show"); });
  }

  function fillPlanFilter(plans) {
    var sel = $("[data-plan-filter]");
    if (sel.options.length > 1) return;
    PLAN_ORDER.forEach(function (p) {
      if (plans[p] == null) return;
      var op = document.createElement("option"); op.value = p; op.textContent = p.charAt(0).toUpperCase() + p.slice(1); sel.appendChild(op);
    });
  }

  /* --------------------------------------------------------------- users */
  function renderChips() {
    $("[data-status-chips]").innerHTML = STATUS_CHIPS.map(function (c) {
      return '<button class="ad-chip' + (c[2] ? " " + c[2] : "") + (state.users.status === c[0] ? " on" : "") + '" data-status="' + c[0] + '">' + esc(c[1]) + "</button>";
    }).join("");
  }

  function planTag(u) { return '<span class="ad-tag ' + (u.plan === "free" ? "plan" : "paid") + '">' + esc(u.planName || u.plan) + "</span>"; }
  function statusTags(u) {
    var t = [];
    if (!u.active) t.push('<span class="ad-tag bad">disabled</span>');
    if (u.admin) t.push('<span class="ad-tag good">admin</span>');
    if (!u.verified) t.push('<span class="ad-tag warn">unverified</span>');
    if (u.twoFactor) t.push('<span class="ad-tag info">2-step</span>');
    if (u.dailyLimitOverride != null) t.push('<span class="ad-tag info">custom limit</span>');
    if (u.debt) t.push('<span class="ad-tag warn" title="AI requests cost this much more than the account had: the balance is below 0">owes ' + fmt(u.debt) + "</span>");
    if (u.hasNote) t.push('<span class="ad-tag plan">note</span>');
    return t.join("") || '<span class="ad-muted">active</span>';
  }
  function spanOf(u) { return u.period === "day" ? "today" : "this month"; }

  /* Coins: used of everything the account has now (server: quota.coin_overview). */
  var SCOPE = { starter: "starter Coins", today: "today", month: "this billing month", topups: "top-up Coins", unlimited: "this month", none: "no Coins yet" };
  function scopeText(c) {
    var t = SCOPE[c.scope] || "";
    if ((c.scope === "starter" || c.scope === "month") && c.topups) t += " + top-ups";
    return t;
  }
  /** What's left, or what is owed, in one short line. */
  function leftText(c) {
    if (c.total == null) return "no limit";
    if (c.debt) return '<span style="color:var(--ruby)">balance −' + fmt(c.debt) + "</span>";
    return fmt(Math.max(0, c.left)) + " left";
  }
  /** Coins really spent: what the account had, plus whatever went past 0 (owed). */
  function spentUnits(c) { return (c.used || 0) + (c.debt || 0); }
  function usage(u) {
    var c = u.coins;
    if (c) {
      var foot = '<div class="ad-muted" style="font-size:11px">' + leftText(c) + " · " + esc(scopeText(c)) + "</div>";
      if (c.total == null) return '<span class="ad-mono">' + fmt(c.used) + '</span> <span class="ad-muted">/ ∞</span>' + foot;
      var spent = spentUnits(c);
      var p = c.total ? Math.min(100, spent / c.total * 100) : 0;
      var colour = c.debt || p >= 100 ? "var(--ruby)" : p > 80 ? "var(--amber)" : "var(--accent)";
      var title = c.debt ? ' title="Spent ' + fmt(spent) + " of " + fmt(c.total) + " Coins: " + fmt(c.debt) + ' more than the account had"' : "";
      return '<span class="ad-mono"' + title + (c.debt ? ' style="color:var(--ruby)"' : "") + ">" + fmt(spent) + '</span> <span class="ad-muted">/ ' + fmt(c.total) + "</span>" +
        '<div class="ad-meter"><i style="width:' + (c.used ? Math.max(2, p) : 0) + "%;background:" + colour + '"></i></div>' + foot;
    }
    var when = '<div class="ad-muted" style="font-size:11px">' + spanOf(u) + "</div>";
    if (u.dailyLimit == null) return '<span class="ad-mono">' + fmt(u.usedToday) + '</span> <span class="ad-muted">/ ∞</span>' + when;
    var pct = Math.min(100, u.usedToday / Math.max(1, u.dailyLimit) * 100);
    var col = pct >= 100 ? "var(--ruby)" : pct > 80 ? "var(--amber)" : "var(--accent)";
    return '<span class="ad-mono">' + fmt(u.usedToday) + '</span> <span class="ad-muted">/ ' + fmt(u.dailyLimit) + "</span>" +
      '<div class="ad-meter"><i style="width:' + Math.max(1, pct) + "%;background:" + col + '"></i></div>' + when;
  }

  /* Presence: website / app open right now, or when last seen (server: services/presence.py). */
  var VIA = { app: "app", web: "website" };
  function viaText(list) { return (list || []).map(function (v) { return VIA[v] || v; }).join(" and "); }
  function presenceCell(u) {
    if (u.online) return '<span class="ad-presence on"><i></i>Online</span><div class="ad-muted" style="font-size:11px">' + esc(viaText(u.onlineVia)) + "</div>";
    if (!u.lastSeen) return '<span class="ad-muted">never</span>';
    return '<span class="ad-presence" title="' + esc(when(u.lastSeen)) + '"><i></i>' + since(u.lastSeen) + "</span>" +
      (u.lastSeenVia ? '<div class="ad-muted" style="font-size:11px">' + esc(VIA[u.lastSeenVia] || u.lastSeenVia) + "</div>" : "");
  }
  function presenceLine(u) {
    if (u.online) return '<span class="ad-presence on"><i></i>Online now in the ' + esc(viaText(u.onlineVia)) + "</span>";
    if (!u.lastSeen) return "never seen";
    return '<span title="' + esc(when(u.lastSeen)) + '">last seen ' + since(u.lastSeen) + (u.lastSeenVia ? " in the " + esc(VIA[u.lastSeenVia] || u.lastSeenVia) : "") + "</span>";
  }

  function loadUsers() {
    renderChips();
    var s = state.users;
    if (!state.quiet) $("[data-rows]").innerHTML = '<tr><td colspan="8"><div class="ad-skel" style="margin:10px 0"></div><div class="ad-skel" style="margin:10px 0;width:70%"></div></td></tr>';
    return A.users({ query: s.query, page: s.page, plan: s.plan, status: s.status, sort: s.sort }).then(function (d) {
      s.page = d.page; s.pages = d.pages; s.rows = d.users;
      if (d.latestApp) state.latestApp = d.latestApp;
      $("[data-rows]").innerHTML = d.users.length ? d.users.map(function (u) {
        if (u.deleted) return deletedRow(u);
        return '<tr data-id="' + esc(u.id) + '"' + (state.selected[u.id] ? ' class="sel"' : "") + ">" +
          '<td class="ck"><input type="checkbox" data-pick="' + esc(u.id) + '"' + (state.selected[u.id] ? " checked" : "") + ' aria-label="Select"></td>' +
          '<td><div class="ad-user"><span class="ad-avatar">' + initial(u) + "</span><div><b>" + appBadge(u) + flag(u) + esc(u.username) + appVer(u) + "</b><span>" + esc(u.email) + "</span></div></div></td>" +
          "<td>" + planTag(u) + "</td><td>" + usage(u) + "</td>" +
          "<td>" + (u.aiEnabled ? '<span class="ad-tag good">on</span>' : '<span class="ad-tag warn" title="' + esc(u.aiReason || "") + '">paused</span>') + "</td>" +
          "<td>" + statusTags(u) + "</td>" +
          '<td data-pres="' + esc(u.id) + '">' + presenceCell(u) + '</td><td class="ad-muted">' + since(u.created) + "</td></tr>";
      }).join("") : '<tr><td colspan="8"><div class="ad-empty">No users match these filters.</div></td></tr>';
      $("[data-page-info]").textContent = "Page " + d.page + " of " + d.pages;
      $("[data-total]").textContent = num(d.total) + " user" + (d.total === 1 ? "" : "s");
      $("[data-prev]").disabled = d.page <= 1;
      $("[data-next]").disabled = d.page >= d.pages;
      $("[data-check-all]").checked = d.users.length > 0 && d.users.every(function (u) { return state.selected[u.id]; });
      updateBulk();
    }, function (e) { toast(errText(e), true); });
  }

  /** A deleted account (Deleted by admin / Deleted by user): only the short record is left, so no panel opens. */
  function deletedRow(u) {
    var by = u.deletedBy === "admin" ? "Deleted by " + (u.deletedByAdmin ? esc(u.deletedByAdmin) : "an admin") : "Deleted by the user";
    return '<tr class="ad-gone" title="This account was deleted on ' + esc(when(u.deletedAt)) + '. Only this short record is kept (for 12 months).">' +
      '<td class="ck"></td>' +
      '<td><div class="ad-user"><span class="ad-avatar">' + initial(u) + "</span><div><b>" + flag(u) + esc(u.username || "-") + "</b><span>" + esc(u.email) + "</span></div></div></td>" +
      "<td>" + planTag(u) + '</td><td class="ad-muted">-</td><td class="ad-muted">-</td>' +
      '<td><span class="ad-tag bad">' + by + '</span>' + (u.verified ? "" : '<span class="ad-tag warn">was unverified</span>') + "</td>" +
      '<td><b>' + since(u.deletedAt) + '</b><span class="ad-muted" style="display:block;font-size:12px">' + esc(when(u.deletedAt)) + "</span></td>" +
      '<td class="ad-muted">' + since(u.created) + "</td></tr>";
  }

  function selectedIds() { return Object.keys(state.selected).filter(function (k) { return state.selected[k]; }); }
  function updateBulk() {
    var ids = selectedIds();
    $("[data-bulk]").hidden = !ids.length;
    $("[data-bulk-count]").textContent = ids.length + " selected";
  }

  function bulkAction(action) {
    var ids = selectedIds();
    if (!ids.length) return;
    if (action === "gift") {
      state.giftPrefill = ids.map(function (id) { return typeof state.selected[id] === "string" ? state.selected[id] : id; });
      var form = $("[data-gift-form]"); if (form) form.dataset.ready = "";
      return go("gifts");
    }
    if (action === "email") {
      var emails = ids.map(function (id) { return state.selected[id]; }).filter(Boolean);
      go("messages");
      setMode("direct");
      $("[data-msg-to]").value = emails.join(", ");
      renderPreview();
      return;
    }
    var o = {
      pause_ai: { title: "Pause AI for " + ids.length + " user(s)?", text: "They can still sign in and use every other feature.", ok: "Pause AI", fields: [{ name: "value", label: "Reason (shown to them)", placeholder: "e.g. Unusual activity - we're looking into it" }] },
      resume_ai: { title: "Resume AI for " + ids.length + " user(s)?", ok: "Resume AI" },
      set_plan: { title: "Change plan for " + ids.length + " user(s)", ok: "Change plan", fields: [{ name: "value", label: "New plan", type: "select", value: "free", options: PLAN_ORDER.map(function (p) { return [p, p]; }) }] },
      sign_out: { title: "Sign " + ids.length + " user(s) out everywhere?", text: "Every browser and app session ends. They can sign in again.", ok: "Sign out", danger: true }
    }[action];
    ask(o).then(function (v) {
      if (!v) return;
      A.bulk(ids, action, v.value).then(function (r) {
        toast(r.updated + " user(s) updated"); state.selected = {}; loadUsers();
      }, function (e) { toast(errText(e), true); });
    });
  }

  function exportCsv(btn) {
    var s = state.users;
    run(btn, A.exportCsv({ query: s.query, plan: s.plan, status: s.status }), "Export ready", "Exporting").then(function (blob) {
      var a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "mycraftingai-users-" + new Date().toISOString().slice(0, 10) + ".csv";
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
    });
  }

  /* --------------------------------------------------------- user panel */
  var TABS = [["overview", "Overview"], ["ai", "AI & limits"], ["unlocks", "Unlocks"], ["plan", "Plan"], ["purchases", "Purchases"], ["security", "Security"],
    ["messages", "Messages"], ["discord", "Discord & YouTube"], ["notes", "Notes"], ["activity", "Activity"], ["danger", "Danger zone"]];

  function openUser(id, tab) {
    state.tab = tab || "overview";
    var p = $("[data-panel]");
    p.innerHTML = '<div class="ad-panel-body"><div class="ad-skel" style="width:40%;height:22px"></div><div class="ad-skel" style="margin-top:14px"></div><div class="ad-skel" style="margin-top:10px;width:80%"></div></div>';
    p.classList.add("show"); $("[data-panel-back]").classList.add("show");
    history.replaceState(null, "", "#users/" + id);
    A.user(id).then(renderPanel, function (e) {
      p.innerHTML = '<div class="ad-panel-body"><button class="ad-x" data-close>✕</button><div class="ad-empty">' + esc(errText(e)) + "</div></div>";
    });
  }
  function closePanel() {
    $("[data-panel]").classList.remove("show"); $("[data-panel-back]").classList.remove("show");
    state.user = null;
    if (/^#users\//.test(location.hash)) history.replaceState(null, "", "#" + state.view);
  }
  function reloadUser() { if (state.user) return A.user(state.user.id).then(renderPanel); }
  /** After a change: show the fresh account and refresh the list behind it. */
  function applied(detail, msg) {
    if (msg) toast(msg);
    if (detail && detail.id) renderPanel(detail); else reloadUser();
    if (state.view === "users") loadUsers();
  }

  function renderPanel(u) {
    state.user = u;
    var self = state.me && state.me.id === u.id;
    var p = $("[data-panel]");
    p.innerHTML =
      '<div class="ad-panel-head">' +
        '<div class="ad-panel-top"><span class="ad-avatar lg">' + initial(u) + '</span><div class="ad-grow">' +
          "<h2>" + appBadge(u) + flag(u) + esc(u.username) + appVer(u) + " " + planTag(u) + (u.admin ? '<span class="ad-tag good">admin</span>' : "") +
          (u.active ? "" : '<span class="ad-tag bad">disabled</span>') + (u.aiEnabled ? "" : '<span class="ad-tag warn">AI paused</span>') +
          (u.discord ? '<a href="#" class="ad-tag info" data-tab="discord" title="Discord connected">Discord · ' + esc(u.discord.username || u.discord.id) + "</a>" : "") + "</h2>" +
          '<div class="em">' + esc(u.email) + " · joined " + since(u.created) + " · <span data-pres-line>" + presenceLine(u) + "</span>" +
            " · " + (u.appVersion ? "app v" + esc(u.appVersion) + (state.latestApp && versionBelow(u.appVersion, state.latestApp) ? ' <span class="ad-tag warn">update available (v' + esc(state.latestApp) + ")</span>" : "")
              : u.appSince ? "app version not reported yet" : "no desktop app yet") + "</div></div>" +
          '<button class="ad-x" data-close aria-label="Close">✕</button></div>' +
        '<div class="ad-quick">' +
          '<button class="btn btn-sm" data-q="email">✉ Email</button>' +
          '<button class="btn btn-sm" data-q="popup" title="A message window on their screen in the app and on the website">💬 Pop-up</button>' +
          (u.aiEnabled ? '<button class="btn btn-warn btn-sm" data-q="pause">Pause AI</button>' : '<button class="btn btn-ok btn-sm" data-q="resume">Resume AI</button>') +
          '<button class="btn btn-sm" data-q="bonus">+ Coins</button>' +
          '<button class="btn btn-sm" data-q="signout">Sign out everywhere</button>' +
          '<button class="btn btn-ghost btn-sm" data-q="copy">Copy ID</button>' +
        "</div>" +
        '<div class="ad-tabs">' + TABS.map(function (t) {
          return '<button class="ad-tab' + (state.tab === t[0] ? " on" : "") + '" data-tab="' + t[0] + '">' + t[1] + "</button>";
        }).join("") + "</div>" +
      "</div>" +
      '<div class="ad-panel-body" data-tab-body></div>';
    renderTab(u, self);
  }

  function renderTab(u, self) {
    var body = $("[data-tab-body]");
    var html = ({ overview: tabOverview, ai: tabAi, unlocks: tabUnlocks, plan: tabPlan, purchases: tabPurchases, security: tabSecurity, messages: tabMessages,
      notes: tabNotes, activity: tabActivity, danger: tabDanger,
      discord: function (x) { return window.MCA.adminDiscord ? window.MCA.adminDiscord.userTab(x) : ""; } })[state.tab](u, self);
    body.innerHTML = html;
    body.scrollTop = 0;
    if (state.tab === "overview") miniChart(u);
    if (state.tab === "messages") { wireUserMail(u); if (window.MCA.adminPopups) window.MCA.adminPopups.user(u); }
    if (state.tab === "discord" && window.MCA.adminDiscord) window.MCA.adminDiscord.fillUser(u);
  }

  function coinCards(u) {
    var c = u.coins;
    if (!c) {
      var left = u.remainingToday == null ? "Unlimited" : fmt(u.remainingToday);
      return "<div><small>Used " + spanOf(u) + "</small><b>" + fmt(u.usedToday) + '</b><span class="ad-muted" style="font-size:12px">of ' + tokens(u.dailyLimit) + "</span></div>" +
        "<div><small>Left " + spanOf(u) + "</small><b>" + left + "</b></div>";
    }
    var ends = c.scope === "starter" && c.starter && c.starter.expiresAt ? "valid until " + when(c.starter.expiresAt)
      : c.scope === "month" && c.periodEndsAt ? "renews " + when(c.periodEndsAt) : c.scope === "today" ? "refills " + refillText() : "";
    var spent = c.total == null ? c.used : spentUnits(c);
    return "<div><small>Coins used</small><b" + (c.debt ? ' style="color:var(--ruby)"' : "") + ">" + fmt(spent) + '</b><span class="ad-muted" style="font-size:12px">' +
        (c.total == null ? "no limit" : "of " + fmt(c.total)) + " · " + esc(scopeText(c)) + "</span></div>" +
      "<div><small>" + (c.debt ? "Balance" : "Coins left") + "</small><b" + (c.debt ? ' style="color:var(--ruby)"' : "") + ">" +
        (c.total == null ? "Unlimited" : c.debt ? "−" + fmt(c.debt) : fmt(Math.max(0, c.left))) + "</b>" +
        '<span class="ad-muted" style="font-size:12px">' + (c.debt ? "owes " + fmt(c.debt) + " · spent past 0" : esc(ends)) + "</span></div>";
  }

  function tabOverview(u) {
    return '<div class="ad-mini">' + coinCards(u) +
      "<div><small>All-time Coins</small><b>" + fmt(u.allTime.tokens) + "</b></div>" +
      "<div><small>AI requests</small><b>" + num(u.allTime.requests) + "</b></div>" +
      "</div>" +
      '<div class="ad-card" style="margin-top:14px"><div class="ad-inline" style="justify-content:space-between;align-items:flex-start;gap:10px">' +
        '<div><h3 data-user-chart-title>Coins spent</h3><p class="ad-sub" data-user-chart-sub style="margin:0">Loading…</p></div>' +
        '<div class="ad-seg ad-range-seg" role="group" aria-label="Chart range">' + USER_RANGES.map(function (x) {
          return '<button type="button" data-user-range="' + x[0] + '"' + (state.userRange === x[0] ? ' class="on"' : "") + ">" + x[1] + "</button>";
        }).join("") + "</div></div>" +
        '<div class="ad-chart" data-user-chart style="height:130px"></div></div>' +
      featureTable(u.featureUsage) +
      '<div class="ad-card"><div class="ad-inline" style="justify-content:space-between"><h3>Profile</h3><button class="btn btn-ghost btn-sm" data-edit-profile>Edit</button></div><div class="ad-rows">' +
        '<div class="r"><span>Username</span><b>' + esc(u.username) + "</b></div>" +
        '<div class="r"><span>Email</span><span>' + esc(u.email) + (u.verified ? ' <span class="ad-tag good">verified</span>' : ' <span class="ad-tag warn">unverified</span>') + "</span></div>" +
        '<div class="r"><span>Sign-in method</span><span>' + (u.provider === "google" ? "Google" : "Email + password") + "</span></div>" +
        '<div class="r"><span>AI</span><span>' + (u.aiEnabled ? '<span class="ad-tag good">on</span>' : '<span class="ad-tag warn">paused</span> ' + esc(u.aiReason || "")) + "</span></div>" +
        '<div class="r"><span>2-step verification</span><span>' + (u.twoFactor ? "on" : "off") + "</span></div>" +
        '<div class="r"><span>Discord</span><span>' + (u.discord
          ? '<span class="ad-tag good">connected</span> <b>' + esc(u.discord.username || "") + "</b>" + (u.discord.tier ? ' <span class="ad-tag warn">' + esc(u.discord.tier) + "</span>" : "") +
            (u.discord.inServer ? "" : ' <span class="ad-tag">not in server</span>') + (u.discord.booster ? ' <span class="ad-tag info">booster</span>' : "") +
            ' <a href="#" data-tab="discord">details</a>'
          : '<span class="ad-muted">not connected</span>') + "</span></div>" +
        '<div class="r"><span>Terms &amp; Privacy</span><span>' + (u.termsVersion
          ? "Agreed to " + esc(u.termsVersion) + (u.termsAcceptedAt ? " · " + when(u.termsAcceptedAt) : "")
          : '<span class="ad-tag warn">not agreed yet</span>') + "</span></div>" +
        '<div class="r"><span>Active sessions</span><span>' + u.sessions.length + "</span></div>" +
        '<div class="r"><span>Joined</span><span>' + when(u.created) + "</span></div>" +
        '<div class="r"><span>Online</span><span>' + presenceLine(u) + "</span></div>" +
        '<div class="r"><span>Last seen</span><span>' + (u.lastSeen ? when(u.lastSeen) + (u.lastSeenVia ? " · " + esc(VIA[u.lastSeenVia] || u.lastSeenVia) : "") : "never") + "</span></div>" +
        '<div class="r"><span>Last sign-in</span><span>' + when(u.lastLogin) + "</span></div>" +
        '<div class="r"><span>User ID</span><span class="ad-mono">' + esc(u.id) + "</span></div>" +
      "</div></div>" +
      (u.note ? '<div class="ad-card"><h3>Private note</h3><p style="white-space:pre-wrap;margin:8px 0 0;color:var(--muted)">' + esc(u.note) + "</p></div>" : "");
  }

  var USER_RANGES = [["today", "Today"], ["7d", "7 days"], ["30d", "30 days"], ["month", "This month"], ["last_month", "Last month"],
    ["year", "This year"], ["all", "All time"]];
  /** The account's Coins chart for the range picked above it (hour by hour for Today). */
  function miniChart(u) {
    var host = $("[data-user-chart]"); if (!host) return;
    var key = state.userRange || "30d", id = u.id;
    A.userUsage(id, "range=" + key).then(function (r) {
      if (!state.user || state.user.id !== id || state.tab !== "overview" || (state.userRange || "30d") !== key) return;
      var rows = bucketDays(r.buckets.map(function (b) { return { day: b.day, coins: b.units / 1000, requests: b.requests }; }));
      var monthly = rows.length && rows[0].month;
      $("[data-user-chart-title]").textContent = coinText(r.totals.units / 1000) + " Coins · " + num(r.totals.requests) + " requests";
      $("[data-user-chart-sub]").textContent = "Coins spent per " + per(r.granularity, monthly) + " (" + tzLabel() + ") · " + periodLine(r.period);
      chart(host, rows, "coins", "requests", function (d) { return "<b>" + d.day + "</b><br>" + coinText(d.coins) + " Coins · " + num(d.requests) + " requests"; });
    }, function (e) { $("[data-user-chart-sub]").textContent = errText(e); });
  }

  /** Everything the account bought: subscriptions with every paid period, and Coin top-ups. */
  function tabPurchases(u) {
    var p = u.purchases || { subscriptions: [], topups: [] };
    var subs = p.subscriptions || [], tops = (p.topups || []).filter(function (t) { return t.source === "purchase"; });
    var given = (p.topups || []).filter(function (t) { return t.source !== "purchase"; });
    var spent = tops.filter(function (t) { return t.status !== "refunded"; }).reduce(function (s, t) { return s + (t.priceCents || 0); }, 0);
    var paidPeriods = subs.reduce(function (n, s) { return n + (s.periods || []).length; }, 0);
    var amount = function (c, cur) { return c == null ? "-" : (cur && cur !== "USD" ? (c / 100).toFixed(2) + " " + esc(cur) : usd(c)); };
    var stateTag = function (s) {
      var key = s.status === "active" && s.cancelAtPeriodEnd ? "cancelling" : s.status;
      return '<span class="ad-tag ' + (SUB_TAG[key] || "plan") + '">' + esc(SUB_LABEL[key] || key) + "</span>";
    };
    var head = '<div class="ad-mini">' +
      "<div><small>Subscriptions</small><b>" + num(subs.length) + '</b><span class="ad-muted" style="font-size:12px">' +
        num(subs.filter(function (s) { return s.status === "active" || s.status === "past_due"; }).length) + " running now</span></div>" +
      "<div><small>Paid billing periods</small><b>" + num(paidPeriods) + "</b></div>" +
      "<div><small>Top-ups bought</small><b>" + num(tops.length) + '</b><span class="ad-muted" style="font-size:12px">' + usd(spent) + " paid</span></div>" +
      "<div><small>Given by admins</small><b>" + num(given.length) + "</b></div></div>";
    var subsHtml = subs.length ? subs.map(function (s) {
      var name = esc((s.plan || "").charAt(0).toUpperCase() + (s.plan || "").slice(1)) + (s.interval === "year" ? " · yearly" : " · monthly");
      var ended = s.status === "cancelled" || s.status === "expired" || s.status === "failed";
      var timeline =
        '<div class="r"><span>Started</span><span>' + when(s.startedAt) + "</span></div>" +
        (s.lastPaidAt ? '<div class="r"><span>Last payment</span><span>' + amount(s.lastPaidCents, "USD") + " · " + when(s.lastPaidAt) + "</span></div>" : "") +
        '<div class="r"><span>Price per ' + (s.interval === "year" ? "year" : "month") + "</span><span>" + amount(s.amountCents, s.currency) + "</span></div>" +
        (ended ? '<div class="r"><span>Ended</span><span>' + when(s.endsAt || s.updatedAt) + "</span></div>"
          : s.cancelAtPeriodEnd ? '<div class="r"><span>Cancelled - stays active until</span><span><b>' + when(s.renewsAt || s.endsAt) + "</b></span></div>"
          : '<div class="r"><span>Renews</span><span>' + when(s.renewsAt) + "</span></div>") +
        '<div class="r"><span>Cancelled</span><span>' + (s.cancelled ? '<b style="color:#ffd28a">Yes</b>' : "No") + "</span></div>" +
        '<div class="r"><span>Dodo subscription</span><span class="ad-mono">' + esc(s.externalId) + "</span></div>";
      var periods = (s.periods || []).length ? '<table class="ad-table" style="min-width:0;margin-top:10px"><thead><tr><th>#</th><th>From</th><th>To</th><th>Coins</th><th>Payment</th></tr></thead><tbody>' +
        s.periods.map(function (q) {
          return "<tr><td>" + (q.cycle + 1) + (q.intro ? ' <span class="ad-tag good">first month</span>' : "") + "</td><td>" + when(q.startsAt) + "</td><td>" + when(q.endsAt) +
            "</td><td>" + fmt(q.coinsUnits) + '</td><td class="ad-mono" style="font-size:12px">' + esc(q.paymentId || "-") + "</td></tr>";
        }).join("") + "</tbody></table>" : '<p class="ad-muted" style="margin:10px 0 0;font-size:13px">No paid period recorded yet.</p>';
      return '<div class="ad-card"><div class="ad-inline" style="justify-content:space-between"><h3>' + name + "</h3>" + stateTag(s) + "</div>" +
        '<div class="ad-rows">' + timeline + "</div>" + periods + "</div>";
    }).join("") : '<div class="ad-card"><h3>Subscriptions</h3><div class="ad-empty">Never subscribed.</div></div>';
    var topRow = function (t) {
      var tag = t.status === "active" ? "good" : t.status === "expired" ? "plan" : "bad";
      return "<tr><td>" + when(t.created) + "</td><td>" + coinText(t.coins) + '</td><td>' + coinText(t.usedCoins) + "</td><td>" +
        (t.source === "purchase" ? usd(t.priceCents) : '<span class="ad-muted">' + esc(t.note || "admin") + "</span>") + "</td><td>" + when(t.expiresAt) +
        '</td><td><span class="ad-tag ' + tag + '">' + esc(t.status) + "</span></td></tr>";
    };
    var topsHtml = '<div class="ad-card"><h3>Coin top-ups</h3>' + ((p.topups || []).length
      ? '<div style="overflow-x:auto"><table class="ad-table" style="min-width:560px"><thead><tr><th>Bought</th><th>Coins</th><th>Used</th><th>Paid</th><th>Valid until</th><th>Status</th></tr></thead><tbody>' +
        p.topups.map(topRow).join("") + "</tbody></table></div>"
      : '<div class="ad-empty">No top-ups.</div>') + "</div>";
    var grant = u.planExpiresAt || (u.plan !== "free" && !subs.some(function (s) { return s.status === "active"; }))
      ? '<div class="ad-card"><h3>Plan given by an admin</h3><div class="ad-rows"><div class="r"><span>Plan</span><span>' + esc(u.planName || u.plan) + "</span></div>" +
        '<div class="r"><span>Ends</span><span>' + (u.planExpiresAt ? when(u.planExpiresAt) : "no end date") + "</span></div></div></div>" : "";
    return head + subsHtml + grant + topsHtml;
  }

  function tabAi(u) {
    var status = u.aiEnabled
      ? '<div class="ad-status on"><span class="ic">✓</span><div><b>AI is on</b><span>This account can send AI requests.</span></div></div>'
      : '<div class="ad-status off"><span class="ic">⏸</span><div><b>AI is paused' + (u.aiPausedUntil ? " until " + when(u.aiPausedUntil) : "") + "</b><span>" +
        (u.aiReason ? "Reason: " + esc(u.aiReason) + " · " : "") + "They can still sign in, create projects, use textures and every non-AI feature.</span></div></div>";
    var aiForm = u.aiEnabled
      ? '<div class="ad-form">' +
          '<label>Reason (shown to the user in the app)<input class="input" data-ai-reason maxlength="300" placeholder="e.g. Unusual activity - we\'re looking into it"></label>' +
          '<label>For<select data-ai-hours><option value="">Until I resume it</option><option value="1">1 hour</option><option value="24">24 hours</option><option value="72">3 days</option><option value="168">7 days</option><option value="720">30 days</option></select></label>' +
          '<label class="ad-check"><input type="checkbox" data-ai-notify checked> Email the user from support@</label>' +
          '<div><button class="btn btn-warn" data-ai-pause>Pause AI</button></div></div>'
      : '<div class="ad-form"><label class="ad-check"><input type="checkbox" data-ai-notify checked> Email the user that AI is back</label><div><button class="btn btn-ok" data-ai-resume>Resume AI now</button></div></div>';
    var monthly = u.period !== "day", span = u.period === "month" ? "this billing month" : monthly ? "this month" : "today", usage = u.usage || {};
    var coins = u.coins || {}, starter = coins.starter;
    var periodLine = monthly
      ? "Billing month from " + when(u.cycleStartedAt) + " · renews " + when(u.periodEndsAt) + (u.firstMonth ? " · first month" : "")
      : starter && !u.planDailyLimit
        ? "Free plan: starter Coins once, no daily refill. A custom allowance or bonus below applies per day (from " + refillText() + ")."
        : "Applies every day until removed. Refills at " + refillText() + ".";
    return '<div class="ad-card"><h3>AI access</h3><p class="ad-sub">Pause only the AI - the rest of MyCraftingAI keeps working for them.</p>' + status + aiForm + "</div>" +
      '<div class="ad-card"><h3>' + (monthly ? "Monthly Coin allowance" : starter && !u.planDailyLimit ? "Coins" : "Daily Coin allowance") + '</h3><p class="ad-sub">' + esc(periodLine) + '</p><div class="ad-rows">' +
        '<div class="r"><span>Plan default (' + esc(u.planName) + ")</span><span>" + tokens(u.planDailyLimit) + (monthly ? " / month" : " / day") + "</span></div>" +
        '<div class="r"><span>Custom allowance</span><span>' + (u.dailyLimitOverride == null ? '<span class="ad-muted">none</span>' : "<b>" + fmt(u.dailyLimitOverride) + " Coins</b>") + "</span></div>" +
        '<div class="r"><span>Bonus ' + span + "</span><span>" + (u.bonusToday ? "+" + fmt(u.bonusToday) + " Coins" : '<span class="ad-muted">none</span>') + "</span></div>" +
        (starter ? '<div class="r"><span>Starter Coins (once)</span><span>' + fmt(starter.used) + " of " + fmt(starter.tokens) + " used" +
          (starter.expiresAt ? ' <span class="ad-muted">· valid until ' + when(starter.expiresAt) + "</span>" : "") + "</span></div>" : "") +
        '<div class="r"><span>Top-up Coins left</span><span>' + (usage.topupLeft ? fmt(usage.topupLeft) : '<span class="ad-muted">none</span>') + "</span></div>" +
        (u.coins
          ? '<div class="r"><span>Coins left</span><b>' + (u.coins.total == null ? "Unlimited" : fmt(Math.max(0, u.coins.left)) + " Coins") + "</b></div>" +
            '<div class="r"><span>Coins used</span><span>' + fmt(u.coins.used) + (u.coins.total == null ? "" : " of " + fmt(u.coins.total)) +
              ' <span class="ad-muted">· ' + esc(scopeText(u.coins)) + "</span></span></div>"
          : '<div class="r"><span>Available ' + span + "</span><b>" + tokens(u.dailyLimit) + "</b></div>" +
            '<div class="r"><span>Used ' + span + "</span><span>" + fmt(u.usedToday) + " Coins</span></div>") +
        (u.debt ? '<div class="r"><span>Owed (spent past 0)</span><span><b style="color:var(--amber, #f5b74a)">' + fmt(u.debt) + " Coins</b> <button class=\"btn btn-ghost btn-sm\" data-debt-clear>Forgive</button></span></div>" : "") + "</div>" +
        '<div class="ad-inline" style="margin-top:12px"><input class="input" type="number" min="0" step="1" data-limit placeholder="' + (monthly ? "Custom Coins per billing period, e.g. 5000" : "Custom Coins per day, e.g. 50") + '"><button class="btn" data-limit-save>Set allowance</button>' +
        (u.dailyLimitOverride != null ? '<button class="btn btn-ghost" data-limit-clear>Use plan default</button>' : "") + "</div></div>" +
      ((u.gifts || []).length ? '<div class="ad-card"><h3>Coin gifts</h3><p class="ad-sub">Active gifts on this account (manage them in Coin gifts).</p><div class="ad-rows">' + u.gifts.map(function (g) {
        return '<div class="r"><span><b style="color:var(--text);display:block">' + esc(g.name) + '</b><span style="font-size:12.5px">' + esc(giftWhat(g)) + (g.endsAt ? " · until " + when(g.endsAt) : " · no end") + "</span></span>" +
          "<span>" + fmt(g.used) + " used<br><span class=\"ad-muted\" style=\"font-size:12px\">" + fmt(g.left) + " left today</span></span></div>";
      }).join("") + "</div></div>" : "") +
      topupCardHtml(u) +
      '<div class="ad-card"><div class="ad-inline" style="justify-content:space-between;align-items:flex-start"><div><h3>Bonus Coins for ' + span + '</h3><p class="ad-sub">One-off extra allowance; disappears when the allowance ' + (monthly ? "renews" : "resets") + '. Open apps update within seconds.</p></div>' +
        '<div style="text-align:right"><div class="ad-muted" style="font-size:12px">Bonus ' + span + '</div><b style="font:700 20px var(--display);color:' + (u.bonusToday ? "var(--mint)" : "var(--muted)") + '">' + (u.bonusToday ? "+" + num(u.bonusToday) : "0") + "</b></div></div>" +
        '<div class="ad-chips" style="margin-bottom:10px">' + [1, 5, 10, 50, 250, 1000].map(function (n) { return '<button class="ad-chip" data-bonus-pick="' + n + '">' + coinText(n) + "</button>"; }).join("") + "</div>" +
        '<div class="ad-inline" style="flex-wrap:wrap;gap:8px"><input class="input" type="number" min="1" step="1000" data-bonus placeholder="Coins, e.g. 50" style="flex:1;min-width:150px">' +
          '<button class="btn btn-primary" data-bonus-give>+ Add</button>' +
          '<button class="btn btn-warn" data-bonus-remove' + (u.bonusToday ? "" : " disabled title=\"No bonus to remove today\"") + '>&minus; Remove</button>' +
          (u.bonusToday ? '<button class="btn btn-ghost" data-bonus-clear>Remove all bonus</button>' : "") + "</div>" +
        '<label class="ad-check" style="margin-top:10px"><input type="checkbox" data-bonus-notify> Tell the user by email</label>' +
        '<div class="ad-hint" style="margin-top:6px">Remove takes back bonus Coins (never more than the bonus). To lower their allowance further, set a custom allowance above.</div></div>' +
      '<div class="ad-card"><h3>' + (monthly ? "This month's usage" : "Today's usage") + '</h3><p class="ad-sub">Set the counter for ' + span + ' back to zero (e.g. after a bug or a failed request). Top-ups already used are not given back.</p><button class="btn" data-reset-usage>Reset usage for ' + span + "</button></div>";
  }

  /** Top-up Coins on one account: what's left, history, add / remove by hand. */
  function topupCardHtml(u) {
    var list = u.topups || [], left = (u.usage || {}).topupLeft || 0;
    var STATUS = { active: "active", refunded: "refunded", revoked: "removed", expired: "expired" };
    return '<div class="ad-card"><div class="ad-inline" style="justify-content:space-between;align-items:flex-start"><div><h3>Top-up Coins</h3>' +
      '<p class="ad-sub">Bought (or given by support) on top of the plan. Used after the allowance; they don\'t expire with the billing month.</p></div>' +
      '<div style="text-align:right"><div class="ad-muted" style="font-size:12px">Left</div><b style="font:700 20px var(--display);color:' + (left ? "var(--mint)" : "var(--muted)") + '">' + fmt(left) + "</b></div></div>" +
      (list.length ? '<div class="ad-rows">' + list.map(function (t) {
        return '<div class="r"><span><b style="color:var(--text);display:block">' + fmt(t.tokens) + " Coins · " + (t.source === "admin" ? "added by support" : t.source === "starter" ? "Free plan starter Coins" : "bought") + "</b>" +
          '<span style="font-size:12.5px">' + when(t.created) + (t.priceCents ? " · " + usd(t.priceCents) + " + " + usd(t.feeCents) + " fee" : "") +
          (t.note ? " · " + esc(t.note) : "") + " · until " + when(t.expiresAt) + "</span></span>" +
          "<span>" + fmt(t.left) + ' left<br><span class="ad-tag ' + (t.status === "active" ? "good" : "plan") + '">' + esc(STATUS[t.status] || t.status) + "</span>" +
          (t.status === "active" && t.left ? ' <button class="btn btn-ghost btn-sm" data-topup-revoke="' + esc(t.id) + '" data-topup-left="' + t.left + '">Remove</button>' : "") +
          "</span></div>";
      }).join("") + "</div>" : '<div class="ad-empty" style="padding:10px 0">No top-ups on this account.</div>') +
      '<div class="ad-inline" style="flex-wrap:wrap;gap:8px;margin-top:12px"><input class="input" type="number" min="0.001" step="1" data-topup-amount placeholder="Coins, e.g. 1000" style="flex:1;min-width:150px">' +
      '<input class="input" data-topup-note maxlength="200" placeholder="Note (optional)" style="flex:1;min-width:150px">' +
      '<button class="btn btn-primary" data-topup-give>+ Add top-up Coins</button></div>' +
      '<label class="ad-check" style="margin-top:10px"><input type="checkbox" data-topup-notify> Tell the user by email</label></div>';
  }
  function usd(cents) { return "$" + (Number(cents || 0) / 100).toFixed(2); }

  function tabPlan(u) {
    var sub = u.subscription;
    return '<div class="ad-card"><h3>Plan</h3><p class="ad-sub">Changes apply immediately. Paid plans normally come from checkout - use this for support, gifts and partners.</p>' +
      '<div class="ad-form"><label>Plan<select data-plan-pick>' + PLAN_ORDER.map(function (p) {
        return '<option value="' + p + '"' + (p === u.plan ? " selected" : "") + ">" + p.charAt(0).toUpperCase() + p.slice(1) + "</option>";
      }).join("") + "</select></label>" +
      '<label>Ends on (optional - moves back to Free after this date)<input class="input" type="date" data-plan-end value="' + (u.planExpiresAt ? u.planExpiresAt.slice(0, 10) : "") + '"></label>' +
      '<label class="ad-check"><input type="checkbox" data-plan-notify> Email the user from billing@</label>' +
      '<div class="ad-row-actions"><button class="btn btn-primary" data-plan-save>Save plan</button>' + (u.planExpiresAt ? '<button class="btn btn-ghost" data-plan-noend>Remove end date</button>' : "") + "</div></div></div>" +
      '<div class="ad-card"><h3>Billing</h3><div class="ad-rows">' +
        '<div class="r"><span>Picked at sign-up</span><span>' + esc(u.intendedPlan || "-") + "</span></div>" +
        '<div class="r"><span>Plan ends</span><span>' + (u.planExpiresAt ? when(u.planExpiresAt) : "no end date") + "</span></div>" +
        (sub ? '<div class="r"><span>Subscription</span><span>' + esc(sub.plan) + " · " + esc(sub.status) + "</span></div>" +
          '<div class="r"><span>Renews</span><span>' + when(sub.renewsAt) + "</span></div>" +
          '<div class="r"><span>Ends</span><span>' + when(sub.endsAt) + "</span></div>" +
          (sub.portalUrl ? '<div class="r"><span>Customer portal</span><a href="' + esc(sub.portalUrl) + '" target="_blank" rel="noopener">Open ↗</a></div>' : "")
          : '<div class="r"><span>Subscription</span><span class="ad-muted">none</span></div>') +
      "</div></div>";
  }

  function tabSecurity(u, self) {
    var locked = u.lockedSeconds > 0;
    function row(title, sub, btn) {
      return '<div class="r"><span><b style="color:var(--text);display:block">' + title + '</b><span style="font-size:12.5px">' + sub + "</span></span>" + (btn || "") + "</div>";
    }
    return '<div class="ad-card"><h3>Sign-in & security</h3><div class="ad-rows">' +
      row("Email", u.verified ? "Verified" : "Not verified yet",
        u.verified ? "" : '<span class="ad-row-actions"><button class="btn btn-sm" data-sec="resend-verification">Resend code</button><button class="btn btn-sm" data-mark-verified>Mark verified</button></span>') +
      row("Password", "Email them a reset code (they choose a new password)", '<button class="btn btn-sm" data-sec="password-reset">Send reset email</button>') +
      row("2-step verification", u.twoFactor ? "On - only the user can turn it on" : "Off", u.twoFactor ? '<button class="btn btn-sm" data-2fa-off>Turn off</button>' : "") +
      row("Sign-in lock", locked ? "Locked after failed attempts - " + Math.ceil(u.lockedSeconds / 60) + " min left" : "Not locked", locked ? '<button class="btn btn-sm" data-sec="unlock">Unlock now</button>' : "") +
      (self ? "" : row("Admin access", u.admin ? "Can open this panel" : "Regular user", '<button class="btn btn-sm" data-admin-toggle>' + (u.admin ? "Remove admin" : "Make admin") + "</button>")) +
      "</div></div>" +
      '<div class="ad-card"><h3>Email preferences</h3><div class="ad-form" style="gap:8px">' +
        '<label class="ad-check"><input type="checkbox" data-pref="emailNotifications"' + (u.emailNotifications ? " checked" : "") + "> Product news &amp; announcements</label>" +
        '<label class="ad-check"><input type="checkbox" data-pref="billingEmails"' + (u.billingEmails !== false ? " checked" : "") + "> Plan &amp; billing updates</label>" +
        '<label class="ad-check"><input type="checkbox" data-pref="securityAlerts"' + (u.securityAlerts ? " checked" : "") + "> New sign-in alerts</label>" +
        '<span class="ad-hint">Codes and critical security mail are always sent.</span></div></div>' +
      '<div class="ad-card"><div class="ad-inline" style="justify-content:space-between"><h3>Active sessions (' + u.sessions.length + ")</h3>" +
        (u.sessions.length ? '<button class="btn btn-sm" data-q="signout">End all</button>' : "") + "</div>" +
        (u.sessions.length ? '<div class="ad-rows">' + u.sessions.map(function (s) {
          return '<div class="r"><span><b style="color:var(--text);display:block">' + esc(s.device || s.kind) + '</b><span style="font-size:12.5px">' + esc(s.kind) + " · " + esc(s.ip || "") + " · last seen " + since(s.lastSeen) + "</span></span>" +
            '<button class="btn btn-ghost btn-sm" data-end-session="' + esc(s.id) + '">End</button></div>';
        }).join("") + "</div>" : '<p class="ad-muted" style="margin:8px 0 0">Not signed in anywhere.</p>') + "</div>";
  }

  function senderOptions(selected) {
    return state.senders.map(function (s) {
      return '<option value="' + esc(s.id) + '"' + (s.id === selected ? " selected" : "") + (s.ready ? "" : " disabled") + ">" +
        esc(s.display) + " <" + esc(s.address) + ">" + (s.ready ? "" : " (not set up)") + "</option>";
    }).join("");
  }

  function tabMessages(u) {
    var sent = (u.activity || []).filter(function (e) { return e.action === "email"; });
    return '<div data-popup-user></div>' +  /* pop-up message card: admin-popups.js */
      '<div class="ad-card"><h3>Write to ' + esc(u.username) + "</h3><p class=\"ad-sub\">Sent to " + esc(u.email) + " and saved in the activity log.</p>" +
      '<div class="ad-form"><label>From<select data-um-from>' + senderOptions("support") + "</select></label>" +
      '<label>Template<select data-um-template><option value="">- start from scratch -</option><option value="support">Support reply</option><option value="welcome">Welcome</option><option value="upgrade">Upgrade offer</option><option value="feature">New feature</option></select></label>' +
      '<label>Subject<input class="input" data-um-subject maxlength="200"></label>' +
      '<label>Message<textarea data-um-body maxlength="20000" placeholder="Hi {name},"></textarea></label>' +
      '<div class="ad-hint">Placeholders: <code>{name}</code> <code>{email}</code> <code>{plan}</code></div>' +
      '<div><button class="btn btn-primary" data-um-send>Send email</button></div></div></div>' +
      '<div class="ad-card"><h3>Sent from the panel (' + sent.length + ")</h3>" +
      (sent.length ? '<div class="ad-timeline">' + sent.map(eventHtml).join("") + "</div>" : '<p class="ad-muted" style="margin:8px 0 0">No emails yet.</p>') + "</div>";
  }

  function wireUserMail(u) {
    var tpl = $("[data-um-template]");
    if (!state.senders.length) loadSenders().then(function () { $("[data-um-from]").innerHTML = senderOptions("support"); });
    tpl.addEventListener("change", function () {
      var t = TEMPLATES[tpl.value]; if (!t) return;
      $("[data-um-subject]").value = t[0]; $("[data-um-body]").value = t[1];
    });
  }

  function tabNotes(u) {
    return '<div class="ad-card"><h3>Private note</h3><p class="ad-sub">Only admins can see this. Use it for context: deals, support history, warnings.</p>' +
      '<div class="ad-form"><textarea data-note maxlength="5000" placeholder="e.g. Streamer - 3 months of Pro gifted, renew in March.">' + esc(u.note || "") + "</textarea>" +
      '<div><button class="btn btn-primary" data-note-save>Save note</button></div></div></div>';
  }

  function eventHtml(e) {
    var d = e.details || {}, extra = "";
    if (e.action === "email" || e.action === "broadcast") {
      extra = "<details><summary>Show message</summary><pre>" + esc((d.sender ? "From: " + d.sender + "@mycraftingai.com\n" : "") +
        (d.to ? "To: " + d.to + "\n" : "") + "Subject: " + (d.subject || "") + "\n\n" + (d.body || "")) + "</pre></details>";
    }
    return '<div class="ad-ev"><i style="background:' + (ACTION_COLOR[e.action] || "#4f63f5") + '"></i><div><div>' + esc(e.summary) + "</div>" +
      '<div class="who">by ' + esc(e.admin || "system") + (e.target && state.view === "activity" ? " · " + (e.targetId ? '<a href="#users/' + esc(e.targetId) + '" data-open-user="' + esc(e.targetId) + '">' + esc(e.target) + "</a>" : esc(e.target)) : "") + "</div>" + extra + "</div>" +
      '<time title="' + esc(when(e.at)) + '">' + since(e.at) + "</time></div>";
  }

  function tabActivity(u) {
    var ev = u.activity || [];
    return '<div class="ad-card"><h3>Admin activity on this account</h3>' +
      (ev.length ? '<div class="ad-timeline">' + ev.map(eventHtml).join("") + "</div>" : '<p class="ad-muted" style="margin:8px 0 0">Nothing yet.</p>') + "</div>";
  }

  function tabDanger(u, self) {
    if (self) return '<div class="ad-card"><h3>Danger zone</h3><p class="ad-muted">You can\'t disable or delete your own account from the panel.</p></div>';
    return '<div class="ad-card"><h3>' + (u.active ? "Disable account" : "Enable account") + "</h3><p class=\"ad-sub\">" +
      (u.active ? "Blocks sign-in everywhere and ends every session. Nothing is deleted - you can enable it again." : "Lets them sign in again.") + "</p>" +
      '<button class="btn ' + (u.active ? "btn-warn" : "btn-ok") + '" data-toggle-active>' + (u.active ? "Disable account" : "Enable account") + "</button></div>" +
      '<div class="ad-card" style="border-color:rgba(242,85,90,.35)"><h3>Delete account</h3><p class="ad-sub">Removes the account, sessions and usage history permanently. Cancel paid subscriptions in the Dodo Payments dashboard first.</p>' +
      '<button class="btn btn-danger" data-delete>Delete permanently</button></div>';
  }

  /** Every button inside the panel. */
  function panelClick(e) {
    var u = state.user; if (!u) return;
    var t = e.target.closest("button, a"); if (!t) return;
    var self = state.me && state.me.id === u.id;
    if (t.matches("[data-close]")) return closePanel();
    if (t.dataset.userRange) {
      state.userRange = t.dataset.userRange;
      $$("[data-user-range]").forEach(function (b) { b.classList.toggle("on", b === t); });
      return miniChart(u);
    }
    if (t.dataset.tab) {
      if (t.tagName === "A") e.preventDefault();
      state.tab = t.dataset.tab; $$(".ad-tab").forEach(function (b) { b.classList.toggle("on", b.dataset.tab === state.tab); }); return renderTab(u, self);
    }

    if (t.dataset.rw) {
      var rw = { action: t.dataset.rw, kind: t.dataset.rwKind || "build", amount: t.dataset.rwAmount ? Number(t.dataset.rwAmount) : null };
      var apply = function () {
        run(t, A.userRewards(u.id, rw), "Done - saved to the activity log", "Saving").then(function (r) { u.rewards = r; renderTab(u, self); });
      };
      if (rw.action === "end_passes") {
        return ask({ title: "End " + u.username + "'s unlocks now?", text: "Running Build & Run and Texture Studio unlocks stop and saved Build & Run credits are removed.", ok: "End unlocks", danger: true }).then(function (v) { if (v) apply(); });
      }
      return apply();
    }

    var q = t.dataset.q;
    if (q === "email") { state.tab = "messages"; return renderPanel(u); }
    if (q === "popup") { state.tab = "messages"; renderPanel(u); var pp = $("[data-pp-body]"); if (pp) pp.focus(); return; }
    if (q === "copy") { navigator.clipboard && navigator.clipboard.writeText(u.id); return toast("User ID copied"); }
    if (q === "pause") { state.tab = "ai"; return renderPanel(u); }
    if (q === "resume") return run(t, A.update(u.id, { aiPaused: false, notifyUser: true }), null, "Resuming").then(function (d) { applied(d, "AI resumed - user notified"); });
    if (q === "bonus") { state.tab = "ai"; renderPanel(u); var b = $("[data-bonus]"); if (b) b.focus(); return; }
    if (q === "signout") {
      return ask({ title: "Sign " + u.username + " out everywhere?", text: "Every browser and app session ends now.", ok: "Sign out", danger: true }).then(function (v) {
        if (v) run(t, A.revokeSessions(u.id), null, "Signing out").then(function (r) { applied(null, r.revoked + " session(s) ended"); });
      });
    }

    if (t.matches("[data-ai-pause]")) {
      var hours = $("[data-ai-hours]").value;
      var body = { aiPaused: true, aiReason: $("[data-ai-reason]").value.trim(), notifyUser: $("[data-ai-notify]").checked };
      if (hours) body.aiPauseHours = Number(hours);
      return run(t, A.update(u.id, body), null, "Pausing").then(function (d) { applied(d, "AI paused" + (body.notifyUser ? " - user notified" : "")); });
    }
    if (t.matches("[data-ai-resume]")) return run(t, A.update(u.id, { aiPaused: false, notifyUser: $("[data-ai-notify]").checked }), null, "Resuming").then(function (d) { applied(d, "AI resumed"); });
    if (t.matches("[data-limit-save]")) {
      var lim = $("[data-limit]").value.trim();
      if (lim === "" || isNaN(Number(lim)) || Number(lim) < 0) return toast("Enter a number of Coins.", true);
      return run(t, A.update(u.id, { allowanceCoins: Number(lim) }), null, "Saving").then(function (d) { applied(d, "Custom allowance set"); });
    }
    if (t.matches("[data-limit-clear]")) return run(t, A.update(u.id, { clearDailyLimit: true }), null, "Saving").then(function (d) { applied(d, "Back to the plan's limit"); });
    if (t.matches("[data-debt-clear]")) {
      return ask({ title: "Forgive " + fmt(u.debt) + " owed Coins?", text: u.username + "'s AI requests cost " + fmt(u.debt) + " Coins more than they had. Forgiving it brings the balance back up by that amount; it isn't charged anywhere else.", ok: "Forgive" }).then(function (v) {
        if (v) run(t, A.update(u.id, { clearDebt: true }), null, "Saving").then(function (d) { applied(d, "Owed Coins forgiven"); });
      });
    }
    if (t.matches("[data-topup-give]")) {
      var amount = Number($("[data-topup-amount]").value);  // Coins
      if (!(amount > 0)) return toast("Enter how many Coins to add.", true);
      return run(t, A.grantTopup(u.id, { coins: amount, note: $("[data-topup-note]").value.trim(), notify: $("[data-topup-notify]").checked }), null, "Adding")
        .then(function (d) { applied(d, "+" + coinText(amount) + " top-up Coins"); });
    }
    if (t.dataset.topupRevoke) {
      var leftOver = Number(t.dataset.topupLeft || 0);
      return ask({ title: "Remove " + fmt(leftOver) + " unused top-up Coins?", text: "The Coins already used stay used. This doesn't refund any payment - refunds are made in the Dodo Payments dashboard (a refunded payment removes its Coins by itself).", ok: "Remove Coins", danger: true }).then(function (v) {
        if (v) run(t, A.revokeTopup(t.dataset.topupRevoke), null, "Removing").then(function () { openUser(u.id, "ai"); toast(fmt(leftOver) + " top-up Coins removed"); });
      });
    }
    if (t.dataset.bonusPick) { $("[data-bonus]").value = t.dataset.bonusPick; return; }
    if (t.matches("[data-bonus-give]")) {
      var n = Number($("[data-bonus]").value);  // Coins
      if (!(n > 0)) return toast("Enter how many Coins to add.", true);
      return run(t, A.bonus(u.id, n, $("[data-bonus-notify]").checked), null, "Adding").then(function (d) { applied(d, "+" + coinText(n) + " bonus Coins"); });
    }
    if (t.matches("[data-bonus-remove], [data-bonus-clear]")) {
      var all = t.matches("[data-bonus-clear]");
      var want = all ? null : Number($("[data-bonus]").value);  // Coins
      if (!all && !(want > 0)) return toast("Enter how many Coins to remove.", true);
      var take = all ? u.bonusToday : Math.min(Math.round(want * 1000), u.bonusToday || 0);  // milli-coins
      return ask({
        title: "Remove " + fmt(take) + " bonus Coins from " + u.username + "?",
        text: ((all ? "All of this period's bonus is taken back. " : (want * 1000 > (u.bonusToday || 0)
          ? "They only have +" + fmt(u.bonusToday) + " bonus Coins, so that much is removed. "
          : "")) + "Their allowance today becomes " + tokens(u.dailyLimit == null ? null : u.dailyLimit - take) + ".").trim(),
        ok: "Remove Coins", danger: true
      }).then(function (v) {
        if (!v) return;
        run(t, A.removeBonus(u.id, all ? null : want, $("[data-bonus-notify]").checked), null, "Removing").then(function (d) {
          applied(d, "-" + fmt(d.bonusRemoved) + " bonus Coins · bonus now " + (d.bonusToday ? "+" + fmt(d.bonusToday) : "0"));
        });
      });
    }
    if (t.matches("[data-reset-usage]")) {
      var spanText = u.period === "month" ? "this billing month" : u.period === "none" ? "this month" : "today";
      return ask({ title: "Reset usage for " + spanText + "?", text: u.username + " has used " + fmt(u.usedToday) + " Coins " + spanText + ". This gives them their whole allowance back.", ok: "Reset" }).then(function (v) {
        if (v) run(t, A.update(u.id, { resetUsageToday: true }), null, "Resetting").then(function (d) { applied(d, "Usage reset"); });
      });
    }
    if (t.matches("[data-plan-save]")) {
      var plan = $("[data-plan-pick]").value, end = $("[data-plan-end]").value;
      var change = { notifyUser: $("[data-plan-notify]").checked };
      if (plan !== u.plan) change.plan = plan;
      if (end) change.planExpiresAt = end + "T23:59:59Z";
      if (!change.plan && !change.planExpiresAt) return toast("Nothing changed.");
      // A plan change clears the end date, so send the date in a second step.
      var first = change.plan ? A.update(u.id, { plan: change.plan, notifyUser: change.notifyUser }) : Promise.resolve(null);
      return run(t, first.then(function (d) { return change.planExpiresAt ? A.update(u.id, { planExpiresAt: change.planExpiresAt }) : d; }), null, "Saving")
        .then(function (d) { applied(d, "Plan saved"); });
    }
    if (t.matches("[data-plan-noend]")) return run(t, A.update(u.id, { clearPlanExpiry: true }), null, "Saving").then(function (d) { applied(d, "End date removed"); });
    if (t.dataset.sec) {
      var labels = { "password-reset": "Reset email sent", "resend-verification": "Verification code sent", unlock: "Sign-in unlocked" };
      return run(t, A.action(u.id, t.dataset.sec), null, "Working").then(function () { applied(null, labels[t.dataset.sec]); });
    }
    if (t.matches("[data-mark-verified]")) return run(t, A.update(u.id, { emailVerified: true }), null, "Saving").then(function (d) { applied(d, "Email marked as verified"); });
    if (t.matches("[data-2fa-off]")) {
      return ask({ title: "Turn off 2-step verification?", text: "Only do this after confirming it's really them (e.g. they lost access to their email). They get a security email.", ok: "Turn off", danger: true }).then(function (v) {
        if (v) run(t, A.update(u.id, { twoFactor: false }), null, "Saving").then(function (d) { applied(d, "2-step verification turned off"); });
      });
    }
    if (t.matches("[data-admin-toggle]")) {
      return ask({ title: u.admin ? "Remove admin access?" : "Make " + u.username + " an admin?", text: u.admin ? "" : "Admins can see every account and change anything in this panel.", ok: u.admin ? "Remove" : "Make admin", danger: !u.admin }).then(function (v) {
        if (v) run(t, A.update(u.id, { admin: !u.admin }), null, "Saving").then(function (d) { applied(d, u.admin ? "Admin removed" : "Admin granted"); });
      });
    }
    if (t.dataset.endSession) return run(t, A.endSession(u.id, t.dataset.endSession), null, "Ending").then(function () { applied(null, "Session ended"); });
    if (t.matches("[data-um-send]")) {
      var msg = { sender: $("[data-um-from]").value, subject: $("[data-um-subject]").value.trim(), body: $("[data-um-body]").value.trim() };
      if (!msg.subject || !msg.body) return toast("Write a subject and a message.", true);
      return run(t, A.emailUser(u.id, msg), null, "Sending").then(function () { applied(null, "Email sent to " + u.email); });
    }
    if (t.matches("[data-note-save]")) return run(t, A.update(u.id, { note: $("[data-note]").value }), null, "Saving").then(function (d) { applied(d, "Note saved"); });
    if (t.matches("[data-edit-profile]")) {
      return ask({ title: "Edit profile", ok: "Save", fields: [{ name: "username", label: "Username", value: u.username }, { name: "email", label: "Email", type: "email", value: u.email }] }).then(function (v) {
        if (!v) return;
        var ch = {};
        if (v.username.trim() && v.username.trim() !== u.username) ch.username = v.username.trim();
        if (v.email.trim() && v.email.trim().toLowerCase() !== u.email) ch.email = v.email.trim();
        if (!Object.keys(ch).length) return;
        A.update(u.id, ch).then(function (d) { applied(d, "Profile updated"); }, function (er) { toast(errText(er), true); });
      });
    }
    if (t.matches("[data-toggle-active]")) {
      return ask({
        title: u.active ? "Disable " + u.username + "?" : "Enable " + u.username + "?",
        text: u.active ? "They're signed out everywhere and can't sign in until you enable the account again." : "",
        ok: u.active ? "Disable" : "Enable", danger: u.active,
        fields: u.active ? [{ name: "reason", label: "Reason (for the activity log)" }] : []
      }).then(function (v) {
        if (v) run(t, A.update(u.id, { active: !u.active, reason: v.reason || "" }), null, "Saving").then(function (d) { applied(d, u.active ? "Account disabled" : "Account enabled"); });
      });
    }
    if (t.matches("[data-delete]")) {
      return ask({ title: "Delete " + u.username + " permanently?", text: "This can't be undone. Type the username to confirm.", ok: "Delete forever", danger: true, confirmText: u.username,
        fields: [{ name: "confirm", label: "Username", placeholder: u.username }] }).then(function (v) {
        if (v) run(t, A.remove(u.id), null, "Deleting").then(function () { toast("Account deleted"); closePanel(); loadUsers(); });
      });
    }
  }

  function panelChange(e) {
    var u = state.user; if (!u) return;
    var el = e.target;
    if (el.dataset.pref) {
      var ch = {}; ch[el.dataset.pref] = el.checked;
      A.update(u.id, ch).then(function (d) { state.user = d; toast("Preference saved"); }, function (er) { el.checked = !el.checked; toast(errText(er), true); });
    }
  }

  /* ------------------------------------------------------------ messages */
  function loadSenders() {
    return A.system().then(function (s) { state.senders = s.senders; return s; });
  }

  function setMode(mode) {
    state.msg.mode = mode;
    $$("[data-msg-mode] button").forEach(function (b) { b.classList.toggle("on", b.dataset.mode === mode); });
    $$("[data-direct-only]").forEach(function (el) { el.hidden = mode !== "direct"; });
    $$("[data-broadcast-only]").forEach(function (el) { el.hidden = mode !== "broadcast"; });
    $("[data-msg-preview]").hidden = mode !== "broadcast";
    $("[data-msg-send]").textContent = mode === "broadcast" ? "Send broadcast…" : "Send";
    $("[data-msg-info]").textContent = "";
  }

  function loadMessages() {
    var from = $("[data-msg-from]");
    var fill = function () { if (!from.options.length) from.innerHTML = senderOptions("support"); renderPreview(); };
    state.senders.length ? fill() : loadSenders().then(fill, function (e) { toast(errText(e), true); });
    var plans = $("[data-aud-plans]");
    if (!plans.children.length) {
      plans.innerHTML = PLAN_ORDER.map(function (p) { return '<button class="ad-chip" data-aud-plan="' + p + '" style="text-transform:capitalize">' + p + "</button>"; }).join("");
    }
    Promise.all([A.events(1, "email"), A.events(1, "broadcast")]).then(function (r) {
      var all = r[0].events.concat(r[1].events).sort(function (a, b) { return a.at < b.at ? 1 : -1; }).slice(0, 15);
      $("[data-sent-list]").innerHTML = all.length ? all.map(eventHtml).join("") : '<p class="ad-muted" style="margin:0">Nothing sent yet.</p>';
    }, function () { $("[data-sent-list]").innerHTML = ""; });
  }

  function renderPreview() {
    var box = state.senders.filter(function (s) { return s.id === $("[data-msg-from]").value; })[0] || { id: "support", display: "MyCraftingAI", address: "support@mycraftingai.com" };
    var TEAMS = { support: "Support", noreply: "News & updates", billing: "Billing", security: "Security", contact: "Team" };
    var sample = { name: "Steve", email: "steve@example.com", plan: "Free" };
    function fill(t) { return t.replace(/\{name\}/g, sample.name).replace(/\{email\}/g, sample.email).replace(/\{plan\}/g, sample.plan); }
    var subject = fill($("[data-msg-subject]").value || "Subject");
    var paras = fill($("[data-msg-body]").value || "Your message appears here.").split(/\n\s*\n/).filter(Boolean);
    $("[data-mail-preview]").innerHTML = '<div class="bar"><b>' + esc(box.display) + "</b> &lt;" + esc(box.address) + "&gt;<br>Subject: " + esc(subject) + "</div>" +
      '<div class="body"><div class="brandline" style="display:flex;align-items:center;gap:10px">' +
      '<img src="assets/img/mail/' + esc(box.id || "support") + '.png" alt="" width="36" height="36" style="border-radius:50%">' +
      '<span>MyCraftingAI<span style="display:block;font-weight:400;font-size:12px;color:#777">' + esc(TEAMS[box.id] || "Team") + "</span></span></div><h4>" + esc(subject) + "</h4>" + paras.map(function (p) { return "<p>" + esc(p) + "</p>"; }).join("") +
      '<p style="color:#888;font-size:12px;margin-top:16px">https://mycraftingai.com</p></div>';
  }

  function segment() {
    return {
      plans: $$("[data-aud-plan].on").map(function (b) { return b.dataset.audPlan; }),
      status: $("[data-aud-status]").value,
      verifiedOnly: $("[data-aud-verified]").checked,
      activeDays: Number($("[data-aud-active]").value) || 0
    };
  }

  function message() {
    return { sender: $("[data-msg-from]").value, subject: $("[data-msg-subject]").value.trim(), body: $("[data-msg-body]").value.trim() };
  }

  function previewAudience(btn) {
    var m = message();
    var body = { sender: m.sender, subject: m.subject || "-", body: m.body || "-", segment: segment(), serviceNotice: $("[data-aud-service]").checked, dryRun: true };
    return run(btn, A.broadcast(body), null, "Counting").then(function (r) {
      $("[data-msg-info]").textContent = num(r.recipients) + " recipient(s)" + (r.sample.length ? " · e.g. " + r.sample.slice(0, 3).join(", ") : "");
      return r;
    });
  }

  function send(btn) {
    var m = message();
    if (!m.subject || !m.body) return toast("Write a subject and a message.", true);
    if (state.msg.mode === "direct") {
      var to = $("[data-msg-to]").value.split(/[\s,;]+/).filter(function (x) { return x.indexOf("@") > 0; });
      if (!to.length) return toast("Add at least one email address.", true);
      return ask({ title: "Send to " + to.length + " address(es)?", text: "From " + m.sender + "@mycraftingai.com: “" + m.subject + "”", ok: "Send" }).then(function (v) {
        if (!v) return;
        run(btn, A.email({ sender: m.sender, to: to, subject: m.subject, body: m.body }), null, "Sending").then(function (r) {
          toast("Sent to " + r.count + " address(es)"); $("[data-msg-to]").value = ""; loadMessages();
        });
      });
    }
    previewAudience(btn).then(function (r) {
      if (!r.recipients) return toast("No one matches this audience.", true);
      ask({
        title: "Send to " + num(r.recipients) + " people?", ok: "Send broadcast", danger: true, confirmText: String(r.recipients),
        text: "Each person gets their own copy from " + m.sender + "@mycraftingai.com. This can't be undone. Type " + r.recipients + " to confirm.",
        fields: [{ name: "confirm", label: "Number of recipients" }]
      }).then(function (v) {
        if (!v) return;
        var body = { sender: m.sender, subject: m.subject, body: m.body, segment: segment(), serviceNotice: $("[data-aud-service]").checked, dryRun: false };
        run(btn, A.broadcast(body), null, "Starting").then(function (res) {
          toast("Broadcast started - " + num(res.recipients) + " emails are going out"); loadMessages();
        });
      });
    });
  }

  /* ------------------------------------------------------------ activity */
  function loadEvents() {
    var ev = state.ev;
    if (!state.quiet) $("[data-events]").innerHTML = '<div class="ad-skel"></div>';
    A.events(ev.page, ev.action).then(function (d) {
      ev.pages = d.pages;
      $("[data-events]").innerHTML = d.events.length ? d.events.map(eventHtml).join("") : '<div class="ad-empty">No activity yet.</div>';
      $("[data-ev-page]").textContent = "Page " + d.page + " of " + d.pages + " · " + num(d.total) + " events";
      $("[data-ev-prev]").disabled = d.page <= 1; $("[data-ev-next]").disabled = d.page >= d.pages;
    }, function (e) { toast(errText(e), true); });
  }

  /* -------------------------------------------------------------- system */
  /* When the website, the desktop app and the server were last updated. */
  function loadUpdates(refresh) {
    var box = $("[data-updates]");
    if (!box) return Promise.resolve();
    if (!box.innerHTML) box.innerHTML = '<div class="ad-card"><p class="ad-muted">Checking...</p></div>';
    return A.updates(refresh).then(function (d) {
      function ago(iso) { return iso ? since(iso) : "-"; }
      function card(title, value, lines, err) {
        return '<div class="ad-card ad-kpi' + (err ? " warn" : "") + '"><div class="k">' + esc(title) + '</div><div class="v">' + esc(value) + "</div>" +
          lines.filter(Boolean).map(function (l) { return '<div class="s">' + l + "</div>"; }).join("") +
          (err ? '<span class="ad-tag warn" style="margin-top:8px;display:inline-block">' + esc(err) + "</span>" : "") + "</div>";
      }
      var w = d.website || {}, a = d.app || {}, s = d.server || {};
      var hours = Math.floor((s.uptimeSeconds || 0) / 3600), mins = Math.floor((s.uptimeSeconds || 0) % 3600 / 60);
      box.innerHTML =
        card("Website", ago(w.updatedAt), [
          w.updatedAt ? esc(when(w.updatedAt)) : "",
          w.commit ? 'Commit <span class="ad-mono">' + esc(w.commit) + "</span>" + (w.message ? " · " + esc(w.message) : "") : "",
          '<a href="' + esc(w.url || "index.html") + '" target="_blank" rel="noopener">Open website ↗</a>'
        ], w.error) +
        card("Desktop app", a.version ? "v" + a.version : "-", [
          a.publishedAt ? "Released " + esc(when(a.publishedAt)) + " (" + esc(ago(a.publishedAt)) + ")" : "",
          a.downloads != null ? num(a.downloads) + " downloads of this version" : "",
          a.size ? (a.size / 1048576).toFixed(0) + " MB installer" : "",
          '<a href="' + esc(a.url) + '" target="_blank" rel="noopener">Releases ↗</a>'
        ], a.error) +
        card("Server", ago(s.startedAt), [
          s.startedAt ? "Last restart / deploy " + esc(when(s.startedAt)) : "",
          "Up " + hours + "h " + ("0" + mins).slice(-2) + "m",
          d.checkedAt ? "Checked " + esc(ago(d.checkedAt)) : ""
        ], "");
    }, function (e) { box.innerHTML = '<div class="ad-card"><p class="ad-muted">' + esc(errText(e)) + "</p></div>"; });
  }

  /* The live app's release notes (latest.json) and the reference library the app
     ships with (data/versions.json, written by tools/export_versions.py). Both are
     static files of this website, so they show exactly what visitors and the app see. */
  function noteHtml(line) {
    return esc(line).replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>").replace(/`([^`]+)`/g, "<code>$1</code>");
  }
  function siteJson(path) {
    return fetch(path + "?" + Date.now(), { cache: "no-store" }).then(function (r) {
      if (!r.ok) throw new Error(path + " - HTTP " + r.status);
      return r.json();
    });
  }
  function loadRelease() {
    var notesBox = $("[data-release-notes]"), kbRows = $("[data-kb-rows]");
    if (!notesBox || !kbRows) return Promise.resolve();
    var live = siteJson("latest.json").then(function (m) {
      var items = String(m.notes || "").split(/\n+/).map(function (l) { return l.replace(/^\s*[-*]\s+/, "").trim(); }).filter(Boolean);
      $("[data-release-title]").textContent = "What's new in v" + (m.version || "?");
      $("[data-release-sub]").textContent = (m.published ? "Released " + when(m.published) + " · " : "") +
        items.length + " change" + (items.length === 1 ? "" : "s") + (m.available === false ? " · download paused" : "");
      var shown = 5;
      notesBox.innerHTML = items.length ? '<ul class="ad-note-list">' + items.map(function (l, i) {
        return "<li" + (i >= shown ? " hidden" : "") + ">" + noteHtml(l) + "</li>";
      }).join("") + "</ul>" + (items.length > shown ? '<button class="btn btn-ghost btn-sm" data-notes-more>Show all ' + items.length + " changes</button>" : "")
        : '<p class="ad-muted">This release has no notes.</p>';
      var more = $("[data-notes-more]");
      if (more) more.addEventListener("click", function () {
        $$(".ad-note-list li[hidden]").forEach(function (li) { li.hidden = false; });
        more.remove();
      });
      return m.version || "";
    }, function (e) { notesBox.innerHTML = '<p class="ad-muted">' + esc(errText(e)) + "</p>"; return ""; });

    var lib = siteJson("data/versions.json");
    return Promise.all([live, lib.catch(function (e) { return { error: e }; })]).then(function (r) {
      var liveVersion = r[0], d = r[1];
      if (!d || d.error) {
        kbRows.innerHTML = '<div class="r"><span>Not published yet</span><span class="ad-hint">Run <code>python tools/export_versions.py</code>, then publish the site.</span></div>';
        return;
      }
      var t = d.totals || {}, per = d.guidesPerVersion || 7;
      function kpi(v, k) { return '<div><b>' + esc(String(v)) + "</b><span>" + esc(k) + "</span></div>"; }
      $("[data-kb-kpis]").innerHTML = kpi(num(t.offered || 0), "loader versions") + kpi(num(t.minecraftVersions || 0), "Minecraft versions") +
        kpi(num(t.complete || 0), "with all " + per + " guides");
      $("[data-kb-sub]").innerHTML = "Library built " + esc(d.libraryBuilt || "-") + " · listed for app v" + esc(d.appVersion || "?") +
        (liveVersion && d.appVersion && liveVersion !== d.appVersion ? ' <span class="ad-tag warn">live app is v' + esc(liveVersion) + "</span>" : "");
      var partial = [];
      kbRows.innerHTML = (d.loaders || []).map(function (l) {
        var full = l.versions.filter(function (v) { return v.complete; }).length;
        l.versions.forEach(function (v) { if (!v.complete) partial.push({ loader: l.label, v: v }); });
        return '<div class="r"><span><b style="color:var(--text)">' + esc(l.label) + "</b> " + esc(l.oldest || "-") + " – " + esc(l.newest || "-") +
          '<br><span style="font-size:12.5px">' + esc((l.usedFor || []).join(" · ")) + "</span></span><span>" + num(l.count) + " versions<br>" +
          '<span class="ad-tag ' + (full === l.count ? "good" : "info") + '">' + full + " complete</span></span></div>";
      }).join("");
      var det = $("[data-kb-partial]");
      det.hidden = !partial.length;
      if (partial.length) {
        det.querySelector("summary").textContent = partial.length + " version" + (partial.length === 1 ? "" : "s") + " with some guides missing";
        $("[data-kb-partial-rows]").innerHTML = partial.map(function (p) {
          return '<div class="r"><span>' + esc(p.loader) + " " + esc(p.v.minecraft) + '</span><span class="ad-muted">' + p.v.guides + " of " + per + " guides</span></div>";
        }).join("");
      }
    });
  }

  /* Live AI queue: calls running / waiting, the adaptive limit and push-backs. */
  function renderQueue(q) {
    var box = $("[data-ai-queue]");
    if (!box) return;
    if (!q || q.enabled === undefined) { box.innerHTML = '<div class="ad-card"><p class="ad-muted">Queue status unavailable.</p></div>'; return; }
    var c = q.counters || {}, pushbacks = 0;
    Object.keys(c).forEach(function (k) { if (k.indexOf("pushback.") === 0) pushbacks += c[k]; });
    function kpi(k, v, s, warn) {
      return '<div class="ad-card ad-kpi' + (warn ? " warn" : "") + '"><div class="k">' + esc(k) + '</div><div class="v">' + esc(String(v)) + '</div><div class="s">' + s + "</div></div>";
    }
    box.innerHTML = !q.enabled ? kpi("Queue", "Off", "AI_QUEUE_ENABLED=false - calls go straight to the provider", true) :
      kpi("Running now", num(q.running) + " / " + num(q.limit),
        (q.keys ? num(q.perKey) + " per key × " + num(q.keys) + " key" + (q.keys === 1 ? "" : "s") + " on = " + num(q.maxLimit) + " max" : "Concurrent provider calls (adaptive limit)") +
        (q.limit < q.maxLimit ? " · lowered after a provider push-back, grows back by itself" : ""), q.limit < q.maxLimit) +
      kpi("Waiting in line", num(q.waiting), q.pausedSeconds ? "New calls paused " + q.pausedSeconds + " s after a push-back" : "Ordered by plan head start", q.waiting > 0) +
      kpi("Average call", (q.avgCallSeconds || 0) + " s", num(c.started || 0) + " started · " + num(c.queued || 0) + " waited in line", false) +
      kpi("Push-backs", num(pushbacks), num(c.retries || 0) + " retries · " + num(c.timeouts || 0) + " timed out · " + num(c.rejected || 0) + " line full", (c.timeouts || 0) > 0);
  }

  /* A provider error in plain words, with what to do about it. */
  function keyError(k) {
    var e = String(k.lastError || "");
    if (!e) return "-";
    if (e === "HTTP 402") return k.status === "degraded"
      ? "Out of balance - top up the provider account. It is re-tried every 2 minutes and comes back by itself."
      : "Was out of balance";
    if (e === "HTTP 401" || e === "HTTP 403") return "Key rejected (" + e + ") - replace it, then press Enable";
    return e;
  }

  /* ------------------------------------------------------ AI provider keys */
  var STATUS_TEXT = { active: "On", disabled: "Off", degraded: "Needs attention" };
  function balanceLine(b) {
    return (b || []).map(function (x) { return money2(x.total, x.currency); }).join(" + ");
  }
  /** One provider check in plain words: {cls, tag, text, good}. */
  function checkInfo(c) {
    var bal = balanceLine(c.balances);
    if (c.ok && c.available === false) return { cls: "warn", tag: "no credit left", text: (bal ? bal + " · " : "") + "top up the provider account", good: false };
    if (c.ok) return { cls: "good", tag: "works", text: bal ? bal + " left" : "", good: true };
    return { cls: c.ok === false ? "bad" : "warn", tag: c.ok === false ? "rejected" : "not checked", text: c.error || "check failed", good: false };
  }
  function checkToast(name, c) {
    var i = checkInfo(c);
    toast(name + ": " + i.tag + (i.text ? " · " + i.text : ""), !i.good);
  }
  function renderKeys(s) {
    state.sys = s;
    if (s.aiQueue) renderQueue(s.aiQueue);  // the queue's maximum follows the keys that are on
    var keys = s.keys || [], active = keys.filter(function (k) { return k.status === "active"; });
    var checks = state.keyChecks || (state.keyChecks = {});
    $("[data-provider]").innerHTML =
      "<span>Provider address</span><code>" + esc((s.provider && s.provider.baseUrl) || "-") + "</code>" +
      '<button class="btn btn-ghost btn-sm" data-goto-setting="deepseek_base_url">Change</button>' +
      (keys.length && !active.length ? '<span class="ad-tag bad">No key is on - AI requests fail for everyone</span>'
        : active.length ? '<span class="ad-tag good">' + active.length + " of " + keys.length + " key" + (keys.length === 1 ? "" : "s") + " on</span>" : "");
    $("[data-keys]").innerHTML = keys.length ? keys.map(function (k) {
      var on = k.status === "active", tag = on ? "good" : k.status === "degraded" ? "warn" : "plan";
      var check = checks[k.id], last;
      if (check) {
        var ci = checkInfo(check);
        last = '<span class="ad-tag ' + ci.cls + '">' + esc(ci.tag) + "</span> " + esc(ci.text) +
          '<div class="ad-muted" style="font-size:12px">checked just now</div>';
      } else {
        last = '<span class="ad-muted" style="font-size:13px">' + esc(keyError(k)) + (k.lastErrorAt ? "<br>" + since(k.lastErrorAt) : "") + "</span>";
      }
      var others = keys.filter(function (o) { return o.id !== k.id && o.status !== "disabled"; }).length;
      return '<tr data-key-row="' + esc(k.id) + '"><td><b>' + esc(k.label) + "</b>" +
        '<div class="hint">' + esc(k.hint || "") + ' <span class="ad-muted" style="font:12px var(--font)">· added ' + since(k.added) + "</span></div></td>" +
        '<td><span class="ad-tag ' + (k.pool === "priority" ? "paid" : "plan") + '">' + esc(k.pool) + "</span></td>" +
        '<td><label class="ad-toggle" title="' + (on ? "Switch this key off" : "Switch this key on") + '"><input type="checkbox" data-key-toggle="' + esc(k.id) + '"' + (on ? " checked" : "") + "><i></i></label> " +
          '<span class="ad-tag ' + tag + '">' + esc(STATUS_TEXT[k.status] || k.status) + "</span></td>" +
        "<td>" + num(k.users) + (k.maxUsers ? " / " + num(k.maxUsers) : "") + "</td>" +
        "<td>" + keyCalls(k) + "</td>" +
        "<td>" + last + "</td>" +
        '<td><div class="acts">' +
          '<button class="btn btn-ghost btn-sm" data-key-act="test" data-id="' + esc(k.id) + '">Test</button>' +
          '<button class="btn btn-ghost btn-sm" data-key-act="edit" data-id="' + esc(k.id) + '">Edit</button>' +
          (others || !on ? '<button class="btn btn-sm" data-key-act="only" data-id="' + esc(k.id) + '">Use only this</button>' : "") +
          '<button class="btn btn-ghost btn-sm" data-key-act="remove" data-id="' + esc(k.id) + '">Remove</button>' +
        "</div></td></tr>";
    }).join("") : '<tr><td colspan="7"><div class="ad-empty">No AI keys yet. Press “+ Add key” and paste the API key from your provider account.</div></td></tr>';
  }
  /* Calls on one key: running now out of its share of the queue, total started, push-backs. */
  function keyCalls(k) {
    var kq = k.queue || {}, q = (state.sys && state.sys.aiQueue) || {};
    var share = k.status === "active" && q.perKey ? " / " + num(q.perKey) : "";
    return "<b>" + num(kq.running || 0) + share + '</b> <span class="ad-muted" style="font-size:12px">now</span>' +
      '<div class="ad-muted" style="font-size:12px">' + num(kq.started || 0) + " started · " + num(kq.pushbacks || 0) + " push-back" + (kq.pushbacks === 1 ? "" : "s") + "</div>";
  }
  function keyById(id) { return ((state.sys && state.sys.keys) || []).filter(function (k) { return k.id === id; })[0] || {}; }

  function addKeyDialog(btn) {
    return ask({
      title: "Add an AI provider key",
      text: "Paste the API key from your provider account. It is sent once over HTTPS, stored encrypted and never shown again - the panel only shows its last four characters.",
      ok: "Add key",
      fields: [
        { name: "label", label: "Name", placeholder: "e.g. Main account, Backup account" },
        { name: "secret", label: "API key", type: "password", placeholder: "sk-…" },
        { name: "pool", label: "Pool", type: "select", value: "standard", options: [["standard", "Standard - used for every plan"], ["priority", "Priority - plans with priority access use it first"]] },
        { name: "maxUsers", label: "Most accounts on this key (0 = no limit)", type: "number", value: 0 },
        { name: "verify", label: "Check the key with the provider before adding it", type: "checkbox", value: true },
        { name: "exclusive", label: "Switch to this key now - turn every other key off", type: "checkbox", value: false }
      ]
    }).then(function (v) {
      if (!v) return;
      var secret = (v.secret || "").trim();
      if (!secret) return toast("Paste the API key first.", true);
      run(btn, A.addKey({ secret: secret, label: (v.label || "").trim(), pool: v.pool, maxUsers: Math.max(0, Math.round(Number(v.maxUsers) || 0)),
        verify: !!v.verify, exclusive: !!v.exclusive }), null, "Adding").then(function (r) {
        var check = r.added.check || {};
        (state.keyChecks || (state.keyChecks = {}))[r.added.id] = check.ok === null && check.error === "not checked" ? undefined : check;
        renderKeys(r);
        var ai = check.error === "not checked" ? null : checkInfo(check);
        toast("“" + r.added.label + "” added" + (ai ? " · " + ai.tag + (ai.text ? " · " + ai.text : "") : " (not checked)") +
          (r.added.switchedOff ? " · " + r.added.switchedOff + " other key(s) switched off" : ""), !!ai && !ai.good);
        loadBalance(true);
      });
    });
  }

  function keyAction(act, id, btn) {
    var k = keyById(id), name = "“" + (k.label || "this key") + "”";
    if (act === "test") {
      return run(btn, A.testKey(id), null, "Testing").then(function (r) {
        (state.keyChecks || (state.keyChecks = {}))[id] = r.test;
        renderKeys(r);
        if (r.test.recovered) toast(name + " works again and is back on");
        else checkToast(name, r.test);
      });
    }
    if (act === "edit") {
      return ask({ title: "Edit " + name, ok: "Save", fields: [
        { name: "label", label: "Name", value: k.label },
        { name: "pool", label: "Pool", type: "select", value: k.pool, options: [["standard", "Standard - used for every plan"], ["priority", "Priority - plans with priority access use it first"]] },
        { name: "maxUsers", label: "Most accounts on this key (0 = no limit)", type: "number", value: k.maxUsers || 0 }
      ] }).then(function (v) {
        if (!v) return;
        run(btn, A.updateKey(id, { label: (v.label || "").trim(), pool: v.pool, maxUsers: Math.max(0, Math.round(Number(v.maxUsers) || 0)) }), "Key saved", "Saving").then(renderKeys);
      });
    }
    if (act === "only") {
      return ask({ title: "Use only " + name + "?", text: "This key is switched on and every other key is switched off. Accounts on the other keys move to this one with their next AI request - nothing is lost and nobody has to restart.", ok: "Use only this key" }).then(function (v) {
        if (v) run(btn, A.updateKey(id, { exclusive: true }), name + " is now the only active key", "Switching").then(renderKeys);
      });
    }
    if (act === "remove") {
      var label = k.label || "";
      return ask({ title: "Remove " + name + "?", danger: true, ok: "Remove key", confirmText: label,
        text: "The encrypted key is deleted from the server. " + (k.users ? num(k.users) + " account(s) on it move to another active key with their next request. " : "") + "Type " + label + " to confirm.",
        fields: [{ name: "confirm", label: "Key name" }] }).then(function (v) {
        if (v) run(btn, A.removeKey(id), name + " removed", "Removing").then(renderKeys);
      });
    }
  }

  function toggleKey(input) {
    var id = input.dataset.keyToggle, on = input.checked, k = keyById(id), name = "“" + (k.label || "this key") + "”";
    var activeOthers = ((state.sys && state.sys.keys) || []).filter(function (o) { return o.id !== id && o.status === "active"; }).length;
    input.checked = !on; // stays as it was until confirmed
    ask({
      title: (on ? "Switch on " : "Switch off ") + name + "?", danger: !on && !activeOthers, ok: on ? "Switch on" : "Switch off",
      text: on ? "New AI requests can use it straight away." : activeOthers ? "Accounts on it move to another active key with their next request." : "It is the last key that is on - AI requests will fail for everyone until a key is switched on."
    }).then(function (v) {
      if (!v) return;
      run(null, A.updateKey(id, { active: on }), name + (on ? " is on" : " is off"), "Saving").then(renderKeys);
    });
  }

  /* ------------------------------------------------------- server settings */
  var SRV = { data: null, section: "", filter: "", changed: false };
  function srvSpec(name) { return ((SRV.data && SRV.data.settings) || []).filter(function (s) { return s.name === name; })[0]; }
  function srvText(s, v) {
    if (v === null || v === undefined) return s.kind === "optional_int" ? "plan default (" + num(s.planDefault) + ")" : "-";
    if (s.kind === "bool") return v ? "On" : "Off";
    if (s.kind === "model_map") return Object.keys(v).length + " model names";
    if (s.kind === "choice") return ((s.options || []).filter(function (o) { return o[0] === v; })[0] || [v, v])[1];
    if ((s.kind === "text" || s.kind === "version" || s.kind === "sitekey") && !v) return s.kind === "text" ? "the standard text" : "not set";
    if (s.kind === "plan_seconds") return (s.plans || []).map(function (p) { return cap(p) + " " + num(v[p] || 0) + " s"; }).join(" · ");
    if (s.kind === "int" || s.kind === "float" || s.kind === "optional_int") return num(v / (s.scale || 1)) + (s.unit ? " " + s.unit : "");
    return String(v);
  }
  function srvControl(s) {
    var v = s.value, scale = s.scale || 1;
    if (s.kind === "bool") {
      return '<div class="row"><label class="ad-toggle' + (s.danger ? " danger" : "") + '"><input type="checkbox" data-srv-input' + (v ? " checked" : "") + '><i></i></label><span class="ad-muted" style="font-size:13px" data-srv-boolText>' + (v ? "On" : "Off") + "</span></div>";
    }
    if (s.kind === "plan_seconds") {
      return '<div class="ad-plansec">' + (s.plans || []).map(function (p) {
        return "<label>" + esc(cap(p)) + '<input class="input" type="number" min="0" max="' + (s.max || 3600) + '" step="1" data-srv-plan="' + esc(p) + '" value="' + esc((v || {})[p] || 0) + '"></label>';
      }).join("") + "</div>";
    }
    if (s.kind === "choice") {
      return '<select class="input" data-srv-input>' + (s.options || []).map(function (o) {
        return '<option value="' + esc(o[0]) + '"' + (o[0] === v ? " selected" : "") + ">" + esc(o[1]) + "</option>";
      }).join("") + "</select>";
    }
    if (s.kind === "text") {
      return '<textarea data-srv-input maxlength="600" rows="3" placeholder="' + esc(APP_DEFAULT_MESSAGE) + '">' + esc(v || "") + "</textarea>";
    }
    if (s.kind === "version") {
      return '<input class="input" data-srv-input spellcheck="false" inputmode="decimal" placeholder="e.g. 1.1.22" value="' + esc(v || "") + '"><div class="ad-srv-note" data-srv-below></div>';
    }
    if (s.kind === "model_map") {
      return '<textarea data-srv-input spellcheck="false" wrap="off">' + esc(Object.keys(v || {}).map(function (k) { return k + " = " + v[k]; }).join("\n")) + "</textarea>";
    }
    if (s.kind === "int" || s.kind === "float" || s.kind === "optional_int") {
      var shown = v === null || v === undefined ? "" : v / scale;
      return '<span class="ad-unit"><input class="input" type="number" data-srv-input step="' + (s.kind === "float" ? "any" : "1") + '"' +
        (s.min != null ? ' min="' + s.min / scale + '"' : "") + (s.max != null ? ' max="' + s.max / scale + '"' : "") +
        ' value="' + esc(shown) + '"' + (s.kind === "optional_int" ? ' placeholder="' + esc("Plan default: " + num(s.planDefault)) + '"' : "") + "><i>" + esc(s.unit || "") + "</i></span>";
    }
    return '<input class="input" data-srv-input spellcheck="false" value="' + esc(v || "") + '">';
  }
  function readSrv(row, s) {
    if (s.kind === "bool") return $("[data-srv-input]", row).checked;
    if (s.kind === "plan_seconds") {
      var o = {}; $$("[data-srv-plan]", row).forEach(function (i) { o[i.dataset.srvPlan] = Number(i.value || 0); }); return o;
    }
    if (s.kind === "model_map") {
      var m = {}, lines = $("[data-srv-input]", row).value.split(/\n/);
      lines.forEach(function (line, n) {
        if (!line.trim()) return;
        var parts = line.split(/\s*[=:]\s*/);
        if (parts.length !== 2 || !parts[0].trim() || !parts[1].trim()) throw new Error("Line " + (n + 1) + ": write it as  app-name = provider-model");
        m[parts[0].trim().toLowerCase()] = parts[1].trim();
      });
      return m;
    }
    var raw = $("[data-srv-input]", row).value.trim();
    if (s.kind === "optional_int") return raw === "" ? null : Number(raw);
    if (s.kind === "int") return (s.scale || 1) > 1 ? Math.round(Number(raw) * s.scale) : Number(raw);
    if (s.kind === "float") return Number(raw);
    return raw;
  }
  function srvDirty(row) {
    var s = srvSpec(row.dataset.srvRow), dirty;
    try { dirty = JSON.stringify(readSrv(row, s)) !== JSON.stringify(s.value); } catch (e) { dirty = true; }
    row.classList.toggle("dirty", dirty);
    var save = $("[data-srv-save]", row); if (save) save.disabled = !dirty;
  }
  function loadServer() {
    if (!SRV.data) $("[data-srv]").innerHTML = '<div class="ad-skel"></div>';
    return A.serverSettings().then(renderServer, function (e) { $("[data-srv]").innerHTML = '<div class="ad-card"><p class="ad-muted">' + esc(errText(e)) + "</p></div>"; });
  }
  function renderServer(d) {
    if (d) SRV.data = d;
    d = SRV.data;
    if (!d) return;
    var changed = d.settings.filter(function (s) { return s.overridden; }).length, badge = $("[data-srv-badge]");
    if (badge) { badge.hidden = !changed; badge.textContent = changed; badge.title = changed + " setting(s) differ from the server defaults"; }
    $("[data-srv-sections]").innerHTML = [["", "All"]].concat(d.sections.map(function (s) { return [s.id, s.label]; })).map(function (s) {
      return '<button type="button" class="ad-chip' + (SRV.section === s[0] ? " on" : "") + '" data-srv-section="' + esc(s[0]) + '">' + esc(s[1]) + "</button>";
    }).join("");
    var words = SRV.filter.toLowerCase().split(/\s+/).filter(Boolean);
    var html = d.sections.map(function (sec) {
      if (SRV.section && SRV.section !== sec.id) return "";
      var rows = d.settings.filter(function (s) {
        if (s.section !== sec.id || (SRV.changed && !s.overridden)) return false;
        var hay = (s.label + " " + s.help + " " + s.name + " " + sec.label).toLowerCase();
        return words.every(function (w) { return hay.indexOf(w) >= 0; });
      });
      if (!rows.length) return "";
      return '<div class="ad-srv-section"><div class="ad-srv-head"><h2>' + esc(sec.label) + "</h2><p>" + esc(sec.help) + "</p>" +
        (sec.id === "app" ? appVersionsInfo(d.app) : "") + (sec.id === "security" ? captchaInfo(d.captcha) : "") + '</div><div class="ad-card">' +
        rows.map(function (s) {
          return '<div class="ad-set" data-srv-row="' + esc(s.name) + '"><div class="ad-set-l"><b>' + esc(s.label) + "</b>" + (s.help ? "<p>" + esc(s.help) + "</p>" : "") +
            '<div class="meta">' + (s.overridden ? '<span class="ad-tag info">changed</span> server default: ' + esc(srvText(s, s.default)) : '<span class="ad-tag plan">default</span>') +
            (s.danger ? ' <span class="ad-tag warn">affects everyone</span>' : "") + " <code>" + esc(s.name.toUpperCase()) + "</code></div></div>" +
            '<div class="ad-set-r">' + srvControl(s) +
            (s.kind === "bool" ? "" : '<div class="ad-set-acts">' + (s.overridden ? '<button class="btn btn-ghost btn-sm" data-srv-reset>Use default</button>' : "") +
              '<button class="btn btn-primary btn-sm" data-srv-save disabled>Save</button></div>') +
            (s.kind === "bool" && s.overridden ? '<div class="ad-set-acts"><button class="btn btn-ghost btn-sm" data-srv-reset>Use default</button></div>' : "") +
            "</div></div>";
        }).join("") + "</div></div>";
    }).join("");
    $("[data-srv]").innerHTML = html || '<div class="ad-card"><div class="ad-empty">No setting matches.</div></div>';
    $$("[data-srv-below]").forEach(function (box) { srvBelow(box.closest("[data-srv-row]")); });
  }
  var APP_DEFAULT_MESSAGE = "This version of MyCraftingAI is no longer supported. Update to keep building mods - your projects and settings are kept.";
  /** Same rule as the server (app/services/app_policy.py): numbers, so 1.1.9 < 1.1.10. */
  function versionParts(v) {
    var parts = String(v || "").trim().replace(/^v/i, "").split(/[-+]/)[0].split(".").map(function (p) { var m = /^\d+/.exec(p); return m ? Number(m[0]) : 0; });
    while (parts.length < 3) parts.push(0);
    return parts;
  }
  function versionBelow(v, min) {
    if (!String(min || "").trim()) return false;
    var a = versionParts(v), b = versionParts(min), n = Math.max(a.length, b.length);
    for (var i = 0; i < n; i++) { var x = a[i] || 0, y = b[i] || 0; if (x !== y) return x < y; }
    return false;
  }
  /** How many app users (seen this week) a minimum would lock out. */
  function belowCount(min) {
    var rows = ((SRV.data || {}).app || {}).versions || [], total = 0, below = 0;
    rows.forEach(function (r) { total += r.users || 0; if (versionBelow(r.version, min)) below += r.users || 0; });
    return { below: below, total: total };
  }
  function appVersionsInfo(app) {
    app = app || {};
    var rows = (app.versions || []).map(function (r) { return "<b>" + esc(r.version) + "</b> " + num(r.users); }).join(" · ");
    return '<p class="ad-srv-note">Download page has <b>' + esc(app.latest || "unknown") + "</b>." +
      (rows ? " App versions used this week (accounts): " + rows : " No app use recorded this week.") + "</p>";
  }
  function captchaInfo(c) {
    if (!c) return "";
    return '<p class="ad-srv-note">Robot check is <b class="' + (c.on ? "ok" : "warn") + '">' + (c.on ? "ON" : "OFF") + "</b>" +
      (c.on ? " for website sign-in and sign-up." : " - " + esc((c.missing || []).join(", ")) + ".") + "</p>";
  }
  function srvBelow(row) {
    var box = row && $("[data-srv-below]", row);
    if (!box) return;
    var min = $("[data-srv-input]", row).value.trim(), app = (SRV.data || {}).app || {};
    if (!min) { box.innerHTML = ""; return; }
    if (!/^\d{1,4}(\.\d{1,4}){0,3}$/.test(min.replace(/^v/i, ""))) { box.innerHTML = '<span class="warn">Write it like 1.1.22</span>'; return; }
    var c = belowCount(min), late = app.latest && versionBelow(app.latest, min);
    box.innerHTML = (late ? '<span class="bad">Newer than the download page (' + esc(app.latest) + ") - publish it first, or nobody can update.</span> " : "") +
      (c.total ? "<b>" + num(c.below) + "</b> of " + num(c.total) + " app users this week are below " + esc(min) + "." : "No app use recorded this week.");
  }
  function saveServerSetting(row, value, btn) {
    var s = srvSpec(row.dataset.srvRow), change = {};
    change[s.name] = value;
    var apply = function () {
      return run(btn, A.setServerSettings(change), s.label + " saved - every server uses it within seconds", "Saving").then(function (d) {
        renderServer(d);
        if (s.name === "deepseek_base_url" && state.sys) loadSystem();
      });
    };
    if (s.name === "force_update_enabled" && value === true) {
      var min = (srvSpec("min_required_app_version") || {}).value || "", c = belowCount(min), app = SRV.data.app || {};
      if (!min) { toast("Set the lowest app version allowed first.", true); return renderServer(); }
      return ask({
        title: "Make everyone below " + min + " update?",
        text: num(c.below) + " of " + num(c.total) + " app users this week are on an older version. Right away their app shows a window " +
          "that can't be closed, with only “Update now” and “Uninstall”, and their AI stops. " +
          (app.latest ? "The download page has " + app.latest + ". " : "The newest release couldn't be checked - make sure " + min + " is published. ") +
          "Type " + min + " to confirm.",
        ok: "Turn on force update", danger: true, confirmText: min,
        fields: [{ name: "confirm", label: "Required version", placeholder: min }]
      }).then(function (v) { if (v) return apply(); renderServer(); });
    }
    if (!s.danger) return apply();
    return ask({ title: "Change “" + s.label + "”?", text: (s.help ? s.help + " " : "") + "New value: " + srvText(s, value) + ".", ok: "Apply change", danger: true }).then(function (v) {
      if (v) return apply();
      renderServer();
    });
  }

  /* ------------------------------------------------------- plans & pricing */
  var PR = { data: null, draft: null };
  var THINK_LABEL = { none: "None only", low: "Up to Low", normal: "Up to Normal", high: "All, up to High" };
  function prClone(o) { return JSON.parse(JSON.stringify(o)); }
  function prGet(path) { return path.split(".").reduce(function (o, k) { return o == null ? o : o[k]; }, PR.draft); }
  function prSet(path, value) {
    var keys = path.split("."), last = keys.pop();
    var target = keys.reduce(function (o, k) { return o[k]; }, PR.draft);
    target[last] = value;
  }
  function prDirty() { return PR.data && JSON.stringify(PR.draft) !== JSON.stringify(PR.data.catalog); }
  /** USD of AI cost one Coin stands for (draft value). */
  PR.coinValue = function () { return Number(((PR.draft || {}).coins || {}).usdPer1000Coins || 0.3) / 1000; };
  function prQuote(coins) {
    var t = PR.draft.topup, base = Math.round(coins / 1000 * Math.round(t.pricePer1000Coins * 100));
    var pack = (t.packs || []).filter(function (p) { return Number(p.coins) === coins; })[0];
    var price = pack ? Math.round(pack.price * 100) : base;
    var fee = prGross(price, t) - price;
    return { base: base, price: price, fee: fee, total: price + fee, off: base && base > price ? Math.round((base - price) * 100 / base) : 0 };
  }
  /** Same as the server (app/core/plans.py gross_cents): (base + fixed) / (1 - fee %), half-up to the cent. */
  function prGross(cents, t) {
    if (cents <= 0) return 0;
    var exact = (cents + Math.round(Number(t.feeFixed) * 100)) / (1 - Number(t.feePercent) / 100);
    return Math.floor(Math.round(exact * 100) / 100 + 0.5);
  }
  /** Dodo's published fees (same as the server's plans.DODO_FEE): 4% + $0.40, +1.5% for cards
   *  outside the US, +0.5% on subscriptions; rounded up to the cent. */
  var DODO_FEE = { base: 4.0, intl: 1.5, sub: 0.5, fixed: 40 };
  function dodoFee(cents, intl, sub) {
    var pct = DODO_FEE.base + (intl ? DODO_FEE.intl : 0) + (sub ? DODO_FEE.sub : 0);
    return Math.ceil(cents * pct / 100 + DODO_FEE.fixed - 1e-9);
  }
  /** What one subscription payment leaves after Dodo's fee: non-US card (most customers) by default. */
  function prNet(price, t, us) {
    if (!price) return 0;
    var cents = Math.round(price * 100);
    return Math.max(0, cents - dodoFee(cents, !us, true));
  }
  /** "$0.72 (non-US card) - $0.75 (US card)": the range a subscription payment leaves. */
  function prKeep(price) {
    var low = prNet(price, null, false), high = prNet(price, null, true);
    return low === high ? usd(low) : usd(low) + "–" + usd(high);
  }
  function prNum(path, label, opts) {
    opts = opts || {};
    var v = prGet(path);
    var type = opts.rate ? "rate" : opts.money ? "money" : "int";
    return "<label>" + esc(label) + '<span class="ad-unit"><input class="input" type="number" data-pr="' + path + '" data-pr-type="' + type + '"' +
      ' step="' + (opts.rate ? "0.001" : opts.money ? "0.01" : (opts.step || 1)) + '" min="0" value="' + (v == null ? "" : esc(v)) + '"' + (opts.placeholder ? ' placeholder="' + esc(opts.placeholder) + '"' : "") +
      "><i>" + esc(opts.unit || "") + "</i></span>" + (opts.hint ? '<small class="ad-hint">' + esc(opts.hint) + "</small>" : "") + "</label>";
  }
  function prPlanCard(id) {
    var p = PR.draft.plans[id], base = "plans." + id, features = PR.data.features;
    var allowance;
    if (p.period === "day") {
      allowance = (id === "free" ? '<div class="ad-pr-two">' +
        prNum(base + ".starterCoins", "Starter Coins (once)", { unit: "Coins", step: 10, hint: "Given once per account, AI only - never usable in a marketplace" }) +
        prNum(base + ".starterDays", "Valid for", { unit: "days", step: 1, hint: "365 = 12 months" }) + "</div>" : "") +
        prNum(base + ".dailyCoins", "Coins per day", { unit: "Coins", step: 1, hint: Number(p.dailyCoins) ? "Refills at " + refillText() : "0 = no daily refill" });
    }
    else if (p.period === "month") allowance = '<div class="ad-pr-two">' + prNum(base + ".firstMonthCoins", "First month", { unit: "Coins", step: 100, hint: "Once per account" }) +
      prNum(base + ".monthlyCoins", "Every month after", { unit: "Coins", step: 100,
        hint: p.monthlyCoins ? "≈ " + usd(Math.round(p.monthlyCoins * PR.coinValue() * 100)) + " of AI cost" : "" }) + "</div>";
    else allowance = '<p class="ad-hint">No plan allowance - set a custom allowance per account (Users → AI &amp; Coins).</p>';
    return '<div class="ad-card ad-pr-plan" data-pr-plan="' + id + '"><div class="ad-pr-top"><input class="input ad-pr-name" data-pr="' + base + '.name" data-pr-type="text" maxlength="40" value="' + esc(p.name) + '">' +
      '<span class="ad-tag plan">' + esc(id) + "</span>" + (p.period === "month" ? '<span class="ad-tag info">monthly</span>' : p.period === "day" ? '<span class="ad-tag plan">daily</span>' : "") + "</div>" +
      '<div class="ad-form">' +
      (id === "free" ? "" : prNum(base + ".price", id === "enterprise" ? "Price (blank = Custom)" : "Price per month", { money: true, unit: "USD", placeholder: id === "enterprise" ? "Custom" : "",
        hint: id !== "enterprise" && p.price ? "Before tax. You keep " + prKeep(p.price) + " per payment after Dodo's fee (6% + $0.40 for non-US cards, 4.5% + $0.40 for US cards)" : "" })) +
      allowance +
      '<label>Thinking modes<select data-pr="' + base + '.maxThinking" data-pr-type="text">' + PR.data.thinking.map(function (l) {
        return '<option value="' + l + '"' + (p.maxThinking === l ? " selected" : "") + ">" + esc(THINK_LABEL[l] || l) + "</option>";
      }).join("") + "</select></label>" +
      '<fieldset class="ad-pr-feats"><legend>Included</legend>' + features.map(function (f) {
        var on = (p.features || []).indexOf(f.id) >= 0;
        return '<label class="ad-check"><input type="checkbox" data-pr-feature="' + id + '" value="' + f.id + '"' + (on ? " checked" : "") + (f.id === "assistant" ? " disabled" : "") + "> " + esc(f.label) + "</label>";
      }).join("") + "</fieldset>" +
      '<label>Tagline<input class="input" data-pr="' + base + '.tagline" data-pr-type="text" maxlength="120" value="' + esc(p.tagline || "") + '"></label>' +
      '<label>Card highlights <small class="ad-hint">one per line, max 10 - a line with "not included" is shown greyed out</small><textarea data-pr="' + base + '.highlights" data-pr-type="lines" rows="5">' + esc((p.highlights || []).join("\n")) + "</textarea></label>" +
      '<label class="ad-check"><input type="checkbox" data-pr="' + base + '.popular" data-pr-type="bool"' + (p.popular ? " checked" : "") + '> Show as "Most picked"</label>' +
      "</div></div>";
  }
  function prTopupCard() {
    var t = PR.draft.topup;
    var packs = (t.packs || []).map(function (p, i) {
      var q = prQuote(Number(p.coins));
      var exactOff = q.base ? Math.round((q.base - q.price) * 1000 / q.base) / 10 : 0;
      return '<div class="ad-pr-pack"><span class="ad-unit"><input class="input" type="number" min="1" step="100" data-pr-pack="' + i + '" data-pr-field="coins" value="' + esc(p.coins) + '"><i>Coins</i></span>' +
        '<span class="ad-unit" title="Discount off the base rate - sets the price"><input class="input" type="number" min="0" max="95" step="0.5" data-pr-pack="' + i + '" data-pr-field="discount" value="' + esc(Math.max(0, exactOff)) + '"><i>% off</i></span>' +
        '<span class="ad-unit"><input class="input" type="number" min="0.01" step="0.01" data-pr-pack="' + i + '" data-pr-field="price" value="' + esc(p.price) + '"><i>USD</i></span>' +
        '<span class="ad-pr-q">' + (q.off ? '<span class="ad-tag good">shown as ' + q.off + "% off</span> " : '<span class="ad-tag plan">base rate</span> ') + "+" + usd(q.fee) + " fee = <b>" + usd(q.total) + "</b></span>" +
        '<button class="btn btn-ghost btn-sm" type="button" data-pr-pack-remove="' + i + '" aria-label="Remove package">✕</button></div>';
    }).join("");
    var examples = [500, 1000, 3000].map(function (n) {
      var q = prQuote(n);
      return '<div class="r"><span>' + num(n) + " Coins</span><span>" + usd(q.price) + " + " + usd(q.fee) + " fee = <b>" + usd(q.total) + "</b></span></div>";
    }).join("");
    var margin = Number(t.pricePer1000Coins) / Math.max(0.0001, PR.coinValue() * 1000);
    return '<div class="ad-card ad-pr-topup"><div class="ad-inline" style="justify-content:space-between"><div><h3>Coin top-ups</h3><p class="ad-sub" style="margin:0">One-off Coin purchases on any plan. Used after the plan Coins (and pay off any owed Coins first); valid for the days set below.</p></div>' +
      '<label class="ad-toggle"><input type="checkbox" data-pr="topup.enabled" data-pr-type="bool"' + (t.enabled ? " checked" : "") + "><i></i></label></div>" +
      '<div class="ad-form ad-pr-grid">' +
      prNum("topup.pricePer1000Coins", "Price per 1,000 Coins", { money: true, unit: "USD",
        hint: "What you keep after Dodo's fee - " + (Math.round(margin * 10) / 10) + "× the AI cost of those Coins" }) +
      prNum("topup.feePercent", "Dodo Payments fee", { money: true, unit: "%", hint: "Added on top of the price. Dodo takes 4% for US cards and 5.5% for cards from other countries - 5.5 covers everyone" }) +
      prNum("topup.feeFixed", "Fixed fee per payment", { money: true, unit: "USD", hint: "Dodo's fixed part ($0.40)" }) +
      prNum("topup.validityDays", "Valid for", { unit: "days" }) +
      prNum("topup.minCoins", "Smallest custom top-up", { unit: "Coins", step: 100 }) +
      prNum("topup.maxCoins", "Largest custom top-up", { unit: "Coins", step: 1000 }) +
      prNum("topup.stepCoins", "Custom amounts in steps of", { unit: "Coins", step: 100 }) +
      "</div>" +
      '<h4 class="ad-pr-h4">Preset packages <small class="ad-hint">priced below the base rate = shown as a discount</small></h4>' +
      '<div class="ad-pr-packs">' + (packs || '<p class="ad-hint">No packages - only custom amounts.</p>') + "</div>" +
      '<button class="btn btn-sm" type="button" data-pr-pack-add' + ((t.packs || []).length >= 8 ? " disabled" : "") + ">+ Add package</button>" +
      '<h4 class="ad-pr-h4">Custom amount examples</h4><div class="ad-rows">' + examples + "</div></div>";
  }
  /** Yearly terms for a plan from the draft - same rule as the server (app/core/plans.py yearly_terms). */
  function prYearly(id) {
    var p = PR.draft.plans[id], y = PR.draft.yearly || {};
    if (!p || p.period !== "month" || !p.price || y.enabled === false) return null;
    var full = Math.round(p.price * 100) * 12;
    var price = Math.round(full * (100 - Number(y.discountPercent || 0)) / 100);
    var base = (p.monthlyCoins || 0) * 12, coins = Math.round(base * (100 + Number(y.bonusCoinsPercent || 0)) / 100);
    return { full: full, price: price, perMonth: Math.round(price / 12), coins: coins, bonus: coins - base };
  }
  /** The Coin value and the AI provider's rates (catalogue "coins"): what each request is charged. */
  function prCoinsCard() {
    var c = PR.draft.coins || {};
    var rates = (c.rates || {});
    function perK(rate) { return Number(rate || 0) * 1000 / Math.max(0.0001, Number(c.usdPer1000Coins || 0.3)); }
    function rateRows(period, label) {
      var r = rates[period] || {};
      return '<h4 class="ad-pr-h4">' + label + ' rates <small class="ad-hint">USD per 1M tokens · what that is in Coins per 1M</small></h4>' +
        '<div class="ad-form ad-pr-grid">' +
        prNum("coins.rates." + period + ".cacheHit", "Cached input", { rate: true, unit: "USD", hint: coinText(perK(r.cacheHit)) + " Coins per 1M" }) +
        prNum("coins.rates." + period + ".cacheMiss", "Uncached input", { rate: true, unit: "USD", hint: coinText(perK(r.cacheMiss)) + " Coins per 1M" }) +
        prNum("coins.rates." + period + ".output", "Output and reasoning", { rate: true, unit: "USD", hint: coinText(perK(r.output)) + " Coins per 1M" }) +
        "</div>";
    }
    // A typical request: 12,000 input tokens (65% cached) and 4,000 output tokens.
    var off = rates.offPeak || {};
    var sample = (4200 * Number(off.cacheMiss || 0) + 7800 * Number(off.cacheHit || 0) + 4000 * Number(off.output || 0)) / 1e6;
    var windows = (c.peakHoursUtc || []).map(function (w) { return ("0" + w[0]).slice(-2) + ":00-" + ("0" + w[1]).slice(-2) + ":00"; }).join(", ");
    if (windows && tzName() !== "UTC") {  // the same hours on the admin's clock
      var at = function (h) { var d = new Date(); d.setUTCHours(h, 0, 0, 0); return tzClock(d); };
      windows += " (" + (c.peakHoursUtc || []).map(function (w) { return at(w[0]) + "-" + at(w[1]); }).join(", ") + " " + tzTag() + ")";
    }
    return '<div class="ad-card ad-pr-coins"><h3>Coins &amp; AI cost</h3>' +
      '<p class="ad-sub">Every AI request is charged its real provider cost in Coins: (uncached input × rate + cached input × rate + output × rate) ÷ 1M, at the value below. ' +
      "Keep the rates equal to the provider's published prices; changes apply to the next request.</p>" +
      '<div class="ad-form ad-pr-grid">' +
      prNum("coins.usdPer1000Coins", "1,000 Coins are worth", { rate: true, unit: "USD", hint: "of AI provider cost (the plan and top-up prices sit on top)" }) +
      "</div>" + rateRows("offPeak", "Off-peak") + rateRows("peak", "Peak") +
      '<div class="ad-rows" style="margin-top:10px"><div class="r"><span>Peak hours (weekdays, UTC)</span><span>' + esc(windows || "none") + "</span></div>" +
      '<div class="r"><span>A typical request (12k in, 65% cached, 4k out), off-peak</span><b>' + coinText(sample / Math.max(0.0001, Number(c.usdPer1000Coins || 0.3)) * 1000) + " Coins</b></div></div></div>";
  }
  function prYearlyCard() {
    var y = PR.draft.yearly || {}, products = PR.data.yearlyProductIds || {};
    var rows = PR.data.planIds.filter(function (id) { return PR.draft.plans[id].period === "month" && PR.draft.plans[id].price; }).map(function (id) {
      var t = prYearly(id), p = PR.draft.plans[id];
      if (!t) return '<div class="r"><span>' + esc(p.name) + '</span><span class="ad-muted">Monthly only</span></div>';
      return '<div class="r"><span>' + esc(p.name) + ' <span class="ad-muted" style="font-size:12px">' +
        (products[id] ? '<span class="ad-tag good" title="' + esc(products[id]) + '">Dodo product ready</span>' : '<span class="ad-tag plan">created on first checkout</span>') + "</span></span>" +
        "<span><s class=\"ad-muted\">" + usd(t.full) + "</s> <b>" + usd(t.price) + "</b> / year · " + usd(t.perMonth) + "/mo · save " + usd(t.full - t.price) +
        " · <b>" + coinText(t.coins) + "</b> Coins (+" + coinText(t.bonus) + " bonus) · you keep " + prKeep(t.price / 100) + "</span></div>";
    }).join("");
    return '<div class="ad-card ad-pr-yearly"><div class="ad-inline" style="justify-content:space-between"><div><h3>Yearly billing</h3>' +
      '<p class="ad-sub" style="margin:0">A 12-month option next to every monthly plan: price = monthly × 12 − the discount; Coins = monthly × 12 + the bonus, all available from day one. ' +
      "The yearly products in Dodo Payments are created and re-priced by the server - new prices apply to new yearly checkouts.</p></div>" +
      '<label class="ad-toggle" title="Offer yearly billing"><input type="checkbox" data-pr="yearly.enabled" data-pr-type="bool"' + (y.enabled !== false ? " checked" : "") + "><i></i></label></div>" +
      '<div class="ad-form ad-pr-grid">' +
      prNum("yearly.discountPercent", "Yearly discount", { money: true, unit: "%", hint: "Off 12 monthly payments (0 - 50)" }) +
      prNum("yearly.bonusCoinsPercent", "Bonus Coins", { money: true, unit: "%", hint: "On top of 12 months of Coins (0 - 100)" }) +
      "</div>" +
      '<h4 class="ad-pr-h4">What customers see</h4><div class="ad-rows">' + (y.enabled === false ? '<p class="ad-hint">Yearly billing is off - the website shows monthly prices only.</p>' : rows) + "</div></div>";
  }
  /** Existing subscribers moving to a new price (saved with "Move existing subscribers"). */
  function prMovesCard() {
    var rows = PR.data.priceChanges || [], ov = PR.data.subscriberOverview || {};
    // Per paid plan: who pays what, and a button to move them to the plan's current (saved) price.
    var plans = ["builder", "pro", "studio"].filter(function (id) { return PR.data.catalog.plans[id]; }).map(function (id) {
      var o = ov[id] || { active: 0, other: 0, cancelling: 0, pastDue: 0 }, p = PR.data.catalog.plans[id];
      var price = usd(Math.round(Number(p.price) * 100));
      var who = num(o.active) + " active subscriber" + (o.active === 1 ? "" : "s") +
        (o.cancelling ? " · " + num(o.cancelling) + " cancelling" : "") + (o.pastDue ? " · " + num(o.pastDue) + " past due" : "");
      var state = !o.active ? '<span class="ad-muted">No active subscribers to move</span>'
        : !o.other ? '<span class="ad-tag good">All on ' + price + " or moving to it</span>"
        : '<span class="ad-tag warn">' + num(o.other) + " not on " + price + " yet</span>";
      return '<div class="r" style="align-items:center;gap:10px"><span><b>' + esc(p.name) + "</b> · " + price + ' / month now<br><span class="ad-muted" style="font-size:12px">' + who + "</span></span>" +
        '<span style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;justify-content:flex-end">' + state +
        '<button class="btn btn-sm ' + (o.other ? "btn-primary" : "btn-ghost") + '" data-pm-move="' + id + '"' + (o.other ? "" : " disabled") + ">Move to " + price + "…</button></span></div>";
    }).join("");
    var head = '<div class="ad-card ad-pr-moves"><h3>Existing subscribers</h3>' +
      '<p class="ad-sub">A new price applies to new subscriptions. Subscribers who signed up earlier keep their price until you move them: each gets a personal email with the date it starts ' +
      "(an increase after a notice period, at a renewal - they can cancel before it; a decrease at their next renewal). Subscribers who are cancelling or behind on payment are left alone.</p>" +
      '<div class="ad-rows">' + plans + "</div>";
    if (!rows.length) return head + "</div>";
    var STATE = { notice: ["plan", "Notice period", "Emailed; scheduled in Dodo automatically when this renewal is next"],
                  scheduled: ["good", "Scheduled in Dodo", "Dodo charges the new price at this renewal"],
                  failed: ["bad", "Not accepted yet", "Retried automatically every 30 minutes"] };
    var failed = rows.filter(function (r) { return r.state === "failed"; }).length;
    function price(cents, cur) { return cents == null ? "-" : (!cur || cur === "USD" ? usd(cents) : (cents / 100).toFixed(2) + " " + esc(cur)); }
    return head + '<div class="ad-inline" style="justify-content:space-between;align-items:flex-start;gap:12px;margin-top:18px"><div><h4 class="ad-pr-h4" style="margin-top:0">Moving to a new price</h4>' +
      '<p class="ad-sub" style="margin:0">Every subscriber below was emailed their new price and start date. Nothing is charged early: Dodo charges the new price at that renewal. ' +
      "Someone who cancels before then keeps the old price until their paid period ends. Withdraw a change to keep a subscriber on their current price (they're told by email).</p></div>" +
      '<button class="btn ' + (failed ? "btn-primary" : "btn-ghost") + ' btn-sm" data-pm-retry>' + (failed ? "Retry " + num(failed) + " now" : "Check now") + "</button></div>" +
      '<div class="ad-tablewrap" style="margin-top:12px"><table class="ad-table"><thead><tr><th>Subscriber</th><th>Plan</th><th>Price</th><th>From</th><th>Status</th><th></th></tr></thead><tbody>' +
      rows.map(function (r) {
        var s = STATE[r.state] || ["plan", r.state, ""];
        if (r.state === "failed" && /price is now/.test(r.note || "")) s = ["warn", "Paused", "The plan's price changed after this subscriber was told - not charged until you announce it or withdraw"];
        return "<tr><td>" + userCell(r) + '</td><td><span class="ad-tag paid">' + esc(r.planName) + "</span>" + (r.interval === "year" ? ' <span class="ad-tag info">yearly</span>' : "") + "</td>" +
          "<td>" + price(r.currentCents, r.currency) + " → <b>" + price(r.newCents, "USD") + "</b></td>" +
          "<td>" + (r.startsAt ? esc(new Date(r.startsAt).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })) : "-") + "</td>" +
          '<td><span class="ad-tag ' + s[0] + '" title="' + esc(s[2]) + '">' + esc(s[1]) + "</span>" +
          (r.cancelling ? ' <span class="ad-tag warn">cancelling</span>' : "") +
          (r.note ? '<div class="ad-muted" style="font-size:12px;max-width:320px">' + esc(r.note) + "</div>" : "") + "</td>" +
          '<td><button class="btn btn-ghost btn-sm" data-pm-cancel="' + esc(r.subscriptionId) + '" data-pm-name="' + esc(r.username || r.email) + '">Withdraw</button></td></tr>';
      }).join("") + "</tbody></table></div></div>";
  }
  function renderPricing() {
    if (!PR.draft) return;
    var focus = document.activeElement, keep = focus && (focus.dataset.pr || (focus.dataset.prPack ? "pack" + focus.dataset.prPack + focus.dataset.prField : ""));
    var caret = focus && typeof focus.selectionStart === "number" ? focus.selectionStart : null;
    $("[data-pr]").innerHTML = '<div class="ad-pr-plans">' + PR.data.planIds.map(prPlanCard).join("") + "</div>" + prMovesCard() +
      (PR.draft.yearly ? prYearlyCard() : "") + prTopupCard() + (PR.draft.coins ? prCoinsCard() : "");
    var dirty = prDirty();
    $("[data-pr-save]").disabled = !dirty;
    var badge = $("[data-pricing-badge]");
    if (badge) { badge.hidden = !dirty; badge.textContent = "•"; badge.title = "Unsaved changes"; }
    if (keep) {
      var again = keep.indexOf("pack") === 0 ? $('[data-pr-pack="' + keep.charAt(4) + '"][data-pr-field="' + keep.slice(5) + '"]') : $('[data-pr="' + keep + '"]');
      if (again) { again.focus(); try { if (caret != null) again.setSelectionRange(caret, caret); } catch (e) { /* number inputs */ } }
    }
  }
  function loadPricing() {
    if (!PR.data) $("[data-pr]").innerHTML = '<div class="ad-skel"></div>';
    A.config().then(function (c) { state.cfg = c; renderPromo(c.values, c.fields); },
      function (e) { $("[data-cfg-promo]").innerHTML = '<p class="ad-muted">' + esc(errText(e)) + "</p>"; });
    loadTopupSales();
    renderNotice("pricing", $("[data-pr-notice]"), false);
    return A.pricing().then(function (d) {
      if (PR.data && prDirty()) { PR.data = d; return renderPricing(); }  // keep unsaved edits
      PR.data = d; PR.draft = prClone(d.catalog); renderPricing();
    }, function (e) { $("[data-pr]").innerHTML = '<div class="ad-card"><p class="ad-muted">' + esc(errText(e)) + "</p></div>"; });
  }
  function loadTopupSales() {
    var host = $("[data-pr-sales-body]");
    A.topups().then(function (d) {
      var t = d.totals || {};
      host.innerHTML = '<div class="ad-grid ad-kpis" style="margin-bottom:14px">' + kpi("Orders", num(t.orders), "paid top-ups") + kpi("Coins sold", fmt(t.tokens), fmt(t.used) + " used so far") +
        kpi("Revenue", usd(t.revenueCents), "before the processing fee") + kpi("Processing fees", usd(t.feeCents), "passed on to buyers") + "</div>" +
        ((d.topups || []).length ? '<div class="ad-tablewrap"><table class="ad-table ad-sales"><thead><tr><th>When</th><th>Account</th><th>Coins</th><th>Left</th><th>Paid</th><th>Status</th><th></th></tr></thead><tbody>' +
          d.topups.map(function (r) {
            return "<tr><td>" + when(r.created) + '</td><td><a href="#users/' + esc(r.userId) + '">' + esc(r.username || r.email) + '</a><br><span class="ad-muted" style="font-size:12px">' + esc(r.email) + "</span></td>" +
              "<td>" + fmt(r.tokens) + (r.source === "admin" ? ' <span class="ad-tag plan">support</span>' : "") + "</td><td>" + fmt(r.left) + "</td>" +
              "<td>" + (r.priceCents ? usd(r.priceCents) + ' <span class="ad-muted">+ ' + usd(r.feeCents) + "</span>" : '<span class="ad-muted">-</span>') + "</td>" +
              '<td><span class="ad-tag ' + (r.status === "active" ? "good" : "plan") + '">' + esc(r.status) + "</span></td>" +
              "<td>" + (r.status === "active" && r.left ? '<button class="btn btn-ghost btn-sm" data-sale-revoke="' + esc(r.id) + '" data-sale-left="' + r.left + '">Remove</button>' : "") + "</td></tr>";
          }).join("") + "</tbody></table></div>"
          : '<div class="ad-empty">No top-ups yet. They appear here as soon as Dodo Payments confirms a payment.</div>');
    }, function (e) { host.innerHTML = '<p class="ad-muted">' + esc(errText(e)) + "</p>"; });
  }
  /* ----------------------------------------- optional customer emails (notices)
   * After a price change or when a promotion starts, the admin may email customers
   * about it. Nothing is sent automatically: this card shows a ready-written email
   * (editable), who would get it (live counts, opt-outs respected), a preview, and
   * sends only after a confirmation. Each change is emailed once unless resent. */
  var NT = {};  // kind -> last loaded notice
  function ntDismissed(kind, ref) {
    try { return localStorage.getItem("mca_admin_nt_" + kind) === ref; } catch (e) { return false; }
  }
  function ntDismiss(kind, ref) {
    try { localStorage.setItem("mca_admin_nt_" + kind, ref); } catch (e) { /* private mode */ }
  }
  /** Load and show the notice card for ``kind`` in ``host``. open: show the full form, not just the button. */
  function renderNotice(kind, host, open) {
    if (!host) return Promise.resolve();
    return A.notice(kind).then(function (n) {
      NT[kind] = n;
      if (!n.available) { host.innerHTML = ""; return; }
      var what = kind === "pricing" ? "this price change" : "this promotion";
      if (!open && (n.sent || ntDismissed(kind, n.ref))) {
        host.innerHTML = '<div class="ad-row-actions" style="margin-top:10px"><button class="btn btn-ghost btn-sm" type="button" data-nt-open="' + kind + '">✉ Email customers about ' + what + "</button>" +
          (n.sent ? '<span class="ad-muted" style="font-size:12.5px;align-self:center">Emailed ' + num(n.sent.recipients) + " people on " + when(n.sent.at) + "</span>" : "") + "</div>";
        return;
      }
      var first = n.audiences[0] || {};
      host.innerHTML = '<div class="ad-card ad-notice" data-nt-card="' + kind + '" style="margin-top:14px;border-color:rgba(79,99,245,.45)">' +
        '<div class="ad-inline" style="justify-content:space-between;align-items:flex-start"><div><h3>Email customers about ' + what + '?</h3>' +
        '<p class="ad-sub">Optional - nothing is sent unless you press Send and confirm. People who switched these emails off never get them.</p></div>' +
        '<button class="btn btn-ghost btn-sm" type="button" data-nt-dismiss="' + kind + '">Not now</button></div>' +
        (n.sent ? '<div class="ad-status on" style="margin-bottom:12px"><span class="ic">✓</span><div><b>Already emailed</b><span>' + num(n.sent.recipients) + " people (" + esc(n.sent.audience) + ") on " + when(n.sent.at) + "</span></div></div>" : "") +
        (n.summary && n.summary.length ? '<div class="ad-rows" style="margin-bottom:12px">' + n.summary.map(function (l) { return '<div class="r"><span>' + esc(l) + "</span></div>"; }).join("") + "</div>" : "") +
        '<div class="ad-form">' +
          '<fieldset class="ad-pr-feats"><legend>Send to</legend>' + n.audiences.map(function (a, i) {
            return '<label class="ad-check" title="' + esc(a.description) + '"><input type="radio" name="nt-aud-' + kind + '" value="' + esc(a.id) + '"' + (i === 0 ? " checked" : "") + "> " +
              esc(a.label) + ' <span class="ad-tag plan">' + num(a.recipients) + "</span></label>";
          }).join("") + '<small class="ad-hint" data-nt-desc>' + esc(first.description || "") + " Sent from " + esc(first.sender || "") + ".</small></fieldset>" +
          '<label>Subject<input class="input" data-nt-subject maxlength="200" value="' + esc(n.draft.subject) + '"></label>' +
          '<label>Message <small class="ad-hint">{name} becomes each person\'s name. Lines starting with "- " stay a list.</small><textarea data-nt-body rows="12">' + esc(n.draft.body) + "</textarea></label>" +
          (n.sent ? '<label class="ad-check"><input type="checkbox" data-nt-resend> Send again (people get a second copy)</label>' : "") +
          '<div class="ad-row-actions"><button class="btn" type="button" data-nt-preview="' + kind + '">Preview recipients</button>' +
          '<button class="btn btn-primary" type="button" data-nt-send="' + kind + '">Send email…</button></div>' +
          '<div class="ad-hint" data-nt-result></div>' +
        "</div></div>";
    }, function (e) { host.innerHTML = '<p class="ad-muted">' + esc(errText(e)) + "</p>"; });
  }
  function ntPayload(card, dryRun) {
    var kind = card.dataset.ntCard, picked = $('input[name="nt-aud-' + kind + '"]:checked', card);
    var resend = $("[data-nt-resend]", card);
    return { audience: picked ? picked.value : "", subject: $("[data-nt-subject]", card).value.trim(),
             body: $("[data-nt-body]", card).value, dryRun: dryRun, resend: !!(resend && resend.checked) };
  }
  function ntHost(kind) { return kind === "pricing" ? $("[data-pr-notice]") : $("[data-promo-notice]"); }
  /** One click handler for both cards (pricing view and Live settings). */
  document.addEventListener("change", function (e) {
    var radio = e.target.closest && e.target.closest('input[type="radio"][name^="nt-aud-"]');
    if (!radio) return;
    var kind = radio.name.slice(7), n = NT[kind], a = n && n.audiences.filter(function (x) { return x.id === radio.value; })[0];
    var desc = radio.closest("[data-nt-card]") && $("[data-nt-desc]", radio.closest("[data-nt-card]"));
    if (a && desc) desc.textContent = a.description + " Sent from " + a.sender + ".";
  });
  document.addEventListener("click", function (e) {
    var t = e.target.closest && e.target.closest("[data-nt-open],[data-nt-dismiss],[data-nt-preview],[data-nt-send]");
    if (!t) return;
    var kind = t.dataset.ntOpen || t.dataset.ntDismiss || t.dataset.ntPreview || t.dataset.ntSend;
    if (t.dataset.ntOpen) return renderNotice(kind, ntHost(kind), true);
    if (t.dataset.ntDismiss) {
      if (NT[kind] && NT[kind].ref) ntDismiss(kind, NT[kind].ref);
      return renderNotice(kind, ntHost(kind), false);
    }
    var card = t.closest("[data-nt-card]"), body = ntPayload(card, true), out = $("[data-nt-result]", card);
    if (!body.subject || !body.body.trim()) return toast("Write a subject and a message.", true);
    if (t.dataset.ntPreview) {
      return run(t, A.sendNotice(kind, body), null, "Counting").then(function (p) {
        out.textContent = num(p.recipients) + " people would get it from " + p.sender + (p.sample && p.sample.length ? " - e.g. " + p.sample.slice(0, 3).join(", ") : "") + ".";
      });
    }
    return run(t, A.sendNotice(kind, body), null, "Checking").then(function (p) {
      if (!p.recipients) return toast("No one in this audience can receive the email.", true);
      return ask({ title: "Email " + num(p.recipients) + (p.recipients === 1 ? " person?" : " people?"),
                   text: "“" + body.subject + "” goes to " + p.audience.toLowerCase() + " from " + p.sender + ". Each person gets their own copy over the next few minutes. This can't be undone.",
                   ok: "Send " + num(p.recipients) + " emails" }).then(function (v) {
        if (!v) return;
        var send = ntPayload(card, false);
        run(t, A.sendNotice(kind, send), "Sending to " + num(p.recipients) + " people", "Sending").then(function () {
          renderNotice(kind, ntHost(kind), false);
        });
      });
    });
  });

  function prRead(input) {
    var type = input.dataset.prType;
    if (type === "bool") return input.checked;
    if (type === "lines") return input.value.split(/\n/).map(function (l) { return l.trim(); }).filter(Boolean);
    if (type === "text") return input.value;
    var raw = input.value.trim();
    if (raw === "") return null;
    if (type === "rate") return Math.round(Number(raw) * 1e6) / 1e6;
    return type === "money" ? Math.round(Number(raw) * 100) / 100 : Math.round(Number(raw));
  }
  function wirePricing() {
    var view = $('[data-view="pricing"]');
    if (!view) return;
    view.addEventListener("input", function (e) {
      var t = e.target;
      if (!PR.draft) return;
      if (t.dataset.pr) { prSet(t.dataset.pr, prRead(t)); }
      else if (t.dataset.prPack) {
        var pack = PR.draft.topup.packs[Number(t.dataset.prPack)];
        if (t.dataset.prField === "discount") {
          // "% off" sets the price from the base rate (price per 1,000 Coins x Coins).
          var pct = Math.max(0, Math.min(95, Number(t.value) || 0));
          var base = pack.coins / 1000 * PR.draft.topup.pricePer1000Coins;
          pack.price = Math.max(0.01, Math.round(base * (100 - pct)) / 100);
        } else {
          pack[t.dataset.prField] = t.dataset.prField === "price" ? Math.round(Number(t.value) * 100) / 100 : Math.round(Number(t.value));
        }
      } else if (t.dataset.prFeature) {
        var plan = PR.draft.plans[t.dataset.prFeature], list = plan.features.slice();
        if (t.checked && list.indexOf(t.value) < 0) list.push(t.value);
        if (!t.checked) list = list.filter(function (f) { return f !== t.value; });
        plan.features = PR.data.features.map(function (f) { return f.id; }).filter(function (f) { return list.indexOf(f) >= 0; });
      } else return;
      // Text fields (and "% off", whose rounded value would jump while typing) re-render on
      // blur only; other numbers and toggles update the previews now.
      if (t.tagName === "TEXTAREA" || t.type === "text" || t.classList.contains("ad-pr-name") || t.dataset.prField === "discount") {
        $("[data-pr-save]").disabled = !prDirty();
        return;
      }
      renderPricing();
    });
    view.addEventListener("change", function (e) {
      if ((e.target.dataset.pr && /text|lines/.test(e.target.dataset.prType || "")) || e.target.dataset.prField === "discount") renderPricing();
    });
    view.addEventListener("click", function (e) {
      var t = e.target.closest("button");
      if (!t || !PR.draft) return;
      if (t.matches("[data-pr-pack-add]")) {
        var packs = PR.draft.topup.packs, last = packs[packs.length - 1];
        packs.push({ coins: last ? last.coins * 2 : 1000, price: last ? Math.round(last.price * 1.8 * 100) / 100 : PR.draft.topup.pricePer1000Coins });
        return renderPricing();
      }
      if (t.dataset.prPackRemove != null) { PR.draft.topup.packs.splice(Number(t.dataset.prPackRemove), 1); return renderPricing(); }
      if (t.dataset.pmMove) {
        var mvId = t.dataset.pmMove, mvPlan = PR.data.catalog.plans[mvId], mvOv = (PR.data.subscriberOverview || {})[mvId] || {};
        var mvPrice = usd(Math.round(Number(mvPlan.price) * 100));
        if (prDirty()) return toast("Save or discard your unsaved price edits first - subscribers are moved to the saved price.", true);
        return ask({ title: "Move " + num(mvOv.other) + " " + mvPlan.name + " subscriber" + (mvOv.other === 1 ? "" : "s") + " to " + mvPrice + " / month?", ok: "Email them and move",
                     text: "Each gets a personal email now with their current price, the new price and the date it starts. An increase starts at their first renewal after the notice period " +
                       "(they can cancel before it, and keep the plan until their paid period ends); a decrease at their next renewal. Yearly subscribers move to the matching yearly price. " +
                       "Nothing is charged early. You can withdraw the change for anyone afterwards (they're told).",
                     fields: [{ name: "noticeDays", type: "select", value: "30", label: "Notice before a price increase",
                                options: [["30", "30 days (recommended)"], ["14", "14 days"], ["60", "60 days"], ["7", "7 days"]] }] }).then(function (v) {
          if (!v) return;
          run(t, A.moveSubscribers([mvId], v.noticeDays), null, "Moving").then(function (d) {
            PR.data.priceChanges = d.priceChanges; PR.data.subscribers = d.subscribers; PR.data.subscriberOverview = d.subscriberOverview; renderPricing();
            var m = d.migration || {}, skipped = Object.keys(m.skipped || {}).map(function (k) { return num(m.skipped[k]) + " " + k; });
            ask({ title: m.error ? "Subscribers not moved" : num(m.notified) + " subscriber" + (m.notified === 1 ? "" : "s") + " notified", ok: "OK",
                  text: m.error || ((m.notified ? num(m.scheduled) + " already scheduled in Dodo, " + num(m.waiting) + " in their notice period (scheduled automatically when their renewal comes up)" +
                    (m.failed ? ", " + num(m.failed) + " not accepted by Dodo yet - retried automatically" : "") + ". " : "No one needed an email. ") +
                    (skipped.length ? "Left alone: " + skipped.join(", ") + "." : "")) });
          });
        });
      }
      if (t.matches("[data-pm-retry]")) {
        return run(t, A.retryPriceChanges(), null, "Checking").then(function (d) {
          PR.data.priceChanges = d.priceChanges; PR.data.subscribers = d.subscribers; PR.data.subscriberOverview = d.subscriberOverview; renderPricing();
          var r = d.result || {};
          toast(r.failed ? num(r.failed) + " still not accepted by Dodo - see the note in the list" :
                num(r.scheduled) + " scheduled in Dodo, " + num(r.waiting) + " still in their notice period", !!r.failed);
        });
      }
      if (t.dataset.pmCancel) {
        var pmId = t.dataset.pmCancel, pmName = t.dataset.pmName;
        return ask({ title: "Withdraw the new price for " + pmName + "?", ok: "Withdraw",
                     text: "They keep paying their current price, and get an email saying the announced change was withdrawn. A change already scheduled in Dodo is cancelled there too." }).then(function (v) {
          if (!v) return;
          run(t, A.cancelPriceChange(pmId), "Price change withdrawn - " + pmName + " was told by email", "Withdrawing").then(function (d) {
            PR.data.priceChanges = d.priceChanges; PR.data.subscribers = d.subscribers; PR.data.subscriberOverview = d.subscriberOverview; renderPricing();
          });
        });
      }
      if (t.matches("[data-pr-save]")) {
        // Plans whose monthly price changes: offer to move their existing subscribers too (always shown,
        // with how many it would reach - active subscriptions that aren't cancelling).
        var repriced = ["builder", "pro", "studio"].filter(function (id) {
          var a = PR.data.catalog.plans[id], b = PR.draft.plans[id];
          return a && b && Number(a.price) !== Number(b.price);
        });
        var reach = repriced.reduce(function (n, id) { return n + ((PR.data.subscribers || {})[id] || 0); }, 0);
        // Subscribers already told about a different new price for a plan being re-priced again.
        var announced = (PR.data.priceChanges || []).filter(function (r) {
          var a = PR.data.catalog.plans[r.plan], b = PR.draft.plans[r.plan];
          return a && b && Number(a.price) !== Number(b.price);
        }).length;
        var moveFields = repriced.length ? [
          { name: "migrate", type: "checkbox", value: false,
            label: "Move existing subscribers to the new price (" + (reach ? num(reach) + " active subscriber" + (reach === 1 ? "" : "s") : "no active subscribers right now") + " on " + repriced.map(function (id) {
              return PR.draft.plans[id].name + " " + usd(Math.round(Number(PR.data.catalog.plans[id].price) * 100)) + " → " + usd(Math.round(Number(PR.draft.plans[id].price) * 100));
            }).join(", ") + ")" },
          { name: "noticeDays", type: "select", value: "30", label: "Notice before a price increase",
            options: [["30", "30 days (recommended)"], ["14", "14 days"], ["60", "60 days"], ["7", "7 days"]] }
        ] : [];
        return ask({ title: "Save plans & pricing?", ok: "Save changes", fields: moveFields,
                     text: "The website, the server and every open app use the new values within seconds. A changed monthly price is set on the plan's Dodo Payments product first - if Dodo refuses it, nothing is saved. Yearly products are re-priced automatically." +
                       (repriced.length ? " Existing subscribers keep the price they signed up at unless you tick the box below. If you do, each one gets an email now; " +
                        "an increase starts at their first renewal after the notice period (they can cancel before it), a decrease at their next renewal." : "") +
                       (announced ? " Note: " + num(announced) + " subscriber" + (announced === 1 ? " was" : "s were") + " already told about a different new price for this plan. " +
                        "Unless you tick the box (which sends them the new figure), their change is paused so nobody is charged a price they weren't told." : "") }).then(function (v) {
          if (!v) return;
          if (v.migrate && reach) return ask({ title: "Email " + num(reach) + " subscriber" + (reach === 1 ? "" : "s") + " about their new price?", ok: "Save and notify",
                                      text: "Each subscriber gets a personal email with their current and new price and the date it starts. This can't be unsent - you can still withdraw a change for anyone in the list on this page, and they'll be told." })
            .then(function (ok) { return ok ? v : null; });
          return v;
        }).then(function (v) {
          if (!v) return;
          busy(t, true, "Saving");
          A.savePricing(PR.draft, { migrate: !!v.migrate, noticeDays: v.noticeDays }).then(function (d) { busy(t, false); return d; }, function (e) {
            busy(t, false);
            // A Dodo price that couldn't be set: a dialog that stays until read, not a 4-second toast.
            if (e && e.code === "price_sync_failed") ask({ title: "Not saved - Dodo Payments price not updated", text: errText(e), ok: "OK" });
            else toast(errText(e), true);
            return new Promise(function () {});
          }).then(function (d) {
            PR.data = d; PR.draft = prClone(d.catalog); renderPricing();
            var synced = (d.monthlyProducts || []).filter(function (r) { return r.status === "updated"; });
            toast(d.changed && d.changed.length ? "Saved: " + d.changed.slice(0, 3).join("; ") + (d.changed.length > 3 ? " (+" + (d.changed.length - 3) + " more)" : "") +
                  (synced.length ? " - Dodo " + synced[0].mode + " product" + (synced.length > 1 ? "s" : "") + " updated" : "") : "Nothing changed");
            var unsynced = (d.monthlyProducts || []).filter(function (r) { return r.status === "not_configured"; });
            var m = d.migration;
            if (d.pausedMoves) toast(num(d.pausedMoves) + " announced price change" + (d.pausedMoves === 1 ? "" : "s") + " paused - the plan's price no longer matches what they were told (see the list)", true);
            if (unsynced.length) {
              ask({ title: "Saved here, not in Dodo Payments", text: "The Dodo API key isn't set on this server, so the monthly price of " +
                    unsynced.map(function (r) { return r.plan + " (" + usd(r.priceCents) + ")"; }).join(", ") +
                    " was not changed in Dodo. Change it in the Dodo dashboard, or set DODO_PAYMENTS_API_KEY and save again." +
                    (m && m.error ? " Existing subscribers were not moved or emailed." : ""), ok: "OK" });
            } else if (m) {
              var skipped = Object.keys(m.skipped || {}).map(function (k) { return num(m.skipped[k]) + " " + k; });
              ask({ title: m.error ? "Prices saved - subscribers not moved" : "Prices saved - " + num(m.notified) + " subscriber" + (m.notified === 1 ? "" : "s") + " notified",
                    ok: "OK", text: m.error ? m.error : (
                      (m.notified ? num(m.notified) + " got an email with their new price and start date. " +
                        num(m.scheduled) + " already scheduled in Dodo, " + num(m.waiting) + " in their notice period (scheduled automatically when their renewal comes up)" +
                        (m.failed ? ", " + num(m.failed) + " not accepted by Dodo yet - retried automatically, see the list below" : "") + ". "
                        : "No one needed an email. ") +
                      (skipped.length ? "Left alone: " + skipped.join(", ") + "." : "") +
                      (d.priceNotice ? " The optional announcement email below is separate - if you send it, choose an audience that doesn't repeat this notice to subscribers." : "")) });
            }
            var failed = (d.yearlyProducts || []).filter(function (r) { return r.status !== "ready"; });
            if (failed.length) {
              toast("Yearly price not updated in Dodo for " + failed.map(function (r) { return r.plan + (r.message ? " (" + r.message + ")" : ""); }).join(", ") +
                    " - it's retried on the next yearly checkout.", true);
            }
            // Prices customers see changed: offer (never send) an email about it.
            if (d.priceNotice) renderNotice("pricing", $("[data-pr-notice]"), true).then(function () {
              var card = $("[data-nt-card]", $("[data-pr-notice]"));
              if (card) card.scrollIntoView({ behavior: "smooth", block: "start" });
            });
          });
        });
      }
      if (t.matches("[data-pr-reset]")) {
        return ask({ title: "Reset plans & pricing?", text: "Every plan, allowance and top-up price goes back to the built-in values. The website and apps update within seconds.", ok: "Reset everything", danger: true, confirmText: "RESET", fields: [{ name: "confirm", label: "Type RESET to confirm" }] }).then(function (v) {
          if (!v) return;
          busy(t, true, "Resetting");
          A.resetPricing().then(function (d) {
            busy(t, false); toast("Plans & pricing are back to the built-in values");
            PR.data = d; PR.draft = prClone(d.catalog); renderPricing();
          }, function (e) {
            busy(t, false);
            if (e && e.code === "price_sync_failed") ask({ title: "Not reset - Dodo Payments price not updated", text: errText(e), ok: "OK" });
            else toast(errText(e), true);
          });
        });
      }
      if (t.dataset.saleRevoke) {
        var left = Number(t.dataset.saleLeft || 0);
        return ask({ title: "Remove " + fmt(left) + " unused top-up Coins?", text: "This doesn't refund the payment - refunds are made in the Dodo Payments dashboard (a refunded payment removes its Coins by itself).", ok: "Remove Coins", danger: true }).then(function (v) {
          if (v) run(t, A.revokeTopup(t.dataset.saleRevoke), fmt(left) + " top-up Coins removed", "Removing").then(loadTopupSales);
        });
      }
    });
  }

  /* ------------------------------------------------------- search (Ctrl K) */
  var FIND = { items: [], sel: 0, users: [], userQuery: "", timer: null };
  var VIEW_WORDS = {
    dashboard: "overview kpi tokens today plans sign-ups attention", insights: "downloads active app versions thinking top users charts export csv",
    ads: "ads unlock rewarded funnel sponsors", revenue: "subscriptions money revenue mrr dodo payments billing watchdog safety net missing coins renewal", gifts: "coin gifts bonus free coins tokens",
    users: "accounts people search customers", messages: "email broadcast send newsletter mailbox", settings: "live maintenance pause sign-ups theme season promotion discount sale announcement banner terms privacy legal",
    server: "limits rate limit queue priority head start security sessions lockout model routing provider address timeout email",
    pricing: "plans prices price subscription builder pro studio enterprise allowance monthly yearly annual 12 months bonus first month coins tokens features 3d studio version converter sounds recipes loot particles thinking high top-up topup packages discount percent fee dodo payments sales",
    sponsors: "sponsors sponsorships advertisers banners advertise campaigns approve reject pause prices early bonus",
    learning: "repair learning telemetry errors fixes lessons training prompts rules auto-healer download export forge neoforge fabric plugins datapacks",
    ai: "ai updates knowledge pack rules prompt auto-healer fixes publish roll back rollback version import lessons pop-up smarter",
    activity: "log audit history changes", system: "keys api key provider balance queue health mailboxes plans updates release notes what's new changelog app version reference library minecraft versions guides loaders"
  };
  function findActions() {
    return [
      { group: "Actions", icon: "+", title: "Add an AI provider key", sub: "System · paste a new API key", words: "new second backup api key provider", run: function () { go("system"); setTimeout(function () { addKeyDialog($("[data-key-add]")); }, 60); } },
      { group: "Actions", icon: "⇄", title: "Switch AI provider key", sub: "System · turn keys on or off", words: "change main key primary turn off on", run: function () { go("system"); flashWhenReady("#ai-keys"); } },
      { group: "Actions", icon: "§", title: "Publish new Terms & Privacy version", sub: "Live settings · everyone agrees again", words: "legal terms privacy policy consent", run: function () { go("settings"); flashWhenReady("[data-cfg-legal]", true); } },
      { group: "Actions", icon: "!", title: "Pause AI for everyone (maintenance)", sub: "Live settings · service switches", words: "maintenance emergency stop", run: function () { go("settings"); flashWhenReady("[data-cfg-switches]", true); } },
      { group: "Actions", icon: "$", title: "Check AI provider balance", sub: "System · remaining credit", words: "balance credit top up money", run: function () { go("system"); flashWhenReady("[data-balance-keys]", true); loadBalance(true); } },
      { group: "Actions", icon: "★", title: "Give Coins", sub: "Coin gifts · new gift", words: "gift bonus free coins tokens", run: function () { go("gifts"); } },
      { group: "Actions", icon: "$", title: "Change plan prices & allowances", sub: "Plans & pricing · prices, monthly Coins, features", words: "price plan builder pro studio monthly tokens features 3d sounds recipes particles thinking", run: function () { go("pricing"); } },
      { group: "Actions", icon: "+", title: "Edit Coin top-up prices", sub: "Plans & pricing · price per 1,000 Coins, fee, packages", words: "top-up topup packs fee processing buy tokens", run: function () { go("pricing"); flashWhenReady(".ad-pr-topup"); } },
      { group: "Actions", icon: "✉", title: "Email users", sub: "Messages · direct or broadcast", words: "email send message broadcast", run: function () { go("messages"); } },
      { group: "Actions", icon: "↓", title: "Export users as CSV", sub: "Users · current filter", words: "export download csv", run: function () { go("users"); setTimeout(function () { exportCsv($("[data-export]")); }, 80); } }
    ];
  }
  function findIndex() {
    var items = findActions();
    $$("[data-nav]").forEach(function (b) {
      var view = b.dataset.nav, title = b.textContent.replace(/[\d–!-]+$/, "").trim();
      items.push({ group: "Pages", icon: title.charAt(0), title: title, sub: "Go to " + title, words: VIEW_WORDS[view] || "", run: function () { go(view); } });
      $$('[data-view="' + view + '"] .ad-card > h3, [data-view="' + view + '"] .ad-card > .ad-inline h3, [data-view="' + view + '"] .ad-section-title').forEach(function (h) {
        var text = h.textContent.trim(), card = h.closest(".ad-card") || h;
        if (!text || text === "-" || h.hasAttribute("data-balance-total")) return;
        var sub = card.querySelector(".ad-sub");
        items.push({ group: "Sections", icon: "#", title: text, sub: title + (sub ? " · " + sub.textContent.trim() : ""), words: "",
          run: function () { go(view); flash(card); } });
      });
    });
    REWARD_FIELDS.forEach(function (r) {
      items.push({ group: "Settings", icon: "⚙", title: r[1], sub: "Live settings · Ad unlocks", words: r[0] + " unlock reward", run: function () { go("settings"); flashWhenReady('[data-cfg-num="' + r[0] + '"]'); } });
    });
    ((SRV.data && SRV.data.settings) || []).forEach(function (s) {
      var sec = SRV.data.sections.filter(function (x) { return x.id === s.section; })[0] || {};
      items.push({ group: "Settings", icon: "⚙", title: s.label, sub: "Server settings · " + (sec.label || "") + " · " + srvText(s, s.value), words: s.help + " " + s.name,
        run: function () { openSetting(s.name); } });
    });
    ((state.sys && state.sys.keys) || []).forEach(function (k) {
      items.push({ group: "AI keys", icon: "⚿", title: k.label + " " + (k.hint || ""), sub: "AI key · " + (STATUS_TEXT[k.status] || k.status) + " · " + num(k.users) + " accounts · " + k.pool, words: "key provider api " + k.status,
        run: function () { go("system"); flashWhenReady('[data-key-row="' + k.id + '"]'); } });
    });
    return items;
  }
  function openSetting(name) {
    SRV.section = ""; SRV.filter = ""; SRV.changed = false;
    var f = $("[data-srv-filter]"); if (f) f.value = "";
    var c = $("[data-srv-changed]"); if (c) c.checked = false;
    go("server");
    flashWhenReady('[data-srv-row="' + name + '"]');
  }
  function flash(el) {
    if (!el) return;
    el.scrollIntoView({ block: "center", behavior: "smooth" });
    el.classList.remove("ad-flash"); void el.offsetWidth; el.classList.add("ad-flash");
    setTimeout(function () { el.classList.remove("ad-flash"); }, 2000);
    var input = el.matches("input, textarea, select") ? el : null;
    if (input) setTimeout(function () { input.focus(); }, 400);
  }
  function flashWhenReady(selector, card) {
    var tries = 0;
    (function look() {
      var el = $(selector);
      if (el && el.offsetParent !== null) return flash(card ? el.closest(".ad-card") || el : el);
      if (++tries < 40) setTimeout(look, 100);
    })();
  }
  function highlight(text, words) {
    var out = esc(text);
    words.forEach(function (w) {
      if (w.length < 2) return;
      out = out.replace(new RegExp("(" + w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + ")", "ig"), "<mark>$1</mark>");
    });
    return out;
  }
  function findRender() {
    var input = $("[data-find-input]"), q = input.value.trim().toLowerCase(), words = q.split(/\s+/).filter(Boolean);
    var all = findIndex(), results = [];
    if (!words.length) {
      results = all.filter(function (i) { return i.group === "Actions" || i.group === "Pages"; });
    } else {
      all.forEach(function (i) {
        var title = i.title.toLowerCase(), hay = (i.title + " " + i.sub + " " + i.words + " " + i.group).toLowerCase();
        if (!words.every(function (w) { return hay.indexOf(w) >= 0; })) return;
        i.score = (title.indexOf(q) === 0 ? 0 : title.indexOf(q) >= 0 ? 1 : words.every(function (w) { return title.indexOf(w) >= 0; }) ? 2 : 3);
        results.push(i);
      });
      results.sort(function (a, b) { return a.score - b.score; });
      FIND.users.forEach(function (u) {
        results.push({ group: "Users", icon: (u.username || u.email || "?").charAt(0).toUpperCase(), title: u.username || u.email, sub: u.email + " · " + cap(u.plan || "free"), run: function () { openUser(u.id); } });
      });
    }
    var order = ["Actions", "Pages", "Settings", "AI keys", "Sections", "Users"], groups = {}, best = {};
    results.forEach(function (r) {
      (groups[r.group] = groups[r.group] || []).push(r);
      best[r.group] = Math.min(best[r.group] == null ? 9 : best[r.group], r.score == null ? 4 : r.score);
    });
    if (words.length) {
      // The group holding the closest match comes first; ties keep the usual order.
      order.sort(function (a, b) { return ((best[a] == null ? 9 : best[a]) - (best[b] == null ? 9 : best[b])) || 0; });
    }
    FIND.items = [];
    var html = order.map(function (g) {
      var list = (groups[g] || []).slice(0, g === "Pages" && !words.length ? 12 : 7);
      if (!list.length) return "";
      return '<div class="ad-find-group">' + g + "</div>" + list.map(function (r) {
        var i = FIND.items.push(r) - 1;
        return '<button type="button" class="ad-find-item' + (i === FIND.sel ? " on" : "") + '" role="option" data-find-pick="' + i + '"><span class="ic">' + esc(r.icon || "•") + '</span><span class="tx"><b>' +
          highlight(r.title, words) + "</b><small>" + highlight(r.sub || "", words) + '</small></span><span class="go">↵</span></button>';
      }).join("");
    }).join("");
    var pending = words.length && q.length >= 2 && FIND.userQuery !== q;
    $("[data-find-results]").innerHTML = html || (pending ? '<div class="ad-find-empty">Searching…</div>' : '<div class="ad-find-empty">Nothing found for “' + esc(input.value.trim()) + "”.</div>");
    if (FIND.sel >= FIND.items.length) FIND.sel = Math.max(0, FIND.items.length - 1);
  }
  function findUsers() {
    var q = $("[data-find-input]").value.trim();
    clearTimeout(FIND.timer);
    if (q.length < 2) { FIND.users = []; FIND.userQuery = q.toLowerCase(); return; }
    FIND.timer = setTimeout(function () {
      A.users({ query: q, page: 1 }).then(function (r) {
        if ($("[data-find-input]").value.trim() !== q) return;
        FIND.users = (r.users || []).slice(0, 6); FIND.userQuery = q.toLowerCase(); findRender();
      }, function () { FIND.users = []; FIND.userQuery = q.toLowerCase(); findRender(); });
    }, 220);
  }
  function findOpen() {
    var pop = $("[data-find]");
    if (!pop.hidden) return;
    pop.hidden = false; FIND.sel = 0; FIND.users = [];
    var input = $("[data-find-input]"); input.value = "";
    findRender();
    input.focus(); // right away, so fast typing after Ctrl+K isn't lost
    if (!SRV.data) A.serverSettings().then(function (d) { SRV.data = d; if (!pop.hidden) findRender(); }, function () {});
    if (!state.sys) A.system().then(function (s) { state.sys = s; if (!pop.hidden) findRender(); }, function () {});
  }
  function findClose() { $("[data-find]").hidden = true; }
  function findPick(i) {
    var item = FIND.items[i];
    if (!item) return;
    findClose();
    item.run();
  }
  function findMove(step) {
    if (!FIND.items.length) return;
    FIND.sel = (FIND.sel + step + FIND.items.length) % FIND.items.length;
    $$("[data-find-pick]").forEach(function (b) { b.classList.toggle("on", Number(b.dataset.findPick) === FIND.sel); });
    var on = $('[data-find-pick="' + FIND.sel + '"]'); if (on) on.scrollIntoView({ block: "nearest" });
  }

  function loadSystem() {
    loadUpdates(false);
    loadRelease();
    loadHealth();
    loadBalance(false);
    loadSenders().then(function (s) {
      renderKeys(s);
      $("[data-mailboxes]").innerHTML = s.senders.map(function (m) {
        return '<div class="r"><span style="display:flex;align-items:center;gap:12px"><img src="assets/img/mail/' + esc(m.id) + '.png" alt="" width="34" height="34" style="border-radius:50%;flex:none">' +
          '<span><b style="color:var(--text);display:block">' + esc(m.address) + '</b><span style="font-size:12.5px">' + esc(m.purpose) + "</span></span></span>" +
          '<span data-mb="' + esc(m.address) + '">' + (m.ready ? '<span class="ad-tag good">configured</span>' : '<span class="ad-tag bad">no password</span>') + "</span></div>";
      }).join("");
      $("[data-plans-table]").innerHTML = s.plans.map(function (p) {
        var allowance = p.period === "month" ? coinText(p.firstMonthCoins) + " Coins first month · " + coinText(p.monthlyCoins) + " / month" : p.period === "day" ? (Number(p.dailyCoins) ? coinText(p.dailyCoins) + " Coins / day" : coinText(p.starterCoins || 0) + " Coins once (no refill)") : "Custom";
        return '<div class="r"><span><span class="ad-dot" style="display:inline-block;margin-right:8px;background:' + (PLAN_COLOR[p.id] || "#888") + '"></span>' + esc(p.name) + "</span><span class=\"ad-mono\">" + allowance + "</span></div>";
      }).join("");
    }, function (e) { toast(errText(e), true); });
  }

  /* ---------------------------------------------------------------- boot */
  function gate(title, sub, label, href) {
    $("[data-gate]").hidden = false; $("[data-shell]").hidden = true;
    $("[data-gate-title]").textContent = title; $("[data-gate-sub]").textContent = sub || "";
    var a = $("[data-gate-action]");
    if (label) { a.textContent = label; a.href = href; a.hidden = false; } else a.hidden = true;
  }

  function route() {
    var h = location.hash.replace(/^#/, "");
    var m = h.match(/^users\/([0-9a-f-]{36})$/i);
    if (m) { if (state.view !== "users") go("users", false); openUser(m[1]); return; }
    var view = ["dashboard", "insights", "ads", "revenue", "pricing", "gifts", "settings", "server", "users", "messages", "community", "learning", "ai", "activity", "system"].indexOf(h) >= 0 ? h : "dashboard";
    if (view !== state.view || !state.booted) go(view, false);
    state.booted = true;
  }

  function start() {
    if (api.mode === "offline") return gate("Admin", "The account server isn't reachable from here.");
    api.me().then(function (me) {
      if (!me.user.isAdmin) return gate("Not authorised", "You're signed in as " + me.user.email + ", which isn't an admin account.", "Back to site", "index.html");
      $("[data-gate]").hidden = true; $("[data-shell]").hidden = false;
      $("[data-me-name]").textContent = me.user.name || "Admin";
      $("[data-me-email]").textContent = me.user.email;
      $("[data-me-avatar]").textContent = (me.user.name || me.user.email).charAt(0).toUpperCase();
      state.me = { id: null, email: me.user.email };
      A.users({ query: me.user.email }).then(function (r) {
        var mine = r.users.filter(function (u) { return u.email === me.user.email; })[0];
        if (mine) state.me.id = mine.id;
      });
      loadSenders();
      A.watchdog().then(renderWatchdog).catch(function () {});  // the Revenue badge
      route();
    }, function (err) {
      if (err.code === "unauthorized" || err.status === 401) return gate("Sign in required", "Sign in with your admin account to continue.", "Sign in", "login.html?next=" + encodeURIComponent("admin.html"));
      gate("Couldn't load", errText(err), "Retry", "admin.html");
    });
  }

  /* -------------------------------------------------------------- events */
  document.addEventListener("keydown", function (e) {
    var pop = $("[data-find]"), open = pop && !pop.hidden;
    var typing = /^(INPUT|TEXTAREA|SELECT)$/.test((e.target && e.target.tagName) || "") || (e.target && e.target.isContentEditable);
    if ((e.ctrlKey || e.metaKey) && (e.key === "k" || e.key === "K")) {
      if ($("[data-shell]").hidden) return;
      e.preventDefault();
      return open ? findClose() : findOpen();
    }
    if (!open && e.key === "/" && !typing && !$("[data-shell]").hidden && $("[data-modal]").hidden) { e.preventDefault(); return findOpen(); }
    if (!open) return;
    if (e.key === "Escape") { e.preventDefault(); return findClose(); }
    if (e.key === "ArrowDown") { e.preventDefault(); return findMove(1); }
    if (e.key === "ArrowUp") { e.preventDefault(); return findMove(-1); }
    if (e.key === "Enter") { e.preventDefault(); return findPick(FIND.sel); }
  });
  // A search button next to the menu button on phones (the sidebar is hidden there).
  $$("[data-menu]").forEach(function (m) {
    m.insertAdjacentHTML("afterend", '<button class="ad-find-mobile" type="button" data-find-open aria-label="Search"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg></button>');
  });

  var searchTimer;
  document.addEventListener("input", function (e) {
    var t = e.target;
    if (t.matches("[data-search]")) {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(function () { state.users.query = t.value.trim(); state.users.page = 1; loadUsers(); }, 250);
    }
    if (t.matches("[data-find-input]")) { FIND.sel = 0; findRender(); findUsers(); }
    if (t.matches("[data-srv-filter]")) { SRV.filter = t.value.trim(); renderServer(); }
    if (t.closest("[data-srv-row]") && t.matches("[data-srv-input], [data-srv-plan]") && t.type !== "checkbox") { srvDirty(t.closest("[data-srv-row]")); srvBelow(t.closest("[data-srv-row]")); }
    if (t.matches("[data-msg-subject], [data-msg-body]")) renderPreview();
  });
  document.addEventListener("change", function (e) {
    var t = e.target;
    if (t.matches("[data-plan-filter]")) { state.users.plan = t.value; state.users.page = 1; loadUsers(); }
    if (t.matches("[data-sort]")) { state.users.sort = t.value; state.users.page = 1; loadUsers(); }
    if (t.matches("[data-ev-filter]")) { state.ev.action = t.value; state.ev.page = 1; loadEvents(); }
    if (t.matches("[data-key-toggle]")) return toggleKey(t);
    if (t.matches("[data-srv-changed]")) { SRV.changed = t.checked; return renderServer(); }
    if (t.matches("[data-srv-input]") && t.type === "checkbox") {
      var brow = t.closest("[data-srv-row]"), want = t.checked;
      t.checked = !want; // stays until saved
      return saveServerSetting(brow, want, null);
    }
    if (t.matches("[data-msg-from]")) renderPreview();
    if (t.matches("[data-msg-template]")) {
      var tp = TEMPLATES[t.value]; if (tp) { $("[data-msg-subject]").value = tp[0]; $("[data-msg-body]").value = tp[1]; renderPreview(); }
    }
    if (t.matches("[data-pick]")) {
      var row = state.users.rows.filter(function (r) { return r.id === t.dataset.pick; })[0];
      if (t.checked) state.selected[t.dataset.pick] = row ? row.email : true; else delete state.selected[t.dataset.pick];
      t.closest("tr").classList.toggle("sel", t.checked);
      updateBulk();
    }
    if (t.matches("[data-check-all]")) {
      state.users.rows.forEach(function (r) { if (t.checked) state.selected[r.id] = r.email; else delete state.selected[r.id]; });
      loadUsers();
    }
  });
  document.addEventListener("click", function (e) {
    var t = e.target;
    if (t.closest("[data-panel]")) return panelClick(e);
    var nav = t.closest("[data-nav]"); if (nav) return go(nav.dataset.nav);
    var wdRun = t.closest("[data-wd-run]");
    if (wdRun) {
      wdRun.disabled = true; wdRun.textContent = "Checking...";
      A.watchdogRun().then(function (d) {
        renderWatchdog(d);
        var c = d.counts || {}, fixed = (c.zeroed || 0) + (c.months || 0) + (c.states || 0);
        toast(fixed ? "Fixed " + fixed + (fixed === 1 ? " account" : " accounts") + ". See the list below." : "All good: nothing needed fixing.");
      }).catch(function (err) { toast((err && err.message) || "The check didn't run.", true); })
        .then(function () { wdRun.disabled = false; wdRun.textContent = "Check now"; });
      return;
    }
    if (t.closest("[data-menu]")) return $("[data-side]").classList.toggle("open");
    if (t.matches("[data-panel-back]")) return closePanel();
    if (t.closest("[data-pick], [data-check-all]") || t.closest("td.ck")) return;
    var row = t.closest("[data-rows] tr[data-id]"); if (row) return openUser(row.dataset.id);
    var openU = t.closest("[data-open-user]"); if (openU) { e.preventDefault(); return openUser(openU.dataset.openUser); }
    var st = t.closest("[data-status]"); if (st) { state.users.status = st.dataset.status; state.users.page = 1; return loadUsers(); }
    var gs = t.closest("[data-goto-status]"); if (gs) { state.users.status = gs.dataset.gotoStatus; state.users.page = 1; return go("users"); }
    var rk = t.closest("[data-range-key]");
    if (rk) {
      if (rk.dataset.rangeKey === "custom") {
        var host = rk.closest("[data-range-picker]"), box = $(".ad-range-custom", host);
        box.hidden = false; var start = $("[data-range-start]", host); if (start) start.focus();
        return;
      }
      return setRange({ key: rk.dataset.rangeKey });
    }
    var ra = t.closest("[data-range-apply]");
    if (ra) {
      var ph = ra.closest("[data-range-picker]"), a = $("[data-range-start]", ph).value, b = $("[data-range-end]", ph).value;
      if (!a || !b) return toast("Pick both dates.", true);
      return setRange({ key: "custom", start: a <= b ? a : b, end: a <= b ? b : a });
    }
    if (t.closest("[data-refresh]")) return loadDashboard();
    if (t.matches("[data-prev]") && state.users.page > 1) { state.users.page--; return loadUsers(); }
    if (t.matches("[data-next]") && state.users.page < state.users.pages) { state.users.page++; return loadUsers(); }
    if (t.closest("[data-export]")) return exportCsv(t.closest("[data-export]"));
    var ba = t.closest("[data-bulk-act]"); if (ba) return bulkAction(ba.dataset.bulkAct);
    if (t.closest("[data-bulk-clear]")) { state.selected = {}; return loadUsers(); }
    var mm = t.closest("[data-msg-mode] button"); if (mm) return setMode(mm.dataset.mode);
    var ap = t.closest("[data-aud-plan]"); if (ap) { ap.classList.toggle("on"); $("[data-msg-info]").textContent = ""; return; }
    if (t.closest("[data-msg-preview]")) return previewAudience(t.closest("[data-msg-preview]"));
    if (t.closest("[data-msg-send]")) return send(t.closest("[data-msg-send]"));
    if (t.matches("[data-ev-prev]") && state.ev.page > 1) { state.ev.page--; return loadEvents(); }
    if (t.matches("[data-ev-next]") && state.ev.page < state.ev.pages) { state.ev.page++; return loadEvents(); }
    // Search
    if (t.closest("[data-find-open]")) { e.preventDefault(); return findOpen(); }
    var fp = t.closest("[data-find-pick]"); if (fp) return findPick(Number(fp.dataset.findPick));
    if (t.matches("[data-find]")) return findClose();

    // AI provider keys
    if (t.closest("[data-key-add]")) return addKeyDialog(t.closest("[data-key-add]"));
    var ka = t.closest("[data-key-act]"); if (ka) return keyAction(ka.dataset.keyAct, ka.dataset.id, ka);
    if (t.closest("[data-keys-help]")) {
      return ask({ title: "How AI keys work", ok: "Got it",
        text: "Every account is pinned to one key that is on. Switch a key off, remove it or press “Use only this”, and the accounts on it move to another key that is on with their next AI request - nobody restarts and nothing is lost. " +
          "Add a second key as a backup: if one runs out of credit, the server moves requests to the other and re-tries the empty one every 2 minutes, switching it back on by itself after a top-up. " +
          "Priority keys are used first by plans with priority access. Keys are stored encrypted and never shown again." });
    }
    var gs2 = t.closest("[data-goto-setting]"); if (gs2) return openSetting(gs2.dataset.gotoSetting);

    // Server settings
    var sc = t.closest("[data-srv-section]"); if (sc) { SRV.section = sc.dataset.srvSection; return renderServer(); }
    if (t.closest("[data-srv-reload]")) return run(t.closest("[data-srv-reload]"), A.serverSettings(), "Reloaded", "Loading").then(renderServer);
    var ss = t.closest("[data-srv-save]");
    if (ss) {
      var srow = ss.closest("[data-srv-row]"), value;
      try { value = readSrv(srow, srvSpec(srow.dataset.srvRow)); } catch (err) { return toast(err.message, true); }
      return saveServerSetting(srow, value, ss);
    }
    var sr = t.closest("[data-srv-reset]");
    if (sr) {
      var rrow = sr.closest("[data-srv-row]"), rs2 = srvSpec(rrow.dataset.srvRow);
      return ask({ title: "Use the server default for “" + rs2.label + "”?", text: "Back to " + srvText(rs2, rs2.default) + " (from the server's .env).", ok: "Use default", danger: rs2.danger }).then(function (v) {
        if (v) run(sr, A.resetServerSetting(rs2.name), rs2.label + " is back to the default", "Resetting").then(renderServer);
      });
    }
    if (t.closest("[data-check-mail]")) {
      var b = t.closest("[data-check-mail]");
      return run(b, A.checkEmail(), null, "Testing").then(function (r) {
        r.mailboxes.forEach(function (m) {
          var cell = $('[data-mb="' + m.address + '"]');
          if (cell) cell.innerHTML = m.ok ? '<span class="ad-tag good">login ok</span>' : '<span class="ad-tag bad" title="' + esc(m.detail) + '">' + esc(m.detail) + "</span>";
        });
        var bad = r.mailboxes.filter(function (m) { return !m.ok; }).length;
        toast(bad ? bad + " mailbox(es) need attention" : "All mailboxes sign in fine", !!bad);
      });
    }
    if (t.closest("[data-signout]")) api.logout().then(function () { location.href = "login.html"; });

    // Token gifts
    var gm = t.closest("[data-gift-mode] button");
    if (gm) {
      $$("[data-gift-mode] button").forEach(function (b) { b.classList.toggle("on", b === gm); });
      $("[data-gift-mode-hint]").textContent = gm.dataset.mode === "daily"
        ? "Added on top of their normal allowance every day while the gift runs."
        : "A pack is used once their normal daily allowance runs out, until it is spent or the gift ends.";
      return;
    }
    var ga = t.closest("[data-gift-aud] button");
    if (ga) {
      $$("[data-gift-aud] button").forEach(function (b) { b.classList.toggle("on", b === ga); });
      $("[data-gift-plans]").hidden = ga.dataset.aud !== "plans";
      $("[data-gift-users]").hidden = ga.dataset.aud !== "users";
      $("[data-gift-info]").textContent = "";
      return;
    }
    var gl = t.closest("[data-gift-len] button");
    if (gl) {
      $$("[data-gift-len] button").forEach(function (b) { b.classList.toggle("on", b === gl); });
      $("[data-gift-until]").hidden = gl.dataset.len !== "custom";
      return;
    }
    if (t.dataset.giftPick) { $("[data-gift-amount]").value = t.dataset.giftPick; return; }
    if (t.closest("[data-gift-count]")) {
      return run(t.closest("[data-gift-count]"), A.giftPreview(giftAudience()), null, "Counting").then(function (r) {
        $("[data-gift-info]").textContent = num(r.recipients) + " people" + (r.sample.length ? " (e.g. " + r.sample.slice(0, 3).join(", ") + ")" : "");
      });
    }
    if (t.closest("[data-gift-create]")) {
      var gbtn = t.closest("[data-gift-create]");
      var gift = {
        name: $("[data-gift-name]").value.trim(), mode: $("[data-gift-mode] .on").dataset.mode,
        amount: Math.round(Number($("[data-gift-amount]").value) * 1000), audience: giftAudience(),  // Coins -> milli-coins endsAt: giftEnds(),
        notify: $("[data-gift-notify]").checked, message: $("[data-gift-message]").value.trim()
      };
      if (!gift.name) return toast("Give the gift a name.", true);
      if (!(gift.amount > 0)) return toast("Enter how many Coins to give.", true);
      if (gift.endsAt === "") return toast("Pick when the gift ends.", true);
      return run(gbtn, A.giftPreview(gift.audience), null, "Checking").then(function (r) {
        return ask({
          title: "Give " + (gift.mode === "daily" ? "+" + fmt(gift.amount) + " Coins a day" : fmt(gift.amount) + " Coins") + " to " + num(r.recipients) + " people?",
          text: "'" + gift.name + "' " + (gift.endsAt ? "runs until " + when(gift.endsAt) : "has no end date") + "." + (gift.notify ? " Everyone gets an email." : " No email is sent."),
          ok: "Give Coins"
        });
      }).then(function (v) {
        if (!v) return;
        run(gbtn, A.createGift(gift), null, "Giving").then(function (res) {
          toast("Gift sent to " + num(res.gift.recipients) + " people" + (res.emailed ? " · emails on their way" : ""));
          $("[data-gift-form]").dataset.ready = ""; loadGifts();
        });
      });
    }
    var gopen = t.closest("[data-gift-open]"); if (gopen) return showGiftPeople(gopen.dataset.giftOpen);
    var gend = t.closest("[data-gift-end]");
    if (gend) {
      return ask({ title: "End this gift now?", text: "Unused Coins from it stop working right away. Its history stays here.", ok: "End gift", danger: true }).then(function (v) {
        if (v) run(gend, A.endGift(gend.dataset.giftEnd), "Gift ended", "Ending").then(loadGifts);
      });
    }
    var gdel = t.closest("[data-gift-delete]");
    if (gdel) {
      return ask({ title: "Remove this gift?", text: "It stops right away and its usage history is deleted. The activity log keeps a record.", ok: "Remove", danger: true }).then(function (v) {
        if (v) run(gdel, A.deleteGift(gdel.dataset.giftDelete), "Gift removed", "Removing").then(loadGifts);
      });
    }
    if (t.closest("[data-balance-refresh]")) return loadBalance(true, t.closest("[data-balance-refresh]"));

    // Insights / Ads / Settings
    var jump = t.closest("[data-nav-jump]"); if (jump) return go(jump.dataset.navJump);
    if (t.closest("[data-gh-refresh]")) {
      return run(t.closest("[data-gh-refresh]"), A.githubRefresh(), "Download counts refreshed", "Refreshing").then(renderGithub);
    }
    if (t.closest("[data-export-metrics]")) {
      return run(t.closest("[data-export-metrics]"), A.exportMetrics(365), "Export ready", "Exporting").then(function (b) { downloadBlob(b, "mycraftingai-metrics.csv"); });
    }
    var sn = t.closest("[data-cfg-save-num]");
    if (sn) {
      var field = sn.dataset.cfgSaveNum, input = $('[data-cfg-num="' + field + '"]'), change = {};
      change[field] = Number(input.value);
      return saveConfig(sn, change, "Saved - live now");
    }
    var rs = t.closest("[data-cfg-reset]");
    if (rs) return run(rs, A.resetConfig(rs.dataset.cfgReset), "Back to the default", "Resetting").then(renderSettings);
    var st2 = t.closest("[data-cfg-save-text]");
    if (st2) {
      var tf = {}; tf[st2.dataset.cfgSaveText] = $('[data-cfg-text="' + st2.dataset.cfgSaveText + '"]').value;
      return saveConfig(st2, tf, "Message saved");
    }
    var tp = t.closest("[data-theme-pick]");
    if (tp) {
      var themeId = tp.dataset.themePick, label = tp.textContent.replace("●", "").trim();
      if (state.cfg && state.cfg.values.theme === themeId) return;
      return ask({ title: "Switch to " + label + "?", text: "The website and every open app change within seconds.", ok: "Switch theme" }).then(function (v) {
        if (v) saveConfig(tp, { theme: themeId }, label + " theme is live");
      });
    }
    var pm = t.closest("[data-promo-mode]");
    if (pm) {
      state.promoMode = pm.dataset.promoMode === "1";
      return renderPromo(state.cfg.values, state.cfg.fields);
    }
    if (t.closest("[data-promo-same]")) {
      var rows = $$("[data-promo-row]"), first = rows.filter(function (r) { return $("[data-promo-plan]", r).checked; })[0];
      if (!first) return toast("Turn on at least one plan first.", true);
      var fid = first.dataset.promoRow, fp = $('[data-promo-pct="' + fid + '"]').value, fc = $('[data-promo-code="' + fid + '"]').value;
      rows.forEach(function (r) { var id = r.dataset.promoRow; $('[data-promo-pct="' + id + '"]').value = fp; $('[data-promo-code="' + id + '"]').value = fc; });
      return promoPreview();
    }
    if (t.closest("[data-promo-save]")) {
      var untilP = $("[data-promo-until]").value, perPlan = {}, badCode = "";
      $$("[data-promo-row]").forEach(function (r) {
        var id = r.dataset.promoRow;
        if (!$("[data-promo-plan]", r).checked) return;
        var code = $('[data-promo-code="' + id + '"]').value.trim().toUpperCase();
        if (code && !/^[A-Z0-9]{3,16}$/.test(code) && !badCode) badCode = cap(id);
        perPlan[id] = { percent: Number($('[data-promo-pct="' + id + '"]').value), code: code };
      });
      var topOn = !!($("[data-promo-topup]") && $("[data-promo-topup]").checked);
      var topPct = topOn ? Number($("[data-promo-tpct]").value) : 0;
      if (!Object.keys(perPlan).length && !topOn) return toast("Turn on at least one plan or Coin top-ups.", true);
      if (topOn && !(topPct >= 1 && topPct <= 90)) return toast("Coin top-ups: the discount must be between 1 and 90 percent.", true);
      if (badCode) return toast(badCode + ": a code must be 3-16 letters and numbers - or leave it empty for an automatic one.", true);
      var monthsP = $("[data-promo-months]").value;
      var promo = { label: $("[data-promo-label]").value.trim(), terms: $("[data-promo-terms]").value.trim(),
        plans: perPlan, until: untilP ? new Date(untilP).toISOString() : null, months: monthsP ? Number(monthsP) : null,
        yearly: !!($("[data-promo-yearly]") && $("[data-promo-yearly]").checked) };
      if (topOn) promo.topup = { percent: topPct };
      var planIds = Object.keys(perPlan);
      var summary = (planIds.length ? planIds.map(function (id) { return cap(id) + " " + perPlan[id].percent + "% off"; }).join(", ") +
        (promo.months ? " for the first " + promo.months + (promo.months === 1 ? " month" : " months") : " every month") +
        (promo.yearly ? (promo.months ? ", and the first year of yearly billing" : ", also on yearly billing") : ", monthly billing only") : "") +
        (topOn ? (planIds.length ? "; " : "") + "Coin top-ups " + topPct + "% off" : "");
      var btnP = t.closest("[data-promo-save]");
      return ask({ title: "Start " + (promo.label || "the promotion") + "?",
                   text: summary + "." + (planIds.length ? " The matching Dodo Payments discounts are created now, and" : "") +
                     " the website shows the sale prices right away.",
                   ok: "Go live" }).then(function (v) {
        // Once it's live, the optional "email customers about this promotion" card opens.
        if (v) { state.promoNotify = true; saveConfig(btnP, { promotion: promo }, "Promotion is live - discounts ready in Dodo Payments"); }
      });
    }
    if (t.closest("[data-promo-stop]")) {
      var btnS = t.closest("[data-promo-stop]");
      return ask({ title: "End the promotion?", text: "Prices go back to normal everywhere.", ok: "End promotion", danger: true }).then(function (v) {
        if (v) { state.promoMode = false; saveConfig(btnS, { promotion: null }, "Prices are back to normal"); }
      });
    }
    if (t.closest("[data-ann-publish]")) {
      var where = $$("[data-ann-where]").filter(function (x) { return x.checked; }).map(function (x) { return x.dataset.annWhere; });
      var until = $("[data-ann-until]").value;
      var ann = {
        id: "a" + Date.now().toString(36), text: $("[data-ann-text]").value.trim(), level: $("[data-ann-level]").value,
        link: $("[data-ann-link]").value.trim(), linkText: $("[data-ann-linktext]").value.trim(), where: where,
        until: until ? new Date(until).toISOString() : null
      };
      return saveConfig(t.closest("[data-ann-publish]"), { announcement: ann }, "Announcement is live");
    }
    if (t.closest("[data-ann-remove]")) {
      return ask({ title: "Remove the announcement?", text: "It disappears from the website and the app.", ok: "Remove", danger: true }).then(function (v) {
        if (v) saveConfig(t.closest("[data-ann-remove]"), { announcement: null }, "Announcement removed");
      });
    }
  });
  document.addEventListener("click", function (e) {
    var btn = e.target.closest && e.target.closest("[data-chart-metric] button");
    if (!btn) return;
    state.chartMetric = btn.getAttribute("data-metric");
    drawUsageChart();
  });
  document.addEventListener("click", function (e) {
    var btn = e.target.closest && e.target.closest("[data-updates-refresh]");
    if (!btn) return;
    busy(btn, true, "Checking");
    Promise.all([loadUpdates(true), loadRelease()]).then(function () { busy(btn, false); toast("Up to date"); });
  });
  document.addEventListener("click", function (e) {
    var btn = e.target.closest && e.target.closest("[data-legal-publish]");
    if (!btn) return;
    var summary = ($("[data-legal-summary]").value || "").trim();
    var notify = $("[data-legal-notify]").checked;
    if (!summary) { toast("Describe what changed - people see this note when they're asked to agree.", true); $("[data-legal-summary]").focus(); return; }
    ask({
      title: "Publish a new Terms & Privacy version?",
      text: "Everyone (including you) must agree again: the website shows a prompt and the app shows a pop-up, and AI requests wait until they accept." +
        (notify ? " An email about the update goes to every verified account." : ""),
      ok: "Publish", danger: true
    }).then(function (v) {
      if (!v) return;
      run(btn, A.publishLegal(summary, notify), notify ? "Published - emails are on their way" : "Published - live now", "Publishing").then(function (d) {
        renderLegal(d);
        // Admins agree like everyone else: the site prompt appears on the next account check.
        window.MCA.api.me();
      });
    });
  });
  document.addEventListener("change", function (e) {
    var box = e.target.closest && e.target.closest("[data-cfg-bool]");
    if (!box) return;
    var name = box.dataset.cfgBool, on = box.checked, change = {};
    change[name] = on;
    var risky = (name === "ai_global_pause" && on) || (name === "signups_open" && !on) || (name === "rewards_enabled" && !on);
    var titles = { ai_global_pause: on ? "Pause AI for everyone?" : "Turn AI back on?", signups_open: on ? "Open sign-ups?" : "Close new sign-ups?",
      rewards_enabled: on ? "Turn ad unlocks on?" : "Turn ad unlocks off?",
      theme_effects: on ? "Show seasonal decorations?" : "Hide seasonal decorations?",
      theme_app: on ? "Use the theme in the desktop app?" : "Keep the app on its classic look?" };
    var texts = { ai_global_pause: on ? "Every AI request is refused with the maintenance message until you switch it off. Admins can still use AI." : "AI requests work again for everyone.",
      signups_open: on ? "New accounts can be created again." : "Nobody can create an account (email or Google). Existing users can still sign in.",
      rewards_enabled: on ? "Free accounts can unlock Build & Run and Texture Studio with an ad again." : "Free accounts can't unlock with ads; running unlocks finish normally.",
      theme_effects: on ? "Snow, leaves and other seasonal touches drift gently on the website." : "The website keeps the theme colours without moving decorations.",
      theme_app: on ? "Open apps switch to the theme colours within seconds." : "Open apps switch back to the classic colours within seconds." };
    box.checked = !on;  // until confirmed
    ask({ title: titles[name], text: texts[name], ok: "Confirm", danger: risky }).then(function (v) {
      if (!v) return;
      box.checked = on;
      A.setConfig(change).then(function (c) { renderSettings(c); toast("Saved - live now"); }, function (err) { box.checked = !on; toast(errText(err), true); });
    });
  });
  document.addEventListener("input", function (e) {
    if (e.target.matches && e.target.matches("[data-ann-text], [data-ann-link], [data-ann-linktext]")) annPreview();
    if (e.target.matches && e.target.matches("[data-promo-pct], [data-promo-tpct]")) promoPreview();
  });
  document.addEventListener("change", function (e) {
    if (e.target.matches && e.target.matches("[data-promo-plan], [data-promo-topup]")) promoPreview();
  });
  document.addEventListener("change", function (e) {
    if (e.target.matches && e.target.matches("[data-ann-level]")) annPreview();
  });
  document.addEventListener("change", function (e) { if (e.target.closest("[data-panel]")) panelChange(e); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && $("[data-modal]").hidden) closePanel(); });
  window.addEventListener("hashchange", function () { if (!/^#users\//.test(location.hash) && state.user) closePanel(); route(); });
  window.addEventListener("beforeunload", function (e) {
    if (PR.draft && prDirty()) { e.preventDefault(); e.returnValue = ""; }  // unsaved plans & pricing
  });

  /* ------------------------------------------------------------ live view */
  /* The numbers keep themselves current - no F5. Read-only views refresh quietly every
     15 s while the tab is visible; anything you're editing is never touched. */
  var LIVE = { dashboard: function () { loadDashboard(); }, insights: function () { loadInsights(); },
    ads: function () { loadAds(); }, revenue: function () { loadRevenue(); },
    users: function () { return loadUsers(); }, activity: function () { loadEvents(); },
    community: function () { if (window.MCA.adminCommunity) return window.MCA.adminCommunity.load(true); },
    learning: function () { if (window.MCA.adminLearning) return window.MCA.adminLearning.load(true); },
    sponsors: function () { if (window.MCA.adminSponsors) return window.MCA.adminSponsors.load(true); },
    discord: function () { if (window.MCA.adminDiscord) return window.MCA.adminDiscord.load(true); },
    messages: function () { if (window.MCA.adminPopups) return window.MCA.adminPopups.load(); } };
  var lastTouch = 0;
  ["pointerdown", "keydown", "wheel"].forEach(function (t) {
    document.addEventListener(t, function () { lastTouch = Date.now(); }, { passive: true });
  });
  function liveBusy() {
    if (document.hidden || !state.booted || !$("[data-modal]").hidden) return true;
    var el = document.activeElement;
    // Typing: a box keeps focus after you pick a filter or search, so only recent typing counts
    // (it used to stop the refresh until F5).
    if (el && /^(INPUT|TEXTAREA)$/.test(el.tagName) && el.type !== "checkbox" && Date.now() - lastTouch < 30000) return true;
    var sel = window.getSelection && window.getSelection();
    if (sel && String(sel).length) return true;  // selecting text to copy
    return Date.now() - lastTouch < 5000;  // in the middle of something
  }
  function liveTick() {
    var load = LIVE[state.view];
    if (!load || liveBusy()) return;
    state.quiet = true;
    try { Promise.resolve(load()).then(liveDone, liveDone); } catch (e) { liveDone(); }
    $$("[data-live-stamp]").forEach(function (s) { s.textContent = "Updated " + new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit" }); });
  }
  function liveDone() { setTimeout(function () { state.quiet = false; }, 1500); }
  setInterval(liveTick, 15000);
  document.addEventListener("visibilitychange", function () { if (!document.hidden) { setTimeout(liveTick, 300); setTimeout(presenceTick, 300); } });

  /* Online / last seen: a light check every 5 s that only redraws the presence dots, the
     open user's line and "N online now" - nothing you are reading or editing moves. */
  var presenceBusy = false;
  function presenceTick() {
    if (presenceBusy || document.hidden || !state.booted) return;
    var ids = {};
    if (state.view === "users") $$("[data-pres]").forEach(function (td) { ids[td.getAttribute("data-pres")] = 1; });
    if (state.user && state.user.id) ids[state.user.id] = 1;
    var list = Object.keys(ids);
    if (!list.length && state.view !== "dashboard") return;
    presenceBusy = true;
    A.presence(list).then(function (d) {
      Object.keys(d.users || {}).forEach(function (id) {
        var p = d.users[id];
        $$('[data-pres="' + id + '"]').forEach(function (td) { td.innerHTML = presenceCell(p); });
        (state.users.rows || []).forEach(function (r) { if (r.id === id) { r.online = p.online; r.onlineVia = p.onlineVia; r.lastSeen = p.lastSeen; r.lastSeenVia = p.lastSeenVia; } });
        if (state.user && state.user.id === id) {
          state.user.online = p.online; state.user.onlineVia = p.onlineVia; state.user.lastSeen = p.lastSeen; state.user.lastSeenVia = p.lastSeenVia;
          var line = $("[data-pres-line]"); if (line) line.innerHTML = presenceLine(state.user);
        }
      });
      $$("[data-online-now]").forEach(function (s) { s.textContent = num(d.onlineNow || 0); });
    }, function () {}).then(function () { presenceBusy = false; });
  }
  setInterval(presenceTick, 5000);

  /* Shared helpers for admin-community.js (The Workshop moderation view). */
  window.MCA.adminKit = { ask: ask, toast: toast, run: run, since: since, when: when, num: num, openUser: function (id, tab) { openUser(id, tab); },
    downloadBlob: downloadBlob, quiet: function () { return !!state.quiet; },
    chart: chart, bucketDays: bucketDays, per: per, periodLine: periodLine, errText: errText, tzLabel: tzLabel };

  wirePricing();
  start();
})();
