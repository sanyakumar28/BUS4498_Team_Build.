// ShiftMatch website. Plain JavaScript, no build step. All user/agent text is rendered with
// textContent (never innerHTML), so text in notes or requests can't inject anything.
(() => {
  const cfg = window.SHIFTMATCH_CONFIG;
  const sb = window.supabase.createClient(cfg.supabaseUrl, cfg.publishableKey);
  const app = document.getElementById("app");
  const tabsEl = document.getElementById("tabs");
  const whoEl = document.getElementById("who");
  const signoutBtn = document.getElementById("signout");
  const toastEl = document.getElementById("toast");

  const DAYS = ["", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  const PRICES = { "claude-haiku-5-5": [0.10, 0.50], "claude-sonnet-5-5": [2, 10] }; // $ per 1M tokens in/out
  const state = { me: null, view: "request", review: null, focus: null, draftPrefill: null, draftId: null };

  // ---------------------------------------------------------------- tiny helpers
  function h(tag, attrs = {}, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === undefined || v === null || v === false) continue;
      if (k === "class") el.className = v;
      else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
      else if (k === "text") el.textContent = v;
      else el.setAttribute(k, v === true ? "" : v);
    }
    for (const kid of kids.flat()) {
      if (kid === null || kid === undefined || kid === false) continue;
      el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
    }
    return el;
  }
  const clear = (el) => { while (el.firstChild) el.removeChild(el.firstChild); };
  function toast(msg) {
    toastEl.textContent = msg; toastEl.hidden = false;
    clearTimeout(toast._t); toast._t = setTimeout(() => (toastEl.hidden = true), 3500);
  }
  const toMin = (t) => { const [a, b] = String(t).slice(0, 5).split(":").map(Number); return a * 60 + b; };
  function t12(t) { const m = toMin(t), hh = Math.floor(m / 60), mm = m % 60; return `${((hh + 11) % 12) + 1}:${String(mm).padStart(2, "0")}${hh < 12 ? "am" : "pm"}`; }
  function weekdayOf(date) { const d = new Date(`${date}T12:00:00Z`).getUTCDay(); return d === 0 ? 7 : d; }
  function prettyDate(date) { const d = new Date(`${date}T12:00:00Z`); return `${DAYS[weekdayOf(date)].slice(0, 3)}, ${d.toLocaleString("en-US", { month: "short", timeZone: "UTC" })} ${d.getUTCDate()}`; }
  function todayLA() { return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles" }).format(new Date()); }
  const STATUS = {
    recommended: ["Waiting for your approval", "gold"], sent: ["Sent to coworkers", "ok"], covered: ["Covered", "ok"], declined: ["Everyone declined", "warn"], cancelled: ["Cancelled", ""],
    returned: ["Returned", "bad"], no_eligible: ["No one eligible", "warn"], needs_info: ["Needs info", "warn"], failed: ["Send failed", "bad"],
  };
  const pill = (status) => { const [t, c] = STATUS[status] || [status, ""]; return h("span", { class: `pill ${c}`, text: t }); };
  function spinnerBtn(btn, label) { btn.disabled = true; clear(btn); btn.append(h("span", { class: "spinner", "aria-hidden": "true" }), label); }

  async function callAgent(body) {
    const { data: { session } } = await sb.auth.getSession();
    const res = await fetch(cfg.supabaseUrl + cfg.agentPath, {
      method: "POST",
      headers: { apikey: cfg.publishableKey, "Content-Type": "application/json", ...(session ? { "x-user-token": session.access_token } : {}) },
      body: JSON.stringify(body),
    });
    let data; try { data = await res.json(); } catch { data = { ok: false, reasons: [`The agent returned an unreadable answer (HTTP ${res.status}).`] }; }
    return data;
  }
  function notice(kind, title, items = []) {
    return h("div", { class: `notice ${kind}` }, title ? h("strong", { text: title }) : null, items.length ? h("ul", {}, items.map((t) => h("li", { text: t }))) : null);
  }

  // ---------------------------------------------------------------- sign-in and navigation
  async function start() {
    const { data: { session } } = await sb.auth.getSession();
    if (!session) return renderSignIn();
    const { data, error } = await sb.rpc("my_profile");
    if (error || !data || !data.length) {
      renderSignIn("This account isn't linked to an active Peer Advisor. Ask the Peer Advisor lead to add you.");
      await sb.auth.signOut(); return;
    }
    state.me = data[0];
    whoEl.hidden = false; signoutBtn.hidden = false;
    whoEl.textContent = `${state.me.first_name}${state.me.is_lead ? " · Lead" : ""}`;
    // A link from a notification email (#open-<request id>) opens that request on Shifts to cover.
    const link = /^#open-([0-9a-f-]{36})$/i.exec(location.hash);
    if (link) { state.view = "open"; state.focus = link[1]; history.replaceState(null, "", location.pathname + location.search); }
    renderTabs(); go(state.view);
  }
  signoutBtn.addEventListener("click", async () => { await sb.auth.signOut(); location.reload(); });

  function renderTabs() {
    clear(tabsEl); tabsEl.hidden = false;
    const tabs = [["request", "Request coverage"], ["mine", "My requests"], ["open", "Shifts to cover"], ["availability", "My availability"], ["team", "Team schedule"]];
    if (state.me.is_lead) tabs.push(["schedule", "Build schedule"], ["lead", "Lead dashboard"], ["notes", "Notes"], ["settings", "Settings"]);
    for (const [id, label] of tabs) {
      const btn = h("button", { "aria-current": state.view === id ? "page" : null, onclick: () => go(id) }, label);
      tabsEl.append(btn);
      if (id === "open") sb.rpc("my_coverage_offers").then(({ data }) => {
        const n = (data || []).filter((o) => o.offer_status === "pending" && o.request_status === "sent").length;
        if (n) btn.textContent = `${label} (${n})`;
      });
    }
  }
  function go(view) {
    state.view = view; renderTabs(); clear(app);
    ({ request: renderRequest, mine: renderMine, lead: renderLead, notes: renderNotes, settings: renderSettings, review: renderReview, open: renderOpen, schedule: renderSchedule, availability: renderAvailability, team: renderTeam }[view] || renderRequest)();
    window.scrollTo(0, 0);
  }

  function renderSignIn(msg) {
    tabsEl.hidden = true; whoEl.hidden = true; signoutBtn.hidden = true; clear(app);
    const email = h("input", { type: "email", autocomplete: "username", required: true });
    const pw = h("input", { type: "password", autocomplete: "current-password", required: true });
    const err = h("div");
    const btn = h("button", { class: "btn primary", type: "submit", text: "Sign in" });
    const form = h("form", { class: "card signin", onsubmit: async (e) => {
      e.preventDefault(); spinnerBtn(btn, "Signing in…"); clear(err);
      const { error } = await sb.auth.signInWithPassword({ email: email.value.trim(), password: pw.value });
      if (error) { err.append(notice("bad", "Couldn't sign in", [error.message])); btn.disabled = false; btn.textContent = "Sign in"; return; }
      start();
    } },
      h("h1", { text: "Sign in" }),
      h("p", { class: "sub", text: "OCOB Peer Advisors: find coverage for a shift in a few taps." }),
      msg ? notice("warn", msg) : null,
      h("label", { class: "field" }, "Email", email),
      h("label", { class: "field" }, "Password", pw),
      err, btn,
      h("p", { class: "meta", text: "Accounts are created by the Peer Advisor lead; there is no public sign-up." }));
    app.append(form);
  }

  // ---------------------------------------------------------------- request coverage (T5 -> T6)
  async function renderRequest() {
    const pre = state.draftPrefill; state.draftPrefill = null; state.draftId = pre ? pre.id : null;
    app.append(h("h1", { text: "Request coverage" }), h("p", { class: "sub", text: "Pick the date and your shift. ShiftMatch checks who is free and writes a short request message. Nothing is sent until you approve it." }));
    const { data: shifts } = await sb.from("shifts").select("weekday, start_time, end_time").eq("advisor_id", state.me.id).order("weekday").order("start_time");
    const mine = shifts || [];
    app.append(h("div", { class: "card" }, h("h2", { text: "Your weekly shifts" }),
      mine.length ? h("div", { class: "row" }, mine.map((s) => h("span", { class: "pill brand", text: `${DAYS[s.weekday].slice(0, 3)} ${t12(s.start_time)}–${t12(s.end_time)}` })))
        : h("p", { class: "meta", text: "You have no shifts in the current term schedule." })));

    const date = h("input", { type: "date", min: todayLA(), required: true });
    const pick = h("div", { class: "shift-pick" }, h("p", { class: "meta", text: "Choose a date to see your shifts that day." }));
    const partialStart = h("input", { type: "time", step: 600 }); // optional: start coverage partway through the shift
    const partial = h("input", { type: "time", step: 600 }); // 10-minute steps: shifts end at :20 and :50
    const reason = h("input", { type: "text", maxlength: 200, placeholder: "e.g. midterm review session (optional)" });
    const out = h("div");
    const btn = h("button", { class: "btn primary", type: "submit", text: "Find coverage" });
    const saveDraft = h("button", { class: "btn", type: "button", text: "Save draft" });
    saveDraft.addEventListener("click", async () => {
      if (!date.value && !reason.value.trim()) { toast("Add a date or a reason first."); return; }
      const chosen = pick.querySelector("input[name=shift]:checked");
      const row = { advisor_id: state.me.id, shift_date: date.value || null, shift_start: chosen ? chosen.value : null, part_start: partialStart.value || null, part_end: partial.value || null, reason: reason.value.trim() || null, updated_at: new Date().toISOString() };
      const { error } = await (state.draftId ? sb.from("coverage_drafts").update(row).eq("id", state.draftId) : sb.from("coverage_drafts").insert(row));
      if (error) { toast(`Couldn't save the draft: ${error.message}`); return; }
      state.draftId = null; toast("Draft saved. Find it under My requests."); go("mine");
    });
    date.addEventListener("change", () => {
      clear(pick);
      if (!date.value) return;
      const wd = weekdayOf(date.value);
      const day = mine.filter((s) => s.weekday === wd);
      if (!day.length) { pick.append(h("p", { class: "meta", text: `You don't have a shift on ${DAYS[wd]}s. You can still submit; ShiftMatch will tell you what's wrong.` })); return; }
      day.forEach((s, i) => pick.append(h("label", {}, h("input", { type: "radio", name: "shift", value: s.start_time.slice(0, 5), "data-end": s.end_time.slice(0, 5), checked: i === 0 }), `${t12(s.start_time)}–${t12(s.end_time)}`)));
    });
    const form = h("form", { class: "card", onsubmit: async (e) => {
      e.preventDefault(); clear(out);
      const chosen = pick.querySelector("input[name=shift]:checked");
      const from = partialStart.value || (chosen ? chosen.value : "");
      if ((partialStart.value || partial.value) && !(partialStart.value && partial.value)) {
        out.append(notice("warn", "Add both times", ["For partial coverage, enter both the start time and the end time. Leave both blank to cover the whole shift."])); return;
      }
      if (chosen && partialStart.value && partial.value) {
        const shiftEnd = chosen.getAttribute("data-end");
        const to = partial.value;
        if (from < chosen.value || from >= shiftEnd) { out.append(notice("warn", "Check the start time", [`The start time must be during the shift you picked (${t12(chosen.value)}–${t12(shiftEnd)}).`])); return; }
        if (to <= from) { out.append(notice("warn", "Check the end time", ["The end time must be after the start time."])); return; }
      }
      spinnerBtn(btn, "Checking who's free…");
      const res = await callAgent({ action: "request", shift_date: date.value || undefined, start_time: from || undefined, end_time: partial.value || undefined, reason: reason.value.trim() });
      btn.disabled = false; btn.textContent = "Find coverage";
      if (res.ok && res.status === "recommended" && res.request_id) {
        if (state.draftId) { await sb.from("coverage_drafts").delete().eq("id", state.draftId); state.draftId = null; }
        state.review = { request_id: res.request_id, ...res }; go("review"); return;
      }
      const kind = res.status === "no_eligible" || res.status === "needs_info" || res.status === "limit" ? "warn" : "bad";
      out.append(notice(kind, res.status === "no_eligible" ? "No one is free for that shift" : res.status === "needs_info" ? "ShiftMatch needs one more detail" : "ShiftMatch couldn't take this request", res.reasons || []));
      if (res.looked_at?.length) out.append(checkedList(res.looked_at));
    } },
      h("label", { class: "field" }, "Date", date),
      h("div", { class: "field" }, h("strong", { text: "Which shift?" }), pick),
      h("div", { class: "field" }, h("strong", { text: "Only part of the shift?" }), h("span", { class: "hint", text: "Leave both blank to cover the whole shift. If you only need part of it, enter the start and end of the time you need covered." }),
        h("div", { class: "row" }, h("label", {}, "Start time", partialStart), h("label", {}, "End time", partial))),
      h("label", { class: "field" }, "Reason (optional)", h("span", { class: "hint", text: "A few words coworkers will see in the request." }), reason),
      h("div", { class: "actions" }, btn, saveDraft), out);
    app.append(form);
    if (pre) {
      if (pre.shift_date) { date.value = pre.shift_date; date.dispatchEvent(new Event("change")); }
      if (pre.shift_start) { const radio = pick.querySelector(`input[name=shift][value="${pre.shift_start.slice(0, 5)}"]`); if (radio) radio.checked = true; }
      if (pre.part_start) partialStart.value = pre.part_start.slice(0, 5);
      if (pre.part_end) partial.value = pre.part_end.slice(0, 5);
      if (pre.reason) reason.value = pre.reason;
    }
  }

  function checkedList(items) {
    return h("details", { class: "checked" }, h("summary", { text: "What ShiftMatch checked" }), h("ul", {}, items.map((t) => h("li", { text: t }))));
  }

  // ---------------------------------------------------------------- review: the human checkpoint (T7)
  async function openReview(requestId) {
    const { data: r } = await sb.from("coverage_requests").select("*").eq("id", requestId).single();
    if (!r) { toast("Couldn't load that request."); return; }
    state.review = {
      request_id: r.id, shift: { date: r.shift_date, label: `${prettyDate(r.shift_date)}, ${t12(r.start_time)}–${t12(r.end_time)}` },
      recommendations: r.recommendations, draft: { body: r.draft_body, recipients: (r.recommendations || []).slice(0, 3).map((x) => x.advisor_id) },
      flags: r.flags, looked_at: r.looked_at, reasons: [r.status_reason], eligible_count: r.eligible_count, model: r.model,
    };
    go("review");
  }

  function renderReview() {
    const rv = state.review;
    if (!rv) return go("request");
    app.append(h("h1", { text: "Review before sending" }), h("p", { class: "sub", text: `${rv.shift.label}. Choose who gets the request and edit the message. Nothing is sent until you click Send request.` }));
    if (rv.flags?.length) app.append(notice("warn", "ShiftMatch flagged", rv.flags));

    const recCard = h("div", { class: "card" }, h("h2", { text: `Who could cover (${rv.eligible_count ?? rv.recommendations.length} free)` }),
      h("p", { class: "meta", text: "Ranked by ShiftMatch's AI with a reason for each. Unchecking someone is fine; a short reason helps ShiftMatch learn." }));
    const checks = [];
    for (const r of rv.recommendations) {
      const cb = h("input", { type: "checkbox", value: r.advisor_id, checked: rv.draft.recipients.includes(r.advisor_id) });
      const why = h("input", { type: "text", maxlength: 160, placeholder: "Why not them? (optional, e.g. at a conference that week)" });
      const removal = h("label", { class: "removal", hidden: cb.checked || rv.draft.recipients.length === 0 ? true : null }, why);
      const wasDrafted = rv.draft.recipients.includes(r.advisor_id);
      cb.addEventListener("change", () => { removal.hidden = cb.checked || !wasDrafted; });
      checks.push({ r, cb, why, wasDrafted });
      recCard.append(h("label", { class: "rec" }, cb, h("span", { class: "name", text: `${r.rank}. ${r.first_name}` }), h("span", { class: "why", text: r.reason }), removal));
    }
    if (rv.looked_at?.length) recCard.append(checkedList(rv.looked_at));
    app.append(recCard);

    const body = h("textarea", {}); body.value = rv.draft.body.replace(/^DRAFT FOR REVIEW\s*/i, "");
    const instr = h("input", { type: "text", maxlength: 200, placeholder: "e.g. shorter, and offer to swap my Tuesday shift" });
    const redraftBtn = h("button", { class: "btn small", type: "button", text: "Rewrite with ShiftMatch" });
    redraftBtn.addEventListener("click", async () => {
      if (!instr.value.trim()) { toast("Type what to change first."); return; }
      spinnerBtn(redraftBtn, "Rewriting…");
      const res = await callAgent({ action: "redraft", request_id: rv.request_id, instruction: instr.value.trim(), recipients: checks.filter((c) => c.cb.checked).map((c) => c.r.advisor_id), body: body.value });
      redraftBtn.disabled = false; redraftBtn.textContent = "Rewrite with ShiftMatch";
      if (res.ok && res.draft) { body.value = res.draft.body; instr.value = ""; toast("Draft rewritten. Review it before sending."); if (res.flags?.length) toast(res.flags.join(" ")); }
      else toast((res.reasons || ["Couldn't rewrite."]).join(" "));
    });
    app.append(h("div", { class: "card" }, h("h2", { text: "Request message" }),
      h("p", { class: "meta", text: "Each coworker you choose sees this in ShiftMatch, on their Shifts to cover tab, and can accept or decline. They also get a short email with a link." }),
      h("label", { class: "field" }, "Message", body),
      h("label", { class: "field" }, "Ask ShiftMatch to change it", instr), redraftBtn));

    const out = h("div");
    const approve = h("button", { class: "btn primary", type: "button", text: "Send request" });
    const cancel = h("button", { class: "btn", type: "button", text: "Cancel, send nothing" });
    approve.addEventListener("click", async () => {
      const recipients = checks.filter((c) => c.cb.checked).map((c) => c.r.advisor_id);
      if (!recipients.length) { toast("Choose at least one coworker."); return; }
      if (!body.value.trim()) { toast("The message can't be empty."); return; }
      const names = checks.filter((c) => c.cb.checked).map((c) => c.r.first_name).join(", ");
      // Two-tap confirm inside the page (pop-up dialogs are unreliable on phones and in some browsers).
      if (approve.dataset.armed !== names) {
        approve.dataset.armed = names; approve.textContent = `Tap again to send to ${names}`;
        clearTimeout(approve._t); approve._t = setTimeout(() => { delete approve.dataset.armed; approve.textContent = "Send request"; }, 8000);
        return;
      }
      delete approve.dataset.armed; clearTimeout(approve._t);
      spinnerBtn(approve, "Sending…"); cancel.disabled = true; clear(out);
      const removed = checks.filter((c) => c.wasDrafted && !c.cb.checked && c.why.value.trim()).map((c) => ({ advisor_id: c.r.advisor_id, reason: c.why.value.trim() }));
      const res = await callAgent({ action: "approve", request_id: rv.request_id, recipients, body: body.value.trim(), removed });
      if (res.ok && res.status === "sent") { state.review = null; toast("Request sent! Coworkers can accept or decline in ShiftMatch."); go("mine"); return; }
      approve.disabled = false; approve.textContent = "Send request"; cancel.disabled = false;
      out.append(notice("bad", "Not sent", res.reasons || []));
      if (res.manual) out.append(h("div", { class: "notice info" }, h("strong", { text: "Send it yourself:" }), h("p", { text: `To: ${res.manual.to.join(", ")}` })));
    });
    cancel.addEventListener("click", async () => {
      if (cancel.dataset.armed !== "1") {
        cancel.dataset.armed = "1"; cancel.textContent = "Tap again to cancel (nothing is sent)";
        setTimeout(() => { delete cancel.dataset.armed; cancel.textContent = "Cancel, send nothing"; }, 8000);
        return;
      }
      const res = await callAgent({ action: "cancel", request_id: rv.request_id });
      if (res.ok) { state.review = null; toast("Cancelled. Nothing was sent."); go("mine"); } else toast((res.reasons || []).join(" "));
    });
    app.append(h("div", { class: "card" }, h("div", { class: "actions" }, approve, cancel), out));
  }

  // ---------------------------------------------------------------- shifts to cover: requests sent to me (accept or decline)
  function nowMinLA() {
    const [hh, mm] = new Intl.DateTimeFormat("en-GB", { timeZone: "America/Los_Angeles", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date()).split(":").map(Number);
    return hh * 60 + mm;
  }
  async function renderOpen() {
    app.append(h("h1", { text: "Shifts to cover" }), h("p", { class: "sub", text: "Coworkers who can't work a shift have asked you to cover it. Accept to take the shift, or decline. Nothing changes until you choose." }));
    const wrap = h("div", { class: "card" }, h("p", { class: "meta", text: "Loading…" }));
    app.append(wrap);
    const { data, error } = await sb.rpc("my_coverage_offers");
    clear(wrap);
    if (error) { wrap.append(notice("bad", "Couldn't load your requests", [error.message])); return; }
    const focus = state.focus; state.focus = null;
    const today = todayLA(), nowMin = nowMinLA();
    const view = (data || []).map((o) => {
      const past = o.shift_date < today || (o.shift_date === today && toMin(o.start_time) <= nowMin);
      return { o, past, actionable: o.offer_status === "pending" && o.request_status === "sent" && !past };
    }).sort((a, b) => Number(b.actionable) - Number(a.actionable));
    if (!view.length) { wrap.append(h("p", { class: "meta", text: "No one has asked you to cover a shift yet. When someone does, it appears here and you get an email with a link." })); return; }
    if (focus && !view.some((v) => v.o.request_id === focus)) wrap.append(notice("warn", "That request isn't available to you", ["It may have been sent to someone else or no longer exists."]));
    for (const { o, past, actionable } of view) {
      const label = `${prettyDate(o.shift_date)}, ${t12(o.start_time)}–${t12(o.end_time)}`;
      let pillEl;
      if (actionable) pillEl = h("span", { class: "pill gold", text: "Waiting for you" });
      else if (o.offer_status === "accepted") pillEl = h("span", { class: "pill ok", text: "You're covering this" });
      else if (o.offer_status === "declined") pillEl = h("span", { class: "pill", text: "You declined" });
      else if (o.request_status === "covered") pillEl = h("span", { class: "pill", text: `Covered by ${o.covered_by_first_name || "a coworker"}` });
      else if (o.request_status === "cancelled") pillEl = h("span", { class: "pill", text: "Withdrawn" });
      else pillEl = h("span", { class: "pill", text: past ? "Expired" : "Closed" });
      const item = h("div", { class: `list-item${o.request_id === focus ? " focus" : ""}` },
        h("div", { class: "row" }, h("strong", { class: "grow", text: `${o.requester_first_name} needs coverage` }), pillEl),
        h("div", { class: "meta", text: label }),
        o.message ? h("p", { class: "offer-msg", text: o.message }) : null);
      if (actionable) {
        const accept = h("button", { class: "btn small primary", type: "button", text: "I can cover this" });
        const decline = h("button", { class: "btn small", type: "button", text: "Decline" });
        const out = h("div");
        const send = async (response, btn, doing) => {
          clear(out); accept.disabled = true; decline.disabled = true; spinnerBtn(btn, doing);
          const res = await callAgent({ action: "respond", request_id: o.request_id, response });
          if (res.ok && (res.status === "accepted" || res.status === "declined")) { toast((res.reasons || []).join(" ")); go("open"); return; }
          out.append(notice("bad", "Couldn't save your answer", res.reasons || []));
          setTimeout(() => go("open"), 2500);
        };
        accept.addEventListener("click", () => {
          // two-tap confirm inside the page: accepting means you are working that shift
          if (accept.dataset.armed !== "1") {
            accept.dataset.armed = "1"; accept.textContent = `Tap again to take ${label}`;
            setTimeout(() => { delete accept.dataset.armed; accept.textContent = "I can cover this"; }, 8000); return;
          }
          send("accept", accept, "Saving…");
        });
        decline.addEventListener("click", () => send("decline", decline, "Saving…"));
        item.append(h("div", { class: "actions" }, accept, decline), out);
      }
      wrap.append(item);
      if (o.request_id === focus) setTimeout(() => item.scrollIntoView({ block: "center" }), 50);
    }
  }

  // ---------------------------------------------------------------- my requests (memory across sessions)
  async function renderMine() {
    app.append(h("h1", { text: "My requests" }), h("p", { class: "sub", text: "Requests you've sent, who has answered, and your saved drafts. ShiftMatch remembers who covered and spreads future requests around." }));
    const card = h("div", { class: "card" }, h("p", { class: "meta", text: "Loading…" }));
    app.append(card);
    const [{ data: reqs }, { data: offers }, { data: people }] = await Promise.all([
      sb.from("coverage_requests").select("*").eq("requester_id", state.me.id).order("created_at", { ascending: false }).limit(30),
      sb.from("coverage_offers").select("request_id, advisor_id, status"),
      sb.from("advisors").select("id, first_name").eq("active", true).order("first_name"),
    ]);
    clear(card);
    const { data: drafts } = await sb.from("coverage_drafts").select("*").eq("advisor_id", state.me.id).order("updated_at", { ascending: false });
    if (drafts?.length) {
      const dc = h("div", { class: "card" }, h("h2", { text: "Saved drafts" }), h("p", { class: "meta", text: "Not sent yet. ShiftMatch checks nothing until you press Find coverage." }));
      for (const d of drafts) {
        const label = d.shift_date ? `${prettyDate(d.shift_date)}${d.shift_start ? `, ${t12(d.shift_start)}` : ""}${d.part_start && d.part_end ? ` (only ${t12(d.part_start)}–${t12(d.part_end)})` : ""}` : "No date yet";
        dc.append(h("div", { class: "list-item" }, h("div", { class: "row" }, h("strong", { class: "grow", text: label }), h("span", { class: "pill", text: "Draft" })),
          d.reason ? h("div", { class: "meta", text: d.reason }) : null,
          h("div", { class: "actions" },
            h("button", { class: "btn small primary", onclick: () => { state.draftPrefill = d; go("request"); }, text: "Continue" }),
            h("button", { class: "btn small", onclick: async () => { await sb.from("coverage_drafts").delete().eq("id", d.id); go("mine"); }, text: "Delete" }))));
      }
      card.before(dc);
    }
    if (!reqs?.length) { card.append(h("p", { class: "meta", text: "No requests yet." })); return; }
    const nameOf = new Map((people || []).map((p) => [p.id, p.first_name]));
    const OFFER_WORD = { pending: "waiting", accepted: "accepted", declined: "declined", closed: "closed" };
    const offersBy = new Map();
    for (const o of offers || []) offersBy.set(o.request_id, [...(offersBy.get(o.request_id) || []), o]);
    for (const r of reqs) {
      const offerLine = (offersBy.get(r.id) || []).map((o) => `${nameOf.get(o.advisor_id) || "?"}: ${OFFER_WORD[o.status] || o.status}`).join(" · ");
      const item = h("div", { class: "list-item" },
        h("div", { class: "row" }, h("strong", { class: "grow", text: `${prettyDate(r.shift_date)}, ${t12(r.start_time)}–${t12(r.end_time)}` }), pill(r.status)),
        h("div", { class: "meta", text: offerLine ? `Asked: ${offerLine}` : (r.status_reason || "") }));
      if (r.status === "covered") item.append(h("div", { class: "meta", text: `Covered by ${nameOf.get(r.covered_by) || "a coworker"}` }));
      if (r.status === "sent") {
        const withdraw = h("button", { class: "btn small", text: "Withdraw request" });
        withdraw.addEventListener("click", async () => {
          if (withdraw.dataset.armed !== "1") { withdraw.dataset.armed = "1"; withdraw.textContent = "Tap again to withdraw"; setTimeout(() => { delete withdraw.dataset.armed; withdraw.textContent = "Withdraw request"; }, 8000); return; }
          const res = await callAgent({ action: "cancel", request_id: r.id });
          toast((res.reasons || []).join(" ")); if (res.ok) go("mine");
        });
        item.append(h("div", { class: "actions" }, withdraw));
      }
      if (r.status === "recommended") item.append(h("div", { class: "actions" }, h("button", { class: "btn small primary", onclick: () => openReview(r.id), text: "Review & send" })));
      if (["sent", "recommended"].includes(r.status)) {
        if (r.covered_recorded_at) item.append(h("div", { class: "meta", text: r.covered_by ? `Covered by ${nameOf.get(r.covered_by) || "a coworker"}` : "Recorded: no one covered" }));
        else {
          const sel = h("select", {}, h("option", { value: "", text: "Who covered it?" }), (people || []).filter((p) => p.id !== state.me.id).map((p) => h("option", { value: p.id, text: p.first_name })), h("option", { value: "none", text: "No one covered" }));
          const save = h("button", { class: "btn small", text: "Save" });
          save.addEventListener("click", async () => {
            if (!sel.value) return toast("Pick who covered first.");
            const res = await callAgent({ action: "record_outcome", request_id: r.id, covered_by: sel.value === "none" ? null : sel.value });
            toast((res.reasons || []).join(" ")); if (res.ok) go("mine");
          });
          item.append(h("div", { class: "row", style: "margin-top:8px" }, h("div", { class: "grow" }, sel), save));
        }
      }
      const reportSlot = h("div", { style: "margin-top:6px" });
      reportSlot.append(h("button", { class: "btn small", onclick: () => reportProblem("coverage_request", r.id, reportSlot), text: "Report a problem" }));
      item.append(reportSlot);
      card.append(item);
    }
  }

  function reportProblem(type, id, slot) {
    clear(slot);
    const note = h("input", { type: "text", maxlength: 2000, placeholder: "What went wrong? A lead will review it (blame-free)." });
    const send = h("button", { class: "btn small primary", text: "Send report" });
    send.addEventListener("click", async () => {
      if (!note.value.trim()) return toast("Describe the problem first.");
      send.disabled = true;
      const { error } = await sb.from("problem_reports").insert({ record_type: type, record_id: String(id), note: note.value.trim().slice(0, 2000) });
      clear(slot); slot.append(h("span", { class: "meta", text: error ? `Couldn't save: ${error.message}` : "Thanks, reported to the lead." }));
    });
    slot.append(h("div", { class: "row" }, h("div", { class: "grow" }, note), send));
    note.focus();
  }

  // ---------------------------------------------------------------- lead pages
  async function renderLead() {
    app.append(h("h1", { text: "Lead dashboard" }), h("p", { class: "sub", text: "Every request, what it cost, and anything reported." }));
    const [{ data: runs }, { data: reqs }, { data: reports }, { data: lessons }, { data: people }] = await Promise.all([
      sb.from("agent_runs").select("*").gte("created_at", new Date(Date.now() - 7 * 864e5).toISOString()).order("created_at", { ascending: false }).limit(500),
      sb.from("coverage_requests").select("*").order("created_at", { ascending: false }).limit(50),
      sb.from("problem_reports").select("*").order("created_at", { ascending: false }).limit(30),
      sb.from("lessons").select("*").order("created_at", { ascending: false }).limit(50),
      sb.from("advisors").select("id, first_name"),
    ]);
    const nameOf = new Map((people || []).map((p) => [p.id, p.first_name]));
    const ai = (runs || []).filter((r) => r.ai_called && r.model);
    const cost = ai.reduce((t, r) => { const p = PRICES[r.model] || [0, 0]; return t + (r.input_tokens * p[0] + r.output_tokens * p[1]) / 1e6; }, 0);
    const avg = ai.length ? ai.reduce((t, r) => t + r.ms, 0) / ai.length / 1000 : 0;
    app.append(h("div", { class: "card" }, h("h2", { text: "Last 7 days" }), h("div", { class: "stats" },
      stat((reqs || []).filter((r) => Date.parse(r.created_at) > Date.now() - 7 * 864e5).length, "coverage requests"),
      stat(ai.length, "AI runs (incl. tests)"), stat(`${avg.toFixed(1)} s`, "avg seconds per AI run"),
      stat(`$${cost.toFixed(4)}`, "AI cost"))));

    const tbl = h("table", {}, h("thead", {}, h("tr", {}, ["Shift", "Requester", "Status", "Covered by"].map((t) => h("th", { text: t })))),
      h("tbody", {}, (reqs || []).map((r) => h("tr", {}, h("td", { text: `${prettyDate(r.shift_date)} ${t12(r.start_time)}` }), h("td", { text: nameOf.get(r.requester_id) || "?" }), h("td", {}, pill(r.status)), h("td", { text: r.covered_by ? nameOf.get(r.covered_by) : r.covered_none ? "No one" : "—" })))));
    app.append(h("div", { class: "card" }, h("h2", { text: "All coverage requests" }), (reqs || []).length ? h("div", { class: "table-wrap" }, tbl) : h("p", { class: "meta", text: "None yet." })));

    // Proof the external tool ran: every email Gmail accepted, with Gmail's receipt id.
    const { data: msgs } = await sb.from("coverage_messages").select("recipients, subject, status, gmail_message_id, sent_at, approved_at, approved_by").order("approved_at", { ascending: false }).limit(30);
    const mtbl = h("table", {}, h("thead", {}, h("tr", {}, ["Sent", "To", "Approved by", "Status", "Gmail receipt"].map((t) => h("th", { text: t })))),
      h("tbody", {}, (msgs || []).map((m) => h("tr", {},
        h("td", { text: new Date(m.sent_at || m.approved_at).toLocaleString() }),
        h("td", { text: (m.recipients || []).map((x) => x.first_name).join(", ") }),
        h("td", { text: nameOf.get(m.approved_by) || "?" }),
        h("td", {}, h("span", { class: `pill ${m.status === "sent" ? "ok" : m.status === "failed" ? "bad" : ""}`, text: m.status })),
        h("td", { class: "meta", text: m.gmail_message_id ? m.gmail_message_id.slice(1, 13) + "…" : "—" })))));
    app.append(h("div", { class: "card" }, h("h2", { text: "Notification emails sent (via Gmail)" }),
      h("p", { class: "meta", text: "Each row is one request a requester approved. Gmail emailed each coworker a short notification with a link to the request in ShiftMatch. A request can never be sent twice." }),
      (msgs || []).length ? h("div", { class: "table-wrap" }, mtbl) : h("p", { class: "meta", text: "None yet." })));

    const lessonCard = h("div", { class: "card" }, h("h2", { text: "Lessons ShiftMatch learned" }), h("p", { class: "meta", text: "Learned only from people's decisions (like removing someone with a reason). A lesson can add caution, never approve anything. Switch any off." }));
    if (!(lessons || []).length) lessonCard.append(h("p", { class: "meta", text: "No lessons yet." }));
    for (const l of lessons || []) {
      const sw = h("input", { type: "checkbox", checked: l.active });
      sw.addEventListener("change", async () => { const { error } = await sb.from("lessons").update({ active: sw.checked }).eq("id", l.id); toast(error ? error.message : sw.checked ? "Lesson on" : "Lesson off: ShiftMatch forgets it on the next run"); });
      lessonCard.append(h("div", { class: "list-item row" }, h("label", { class: "row grow" }, sw, h("span", { text: l.lesson })), h("span", { class: "pill", text: l.topic })));
    }
    app.append(lessonCard);

    const repCard = h("div", { class: "card" }, h("h2", { text: "Problem reports" }));
    if (!(reports || []).length) repCard.append(h("p", { class: "meta", text: "Nothing reported." }));
    for (const r of reports || []) repCard.append(h("div", { class: "list-item" }, h("div", { text: r.note }), h("div", { class: "meta", text: `${r.record_type} · ${new Date(r.created_at).toLocaleString()}` })));
    app.append(repCard);
  }
  const stat = (v, k) => h("div", { class: "stat" }, h("div", { class: "v", text: String(v) }), h("div", { class: "k", text: k }));

  async function renderNotes() {
    app.append(h("h1", { text: "Availability notes" }), h("p", { class: "sub", text: "How ShiftMatch's AI read each advisor's free-text note. Hard blocks are never scheduled; unclear notes wait for you; flagged text is ignored." }));
    const btn = h("button", { class: "btn gold", text: "Re-read all notes with AI" });
    const out = h("div");
    btn.addEventListener("click", async () => {
      spinnerBtn(btn, "Reading notes…");
      const res = await callAgent({ action: "interpret_notes" });
      btn.disabled = false; btn.textContent = "Re-read all notes with AI";
      out.append(notice(res.ok ? (res.status === "held" ? "warn" : "ok") : "bad", res.ok ? "Done" : "Couldn't read notes", res.reasons || []));
      if (res.ok) setTimeout(() => go("notes"), 1200);
    });
    app.append(h("div", { class: "card" }, btn, out));
    const { data } = await sb.from("availability_notes").select("note, preferred_hours, hard_blocks, soft_preferences, unclear, flagged, interpreted_by, advisors(first_name)").order("advisor_id");
    const card = h("div", { class: "card" });
    for (const n of (data || []).sort((a, b) => a.advisors.first_name.localeCompare(b.advisors.first_name))) {
      const tags = [
        ...(n.hard_blocks || []).map((b) => h("span", { class: "pill bad", text: `Can't: ${b.date ? prettyDate(b.date) : DAYS[b.weekday]}` })),
        ...(n.soft_preferences || []).map((s) => h("span", { class: "pill", text: s })),
        ...(n.unclear || []).map((s) => h("span", { class: "pill warn", text: `Unclear: ${s}` })),
        ...(n.flagged || []).map((s) => h("span", { class: "pill gold", text: `Flagged: ${s}` })),
      ];
      card.append(h("div", { class: "list-item" }, h("div", { class: "row" }, h("strong", { class: "grow", text: n.advisors.first_name }), h("span", { class: "meta", text: `hours ${n.preferred_hours || "?"}` })),
        h("div", { class: "meta", text: n.note ? `“${n.note}”` : "(no note)" }), h("div", { class: "row", style: "margin-top:6px" }, tags)));
    }
    app.append(card);
  }

  async function renderSettings() {
    app.append(h("h1", { text: "Settings" }), h("p", { class: "sub", text: "Switches and limits ShiftMatch reads on every run. Each change needs a reason and is recorded." }));
    const { data } = await sb.from("settings").select("*").order("key");
    for (const s of data || []) {
      if (["current_term", "term_start", "term_end"].includes(s.key)) continue;
      const input = s.kind === "switch" ? h("input", { type: "checkbox", checked: s.value === true })
        : s.kind === "date" ? h("input", { type: "date", value: s.value }) : h("input", { type: "number", min: 1, value: s.value });
      const reason = h("input", { type: "text", placeholder: "Reason for the change (required)" });
      const save = h("button", { class: "btn small primary", text: "Save" });
      save.addEventListener("click", async () => {
        if (reason.value.trim().length < 3) return toast("Please give a reason.");
        const value = s.kind === "switch" ? input.checked : s.kind === "date" ? input.value : Number(input.value);
        if (s.kind === "date" && !value) return toast("Pick a date.");
        const { error } = await sb.from("settings").update({ value, reason: reason.value.trim(), changed_by: state.me.first_name, changed_at: new Date().toISOString() }).eq("key", s.key);
        toast(error ? `Not saved: ${error.message}` : "Saved. ShiftMatch uses it on the next run."); if (!error) go("settings");
      });
      app.append(h("div", { class: "card" + (s.key === "paused" ? " " : "") },
        h("div", { class: "row" }, h("strong", { class: "grow", text: s.label }), s.key === "paused" && s.value === true ? h("span", { class: "pill bad", text: "PAUSED" }) : null),
        h("div", { class: "meta", text: `Last change: ${s.reason} (${s.changed_by}, ${new Date(s.changed_at).toLocaleDateString()})` }),
        h("div", { class: "row", style: "margin-top:8px" }, h("label", { class: "row" }, input, s.kind === "switch" ? "On" : ""), h("div", { class: "grow" }, reason), save)));
    }
  }

  // ---------------------------------------------------------------- lead: build the term schedule (T1-T4, T8)
  const SLOT_STARTS = (day) => { const out = []; const close = day === 5 ? 900 : 1020; for (let s = 530; s + 30 < close; s += 30) out.push(s); return out; };
  const m2t = (m) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

  function scheduleGrid(shifts, gaps) {
    const gapSet = new Set((gaps || []).map((g) => `${g.weekday}|${g.start}`));
    const allStarts = SLOT_STARTS(1);
    const head = h("tr", {}, h("th", { text: "Time" }), [1, 2, 3, 4, 5].map((d) => h("th", { text: DAYS[d].slice(0, 3) })));
    const body = allStarts.map((s) => h("tr", {}, h("td", { class: "meta", text: t12(m2t(s)) }), [1, 2, 3, 4, 5].map((d) => {
      if (!SLOT_STARTS(d).includes(s)) return h("td", { class: "meta", text: "closed" });
      const on = shifts.filter((x) => x.weekday === d && toMin(x.start) <= s && toMin(x.end) > s).map((x) => x.first_name).sort();
      const need = d === 5 ? 2 : 4;
      const short = on.length < need || gapSet.has(`${d}|${m2t(s)}`);
      return h("td", { style: short ? "background:var(--bad-soft)" : "" }, h("div", { class: "meta", text: `${on.length}/${need}` }), on.join(", "));
    })));
    return h("div", { class: "table-wrap" }, h("table", {}, h("thead", {}, head), h("tbody", {}, body)));
  }

  // Sheet view: the same layout as our Google Sheet (one column per advisor, 1 = working, X = busy,
  // team meetings labeled, TOTAL per slot). ctx = { roster, meetings, avail }.
  function sheetModel(shifts, ctx, availOverride) {
    const avail = availOverride || ctx.avail;
    const people = ctx.roster.filter((r) => shifts.some((s) => s.advisor_id === r.id) || avail.some((a) => a.advisor_id === r.id))
      .sort((a, b) => (b.is_lead - a.is_lead) || a.first_name.localeCompare(b.first_name));
    const busy = new Set(avail.filter((a) => a.status === "busy" && a.raw_cell !== "STAFF").map((a) => `${a.advisor_id}|${a.weekday}|${toMin(a.block_start)}`));
    const days = [1, 2, 3, 4, 5].map((day) => {
      const need = day === 5 ? 2 : 4;
      const rows = SLOT_STARTS(day).map((s, i, arr) => {
        const e = i === arr.length - 1 ? (day === 5 ? 900 : 1020) : s + 30;
        const cells = people.map((p) => {
          if (shifts.some((x) => x.advisor_id === p.id && x.weekday === day && toMin(x.start) <= s && toMin(x.end) >= e)) return "1";
          const meet = ctx.meetings.find((m) => m.weekday === day && (m.team === p.team || (p.is_lead && m.team === "Leads")) && toMin(m.start_time) < e && toMin(m.end_time) > s);
          if (meet) return `${meet.team}${meet.cadence_weeks > 1 ? ` (every ${meet.cadence_weeks} wks)` : ""}`;
          for (let b = s - (s % 30); b < e; b += 30) if (busy.has(`${p.id}|${day}|${b}`)) return "X";
          return "";
        });
        return { label: `${t12(m2t(s))}–${t12(m2t(e))}`, cells, total: cells.filter((c) => c === "1").length, need };
      });
      return { day, rows };
    });
    return { people, days };
  }

  function sheetTable(model) {
    const cellStyle = (c) => c === "1" ? "background:var(--ok-soft);color:var(--ok);font-weight:800;text-align:center"
      : c === "X" ? "color:var(--muted);text-align:center" : c ? "background:var(--gold-soft);font-size:11px" : "";
    const rows = [];
    for (const d of model.days) {
      rows.push(h("tr", {}, h("th", { style: "background:var(--brand);color:var(--brand-ink)", text: DAYS[d.day].toUpperCase() }),
        model.people.map((p) => h("th", { style: "background:var(--brand-soft);color:var(--ink);text-transform:none;letter-spacing:0", text: p.first_name })),
        h("th", { style: "background:var(--brand-soft);color:var(--ink);text-transform:none", text: "TOTAL" })));
      for (const r of d.rows) rows.push(h("tr", {}, h("td", { class: "meta", style: "white-space:nowrap", text: r.label }),
        r.cells.map((c) => h("td", { style: cellStyle(c), text: c })),
        h("td", { style: `text-align:center;font-weight:800;${r.total < r.need ? "background:var(--bad-soft);color:var(--bad)" : ""}`, text: String(r.total) })));
    }
    return h("div", { class: "table-wrap" }, h("table", { style: "font-size:13px" }, h("tbody", {}, rows)));
  }

  function sheetCsv(model, title, name) {
    const q = (c) => `"${String(c).replace(/"/g, '""')}"`;
    const lines = [[title], ["1 = working   X = busy   team name = team meeting (kept free)   TOTAL = advisors on shift"]];
    for (const d of model.days) {
      lines.push([DAYS[d.day].toUpperCase(), ...model.people.map((p) => p.first_name), "TOTAL PA's"]);
      for (const r of d.rows) lines.push([r.label, ...r.cells, r.total]);
      lines.push([]);
    }
    const blob = new Blob([lines.map((l) => l.map(q).join(",")).join("\n")], { type: "text/csv" });
    const a = h("a", { href: URL.createObjectURL(blob), download: name }); document.body.append(a); a.click(); a.remove();
  }

  function scheduleViews(shifts, gaps, ctx, availOverride, title, fileName) {
    const model = sheetModel(shifts, ctx, availOverride);
    const wrap = h("div", { style: "margin-top:10px" });
    const sheetBtn = h("button", { class: "btn small", text: "Sheet view" }), gridBtn = h("button", { class: "btn small", text: "Grid by day" });
    const body = h("div", { style: "margin-top:10px" });
    const show = (which) => { clear(body); body.append(which === "sheet" ? sheetTable(model) : scheduleGrid(shifts, gaps));
      sheetBtn.className = `btn small${which === "sheet" ? " primary" : ""}`; gridBtn.className = `btn small${which === "grid" ? " primary" : ""}`; };
    sheetBtn.addEventListener("click", () => show("sheet")); gridBtn.addEventListener("click", () => show("grid"));
    wrap.append(h("div", { class: "row" }, sheetBtn, gridBtn, h("span", { class: "grow" }),
      h("button", { class: "btn small gold", onclick: () => sheetCsv(model, title, fileName), text: "Download for Google Sheets" })), body);
    show("sheet");
    return wrap;
  }

  function downloadCsv(shifts, name) {
    const rows = [["Advisor", "Day", "Start", "End"], ...shifts.map((s) => [s.first_name, DAYS[s.weekday], t12(s.start), t12(s.end)])];
    const blob = new Blob([rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n")], { type: "text/csv" });
    const a = h("a", { href: URL.createObjectURL(blob), download: name }); document.body.append(a); a.click(); a.remove();
  }

  // Supabase returns at most 1,000 rows per request, so read availability in pages.
  async function fetchAllAvailability() {
    const all = [];
    for (let from = 0; from < 20000; from += 1000) {
      const { data, error } = await sb.from("availability").select("advisor_id, weekday, block_start, status, raw_cell").order("id").range(from, from + 999);
      if (error || !data) break;
      all.push(...data);
      if (data.length < 1000) break;
    }
    return { data: all };
  }

  async function renderSchedule() {
    app.append(h("h1", { text: "Build the term schedule" }),
      h("p", { class: "sub", text: "Upload the filled-in availability sheet. ShiftMatch reads the grid, has the AI read the notes, and builds a draft that follows every rule. Nothing changes for advisors until you publish." }));
    const settingsNow = await getSettingsMap();
    const [{ data: subs }, { data: rosterAll }] = await Promise.all([
      sb.from("availability_submissions").select("advisor_id, status, submitted_at").eq("term", settingsNow.current_term),
      sb.from("advisors").select("id, first_name").eq("active", true).order("first_name"),
    ]);
    const doneIds = new Set((subs || []).filter((s) => s.status === "submitted").map((s) => s.advisor_id));
    const startedIds = new Set((subs || []).filter((s) => s.status !== "submitted").map((s) => s.advisor_id));
    const missingPeople = (rosterAll || []).filter((p) => !doneIds.has(p.id));
    const buildSubs = h("button", { class: "btn primary", text: "Build draft from submissions" });
    const outSubs = h("div");
    buildSubs.addEventListener("click", async () => {
      spinnerBtn(buildSubs, "Building draft…"); clear(outSubs);
      const res = await callAgent({ action: "build_schedule", source: "submissions" });
      buildSubs.disabled = false; buildSubs.textContent = "Build draft from submissions";
      if (!res.ok) { outSubs.append(notice("bad", "Couldn't build a draft", res.reasons || [])); return; }
      go("schedule");
    });
    app.append(h("div", { class: "card" }, h("h2", { text: "1. Availability submissions" }),
      h("div", { class: "stats" }, stat(`${doneIds.size} / ${(rosterAll || []).length}`, "advisors submitted"), stat(settingsNow.availability_open === true ? `until ${prettyDate(settingsNow.availability_deadline)}` : "closed", "submissions open")),
      missingPeople.length ? notice("warn", "Not submitted yet", missingPeople.map((p) => `${p.first_name}${startedIds.has(p.id) ? " (started, not submitted)" : ""}`)) : notice("ok", "Everyone has submitted."),
      h("p", { class: "meta", text: "You can build now; anyone missing is listed for you and gets no shifts in the draft. Change the deadline or close submissions in Settings." }),
      buildSubs, outSubs));
    const file = h("input", { type: "file", accept: ".csv,text/csv" });
    const build = h("button", { class: "btn primary", text: "Build draft schedule" });
    const out = h("div");
    build.addEventListener("click", async () => {
      const f = file.files && file.files[0];
      if (!f) return toast("Choose the availability CSV first (Google Sheets: File → Download → CSV).");
      if (f.size > 400000) return toast("That file is too large for an availability sheet.");
      spinnerBtn(build, "Building draft…"); clear(out);
      const res = await callAgent({ action: "build_schedule", csv: await f.text(), file_name: f.name });
      build.disabled = false; build.textContent = "Build draft schedule";
      if (!res.ok) { out.append(notice("bad", "Couldn't build a draft", res.reasons || [])); return; }
      go("schedule");
    });
    app.append(h("details", { class: "card" }, h("summary", { text: "Or upload a Google Sheet export instead" }),
      h("p", { class: "meta", text: "In the availability Google Sheet: File → Download → Comma-separated values (.csv). Same layout as always: one column per advisor, 1 = want to work, blank = can work, text = busy, then Preferred Hours and Notes." }),
      h("label", { class: "field" }, "Availability sheet (.csv)", file), build, out));

    const [{ data: drafts }, { data: live }, { data: people }, { data: meetings }, { data: availRows }] = await Promise.all([
      sb.from("schedule_drafts").select("*").order("created_at", { ascending: false }).limit(10),
      sb.from("shifts").select("advisor_id, weekday, start_time, end_time"),
      sb.from("advisors").select("id, first_name, team, is_lead").eq("active", true),
      sb.from("team_meetings").select("team, weekday, start_time, end_time, cadence_weeks"),
      fetchAllAvailability(),
    ]);
    const ctx = { roster: people || [], meetings: meetings || [], avail: availRows || [] };
    const d = (drafts || []).find((x) => x.status === "draft");
    if (d) app.append(renderDraft(d, ctx));
    const nameOf = new Map((people || []).map((p) => [p.id, p.first_name]));
    const cur = (live || []).map((s) => ({ advisor_id: s.advisor_id, first_name: nameOf.get(s.advisor_id) || "?", weekday: s.weekday, start: s.start_time.slice(0, 5), end: s.end_time.slice(0, 5) }));
    const pub = (drafts || []).find((x) => x.status === "published");
    app.append(h("details", { class: "card" }, h("summary", { text: `Current published schedule (${cur.length} shifts${pub ? `, published ${new Date(pub.published_at).toLocaleDateString()}` : ""})` }),
      scheduleViews(cur, [], ctx, null, "ShiftMatch published schedule", "shiftmatch-published-schedule.csv")));
    const history = (drafts || []).filter((x) => x !== d);
    if (history.length) app.append(h("div", { class: "card" }, h("h2", { text: "Earlier drafts" }), history.map((x) => h("div", { class: "list-item row" },
      h("span", { class: "grow", text: `${new Date(x.created_at).toLocaleString()} · ${x.source_name || "revision"}${x.lead_notes ? ` · "${x.lead_notes}"` : ""}` }),
      h("span", { class: `pill ${x.status === "published" ? "ok" : ""}`, text: x.status.replace("_", " ") })))));
  }

  function renderDraft(d, ctx) {
    const card = h("div", { class: "card" });
    const under = (d.hours || []).filter((x) => x.hours < x.min);
    card.append(h("div", { class: "row" }, h("h2", { class: "grow", text: "2. Review the draft" }),
      h("span", { class: `pill ${d.gaps.length || d.held.length ? "warn" : "ok"}`, text: d.gaps.length || d.held.length ? "Needs your review" : "Ready to publish" })),
      h("p", { class: "meta", text: `${d.shifts.length} shifts · built ${new Date(d.created_at).toLocaleString()}${d.lead_notes ? ` · revised after: "${d.lead_notes}"` : ""}` }));
    if (d.held.length) card.append(notice("warn", "Held for you", d.held.map((x) => x.text)));
    card.append(d.gaps.length ? notice("bad", `${d.gaps.length} half-hour slot(s) below the minimum`, d.gaps.slice(0, 12).map((g) => `${DAYS[g.weekday]} ${t12(g.start)}: ${g.have}/${g.need}`)) : notice("ok", "Every slot meets the minimum headcount (4 Mon–Thu, 2 Fri)."));
    if (under.length) card.append(notice("warn", "Below minimum hours", under.map((u) => `${u.first_name}: ${u.hours} of at least ${u.min}`)));
    if ((d.constraints || []).length) card.append(notice("info", "Your change rules applied", d.constraints.map((c) => `${c.first_name}: not on ${DAYS[c.weekday]}${c.start ? ` ${t12(c.start)}–${t12(c.end)}` : ""}`)));
    card.append(scheduleViews(d.shifts, d.gaps, ctx, d.availability, "ShiftMatch DRAFT schedule (not published)", "shiftmatch-draft-schedule.csv"));
    const hrs = h("table", {}, h("thead", {}, h("tr", {}, ["Advisor", "Hours", "Range"].map((x) => h("th", { text: x })))),
      h("tbody", {}, (d.hours || []).slice().sort((a, b) => a.first_name.localeCompare(b.first_name)).map((x) => h("tr", {},
        h("td", { text: x.first_name }), h("td", { text: String(x.hours), style: x.hours < x.min ? "color:var(--bad);font-weight:700" : "" }), h("td", { class: "meta", text: `${x.min}–${x.max}` })))));
    card.append(h("details", { class: "checked" }, h("summary", { text: "Hours per advisor" }), hrs));
    if (d.looked_at?.length) card.append(checkedList(d.looked_at));

    // human checkpoint: request changes, or approve & publish
    const note = h("textarea", { placeholder: "e.g. Don't schedule Kit on Mondays. Keep Omar off Fridays after noon." }); note.style.minHeight = "80px";
    const revise = h("button", { class: "btn", text: "Request changes" });
    const res = h("div");
    revise.addEventListener("click", async () => {
      if (!note.value.trim()) return toast("Write what should change.");
      spinnerBtn(revise, "Rebuilding…");
      const r = await callAgent({ action: "build_schedule", revision_of: d.id, lead_notes: note.value.trim() });
      revise.disabled = false; revise.textContent = "Request changes";
      if (r.ok) { toast("New draft built with your changes."); go("schedule"); } else res.append(notice("bad", "Couldn't rebuild", r.reasons || []));
    });
    const accept = h("input", { type: "checkbox" });
    const publish = h("button", { class: "btn primary", text: "Approve & publish" });
    publish.addEventListener("click", async () => {
      if (d.gaps.length && !accept.checked) return toast("Tick 'Publish anyway' to accept the gaps, or request changes.");
      if (publish.dataset.armed !== "1") {
        publish.dataset.armed = "1"; publish.textContent = "Tap again to publish and email everyone";
        setTimeout(() => { delete publish.dataset.armed; publish.textContent = "Approve & publish"; }, 8000); return;
      }
      spinnerBtn(publish, "Publishing…"); clear(res);
      const r = await callAgent({ action: "publish_schedule", draft_id: d.id, accept_gaps: accept.checked });
      if (r.ok && r.status === "published") { toast((r.reasons || []).join(" ")); go("schedule"); return; }
      publish.disabled = false; publish.textContent = "Approve & publish"; res.append(notice("bad", "Not published", r.reasons || []));
    });
    card.append(h("div", { class: "card", style: "margin-top:14px" }, h("h2", { text: "3. Your decision" }),
      h("label", { class: "field" }, "Request changes", h("span", { class: "hint", text: "Say who shouldn't work when. ShiftMatch turns it into rules and rebuilds, keeping everything it already read." }), note), revise,
      h("hr", { style: "border:0;border-top:1px solid var(--line);margin:16px 0" }),
      d.gaps.length ? h("label", { class: "row", style: "margin-bottom:10px" }, accept, `Publish anyway with ${d.gaps.length} short slot(s)`) : null,
      h("div", { class: "actions" }, publish, h("button", { class: "btn small", onclick: () => downloadCsv(d.shifts, "draft-shifts-list.csv"), text: "Download shift list (CSV)" })),
      h("p", { class: "meta", text: "Publishing replaces the term schedule, availability and notes in one step, then emails each advisor their shifts. It can't happen twice for the same draft." }), res));
    return card;
  }

  // ---------------------------------------------------------------- advisors: submit availability in the app (T1)
  const BLOCKS = (day) => { const out = []; const close = day === 5 ? 900 : 1020; for (let b = 480; b < close; b += 30) out.push(b); return out; };
  const STATE = { preferred: { label: "1", style: "background:var(--ok-soft);color:var(--ok);font-weight:800" },
                  available: { label: "", style: "" },
                  busy: { label: "Busy", style: "background:var(--surface-2);color:var(--muted)" } };

  async function getSettingsMap() {
    const { data } = await sb.from("settings").select("key, value");
    return Object.fromEntries((data || []).map((r) => [r.key, r.value]));
  }

  async function renderAvailability() {
    const settings = await getSettingsMap();
    const term = settings.current_term, deadline = settings.availability_deadline;
    const open = settings.availability_open === true && todayLA() <= deadline;
    app.append(h("h1", { text: "My availability" }),
      h("p", { class: "sub", text: `For ${term}. Tap a mode, then tap or drag across the times. "Want to work" is like a 1 in the old sheet; "Can work" is blank; "Busy" is a class, job, or commitment. ${open ? `You can change it until ${prettyDate(deadline)}.` : "Submissions are closed."}` }));
    const [{ data: sub }, { data: mine }] = await Promise.all([
      sb.from("availability_submissions").select("*").eq("advisor_id", state.me.id).eq("term", term).maybeSingle(),
      sb.from("availability").select("weekday, block_start, status, raw_cell").eq("advisor_id", state.me.id).eq("term", term),
    ]);
    if (sub?.status === "submitted") app.append(notice("ok", `Submitted ${new Date(sub.submitted_at).toLocaleString()}.`, [open ? "You can still change it and submit again before the deadline." : "Ask the lead if something changed."]));
    else if (sub) app.append(notice("warn", "Saved but not submitted yet.", ["The lead only sees it once you press Submit."]));
    if (!open) app.append(notice("warn", "Availability is closed for this term.", ["The lead can reopen it or extend the deadline."]));

    // grid state: key "day|HH:MM" -> { status, label }
    const cells = new Map();
    for (let d = 1; d <= 5; d++) for (const b of BLOCKS(d)) cells.set(`${d}|${m2t(b)}`, { status: "available", label: "" });
    const staff = (d, b) => d === 2 && b < 530; // Tuesday 8:00-8:50 all-staff meeting
    const load = (rows, from) => rows.forEach((g) => {
      const k = `${g.weekday}|${String(g.block_start).slice(0, 5)}`;
      if (cells.has(k)) cells.set(k, { status: g.status, label: from === "sub" ? (g.label || "") : (g.status === "busy" ? g.raw_cell : "") });
    });
    if (sub?.grid?.length) load(sub.grid, "sub");
    for (const b of [480, 510]) cells.set(`2|${m2t(b)}`, { status: "busy", label: "STAFF" });

    let mode = "preferred";
    const modeBtns = Object.entries({ preferred: "Want to work (1)", available: "Can work", busy: "Busy" }).map(([k, label]) => {
      const b = h("button", { class: "btn small", text: label });
      b.addEventListener("click", () => { mode = k; modeBtns.forEach((x) => x.classList.remove("primary")); b.classList.add("primary"); });
      return b;
    });
    modeBtns[0].classList.add("primary");

    let painting = false;
    const paint = (td, d, b) => {
      if (!open || staff(d, b)) return;
      cells.set(`${d}|${m2t(b)}`, { status: mode, label: "" }); updateCounter();
      td.style.cssText = `text-align:center;cursor:pointer;user-select:none;${STATE[mode].style}`; td.textContent = STATE[mode].label;
    };
    document.addEventListener("pointerup", () => (painting = false), { once: false });
    const MIN_HOURS = 15, MAX_HOURS = 20; // house rule: every Peer Advisor works 15-20 hours a week
    // live counter: each block is 30 minutes, so "Want to work" blocks / 2 = hours selected
    const counters = [h("p", { class: "hours-count" }), h("p", { class: "hours-count" })];
    const updateCounter = () => {
      let want = 0;
      for (const v of cells.values()) if (v.status === "preferred") want += 0.5;
      const fmt = (n) => (Number.isInteger(n) ? String(n) : n.toFixed(1));
      const ok = want >= MIN_HOURS && want <= MAX_HOURS;
      const hint = want < MIN_HOURS ? `${fmt(MIN_HOURS - want)} more to reach ${MIN_HOURS}` : want > MAX_HOURS ? `${fmt(want - MAX_HOURS)} over the ${MAX_HOURS}-hour maximum` : "within the 15–20 hours you need";
      for (const el of counters) { el.textContent = `Want to work: ${fmt(want)} hours selected (${hint})`; el.style.color = ok ? "var(--ok)" : "var(--warn)"; }
    };
    const minH = h("input", { type: "number", min: MIN_HOURS, max: MAX_HOURS, step: 0.5, value: sub?.preferred_min ?? "" });
    const maxH = h("input", { type: "number", min: MIN_HOURS, max: MAX_HOURS, step: 0.5, value: sub?.preferred_max ?? "" });
    const note = h("textarea", { maxlength: 1000, placeholder: "e.g. Not available 12/17 (dentist). Prefer mornings. No Fridays if possible." });
    note.value = sub?.note ?? ""; note.style.minHeight = "90px";
    const out = h("div");
    const save = async (submit) => {
      if (!open) return toast("Availability is closed.");
      const lo = minH.value === "" ? null : Number(minH.value), hi = maxH.value === "" ? null : Number(maxH.value);
      if (submit && (lo == null || hi == null)) return toast("Enter both the fewest and the most hours per week (15 to 20).");
      if ((lo != null && (lo < MIN_HOURS || lo > MAX_HOURS)) || (hi != null && (hi < MIN_HOURS || hi > MAX_HOURS))) return toast(`Hours per week must be between ${MIN_HOURS} and ${MAX_HOURS}.`);
      if (lo != null && hi != null && lo > hi) return toast("Minimum hours can't be more than maximum.");
      const gridOut = [...cells.entries()].map(([k, v]) => { const [d, b] = k.split("|"); return { weekday: Number(d), block_start: b, status: v.status, label: v.label || "" }; });
      const row = { advisor_id: state.me.id, term, grid: gridOut, preferred_min: lo, preferred_max: hi, note: note.value.trim().slice(0, 1000),
        status: submit ? "submitted" : (sub?.status === "submitted" ? "submitted" : "in_progress"), updated_at: new Date().toISOString(),
        ...(submit ? { submitted_at: new Date().toISOString() } : {}) };
      // Insert the first time, update after that. (An upsert also tries to rewrite advisor_id and term,
      // which advisors aren't allowed to change, so the database refuses it.)
      const { advisor_id: _a, term: _t, ...changes } = row;
      const update = () => sb.from("availability_submissions").update(changes).eq("advisor_id", state.me.id).eq("term", term);
      let { error } = await (sub ? update() : sb.from("availability_submissions").insert(row));
      if (error && error.code === "23505") ({ error } = await update()); // a row already existed after all
      clear(out);
      if (error) { out.append(notice("bad", "Not saved", [error.message])); return; }
      toast(submit ? "Submitted! The lead can now include you in the schedule." : "Saved. Remember to press Submit.");
      go("availability");
    };
    const clearBtn = h("button", { class: "btn", type: "button", text: "Clear & start over" });
    clearBtn.addEventListener("click", async () => {
      // two-tap confirm: this wipes the saved grid, hours and note
      if (clearBtn.dataset.armed !== "1") {
        clearBtn.dataset.armed = "1"; clearBtn.textContent = "Tap again to clear everything";
        setTimeout(() => { delete clearBtn.dataset.armed; clearBtn.textContent = "Clear & start over"; }, 8000); return;
      }
      if (sub) {
        const { error } = await sb.from("availability_submissions").delete().eq("advisor_id", state.me.id).eq("term", term);
        if (error) { clear(out); out.append(notice("bad", "Not cleared", [error.message])); return; }
      }
      toast("Cleared. Your availability, hours and notes are blank again."); go("availability");
    });
    const actions = open ? h("div", { class: "actions" },
      h("button", { class: "btn primary", onclick: () => save(true), text: sub?.status === "submitted" ? "Submit changes" : "Submit availability" }),
      h("button", { class: "btn", onclick: () => save(false), text: "Save without submitting" }), clearBtn) : null;
    const copy = open && !sub && (mine || []).length ? h("button", { class: "btn small", text: "Start from my current availability" }) : null;
    if (copy) copy.addEventListener("click", () => { load(mine, "live"); for (const b of [480, 510]) cells.set(`2|${m2t(b)}`, { status: "busy", label: "STAFF" });
      toast("Copied. Adjust anything that changed, then Submit."); rerenderGrid(); });
    const gridSlot = h("div");
    const rerenderGrid = () => { clear(gridSlot); gridSlot.append(gridFrom()); updateCounter(); };
    const gridFrom = () => {
      const fresh = BLOCKS(1).map((b) => h("tr", {}, h("td", { class: "meta", style: "white-space:nowrap", text: `${t12(m2t(b))}` }),
        [1, 2, 3, 4, 5].map((d) => {
          if (!BLOCKS(d).includes(b)) return h("td", { class: "meta", text: "" });
          const c = cells.get(`${d}|${m2t(b)}`);
          const td = h("td", { style: `text-align:center;cursor:${open ? "pointer" : "default"};user-select:none;touch-action:none;${STATE[c.status].style}`,
            text: staff(d, b) ? "Staff" : c.status === "busy" && c.label ? c.label.slice(0, 8) : STATE[c.status].label });
          td.addEventListener("pointerdown", (e) => { e.preventDefault(); painting = true; paint(td, d, b); });
          td.addEventListener("pointerenter", () => { if (painting) paint(td, d, b); });
          return td;
        })));
      return h("div", { class: "table-wrap" }, h("table", { style: "font-size:13px" },
        h("thead", {}, h("tr", {}, h("th", { text: "" }), [1, 2, 3, 4, 5].map((d) => h("th", { text: DAYS[d].slice(0, 3) })))), h("tbody", {}, fresh)));
    };
    gridSlot.append(gridFrom()); updateCounter();
    app.append(h("div", { class: "card" }, h("h2", { text: "Weekly availability" }),
      h("div", { class: "row", style: "margin-bottom:10px" }, modeBtns, copy),
      counters[0],
      h("p", { class: "meta", text: "Tuesday 8:00–8:50 is the all-staff meeting. The office is open 8:50–5:00 (Friday until 3:00)." }), gridSlot));
    app.append(h("div", { class: "card" }, h("h2", { text: "Hours and notes" }),
      h("p", { class: "meta", text: "Every Peer Advisor works 15 to 20 hours a week. Enter both numbers, within that range." }), counters[1],
      h("div", { class: "row" }, h("label", { class: "field grow" }, "Fewest hours per week", minH), h("label", { class: "field grow" }, "Most hours per week", maxH)),
      h("label", { class: "field" }, "Notes for the lead", h("span", { class: "hint", text: "Dates you can't work, days you'd rather avoid, anything else. ShiftMatch's AI reads this; the lead sees anything unclear." }), note),
      actions, out));
  }

  // ---------------------------------------------------------------- everyone: the published team schedule
  async function renderTeam() {
    app.append(h("h1", { text: "Team schedule" }), h("p", { class: "sub", text: "The published Peer Advisor schedule for the term. 1 = on shift; a team name = that team's meeting time." }));
    const [{ data: live }, { data: people }, { data: meetings }] = await Promise.all([
      sb.from("shifts").select("advisor_id, weekday, start_time, end_time"),
      sb.from("advisors").select("id, first_name, team, is_lead").eq("active", true),
      sb.from("team_meetings").select("team, weekday, start_time, end_time, cadence_weeks"),
    ]);
    const nameOf = new Map((people || []).map((p) => [p.id, p.first_name]));
    const cur = (live || []).map((s) => ({ advisor_id: s.advisor_id, first_name: nameOf.get(s.advisor_id) || "?", weekday: s.weekday, start: s.start_time.slice(0, 5), end: s.end_time.slice(0, 5) }));
    const mine = cur.filter((s) => s.advisor_id === state.me.id);
    app.append(h("div", { class: "card" }, h("h2", { text: "Your shifts" }),
      mine.length ? h("div", { class: "row" }, mine.map((s) => h("span", { class: "pill brand", text: `${DAYS[s.weekday].slice(0, 3)} ${t12(s.start)}–${t12(s.end)}` }))) : h("p", { class: "meta", text: "No shifts this term." })));
    // Advisors don't see each other's busy times: the sheet shows only shifts and meetings.
    const ctx = { roster: (people || []).filter((p) => cur.some((s) => s.advisor_id === p.id)), meetings: meetings || [], avail: [] };
    app.append(h("div", { class: "card" }, h("h2", { text: "Everyone" }), scheduleViews(cur, [], ctx, [], "ShiftMatch team schedule", "shiftmatch-team-schedule.csv")));
  }

  sb.auth.onAuthStateChange((event) => { if (event === "SIGNED_OUT") renderSignIn(); });
  start().catch((e) => { clear(app); app.append(notice("bad", "Something went wrong loading ShiftMatch", [String(e.message || e)])); });
})();
