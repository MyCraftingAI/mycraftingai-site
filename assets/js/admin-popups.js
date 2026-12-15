/*
 * Admin panel - pop-up messages.
 *
 * Write a short message that pops up on someone's screen: in the desktop app and on
 * signed-in website pages, right away when they are online, otherwise the next time
 * they open either. Each message shows once; the panel shows whether it is still
 * waiting, on their screen, or read (server: backend/app/services/user_messages.py).
 * With "Let them reply" on, the pop-up has a reply box; replies show under the message
 * and in Messages → Replies, and "Answer" sends a follow-up in the same conversation
 * (the person sees the conversation so far above it). New replies are counted on the
 * Messages menu item.
 *
 *   MCA.adminPopups.user(u)  - the "Pop-up message" card in a user's Messages tab
 *   MCA.adminPopups.load()   - the group card in the Messages section
 *
 * Loaded after admin.js, which provides MCA.adminKit.
 */
(function () {
  "use strict";
  var MCA = window.MCA, esc = MCA.escapeHtml;
  var base = String((window.MCA_CONFIG || {}).apiBase || "").replace(/\/+$/, "");
  var PLANS = ["free", "builder", "pro", "studio", "enterprise"];
  var STATUS = {
    waiting: ["warn", "Waiting", "Not on their screen yet - it shows when they next open the app or website."],
    shown: ["paid", "On screen", "Showing on their screen now - not closed yet."],
    seen: ["good", "Read", "They read it and closed it."],
    replied: ["good", "Replied", "They wrote back - see below."],
    withdrawn: ["plan", "Withdrawn", "You took it back before they read it."]
  };
  var VIA = { app: "the app", web: "the website" };

  /* Ready-made looks: icon and colour on their screen, plus starting words you can change.
     The app and the website draw the same icon and colour (ui/qt/message_popup.py, ui.js). */
  var THEMES = [
    { id: "message", icon: "💬", name: "Message", color: "#4f63f5", title: "A message from MyCraftingAI", body: "{hi}\n\n" },
    { id: "gift", icon: "🎁", name: "Gift", color: "#3dd68c", title: "A gift for you",
      body: "{hi}\n\nWe added bonus Coins to your account - thank you for building with MyCraftingAI. Have fun making your next mod!" },
    { id: "update", icon: "✨", name: "What's new", color: "#9b7bff", title: "A new update is ready",
      body: "{hi}\n\nA new MyCraftingAI update is out with new features and fixes. Restart the app to get it." },
    { id: "important", icon: "⚠️", name: "Important", color: "#e0a63b", title: "Important notice",
      body: "{hi}\n\nPlease read this: " },
    { id: "thanks", icon: "💖", name: "Thank you", color: "#ec6fa8", title: "Thank you!",
      body: "{hi}\n\nThank you for being part of MyCraftingAI. Your support helps us make the AI better every week." },
    { id: "support", icon: "🛠️", name: "Support", color: "#8c9bff", title: "About your support request", reply: true,
      body: "{hi}\n\nWe looked into your request: \n\nIf something still doesn't work, reply here and we'll help." },
    { id: "holiday", icon: "🎄", name: "Christmas", color: "#e5484d", title: "Merry Christmas!",
      body: "{hi}\n\nMerry Christmas from the MyCraftingAI team! Enjoy our holiday sale: up to 30% off Builder, Pro, Studio and Coin top-ups." }
  ];
  function theme(id) { return THEMES.filter(function (t) { return t.id === id; })[0] || THEMES[0]; }
  function themeTag(id) {
    var t = theme(id);
    return id && id !== "message" ? '<span class="ad-tag plan" style="border-color:' + t.color + '66;color:' + t.color + '">' + t.icon + " " + esc(t.name) + "</span>" : "";
  }
  /** The theme buttons and a small preview of how the pop-up looks on their screen. */
  function themePicker() {
    return '<div><div class="ad-hint" style="margin-bottom:6px">Theme - pick a ready look and starting text, then change any words</div>' +
      '<div class="ad-pp-themes" role="radiogroup" aria-label="Pop-up theme">' + THEMES.map(function (t, i) {
        return '<button type="button" role="radio" aria-checked="' + (i ? "false" : "true") + '" class="ad-pp-theme' + (i ? "" : " on") + '" data-pp-theme="' + t.id + '" style="--c:' + t.color + '">' +
          '<span aria-hidden="true">' + t.icon + "</span>" + esc(t.name) + "</button>";
      }).join("") + "</div></div>";
  }
  function previewBox() {
    return '<div class="ad-pp-preview" data-pp-preview aria-label="Preview"><div class="k" data-pp-pv-kicker></div>' +
      '<div class="t" data-pp-pv-title></div><div class="b" data-pp-pv-body></div></div>';
  }
  function drawPreview(form, titleSel, bodySel) {
    var t = theme(form.dataset.theme), pv = $("[data-pp-preview]", form); if (!pv) return;
    pv.style.setProperty("--c", t.color);
    $("[data-pp-pv-kicker]", pv).textContent = t.icon + "  " + (t.id === "message" ? "" : t.name.toUpperCase() + " · ") + "MESSAGE FROM MYCRAFTINGAI";
    $("[data-pp-pv-title]", pv).textContent = $(titleSel, form).value.trim() || $(titleSel, form).placeholder || "A message from MyCraftingAI";
    $("[data-pp-pv-body]", pv).textContent = $(bodySel, form).value.trim() || "Your message shows here.";
  }
  /** Theme buttons: change the look; fill in its words unless you already wrote your own. */
  function wireThemes(form, titleSel, bodySel, allowSel, hi) {
    form.dataset.theme = form.dataset.theme || "message";
    function words(t) { return { title: t.title, body: t.body.replace("{hi}", hi) }; }
    function isTemplate(title, body) {
      return THEMES.some(function (t) { var w = words(t); return (!title || title === w.title) && (!body || body.trim() === w.body.trim()); });
    }
    form.addEventListener("click", function (e) {
      var b = e.target.closest("[data-pp-theme]"); if (!b) return;
      var t = theme(b.dataset.ppTheme), titleEl = $(titleSel, form), bodyEl = $(bodySel, form);
      $$("[data-pp-theme]", form).forEach(function (x) { var on = x === b; x.classList.toggle("on", on); x.setAttribute("aria-checked", on ? "true" : "false"); });
      form.dataset.theme = t.id;
      if (isTemplate(titleEl.value.trim(), bodyEl.value)) {
        var w = words(t);
        titleEl.value = w.title; bodyEl.value = w.body;
        bodyEl.dispatchEvent(new Event("input"));
        bodyEl.focus(); bodyEl.setSelectionRange(bodyEl.value.length, bodyEl.value.length);
        if (t.reply && allowSel) $(allowSel, form).checked = true;
      } else {
        kit().toast("Look changed to " + t.name + " - your own words are kept");
      }
      drawPreview(form, titleSel, bodySel);
    });
    [titleSel, bodySel].forEach(function (sel) { $(sel, form).addEventListener("input", function () { drawPreview(form, titleSel, bodySel); }); });
    drawPreview(form, titleSel, bodySel);
  }
  function resetTheme(form, titleSel, bodySel) {
    form.dataset.theme = "message";
    $$("[data-pp-theme]", form).forEach(function (x, i) { x.classList.toggle("on", !i); x.setAttribute("aria-checked", i ? "false" : "true"); });
    drawPreview(form, titleSel, bodySel);
  }
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function kit() { return MCA.adminKit; }

  function call(method, path, body) {
    var options = { method: method, credentials: "include", headers: { "Accept": "application/json" } };
    if (body !== undefined) { options.headers["Content-Type"] = "application/json"; options.body = JSON.stringify(body); }
    return fetch(base + "/v1/admin" + path, options).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (data) {
        if (r.ok) return data;
        var err = (data && data.error) || {};
        var msg = err.message || (r.status === 422 ? "Check the message - it may be too long." : "Something went wrong.");
        throw { message: msg, code: err.code, status: r.status };
      });
    }, function () { throw { message: "Can't reach the server.", code: "network" }; });
  }

  function style() {
    if ($("#ad-popup-style")) return;
    var s = document.createElement("style");
    s.id = "ad-popup-style";
    s.textContent =
      ".ad-pp-list{display:grid;gap:10px;margin-top:12px}" +
      ".ad-pp-item{border:1px solid var(--rim);border-radius:10px;padding:12px 14px;background:rgba(255,255,255,.02)}" +
      ".ad-pp-item h4{margin:0 0 4px;font-size:14px;display:flex;gap:8px;align-items:center;flex-wrap:wrap}" +
      ".ad-pp-item p{margin:0;color:var(--muted);font-size:13px;white-space:pre-line;word-break:break-word;display:-webkit-box;-webkit-line-clamp:4;-webkit-box-orient:vertical;overflow:hidden}" +
      ".ad-pp-meta{color:var(--faint);font-size:12px;margin-top:8px;display:flex;gap:6px 14px;flex-wrap:wrap;align-items:center}" +
      ".ad-pp-meta .grow{flex:1}" +
      ".ad-pp-count{color:var(--faint);font-size:12px;text-align:right;margin-top:-6px}" +
      ".ad-pp-bar{height:6px;border-radius:6px;background:rgba(255,255,255,.06);overflow:hidden;margin-top:8px;display:flex}" +
      ".ad-pp-bar i{display:block;height:100%}" +
      ".ad-pp-reply{margin-top:10px;padding:9px 12px;border-radius:10px;background:rgba(79,99,245,.09);border:1px solid rgba(79,99,245,.26)}" +
      ".ad-pp-reply.new{border-color:rgba(61,214,140,.55);background:rgba(61,214,140,.07)}" +
      ".ad-pp-reply .who{font-size:12px;color:var(--faint);margin-bottom:3px;display:flex;gap:8px;align-items:center;flex-wrap:wrap}" +
      ".ad-pp-reply .who b{color:var(--text);font-weight:600}" +
      ".ad-pp-reply .txt{font-size:13.5px;color:var(--text);white-space:pre-wrap;word-break:break-word}" +
      ".ad-pp-thread{display:flex;align-items:center;gap:8px;padding:8px 10px;border-radius:8px;background:rgba(79,99,245,.10);border:1px solid rgba(79,99,245,.3);font-size:13px;color:var(--text)}" +
      ".ad-pp-thread .grow{flex:1}" +
      ".ad-pp-thread button{background:none;border:0;color:var(--muted);font-size:18px;cursor:pointer;line-height:1}" +
      ".ad-pp-link{background:none;border:0;padding:0;color:var(--azure,#8aa0ff);font:inherit;font-weight:600;cursor:pointer}" +
      ".ad-pp-link:hover{text-decoration:underline}" +
      ".ad-pp-themes{display:flex;flex-wrap:wrap;gap:6px}" +
      ".ad-pp-theme{display:inline-flex;align-items:center;gap:6px;padding:6px 11px;border-radius:999px;border:1px solid var(--rim);background:rgba(255,255,255,.02);color:var(--muted);font:500 12.5px var(--font);cursor:pointer}" +
      ".ad-pp-theme:hover{color:var(--text);border-color:var(--c)}" +
      ".ad-pp-theme.on{color:var(--text);border-color:var(--c);background:color-mix(in srgb,var(--c) 16%,transparent)}" +
      ".ad-pp-theme:focus-visible{outline:2px solid var(--c);outline-offset:2px}" +
      ".ad-pp-preview{border:1px solid var(--rim);border-left:3px solid var(--c,#4f63f5);border-radius:10px;padding:12px 14px;background:rgba(255,255,255,.02)}" +
      ".ad-pp-preview .k{font:600 10.5px var(--mono,monospace);letter-spacing:.08em;color:var(--c,#4f63f5)}" +
      ".ad-pp-preview .t{font-weight:600;font-size:14.5px;margin-top:4px;color:var(--text)}" +
      ".ad-pp-preview .b{font-size:13px;color:var(--muted);margin-top:6px;white-space:pre-wrap;word-break:break-word;max-height:120px;overflow:auto}";
    document.head.appendChild(s);
  }

  function counter(area, out) {
    var update = function () { out.textContent = area.value.length.toLocaleString("en-US") + " / 4,000"; };
    area.addEventListener("input", update); update();
  }

  function itemHtml(m, name) {
    var st = STATUS[m.status] || STATUS.waiting, k = kit();
    var trail = [];
    trail.push("Sent " + k.since(m.sentAt) + (m.sentBy ? " by " + esc(m.sentBy) : "") + (m.group ? " · group message" : ""));
    if (m.shownAt) trail.push("On screen " + k.since(m.shownAt) + (m.shownVia ? " in " + VIA[m.shownVia] : ""));
    if (m.seenAt) trail.push("Read " + k.since(m.seenAt) + (m.seenVia ? " in " + VIA[m.seenVia] : ""));
    if (m.withdrawnAt && !m.seenAt) trail.push("Withdrawn " + k.since(m.withdrawnAt));
    var canWithdraw = m.status === "waiting" || m.status === "shown";
    var canAnswer = (m.replies && m.replies.length) || m.allowReply;
    return '<div class="ad-pp-item"><h4>' + esc(m.title) + ' <span class="ad-tag ' + st[0] + '" title="' + esc(st[2]) + '">' + st[1] + "</span>" + themeTag(m.theme) +
      (m.allowReply ? '<span class="ad-tag plan" title="The pop-up has a reply box">Replies on</span>' : "") +
      (m.followUp ? '<span class="ad-tag plan" title="Sent as an answer - they see the conversation above it">Follow-up</span>' : "") + "</h4>" +
      '<p title="' + esc(m.body) + '">' + esc(m.body.replace(/\n\s*\n/g, "\n")) + "</p>" +
      (m.replies || []).map(function (r) { return replyHtml(r, name); }).join("") +
      '<div class="ad-pp-meta"><span>' + trail.join(" · ") + '</span><span class="grow"></span>' +
      (canAnswer ? '<button class="btn btn-sm" data-pp-answer="' + esc(m.id) + '" data-pp-answer-title="' + esc(m.title) + '">Answer</button>' : "") +
      (canWithdraw ? '<button class="btn btn-ghost btn-sm" data-pp-withdraw="' + esc(m.id) + '">Withdraw</button>' : "") + "</div></div>";
  }

  function replyHtml(r, who) {
    return '<div class="ad-pp-reply' + (r.new ? " new" : "") + '"><div class="who"><b>' + esc(who || "They") + "</b> replied " + kit().since(r.at) +
      (r.via ? " in " + VIA[r.via] : "") + (r.new ? ' <span class="ad-tag good">New</span>' : "") + "</div>" +
      '<div class="txt">' + esc(r.body) + "</div></div>";
  }

  /* --------------------------------------------------- one person (user panel) */
  var userTimer = null;
  function userCard(u) {
    var online = u.online ? "They are <b>online now</b> in " + esc((u.onlineVia || []).map(function (v) { return VIA[v] || v; }).join(" and ")) +
      ", so it pops up within a few seconds." : "They are offline - it pops up the next time they open the app or the website.";
    return '<div class="ad-card"><h3>Pop-up message</h3>' +
      '<p class="ad-sub">Shows in a window on ' + esc(u.username) + "'s screen in the desktop app and on the website. " + online +
      " They see it once; you can see below when they read it.</p>" +
      '<div class="ad-form" data-pp-form>' + themePicker() +
      '<label>Title <input class="input" data-pp-title maxlength="120" placeholder="A message from MyCraftingAI"></label>' +
      '<div class="ad-pp-thread" data-pp-thread hidden><span>↩ Answering <b data-pp-thread-title></b> - they see the conversation so far above your text.</span>' +
        '<span class="grow"></span><button type="button" data-pp-thread-x aria-label="Stop answering">×</button></div>' +
      '<label>Message<textarea data-pp-body maxlength="4000" placeholder="Hi ' + esc(u.username) + ', …" style="min-height:110px"></textarea></label>' +
      '<div class="ad-pp-count" data-pp-count></div>' +
      '<label class="ad-check"><input type="checkbox" data-pp-allow> Let them reply <span class="ad-muted" style="font-size:12.5px">- the pop-up gets a reply box; their answer shows here</span></label>' +
      '<div class="ad-hint" style="margin-bottom:-4px">Preview</div>' + previewBox() +
      '<div class="ad-row-actions"><button class="btn btn-primary" data-pp-send>Send pop-up</button>' +
      '<span class="ad-hint">Plain text - line breaks are kept.</span></div></div>' +
      '<div data-pp-list class="ad-pp-list"></div></div>';
  }

  function drawUserList(list) {
    var host = $("[data-pp-list]"); if (!host) return;
    var name = host.dataset.name || "";
    host.innerHTML = list && list.length ? '<div class="ad-section-title" style="margin:6px 0 0">Sent pop-ups (' + list.length + ")</div>" +
      list.map(function (m) { return itemHtml(m, name); }).join("")
      : '<p class="ad-muted" style="margin:4px 0 0;font-size:13px">No pop-up messages sent to this account yet.</p>';
  }

  /** While something is not read yet, check every 5 s so "Read" appears by itself. */
  function watchUser(id) {
    clearTimeout(userTimer);
    userTimer = setTimeout(function () {
      var host = $("[data-pp-list]");
      if (!host || host.dataset.user !== id) return;
      if (document.hidden || !$("[data-pp-withdraw], [data-pp-answer]", host)) return watchUser(id);
      call("GET", "/users/" + encodeURIComponent(id) + "/popups").then(function (r) {
        var now = $("[data-pp-list]");
        if (now && now.dataset.user === id) drawUserList(r.messages);
      }, function () { /* try again */ }).then(function () { watchUser(id); });
    }, 5000);
  }

  function user(u) {
    var slot = $("[data-popup-user]"); if (!slot) return;
    style();
    slot.innerHTML = userCard(u);
    var list = $("[data-pp-list]", slot);
    list.dataset.user = u.id;
    list.dataset.name = u.username || "";
    drawUserList(u.popups || []);
    counter($("[data-pp-body]", slot), $("[data-pp-count]", slot));
    var form = $("[data-pp-form]", slot);
    wireThemes(form, "[data-pp-title]", "[data-pp-body]", "[data-pp-allow]", "Hi " + (u.username || "there") + ",");
    $("[data-pp-send]", slot).addEventListener("click", function () {
      var btn = this, title = $("[data-pp-title]", slot).value.trim(), body = $("[data-pp-body]", slot).value.trim();
      if (!body) { kit().toast("Write the message first.", true); $("[data-pp-body]", slot).focus(); return; }
      var payload = { title: title, body: body, allowReply: $("[data-pp-allow]", slot).checked, threadId: slot.dataset.thread || null,
        theme: form.dataset.theme || "message" };
      kit().run(btn, call("POST", "/users/" + encodeURIComponent(u.id) + "/popups", payload),
        u.online ? "Sent - it pops up on their screen now" : "Sent - it pops up when they next open the app or website", "Sending")
        .then(function (r) {
          $("[data-pp-title]", slot).value = ""; $("[data-pp-body]", slot).value = "";
          $("[data-pp-body]", slot).dispatchEvent(new Event("input"));
          answering(slot, null);
          resetTheme(form, "[data-pp-title]", "[data-pp-body]");
          u.popups = r.messages; drawUserList(r.messages);
        });
    });
    slot.addEventListener("click", function (e) {
      var a = e.target.closest("[data-pp-answer]");
      if (a) { answering(slot, a.dataset.ppAnswer, a.dataset.ppAnswerTitle); return; }
      if (e.target.closest("[data-pp-thread-x]")) { answering(slot, null); return; }
      var w = e.target.closest("[data-pp-withdraw]"); if (!w) return;
      kit().ask({ title: "Withdraw this message?", text: "It disappears from their screen and won't show again.", ok: "Withdraw", danger: true }).then(function (v) {
        if (!v) return;
        kit().run(w, call("DELETE", "/popups/message/" + encodeURIComponent(w.dataset.ppWithdraw)), "Withdrawn", "Withdrawing").then(function () {
          return call("GET", "/users/" + encodeURIComponent(u.id) + "/popups");
        }).then(function (r) { u.popups = r.messages; drawUserList(r.messages); });
      });
    });
    watchUser(u.id);
    badgeTick();  // opening the account counted its replies as read
  }

  /** "Answer" on a message: the next pop-up continues that conversation (replies stay on). */
  function answering(slot, id, title) {
    var bar = $("[data-pp-thread]", slot);
    if (id) {
      slot.dataset.thread = id;
      $("[data-pp-thread-title]", slot).textContent = "“" + (title || "") + "”";
      bar.hidden = false;
      $("[data-pp-allow]", slot).checked = true;
      $("[data-pp-title]", slot).placeholder = "Re: " + String(title || "").replace(/^Re: /, "");
      var body = $("[data-pp-body]", slot);
      body.scrollIntoView({ block: "center", behavior: "smooth" });
      body.focus();
    } else {
      delete slot.dataset.thread;
      bar.hidden = true;
      $("[data-pp-title]", slot).placeholder = "A message from MyCraftingAI";
    }
  }

  /* ------------------------------------------------------ group (Messages view) */
  function groupCard() {
    return '<div class="ad-grid ad-cols2">' +
      '<div class="ad-card"><h3>Pop-up message to a group</h3>' +
      '<p class="ad-sub">A window on everyone\'s screen in the app and on the website - now for people online, otherwise the next time they come back. ' +
      "Each person sees it once. For one person, open them in Users → Messages.</p>" +
      '<div class="ad-form" data-pp-gform>' +
      '<div><div class="ad-hint" style="margin-bottom:6px">Plans (none = everyone)</div><div class="ad-chips" style="margin:0">' +
        PLANS.map(function (p) { return '<button class="ad-chip" data-pp-plan="' + p + '" style="text-transform:capitalize">' + p + "</button>"; }).join("") + "</div></div>" +
      '<label>Only people who… <select data-pp-status><option value="">- any status -</option><option value="paid">are on a paid plan</option>' +
        '<option value="ai_paused">have AI paused</option><option value="google">sign in with Google</option><option value="custom_limit">have a custom limit</option></select></label>' +
      '<label>Signed in within <select data-pp-active><option value="0">any time</option><option value="7">the last 7 days</option>' +
        '<option value="30">the last 30 days</option><option value="90">the last 90 days</option></select></label>' +
      themePicker() +
      '<label>Title <input class="input" data-pp-gtitle maxlength="120" placeholder="A message from MyCraftingAI"></label>' +
      '<label>Message<textarea data-pp-gbody maxlength="4000" style="min-height:110px" placeholder="e.g. The AI service will be paused for 10 minutes at 22:00 UTC for an upgrade."></textarea></label>' +
      '<div class="ad-pp-count" data-pp-gcount></div>' +
      '<label class="ad-check"><input type="checkbox" data-pp-gallow> Let people reply <span class="ad-muted" style="font-size:12.5px">- answers arrive in Replies</span></label>' +
      '<div class="ad-hint" style="margin-bottom:-4px">Preview</div>' + previewBox() +
      '<div class="ad-row-actions"><button class="btn btn-primary" data-pp-gsend>Send pop-up…</button><span class="ad-muted" data-pp-ginfo style="font-size:13px"></span></div>' +
      "</div></div>" +
      '<div><div class="ad-section-title" style="margin-top:0">Replies <span class="ad-tag good" data-pp-unread hidden></span></div>' +
        '<div class="ad-card"><div data-pp-replies class="ad-pp-list" style="margin:0;max-height:440px;overflow:auto"><div class="ad-skel"></div></div></div>' +
      '<div class="ad-section-title">Recent group pop-ups</div><div class="ad-card"><div data-pp-batches class="ad-pp-list" style="margin:0"><div class="ad-skel"></div></div></div></div>' +
      "</div>";
  }

  function batchHtml(b) {
    var k = kit(), total = Math.max(1, b.recipients);
    var seenPct = Math.round(100 * b.seen / total), shownPct = Math.round(100 * Math.max(0, b.shown - b.seen) / total);
    var who = (b.audience && b.audience.plans && b.audience.plans.length)
      ? b.audience.plans.map(function (p) { return p.charAt(0).toUpperCase() + p.slice(1); }).join(", ") + " plan" : "everyone";
    return '<div class="ad-pp-item"><h4>' + esc(b.title) + themeTag(b.theme) + (b.withdrawnAt ? ' <span class="ad-tag plan">Withdrawn</span>' : "") + "</h4>" +
      '<p title="' + esc(b.body) + '">' + esc(b.body.replace(/\n\s*\n/g, "\n")) + "</p>" +
      '<div class="ad-pp-bar" title="' + k.num(b.seen) + " read · " + k.num(b.shown - b.seen) + ' on screen"><i style="width:' + seenPct + '%;background:var(--green,#3dd68c)"></i>' +
        '<i style="width:' + shownPct + '%;background:#4f63f5"></i></div>' +
      '<div class="ad-pp-meta"><span><b>' + k.num(b.seen) + "</b> of " + k.num(b.recipients) + " read · " + k.num(b.shown) + " shown" +
        (b.allowReply ? " · <b>" + k.num(b.replies || 0) + "</b> repl" + (b.replies === 1 ? "y" : "ies") : "") + " · to " + esc(who) +
        " · " + k.since(b.sentAt) + (b.sentBy ? " by " + esc(b.sentBy) : "") + '</span><span class="grow"></span>' +
      (b.withdrawnAt ? "" : '<button class="btn btn-ghost btn-sm" data-pp-bwithdraw="' + esc(b.id) + '">Withdraw</button>') + "</div></div>";
  }

  function loadBatches() {
    loadReplies();
    return call("GET", "/popups").then(function (r) {
      setBadge(r.unreadReplies);
      var host = $("[data-pp-batches]"); if (!host) return;
      host.innerHTML = r.batches.length ? r.batches.map(batchHtml).join("") : '<p class="ad-muted" style="margin:0">No group pop-ups sent yet.</p>';
    }, function (e) { var host = $("[data-pp-batches]"); if (host) host.innerHTML = '<p class="ad-muted" style="margin:0">' + esc(e.message) + "</p>"; });
  }

  /** Everyone's replies, newest first; the name opens the account at its Messages tab. */
  function loadReplies() {
    return call("GET", "/popups/replies").then(function (r) {
      var host = $("[data-pp-replies]"); if (!host) return;
      var tag = $("[data-pp-unread]");
      if (tag) { tag.hidden = !r.unread; tag.textContent = r.unread + " new"; }
      host.innerHTML = r.replies.length ? r.replies.map(function (x) {
        return '<div class="ad-pp-reply' + (x.new ? " new" : "") + '"><div class="who"><button class="ad-pp-link" data-pp-open="' + esc(x.user.id) + '">' + esc(x.user.username) + "</button>" +
          "<span>on “" + esc(x.message.title) + "”" + (x.message.group ? " (group)" : "") + " · " + kit().since(x.at) + (x.via ? " in " + VIA[x.via] : "") + "</span>" +
          (x.new ? '<span class="ad-tag good">New</span>' : "") + "</div>" +
          '<div class="txt">' + esc(x.body) + "</div></div>";
      }).join("") : '<p class="ad-muted" style="margin:0">No replies yet. Tick “Let them reply” when you send a pop-up and answers appear here.</p>';
    }, function () { /* next refresh */ });
  }

  /* New replies on the Messages menu item (checked every 30 s). */
  function setBadge(n) {
    var nav = $('[data-nav="messages"]'); if (!nav) return;
    var b = $("[data-pp-badge]", nav);
    if (!b) { b = document.createElement("span"); b.className = "ad-count warn"; b.setAttribute("data-pp-badge", ""); nav.appendChild(b); }
    b.hidden = !n; b.textContent = n > 99 ? "99+" : String(n || "");
    b.title = n ? n + " new " + (n === 1 ? "reply" : "replies") + " to pop-up messages" : "";
  }
  function badgeTick() {
    if (!base || document.hidden) return;
    call("GET", "/popups").then(function (r) { setBadge(r.unreadReplies); }, function () { /* not signed in yet */ });
  }
  setTimeout(badgeTick, 1500);
  setInterval(badgeTick, 30000);

  function segment(slot) {
    return {
      plans: $$("[data-pp-plan].on", slot).map(function (b) { return b.dataset.ppPlan; }),
      status: $("[data-pp-status]", slot).value, verifiedOnly: true,
      activeDays: Number($("[data-pp-active]", slot).value) || 0
    };
  }

  function load() {
    var slot = $("[data-popup-group]"); if (!slot) return;
    style();
    if (!slot.dataset.ready) {
      slot.dataset.ready = "1";
      slot.innerHTML = groupCard();
      counter($("[data-pp-gbody]", slot), $("[data-pp-gcount]", slot));
      wireThemes($("[data-pp-gform]", slot), "[data-pp-gtitle]", "[data-pp-gbody]", "[data-pp-gallow]", "Hi there,");
      slot.addEventListener("click", function (e) {
        var chip = e.target.closest("[data-pp-plan]");
        if (chip) { chip.classList.toggle("on"); $("[data-pp-ginfo]", slot).textContent = ""; return; }
        var open = e.target.closest("[data-pp-open]");
        if (open) { kit().openUser(open.dataset.ppOpen, "messages"); return; }
        var send = e.target.closest("[data-pp-gsend]");
        if (send) return sendGroup(slot, send);
        var w = e.target.closest("[data-pp-bwithdraw]");
        if (w) {
          kit().ask({ title: "Withdraw this pop-up?", text: "People who haven't read it yet won't see it. People who already read it are not affected.", ok: "Withdraw", danger: true }).then(function (v) {
            if (v) kit().run(w, call("POST", "/popups/" + encodeURIComponent(w.dataset.ppBwithdraw) + "/withdraw"), "Withdrawn", "Withdrawing").then(loadBatches);
          });
        }
      });
    }
    return loadBatches();
  }

  function sendGroup(slot, btn) {
    var title = $("[data-pp-gtitle]", slot).value.trim(), body = $("[data-pp-gbody]", slot).value.trim();
    if (!body) { kit().toast("Write the message first.", true); $("[data-pp-gbody]", slot).focus(); return; }
    var payload = { title: title, body: body, segment: segment(slot), dryRun: true, allowReply: $("[data-pp-gallow]", slot).checked,
      theme: $("[data-pp-gform]", slot).dataset.theme || "message" };
    kit().run(btn, call("POST", "/popups", payload), null, "Counting").then(function (r) {
      $("[data-pp-ginfo]", slot).textContent = kit().num(r.recipients) + " people match";
      if (!r.recipients) return kit().toast("No one matches this audience.", true);
      return kit().ask({
        title: r.recipients === 1 ? "Pop up on 1 person's screen?" : "Pop up on " + kit().num(r.recipients) + " people's screens?",
        text: "\"" + (title || "A message from MyCraftingAI") + "\" shows once to " + (r.recipients === 1 ? "them" : "each of them") +
          " - now if they're online, otherwise when they next open the app or website. Type the number to confirm.",
        ok: "Send pop-up", danger: true, confirmText: String(r.recipients),
        fields: [{ name: "confirm", label: "Type " + r.recipients + " to confirm", placeholder: String(r.recipients) }]
      }).then(function (v) {
        if (!v) return;
        payload.dryRun = false;
        kit().run(btn, call("POST", "/popups", payload), "Sent to " + kit().num(r.recipients) + " people", "Sending").then(function () {
          $("[data-pp-gtitle]", slot).value = ""; $("[data-pp-gbody]", slot).value = "";
          $("[data-pp-gbody]", slot).dispatchEvent(new Event("input"));
          $("[data-pp-ginfo]", slot).textContent = "";
          resetTheme($("[data-pp-gform]", slot), "[data-pp-gtitle]", "[data-pp-gbody]");
          loadBatches();
        });
      });
    });
  }

  MCA.adminPopups = { user: user, load: load };
})();
