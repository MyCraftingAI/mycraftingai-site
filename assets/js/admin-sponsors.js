/*
 * Admin panel - Sponsors view (banners bought on /advertise, and our own campaigns).
 *
 *   - Lists campaigns by status, with one-click approve / pause / resume / reject /
 *     mark checked / extend, and Remove on every ad.
 *   - "New campaign" adds one of our own ads: free, live at once, optionally with no end
 *     date, rotating fairly with paid sponsors and counting the same numbers.
 *   - "Stats" opens a chart per campaign (hour by hour for Today, else per day).
 *   - "Audience" at the top: unique ad viewers, ad page views, sponsor impressions, clicks
 *     and downloads, with a chart and a summary to copy for advertisers.
 *   - Edits the switches and prices (live settings sponsors_enabled, sponsor_review,
 *     sponsor_video, sponsor_early_slots, sponsor_price_<placement>_<days>).
 *
 * Loaded after admin.js, which provides MCA.adminKit and calls MCA.adminSponsors.load().
 */
(function () {
  "use strict";
  var MCA = window.MCA, esc = MCA.escapeHtml, S = MCA.api.admin.sponsors;
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function kit() { return MCA.adminKit; }
  function money(c) { return "$" + (Number(c || 0) / 100).toFixed(2); }

  var st = { status: "", data: null, open: {}, ranges: {}, draft: null, newOpen: false, audRange: "30d", aud: null };
  var CHIPS = [["", "All"], ["running", "Running now"], ["house", "Our own"], ["pending_review", "In review"],
               ["active", "Active"], ["paused", "Paused"], ["awaiting_payment", "Unpaid"], ["expired", "Expired"],
               ["rejected", "Rejected"], ["refunded", "Refunded"], ["removed", "Removed"]];
  var TAG = { active: "good", pending_review: "warn", paused: "warn", awaiting_payment: "plan", expired: "plan",
              rejected: "bad", refunded: "bad", removed: "bad" };
  var STAT_RANGES = [["today", "Today"], ["7d", "7 days"], ["30d", "30 days"], ["all", "Since start"]];
  var RUN_TIMES = [[0, "No end date"], [7, "7 days"], [14, "14 days"], [30, "30 days"], [60, "60 days"], [90, "90 days"],
                   [180, "180 days"], [365, "365 days"]];
  var IMAGE_SIZES = ["728x90", "1456x180", "300x250", "600x500"];

  function kpi(k, v, s, warn) {
    return '<div class="ad-card ad-kpi' + (warn ? " warn" : "") + '"><div class="k">' + esc(k) + '</div><div class="v">' +
      esc(String(v)) + '</div><div class="s">' + esc(s) + "</div></div>";
  }

  function left(sec) {
    if (!sec) return "";
    var d = Math.floor(sec / 86400), h = Math.floor(sec % 86400 / 3600);
    return d ? d + "d " + h + "h left" : h + "h left";
  }

  function isHouse(c) { return c.source === "house"; }
  /** The server's video rules, sizes as "728x90" strings. */
  function videoRules() {
    var v = (st.data && st.data.offer && st.data.offer.video) || {};
    return { maxMb: v.maxMb || 4, maxSeconds: v.maxSeconds || 30, sizes: (v.sizes || [{ width: 728, height: 90 }, { width: 1456, height: 180 }]).map(function (z) {
      return typeof z === "string" ? z : z.width + "x" + z.height;
    }) };
  }
  function byId(id) { return ((st.data && st.data.campaigns) || []).filter(function (x) { return x.id === id; })[0] || {}; }

  /** The banner as it looks: a picture, or a muted video that plays while the mouse is over it. */
  function mediaHtml(src, type, isVideo, w, h, maxH) {
    var size = (w ? ' width="' + w + '"' : "") + (h ? ' height="' + h + '"' : "");
    var style = ' style="display:block;max-width:100%;height:auto;max-height:' + (maxH || 150) + 'px;border-radius:8px;border:1px solid var(--rim);background:#000"';
    return isVideo
      ? '<video muted loop playsinline preload="metadata" data-sp-hover' + size + style + '><source src="' + esc(src) + '"' +
        (type ? ' type="' + esc(type) + '"' : "") + "></video>"
      : '<img src="' + esc(src) + '" alt=""' + size + style + ' loading="lazy">';
  }

  /* ---------------------------------------------------------------- audience */
  var AUD_RANGES = [["today", "Today"], ["7d", "7 days"], ["30d", "30 days"], ["month", "This month"], ["all", "All time"]];

  function dayText(iso) {
    return iso ? new Date(iso + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : "";
  }

  function audTile(label, value, sub, strong) {
    return '<div class="sp-aud-tile' + (strong ? " strong" : "") + '"><small>' + esc(label) + "</small><b>" + esc(value) + "</b>" +
      (sub ? "<span>" + esc(sub) + "</span>" : "") + "</div>";
  }

  /** The text to paste into an email or media kit (last 30 days, honest numbers only). */
  function audSummary(a) {
    var h = a.headline["30d"], n = kit().num, names = a.placementNames || {};
    var since = a.viewersSince && (Date.now() - new Date(a.viewersSince + "T00:00:00Z")) < 30 * 86400000
      ? " (unique viewers counted since " + dayText(a.viewersSince) + ")" : "";
    var lines = [
      "MyCraftingAI audience, last 30 days" + since + ":",
      "- " + n(h.viewers) + " people saw our ad places, across " + n(h.views) + " page views (about " + n(Math.round(h.avgViews)) + " a day).",
      "- " + (names.download || "Download page") + ": " + n(h.placements.download.views) + " views; " +
        (names.rewarded || "15-second reward screen") + ": " + n(h.placements.rewarded.views) + " views.",
      "- " + n(h.downloads) + " downloads of the app started."
    ];
    if (h.impressions) lines.push("- Sponsor banners: " + n(h.impressions) + " viewable impressions (at least half on screen for a second), " +
      h.ctr.toFixed(2) + "% click rate.");
    lines.push("Our audience: people who build Minecraft mods on Windows. Self-serve banners: https://mycraftingai.com/advertise.html");
    return lines.join("\n");
  }

  function renderAudience(a) {
    var host = $("[data-sp-aud]");
    if (!host) return;
    st.aud = a;
    var t = a.totals, h = a.headline, n = kit().num, one = a.granularity === "hour";
    var perDay = one ? "" : "about " + n(Math.round(t.views / Math.max(1, a.buckets.length))) + " a day";
    var placeRows = ["download", "rewarded"].map(function (p) {
      var x = h["30d"].placements[p], share = h["30d"].views ? Math.round(x.views / h["30d"].views * 100) : 0;
      return '<div class="sp-aud-place"><span>' + esc((a.placementNames || {})[p] || p) + "</span>" +
        '<span class="bar"><i style="width:' + share + '%"></i></span>' +
        "<b>" + n(x.views) + "</b><em>views</em><b>" + n(x.viewers) + "</b><em>viewers</em></div>";
    }).join("");
    var since = a.viewersSince ? "Unique viewers are counted since " + dayText(a.viewersSince) + ", estimated from hashed network addresses (no list of visitors is kept). " : "Unique viewers are counted from the first page view after this update. ";
    host.innerHTML =
      '<div class="ad-inline" style="justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap">' +
      '<div><h3>Audience</h3><p class="ad-sub" style="margin:2px 0 0">People who saw our ad places (download page and 15-second reward screen). Use these numbers when you talk to advertisers.</p></div>' +
      '<div class="ad-inline" style="gap:8px;flex-wrap:wrap"><div class="ad-seg" role="group" aria-label="Audience range">' + AUD_RANGES.map(function (r) {
        return '<button type="button" data-aud-range="' + r[0] + '"' + (r[0] === st.audRange ? ' class="on" aria-pressed="true"' : ' aria-pressed="false"') + ">" + r[1] + "</button>";
      }).join("") + '</div><button type="button" class="btn btn-ghost btn-sm" data-aud-copy>Copy summary for advertisers</button></div></div>' +
      '<div class="sp-aud-tiles">' +
      audTile("Unique ad viewers", n(t.viewers), "today " + n(h.today.viewers) + " · 7 days " + n(h["7d"].viewers) + " · this month " + n(h.month.viewers), true) +
      audTile("Ad page views", n(t.views), perDay || "today, hour by hour") +
      audTile("Sponsor impressions", n(t.impressions), a.liveCampaigns + " campaign" + (a.liveCampaigns === 1 ? "" : "s") + " running now") +
      audTile("Clicks", n(t.clicks), t.ctr.toFixed(2) + "% click rate") +
      audTile("Downloads started", n(t.downloads), "from the download page") +
      "</div>" +
      '<div class="sp-aud-body"><div><div class="ad-muted" style="font-size:12.5px" data-aud-sub></div>' +
      '<div class="ad-chart" data-aud-chart></div>' +
      '<div class="sp-legend"><span><i style="background:#4f63f5"></i>Ad page views</span><span><i style="background:#3dd68c;height:3px"></i>Unique viewers</span></div></div>' +
      '<div class="sp-aud-side"><small>Last 30 days by place</small>' + placeRows +
      '<p class="ad-muted" style="font-size:12px;margin:12px 0 0">' + esc(since) + "Impressions count once a banner is at least half on screen for a second while the visitor is looking.</p></div></div>";
    var rows = kit().bucketDays(a.buckets, ["viewers"]), monthly = rows.length && rows[0].month;
    $("[data-aud-sub]", host).textContent = "Per " + kit().per(a.granularity, monthly) + " (UTC) · " + kit().periodLine(a.period) +
      (monthly ? " · viewers per month are the busiest day's" : "");
    kit().chart($("[data-aud-chart]", host), rows, "views", "viewers", function (d) {
      return "<b>" + d.day + "</b><br>" + n(d.views) + " ad page views · " + n(d.viewers) + (d.month ? " viewers on the busiest day" : " unique viewers") +
        "<br>" + n(d.impressions) + " sponsor impressions · " + n(d.clicks) + " clicks<br>" + n(d.downloads) + " downloads started";
    }, "#4f63f5", "#3dd68c");
  }

  function loadAudience() {
    var key = st.audRange;
    return S.audience(key).then(function (a) { if (key === st.audRange) renderAudience(a); }, function (e) {
      var host = $("[data-sp-aud]");
      if (host) host.innerHTML = '<h3>Audience</h3><p class="ad-sub">' + esc(kit().errText(e)) + "</p>";
    });
  }

  /* ---------------------------------------------------------------- settings */
  function renderSettings(d) {
    var o = d.offer, s = d.settings;
    var rows = o.placements.map(function (p) {
      return "<tr><td>" + esc(p.name) + "</td>" + o.days.map(function (n) {
        return '<td><input class="input" type="number" min="1" max="10000" step="1" style="width:90px;height:36px" data-price="sponsor_price_' +
          p.id + "_" + n + '" value="' + Math.round(o.prices[p.id][String(n)] / 100) + '"></td>';
      }).join("") + "</tr>";
    }).join("");
    var v = videoRules();
    $("[data-sp-settings]").innerHTML =
      '<div class="ad-inline" style="justify-content:space-between;align-items:flex-start;gap:18px">' +
      '<div style="min-width:260px;flex:1"><h3>Sales and review</h3>' +
      (!s.paymentsReady ? '<p class="ad-sub" style="color:#ffd28a">Checkout is off: the server has no Dodo Payments key.</p>'
        : s.productId ? '<p class="ad-sub">Dodo product: <code>' + esc(s.productId) + "</code></p>"
        : '<p class="ad-sub" style="color:#ffd28a">The Dodo product is made on the first checkout. <button class="btn btn-ghost btn-sm" data-sp-product>Create it now</button></p>') +
      '<label class="ad-check" style="margin:8px 0"><input type="checkbox" data-sp-set="sponsors_enabled"' + (s.enabled ? " checked" : "") + "> Sell sponsorships on /advertise</label>" +
      '<label class="ad-check" style="margin:8px 0"><input type="checkbox" data-sp-set="sponsor_review"' + (s.review ? " checked" : "") + "> Review banners before they go live</label>" +
      '<label class="ad-check" style="margin:8px 0"><input type="checkbox" data-sp-set="sponsor_video"' + (s.video ? " checked" : "") + "> Advertisers may upload video banners" +
      ' <span class="ad-muted" style="font-size:12px">(' + esc(v.sizes.join(" / ")) + ", up to " + v.maxSeconds + " s, " + v.maxMb + " MB)</span></label>" +
      '<label style="display:block;margin-top:10px;font-size:13px;color:var(--muted)">Early Access 2x bonus places (' + (o.bonus.slots - o.bonus.left) + " used)<br>" +
      '<input class="input" type="number" min="0" max="1000" style="width:110px;height:36px;margin-top:6px" data-sp-slots value="' + s.earlySlots + '"></label></div>' +
      '<div><h3>Prices (USD, whole dollars)</h3><table class="ad-table" style="min-width:0;margin-top:6px"><thead><tr><th>Placement</th>' +
      o.days.map(function (n) { return "<th>" + n + " days</th>"; }).join("") + "</tr></thead><tbody>" + rows + "</tbody></table></div>" +
      '<div style="align-self:flex-end"><button class="btn btn-primary btn-sm" data-sp-save>Save settings</button></div></div>';
  }

  /* ------------------------------------------------------------ new campaign */
  function renderNew() {
    var host = $("[data-sp-new]");
    if (!host) return;
    host.hidden = !st.newOpen;
    if (!st.newOpen || $("[data-sp-new-form]", host)) return;  // keep what's typed
    var o = (st.data && st.data.offer) || { placements: [] }, v = videoRules();
    host.innerHTML =
      '<div class="ad-card sp-new">' +
      '<div class="ad-inline" style="justify-content:space-between;gap:12px"><h3>New campaign - our own ad</h3>' +
      '<button type="button" class="btn btn-ghost btn-sm" data-sp-new-close>Close</button></div>' +
      '<p class="ad-sub" style="margin:4px 0 16px">Free and live as soon as you publish it. It rotates fairly with paid sponsors in the same place and counts impressions, clicks and IP copies the same way. Nobody is emailed.</p>' +
      '<div class="sp-new-grid"><form class="ad-form" data-sp-new-form novalidate>' +
      '<label class="sp-drop" data-sp-drop><input type="file" hidden data-sp-file accept="image/png,image/jpeg,image/webp,image/gif,video/mp4,video/webm">' +
      '<b data-sp-drop-title>Choose an image or video, or drop it here</b>' +
      '<span data-sp-drop-text>Images: ' + IMAGE_SIZES.join(", ") + " (2 MB). Videos: " + esc(v.sizes.join(" or ")) +
      ", MP4 or WebM, up to " + v.maxSeconds + " s (" + v.maxMb + " MB).</span>" +
      '<span class="bar"><i data-sp-bar></i></span></label>' +
      '<div class="sp-new-two"><label>Where it shows<select name="placement">' + o.placements.map(function (p) {
        return '<option value="' + esc(p.id) + '"' + (p.id === "combo" ? " selected" : "") + ">" + esc(p.name) + "</option>";
      }).join("") + "</select></label>" +
      '<label>Runs for<select name="days">' + RUN_TIMES.map(function (r) { return '<option value="' + r[0] + '">' + r[1] + "</option>"; }).join("") + "</select></label></div>" +
      '<label>Name shown with the banner<input class="input" name="title" maxlength="60" placeholder="e.g. MyCraftingAI Discord"></label>' +
      '<label>Link (https)<input class="input" name="url" type="url" maxlength="500" placeholder="https://"></label>' +
      '<div class="sp-new-two"><label>Minecraft server IP <span class="ad-muted">(optional)</span><input class="input" name="serverIp" maxlength="100" autocomplete="off" spellcheck="false"></label>' +
      '<label>Private note <span class="ad-muted">(admins only)</span><input class="input" name="note" maxlength="300"></label></div>' +
      '<div class="ad-row-actions" style="margin-top:4px"><button type="submit" class="btn btn-primary btn-sm" data-sp-publish>Publish campaign</button>' +
      '<button type="button" class="btn btn-ghost btn-sm" data-sp-new-close>Cancel</button></div></form>' +
      '<div class="sp-new-preview"><small>Preview</small><div data-sp-new-preview><div class="ad-empty" style="padding:26px 10px">Upload a banner to see it here.</div></div></div></div></div>';
    wireDrop(host);
  }

  function setDropText(title, text) {
    var t = $("[data-sp-drop-title]"), x = $("[data-sp-drop-text]");
    if (t) t.textContent = title;
    if (x && text != null) x.textContent = text;
  }

  /** Check a file in the browser (size, length), then upload it. */
  function uploadDraft(file) {
    if (!file) return;
    var v = videoRules();
    var video = /^video\/(mp4|webm)$/.test(file.type), image = /^image\/(png|jpeg|webp|gif)$/.test(file.type);
    if (!video && !image) { kit().toast("Use a PNG, JPG, WebP or GIF image, or an MP4 or WebM video.", true); return; }
    var maxMb = video ? v.maxMb : 2;
    if (file.size > maxMb * 1024 * 1024) { kit().toast("That file is larger than " + maxMb + " MB.", true); return; }
    var url = URL.createObjectURL(file), el = video ? document.createElement("video") : new Image();
    function fail(msg) { URL.revokeObjectURL(url); kit().toast(msg, true); }
    function checked(w, h, seconds) {
      var size = w + "x" + h, sizes = video ? v.sizes : IMAGE_SIZES;
      if (sizes.indexOf(size) < 0) { fail("This " + (video ? "video" : "image") + " is " + size + ". It must be exactly " + sizes.join(", ") + "."); return; }
      if (video && (!isFinite(seconds) || seconds > v.maxSeconds + 0.5)) { fail("Videos can be at most " + v.maxSeconds + " seconds."); return; }
      var zone = $("[data-sp-drop]"), bar = $("[data-sp-bar]");
      zone.classList.add("busy"); bar.style.width = "0";
      setDropText("Uploading " + file.name, "Checking and scanning the file");
      MCA.api.sponsors.upload(file, function (p) { bar.style.width = Math.round(p * 100) + "%"; }).then(function (res) {
        if (st.draft && st.draft.localUrl) URL.revokeObjectURL(st.draft.localUrl);
        res.localUrl = url; res.localType = file.type;
        st.draft = res;
        setDropText(file.name + " (" + size + (video ? ", " + Math.round(seconds) + " s" : "") + ")", "Uploaded. Choose another file to replace it.");
        $("[data-sp-new-preview]").innerHTML = mediaHtml(url, file.type, video, res.width, res.height, 220) +
          '<p class="ad-muted" style="font-size:12px;margin:8px 0 0">' + (res.shape === "wide" ? "Wide banner: shows at the top and bottom of the page." : "Rectangle: shows at the side.") +
          (video ? " Plays silently on a loop for visitors." : "") + "</p>";
        var pv = $("[data-sp-new-preview] video");
        if (pv) { pv.muted = true; pv.play().catch(function () { /* fine: hover plays it */ }); }
      }, function (e) {
        URL.revokeObjectURL(url);
        setDropText("Choose an image or video, or drop it here", null);
        kit().toast(kit().errText(e), true);
      }).then(function () { zone.classList.remove("busy"); });
    }
    if (video) {
      el.preload = "metadata"; el.muted = true;
      el.onloadedmetadata = function () { checked(el.videoWidth, el.videoHeight, el.duration); };
      el.onerror = function () { fail("This browser can't play that video. Export it as MP4 (H.264)."); };
    } else {
      el.onload = function () { checked(el.naturalWidth, el.naturalHeight, 0); };
      el.onerror = function () { fail("That file isn't an image we can read."); };
    }
    el.src = url;
  }

  function wireDrop(host) {
    var zone = $("[data-sp-drop]", host), input = $("[data-sp-file]", host);
    input.addEventListener("change", function () { uploadDraft(input.files[0]); input.value = ""; });
    zone.addEventListener("dragover", function (e) { e.preventDefault(); zone.classList.add("over"); });
    zone.addEventListener("dragleave", function () { zone.classList.remove("over"); });
    zone.addEventListener("drop", function (e) {
      e.preventDefault(); zone.classList.remove("over");
      uploadDraft(e.dataTransfer && e.dataTransfer.files[0]);
    });
    $("[data-sp-new-form]", host).addEventListener("submit", function (e) {
      e.preventDefault();
      publish(e.target);
    });
  }

  function publish(form) {
    if (!st.draft) { kit().toast("Upload the banner first.", true); return; }
    var title = form.title.value.trim(), url = form.url.value.trim();
    if (title.length < 2) { kit().toast("Give the campaign a name (2-60 characters).", true); form.title.focus(); return; }
    if (!/^https:\/\/[^\s/]+\.[^\s]+/i.test(url)) { kit().toast("Enter a full https:// link.", true); form.url.focus(); return; }
    var body = { placement: form.placement.value, days: Number(form.days.value), banner: st.draft.banner, title: title, url: url,
                 serverIp: form.serverIp.value.trim(), note: form.note.value.trim() };
    kit().run($("[data-sp-publish]"), S.create(body), "Campaign is live.").then(function (made) {
      if (!made || !made.id) return;
      closeNew();
      st.open[made.id] = true;
      load(true);
    }, function () { /* run() showed the error */ });
  }

  function closeNew() {
    if (st.draft && st.draft.localUrl) URL.revokeObjectURL(st.draft.localUrl);
    st.draft = null; st.newOpen = false;
    var host = $("[data-sp-new]");
    if (host) { host.innerHTML = ""; host.hidden = true; }
  }

  /* -------------------------------------------------------------- the list */
  function actions(c) {
    var b = [], house = isHouse(c), done = c.status === "removed";
    if (c.status === "pending_review") b.push(["approve", "Approve", "btn-primary"]);
    if (c.status === "active") b.push(["pause", "Pause", "btn-ghost"]);
    if (c.status === "paused") b.push(["resume", "Resume", "btn-primary"]);
    if (c.needsCheck) b.push(["checked", "Mark checked", "btn-ghost"]);
    if (house && !done) b.push(["end_date", c.endless ? "Set end date" : "Change end date", "btn-ghost"]);
    else if (c.expiresAt && ["rejected", "refunded", "removed"].indexOf(c.status) < 0) b.push(["extend", "Extend", "btn-ghost"]);
    if (!house && ["pending_review", "active", "paused"].indexOf(c.status) >= 0) b.push(["reject", "Reject", "btn-danger"]);
    var html = '<button class="btn btn-sm btn-ghost" data-sp-stats-toggle="' + esc(c.id) + '" aria-expanded="' + (st.open[c.id] ? "true" : "false") + '">' +
      (st.open[c.id] ? "Hide stats" : "Stats") + "</button>";
    html += b.map(function (x) {
      return '<button class="btn btn-sm ' + x[2] + '" data-sp-act="' + x[0] + '" data-id="' + esc(c.id) + '">' + x[1] + "</button>";
    }).join("");
    if (!done) html += '<button class="btn btn-sm btn-danger sp-remove" data-sp-act="remove" data-id="' + esc(c.id) + '">Remove</button>';
    return html;
  }

  function card(c) {
    var house = isHouse(c), video = c.media === "video";
    var tags = '<span class="ad-tag ' + (TAG[c.status] || "plan") + '">' + esc(c.statusText) + "</span>" +
      (house ? '<span class="ad-tag info">Our own</span>' : "") +
      (video ? '<span class="ad-tag paid">Video</span>' : "") +
      (c.endless ? '<span class="ad-tag good">No end date</span>' : "") +
      (c.needsCheck ? '<span class="ad-tag warn">Edited - check</span>' : "") +
      (c.bonusDays ? '<span class="ad-tag good">+' + c.bonusDays + "d bonus</span>" : "");
    var line = house
      ? esc(c.placementName) + " · added by " + esc(c.email || "an admin")
      : esc(c.placementName) + " · " + c.baseDays + " days · " + money(c.priceCents) + " · " + esc(c.email);
    var timing = c.endless ? " · runs until you stop it"
      : c.expiresAt ? " · " + (c.status === "expired" ? "ended " : "ends ") + esc(kit().when(c.expiresAt)) + (c.secondsLeft ? " (" + left(c.secondsLeft) + ")" : "")
      : "";
    return '<div class="ad-card sp-card" data-sp-card="' + esc(c.id) + '">' +
      '<div class="ad-inline" style="justify-content:space-between;align-items:flex-start;gap:16px">' +
      '<div style="flex:1;min-width:260px">' +
      '<div class="ad-inline" style="gap:8px;flex-wrap:wrap"><h3 style="margin:0">' + esc(c.title) + "</h3>" + tags + "</div>" +
      '<p class="ad-sub" style="margin:6px 0 10px">' + line + (c.serverIp ? " · IP " + esc(c.serverIp) : "") + "<br>" +
      '<a href="' + esc(c.targetUrl) + '" target="_blank" rel="noopener noreferrer">' + esc(c.targetUrl) + "</a>" + timing +
      (c.note ? "<br>Note: " + esc(c.note) : "") + "</p>" +
      '<p class="ad-sub" style="margin:0">' + kit().num(c.impressions) + " impressions · " + kit().num(c.clicks) + " clicks · " +
      c.ctr.toFixed(2) + "% CTR · " + kit().num(c.ipCopies) + " IP copies" +
      (house ? "" : ' · <a href="' + esc(c.dashboardUrl) + '" target="_blank" rel="noopener">Advertiser dashboard</a>') + "</p>" +
      '<div class="ad-row-actions" style="margin-top:12px">' + actions(c) + "</div></div>" +
      '<a href="' + esc(c.image) + '" target="_blank" rel="noopener" class="sp-thumb" title="Open the ' + (video ? "video" : "image") + '">' +
      mediaHtml(c.image, c.type, video, c.width, c.height, 150) + "</a></div>" +
      (st.open[c.id] ? statsShell(c) : "") + "</div>";
  }

  function statsShell(c) {
    var key = st.ranges[c.id] || "30d";
    return '<div class="sp-stats" data-sp-stats="' + esc(c.id) + '">' +
      '<div class="ad-inline" style="justify-content:space-between;gap:10px;flex-wrap:wrap">' +
      '<div><b data-sp-stats-title>Loading&hellip;</b><div class="ad-muted" style="font-size:12.5px" data-sp-stats-sub></div></div>' +
      '<div class="ad-seg" role="group" aria-label="Stats range">' + STAT_RANGES.map(function (r) {
        return '<button type="button" data-sp-range="' + r[0] + '" data-id="' + esc(c.id) + '"' + (r[0] === key ? ' class="on" aria-pressed="true"' : ' aria-pressed="false"') + ">" + r[1] + "</button>";
      }).join("") + "</div></div>" +
      '<div class="ad-chart" data-sp-chart></div>' +
      '<div class="sp-legend"><span><i style="background:#4f63f5"></i>Impressions</span><span><i style="background:#3dd68c;height:3px"></i>Clicks</span></div></div>';
  }

  function loadStats(id) {
    var box = $('[data-sp-stats="' + id + '"]');
    if (!box) return;
    var key = st.ranges[id] || "30d";
    S.stats(id, key).then(function (r) {
      box = $('[data-sp-stats="' + id + '"]');
      if (!box || (st.ranges[id] || "30d") !== key) return;
      var rows = kit().bucketDays(r.buckets), monthly = rows.length && rows[0].month, t = r.totals;
      $("[data-sp-stats-title]", box).textContent = kit().num(t.impressions) + " impressions · " + kit().num(t.clicks) + " clicks · " +
        t.ctr.toFixed(2) + "% CTR · " + kit().num(t.ipCopies) + " IP copies";
      $("[data-sp-stats-sub]", box).textContent = "Per " + kit().per(r.granularity, monthly) + " (UTC) · " + kit().periodLine(r.period);
      kit().chart($("[data-sp-chart]", box), rows, "impressions", "clicks", function (d) {
        return "<b>" + d.day + "</b><br>" + kit().num(d.impressions) + " impressions · " + kit().num(d.clicks) + " clicks" +
          (d.impressions ? " (" + (d.clicks / d.impressions * 100).toFixed(1) + "%)" : "") + "<br>" + kit().num(d.ipCopies) + " IP copies";
      }, "#4f63f5", "#3dd68c");
    }, function (e) {
      box = $('[data-sp-stats="' + id + '"]');
      if (box) $("[data-sp-stats-title]", box).textContent = kit().errText(e);
    });
  }

  function renderList(d) {
    var list = d.campaigns;
    if (!list.length) {
      $("[data-sp-list]").innerHTML = '<div class="ad-card ad-empty">' +
        (st.status === "house" ? 'No campaigns of our own yet. Use "New campaign" to add one.' : "No sponsorships here yet.") + "</div>";
      return;
    }
    $("[data-sp-list]").innerHTML = list.map(card).join("");
    list.forEach(function (c) {
      if (st.open[c.id]) loadStats(c.id);
      $$('[data-sp-card="' + c.id + '"] video').forEach(function (v) { v.muted = true; });
    });
  }

  function render(d) {
    st.data = d;
    var n = d.counts || {}, g = d.groups || {};
    var review = (n.pending_review || 0), flagged = d.campaigns.filter(function (c) { return c.needsCheck; }).length;
    var badge = $("[data-sp-badge]");
    if (badge) { badge.hidden = !(review + flagged); badge.textContent = String(review + flagged); }
    $("[data-sp-kpis]").innerHTML = [
      kpi("Running now", kit().num(g.running || 0), (n.paused || 0) + " paused"),
      kpi("Needs you", kit().num(review + flagged), review + " in review, " + flagged + " edited", review + flagged > 0),
      kpi("Sponsor revenue", money(d.revenueCents), "paid, not refunded"),
      kpi("Our own ads", kit().num(g.house || 0), "free, rotate with sponsors")
    ].join("");
    var total = Object.keys(n).reduce(function (a, k) { return a + n[k]; }, 0);
    $("[data-sp-chips]").innerHTML = CHIPS.map(function (c) {
      var count = !c[0] ? total : c[0] === "running" || c[0] === "house" ? (g[c[0]] || 0) : (n[c[0]] || 0);
      if (c[0] && !count && st.status !== c[0] && ["running", "house", "pending_review", "active"].indexOf(c[0]) < 0) return "";
      return '<button class="ad-chip' + (st.status === c[0] ? " on" : "") + '" data-sp-chip="' + c[0] + '">' + c[1] + " (" + count + ")</button>";
    }).join("");
    if (!document.activeElement || !$("[data-sp-settings]").contains(document.activeElement)) renderSettings(d);
    renderNew();
    renderList(d);
  }

  function load(quiet) {
    loadAudience();
    return S.list(st.status).then(render, function (e) { if (!quiet) kit().toast((e && e.message) || "Couldn't load sponsors.", true); });
  }

  /* ----------------------------------------------------------------- events */
  function removeAd(c, go) {
    var paid = !isHouse(c) && !!c.paymentId;
    kit().ask(paid ? {
      title: "Remove " + c.title + "?",
      text: "The banner stops showing at once and can't be turned back on. It stays in the list as Removed so the payment record is kept, and the advertiser sees your note on their dashboard. Refund the payment in Dodo if it should be refunded.",
      fields: [{ name: "note", label: "Reason (shown to the advertiser)", type: "textarea" }],
      ok: "Remove", danger: true
    } : {
      title: "Delete " + c.title + "?",
      text: (isHouse(c) ? "This ad of ours stops showing at once" : "This unpaid campaign") +
        " and is deleted with its banner file and its numbers. This can't be undone.",
      ok: "Delete", danger: true
    }).then(function (v) { if (v) go(v.note || "", paid ? "Removed. The record is kept." : "Deleted."); });
  }

  document.addEventListener("click", function (e) {
    var ar = e.target.closest("[data-aud-range]");
    if (ar) {
      st.audRange = ar.getAttribute("data-aud-range");
      $$("[data-aud-range]").forEach(function (b) { var on = b === ar; b.classList.toggle("on", on); b.setAttribute("aria-pressed", on ? "true" : "false"); });
      loadAudience();
      return;
    }
    var cp = e.target.closest("[data-aud-copy]");
    if (cp && st.aud) {
      var text = audSummary(st.aud);
      (navigator.clipboard && window.isSecureContext ? navigator.clipboard.writeText(text) : Promise.reject()).then(function () {
        kit().toast("Summary copied. Paste it into your email or media kit.");
      }, function () {
        kit().ask({ title: "Summary for advertisers", fields: [{ name: "text", label: "Copy this text", type: "textarea", value: text }], ok: "Done" });
      });
      return;
    }
    var chip = e.target.closest("[data-sp-chip]");
    if (chip) { st.status = chip.getAttribute("data-sp-chip"); load(); return; }
    if (e.target.closest("[data-sp-refresh]")) { load(); return; }
    if (e.target.closest("[data-sp-new-open]")) {
      st.newOpen = true; renderNew();
      var host = $("[data-sp-new]"); if (host) host.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    if (e.target.closest("[data-sp-new-close]")) { closeNew(); return; }
    var toggle = e.target.closest("[data-sp-stats-toggle]");
    if (toggle) {
      var tid = toggle.getAttribute("data-sp-stats-toggle");
      st.open[tid] = !st.open[tid];
      var cardEl = toggle.closest("[data-sp-card]"), c0 = byId(tid);
      if (cardEl && c0.id) { cardEl.outerHTML = card(c0); if (st.open[tid]) loadStats(tid); }
      return;
    }
    var range = e.target.closest("[data-sp-range]");
    if (range) {
      var rid = range.getAttribute("data-id");
      st.ranges[rid] = range.getAttribute("data-sp-range");
      $$('[data-sp-range][data-id="' + rid + '"]').forEach(function (b) {
        var on = b === range; b.classList.toggle("on", on); b.setAttribute("aria-pressed", on ? "true" : "false");
      });
      loadStats(rid);
      return;
    }
    var save = e.target.closest("[data-sp-save]");
    if (save) {
      var changes = {};
      $$("[data-sp-set]").forEach(function (el) { changes[el.getAttribute("data-sp-set")] = el.checked; });
      changes.sponsor_early_slots = Number($("[data-sp-slots]").value || 0);
      $$("[data-price]").forEach(function (el) { changes[el.getAttribute("data-price")] = Number(el.value || 0); });
      document.activeElement && document.activeElement.blur();
      kit().run(save, S.settings(changes), "Sponsor settings saved.").then(function () { load(true); });
      return;
    }
    var mk = e.target.closest("[data-sp-product]");
    if (mk) { kit().run(mk, S.product(), "Dodo product ready.").then(function () { load(true); }); return; }
    var act = e.target.closest("[data-sp-act]");
    if (!act) return;
    var action = act.getAttribute("data-sp-act"), id = act.getAttribute("data-id");
    var c = byId(id);
    var go = function (note, done) {
      kit().run(act, S.action(id, action, note), done || "Done.").then(function (res) {
        if (res && res.deleted) delete st.open[id];
        load(true);
      });
    };
    if (action === "remove") {
      removeAd(c, go);
    } else if (action === "reject" || action === "pause") {
      kit().ask({
        title: (action === "reject" ? "Reject " : "Pause ") + c.title + "?",
        text: action === "reject"
          ? "The banner stops at once and the advertiser gets an email with your reason. Refund the payment in Dodo if it never ran."
          : isHouse(c) ? "The banner stops showing until you resume it." : "The banner stops showing; the advertiser sees the note on their dashboard. Time keeps running.",
        fields: isHouse(c) ? [] : [{ name: "note", label: "Reason (shown to the advertiser)", type: "textarea" }],
        ok: action === "reject" ? "Reject" : "Pause", danger: action === "reject"
      }).then(function (v) { if (v) go(v.note || ""); });
    } else if (action === "extend") {
      kit().ask({ title: "Extend " + c.title, fields: [{ name: "days", label: "Extra days", type: "number", value: 7 }], ok: "Extend" })
        .then(function (v) { if (v) go(String(v.days)); });
    } else if (action === "end_date") {
      kit().ask({
        title: "End date for " + c.title,
        text: c.endless ? "It runs until you stop it. Pick how long it should run from now." :
          "It ends " + kit().when(c.expiresAt) + ". Pick a new run time from now, or no end date.",
        fields: [{ name: "days", label: "Runs for", type: "select", value: c.endless ? "30" : "0",
                   options: RUN_TIMES.map(function (r) { return [String(r[0]), r[0] ? r[1] + " from now" : r[1]]; }) }],
        ok: "Save"
      }).then(function (v) { if (v) go(String(v.days), v.days === "0" ? "Runs with no end date." : "End date saved."); });
    } else go("");
  });

  // Videos in the list play while the mouse is over them.
  document.addEventListener("mouseover", function (e) {
    var v = e.target.closest && e.target.closest("video[data-sp-hover]");
    if (v && v.paused) { v.muted = true; v.play().catch(function () { /* not ready */ }); }
  });
  document.addEventListener("mouseout", function (e) {
    var v = e.target.closest && e.target.closest("video[data-sp-hover]");
    if (v && !v.closest("[data-sp-new-preview]") && (!e.relatedTarget || !v.contains(e.relatedTarget))) v.pause();
  });

  MCA.adminSponsors = { load: load };
})();
