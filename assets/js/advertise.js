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

  var IMAGE_SIZES = ["728x90", "1456x180", "300x250", "600x500"];
  var IMAGE_TYPES = /^image\/(png|jpeg|webp|gif)$/, VIDEO_TYPES = /^video\/(mp4|webm)$/;
  var offer = null;  // the server's prices, sizes and video rules

  /** The server's video rules with sizes as "728x90" strings, or null when video is off. */
  function videoRules() {
    var v = offer && offer.video;
    if (!v || !v.enabled) return null;
    return { maxMb: v.maxMb, maxSeconds: v.maxSeconds, sizes: (v.sizes || []).map(function (z) {
      return typeof z === "string" ? z : z.width + "x" + z.height;
    }) };
  }

  /** What the file picker accepts, and the words in the drop zones. */
  function describeUploads() {
    var v = videoRules(), accept = "image/png,image/jpeg,image/webp,image/gif" + (v ? ",video/mp4,video/webm" : "");
    document.querySelectorAll("[data-file],[data-edit-file]").forEach(function (input) { input.setAttribute("accept", accept); });
    if (!v) return;
    var title = $("[data-drop-title]");
    if (title && !banner) title.textContent = "Choose an image or a short video, or drop it here";
    var sub = $("[data-banner-sub]");
    if (sub) sub.innerHTML = "An image (PNG, JPG, WebP or GIF, at most 2 MB) in one of these exact sizes, or a short wide video " +
      "(MP4 or WebM, at most " + v.maxMb + " MB and " + v.maxSeconds + " seconds, " + esc(v.sizes.join(" or ")) + "). " +
      "Wide banners show above and right under the main card on both pages, rectangles beside it. Videos play silently on a loop.";
    var editText = $("[data-edit-drop-text]");
    if (editText) editText.textContent = "Images: 728x90, 1456x180, 300x250 or 600x500. Videos: " + v.sizes.join(" or ") + ", up to " + v.maxSeconds + " s.";
  }

  /** Read a picked file's size (and length for a video) in the browser, before uploading it. */
  function inspect(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      if (VIDEO_TYPES.test(file.type)) {
        var v = document.createElement("video");
        v.preload = "metadata"; v.muted = true;
        v.onloadedmetadata = function () {
          var out = { w: v.videoWidth, h: v.videoHeight, seconds: v.duration, video: true };
          URL.revokeObjectURL(url); v.removeAttribute("src"); v.load();
          resolve(out);
        };
        v.onerror = function () {
          URL.revokeObjectURL(url);
          reject("Your browser can't play this video, so visitors' browsers may not either. Export it as MP4 (H.264) and try again.");
        };
        v.src = url;
      } else {
        var img = new Image();
        img.onload = function () { URL.revokeObjectURL(url); resolve({ w: img.naturalWidth, h: img.naturalHeight, video: false }); };
        img.onerror = function () { URL.revokeObjectURL(url); reject("That file isn't an image we can read."); };
        img.src = url;
      }
    });
  }

  /** The reason a picked file can't be a banner, or "" when it looks right. */
  function problem(file, info) {
    var v = videoRules();
    if (!info) {
      if (VIDEO_TYPES.test(file.type)) return v ? "" : "Video banners aren't available right now. Please use an image.";
      if (!IMAGE_TYPES.test(file.type)) return v ? "Use a PNG, JPG, WebP or GIF image, or an MP4 or WebM video." : "Use a PNG, JPG, WebP or GIF image.";
      return file.size > 2 * 1024 * 1024 ? "That image is larger than 2 MB." : "";
    }
    var size = info.w + "x" + info.h;
    if (info.video) {
      if (file.size > v.maxMb * 1024 * 1024) return "That video is larger than " + v.maxMb + " MB. Shorten it or export it at a lower bitrate.";
      if (v.sizes.indexOf(size) < 0) return "This video is " + size + " pixels. Video banners must be exactly " + v.sizes.join(" or ") + ".";
      if (!isFinite(info.seconds) || info.seconds > v.maxSeconds + 0.5) return "Video banners can be at most " + v.maxSeconds + " seconds" + (isFinite(info.seconds) ? " (this one is " + Math.round(info.seconds) + " s)." : ".");
      return "";
    }
    return IMAGE_SIZES.indexOf(size) < 0 ? "This image is " + size + " pixels. Banners must be exactly 728x90, 1456x180, 300x250 or 600x500." : "";
  }

  /** Upload a file into a drop zone; resolves the server's {banner, width, height, shape, media}. */
  function uploader(zone, input, bar, title, text, onDone) {
    var idle = { title: title.textContent, text: text.textContent };
    function go(file) {
      if (!file) return;
      var early = problem(file, null);
      if (early) { onDone(null, early); return; }
      inspect(file).then(function (info) {
        var bad = problem(file, info);
        if (bad) { onDone(null, bad); return; }
        var kind = info.video ? "video" : "image";
        zone.classList.add("busy");
        title.textContent = "Uploading " + file.name;
        text.textContent = "Checking and scanning the " + kind;
        bar.style.width = "0";
        api.upload(file, function (p) { bar.style.width = Math.round(p * 100) + "%"; }).then(function (res) {
          res.localUrl = URL.createObjectURL(file);
          res.localType = file.type;
          title.textContent = file.name + " (" + info.w + "x" + info.h + (info.video ? ", " + Math.round(info.seconds) + " s" : "") + ")";
          text.textContent = "Uploaded. Choose another file to replace it.";
          onDone(res);
        }, function (err) {
          title.textContent = idle.title; text.textContent = idle.text;
          onDone(null, (err && err.message) || "The upload failed.");
        }).then(function () { zone.classList.remove("busy"); });
      }, function (message) { onDone(null, message); });
    }
    input.addEventListener("change", function () { go(input.files[0]); input.value = ""; });
    zone.addEventListener("dragover", function (e) { e.preventDefault(); zone.classList.add("over"); });
    zone.addEventListener("dragleave", function () { zone.classList.remove("over"); });
    zone.addEventListener("drop", function (e) {
      e.preventDefault(); zone.classList.remove("over");
      go(e.dataTransfer && e.dataTransfer.files[0]);
    });
  }

  /** An upload shown through MCA.sponsor.render before it is saved. */
  function localBanner(res, title, serverIp) {
    return { id: "preview", title: title || "Your banner", image: res.localUrl, width: res.width, height: res.height,
      serverIp: serverIp || null, media: res.media || "image", type: res.localType };
  }

  // == buying ================================================================================
  var pick = { placement: "download", days: 14 };
  var banner = null;  // last upload
  var buyNotice = $("[data-buy-notice]");
  var form = $("[data-buy-form]");

  var PLACE_TEXT = {
    download: "Your banner rotates through six ad places on two pages: the download page, which every download of the app " +
      "passes through, and the unlock page, where Free users unlock tools. Each page has three places, all on screen as soon as it opens."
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
    var ids = offer.placements.map(function (p) { return p.id; });
    if (ids.indexOf(pick.placement) < 0) pick.placement = ids[0];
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
    sp.render(box, localBanner(banner, form.title.value.trim(), form.serverIp.value.trim()), { preview: true });
  }

  function setErr(name, text) {
    var box = $('[data-err="' + name + '"]');
    if (box) { box.textContent = text || ""; box.classList.toggle("show", !!text); }
    var input = form.querySelector('[name="' + name + '"]');
    if (input && input.classList.contains("input")) input.setAttribute("aria-invalid", text ? "true" : "false");
  }

  var FIELD_FOR = { invalid_title: "title", content_policy: "title", invalid_url: "url", invalid_server_ip: "serverIp",
    invalid_email: "email", banner_missing: "banner", banner_size: "banner", policy_not_accepted: "agree",
    video_length: "banner", video_codec: "banner", video_disabled: "banner", file_mismatch: "banner" };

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
    var cfg = window.MCA_CONFIG || {};
    if (!api.live || cfg.sponsorsOpen === false) { $("[data-closed]").hidden = false; return; }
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
      }).join("") + (videoRules() ? videoRules().sizes.map(function (s) { return '<span class="vid">' + esc(s) + " video</span>"; }).join("") : "");
      describeUploads();
      if (o.review) $("[data-review-note]").textContent = "One-time payment through Dodo Payments, no subscription. We check every banner before it goes live, usually within a day.";
      drawOptions(); summary();
    }, function () { $("[data-closed]").hidden = false; });

    uploader($("[data-drop]"), $("[data-file]"), $("[data-drop-bar]"), $("[data-drop-title]"), $("[data-drop-text]"),
      function (res, error) {
        setErr("banner", error || "");
        if (res) { banner = res; preview(); }
      });
    ["title", "serverIp"].forEach(function (n) {  // a video restarts when redrawn, so it waits until the field is left
      form[n].addEventListener("input", function () { if (!banner || banner.media !== "video") preview(); });
      form[n].addEventListener("change", function () { if (banner && banner.media === "video") preview(); });
    });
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
  var dash = { id: "", token: "", data: null, timer: 0, editBanner: null, look: "", range: "30d", chartAt: 0 };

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
    refunded: "This sponsorship was refunded.",
    removed: "This banner was taken down. Check the note below or contact us."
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
    set("ctr", (d.ctr || 0).toFixed(2) + "%"); set("left", d.endless ? "No end" : left(d.secondsLeft));
    set("placementName", d.placementName);
    set("duration", d.endless ? "No end date" : days(d.baseDays) + (d.bonusDays ? " + " + days(d.bonusDays) + " bonus" : ""));
    set("startsAt", when(d.startsAt)); set("expiresAt", d.endless ? "No end date" : when(d.expiresAt)); set("price", money(d.priceCents));
    var note = $("[data-d-notice]");
    if (d.note && (d.status === "paused" || d.status === "rejected" || d.status === "removed")) say(note, "warn", "Note from MyCraftingAI: " + d.note);
    else if (d.needsCheck) say(note, "info", "We're looking over your latest change. Your banner keeps running meanwhile.");
    else say(note, "", "");
    var look = [d.image, d.title, d.serverIp].join("|");  // redraw only on change, so a video doesn't restart
    if (look !== dash.look && !dash.editBanner) { dash.look = look; sp.render($("[data-d-preview]"), d, { preview: true }); }
    var f = $("[data-edit-form]");
    if (document.activeElement && f.contains(document.activeElement)) return;  // don't overwrite typing
    f.title.value = d.title; f.url.value = d.targetUrl; f.serverIp.value = d.serverIp || "";
    var locked = ["rejected", "refunded", "expired", "removed"].indexOf(d.status) >= 0;
    f.querySelectorAll("input,button").forEach(function (el) { el.disabled = locked; });
  }

  // -- performance chart ---------------------------------------------------------------------
  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  var WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  function n0(v) { return Number(v || 0).toLocaleString(); }
  function niceMax(v) {
    if (v <= 4) return Math.max(4, v);
    var p = Math.pow(10, Math.floor(Math.log10(v))), m = v / p;
    return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p;
  }
  /** "13:00" / "7 Dec" for the axis, and the long form for the tooltip (UTC, like the server). */
  function tick(key) {
    var hour = /T(\d{2}):00$/.exec(key);
    if (hour) return hour[1] + ":00";
    var d = new Date(key + "T00:00:00Z");
    return d.getUTCDate() + " " + MONTHS[d.getUTCMonth()];
  }
  function longLabel(key) {
    var hour = /^(\d{4}-\d{2}-\d{2})T(\d{2}):00$/.exec(key);
    var d = new Date((hour ? hour[1] : key) + "T00:00:00Z");
    var day = WEEKDAYS[d.getUTCDay()] + " " + d.getUTCDate() + " " + MONTHS[d.getUTCMonth()] + " " + d.getUTCFullYear();
    if (!hour) return day;
    var h = Number(hour[2]), pad = function (x) { return (x < 10 ? "0" : "") + x + ":00"; };
    return day + " · " + pad(h) + "–" + pad((h + 1) % 24) + " UTC";
  }
  /** Long ranges: one bar per week so bars stay readable. */
  function group(buckets) {
    if (buckets.length <= 62) return buckets;
    var out = [];
    for (var i = 0; i < buckets.length; i += 7) {
      var part = buckets.slice(i, i + 7), row = { day: part[0].day, to: part[part.length - 1].day, impressions: 0, clicks: 0, ipCopies: 0 };
      part.forEach(function (b) { row.impressions += b.impressions; row.clicks += b.clicks; row.ipCopies += b.ipCopies; });
      out.push(row);
    }
    return out;
  }

  function drawChart(host, r, hasIp) {
    var rows = group(r.buckets), n = rows.length, W = 720, H = 200, gap = n > 40 ? 2 : 4;
    var bw = (W - gap * (n - 1)) / n;
    // Impressions on the left scale, clicks on their own scale on the right (they are far fewer).
    var top = niceMax(Math.max.apply(null, rows.map(function (b) { return b.impressions; })));
    var topC = niceMax(Math.max.apply(null, rows.map(function (b) { return b.clicks; })));
    var y = function (v) { return H - v / top * (H - 8); };
    var yc = function (v) { return H - v / topC * (H - 8); };
    var grid = [0.25, 0.5, 0.75, 1].map(function (f) {
      return '<line x1="0" x2="' + W + '" y1="' + y(top * f).toFixed(1) + '" y2="' + y(top * f).toFixed(1) + '" class="g"/>';
    }).join("");
    var bars = rows.map(function (b, i) {
      var h = b.impressions ? Math.max(2, H - y(b.impressions)) : 0;
      return '<rect x="' + (i * (bw + gap)).toFixed(2) + '" y="' + (H - h).toFixed(2) + '" width="' + bw.toFixed(2) + '" height="' + h.toFixed(2) + '" rx="2" class="b"/>';
    }).join("");
    var pts = rows.map(function (b, i) { return (i * (bw + gap) + bw / 2).toFixed(1) + "," + yc(b.clicks).toFixed(1); }).join(" ");
    var dots = n <= 40 ? rows.map(function (b, i) {
      return b.clicks ? '<i style="left:' + ((i * (bw + gap) + bw / 2) / W * 100).toFixed(2) + "%;top:" + (yc(b.clicks) / H * 100).toFixed(2) + '%"></i>' : "";
    }).join("") : "";
    var labels = function (max, fn) {
      return [0, 0.5, 1].map(function (f) {
        var v = max * f;
        return '<span style="top:' + (fn(v) / H * 100).toFixed(2) + '%">' + (v % 1 ? v.toFixed(1) : n0(v)) + "</span>";
      }).join("");
    };
    var hourly = r.granularity === "hour", step = hourly ? 3 : Math.max(1, Math.ceil(n / 7)), ticks = "";
    for (var t = 0; t < n; t += step) ticks += '<span style="left:' + ((t + 0.5) / n * 100).toFixed(2) + '%">' + esc(tick(rows[t].day)) + "</span>";
    host.innerHTML = '<div class="y" title="Impressions">' + labels(top, y) + '</div><div class="plot"><svg viewBox="0 0 ' + W + " " + H + '" preserveAspectRatio="none" role="img" aria-label="Impressions and clicks over time">' +
      grid + '<line x1="0" x2="' + W + '" y1="' + H + '" y2="' + H + '" class="base"/>' + bars +
      '<polyline points="' + pts + '" class="l"/></svg><div class="dots" aria-hidden="true">' + dots + "</div>" +
      '<div class="hover"></div><div class="x">' + ticks + '</div><div class="tip" role="status"></div></div>' +
      '<div class="y yr" title="Clicks">' + labels(topC, yc) + "</div>";
    var plot = host.querySelector(".plot"), tip = host.querySelector(".tip"), hover = host.querySelector(".hover");
    function show(i) {
      var b = rows[i], box = plot.getBoundingClientRect();
      tip.innerHTML = "<b>" + esc(b.to ? longLabel(b.day) + " – " + longLabel(b.to) : longLabel(b.day)) + "</b>" +
        '<span><i class="imp"></i>' + n0(b.impressions) + " impressions</span>" +
        '<span><i class="clk"></i>' + n0(b.clicks) + " clicks" + (b.impressions ? " (" + (b.clicks / b.impressions * 100).toFixed(1) + "%)" : "") + "</span>" +
        (hasIp ? '<span><i class="ipc"></i>' + n0(b.ipCopies) + " IP copies</span>" : "");
      var x = (i + 0.5) / n * box.width;
      tip.style.left = Math.min(Math.max(x, 90), box.width - 90) + "px";
      hover.style.left = (i / n * 100) + "%"; hover.style.width = (100 / n) + "%";
      tip.classList.add("show"); hover.classList.add("show");
    }
    plot.addEventListener("mousemove", function (e) {
      var box = plot.getBoundingClientRect();
      show(Math.min(n - 1, Math.max(0, Math.floor((e.clientX - box.left) / box.width * n))));
    });
    plot.addEventListener("mouseleave", function () { tip.classList.remove("show"); hover.classList.remove("show"); });
  }

  var RANGE_WORDS = { today: "today", "7d": "over the last 7 days", "30d": "over the last 30 days", all: "since your banner started" };

  function loadChart() {
    var key = dash.range, host = $("[data-c-chart]");
    dash.chartAt = Date.now();
    document.querySelectorAll("[data-c-range] button").forEach(function (b) {
      var on = b.getAttribute("data-r") === key;
      b.classList.toggle("on", on); b.setAttribute("aria-pressed", on ? "true" : "false");
    });
    return api.stats(dash.id, dash.token, key).then(function (r) {
      if (key !== dash.range) return;
      var hasIp = !!(dash.data && dash.data.serverIp) || r.totals.ipCopies > 0;
      var t = r.totals;
      $("[data-c-sub]").textContent = "Impressions (bars) and clicks (line) per " + (r.granularity === "hour" ? "hour" : "day") + ", " + RANGE_WORDS[key] + ". Times are UTC.";
      $("[data-c-totals]").innerHTML =
        "<span><b>" + n0(t.impressions) + "</b> impressions</span><span><b>" + n0(t.clicks) + "</b> clicks</span>" +
        "<span><b>" + (t.ctr || 0).toFixed(2) + "%</b> click rate</span>" + (hasIp ? "<span><b>" + n0(t.ipCopies) + "</b> IP copies</span>" : "");
      $("[data-c-ip]").hidden = !hasIp;
      var started = dash.data && dash.data.startsAt;
      if (!started && !t.impressions) {
        host.innerHTML = '<div class="empty">Numbers appear here once your banner is live.</div>';
        return;
      }
      drawChart(host, r, hasIp);
    }, function () {
      if (key === dash.range) host.innerHTML = '<div class="empty">Couldn\'t load the chart. It will try again shortly.</div>';
    });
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
        if (Date.now() - dash.chartAt > 60000 && !document.hidden) loadChart();
      }, 5000);
      loadChart();
    });
    $("[data-c-range]").addEventListener("click", function (e) {
      var b = e.target.closest("button[data-r]");
      if (!b || b.getAttribute("data-r") === dash.range) return;
      dash.range = b.getAttribute("data-r");
      loadChart();
    });
    api.offer().then(function (o) { offer = o; describeUploads(); }, function () { /* images only */ });

    var f = $("[data-edit-form]");
    uploader($("[data-edit-drop]"), $("[data-edit-file]"), $("[data-edit-bar]"), $("[data-edit-drop-title]"), $("[data-edit-drop-text]"),
      function (res, error) {
        if (error) { say($("[data-d-notice]"), "error", error); return; }
        dash.editBanner = res;
        sp.render($("[data-d-preview]"), localBanner(res, f.title.value, f.serverIp.value), { preview: true });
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
        dash.editBanner = null; dash.look = "";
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
