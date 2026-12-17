/*
 * Admin panel - "Discord & creators" view, and the "Discord & YouTube" tab of the user panel.
 *
 * The 24/7 bot's status, creator reward requests (approve, ask for proof, reject, take back,
 * delete, message the member, re-check views), registered videos (re-check, test views,
 * remove), verified YouTube channels and linked Discord members (tier roles, boosters).
 * Decisions use the same rules as the buttons in Discord; the bot then updates the review
 * card and tells the member in their ticket.
 * Loaded after admin.js, which provides MCA.adminKit and calls MCA.adminDiscord.load().
 */
(function () {
  "use strict";
  var MCA = window.MCA, esc = MCA.escapeHtml, D = MCA.api.admin.discord;
  function $(s, r) { return (r || document).querySelector(s); }
  function kit() { return MCA.adminKit; }

  var TIER = { diamond: ["💎 Diamond", "info"], gold: ["🥇 Gold", "warn"], bronze: ["🥉 Bronze", "plan"], "": ["No tier", ""] };
  var STATUS = {
    pending: ["Waiting", "warn"], proof: ["Proof asked", "info"], approved: ["Approved", "good"],
    rejected: ["Rejected", "bad"], revoked: ["Taken back", ""], deleted: ["Deleted", ""]
  };
  var st = {
    tab: "claims", guild: null, open: {},
    claims: { status: "open", q: "", page: 1, rows: [] }, videos: { q: "", page: 1 },
    links: { tier: "", q: "", page: 1 }, channels: { q: "", page: 1 }
  };
  var typing = null, last = null;

  /* ------------------------------------------------------------ small helpers */
  function body() { return $("[data-dc-body]"); }
  function num(v) { return kit().num(v || 0); }
  function tag(text, cls) { return '<span class="ad-tag ' + (cls || "") + '">' + esc(text) + "</span>"; }
  function since(v) { return v ? '<span title="' + esc(kit().when(v)) + '">' + esc(kit().since(v)) + "</span>" : "-"; }
  function mmss(s) { s = s || 0; return Math.floor(s / 60) + ":" + ("0" + (s % 60)).slice(-2); }
  function thumb(id) { return '<img class="dc-thumb" loading="lazy" alt="" src="https://i.ytimg.com/vi/' + esc(id) + '/mqdefault.jpg">'; }
  function ticketUrl(id) { return st.guild && id ? "https://discord.com/channels/" + st.guild + "/" + id : ""; }
  function ext(url, html) { return '<a href="' + esc(url) + '" target="_blank" rel="noopener">' + html + " &#8599;</a>"; }
  function userCell(u, discordId) {
    if (!u || !u.id) return '<span class="ad-muted">(deleted account)</span>';
    return '<a href="#" data-dc-user="' + esc(u.id) + '"><b>' + esc(u.username) + "</b></a>" + (u.plan ? " " + tag(u.plan, "plan") : "") +
      '<div class="ad-muted">' + esc(u.email) + "</div>" +
      (discordId ? '<div class="ad-muted">Discord ' + ext("https://discord.com/users/" + discordId, esc(discordId)) + "</div>" : "");
  }
  function kpi(k, v, s, warn) {
    return '<div class="ad-card ad-kpi' + (warn ? " warn" : "") + '"><div class="k">' + esc(k) + '</div><div class="v">' + esc(String(v)) +
      '</div><div class="s">' + s + "</div></div>";
  }
  function pager(s, more, key) {
    if (s.page <= 1 && !more) return "";
    return '<div class="ad-pager"><button class="btn btn-ghost btn-sm" data-dc-page="' + key + ':-1"' + (s.page <= 1 ? " disabled" : "") + ">Previous</button>" +
      "<span>Page " + s.page + '</span><span class="ad-grow"></span><button class="btn btn-ghost btn-sm" data-dc-page="' + key + ':1"' + (more ? "" : " disabled") + ">Next</button></div>";
  }
  function search(key, value, placeholder) {
    return '<input class="input dc-search" type="search" data-dc-search="' + key + '" value="' + esc(value) + '" placeholder="' + esc(placeholder) + '">';
  }
  function chips(key, current, list) {
    return '<div class="ad-chips dc-chips">' + list.map(function (o) {
      return '<button class="ad-chip' + (current === o[0] ? " on" : "") + '" data-dc-chip="' + key + ":" + o[0] + '">' + esc(o[1]) +
        (o[2] ? ' <span class="dc-n">' + o[2] + "</span>" : "") + "</button>";
    }).join("") + "</div>";
  }
  function menu(items) {
    var html = items.filter(Boolean).join("");
    return html ? '<details class="dc-menu"><summary class="btn btn-sm btn-ghost" title="More actions">More ▾</summary><div class="dc-menu-list">' + html + "</div></details>" : "";
  }
  function item(label, attrs, danger) { return '<button type="button"' + (danger ? ' class="danger"' : "") + " " + attrs + ">" + esc(label) + "</button>"; }
  function linkItem(label, url) { return url ? '<a href="' + esc(url) + '" target="_blank" rel="noopener">' + esc(label) + " &#8599;</a>" : ""; }
  function quiet(p) { return p.catch(function (e) { if (!kit().quiet()) kit().toast(kit().errText(e), true); }); }

  /* ------------------------------------------------------------ overview */
  function overview() {
    return D.overview().then(function (o) {
      last = o; st.guild = o.guildId || null;
      var bot = o.bot || {}, setup = [];
      if (!o.discordReady) setup.push("Discord keys are not set on the server (run <code>set-discord.ps1</code>).");
      if (!o.youtubeReady) setup.push("The YouTube key is not set, so channel and video checks are off (run <code>set-youtube.ps1</code>).");
      $("[data-dc-status]").innerHTML =
        '<div class="dc-status"><span class="dc-dot ' + (bot.online ? "on" : "off") + '"></span>' +
          '<div class="ad-grow"><div><b>MyCraftingAI Helper</b> ' + tag(bot.online ? "Online" : "Offline", bot.online ? "good" : "bad") +
            " " + tag("YouTube checks " + (o.youtubeReady ? "on" : "off"), o.youtubeReady ? "good" : "warn") + "</div>" +
            '<div class="ad-muted dc-small">' + (bot.seenAt ? "Last heartbeat " + esc(kit().since(bot.seenAt)) +
              (bot.members != null ? " · " + num(bot.members) + " members in the server" : "") : "The bot hasn't reported yet.") + "</div>" +
            (setup.length ? '<div class="dc-warn">' + setup.join("<br>") + "</div>" : "") + "</div>" +
          '<div class="ad-row-actions">' +
            (o.guildId ? '<a class="btn btn-ghost btn-sm" href="https://discord.com/channels/' + esc(o.guildId) + '" target="_blank" rel="noopener">Open Discord &#8599;</a>' : "") +
            (o.inviteUrl ? '<button class="btn btn-ghost btn-sm" data-dc-copy="' + esc(o.inviteUrl) + '">Copy invite</button>' : "") +
            '<button class="btn btn-ghost btn-sm" data-dc-refresh>Refresh</button>' +
          "</div></div>";
      var c = o.claims || {}, open = (c.pending || 0) + (c.proof || 0), t = o.tiers || {}, m = o.last30 || {};
      $("[data-dc-kpis]").innerHTML = [
        kpi("Waiting for you", open, open ? (c.proof || 0) + " waiting for proof · oldest " + esc(kit().since(o.oldestWaiting)) : "All caught up", open > 0),
        kpi("Approved", num(c.approved), num(m.approved) + " in 30 days · " + num(c.rejected) + " rejected · " + num(c.revoked) + " taken back"),
        kpi("Creator Coins given", num(o.creatorCoins), num(m.coins) + " in 30 days · " + num(o.plansGiven) + " plans"),
        kpi("YouTube creators", num(o.channels), num(o.videos) + (o.videos === 1 ? " video" : " videos") + " registered"),
        kpi("Linked members", num(o.links), num(o.inServer) + " in server · 💎 " + (t.diamond || 0) + " · 🥇 " + (t.gold || 0) + " · 🥉 " + (t.bronze || 0)),
        kpi("Boosters", num(o.boosters), num(o.boosterCoins) + " Coins given · " + num(o.boosterCoinsEach) + " each 30 days")
      ].join("");
      var badge = $("[data-dc-badge]");
      if (badge) { badge.textContent = open > 99 ? "99+" : String(open); badge.hidden = !open; }
      var r = o.rules || {}, pv = r.planViews || {}, top = (o.topCreators || []).slice(0, 5);
      $("[data-dc-side]").innerHTML =
        '<div class="ad-card"><h3>Top creators</h3>' + (top.length ? '<div class="ad-rows">' + top.map(function (x, i) {
          return '<div class="r"><span><b>' + (i + 1) + '.</b> <a href="#" data-dc-user="' + esc(x.userId) + '">' + esc(x.channel || x.username) + "</a>" +
            ' <span class="ad-muted">' + esc(x.username) + "</span></span><span>" + num(x.viewsRewarded) + ' <span class="ad-muted">views rewarded · ' +
            x.videos + (x.videos === 1 ? " video" : " videos") + "</span></span></div>";
        }).join("") + "</div>" : '<p class="ad-muted dc-small">No creators yet.</p>') + "</div>" +
        '<div class="ad-card"><h3>Reward rules</h3><div class="ad-rows">' +
          '<div class="r"><span>🪙 Coins</span><b>' + (r.coinsPerStep || 200) + " per " + num(r.viewsPerStep || 5000) + " new views</b></div>" +
          '<div class="r"><span>⭐ Builder · Pro · Studio</span><b>' + num(pv.builder) + " · " + num(pv.pro) + " · " + num(pv.studio) + " views</b></div>" +
          '<div class="r"><span>Plan length · shortest video</span><b>' + (r.planDays || 30) + " days · " + (r.minSeconds || 30) + " s</b></div>" +
        '</div><p class="ad-muted dc-small">A plan the member already has (or a lower one) is not offered. Members who pay for a lower plan get the reward plan\'s monthly Coins instead.</p></div>';
      var counts = { claims: open, videos: o.videos, channels: o.channels, links: o.links };
      Object.keys(counts).forEach(function (k) {
        var el = $('[data-dc-tab="' + k + '"] .dc-n');
        if (el) { el.textContent = counts[k] > 999 ? "999+" : String(counts[k] || 0); el.hidden = !counts[k]; }
      });
    });
  }

  /* ------------------------------------------------------------ reward requests */
  function claims() {
    var s = st.claims, c = (last && last.claims) || {};
    return D.claims(s.status, s.q, s.page).then(function (d) {
      s.rows = d.claims;
      var head = '<div class="dc-toolbar">' +
        chips("claims", s.status, [["open", "Waiting", (c.pending || 0) + (c.proof || 0)], ["proof", "Proof asked", c.proof], ["approved", "Approved", c.approved],
          ["rejected", "Rejected", c.rejected], ["revoked", "Taken back", c.revoked], ["all", "All"]]) +
        '<span class="ad-grow"></span>' + search("claims", s.q, "Member, email, video or title") +
        '<button class="btn btn-ghost btn-sm" data-dc-csv' + (d.claims.length ? "" : " disabled") + ">Export CSV</button></div>";
      if (!d.claims.length) {
        body().innerHTML = head + '<div class="ad-card ad-empty">' + (s.status === "open" ? "✅ No requests waiting. New ones show up here and in #creator-review." : "Nothing here.") + "</div>";
        return;
      }
      body().innerHTML = head + '<div class="ad-tablewrap"><table class="ad-table dc-table"><thead><tr><th>Video</th><th>Member</th><th>Asks for</th><th>Views</th>' +
        '<th>Status</th><th class="dc-right">Actions</th></tr></thead><tbody>' + d.claims.map(claimRow).join("") + "</tbody></table></div>" + pager(s, d.hasMore, "claims");
    });
  }

  function claimRow(c) {
    var v = c.video, open = c.status === "pending" || c.status === "proof", s8 = STATUS[c.status] || [c.status, ""];
    function b(act, label, cls) { return '<button class="btn btn-sm ' + (cls || "") + '" data-dc-claim="' + esc(c.id) + '" data-act="' + act + '">' + label + "</button>"; }
    var actions = open ? b("approve", "Approve", "btn-primary") + b("proof", "Ask proof") + b("reject", "Reject", "btn-danger")
      : c.status === "approved" ? b("revoke", "Take back") : "";
    var more = menu([
      item(st.open[c.id] ? "Hide details" : "Show details", 'data-dc-open="' + esc(c.id) + '"'),
      c.ticketId ? item("Message the member…", 'data-dc-claim="' + esc(c.id) + '" data-act="message"') : "",
      open ? item("Re-check views on YouTube", 'data-dc-claim="' + esc(c.id) + '" data-act="recheck"') : "",
      linkItem("Open the ticket in Discord", ticketUrl(c.ticketId)),
      linkItem("Open the video on YouTube", v.url),
      c.user && c.user.id ? item("Open the member", 'data-dc-user="' + esc(c.user.id) + '"') : "",
      item("Copy request ID", 'data-dc-copy="' + esc(c.id) + '"'),
      c.status !== "approved" ? item(open ? "Delete (cancel) request…" : "Delete request…", 'data-dc-claim="' + esc(c.id) + '" data-act="delete"', true) : ""
    ]);
    var row = '<tr class="' + (open ? "dc-open" : "") + '">' +
      '<td><div class="dc-video">' + thumb(v.id) + '<div class="dc-vtext"><a href="' + esc(v.url) + '" target="_blank" rel="noopener" class="dc-title">' + esc(v.title || v.id) + "</a>" +
        '<div class="ad-muted">' + (c.channel ? esc(c.channel) + " · " : "") + mmss(v.seconds) + " · sent " + since(c.createdAt) + "</div></div></div></td>" +
      "<td>" + userCell(c.user, c.discordId) + "</td>" +
      "<td><b>" + esc(c.asks) + "</b>" + (c.granted ? '<div class="ad-muted dc-granted">' + esc(c.granted) + "</div>" : "") + "</td>" +
      '<td class="dc-views"><b>' + num(v.newViews) + '</b> <span class="ad-muted">new</span><div class="ad-muted">' + num(v.views) + " total · " + num(v.viewsRewarded) + " rewarded</div>" +
        (v.checkedAt ? '<div class="ad-muted">checked ' + since(v.checkedAt) + "</div>" : "") + "</td>" +
      "<td>" + tag(s8[0], s8[1]) + (c.decidedBy ? '<div class="ad-muted">by ' + esc(c.decidedBy) + " " + esc(kit().since(c.decidedAt)) + "</div>" : "") +
        (c.note ? '<div class="dc-note">&ldquo;' + esc(c.note) + "&rdquo;</div>" : "") + "</td>" +
      '<td><div class="ad-row-actions dc-actions">' + actions + more + "</div></td></tr>";
    if (st.open[c.id]) row += '<tr class="dc-detail"><td colspan="6">' + detail(c) + "</td></tr>";
    return row;
  }

  function detail(c) {
    var v = c.video, ticket = ticketUrl(c.ticketId);
    function r(k, val) { return '<div class="r"><span>' + esc(k) + "</span><span>" + val + "</span></div>"; }
    return '<div class="dc-detail-grid"><div class="ad-rows">' +
      r("Request ID", '<span class="ad-mono">' + esc(c.id) + "</span>") +
      r("Sent", esc(kit().when(c.createdAt))) +
      r("Decided", c.decidedAt ? esc(kit().when(c.decidedAt)) + (c.decidedBy ? " by " + esc(c.decidedBy) : "") : "not yet") +
      r("Reward", "<b>" + esc(c.asks) + "</b> · uses " + num(c.viewsUsed) + " views (" + num(c.viewsAtClaim) + " new when sent)") +
      r("Given", esc(c.granted || "-")) + r("Note", esc(c.note || "-")) + "</div>" +
      '<div class="ad-rows">' +
      r("Video", ext(v.url, esc(v.id))) + r("Length", mmss(v.seconds)) +
      r("Views now", num(v.views) + " total · " + num(v.viewsRewarded) + " rewarded · <b>" + num(v.newViews) + " new</b>") +
      r("Last YouTube check", v.checkedAt ? esc(kit().when(v.checkedAt)) : "-") +
      r("Discord", c.discordId ? ext("https://discord.com/users/" + c.discordId, esc(c.discordId)) : "-") +
      r("Ticket", ticket ? ext(ticket, "open in Discord") : "closed or none") + "</div></div>";
  }

  var ACT = {
    approve: { title: "Approve this request?", ok: "Approve and give it", done: "Approved.",
      text: "The views are checked again on YouTube first. Then the reward is given and the member is told in their Discord ticket." },
    proof: { title: "Ask for proof?", ok: "Ask for proof", done: "Proof requested.",
      text: "The request stays open. The member sees your message in their Discord ticket.",
      fields: [{ name: "note", label: "Message to the member", type: "textarea", placeholder: "e.g. Please post a YouTube Studio screenshot of Analytics > Reach > Traffic source." }] },
    reject: { title: "Reject this request?", ok: "Reject", danger: true, done: "Rejected.",
      text: "Nothing is given. The member sees your reason in their Discord ticket.",
      fields: [{ name: "note", label: "Reason", type: "textarea", placeholder: "e.g. The views look bought." }] },
    revoke: { title: "Take back this reward?", ok: "Take it back", danger: true, done: "Reward taken back.",
      text: "Coins still left from this reward are removed and a creator plan ends now (Coins already spent can't come back). Its views count as new again. The member is told in their ticket.",
      fields: [{ name: "note", label: "Reason (the member sees it)", type: "textarea", placeholder: "e.g. The views were bought." }] },
    "delete": { title: "Delete this request?", ok: "Delete", danger: true, done: "Request deleted.",
      text: "It is removed from this list and its card in #creator-review is marked as deleted. Nothing is given or taken back; views it held count as new again." },
    message: { title: "Message the member", ok: "Post in the ticket", done: "Posted in the member's ticket.",
      text: "The bot posts this in the member's private Discord ticket, as a message from the MyCraftingAI team.",
      fields: [{ name: "note", label: "Message", type: "textarea", placeholder: "e.g. Thanks! We'll look at it tomorrow." }] },
    recheck: { title: "Re-check the views on YouTube?", ok: "Re-check", done: "Views updated.",
      text: "Reads the video's current views from YouTube. Nothing is given." }
  };
  function decide(btn) {
    var id = btn.dataset.dcClaim, act = btn.dataset.act, o = ACT[act];
    closeMenus();
    kit().ask(o).then(function (v) {
      if (!v) return;
      if (act === "message" && !(v.note || "").trim()) { kit().toast("Write a message first.", true); return; }
      kit().run(btn, D.decide(id, act, v.note || "", !!v.back), o.done).then(function (r) {
        if (r && r.granted && act === "approve") kit().toast("Given: " + r.granted);
        if (r && act === "recheck") kit().toast(num(r.views) + " views · " + num(r.newViews) + " new");
        load();
      });
    });
  }

  function csv() {
    var rows = [["id", "status", "asks", "granted", "member", "email", "discord", "video", "title", "views", "rewarded", "new", "sent", "decided", "by", "note"]]
      .concat(st.claims.rows.map(function (c) {
        return [c.id, c.status, c.asks, c.granted, c.user.username, c.user.email, c.discordId, c.video.id, c.video.title, c.video.views,
          c.video.viewsRewarded, c.video.newViews, c.createdAt, c.decidedAt || "", c.decidedBy || "", c.note];
      }));
    var text = rows.map(function (r) {
      return r.map(function (x) { x = x == null ? "" : String(x); return /[",\n]/.test(x) ? '"' + x.replace(/"/g, '""') + '"' : x; }).join(",");
    }).join("\n");
    kit().downloadBlob(new Blob([text], { type: "text/csv" }), "creator-requests-" + st.claims.status + ".csv");
  }

  /* ------------------------------------------------------------ videos */
  function videos() {
    var s = st.videos;
    return D.videos(s.q, s.page).then(function (d) {
      var head = '<div class="dc-toolbar"><span class="ad-muted dc-small">Every video members sent. Views are read from YouTube when the member sends it again, when you re-check, and before every approval.</span>' +
        '<span class="ad-grow"></span>' + search("videos", s.q, "Member, email, video or title") + "</div>";
      if (!d.videos.length) { body().innerHTML = head + '<div class="ad-card ad-empty">No videos yet.</div>'; return; }
      body().innerHTML = head + '<div class="ad-tablewrap"><table class="ad-table dc-table"><thead><tr><th>Video</th><th>Member</th><th>Views</th><th>Requests</th>' +
        '<th class="dc-right">Actions</th></tr></thead><tbody>' + d.videos.map(function (v) {
          var req = Object.keys(v.requests || {}).map(function (k) { var x = STATUS[k] || [k, ""]; return tag(v.requests[k] + " " + x[0].toLowerCase(), x[1]); }).join("") ||
            '<span class="ad-muted">none</span>';
          return '<tr><td><div class="dc-video">' + thumb(v.id) + '<div class="dc-vtext"><a href="' + esc(v.url) + '" target="_blank" rel="noopener" class="dc-title">' + esc(v.title || v.id) + "</a>" +
              '<div class="ad-muted">' + mmss(v.seconds) + " · checked " + since(v.checkedAt) + "</div>" +
              (v.testViews != null ? "<div>" + tag("TEST: " + num(v.testViews) + " total views", "warn") + "</div>" : "") + "</div></div></td>" +
            "<td>" + userCell(v.user) + "</td>" +
            '<td class="dc-views"><b>' + num(v.newViews) + '</b> <span class="ad-muted">new</span><div class="ad-muted">' + num(v.views) + " total · " + num(v.viewsRewarded) + " rewarded</div></td>" +
            "<td>" + req + "</td>" +
            '<td><div class="ad-row-actions dc-actions"><button class="btn btn-sm" data-dc-video="' + esc(v.id) + '" data-act="recheck">Re-check</button>' +
              menu([
                v.testViews != null ? item("End the test views", 'data-dc-video="' + esc(v.id) + '" data-act="untest"')
                  : item("Add test views…", 'data-dc-video="' + esc(v.id) + '" data-act="test"'),
                item("Recount rewarded views", 'data-dc-video="' + esc(v.id) + '" data-act="recount"'),
                item("Set rewarded views…", 'data-dc-video="' + esc(v.id) + '" data-act="setrewarded" data-now="' + v.viewsRewarded + '"'),
                linkItem("Open on YouTube", v.url),
                v.user && v.user.id ? item("Open the member", 'data-dc-user="' + esc(v.user.id) + '"') : "",
                item("Copy video ID", 'data-dc-copy="' + esc(v.id) + '"'),
                item("Remove the video…", 'data-dc-video="' + esc(v.id) + '" data-act="forget"', true)
              ]) + "</div></td></tr>";
        }).join("") + "</tbody></table></div>" + pager(s, d.hasMore, "videos");
    });
  }
  var VIDEO_ACT = {
    test: { title: "Add test views", ok: "Start the test",
      text: "For testing only: the video gets this many NEW views on top of the views already rewarded, until the time runs out. The member sees them when they send the video again. Rewards you approve during a test are real.",
      fields: [{ name: "views", label: "New views to add", type: "number", value: 100000 }, { name: "hours", label: "For how many hours (max 24)", type: "number", value: 2 }] },
    untest: { title: "End the test?", ok: "End it", text: "The real YouTube views are used again right away." },
    recount: { title: "Recount rewarded views?", ok: "Recount",
      text: "Sets the video's rewarded views to the views used by its approved requests. Views of taken-back or deleted requests count as new again." },
    setrewarded: { title: "Set rewarded views", ok: "Save",
      text: "Only to fix a mistake: how many of this video's views already earned a reward. New views = total views minus this.",
      fields: [{ name: "views", label: "Rewarded views", type: "number", value: 0 }] },
    forget: { title: "Remove this video?", ok: "Remove", danger: true,
      text: "The video and its requests are removed, so it can be sent again as new. Coins or plan time already given stay (take them back first if needed)." }
  };
  function videoAct(btn) {
    var id = btn.dataset.dcVideo, act = btn.dataset.act;
    closeMenus();
    if (act === "setrewarded") VIDEO_ACT.setrewarded.fields[0].value = Number(btn.dataset.now || 0);
    if (act === "recheck") {
      kit().run(btn, D.video(id, "recheck"), "Views updated.").then(function (r) { if (r) kit().toast(num(r.views) + " views · " + num(r.newViews) + " new"); load(); });
      return;
    }
    kit().ask(VIDEO_ACT[act]).then(function (v) {
      if (!v) return;
      var views = Math.max(0, parseInt(v.views, 10) || 0), hours = Math.min(24, Math.max(0.1, parseFloat(v.hours) || 2));
      var msg = { test: "Test on: +" + num(views) + " new views for " + hours + " h.", untest: "Test ended.", forget: "Video removed.",
        recount: "Rewarded views recounted.", setrewarded: "Rewarded views saved." }[act];
      kit().run(btn, D.video(id, act, views, hours), msg).then(function (r) {
        if (r && r.newViews != null) kit().toast(num(r.newViews) + " new views now");
        load();
      });
    });
  }

  /* ------------------------------------------------------------ linked members */
  function links() {
    var s = st.links;
    return D.links(s.q, s.tier, s.page).then(function (d) {
      var head = '<div class="dc-toolbar">' +
        chips("links", s.tier, [["", "All"], ["diamond", "💎 Diamond"], ["gold", "🥇 Gold"], ["bronze", "🥉 Bronze"], ["none", "No tier"], ["booster", "🚀 Boosters"], ["away", "Not in server"]]) +
        '<span class="ad-grow"></span>' + search("links", s.q, "Member, email or Discord name") + "</div>";
      if (!d.links.length) { body().innerHTML = head + '<div class="ad-card ad-empty">No linked members here.</div>'; return; }
      body().innerHTML = head + '<div class="ad-tablewrap"><table class="ad-table dc-table"><thead><tr><th>Member</th><th>Discord</th><th>Tier</th>' +
        '<th>Booster</th><th>Linked</th><th class="dc-right">Actions</th></tr></thead><tbody>' +
        d.links.map(function (l) {
          var t = TIER[l.tier] || [l.tier, ""];
          return "<tr><td>" + userCell(l.user) + "</td>" +
            "<td><b>" + esc(l.discordName || "-") + "</b> " + (l.inServer ? tag("in server", "good") : tag("not in server", "")) +
              '<div class="ad-muted">' + ext("https://discord.com/users/" + l.discordId, esc(l.discordId)) + "</div></td>" +
            "<td>" + tag(t[0], t[1]) + (l.syncedAt ? '<div class="ad-muted">roles synced ' + esc(kit().since(l.syncedAt)) + "</div>" : "") + "</td>" +
            "<td>" + (l.boostingSince ? tag("🚀 boosting", "info") + '<div class="ad-muted">since ' + esc(kit().when(l.boostingSince).split(",")[0]) + "</div>" : '<span class="ad-muted">-</span>') +
              (l.boosterCoins ? '<div class="ad-muted">' + num(l.boosterCoins) + " Coins so far</div>" : "") + "</td>" +
            "<td>" + since(l.linkedAt) + "</td>" +
            '<td><div class="ad-row-actions dc-actions"><button class="btn btn-sm" data-dc-sync="' + esc(l.user.id) + '">Re-check roles</button>' +
              menu([linkItem("Open Discord profile", "https://discord.com/users/" + l.discordId), item("Copy Discord ID", 'data-dc-copy="' + esc(l.discordId) + '"'),
                item("Disconnect Discord…", 'data-dc-unlink="' + esc(l.user.id) + '"', true)]) + "</div></td></tr>";
        }).join("") + "</tbody></table></div>" + pager(s, d.hasMore, "links");
    });
  }

  /* ------------------------------------------------------------ YouTube channels */
  function channels() {
    var s = st.channels;
    return D.channels(s.q, s.page).then(function (d) {
      var head = '<div class="dc-toolbar"><span class="ad-grow"></span>' + search("channels", s.q, "Member, email or channel") + "</div>";
      if (!d.channels.length) { body().innerHTML = head + '<div class="ad-card ad-empty">No YouTube channels yet.</div>'; return; }
      body().innerHTML = head + '<div class="ad-tablewrap"><table class="ad-table dc-table"><thead><tr><th>Channel</th><th>Member</th><th>Status</th>' +
        '<th>Videos</th><th class="dc-right">Actions</th></tr></thead><tbody>' +
        d.channels.map(function (c) {
          return '<tr><td><a href="' + esc(c.url) + '" target="_blank" rel="noopener" class="dc-title">📺 ' + esc(c.title || c.channelId) + " &#8599;</a>" +
            '<div class="ad-muted ad-mono">' + esc(c.channelId) + "</div></td><td>" + userCell(c.user) + "</td>" +
            "<td>" + (c.verified ? tag("Verified", "good") + '<div class="ad-muted">' + since(c.verifiedAt) + "</div>"
              : tag("Code not found yet", "warn") + '<div class="ad-muted">started ' + since(c.startedAt) + "</div>") + "</td>" +
            "<td><b>" + num(c.videos) + '</b><div class="ad-muted">' + num(c.viewsRewarded) + " views rewarded</div></td>" +
            '<td><div class="ad-row-actions dc-actions">' + menu([linkItem("Open on YouTube", c.url), item("Copy channel ID", 'data-dc-copy="' + esc(c.channelId) + '"'),
              c.verified ? item("Take back verification…", 'data-dc-reset="' + esc(c.user.id) + '"', true) : ""]) + "</div></td></tr>";
        }).join("") + "</tbody></table></div>" + pager(s, d.hasMore, "channels");
    });
  }

  /* ------------------------------------------------------------ user panel tab */
  function userTab() {
    return '<div data-dc-member><div class="ad-skel"></div><div class="ad-skel" style="margin-top:10px;width:70%"></div></div>';
  }
  function fillUser(u) {
    D.member(u.id).then(function (m) {
      var box = $("[data-dc-member]"); if (!box) return;
      function r(k, val) { return '<div class="r"><span>' + esc(k) + "</span><span>" + val + "</span></div>"; }
      var d = m.discord, y = m.youtube, t = d ? (TIER[d.tier] || [d.tier, ""]) : null;
      var html = '<div class="ad-card"><div class="dc-cardhead"><div><h3>Discord ' + (d ? tag("Connected", "good") : tag("Not connected", "")) + "</h3>" +
        '<p class="ad-sub">' + (d ? "Connected on the account page." : "The member can connect Discord on their account page.") + "</p></div>" +
        (d ? '<div class="ad-row-actions"><button class="btn btn-sm" data-dc-sync="' + esc(u.id) + '">Re-check roles</button>' +
          '<button class="btn btn-sm btn-ghost" data-dc-unlink="' + esc(u.id) + '">Disconnect</button></div>' : "") + "</div>" +
        (d ? '<div class="ad-rows">' +
          r("Discord name", "<b>" + esc(d.username || "-") + "</b> · " + ext(d.profileUrl, "profile")) +
          r("Discord ID", '<span class="ad-mono">' + esc(d.id) + "</span>") +
          r("In the server", d.inServer ? tag("yes", "good") : tag("no", "")) +
          r("Tier role", tag(t[0], t[1]) + (m.spentCents != null ? ' <span class="ad-muted">$' + (m.spentCents / 100).toFixed(2) + " spent before tax</span>" : "")) +
          r("Booster", d.boostingSince ? tag("🚀 since " + kit().when(d.boostingSince).split(",")[0], "info") + " · " + num(d.boosterCoins) + " Coins so far" +
            (d.boosterCoinsAt ? " · last " + esc(kit().since(d.boosterCoinsAt)) : "") : "no") +
          r("Connected", esc(kit().when(d.linkedAt))) +
          r("Roles synced", d.syncedAt ? esc(kit().when(d.syncedAt)) : "not yet") + "</div>" : "") + "</div>";
      html += '<div class="ad-card"><div class="dc-cardhead"><div><h3>YouTube creator ' + (y ? (y.verified ? tag("Verified", "good") : tag("Waiting for code", "warn")) : tag("No channel", "")) + "</h3>" +
        '<p class="ad-sub">' + num(m.creatorCoins) + " creator Coins received in total.</p></div>" +
        (y && y.verified ? '<button class="btn btn-sm btn-ghost" data-dc-reset="' + esc(u.id) + '">Take back verification</button>' : "") + "</div>" +
        (y ? '<div class="ad-rows">' + r("Channel", ext(y.url, "📺 " + esc(y.title || y.channelId))) +
          r("Channel ID", '<span class="ad-mono">' + esc(y.channelId) + "</span>") +
          r("Status", y.verified ? "verified " + esc(kit().when(y.verifiedAt)) : 'code <span class="ad-mono">' + esc(y.code || "") + "</span> not found in the description yet") + "</div>" : "") + "</div>";
      if (m.videos.length) {
        html += '<div class="ad-card"><h3>Videos (' + m.videos.length + ')</h3><div class="ad-rows">' + m.videos.map(function (v) {
          return '<div class="r"><span>' + ext(v.url, esc(v.title || v.id)) + "</span><span>" + num(v.views) + ' <span class="ad-muted">total · ' + num(v.viewsRewarded) +
            " rewarded ·</span> <b>" + num(v.newViews) + " new</b></span></div>";
        }).join("") + "</div></div>";
      }
      html += '<div class="ad-card"><div class="dc-cardhead"><h3>Reward requests (' + m.claims.length + ")</h3>" +
        (m.claims.length ? '<button class="btn btn-sm btn-ghost" data-dc-find="' + esc(u.username) + '">Manage in Discord &amp; creators</button>' : "") + "</div>" +
        (m.claims.length ? '<div class="ad-rows">' + m.claims.map(function (c) {
          var s8 = STATUS[c.status] || [c.status, ""];
          return '<div class="r"><span>' + tag(s8[0], s8[1]) + " <b>" + esc(c.asks) + '</b> <span class="ad-muted">' + esc(kit().since(c.createdAt)) + "</span>" +
            (c.granted ? '<div class="ad-muted">' + esc(c.granted) + "</div>" : "") + (c.note ? '<div class="dc-note">&ldquo;' + esc(c.note) + "&rdquo;</div>" : "") + "</span>" +
            "<span>" + (c.ticketUrl ? ext(c.ticketUrl, "ticket") : "") + "</span></div>";
        }).join("") + "</div>" : '<p class="ad-muted dc-small">No requests yet.</p>') + "</div>";
      box.innerHTML = html;
    }, function (e) {
      var box = $("[data-dc-member]"); if (box) box.innerHTML = '<div class="ad-card ad-empty">' + esc(kit().errText(e)) + "</div>";
    });
  }

  /* ------------------------------------------------------------ wiring */
  var TABS = { claims: claims, videos: videos, links: links, channels: channels };
  function closeMenus(except) {
    document.querySelectorAll("details.dc-menu[open]").forEach(function (m) { if (m !== except) m.open = false; });
  }
  function load(silent) {
    var tabs = $("[data-dc-tabs]"); if (!tabs) return Promise.resolve();
    tabs.querySelectorAll("[data-dc-tab]").forEach(function (b) { b.classList.toggle("on", b.dataset.dcTab === st.tab); });
    if (silent && ($("details.dc-menu[open]") || (document.activeElement && document.activeElement.matches("[data-dc-search]")))) return Promise.resolve();
    return quiet(overview()).then(function () { return quiet(TABS[st.tab]()); });
  }
  function done(el, userId) {
    // Refresh whatever the button was on: the user panel (reopened on this tab) or the view.
    if (el.closest("[data-panel]") && userId) kit().openUser(userId, "discord"); else load();
  }

  // The menu floats above everything (tables scroll, so it can't hang inside them).
  function place(m) {
    var list = m.querySelector(".dc-menu-list"), r = m.querySelector("summary").getBoundingClientRect();
    list.style.left = Math.max(8, r.right - list.offsetWidth) + "px";
    var below = r.bottom + 4, h = list.offsetHeight;
    list.style.top = (below + h > window.innerHeight - 8 ? Math.max(8, r.top - h - 4) : below) + "px";
  }
  document.addEventListener("toggle", function (e) {
    if (e.target.matches && e.target.matches("details.dc-menu") && e.target.open) { closeMenus(e.target); place(e.target); }
  }, true);
  window.addEventListener("scroll", function () { closeMenus(); }, true);
  window.addEventListener("resize", function () { closeMenus(); });
  document.addEventListener("click", function (e) {
    if (!e.target.closest("details.dc-menu")) closeMenus();
    var el = e.target.closest("[data-dc-tab],[data-dc-chip],[data-dc-page],[data-dc-claim],[data-dc-video],[data-dc-user],[data-dc-unlink],[data-dc-sync]," +
      "[data-dc-reset],[data-dc-open],[data-dc-copy],[data-dc-csv],[data-dc-refresh],[data-dc-find]");
    if (!el || !(el.closest('[data-view="discord"]') || el.closest("[data-panel]"))) return;
    e.preventDefault();
    if (el.dataset.dcTab) { st.tab = el.dataset.dcTab; load(); return; }
    if (el.dataset.dcChip) {
      var p = el.dataset.dcChip.split(":"), s = st[p[0]];
      s[p[0] === "claims" ? "status" : "tier"] = p[1]; s.page = 1; load(); return;
    }
    if (el.dataset.dcPage) { var q = el.dataset.dcPage.split(":"); st[q[0]].page = Math.max(1, st[q[0]].page + Number(q[1])); load(); return; }
    if (el.dataset.dcClaim) { decide(el); return; }
    if (el.dataset.dcVideo) { videoAct(el); return; }
    if (el.dataset.dcOpen) { closeMenus(); st.open[el.dataset.dcOpen] = !st.open[el.dataset.dcOpen]; quiet(claims()); return; }
    if (el.hasAttribute("data-dc-copy")) {
      closeMenus();
      var text = el.dataset.dcCopy;
      (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(function () { kit().toast("Copied."); }, function () { kit().toast(text); });
      return;
    }
    if (el.hasAttribute("data-dc-csv")) { csv(); return; }
    if (el.hasAttribute("data-dc-refresh")) { load(); return; }
    if (el.dataset.dcFind) {
      st.tab = "claims"; st.claims.status = "all"; st.claims.q = el.dataset.dcFind; st.claims.page = 1;
      var close = $("[data-panel] [data-close]"); if (close) close.click();
      location.hash = "#discord"; load();
      return;
    }
    if (el.dataset.dcUser) { closeMenus(); kit().openUser(el.dataset.dcUser); return; }
    if (el.dataset.dcSync) { kit().run(el, D.sync(el.dataset.dcSync), "The bot re-checks this member's roles within a few seconds."); return; }
    if (el.dataset.dcUnlink) {
      var uid = el.dataset.dcUnlink;
      closeMenus();
      kit().ask({ title: "Disconnect this Discord account?", ok: "Disconnect", danger: true,
        text: "The member loses the Linked and tier roles in Discord. They can connect again on their account page." })
        .then(function (v) { if (v) kit().run(el, D.unlink(uid), "Disconnected.").then(function () { done(el, uid); }); });
      return;
    }
    if (el.dataset.dcReset) {
      var rid = el.dataset.dcReset;
      closeMenus();
      kit().ask({ title: "Take back this channel's verification?", ok: "Take it back", danger: true,
        text: "The member must put a new code in the channel description before sending more videos. Rewards already given stay." })
        .then(function (v) { if (v) kit().run(el, D.resetChannel(rid), "Verification taken back.").then(function () { done(el, rid); }); });
    }
  });
  document.addEventListener("input", function (e) {
    var el = e.target.closest && e.target.closest("[data-dc-search]");
    if (!el) return;
    clearTimeout(typing);
    typing = setTimeout(function () {
      var s = st[el.dataset.dcSearch]; s.q = el.value; s.page = 1;
      quiet(TABS[st.tab]()).then(function () {
        var box = $('[data-dc-search="' + st.tab + '"]');
        if (box) { box.focus(); box.setSelectionRange(box.value.length, box.value.length); }
      });
    }, 300);
  });

  window.MCA.adminDiscord = { load: load, userTab: userTab, fillUser: fillUser };
})();
