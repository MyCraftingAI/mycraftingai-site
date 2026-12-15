/*
 * Admin panel - AI updates.
 *
 * The "AI knowledge pack": extra rules for the app's AI and automatic code fixes for
 * the Auto-Healer, served by the server (backend/app/services/ai_packs.py). Every
 * desktop app downloads the live version every few hours and keeps a copy, so the AI
 * improves without an app release.
 *
 *   - Live card: the version apps use now, what changed, download it.
 *   - Draft: change the title / "what changed", switches, rules (edit, add, remove),
 *     remove automatic fixes, or edit everything as JSON. "Import repair lessons" adds
 *     new verified repair lessons (from this server, or an exported file) as rules.
 *   - Publish: the draft becomes the next version; optionally an "AI update" pop-up.
 *   - History: every version; "Roll back" publishes an older one again as a new number.
 *
 * Loaded after admin.js, which provides MCA.adminKit and calls MCA.adminAi.load().
 */
(function () {
  "use strict";
  var MCA = window.MCA, esc = MCA.escapeHtml, A = MCA.api.admin.aiPacks;
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function kit() { return MCA.adminKit; }

  var st = { ov: null, draft: null, dirty: false, q: "" };
  var LOADER = { neoforge: "NeoForge", forge: "Forge", fabric: "Fabric", quilt: "Quilt", plugin: "Plugins", datapack: "Datapacks" };
  var FLAGS = [
    ["learned_rules", "Send the rules below to the AI"],
    ["healer_rewrites", "Use the automatic code fixes (no AI, no Coins)"],
    ["auto_lang_names", "Add missing in-game names for free (no AI)"],
    ["strip_namespace_ids", "Team checker accepts ids written like modid:name"]
  ];
  var AUDIENCE = [[0, "Everyone with a verified account"], [30, "People who signed in during the last 30 days"], [7, "People who signed in during the last 7 days"]];

  function fail(e) { kit().toast((e && e.message) || "Something went wrong.", true); }
  function plural(n, word) { return kit().num(n) + " " + word + (n === 1 ? "" : "s"); }
  function people(n) { return kit().num(n) + (n === 1 ? " person" : " people"); }
  function kpi(k, v, s) {
    return '<div class="ad-card ad-kpi"><div class="k">' + esc(k) + '</div><div class="v">' + esc(String(v)) + '</div><div class="s">' + esc(s) + "</div></div>";
  }
  function scopeText(r) {
    var who = (r.loaders || []).map(function (l) { return LOADER[l] || l; }).join(", ");
    var mc = "";
    if (r.mc_min && r.mc_min === r.mc_max) mc = "MC " + r.mc_min;
    else if (r.mc_min && r.mc_max) mc = "MC " + r.mc_min + " to " + r.mc_max;
    else if (r.mc_min) mc = "MC " + r.mc_min + "+";
    else if (r.mc_max) mc = "MC up to " + r.mc_max;
    return [who, mc].filter(Boolean).join(" · ") || "All projects";
  }
  function download(pack, version) {
    kit().downloadBlob(new Blob([JSON.stringify(pack, null, 2)], { type: "application/json" }),
      "mycraftingai-ai-pack-v" + (version || "draft") + ".json");
  }
  function badge() {
    var b = $("[data-ai-badge]");
    if (b) b.hidden = !(st.draft || (st.ov && st.ov.drafts && st.ov.drafts.length));
  }
  function setDirty(on) {
    st.dirty = !!on;
    var tag = $("[data-ai-dirty]");
    if (tag) tag.hidden = !st.dirty;
  }

  /* ---------------------------------------------------------------- load */
  function load(force) {
    if (st.dirty && !force) { render(); return Promise.resolve(); }
    return A.overview().then(function (ov) {
      st.ov = ov;
      var open = ov.drafts && ov.drafts[0];
      if (!open) { st.draft = null; setDirty(false); return; }
      if (st.draft && st.draft.id === open.id && st.dirty) return;  // keep unsaved edits
      return A.get(open.id).then(function (d) { st.draft = d; setDirty(false); });
    }).then(render, fail);
  }

  function render() {
    var ov = st.ov;
    if (!ov) return;
    var live = ov.live;
    var c = live ? live.counts : { rules: 0, rewrites: 0, lessonsSeen: 0 };
    $("[data-ai-kpis]").innerHTML = [
      kpi("Live version", live ? "v" + live.version : "-", live ? (live.title || "") : "nothing published yet"),
      kpi("Rules", kit().num(c.rules), "extra rules the AI follows"),
      kpi("Automatic fixes", kit().num(c.rewrites), "fixed without AI or Coins"),
      kpi("Repair lessons used", kit().num(c.lessonsSeen), "already turned into rules")
    ].join("");
    renderLive();
    renderDraft();
    renderHistory();
    badge();
  }

  function renderLive() {
    var live = st.ov.live, box = $("[data-ai-live]");
    if (!live) { box.innerHTML = '<div class="ad-empty">No AI pack yet. It is created when the server starts.</div>'; return; }
    var flags = (live.pack.healer && live.pack.healer.flags) || {};
    box.innerHTML =
      '<div class="ad-inline" style="justify-content:space-between;align-items:flex-start;gap:16px">' +
      '<div style="max-width:72ch"><h3>Live now: version ' + esc(String(live.version)) + (live.title ? " · " + esc(live.title) : "") + "</h3>" +
      '<p class="ad-sub" style="margin:4px 0 10px">Published ' + esc(kit().when(live.publishedAt)) + " by " + esc(live.publishedBy || "-") +
      ". Apps download it within about 6 hours (at once when they start)." +
      (st.ov.builtinVersion ? " The app has version " + esc(String(st.ov.builtinVersion)) + " built in for when it is offline." : "") + "</p>" +
      (live.notes ? '<div style="white-space:pre-wrap;font-size:14px;line-height:1.55;margin-bottom:10px">' + esc(live.notes) + "</div>" : "") +
      '<div>' + FLAGS.map(function (f) {
        var on = flags[f[0]] !== false;
        return '<span class="ad-tag ' + (on ? "good" : "plan") + '" title="' + esc(f[1]) + '">' + esc(f[1]) + ": " + (on ? "on" : "off") + "</span>";
      }).join(" ") + "</div></div>" +
      '<div class="ad-row-actions">' +
      (st.draft ? "" : '<button class="btn btn-primary btn-sm" data-ai-start>Make changes</button>') +
      '<button class="btn btn-ghost btn-sm" data-ai-download-live>Download JSON</button></div></div>';
  }

  /* --------------------------------------------------------------- draft */
  function renderDraft() {
    var box = $("[data-ai-draft]"), d = st.draft;
    if (!d) {
      box.innerHTML =
        '<div class="ad-inline" style="justify-content:space-between;gap:16px">' +
        '<div style="max-width:72ch"><h3>Teach the AI something new</h3><p class="ad-sub" style="margin:4px 0 0">' +
        "Click <b>Make changes</b> to edit a copy of the live version, or import repair lessons: verified fixes from real repairs " +
        "become new rules in a draft. Nothing reaches users until you publish.</p></div>" +
        '<div class="ad-row-actions"><button class="btn btn-ghost btn-sm" data-ai-import>Import repair lessons</button>' +
        '<button class="btn btn-ghost btn-sm" data-ai-import-file>Import from a file…</button></div></div>';
      return;
    }
    var pack = d.pack || {}, healer = pack.healer || {}, flags = healer.flags || {};
    var problems = d.problems || [];
    box.innerHTML =
      '<div class="ad-inline" style="justify-content:space-between;align-items:flex-start;gap:12px">' +
      '<div><h3>Draft <span class="ad-tag warn">not live yet</span> <span class="ad-tag bad" data-ai-dirty' + (st.dirty ? "" : " hidden") + ">unsaved changes</span></h3>" +
      '<p class="ad-sub" style="margin:4px 0 0">Copy of version ' + esc(String(d.basedOn || "-")) + ", started " + esc(kit().since(d.createdAt)) +
      " by " + esc(d.createdBy || "-") + ". Save as often as you like; users get it only when you publish.</p></div>" +
      '<div class="ad-row-actions"><button class="btn btn-ghost btn-sm" data-ai-import>Import repair lessons</button>' +
      '<button class="btn btn-ghost btn-sm" data-ai-import-file>Import from a file…</button>' +
      '<button class="btn btn-ghost btn-sm" data-ai-discard>Throw away</button>' +
      '<button class="btn btn-ghost btn-sm" data-ai-save>Save draft</button>' +
      '<button class="btn btn-primary btn-sm" data-ai-publish>Publish…</button></div></div>' +
      (problems.length ? '<div class="ad-card" style="margin-top:12px;border-color:rgba(242,85,90,.5)"><b>Fix before publishing (' + problems.length + "):</b>" +
        '<ul style="margin:6px 0 0 18px;padding:0">' + problems.slice(0, 20).map(function (p) { return "<li>" + esc(p) + "</li>"; }).join("") + "</ul></div>" : "") +
      '<div style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.4fr);gap:12px;margin-top:14px">' +
      '<label style="display:block"><span class="ad-muted" style="font-size:13px">Title (short: what changed)</span>' +
      '<input class="input" data-ai-title maxlength="120" value="' + esc(d.title || "") + '" placeholder="e.g. Better Fabric 26 networking"></label>' +
      '<label style="display:block"><span class="ad-muted" style="font-size:13px">What changed (for you, and the default pop-up text)</span>' +
      '<textarea class="input" data-ai-notes maxlength="4000" rows="3" style="height:auto;min-height:72px;resize:vertical" placeholder="The AI now…">' + esc(d.notes || "") + "</textarea></label></div>" +
      '<div style="margin-top:12px">' + FLAGS.map(function (f) {
        return '<label class="ad-check" style="margin-right:18px"><input type="checkbox" data-ai-flag="' + f[0] + '"' + (flags[f[0]] !== false ? " checked" : "") + "> " + esc(f[1]) + "</label>";
      }).join("") + "</div>" +
      '<div class="ad-inline" style="justify-content:space-between;margin-top:18px">' +
      "<h3 style=\"margin:0\">Rules <span class=\"ad-muted\" style=\"font-weight:400\">(" + kit().num((pack.rules || []).length) + ")</span></h3>" +
      '<div class="ad-row-actions"><input class="input" type="search" data-ai-q placeholder="Search rules…" value="' + esc(st.q) + '" style="width:220px;height:34px">' +
      '<button class="btn btn-ghost btn-sm" data-ai-add>Add a rule</button></div></div>' +
      '<p class="ad-sub" style="margin:4px 0 8px">The AI reads a rule only for matching projects (loader and Minecraft version). Rules marked <span class="ad-tag warn">new</span> came from repair lessons: check the wording.</p>' +
      '<div data-ai-rules></div>' +
      '<h3 style="margin:18px 0 4px">Automatic fixes <span class="ad-muted" style="font-weight:400">(' + kit().num((healer.rewrites || []).length) + ")</span></h3>" +
      '<p class="ad-sub" style="margin:0 0 8px">Find-and-replace fixes the Auto-Healer makes on the exact line the compiler complained about, before asking the AI. Edit them in the JSON below.</p>' +
      '<div data-ai-rewrites>' + rewritesHtml(healer.rewrites || []) + "</div>" +
      '<details data-ai-json style="margin-top:16px"><summary style="cursor:pointer" class="ad-muted">Edit the whole pack as JSON (advanced)</summary>' +
      '<textarea class="input" data-ai-json-text spellcheck="false" style="width:100%;height:360px;margin-top:8px;font:12.5px/1.5 var(--mono);resize:vertical"></textarea>' +
      '<div class="ad-row-actions" style="margin-top:8px"><button class="btn btn-ghost btn-sm" data-ai-json-apply>Use this JSON</button>' +
      '<span class="ad-muted" style="font-size:13px">Then Save draft. Problems are listed above after saving.</span></div></details>';
    renderRules();
  }

  function rewritesHtml(list) {
    if (!list.length) return '<div class="ad-muted" style="font-size:14px">None.</div>';
    return list.map(function (r, i) {
      return '<div class="ad-inline" style="justify-content:space-between;border-top:1px solid var(--line);padding:8px 0;flex-wrap:nowrap">' +
        '<div style="min-width:0"><b style="font-family:var(--mono);font-size:13px">' + esc(r.id) + "</b> " +
        '<span class="ad-tag info">' + esc(scopeText(r)) + "</span>" +
        (r.note ? '<div style="font-size:13.5px;margin-top:3px">' + esc(r.note) + "</div>" : "") +
        '<div class="ad-muted" style="font:12px var(--mono);margin-top:3px;word-break:break-all">when: ' + esc(r.when_error || "") + "</div></div>" +
        '<button class="btn btn-ghost btn-sm" data-ai-rw-del="' + i + '">Remove</button></div>';
    }).join("");
  }

  function renderRules() {
    var host = $("[data-ai-rules]");
    if (!host || !st.draft) return;
    var rules = (st.draft.pack && st.draft.pack.rules) || [], q = st.q.trim().toLowerCase();
    var rows = [], order = rules.map(function (r, i) { return i; });
    // Rules imported from repair lessons first: they are the ones to check before publishing.
    order.sort(function (a, b) { return (rules[a].topic === "imported" ? 0 : 1) - (rules[b].topic === "imported" ? 0 : 1) || a - b; });
    order.forEach(function (i) {
      var r = rules[i];
      if (q && (r.id + " " + r.text + " " + scopeText(r) + (r.topic === "imported" ? " new" : "")).toLowerCase().indexOf(q) < 0) return;
      rows.push(
        '<div style="border-top:1px solid var(--line);padding:10px 0">' +
        '<div class="ad-inline" style="justify-content:space-between;flex-wrap:nowrap"><div style="min-width:0">' +
        '<b style="font-family:var(--mono);font-size:13px">' + esc(r.id) + "</b> " +
        '<span class="ad-tag info">' + esc(scopeText(r)) + "</span>" +
        (r.topic === "imported" ? ' <span class="ad-tag warn" title="' + esc(r.source || "") + '">new</span>' : "") + "</div>" +
        '<button class="btn btn-ghost btn-sm" data-ai-rule-del="' + i + '">Remove</button></div>' +
        '<textarea class="input" data-ai-rule-text="' + i + '" maxlength="700" rows="3" style="width:100%;height:auto;min-height:76px;margin-top:6px;resize:vertical">' + esc(r.text || "") + "</textarea></div>");
    });
    host.innerHTML = rows.join("") || '<div class="ad-muted" style="font-size:14px;padding:8px 0">' + (q ? "No rule matches." : "No rules yet.") + "</div>";
  }

  /* -------------------------------------------------------------- history */
  function renderHistory() {
    var list = st.ov.history || [], host = $("[data-ai-history]");
    if (!list.length) { host.innerHTML = '<div class="ad-empty">No versions yet.</div>'; return; }
    var TAG = { live: ["good", "Live"], retired: ["plan", "Old"] };
    host.innerHTML = '<div class="ad-tablewrap"><table class="ad-table" style="min-width:720px"><thead><tr>' +
      "<th>Version</th><th>Title</th><th>State</th><th>Published</th><th>Rules</th><th>Fixes</th><th>Pop-up</th><th></th></tr></thead><tbody>" +
      list.map(function (p) {
        var tag = TAG[p.state] || ["plan", p.state];
        return '<tr style="cursor:default"><td style="font-family:var(--mono)">v' + esc(String(p.version)) + "</td>" +
          "<td>" + esc(p.title || "-") + "</td>" +
          '<td><span class="ad-tag ' + tag[0] + '">' + esc(tag[1]) + "</span></td>" +
          '<td class="ad-muted">' + esc(kit().when(p.publishedAt)) + "<br>" + esc(p.publishedBy || "") + "</td>" +
          "<td>" + kit().num(p.counts.rules) + "</td><td>" + kit().num(p.counts.rewrites) + "</td>" +
          "<td>" + (p.popupSent ? people(p.popupRecipients || 0) : '<span class="ad-muted">-</span>') + "</td>" +
          '<td><div class="ad-row-actions" style="justify-content:flex-end">' +
          '<button class="btn btn-ghost btn-sm" data-ai-dl="' + esc(p.id) + '" data-version="' + esc(String(p.version)) + '">Download</button>' +
          (p.state === "live" ? "" : '<button class="btn btn-ghost btn-sm" data-ai-rollback="' + esc(String(p.version)) + '">Roll back to this</button>') +
          "</div></td></tr>";
      }).join("") + "</tbody></table></div>";
  }

  /* -------------------------------------------------------------- actions */
  function startDraft(btn) {
    return kit().run(btn, A.draft(), "Draft started: change what you need, then Publish.", "Opening").then(function (d) {
      st.draft = d; setDirty(false); render();
      var t = $("[data-ai-title]"); if (t) t.focus();
    });
  }

  function save(btn, quiet) {
    var d = st.draft;
    return kit().run(btn, A.save(d.id, d.title, d.notes, d.pack), null, "Saving").then(function (r) {
      st.draft = r; setDirty(false); renderDraft(); badge();
      if (!quiet) kit().toast(r.problems && r.problems.length ? "Saved. Fix " + plural(r.problems.length, "problem") + " before publishing." : "Draft saved");
      return r;
    });
  }
  function saveIfDirty(btn) { return st.dirty && st.draft ? save(btn, true) : Promise.resolve(st.draft); }

  function popupFields(defaults, counts) {
    return [
      { name: "send", type: "checkbox", label: "Also show users an \"AI update\" pop-up (app and website)", value: !!defaults.send },
      { name: "title", label: "Pop-up title", value: defaults.title || "", placeholder: "AI update" },
      { name: "body", type: "textarea", label: "Pop-up text", value: defaults.body || "" },
      { name: "activeDays", type: "select", label: "Who gets the pop-up", value: "30", options: AUDIENCE.map(function (a) {
        var n = counts[a[0]];
        return [String(a[0]), a[1] + (n == null ? "" : " (" + kit().num(n) + ")")];
      }) }
    ];
  }
  function audienceCounts() {
    return Promise.all(AUDIENCE.map(function (a) {
      return A.popupPreview({ activeDays: a[0] }).then(function (r) { return r.recipients; }, function () { return null; });
    })).then(function (ns) { var out = {}; AUDIENCE.forEach(function (a, i) { out[a[0]] = ns[i]; }); return out; });
  }
  function popupOf(v) {
    return { send: !!v.send, title: String(v.title || "").slice(0, 120), body: String(v.body || "").slice(0, 4000), activeDays: parseInt(v.activeDays, 10) || 0 };
  }
  function doneToast(r, verb) {
    var msg = verb + " version " + r.pack.version + ". Apps pick it up within a few hours.";
    if (r.popup) msg += " Pop-up sent to " + people(r.popup.recipients) + ".";
    kit().toast(msg);
    if (r.popupError) setTimeout(function () { kit().toast("Pop-up not sent: " + r.popupError, true); }, 2700);
  }

  function publish(btn) {
    var next = (st.ov.history && st.ov.history[0] ? st.ov.history[0].version : 0) + 1;
    if (!String(st.draft.title || "").trim()) { kit().toast("Give this version a short title first (what changed).", true); var t = $("[data-ai-title]"); if (t) t.focus(); return; }
    saveIfDirty(btn).then(function (d) {
      if (d.problems && d.problems.length) { kit().toast("Fix the problems listed in the draft first.", true); return; }
      return audienceCounts().then(function (counts) {
        return kit().ask({
          title: "Publish version " + next + "?",
          text: "\"" + d.title + "\" goes live: every app downloads it within a few hours. You can roll back at any time.",
          ok: "Publish", fields: popupFields({ title: "AI update: " + d.title, body: d.notes }, counts)
        });
      }).then(function (v) {
        if (!v) return;
        btn.disabled = true;
        return A.publish(d.id, popupOf(v)).then(function (r) {
          btn.disabled = false; doneToast(r, "Published"); st.draft = null; setDirty(false); return load(true);
        }, function (e) {
          btn.disabled = false;
          if (e && e.data && e.data.problems) { st.draft.problems = e.data.problems; renderDraft(); }
          fail(e);
        });
      });
    });
  }

  function rollback(btn, version) {
    if (st.dirty) { kit().toast("Save or throw away the draft first.", true); return; }
    audienceCounts().then(function (counts) {
      return kit().ask({
        title: "Roll back to version " + version + "?",
        text: "Version " + version + "'s rules and fixes are published again as a new version number, so every app switches back within a few hours. Your draft (if any) stays.",
        ok: "Roll back", danger: true,
        fields: popupFields({ send: false, title: "AI update", body: "We undid a recent AI change." }, counts)
      });
    }).then(function (v) {
      if (!v) return;
      return kit().run(btn, A.rollback(version, popupOf(v)), null, "Rolling back").then(function (r) {
        doneToast(r, "Rolled back as"); return load(true);
      });
    });
  }

  function importLessons(btn, bundle) {
    saveIfDirty(btn).then(function () {
      return kit().run(btn, A.importLessons(bundle), null, "Importing");
    }).then(function (r) {
      st.draft = r.draft; setDirty(false);
      if (!st.ov.drafts.length) st.ov.drafts = [r.draft];
      render();
      kit().toast(r.rulesAdded
        ? "Added " + plural(r.rulesAdded, "new rule") + " from " + plural(r.lessons, "lesson") + ". Check the wording, then Publish."
        : r.lessons ? plural(r.lessons, "lesson") + " matched rules that already exist." : "No new verified lessons: everything was already learned.");
    });
  }

  function importFile(input) {
    var file = input.files && input.files[0];
    input.value = "";
    if (!file) return;
    if (file.size > 20 * 1024 * 1024) { kit().toast("That file is too big (max 20 MB).", true); return; }
    file.text().then(function (text) {
      var data;
      try { data = JSON.parse(text); } catch (e) { kit().toast("That is not a JSON file. Export repair lessons as JSON.", true); return; }
      importLessons($("[data-ai-import-file]"), data);
    });
  }

  function addRule() {
    kit().ask({
      title: "Add a rule",
      text: "Write it as an instruction to the AI, e.g. \"On NeoForge 26.1+ register block items with registerSimpleBlockItem\".",
      ok: "Add",
      fields: [
        { name: "text", type: "textarea", label: "Rule" },
        { name: "loaders", type: "select", label: "Project type", value: "", options: [["", "All"]].concat(Object.keys(LOADER).map(function (k) { return [k, LOADER[k]]; })) },
        { name: "mc_min", label: "From Minecraft version (optional)", placeholder: "e.g. 26.1" },
        { name: "mc_max", label: "Up to Minecraft version (optional)", placeholder: "e.g. 26.3" }
      ]
    }).then(function (v) {
      if (!v || !String(v.text || "").trim()) return;
      var rules = st.draft.pack.rules = st.draft.pack.rules || [];
      var base = "rule-" + String(v.text).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40), id = base, n = 2;
      while (rules.some(function (r) { return r.id === id; })) id = base + "-" + n++;
      var rule = { id: id || "rule-" + Date.now(), text: String(v.text).trim().replace(/\s+/g, " ").slice(0, 700), topic: "admin" };
      if (v.loaders) rule.loaders = [v.loaders];
      if (String(v.mc_min || "").trim()) rule.mc_min = String(v.mc_min).trim();
      if (String(v.mc_max || "").trim()) rule.mc_max = String(v.mc_max).trim();
      rules.unshift(rule);
      setDirty(true); renderDraft();
    });
  }

  function discard(btn) {
    kit().ask({ title: "Throw this draft away?", text: "The live version is not touched. Imported lessons can be imported again.", ok: "Throw away", danger: true })
      .then(function (v) {
        if (!v) return;
        return kit().run(btn, A.discard(st.draft.id), "Draft thrown away", "Removing").then(function () {
          st.draft = null; setDirty(false); return load(true);
        });
      });
  }

  /* --------------------------------------------------------------- wiring */
  document.addEventListener("click", function (e) {
    var t = e.target.closest && e.target.closest("[data-ai-start],[data-ai-download-live],[data-ai-save],[data-ai-publish],[data-ai-discard]," +
      "[data-ai-import],[data-ai-import-file],[data-ai-add],[data-ai-rule-del],[data-ai-rw-del],[data-ai-json-apply],[data-ai-dl],[data-ai-rollback],[data-ai-refresh]");
    if (!t || !$("[data-view=\"ai\"]").contains(t)) return;
    var d = st.draft;
    if (t.hasAttribute("data-ai-refresh")) { if (st.dirty) kit().toast("You have unsaved changes: save the draft first.", true); else load(true); }
    else if (t.hasAttribute("data-ai-start")) startDraft(t);
    else if (t.hasAttribute("data-ai-download-live")) download(st.ov.live.pack, st.ov.live.version);
    else if (t.hasAttribute("data-ai-save")) save(t);
    else if (t.hasAttribute("data-ai-publish")) publish(t);
    else if (t.hasAttribute("data-ai-discard")) discard(t);
    else if (t.hasAttribute("data-ai-import")) importLessons(t, null);
    else if (t.hasAttribute("data-ai-import-file")) $("[data-ai-file]").click();
    else if (t.hasAttribute("data-ai-add")) addRule();
    else if (t.hasAttribute("data-ai-rule-del")) { d.pack.rules.splice(+t.getAttribute("data-ai-rule-del"), 1); setDirty(true); renderDraft(); }
    else if (t.hasAttribute("data-ai-rw-del")) { d.pack.healer.rewrites.splice(+t.getAttribute("data-ai-rw-del"), 1); setDirty(true); renderDraft(); }
    else if (t.hasAttribute("data-ai-json-apply")) {
      try { d.pack = JSON.parse($("[data-ai-json-text]").value); } catch (err) { kit().toast("That JSON has a mistake: " + err.message, true); return; }
      setDirty(true); renderDraft(); kit().toast("JSON applied. Save the draft to check it.");
    }
    else if (t.hasAttribute("data-ai-dl")) {
      kit().run(t, A.get(t.getAttribute("data-ai-dl")), null, "Loading").then(function (p) { download(p.pack, p.version); });
    }
    else if (t.hasAttribute("data-ai-rollback")) rollback(t, parseInt(t.getAttribute("data-ai-rollback"), 10));
  });

  document.addEventListener("input", function (e) {
    var t = e.target, d = st.draft;
    if (!d || !t.closest || !t.closest("[data-ai-draft]")) return;
    if (t.hasAttribute("data-ai-title")) { d.title = t.value; setDirty(true); }
    else if (t.hasAttribute("data-ai-notes")) { d.notes = t.value; setDirty(true); }
    else if (t.hasAttribute("data-ai-rule-text")) { d.pack.rules[+t.getAttribute("data-ai-rule-text")].text = t.value; setDirty(true); }
    else if (t.hasAttribute("data-ai-q")) { st.q = t.value; renderRules(); }
  });

  document.addEventListener("change", function (e) {
    var t = e.target;
    if (t.hasAttribute && t.hasAttribute("data-ai-file")) { importFile(t); return; }
    if (t.hasAttribute && t.hasAttribute("data-ai-flag") && st.draft) {
      var healer = st.draft.pack.healer = st.draft.pack.healer || {};
      healer.flags = healer.flags || {};
      healer.flags[t.getAttribute("data-ai-flag")] = t.checked;
      setDirty(true);
    }
  });

  document.addEventListener("toggle", function (e) {
    if (e.target.hasAttribute && e.target.hasAttribute("data-ai-json") && e.target.open && st.draft) {
      $("[data-ai-json-text]").value = JSON.stringify(st.draft.pack, null, 2);
    }
  }, true);

  window.addEventListener("beforeunload", function (e) {
    if (st.dirty) { e.preventDefault(); e.returnValue = ""; }
  });

  MCA.adminAi = { load: load };
})();
