/*
 * /advertise: buy a sponsorship (placement, days, banner, details -> Dodo checkout),
 * and the advertiser dashboard (advertise.html#c=<campaign>&t=<token>).
 *
 * The server sets every price and the bonus; this page only shows them.
 * The dashboard token stays in the URL fragment and this browser's storage,
 * and travels only to our API in the X-Campaign-Token header.
 */
(function () {
  "use strict";

  var api = window.MCA.api.sponsors;
  var sp = window.MCA.sponsor;
  var esc = sp.esc;
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var STORE = "mca.sponsor.";

  function money(cents) { return "$" + (cents / 100).toFixed(cents % 100 ? 2 : 0); }
  function days(n) { return n + (n === 1 ? " day" : " days"); }
  function say(el, kind, text) {
    el.className = "notice " + (kind || "") + (text ? " show" : "");
    el.textContent = text || "";
  }
  function view(name) {
    document.querySelectorAll("[data-view]").forEach(function (v) { v.hidden = v.getAttribute("data-view") !== name; });
    window.scrollTo(0, 0);
  }
  function hashParams() {
    var out = {};
    location.hash.replace(/^#/, "").split("&").forEach(function (part) {
      var kv = part.split("="); if (kv[0]) out[kv[0]] = decodeURIComponent(kv[1] || "");
    });
    return out;
  }
  function remember(id, token) { try { localStorage.setItem(STORE + id, token); } catch (e) { /* private mode */ } }
  function recall(id) { try { return localStorage.getItem(STORE + id) || ""; } catch (e) { return ""; } }

  /** Upload a file into a drop zone; resolves the server's {banner, width, height, shape}. */
  function uploader(zone, input, bar, title, text, onDone) {
    var idle = { title: title.textContent, text: text.textContent };
    function go(file) {
      if (!file) return;
      if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type)) { onDone(null, "Use a PNG, JPG, WebP or GIF image."); return; }
      if (file.size > 2 * 1024 * 1024) { onDone(null, "That image is larger than 2 MB."); return; }
      // Check the pixel size here first so a wrong size fails before uploading.
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () {
        var w = img.naturalWidth, h = img.naturalHeight;
        URL.revokeObjectURL(url);
        var fits = ["728x90", "1456x180", "300x250", "600x500"].indexOf(w + "x" + h) >= 0;
        if (!fits) { onDone(null, "This image is " + w + "x" + h + " pixels. Banners must be exactly 728x90, 1456x180, 300x250 or 600x500."); return; }
        zone.classList.add("busy");
        title.textContent = "Uploading " + file.name;
        text.textContent = "Checking and scanning the image";
        bar.style.width = "0";
        api.upload(file, function (p) { bar.style.width = Math.round(p * 100) + "%"; }).then(function (res) {
          res.localUrl = URL.createObjectURL(file);
          title.textContent = file.name + " (" + w + "x" + h + ")";
          text.textContent = "Uploaded. Choose another image to replace it.";
          onDone(res);
        }, function (err) {
          title.textContent = idle.title; text.textContent = idle.text;
          onDone(null, (err && err.message) || "The upload failed.");
        }).then(function () { zone.classList.remove("busy"); });
      };
      img.onerror = function () { URL.revokeObjectURL(url); onDone(null, "That file isn't an image we can read."); };
      img.src = url;
    }
    input.addEventListener("change", function () { go(input.files[0]); input.value = ""; });
    zone.addEventListener("dragover", function (e) { e.preventDefault(); zone.classList.add("over"); });
    zone.addEventListener("dragleave", function () { zone.classList.remove("over"); });
    zone.addEventListener("drop", function (e) {
      e.preventDefault(); zone.classList.remove("over");
      go(e.dataTransfer && e.dataTransfer.files[0]);
    });
  }

  // == buying ================================================================================
  var offer = null;
  var pick = { placement: "combo", days: 14 };
  var banner = null;  // last upload
  var buyNotice = $("[data-buy-notice]");
  var form = $("[data-buy-form]");

  var PLACE_TEXT = {
    download: "Above and beside the download on the get page, seen by every Free download.",
    rewarded: "On the 15-second screen people watch to unlock tools.",
    combo: "Both places, for the most views."
  };

  function bonusFor(base) { return offer && offer.bonus.active ? Math.min(base, offer.bonus.maxDays) : 0; }

  function option(group, value, html, checked) {
    var b = document.createElement("button");
    b.type = "button"; b.className = "adv-opt"; b.setAttribute("role", "radio");
    b.setAttribute("aria-checked", checked ? "true" : "false");
    b.setAttribute("data-value", value);
    b.innerHTML = html;
    b.addEventListener("click", function () {
      group.querySelectorAll(".adv-opt").forEach(function (o) { o.setAttribute("aria-checked", o === b ? "true" : "false"); });
      pick[group.hasAttribute("data-places") ? "placement" : "days"] = group.hasAttribute("data-places") ? value : Number(value);
      drawOptions(); summary();
    });
    return b;
  }

  function drawOptions() {
    var places = $("[data-places]"), dayBox = $("[data-days]");
    places.innerHTML = ""; dayBox.innerHTML = "";
    offer.placements.forEach(function (p) {
      var from = offer.prices[p.id][String(offer.days[0])];
      places.appendChild(option(places, p.id,
        "<b>" + esc(p.name) + "</b><span>" + esc(PLACE_TEXT[p.id] || "") + '</span><span class="price">from ' + money(from) + "</span>",
        pick.placement === p.id));
    });
    offer.days.forEach(function (d) {
      var extra = bonusFor(d);
      dayBox.appendChild(option(dayBox, d,
        "<b>" + days(d) + '</b><span class="price">' + money(offer.prices[pick.placement][String(d)]) + "</span>" +
        (extra ? '<span class="bonus">+' + days(extra) + " free = " + days(d + extra) + "</span>" : ""),
        pick.days === d));
    });
  }

  function summary() {
    var base = pick.days, extra = bonusFor(base);
    var name = (offer.placements.filter(function (p) { return p.id === pick.placement; })[0] || {}).name || "";
    $("[data-sum-place]").textContent = name;
    $("[data-sum-base]").textContent = days(base);
    $("[data-sum-bonus-row]").hidden = !extra;
    $("[data-sum-bonus]").textContent = "+" + days(extra);
    $("[data-sum-total]").textContent = days(base + extra);
    $("[data-sum-price]").textContent = money(offer.prices[pick.placement][String(base)]);
    preview();
  }

  function preview() {
    var box = $("[data-preview]");
    if (!banner) { box.className = "ad-box"; box.innerHTML = '<div class="empty">Your banner appears here once uploaded.</div>'; return; }
    sp.render(box, {
      id: "preview", title: form.title.value.trim() || "Your banner", image: banner.localUrl,
      width: banner.width, height: banner.height, serverIp: form.serverIp.value.trim() || null
    }, { preview: true });
  }

  function setErr(name, text) {
    var box = $('[data-err="' + name + '"]');
    if (box) { box.textContent = text || ""; box.classList.toggle("show", !!text); }
    var input = form.querySelector('[name="' + name + '"]');
    if (input && input.classList.contains("input")) input.setAttribute("aria-invalid", text ? "true" : "false");
  }

  var FIELD_FOR = { invalid_title: "title", content_policy: "title", invalid_url: "url", invalid_server_ip: "serverIp",
    invalid_email: "email", banner_missing: "banner", banner_size: "banner", policy_not_accepted: "agree" };

  function check() {
    ["banner", "title", "url", "serverIp", "email", "agree"].forEach(function (n) { setErr(n, ""); });
    var bad = null;
    function fail(n, t) { setErr(n, t); bad = bad || n; }
    if (!banner) fail("banner", "Upload your banner first.");
    var title = form.title.value.trim();
    if (title.length < 2) fail("title", "Give your banner a name of 2-60 characters.");
    if (!/^https:\/\/[^\s/]+\.[^\s]+/i.test(form.url.value.trim())) fail("url", "Enter a full https:// link.");
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.email.value.trim())) fail("email", "Enter a valid email address.");
    if (!form.agree.checked) fail("agree", "Please confirm your banner follows the content policy.");
    if (bad) {
      var el = $('[data-err="' + bad + '"]');
      if (el) el.closest(".adv-step").scrollIntoView({ behavior: "smooth", block: "center" });
    }
    return !bad;
  }

  function pay() {
    say(buyNotice, "", "");
    if (!check()) return;
    var button = $("[data-pay]");
    button.disabled = true;
    button.innerHTML = '<span class="spinner" aria-hidden="true"></span>Opening checkout';
    api.create({
      placement: pick.placement, days: pick.days, banner: banner.banner,
      title: form.title.value.trim(), url: form.url.value.trim(), serverIp: form.serverIp.value.trim(),
      email: form.email.value.trim(), agree: true
    }).then(function (res) {
      remember(res.campaign, res.token);
      location.href = res.checkoutUrl;  // Dodo's page; it returns to advertise.html?paid=<id>
    }, function (err) {
      button.disabled = false; button.textContent = "Continue to payment";
      var field = err && FIELD_FOR[err.code];
      if (field) {
        setErr(field, err.message);
        if (err.code === "banner_missing") { banner = null; preview(); }
        var el = $('[data-err="' + field + '"]');
        if (el) el.closest(".adv-step").scrollIntoView({ behavior: "smooth", block: "center" });
      } else {
        say(buyNotice, "error", (err && err.message) || "Checkout couldn't be opened. Please try again.");
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    });
  }

  function startBuy() {
    view("buy");
    if (!api.live) { $("[data-closed]").hidden = false; return; }
    api.offer().then(function (o) {
      offer = o;
      if (!o.open) { $("[data-closed]").hidden = false; return; }
      $("[data-buy]").hidden = false;
      if (o.bonus.active) {
        $("[data-bonus-badge]").hidden = false;
        $("[data-bonus-left]").textContent = "· " + o.bonus.left + " of " + o.bonus.slots + " left";
        $("[data-days-sub]").textContent = "Early Access: your paid days are doubled (up to +" + o.bonus.maxDays + " days). The clock starts when your banner goes live.";
      }
      $("[data-sizes]").innerHTML = o.sizes.map(function (s) {
        return "<span>" + s.width + "x" + s.height + (s.shape === "wide" ? " wide" : " rectangle") + "</span>";
      }).join("");
      if (o.review) $("[data-review-note]").textContent = "One-time payment through Dodo Payments, no subscription. We check every banner before it goes live, usually within a day.";
      drawOptions(); summary();
    }, function () { $("[data-closed]").hidden = false; });

    uploader($("[data-drop]"), $("[data-file]"), $("[data-drop-bar]"), $("[data-drop-title]"), $("[data-drop-text]"),
      function (res, error) {
        setErr("banner", error || "");
        if (res) { banner = res; preview(); }
      });
    ["title", "serverIp"].forEach(function (n) { form[n].addEventListener("input", preview); });
    $("[data-pay]").addEventListener("click", pay);
    form.addEventListener("submit", function (e) { e.preventDefault(); pay(); });
  }

  // == lost link ==============================================================================
  $("[data-lost]").addEventListener("click", function (e) { e.preventDefault(); view("lost"); });
  $("[data-lost-form]").addEventListener("submit", function (e) {
    e.preventDefault();
    var f = e.target, note = $("[data-lost-notice]"), email = f.email.value.trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { say(note, "error", "Enter a valid email address."); return; }
    f.querySelector("button").disabled = true;
    api.link(email).then(function () {
      say(note, "ok", "If " + email + " has sponsorships, the dashboard links are on their way. Check your inbox and spam folder.");
    }, function (err) {
      say(note, "error", err && err.code === "rate_limited" ? "Too many requests. Please wait a while and try again." : ((err && err.message) || "Couldn't send the link."));
    }).then(function () { f.querySelector("button").disabled = false; });
  });

  // == dashboard ==============================================================================
  var dash = { id: "", token: "", data: null, timer: 0, editBanner: null };

  function when(iso) {
    if (!iso) return "-";
    return new Date(iso).toLocaleString(undefined, { year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
  }
  function left(seconds) {
    if (!seconds) return "-";
    var d = Math.floor(seconds / 86400), h = Math.floor(seconds % 86400 / 3600), m = Math.floor(seconds % 3600 / 60);
    return d ? d + "d " + h + "h" : h ? h + "h " + m + "m" : m + "m";
  }

  var STATUS_LINE = {
    awaiting_payment: "We haven't received the payment yet. If you just paid, this page updates in a moment.",
    pending_review: "Paid. We're checking your banner; it goes live after review, and your time starts then.",
    active: "Your banner is live.",
    paused: "Your banner is paused. Check the note below or contact us.",
    rejected: "We couldn't run this banner.",
    expired: "This sponsorship has ended. Thanks for advertising with us!",
    refunded: "This sponsorship was refunded."
  };

  function drawDash(d) {
    dash.data = d;
    $("[data-d-title]").textContent = d.title;
    var st = $("[data-d-status]");
    st.className = "dash-status " + d.status;
    st.querySelector("span").textContent = d.statusText;
    $("[data-d-line]").textContent = STATUS_LINE[d.status] || "";
    var n = function (v) { return Number(v || 0).toLocaleString(); };
    var set = function (k, v) { var el = $('[data-d="' + k + '"]'); if (el) el.textContent = v; };
    set("impressions", n(d.impressions)); set("clicks", n(d.clicks)); set("ipCopies", n(d.ipCopies));
    set("ctr", (d.ctr || 0).toFixed(2) + "%"); set("left", left(d.secondsLeft));
    set("placementName", d.placementName);
    set("duration", days(d.baseDays) + (d.bonusDays ? " + " + days(d.bonusDays) + " bonus" : ""));
    set("startsAt", when(d.startsAt)); set("expiresAt", when(d.expiresAt)); set("price", money(d.priceCents));
    var note = $("[data-d-notice]");
    if (d.note && (d.status === "paused" || d.status === "rejected")) say(note, "warn", "Note from MyCraftingAI: " + d.note);
    else if (d.needsCheck) say(note, "info", "We're looking over your latest change. Your banner keeps running meanwhile.");
    else say(note, "", "");
    sp.render($("[data-d-preview]"), d, { preview: true });
    var f = $("[data-edit-form]");
    if (document.activeElement && f.contains(document.activeElement)) return;  // don't overwrite typing
    f.title.value = d.title; f.url.value = d.targetUrl; f.serverIp.value = d.serverIp || "";
    var locked = d.status === "rejected" || d.status === "refunded" || d.status === "expired";
    f.querySelectorAll("input,button").forEach(function (el) { el.disabled = locked; });
  }

  function loadDash() {
    return api.get(dash.id, dash.token).then(drawDash, function (err) {
      clearInterval(dash.timer);
      $("[data-d-title]").textContent = "Link not valid";
      say($("[data-d-notice]"), "error", err && err.status === 404
        ? "This dashboard link isn't valid. Use the link from your email, or ask for it again below."
        : "Couldn't load your sponsorship. Please refresh in a moment.");
    });
  }

  function startDash(id, token, justPaid) {
    view("dash");
    dash.id = id; dash.token = token;
    remember(id, token);
    if (justPaid) say($("[data-d-notice]"), "ok", "Thanks! Your payment is being confirmed. We've emailed your receipt and this page's link.");
    loadDash().then(function () {
      // Waiting for Dodo's webhook: poll quickly for a minute, then slowly.
      var tries = 0;
      dash.timer = setInterval(function () {
        tries++;
        if (dash.data && dash.data.status === "awaiting_payment" ? true : tries % 6 === 0) loadDash();
      }, 5000);
    });

    var f = $("[data-edit-form]");
    uploader($("[data-edit-drop]"), $("[data-edit-file]"), $("[data-edit-bar]"), $("[data-edit-drop-title]"), $("[data-edit-drop-text]"),
      function (res, error) {
        if (error) { say($("[data-d-notice]"), "error", error); return; }
        dash.editBanner = res;
        sp.render($("[data-d-preview]"), { id: "p", title: f.title.value, image: res.localUrl, width: res.width, height: res.height, serverIp: f.serverIp.value || null }, { preview: true });
      });
    f.addEventListener("submit", function (e) {
      e.preventDefault();
      var d = dash.data || {}, changes = {};
      if (f.title.value.trim() !== d.title) changes.title = f.title.value.trim();
      if (f.url.value.trim() !== d.targetUrl) changes.url = f.url.value.trim();
      if (f.serverIp.value.trim() !== (d.serverIp || "")) changes.serverIp = f.serverIp.value.trim();
      if (dash.editBanner) changes.banner = dash.editBanner.banner;
      var note = $("[data-d-notice]");
      if (!Object.keys(changes).length) { say(note, "info", "Nothing changed."); return; }
      var btn = f.querySelector('button[type="submit"]');
      btn.disabled = true;
      api.update(dash.id, dash.token, changes).then(function (d2) {
        dash.editBanner = null;
        document.activeElement && document.activeElement.blur();
        drawDash(d2);
        say(note, "ok", "Saved. We'll look over the change; your banner keeps running meanwhile.");
      }, function (err) {
        say(note, "error", (err && err.message) || "Couldn't save the change.");
      }).then(function () { btn.disabled = false; });
    });
  }

  // == start ==================================================================================
  var hp = hashParams();
  var paid = new URLSearchParams(location.search).get("paid");
  if (hp.c && hp.t) startDash(hp.c, hp.t, false);
  else if (paid && recall(paid)) {
    history.replaceState(null, "", "advertise.html#c=" + paid + "&t=" + recall(paid));
    startDash(paid, recall(paid), true);
  } else if (paid) {
    startBuy();
    say(buyNotice, "ok", "Thanks for your payment! We've emailed your dashboard link to the address you gave.");
  } else startBuy();
  window.addEventListener("hashchange", function () { location.reload(); });
})();
