/*
 * Admin panel - Sponsors view (banners bought on /advertise).
 *
 * Lists campaigns by status, one-click approve / pause / resume / reject / mark checked /
 * extend, shows each banner with its numbers and dashboard link, and edits the switches
 * and prices (live settings sponsors_enabled, sponsor_review, sponsor_early_slots,
 * sponsor_price_<placement>_<days>).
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

  var st = { status: "", data: null };
  var CHIPS = [["", "All"], ["pending_review", "In review"], ["active", "Active"], ["paused", "Paused"],
               ["awaiting_payment", "Unpaid"], ["expired", "Expired"], ["rejected", "Rejected"], ["refunded", "Refunded"]];
  var TAG = { active: "good", pending_review: "warn", paused: "warn", awaiting_payment: "plan", expired: "plan",
              rejected: "bad", refunded: "bad" };

  function kpi(k, v, s, warn) {
    return '<div class="ad-card ad-kpi' + (warn ? " warn" : "") + '"><div class="k">' + esc(k) + '</div><div class="v">' +
      esc(String(v)) + '</div><div class="s">' + esc(s) + "</div></div>";
  }

  function left(sec) {
    if (!sec) return "";
    var d = Math.floor(sec / 86400), h = Math.floor(sec % 86400 / 3600);
    return d ? d + "d " + h + "h left" : h + "h left";
  }

  function renderSettings(d) {
    var o = d.offer, s = d.settings;
    var rows = o.placements.map(function (p) {
      return "<tr><td>" + esc(p.name) + "</td>" + o.days.map(function (n) {
        return '<td><input class="input" type="number" min="1" max="10000" step="1" style="width:90px;height:36px" data-price="sponsor_price_' +
          p.id + "_" + n + '" value="' + Math.round(o.prices[p.id][String(n)] / 100) + '"></td>';
      }).join("") + "</tr>";
    }).join("");
    $("[data-sp-settings]").innerHTML =
      '<div class="ad-inline" style="justify-content:space-between;align-items:flex-start;gap:18px">' +
      '<div style="min-width:260px;flex:1"><h3>Sales and review</h3>' +
      (!s.paymentsReady ? '<p class="ad-sub" style="color:#ffd28a">Checkout is off: the server has no Dodo Payments key.</p>'
        : s.productId ? '<p class="ad-sub">Dodo product: <code>' + esc(s.productId) + "</code></p>"
        : '<p class="ad-sub" style="color:#ffd28a">The Dodo product is made on the first checkout. <button class="btn btn-ghost btn-sm" data-sp-product>Create it now</button></p>') +
      '<label class="ad-check" style="display:block;margin:8px 0"><input type="checkbox" data-sp-set="sponsors_enabled"' + (s.enabled ? " checked" : "") + "> Sell sponsorships on /advertise</label>" +
      '<label class="ad-check" style="display:block;margin:8px 0"><input type="checkbox" data-sp-set="sponsor_review"' + (s.review ? " checked" : "") + "> Review banners before they go live</label>" +
      '<label style="display:block;margin-top:10px;font-size:13px;color:var(--muted)">Early Access 2x bonus places (' + (o.bonus.slots - o.bonus.left) + " used)<br>" +
      '<input class="input" type="number" min="0" max="1000" style="width:110px;height:36px;margin-top:6px" data-sp-slots value="' + s.earlySlots + '"></label></div>' +
      '<div><h3>Prices (USD, whole dollars)</h3><table class="ad-table" style="min-width:0;margin-top:6px"><thead><tr><th>Placement</th>' +
      o.days.map(function (n) { return "<th>" + n + " days</th>"; }).join("") + "</tr></thead><tbody>" + rows + "</tbody></table></div>" +
      '<div style="align-self:flex-end"><button class="btn btn-primary btn-sm" data-sp-save>Save settings</button></div></div>';
  }

  function actions(c) {
    var b = [];
    if (c.status === "pending_review") b.push(["approve", "Approve", "btn-primary"]);
    if (c.status === "active") b.push(["pause", "Pause", "btn-ghost"]);
    if (c.status === "paused") b.push(["resume", "Resume", "btn-primary"]);
    if (c.needsCheck) b.push(["checked", "Mark checked", "btn-ghost"]);
    if (c.expiresAt && c.status !== "rejected" && c.status !== "refunded") b.push(["extend", "Extend", "btn-ghost"]);
    if (["pending_review", "active", "paused"].indexOf(c.status) >= 0) b.push(["reject", "Reject", "btn-danger"]);
    return b.map(function (x) {
      return '<button class="btn btn-sm ' + x[2] + '" data-sp-act="' + x[0] + '" data-id="' + esc(c.id) + '">' + x[1] + "</button>";
    }).join("");
  }

  function renderList(d) {
    var list = d.campaigns;
    if (!list.length) { $("[data-sp-list]").innerHTML = '<div class="ad-card ad-empty">No sponsorships here yet.</div>'; return; }
    $("[data-sp-list]").innerHTML = list.map(function (c) {
      var ip = c.serverIp ? " · IP " + esc(c.serverIp) : "";
      return '<div class="ad-card" style="margin-bottom:12px">' +
        '<div class="ad-inline" style="justify-content:space-between;align-items:flex-start;gap:16px">' +
        '<div style="flex:1;min-width:260px">' +
        '<div class="ad-inline" style="gap:8px"><h3 style="margin:0">' + esc(c.title) + '</h3><span class="ad-tag ' + (TAG[c.status] || "plan") + '">' +
        esc(c.statusText) + "</span>" + (c.needsCheck ? '<span class="ad-tag warn">Edited - check</span>' : "") +
        (c.bonusDays ? '<span class="ad-tag good">+' + c.bonusDays + "d bonus</span>" : "") + "</div>" +
        '<p class="ad-sub" style="margin:6px 0 10px">' + esc(c.placementName) + " · " + c.baseDays + " days · " + money(c.priceCents) +
        " · " + esc(c.email) + ip + "<br>" +
        '<a href="' + esc(c.targetUrl) + '" target="_blank" rel="noopener noreferrer">' + esc(c.targetUrl) + "</a>" +
        (c.expiresAt ? " · ends " + esc(kit().when(c.expiresAt)) + (c.secondsLeft ? " (" + left(c.secondsLeft) + ")" : "") : "") +
        (c.note ? '<br>Note: ' + esc(c.note) : "") + "</p>" +
        '<p class="ad-sub" style="margin:0">' + kit().num(c.impressions) + " impressions · " + kit().num(c.clicks) + " clicks · " +
        c.ctr.toFixed(2) + "% CTR · " + kit().num(c.ipCopies) + " IP copies · " +
        '<a href="' + esc(c.dashboardUrl) + '" target="_blank" rel="noopener">Advertiser dashboard</a></p>' +
        '<div class="ad-row-actions" style="margin-top:12px">' + actions(c) + "</div></div>" +
        '<a href="' + esc(c.image) + '" target="_blank" rel="noopener" style="flex:none;max-width:360px">' +
        '<img src="' + esc(c.image) + '" alt="" style="display:block;max-width:100%;max-height:150px;border-radius:8px;border:1px solid var(--rim)" loading="lazy"></a>' +
        "</div></div>";
    }).join("");
  }

  function render(d) {
    st.data = d;
    var n = d.counts || {};
    var review = (n.pending_review || 0), flagged = d.campaigns.filter(function (c) { return c.needsCheck; }).length;
    var badge = $("[data-sp-badge]");
    if (badge) { badge.hidden = !(review + flagged); badge.textContent = String(review + flagged); }
    $("[data-sp-kpis]").innerHTML = [
      kpi("Live now", kit().num(n.active || 0), (n.paused || 0) + " paused"),
      kpi("Needs you", kit().num(review + flagged), review + " in review, " + flagged + " edited", review + flagged > 0),
      kpi("Sponsor revenue", money(d.revenueCents), "paid, not refunded")
    ].join("");
    $("[data-sp-chips]").innerHTML = CHIPS.map(function (c) {
      var count = c[0] ? (n[c[0]] || 0) : Object.keys(n).reduce(function (a, k) { return a + n[k]; }, 0);
      return '<button class="ad-chip' + (st.status === c[0] ? " on" : "") + '" data-sp-chip="' + c[0] + '">' + c[1] + " (" + count + ")</button>";
    }).join("");
    if (!document.activeElement || !$("[data-sp-settings]").contains(document.activeElement)) renderSettings(d);
    renderList(d);
  }

  function load(quiet) {
    return S.list(st.status).then(render, function (e) { if (!quiet) kit().toast((e && e.message) || "Couldn't load sponsors.", true); });
  }

  document.addEventListener("click", function (e) {
    var chip = e.target.closest("[data-sp-chip]");
    if (chip) { st.status = chip.getAttribute("data-sp-chip"); load(); return; }
    if (e.target.closest("[data-sp-refresh]")) { load(); return; }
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
    var c = (st.data.campaigns.filter(function (x) { return x.id === id; })[0]) || {};
    var go = function (note) { kit().run(act, S.action(id, action, note), "Done.").then(function () { load(true); }); };
    if (action === "reject" || action === "pause") {
      kit().ask({
        title: (action === "reject" ? "Reject " : "Pause ") + c.title + "?",
        text: action === "reject"
          ? "The banner stops at once and the advertiser gets an email with your reason. Refund the payment in Dodo if it never ran."
          : "The banner stops showing; the advertiser sees the note on their dashboard. Time keeps running.",
        fields: [{ name: "note", label: "Reason (shown to the advertiser)", type: "textarea" }],
        ok: action === "reject" ? "Reject" : "Pause", danger: action === "reject"
      }).then(function (v) { if (v) go(v.note); });
    } else if (action === "extend") {
      kit().ask({ title: "Extend " + c.title, fields: [{ name: "days", label: "Extra days", type: "number", value: 7 }], ok: "Extend" })
        .then(function (v) { if (v) go(String(v.days)); });
    } else go("");
  });

  MCA.adminSponsors = { load: load };
})();
