// RotaHaus admin screen: members, home weeks, booking requests, expiring tickets.
(function () {
  const $ = s => document.querySelector(s), E = RH.esc, view = $("#view");
  $("#logo").innerHTML = RH.LOGO;
  if (RHData.demo) $("#demo").innerHTML = '<div class="demo">Demo mode: showing data saved in this browser only. <a href="index.html" style="color:inherit;font-weight:700">‹ Back to the app</a></div>';

  async function boot() {
    const s = await RHData.session();
    if (!s) return signIn();
    if (!RHData.demo && s.user.email !== RHData.adminEmail) {
      view.innerHTML = `<p class="err">Signed in as ${E(s.user.email)}. This page is only for ${E(RHData.adminEmail)}.</p><button class="ghost" id="out">Sign out</button>`;
      $("#out").onclick = async () => { await RHData.signOut(); location.reload(); };
      return;
    }
    load();
  }
  RHData.onAuth(s => { if (s) boot(); });

  function signIn(sent) {
    view.innerHTML = sent ? `<div class="card">Check ${E(RHData.adminEmail)} for the sign-in link.</div>` :
      `<h1>Admin sign-in</h1><p class="sub">We'll email a sign-in link to ${E(RHData.adminEmail)}.</p><button class="main" id="go" style="max-width:360px">Email me the link</button><div id="msg"></div>`;
    if (sent) return;
    $("#go").onclick = async () => {
      try { await RHData.sendLink(RHData.adminEmail, location.origin + location.pathname); signIn(true); }
      catch (e) { $("#msg").innerHTML = '<p class="err">' + E(e.message) + '</p>'; }
    };
  }

  let M = [], T = [], B = [], AI = null, aiTimer = null;
  async function load() {
    try { [M, T, B] = await Promise.all([RHData.allMembers(), RHData.allTickets(), RHData.allBookings()]); }
    catch (e) { view.innerHTML = '<p class="err">' + E(e.message) + '</p>'; return; }
    try { AI = await RHData.aiCall("status"); } catch (e) { AI = { error: e.message }; }
    render();
    // While an AI call is running, check again every 20 seconds
    clearTimeout(aiTimer);
    if (B.some(b => b.ai_status === "calling" || b.ai_status === "analyzing")) aiTimer = setTimeout(load, 20000);
  }
  const aiReady = () => AI && AI.agent_id && AI.from_number;
  function aiCard() {
    if (!AI || AI.demo) return '<div class="card"><b>AI calling</b><div class="muted">Not available in demo mode.</div></div>';
    if (AI.error) return `<div class="card"><b>AI calling</b><div class="muted">Not deployed yet (${E(AI.error)}).</div></div>`;
    if (aiReady()) return `<div class="card"><b>AI calling is on.</b> <span class="muted">Calls come from ${E(AI.from_number)}. Use 📞 AI call on a request that has the business's phone. Calls run Mon–Sat, 8am–6pm.</span></div>`;
    if (!AI.has_key) return '<div class="card"><b>AI calling: add your Retell key.</b><div class="muted">In Supabase, Edge Functions > Secrets, add RETELL_API_KEY. Then reload this page.</div></div>';
    return '<div class="card"><b>AI calling: one step left.</b><div class="muted" style="margin:4px 0 10px">Creates the AI caller in Retell and buys a Canadian phone number for it ($2 a month, billed by Retell).</div><button class="ghost" id="aiSetup">Set up AI calling</button></div>';
  }
  function aiCell(b) {
    const label = { calling: "AI calling…", analyzing: "AI call ended, reading result…", booked: "AI booked it", "needs you": "AI: needs you", "not booked": "AI: not booked" }[b.ai_status];
    if (!label) return "";
    const cls = b.ai_status === "booked" ? "b-ok" : b.ai_status === "calling" || b.ai_status === "analyzing" ? "b-grey" : "b-warn";
    const r = b.ai_result || {};
    return `<div class="badge ${cls}" style="display:inline-block;margin-top:4px">${label}</div>` +
      (b.ai_summary ? `<div class="muted" style="margin-top:4px">${E(b.ai_summary)}</div>` : "") +
      (r.price_quoted ? `<div class="muted"><b>Price:</b> ${E(r.price_quoted)}</div>` : "") +
      (r.notes_for_client ? `<div class="muted"><b>For member:</b> ${E(r.notes_for_client)}</div>` : "") +
      (b.ai_status === "booked" ? '<div class="muted"><b>Check the time, set Booked, press Save.</b></div>' : "") +
      (b.ai_recording_url ? `<div><a href="${E(b.ai_recording_url)}" target="_blank" rel="noopener">Listen to the call</a></div>` : "");
  }
  const byId = id => M.find(m => m.id === id) || {};

  function render() {
    const now = RH.today();
    const withWeeks = M.map(m => ({ m, w: RH.homeWeeks(m.first_day_off, m.rotation, 1, now)[0] }));
    const homeSoon = withWeeks.filter(x => x.w && x.w.daysUntil <= 7).sort((a, b) => a.w.daysUntil - b.w.daysUntil);
    const expiring = T.filter(t => RH.daysLeft(t.expires_on) <= 60).sort((a, b) => a.expires_on.localeCompare(b.expires_on));
    const open = B.filter(b => b.status === "Requested");
    const pay = M.filter(m => m.would_pay === true).length;
    const yeg = M.filter(m => m.lives_in_edmonton).length;
    const pct = M.length ? Math.round(pay / M.length * 100) : 0;
    const verdict = M.length >= 30 && pay / M.length >= 0.5 ? '<span class="badge b-ok">GO: pitch a contractor</span>' : '<span class="badge b-grey">Not yet (need 30 members, 50% would pay)</span>';

    view.innerHTML = `
      <h1>60-day test</h1>
      <div class="stats">
        <div class="card"><div class="muted">Members</div><div class="n">${M.length}</div></div>
        <div class="card"><div class="muted">Would pay (either plan)</div><div class="n">${pay} <span class="muted">(${pct}%)</span></div></div>
        <div class="card"><div class="muted">Live in Edmonton</div><div class="n">${yeg}</div></div>
        <div class="card"><div class="muted">Open requests</div><div class="n">${open.length}</div></div>
        <div class="card"><div class="muted">Booked or done</div><div class="n">${B.filter(b => b.status === "Booked" || b.status === "Done").length}</div></div>
      </div>
      <p style="margin-top:12px">${verdict} <button class="link" id="csv">Download members CSV</button></p>

      <h2>Booking requests</h2>
      ${aiCard()}
      <div class="card scroll">${B.length ? `<table><thead><tr><th>Asked</th><th>Member</th><th>Service</th><th>Wanted</th><th>Details</th><th>Status</th><th>Booked with</th><th>Booked for</th><th></th></tr></thead><tbody>
        ${B.map(b => { const m = byId(b.member_id); return `<tr data-id="${b.id}">
          <td>${E(new Date(b.created_at).toLocaleDateString("en-CA", { month: "short", day: "numeric" }))}</td>
          <td><b>${E(m.first_name || "?")}</b><div class="muted">${E(m.email || "")}</div><div class="muted"><b>${E(b.contact || "Email")}</b>${b.contact_phone ? " · " + E(b.contact_phone) : ""}${b.contact && b.contact !== "Email" ? " (they also get the email)" : ""}</div>${b.notified_booked_for ? '<div class="badge b-ok" style="display:inline-block;margin-top:4px">Confirmation sent</div>' : ""}</td>
          <td>${E(b.service)}${aiCell(b)}${extraFee(b, m) ? '<div class="badge b-warn" style="display:inline-block;margin-top:4px">Extra $3</div>' : ""}</td><td>${b.wanted_date ? RH.fmt(b.wanted_date) : "Any"}</td><td>${E(b.note || "")}${b.place_name ? `<div><b>Wants:</b> <a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(b.place_name + " " + (b.place_address || "") + " Edmonton")}" target="_blank" rel="noopener">${E(b.place_name)}</a>${b.place_phone ? " · " + E(b.place_phone) : ""}</div>` : '<div class="muted">You choose the place</div>'}</td>
          <td><select data-f="status">${["Requested", "Booked", "Done", "Cancelled"].map(s => `<option ${s === b.status ? "selected" : ""}>${s}</option>`).join("")}</select></td>
          <td><input data-f="booked_with" type="text" value="${E(b.booked_with || "")}" placeholder="Shop"></td>
          <td><input data-f="booked_for" type="datetime-local" value="${b.booked_for ? E(toLocal(b.booked_for)) : ""}"></td>
          <td><button class="ghost" data-save>Save</button>${aiReady() && b.status === "Requested" && b.place_phone && b.ai_status !== "calling" && b.ai_status !== "analyzing" ? `<button class="ghost" data-ai style="margin-top:6px;white-space:nowrap">📞 AI call</button>` : ""}</td></tr>`; }).join("")}</tbody></table>` : '<div class="muted">No requests yet.</div>'}</div>

      <h2>Places</h2>
      <div class="card">
        <div class="row" style="gap:8px;flex-wrap:wrap"><input id="pq" type="text" placeholder="Search a business name" style="flex:1;min-width:200px">
          <select id="pc" style="width:auto"><option value="">All types</option>${Object.entries(CAT_NAMES).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select>
          <button class="ghost" id="pgo">Search</button></div>
        <div class="muted" style="margin-top:6px">Mark partners (they show first, with a ★), hide closed places, or fix a phone or address.</div>
        <div id="pres" class="scroll" style="margin-top:8px"></div>
      </div>

      <h2>Home in the next 7 days</h2>
      <div class="card scroll">${homeSoon.length ? `<table><thead><tr><th>Member</th><th>Rotation</th><th>Home</th></tr></thead><tbody>${homeSoon.map(({ m, w }) => `<tr><td><b>${E(m.first_name)}</b><div class="muted">${E(m.email)}</div></td><td>${E(m.rotation)}</td><td>${w.isHomeNow ? "Home now, until " + RH.fmt(w.end) : RH.fmt(w.start) + " to " + RH.fmt(w.end)}</td></tr>`).join("")}</tbody></table>` : '<div class="muted">Nobody home in the next week.</div>'}</div>

      <h2>Tickets expiring within 60 days</h2>
      <div class="card scroll">${expiring.length ? `<table><thead><tr><th>Member</th><th>Ticket</th><th>Expires</th><th>Days left</th></tr></thead><tbody>${expiring.map(t => { const m = byId(t.member_id), n = RH.daysLeft(t.expires_on); return `<tr><td><b>${E(m.first_name || "?")}</b><div class="muted">${E(m.email || "")}</div></td><td>${E(t.name)}</td><td>${RH.fmt(t.expires_on)}</td><td><span class="badge ${n <= 30 ? "b-red" : "b-warn"}">${n < 0 ? "Expired" : n}</span></td></tr>`; }).join("")}</tbody></table>` : '<div class="muted">None.</div>'}</div>

      <h2>All members</h2>
      <div class="card scroll">${M.length ? `<table><thead><tr><th>Name</th><th>Phone</th><th>Rotation</th><th>Next home</th><th>Edmonton</th><th>Plan pick</th><th>Joined</th><th>Trial ends</th></tr></thead><tbody>${withWeeks.map(({ m, w }) => `<tr><td><b>${E(m.first_name)}</b><div class="muted">${E(m.email)}</div></td><td>${E(m.phone || "-")}</td><td>${E(m.rotation)}</td><td>${w ? RH.fmt(w.start) : ""}</td><td>${m.lives_in_edmonton ? "Yes" : "No"}</td><td>${payLabel(m)}</td><td>${m.created_at ? E(new Date(m.created_at).toLocaleDateString("en-CA")) : ""}</td><td>${m.created_at ? trialCell(m) : ""}</td></tr>`).join("")}</tbody></table>` : '<div class="muted">No members yet.</div>'}</div>`;

    view.querySelectorAll("[data-save]").forEach(btn => btn.onclick = async () => {
      const tr = btn.closest("tr"), id = Number(tr.dataset.id), patch = {};
      tr.querySelectorAll("[data-f]").forEach(i => patch[i.dataset.f] = i.value || null);
      if (patch.booked_for) patch.booked_for = new Date(patch.booked_for).toISOString();
      if (patch.status === "Booked" && !patch.booked_for) { alertBox("Add the booked time before marking it Booked."); return; }
      btn.disabled = true;
      try {
        await RHData.updateBooking(id, patch);
        let note = "";
        if (patch.status === "Booked") {
          try { const r = await RHData.notify("booked", { booking_id: id }); note = r.skipped ? "Saved (confirmation already sent for this time)." : r.demo ? "Saved (demo: no email)." : "Saved. Confirmation emailed to " + r.sent_to + "."; }
          catch (e) { note = "Saved, but the confirmation email failed: " + e.message; }
        }
        await load(); if (note) alertBox(note);
      } catch (e) { alertBox(e.message); btn.disabled = false; }
    });
    view.querySelectorAll("[data-ai]").forEach(btn => btn.onclick = async () => {
      const id = Number(btn.closest("tr").dataset.id), b = B.find(x => x.id === id);
      if (!confirm(`The AI assistant will phone ${b.place_name || "the business"} (${b.place_phone}) now to book: ${b.service}. It says it's an automated assistant. Costs about 20 to 50 cents. Call now?`)) return;
      btn.disabled = true;
      try { await RHData.aiCall("call", { booking_id: id }); await load(); alertBox("Calling now. The result shows here in a few minutes, and you'll get an email."); }
      catch (e) { alertBox(e.message); btn.disabled = false; }
    });
    if ($("#aiSetup")) $("#aiSetup").onclick = async () => {
      if (!confirm("Set up AI calling? This creates the AI caller in your Retell account and buys a Canadian phone number for $2 a month (billed by Retell).")) return;
      $("#aiSetup").disabled = true;
      try { const r = await RHData.aiCall("setup", { buy_number: true }); await load(); alertBox("AI calling is set up. Calls will come from " + r.from_number + "."); }
      catch (e) { alertBox(e.message); $("#aiSetup").disabled = false; }
    };
    $("#csv").onclick = () => downloadCSV(withWeeks);
    $("#pgo").onclick = searchPlaces;
    $("#pq").onkeydown = e => { if (e.key === "Enter") searchPlaces(); };
  }

  // 5th+ booking in a calendar month, made after the member's free trial: charge $3
  function extraFee(b, m) {
    if (!m || !m.created_at || b.status === "Cancelled") return false;
    if (new Date(b.created_at) < RH.trialEnd(m)) return false;
    return RH.monthIndex(B, b) >= RH.INCLUDED_BOOKINGS;
  }
  function trialCell(m) {
    const end = RH.trialEnd(m), left = Math.round((end - RH.today()) / 86400000);
    return RH.fmt(RH.toISO(end)) + (left > 0 ? ` <span class="muted">(${left}d)</span>` : ' <span class="badge b-warn">Ended</span>');
  }
  const CAT_NAMES = { D: "Dentist", M: "Doctor / clinic", O: "Eye care", P: "Physio", C: "Chiropractor", H: "Hair", K: "Massage", L: "Dry cleaning",
    R: "Car repair", T: "Tires", W: "Car wash", G: "Registry", A: "Furnace / HVAC", V: "Vet", Y: "Pet grooming" };
  async function searchPlaces() {
    const box = $("#pres"); box.innerHTML = '<div class="muted">Searching…</div>';
    try {
      const rows = await RHData.searchPlaces($("#pq").value.trim(), $("#pc").value);
      if (!rows.length) { box.innerHTML = '<div class="muted">No places found.</div>'; return; }
      box.innerHTML = `<table><thead><tr><th>Place</th><th>Type</th><th>Address</th><th>Phone</th><th>Partner</th><th>Hidden</th><th></th></tr></thead><tbody>${rows.map(p => `<tr data-pid="${p.id}">
        <td><b>${E(p.name)}</b></td><td>${E(CAT_NAMES[p.cat] || p.cat)}</td>
        <td><input data-k="address" type="text" value="${E(p.address || "")}"></td><td><input data-k="phone" type="text" value="${E(p.phone || "")}"></td>
        <td><input data-k="partner" type="checkbox" ${p.partner ? "checked" : ""} style="width:20px;height:20px"></td>
        <td><input data-k="hidden" type="checkbox" ${p.hidden ? "checked" : ""} style="width:20px;height:20px"></td>
        <td><button class="ghost" data-psave>Save</button></td></tr>`).join("")}</tbody></table>`;
      box.querySelectorAll("[data-psave]").forEach(btn => btn.onclick = async () => {
        const tr = btn.closest("tr"), patch = {};
        tr.querySelectorAll("[data-k]").forEach(i => patch[i.dataset.k] = i.type === "checkbox" ? i.checked : (i.value.trim() || null));
        btn.disabled = true; btn.textContent = "Saving…";
        try { await RHData.updatePlace(Number(tr.dataset.pid), patch); btn.textContent = "Saved"; } catch (e) { btn.textContent = "Error"; alertBox(e.message); }
        setTimeout(() => { btn.disabled = false; btn.textContent = "Save"; }, 1500);
      });
    } catch (e) { box.innerHTML = '<p class="err">' + E(e.message) + '</p>'; }
  }
  function payLabel(m) { return ({ concierge: "Concierge $7.99", alerts: "Alerts $3.99", no: "Neither", yes: "Yes", maybe: "Maybe" })[m.pay_answer] || "Not asked yet"; }
  function toLocal(iso) { const d = new Date(iso); return RH.toISO(d) + "T" + String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0"); }
  function alertBox(msg) { const p = document.createElement("div"); p.className = "card"; p.style.cssText = "background:#FFF1D6;color:#8A4B00"; p.textContent = msg; view.prepend(p); window.scrollTo(0, 0); }
  function downloadCSV(rows) {
    const head = ["Name", "Email", "Phone", "Rotation", "Next days off", "Lives in Edmonton?", "Plan pick", "Tickets tracked", "Joined", "Trial ends"];
    const cell = v => '"' + String(v == null ? "" : v).replace(/"/g, '""') + '"';
    const lines = [head.map(cell).join(",")].concat(rows.map(({ m, w }) => [m.first_name, m.email, m.phone || "", m.rotation, w ? w.start : "", m.lives_in_edmonton ? "Yes" : "No",
      payLabel(m), T.filter(t => t.member_id === m.id).map(t => t.name).join("; "), m.created_at ? m.created_at.slice(0, 10) : "",
      m.created_at ? RH.toISO(RH.trialEnd(m)) : ""].map(cell).join(",")));
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/csv" })); a.download = "rotahaus-members.csv"; a.click();
  }

  boot();
})();
