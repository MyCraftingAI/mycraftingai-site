/*
 * Admin panel - "Discord & creators" view.
 *
 * The 24/7 bot's status, linked Discord members (tier roles, boosters), verified YouTube
 * channels and creator reward requests (Approve / Reject / Request proof - the same rules
 * as the buttons in Discord; the bot then updates the card and tells the member).
 * Loaded after admin.js, which provides MCA.adminKit and calls MCA.adminDiscord.load().
 */
(function () {
  "use strict";
  var MCA = window.MCA, esc = MCA.escapeHtml, D = MCA.api.admin.discord;
  function $(s, r) { return (r || document).querySelector(s); }
  function kit() { return MCA.adminKit; }

  var TIER = { diamond: ["Diamond", "info"], gold: ["Gold", "warn"], bronze: ["Bronze", "plan"], "": ["No tier", ""] };
  var STATUS = { pending: ["Waiting", "warn"], proof: ["Proof asked", "info"], approved: ["Approved", "good"], rejected: ["Rejected", "bad"] };
  var st = { tab: "claims", claims: { status: "open", q: "", page: 1 }, links: { tier: "", q: "", page: 1 }, channels: { q: "", page: 1 } };
  var typing = null;

  function body() { return $("[data-dc-body]"); }
  function kpi(k, v, s, warn) {
    return '<div class="ad-card ad-kpi' + (warn ? " warn" : "") + '"><div class="k">' + esc(k) + '</div><div class="v">' + esc(String(v)) +
      '</div><div class="s">' + esc(s) + "</div></div>";
  }
  function tag(text, cls) { return '<span class="ad-tag ' + (cls || "") + '">' + esc(text) + "</span>"; }
  function since(v) { return v ? '<span title="' + esc(kit().when(v)) + '">' + esc(kit().since(v)) + "</span>" : "-"; }
  function userCell(u) {
    if (!u || !u.id) return '<span class="ad-muted">(deleted)</span>';
    return '<a href="#" data-dc-user="' + esc(u.id) + '">' + esc(u.username) + '</a><br><span class="ad-muted">' + esc(u.email) + "</span>";
  }
  function pager(s, more, key) {
    return '<div class="ad-pager"><button class="btn btn-ghost btn-sm" data-dc-page="' + key + ':-1"' + (s.page <= 1 ? " disabled" : "") + ">Previous</button>" +
      "<span>Page " + s.page + '</span><span class="ad-grow"></span><button class="btn btn-ghost btn-sm" data-dc-page="' + key + ':1"' + (more ? "" : " disabled") + ">Next</button></div>";
  }
  function search(key, value, placeholder) {
    return '<input class="input" type="search" data-dc-search="' + key + '" value="' + esc(value) + '" placeholder="' + esc(placeholder) + '" style="max-width:320px">';
  }
  function chips(key, current, list) {
    return list.map(function (o) {
      return '<button class="ad-chip' + (current === o[0] ? " on" : "") + '" data-dc-chip="' + key + ":" + o[0] + '">' + esc(o[1]) + "</button>";
    }).join("");
  }
  function mmss(s) { return Math.floor(s / 60) + ":" + ("0" + (s % 60)).slice(-2); }

  /* ------------------------------------------------------------ overview */
  function overview() {
    return D.overview().then(function (o) {
      var bot = o.bot || {};
      var setup = [];
      if (!o.discordReady) setup.push("Discord keys are not set on the server (run <code>set-discord.ps1</code>).");
      if (!o.youtubeReady) setup.push("The YouTube key is not set, so channel and video checks are off (run <code>set-youtube.ps1</code>).");
      $("[data-dc-status]").innerHTML =
        '<div class="ad-inline" style="justify-content:space-between;gap:16px;align-items:flex-start">' +
        "<div><h3>Bot " + tag(bot.online ? "Online" : "Offline", bot.online ? "good" : "bad") + "</h3>" +
        '<p class="ad-sub" style="margin:6px 0 0">' + (bot.seenAt ? "Last seen " + esc(kit().since(bot.seenAt)) +
          (bot.members != null ? " &middot; " + kit().num(bot.members) + " members in the server" : "")
          : "The bot hasn't reported yet.") + "</p>" +
        (setup.length ? '<p class="ad-sub" style="margin:8px 0 0;color:var(--warn,#f5b74a)">' + setup.join("<br>") + "</p>" : "") + "</div>" +
        (o.inviteUrl ? '<a class="btn btn-ghost btn-sm" href="' + esc(o.inviteUrl) + '" target="_blank" rel="noopener">Open the server</a>' : "") + "</div>";
      var c = o.claims || {}, open = (c.pending || 0) + (c.proof || 0), t = o.tiers || {};
      $("[data-dc-kpis]").innerHTML = [
        kpi("Requests waiting", open, (c.proof || 0) + " waiting for proof", open > 0),
        kpi("Approved", kit().num(c.approved || 0), kit().num(o.creatorCoins) + " Coins and " + o.plansGiven + " plans given"),
        kpi("YouTube channels", kit().num(o.channels), kit().num(o.videos) + (o.videos === 1 ? " video" : " videos") + " registered"),
        kpi("Linked members", kit().num(o.links), kit().num(o.inServer) + " in the server"),
        kpi("Tiers", (t.diamond || 0) + " / " + (t.gold || 0) + " / " + (t.bronze || 0), "Diamond / Gold / Bronze"),
        kpi("Boosters", kit().num(o.boosters), kit().num(o.boosterCoins) + " booster Coins given (" + o.boosterCoinsEach + " every 30 days)")
      ].join("");
      var badge = $("[data-dc-badge]");
      if (badge) { badge.textContent = open > 99 ? "99+" : String(open); badge.hidden = !open; }
      var r = o.rules || {};
      $("[data-dc-rules]").textContent = (r.coinsPerStep || 200) + " Coins per " + kit().num(r.viewsPerStep || 5000) + " views · Builder " +
        kit().num((r.planViews || {}).builder || 0) + " · Pro " + kit().num((r.planViews || {}).pro || 0) + " · Studio " +
        kit().num((r.planViews || {}).studio || 0) + " views (" + (r.planDays || 30) + " days) · videos " + (r.minSeconds || 30) + " s or longer";
    });
  }

  /* ------------------------------------------------------------ requests */
  function claims() {
    var s = st.claims;
    return D.claims(s.status, s.q, s.page).then(function (d) {
      var head = '<div class="ad-inline" style="margin-bottom:12px;gap:8px;flex-wrap:wrap">' +
        chips("claims", s.status, [["open", "Waiting"], ["approved", "Approved"], ["rejected", "Rejected"], ["all", "All"]]) +
        '<span class="ad-grow"></span>' + search("claims", s.q, "Member, email or video") + "</div>";
      if (!d.claims.length) {
        body().innerHTML = head + '<div class="ad-card ad-empty">' + (s.status === "open" ? "No requests waiting." : "Nothing here.") + "</div>";
        return;
      }
      body().innerHTML = head + '<div class="ad-tablewrap"><table class="ad-table"><thead><tr><th>Video</th><th>Views</th><th>Asks for</th>' +
        "<th>Member</th><th>Sent</th><th>Status</th></tr></thead><tbody>" +
        d.claims.map(function (c) {
          var v = c.video, open = c.status === "pending" || c.status === "proof";
          var st8 = STATUS[c.status] || [c.status, ""];
          return '<tr><td style="max-width:340px"><a href="' + esc(v.url) + '" target="_blank" rel="noopener"><b>' + esc(v.title || v.id) + "</b> &#8599;</a>" +
            '<br><span class="ad-muted">' + esc(c.channel || "") + " &middot; " + mmss(v.seconds) + "</span></td>" +
            '<td style="white-space:nowrap"><b>' + kit().num(v.newViews) + '</b> new<br><span class="ad-muted">' + kit().num(v.views) + " total &middot; " +
            kit().num(v.viewsRewarded) + " rewarded</span>" + (v.checkedAt ? '<br><span class="ad-muted">checked ' + since(v.checkedAt) + "</span>" : "") + "</td>" +
            "<td><b>" + esc(c.asks) + "</b></td>" +
            "<td>" + userCell(c.user) + "</td><td>" + since(c.createdAt) + "</td>" +
            "<td>" + tag(st8[0], st8[1]) + (c.granted ? '<br><span class="ad-muted">' + esc(c.granted) + "</span>" : "") +
            (c.note ? '<br><i class="ad-muted">&ldquo;' + esc(c.note) + "&rdquo;</i>" : "") +
            (c.decidedBy ? '<br><span class="ad-muted">by ' + esc(c.decidedBy) + " " + esc(kit().since(c.decidedAt)) + "</span>" : "") +
            (open ? '<div class="ad-row-actions" style="margin-top:8px;flex-wrap:wrap">' +
              '<button class="btn btn-sm btn-primary" data-dc-claim="' + esc(c.id) + '" data-act="approve">Approve</button>' +
              '<button class="btn btn-sm" data-dc-claim="' + esc(c.id) + '" data-act="proof">Request proof</button>' +
              '<button class="btn btn-sm btn-danger" data-dc-claim="' + esc(c.id) + '" data-act="reject">Reject</button></div>' : "") + "</td></tr>";
        }).join("") + "</tbody></table></div>" + pager(s, d.hasMore, "claims");
    });
  }

  function decide(btn) {
    var id = btn.dataset.dcClaim, act = btn.dataset.act;
    var o = {
      approve: { title: "Approve this request?", ok: "Approve and give it", text: "The views are checked again on YouTube first. Then the Coins or the plan are given and the member is told in their Discord ticket." },
      proof: { title: "Ask for proof?", ok: "Ask for proof", text: "The request stays open. The member sees your message in their Discord ticket.",
        fields: [{ name: "note", label: "Message to the member", type: "textarea", placeholder: "e.g. Please post a YouTube Studio screenshot of Analytics > Reach > Traffic source." }] },
      reject: { title: "Reject this request?", ok: "Reject", danger: true, text: "Nothing is given. The member sees your reason in their Discord ticket.",
        fields: [{ name: "note", label: "Reason", type: "textarea", placeholder: "e.g. The views look bought." }] }
    }[act];
    kit().ask(o).then(function (v) {
      if (!v) return;
      kit().run(btn, D.decide(id, act, v.note || ""), act === "approve" ? "Approved." : act === "reject" ? "Rejected." : "Proof requested.")
        .then(function (r) { if (r && r.granted) kit().toast("Given: " + r.granted); load(); });
    });
  }

  /* ------------------------------------------------------------ linked members */
  function links() {
    var s = st.links;
    return D.links(s.q, s.tier, s.page).then(function (d) {
      var head = '<div class="ad-inline" style="margin-bottom:12px;gap:8px;flex-wrap:wrap">' +
        chips("links", s.tier, [["", "All"], ["diamond", "Diamond"], ["gold", "Gold"], ["bronze", "Bronze"], ["none", "No tier"], ["booster", "Boosters"], ["away", "Not in server"]]) +
        '<span class="ad-grow"></span>' + search("links", s.q, "Member, email or Discord name") + "</div>";
      if (!d.links.length) { body().innerHTML = head + '<div class="ad-card ad-empty">No linked members here.</div>'; return; }
      body().innerHTML = head + '<div class="ad-tablewrap"><table class="ad-table"><thead><tr><th>Member</th><th>Discord</th><th>Tier</th>' +
        "<th>In server</th><th>Booster</th><th>Linked</th><th></th></tr></thead><tbody>" +
        d.links.map(function (l) {
          var t = TIER[l.tier] || [l.tier, ""];
          return "<tr><td>" + userCell(l.user) + "</td><td><b>" + esc(l.discordName || "-") + '</b><br><span class="ad-muted">' + esc(l.discordId) + "</span></td>" +
            "<td>" + tag(t[0], t[1]) + (l.syncedAt ? '<br><span class="ad-muted">roles ' + esc(kit().since(l.syncedAt)) + "</span>" : "") + "</td>" +
            "<td>" + (l.inServer ? tag("Yes", "good") : tag("No", "")) + "</td>" +
            "<td>" + (l.boostingSince ? tag("Boosting", "info") + '<br><span class="ad-muted">since ' + esc(kit().when(l.boostingSince).split(",")[0]) + "</span>" : "-") +
            (l.boosterCoins ? '<br><span class="ad-muted">' + kit().num(l.boosterCoins) + " Coins so far</span>" : "") + "</td>" +
            "<td>" + since(l.linkedAt) + "</td>" +
            '<td><div class="ad-row-actions"><button class="btn btn-sm btn-ghost" data-dc-sync="' + esc(l.user.id) + '">Re-check roles</button>' +
            '<button class="btn btn-sm btn-ghost" data-dc-unlink="' + esc(l.user.id) + '">Disconnect</button></div></td></tr>';
        }).join("") + "</tbody></table></div>" + pager(s, d.hasMore, "links");
    });
  }

  /* ------------------------------------------------------------ YouTube channels */
  function channels() {
    var s = st.channels;
    return D.channels(s.q, s.page).then(function (d) {
      var head = '<div class="ad-inline" style="margin-bottom:12px"><span class="ad-grow"></span>' + search("channels", s.q, "Member, email or channel") + "</div>";
      if (!d.channels.length) { body().innerHTML = head + '<div class="ad-card ad-empty">No YouTube channels yet.</div>'; return; }
      body().innerHTML = head + '<div class="ad-tablewrap"><table class="ad-table"><thead><tr><th>Channel</th><th>Member</th><th>Status</th>' +
        "<th>Videos</th><th></th></tr></thead><tbody>" +
        d.channels.map(function (c) {
          return '<tr><td><a href="' + esc(c.url) + '" target="_blank" rel="noopener"><b>' + esc(c.title || c.channelId) + "</b> &#8599;</a>" +
            '<br><span class="ad-muted">' + esc(c.channelId) + "</span></td><td>" + userCell(c.user) + "</td>" +
            "<td>" + (c.verified ? tag("Verified", "good") + '<br><span class="ad-muted">' + since(c.verifiedAt) + "</span>" : tag("Code not found yet", "warn")) + "</td>" +
            "<td>" + kit().num(c.videos) + '<br><span class="ad-muted">' + kit().num(c.viewsRewarded) + " views rewarded</span></td>" +
            "<td>" + (c.verified ? '<button class="btn btn-sm btn-ghost" data-dc-reset="' + esc(c.user.id) + '">Take back verification</button>' : "") + "</td></tr>";
        }).join("") + "</tbody></table></div>" + pager(s, d.hasMore, "channels");
    });
  }

  /* ------------------------------------------------------------ wiring */
  var TABS = { claims: claims, links: links, channels: channels };
  function quiet(p) { return p.catch(function (e) { if (!kit().quiet()) kit().toast(kit().errText(e), true); }); }
  function load(silent) {
    $("[data-dc-tabs]").querySelectorAll("[data-dc-tab]").forEach(function (b) { b.classList.toggle("on", b.dataset.dcTab === st.tab); });
    if (silent && document.activeElement && document.activeElement.matches("[data-dc-search]")) return Promise.resolve();
    return Promise.all([quiet(overview()), quiet(TABS[st.tab]())]);
  }

  document.addEventListener("click", function (e) {
    var el = e.target.closest("[data-dc-tab],[data-dc-chip],[data-dc-page],[data-dc-claim],[data-dc-user],[data-dc-unlink],[data-dc-sync],[data-dc-reset]");
    if (!el || !el.closest('[data-view="discord"]')) return;
    e.preventDefault();
    if (el.dataset.dcTab) { st.tab = el.dataset.dcTab; load(); return; }
    if (el.dataset.dcChip) {
      var p = el.dataset.dcChip.split(":"), s = st[p[0]];
      s[p[0] === "claims" ? "status" : "tier"] = p[1]; s.page = 1; load(); return;
    }
    if (el.dataset.dcPage) {
      var q = el.dataset.dcPage.split(":"); st[q[0]].page = Math.max(1, st[q[0]].page + Number(q[1])); load(); return;
    }
    if (el.dataset.dcClaim) { decide(el); return; }
    if (el.dataset.dcUser) { kit().openUser(el.dataset.dcUser); return; }
    if (el.dataset.dcSync) { kit().run(el, D.sync(el.dataset.dcSync), "The bot re-checks this member's roles within a few seconds."); return; }
    if (el.dataset.dcUnlink) {
      kit().ask({ title: "Disconnect this Discord account?", ok: "Disconnect", danger: true,
        text: "The member loses the Linked and tier roles in Discord. They can connect again on their account page." })
        .then(function (v) { if (v) kit().run(el, D.unlink(el.dataset.dcUnlink), "Disconnected.").then(function () { load(); }); });
      return;
    }
    if (el.dataset.dcReset) {
      kit().ask({ title: "Take back this channel's verification?", ok: "Take it back", danger: true,
        text: "The member must put a new code in the channel description before sending more videos. Rewards already given stay." })
        .then(function (v) { if (v) kit().run(el, D.resetChannel(el.dataset.dcReset), "Verification taken back.").then(function () { load(); }); });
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

  window.MCA.adminDiscord = { load: load };
})();
