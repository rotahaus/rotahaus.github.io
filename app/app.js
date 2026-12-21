// RotaHaus member app
(function () {
  const $ = s => document.querySelector(s);
  const E = RH.esc;
  const view = $("#view");
  const st = { spots: null, session: null, member: null, tickets: [], bookings: [], tab: "home", draft: null, book: null };

  $("#logo").innerHTML = RH.LOGO;
  if (RHData.demo) $("#demo").innerHTML = '<div class="demo">Demo mode: anything you enter stays on this device. <a href="admin.html" style="color:inherit;font-weight:700">Open admin screen ›</a></div>';

  function toast(msg) { const t = document.createElement("div"); t.className = "toast"; t.textContent = msg; document.body.appendChild(t); setTimeout(() => t.remove(), 2400); }
  function setTabs(show) {
    $("#tabs").hidden = !show;
    document.querySelectorAll("#tabs button").forEach(b => b.classList.toggle("on", b.dataset.tab === st.tab));
  }
  $("#tabs").addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; st.tab = b.dataset.tab; render(); window.scrollTo(0, 0); });

  async function boot() {
    try {
      st.session = await RHData.session();
      st.spots = await RHData.spotsLeft();
      if (st.session) await loadAll();
    } catch (e) { view.innerHTML = '<p class="err">Could not load: ' + E(e.message) + '</p>'; return; }
    render();
  }
  RHData.onAuth(async s => { st.session = s; if (s) await loadAll(); render(); });

  async function loadAll() {
    const uid = st.session.user.id;
    st.member = await RHData.getMember(uid);
    if (st.member) { st.tickets = await RHData.tickets(uid); st.bookings = await RHData.bookings(uid); }
  }

  function render() {
    view.onclick = null;
    if (!st.session) { setTabs(false); return renderSignIn(); }
    if (!st.member) { setTabs(false); return renderSignup(); }
    setTabs(true);
    ({ home: renderHome, book: renderBook, tickets: renderTickets, me: renderMe })[st.tab]();
  }

  // ---------- Sign in (email link, no password) ----------
  function renderSignIn(sent) {
    view.innerHTML = `
      <h1>Your days off, handled.</h1>
      <p class="sub">Ticket reminders and home-week bookings for rotation workers.</p>${offerHTML()}
      ${sent ? `<div class="card"><b>Check your email.</b><div class="muted">We sent a sign-in link to ${E(sent)}. Open it on the device you want to use.</div></div>` : `
      <label for="em">Email</label>
      <input id="em" type="email" autocomplete="email" inputmode="email" placeholder="you@example.com">
      <button class="main" id="go">Email me a sign-in link</button>
      <div class="muted" style="margin-top:10px">No password. We email you a link each time you sign in.</div>
      <div id="msg"></div>`}`;
    if (sent) return;
    $("#go").onclick = async () => {
      const em = $("#em").value.trim();
      if (!/^\S+@\S+\.\S+$/.test(em)) { $("#msg").innerHTML = '<p class="err">Enter a valid email.</p>'; return; }
      $("#go").disabled = true;
      try { await RHData.sendLink(em, location.origin + location.pathname); renderSignIn(em); }
      catch (e) { $("#msg").innerHTML = '<p class="err">' + E(e.message) + '</p>'; $("#go").disabled = false; }
    };
  }

  // Rotation picker: presets plus Custom (any days on / days off)
  function rotPicker(value, custom) {
    const isCustom = custom || (value && !RH.PRESETS.includes(value));
    const [on, off] = RH.parseRot(value) || ["", ""];
    return pills("rotation", RH.PRESETS.concat([["custom", "Custom"]]), isCustom ? "custom" : value) +
      (isCustom ? `<div class="row" style="margin-top:10px;justify-content:flex-start"><input id="ron" type="text" inputmode="numeric" maxlength="2" placeholder="Days on" value="${isCustom ? on : ""}" style="width:110px"><span>/</span><input id="roff" type="text" inputmode="numeric" maxlength="2" placeholder="Days off" value="${isCustom ? off : ""}" style="width:110px"></div>` : "");
  }
  function readCustom() { const a = $("#ron"), b = $("#roff"); return a && b ? (a.value.trim() + "/" + b.value.trim()) : ""; }

  // Home-week preview so people catch a wrong date or rotation right away
  function previewHTML(rot, date) {
    if (!RH.parseRot(rot) || !date) return "";
    const ws = RH.homeWeeks(date, rot, 3);
    if (!ws.length) return "";
    const short = iso => new Date(iso + "T00:00:00").toLocaleDateString("en-CA", { month: "short", day: "numeric" });
    return `<div class="card" style="background:var(--okbg);border-color:#BFDCC8"><b>Your days off</b>
      <div style="margin:6px 0">${ws.map(w => `${short(w.start)} to ${short(w.end)}${w.isHomeNow ? " (now)" : ""}`).join("<br>")}</div>
      <div class="muted">Look right? If not, check the date and your rotation.</div></div>`;
  }
  function bindPreview(getRot) {
    const upd = () => { const el = $("#prev"); if (el) el.innerHTML = previewHTML(getRot(), $("#fo").value); };
    ["#fo", "#ron", "#roff"].forEach(id => { const el = $(id); if (el) el.addEventListener("input", upd); });
    upd();
  }

  // ---------- Sign-up ----------
  function pills(name, options, value) {
    return `<div class="pills" data-group="${name}">` + options.map(o => {
      const [v, label] = Array.isArray(o) ? o : [o, o];
      return `<button type="button" class="pill ${String(value) === String(v) ? "on" : ""}" data-v="${E(v)}">${E(label)}</button>`;
    }).join("") + `</div>`;
  }
  function bindPills(onPick) {
    view.querySelectorAll(".pills[data-group]").forEach(g => g.addEventListener("click", e => {
      const b = e.target.closest(".pill"); if (!b) return; onPick(g.dataset.group, b.dataset.v);
    }));
  }

  function renderSignup() {
    const d = st.draft || (st.draft = { first_name: "", rotation: "", first_day_off: "", lives_in_edmonton: "true", tickets: {}, consent: false });
    view.innerHTML = `
      <h1>Set up your account</h1>
      <p class="sub">Takes about a minute. ${offerText()} After that: Concierge $7.99 a month (we book everything for you) or Alerts $3.99 a month. We use this to work out your home weeks and remind you before tickets expire.</p>
      <label for="fn">First name</label>
      <input id="fn" type="text" autocomplete="given-name" value="${E(d.first_name)}">
      <label for="ph">Mobile number (optional)</label>
      <input id="ph" type="tel" autocomplete="tel" inputmode="tel" placeholder="e.g. 780 555 0123" value="${E(d.phone || "")}">
      <div class="muted" style="margin-top:6px">Only used to text you about your bookings.</div>
      <label>Rotation (days on / days off)</label>${rotPicker(d.rotation, d.customRot)}
      <label for="fo">First day of your next days off</label>
      <input id="fo" type="date" value="${E(d.first_day_off)}">
      <div id="prev"></div>
      <label>Do you live in Edmonton on your days off?</label>${pills("lives_in_edmonton", [["true", "Yes"], ["false", "No"]], d.lives_in_edmonton)}
      <label>Tickets to track (optional, add more later)</label>
      ${pills("ticket", RH.TICKETS.map(t => [t, (d.tickets[t] !== undefined ? "✓ " : "") + t]), "")}
      <div id="tdates">${Object.keys(d.tickets).map(t => `<label for="t_${E(t)}">${E(t)} expires</label><input type="date" data-ticket="${E(t)}" id="t_${E(t)}" value="${E(d.tickets[t])}">`).join("")}</div>
      <label style="display:flex;gap:10px;align-items:flex-start;font-weight:400">
        <input type="checkbox" id="ok" ${d.consent ? "checked" : ""} style="width:22px;height:22px;margin-top:2px">
        <span class="muted">I agree that RotaHaus stores my details to send reminders and handle my booking requests. We never sell your information or share your schedule. You can delete your account any time. <a href="privacy.html" target="_blank" rel="noopener" style="color:var(--btn)">Privacy policy</a></span>
      </label>
      <button class="main" id="save">Finish</button>
      <div id="msg"></div>`;
    const keep = () => {
      d.first_name = $("#fn").value; d.phone = $("#ph").value; d.first_day_off = $("#fo").value; d.consent = $("#ok").checked;
      if (d.customRot) d.rotation = readCustom();
      view.querySelectorAll("[data-ticket]").forEach(i => d.tickets[i.dataset.ticket] = i.value);
    };
    bindPreview(() => d.customRot ? readCustom() : d.rotation);
    bindPills((g, v) => {
      keep();
      if (g === "ticket") { if (d.tickets[v] !== undefined) delete d.tickets[v]; else d.tickets[v] = ""; }
      else if (g === "rotation") { d.customRot = v === "custom"; d.rotation = v === "custom" ? "" : v; }
      else d[g] = v;
      renderSignup();
    });
    $("#save").onclick = async () => {
      keep();
      const phoneOk = !d.phone.trim() || (d.phone.replace(/\D/g, "").length >= 10 && d.phone.replace(/\D/g, "").length <= 11);
      const err = !d.first_name.trim() ? "Add your first name." : !phoneOk ? "Check your mobile number (10 digits), or leave it blank." : !RH.parseRot(d.rotation) ? (d.customRot ? "Enter your days on and days off as numbers." : "Pick your rotation.") : !d.first_day_off ? "Add the first day of your next days off." :
        Object.entries(d.tickets).some(([, v]) => !v) ? "Add an expiry date for each ticket you picked." : !d.consent ? "Tick the box to agree." : "";
      if (err) { $("#msg").innerHTML = '<p class="err">' + err + '</p>'; return; }
      $("#save").disabled = true;
      try {
        const u = st.session.user;
        await RHData.saveMember({ id: u.id, email: u.email, first_name: d.first_name.trim(), phone: d.phone.trim() || null, rotation: d.rotation, first_day_off: d.first_day_off,
          lives_in_edmonton: d.lives_in_edmonton === "true" });
        for (const [name, exp] of Object.entries(d.tickets)) await RHData.addTicket({ member_id: u.id, name, expires_on: exp });
        st.draft = null; await loadAll(); st.tab = "home"; render(); toast("You're set up.");
      } catch (e) { $("#msg").innerHTML = '<p class="err">' + E(e.message) + '</p>'; $("#save").disabled = false; }
    };
  }

  // ---------- Home ----------
  function ticketBadge(t) {
    const n = RH.daysLeft(t.expires_on);
    if (n < 0) return '<span class="badge b-red">Expired</span>';
    if (n <= 30) return `<span class="badge b-red">${n} days</span>`;
    if (n <= 60) return `<span class="badge b-warn">${n} days</span>`;
    return '<span class="badge b-ok">OK</span>';
  }

  function whenText(b) {
    if (b.booked_for) return new Date(b.booked_for).toLocaleString("en-CA", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
    return b.wanted_date ? "Wanted " + RH.fmt(b.wanted_date) : "Any day in your home week";
  }
  function title(b) { return b.service === "Ticket renewal course" && b.note && /renewal$/.test(b.note) ? b.note.replace(/ renewal$/, "") + " renewal course" : b.service; }
  function badge(s) {
    if (s === "Booked") return '<span class="badge b-ok">Confirmed</span>';
    if (s === "Done") return '<span class="badge b-ok">Done</span>';
    if (s === "Cancelled") return '<span class="badge b-grey">Cancelled</span>';
    return '<span class="badge b-warn">Requested</span>';
  }

  function renderHome() {
    const m = st.member, weeks = RH.homeWeeks(m.first_day_off, m.rotation, 3);
    const w = weeks[0];
    const short = iso => new Date(iso + "T00:00:00").toLocaleDateString("en-CA", { month: "short", day: "numeric" });
    const head = w.isHomeNow ? "You're home now" : w.daysUntil === 1 ? "You fly home tomorrow" : `You fly home in ${w.daysUntil} days`;
    const soon = st.tickets.filter(t => RH.daysLeft(t.expires_on) <= 60);
    const open = st.bookings.filter(b => b.status !== "Cancelled" && b.status !== "Done");
    view.innerHTML = `
      <div class="hero">
        <div class="muted">Hi ${E(m.first_name)} · ${E(m.rotation)} rotation</div>
        <h1>${head}</h1>
        <div class="muted">Home week: ${short(w.start)} – ${short(w.end)}</div>
      </div>
      ${m.pay_answer ? "" : `<div class="card"><b>Quick question</b><div class="muted" style="margin:4px 0 10px">After your free ${RH.trialDays(m)} days, which would you pick?</div>
        <div class="pills"><button class="pill" data-pay="concierge">Concierge $7.99</button><button class="pill" data-pay="alerts">Alerts $3.99</button><button class="pill" data-pay="no">Neither</button></div></div>`}
      <h2>Booked for your home week</h2>
      ${open.length ? open.map(b => `<button class="tap" data-open="${b.id}"><span><div class="t">${E(title(b))}</div><div class="s">${E(whenText(b))}</div></span>${badge(b.status)}</button>`).join("")
        : '<div class="muted">Nothing booked yet.</div>'}
      <button class="main slim" data-go="book">${open.length ? "Book something else" : "Book something for my days off"}</button>
      ${soon.length ? `<h2>Needs your attention</h2>${soon.map(t => { const n = RH.daysLeft(t.expires_on);
        const lastChance = n >= 0 && weeks[1] && t.expires_on < weeks[1].start;
        const sub = n < 0 ? "Renew before you go back to site. Tap to book it in your home week"
          : lastChance ? `This home week is your last chance before it expires. Tap to book it`
          : "Tap to book the course in your home week";
        return `<button class="tap attn" data-renew="${E(t.name)}">
        <span class="t">${E(t.name)} ${n < 0 ? "has expired" : n === 0 ? "expires today" : `expires in ${n} day${n === 1 ? "" : "s"}`}</span><span class="s"${lastChance || n < 0 ? ' style="color:var(--btn);font-weight:600"' : ""}>${sub}</span></button>`; }).join("")}` : ""}
      <h2>Coming up</h2>
      ${weeks.slice(1).map(x => `<div class="card row"><div><b>${short(x.start)} – ${short(x.end)}</b><div class="muted">Home in ${x.daysUntil} days</div></div></div>`).join("")}`;
    view.querySelectorAll("[data-go]").forEach(b => b.onclick = () => { st.tab = b.dataset.go; render(); });
    view.querySelectorAll("[data-open]").forEach(b => b.onclick = () => renderDetail(Number(b.dataset.open)));
    view.querySelectorAll("[data-renew]").forEach(b => b.onclick = () => {
      st.book = { service: "Ticket renewal course", wanted_date: "", note: b.dataset.renew + " renewal" }; st.tab = "book"; render(); window.scrollTo(0, 0);
    });
    view.querySelectorAll("[data-pay]").forEach(b => b.onclick = async () => {
      const a = b.dataset.pay;
      await RHData.saveMember({ ...m, pay_answer: a, would_pay: a === "no" ? false : true });
      await loadAll(); renderHome(); toast("Thanks!");
    });
  }

  // ---------- Booking detail ----------
  function renderDetail(id) {
    const b = st.bookings.find(x => x.id === id); if (!b) return renderHome();
    view.innerHTML = `
      <button class="link" id="back">‹ Back</button>
      <h1>${E(title(b))}</h1>
      <div class="card" style="display:flex;flex-direction:column;gap:12px">
        <div><div class="field">STATUS</div>${badge(b.status)}</div>
        <div><div class="field">WHEN</div><b>${E(whenText(b))}</b></div>
        <div><div class="field">WHERE</div><b>${b.booked_with ? E(b.booked_with) : b.place_name ? E(b.place_name) + " (your pick, not confirmed yet)" : "We'll confirm the shop"}</b>${!b.booked_with && b.place_address ? `<div class="muted">${E(b.place_address)}</div>` : ""}</div>
        ${b.note ? `<div><div class="field">DETAILS</div>${E(b.note)}</div>` : ""}
        ${b.contact ? `<div><div class="field">WE'LL REACH YOU BY</div>${E(b.contact)}${b.contact_phone ? " · " + E(b.contact_phone) : ""}</div>` : ""}
      </div>
      ${b.status === "Cancelled" || b.status === "Done" ? "" : `<button class="dark" id="cx">Cancel this request</button>
      <div class="muted" style="margin-top:8px">Need a different time? Cancel and book again, or email hello@rotahaus.ca.</div>`}`;
    $("#back").onclick = () => renderHome();
    const cx = $("#cx");
    if (cx) cx.onclick = async () => {
      if (cx.dataset.sure !== "1") { cx.dataset.sure = "1"; cx.textContent = "Tap again to cancel"; return; }
      await RHData.cancelBooking(id); st.bookings = await RHData.bookings(st.session.user.id); renderHome(); toast("Request cancelled");
    };
  }

  // ---------- Book ----------
  function homeDays() {
    const out = [];
    RH.homeWeeks(st.member.first_day_off, st.member.rotation, 2).forEach(w => {
      let d = new Date(w.start + "T00:00:00"); const end = new Date(w.end + "T00:00:00"); const t = RH.today();
      for (; d <= end; d = RH.addDays(d, 1)) if (d >= t) out.push(RH.toISO(d));
    });
    return out;
  }
  function renderBook(done) {
    const b = st.book || (st.book = { service: "", wanted_date: "", note: "" });
    if (!b.contact) b.contact = st.member.phone ? "Text" : "Email";
    if (!b.where) b.where = "pick";
    if (done) {
      view.innerHTML = `<h1>Request sent</h1><div class="card"><b>${E(done.service)}</b><div class="muted">${done.wanted_date ? RH.fmt(done.wanted_date) : "Any day in your home week"}${done.place ? " · " + E(done.place.name) : ""}</div>
        <p>We'll handle everything with the shop or clinic and send you the confirmed time and place, usually within 24 hours. It also shows on your Home screen.</p></div>
        <button class="main" id="again">Book something else</button>`;
      $("#again").onclick = () => renderBook();
      return;
    }
    const days = homeDays();
    view.innerHTML = `
      <h1>Book for your days off</h1>
      <p class="sub">Tell us what you need. We deal with the shop or clinic for you. You just get the confirmed time.</p>
      ${st.member.lives_in_edmonton === false ? `<div class="card" style="background:var(--warnbg);color:var(--warn)"><b>Booking is Edmonton-only for now.</b> Your reminders work anywhere. Send a request anyway and we'll tell you if we can help in your city.</div>` : ""}
      <label>What do you need?</label>
      ${RH.SERVICE_GROUPS.map(([g, list]) => `${g ? `<div class="muted" style="margin:10px 0 6px;font-size:12px;font-weight:700;letter-spacing:.4px;text-transform:uppercase">${g}</div>` : '<div style="height:10px"></div>'}${pills("service", list, b.service)}`).join("")}
      ${whereHTML(b)}
      <label for="wd">Which day?</label>
      <select id="wd"><option value="">Any day in my home week</option>${days.map(d => `<option value="${d}" ${b.wanted_date === d ? "selected" : ""}>${RH.fmt(d)}</option>`).join("")}</select>
      <label for="nt">Details (optional)</label>
      <textarea id="nt" placeholder="e.g. Ford F-150, synthetic oil. Or: fade, morning if possible.">${E(b.note)}</textarea>
      <label>How should we send you the confirmed time?</label>
      ${pills("contact", ["Text", "Call", "Email"], b.contact)}
      ${b.contact !== "Email" ? `<input id="bp" type="tel" inputmode="tel" placeholder="Mobile number" value="${E(b.phone || st.member.phone || "")}" style="margin-top:10px">` : ""}
      ${capNotice()}
      <button class="main" id="send">Send request</button><div id="msg"></div>`;
    const keep = () => { b.wanted_date = $("#wd").value; b.note = $("#nt").value; if ($("#bp")) b.phone = $("#bp").value; if ($("#area")) b.area = $("#area").value; };
    bindPills((g, v) => { keep(); if (g === "service" && v !== b.service) { b.places = null; b.place = null; b.placeErr = ""; } b[g] = v; renderBook(); });
    const search = async (getLoc) => {
      keep(); b.loading = true; b.placeErr = ""; b.places = null; b.place = null; renderBook();
      try { const loc = await getLoc(); b.places = await RHPlaces.nearby(b.service, loc.lat, loc.lon, 6); if (!b.places.length) b.placeErr = "Nothing found nearby. Pick \"You choose for me\" and we'll find one."; }
      catch (e) { b.placeErr = e.message; }
      b.loading = false; renderBook();
    };
    if ($("#near")) $("#near").onclick = () => search(RHPlaces.myLocation);
    if ($("#areaGo")) $("#areaGo").onclick = () => { const a = ($("#area").value || "").trim(); if (!a) return; search(() => RHPlaces.lookup(a)); };
    view.querySelectorAll("[data-report]").forEach(a => a.onclick = e => {
      e.preventDefault(); e.stopPropagation();
      const p = b.places[+a.dataset.report];
      RHData.notify("report", { place_id: p.id, message: "Reported from the Book screen" }).then(() => toast("Thanks, we'll check it")).catch(() => toast("Couldn't send. Email hello@rotahaus.ca"));
    });
    view.querySelectorAll("[data-place]").forEach(el => el.onclick = e => {
      if (e.target.closest("a")) return;
      keep(); const p = b.places[+el.dataset.place]; b.place = b.place && b.place.name === p.name ? null : p; renderBook();
    });
    $("#send").onclick = async () => {
      keep();
      if (!b.service) { $("#msg").innerHTML = '<p class="err">Pick what you need.</p>'; return; }
      if (b.where === "choose" && RHPlaces.hasPlaces(b.service) && !b.place) { $("#msg").innerHTML = '<p class="err">Tap a place in the list, or choose "You choose for me".</p>'; return; }
      const digits = (b.phone || "").replace(/\D/g, "");
      if (b.contact !== "Email" && (digits.length < 10 || digits.length > 11)) { $("#msg").innerHTML = '<p class="err">Add your mobile number, or choose Email.</p>'; return; }
      $("#send").disabled = true;
      try {
        const newId = await RHData.addBooking({ member_id: st.session.user.id, service: b.service, wanted_date: b.wanted_date || null, note: b.note.trim() || null,
          contact: b.contact, contact_phone: b.contact === "Email" ? null : b.phone.trim(),
          ...(b.where === "choose" && b.place ? { place_name: b.place.name, place_address: b.place.address || null, place_phone: b.place.phone || null, place_lat: b.place.lat, place_lon: b.place.lon } : {}) });
        RHData.notify("request", { booking_id: newId }).catch(() => {});
        if (b.contact !== "Email" && !st.member.phone) { await RHData.saveMember({ ...st.member, phone: b.phone.trim() }); await loadAll(); }
        st.bookings = await RHData.bookings(st.session.user.id);
        const sent = { ...b }; st.book = null; renderBook(sent);
      } catch (e) { $("#msg").innerHTML = '<p class="err">' + E(e.message) + '</p>'; $("#send").disabled = false; }
    };
  }

  // After the free trial, Concierge includes RH.INCLUDED_BOOKINGS bookings a month; more are $3 each
  function capNotice() {
    if (RH.inTrial(st.member)) return "";
    const used = RH.monthIndex(st.bookings.map(x => ({ ...x, member_id: st.member.id })), { member_id: st.member.id });
    if (used < RH.INCLUDED_BOOKINGS) return `<div class="muted" style="margin-top:12px">${used} of ${RH.INCLUDED_BOOKINGS} bookings used this month.</div>`;
    return `<div class="card" style="margin-top:14px;background:var(--warnbg);color:var(--warn)"><b>You've used your ${RH.INCLUDED_BOOKINGS} bookings this month.</b> This one is $3 extra, added to your next bill.</div>`;
  }

  // "Where?" step: let RotaHaus choose, or pick from the closest places on the map
  function whereHTML(b) {
    if (!b.service) return "";
    if (!RHPlaces.hasPlaces(b.service)) {
      const note = { "Ticket renewal course": "We'll book a certified course near you.", "House cleaning": "We send a trusted cleaner while you're away or home. Tell us the size of your place in Details.",
        "Snow removal": "We line up snow clearing for while you're at camp. Add your address in Details.", "Other": "Tell us what you need in Details and we'll sort it out." }[b.service];
      return note ? `<div class="muted" style="margin-top:10px">${note}</div>` : "";
    }
    let h = `<label>Where?</label>${pills("where", [["pick", "You choose for me"], ["choose", "I'll pick from places near me"]], b.where)}`;
    if (b.where !== "choose") return h + '<div class="muted" style="margin-top:6px">We pick a good place close to you, often a RotaHaus partner.</div>';
    if (b.loading) return h + '<div class="card muted">Finding places near you…</div>';
    if (!b.places) {
      h += `<button class="main slim" id="near" style="margin-top:12px">📍 Find ${E(b.service.toLowerCase())} near me</button>
        <div class="row" style="margin-top:10px"><input id="area" type="text" placeholder="Or type your area or postal code" value="${E(b.area || "")}"><button class="ghost" id="areaGo">Search</button></div>`;
    } else {
      h += `<div class="muted" style="margin:10px 0 4px">Tap one. Closest first.</div>` + b.places.map((p, i) => {
        const on = b.place && b.place.name === p.name;
        return `<button class="tap" data-place="${i}" style="${on ? "outline:2px solid var(--btn)" : ""}"><span><div class="t">${on ? "✓ " : ""}${E(p.name)}${p.partner ? ' <span class="badge b-ok">★ Partner</span>' : ""}</div>
          <div class="s">${p.km < 1 ? Math.round(p.km * 1000) + " m" : p.km.toFixed(1) + " km"}${p.address ? " · " + E(p.address) : ""}</div></span>
          <span style="display:flex;flex-direction:column;align-items:flex-end;gap:4px"><a class="link" href="${RHPlaces.mapLink(p)}" target="_blank" rel="noopener" style="text-decoration:none;font-size:14px">Map</a>
          ${p.id ? `<a class="link" href="#" data-report="${i}" style="text-decoration:none;font-size:12px;color:var(--muted)">Info wrong?</a>` : ""}</span></button>`;
      }).join("") + `<button class="link" id="near">Search again</button>`;
    }
    if (b.placeErr) h += `<p class="err">${E(b.placeErr)}</p>`;
    return h;
  }

  // ---------- Tickets ----------
  function renderTickets() {
    view.innerHTML = `
      <h1>My tickets</h1>
      <p class="sub">We email you 60, 30 and 7 days before each one expires.</p>
      <div class="list">${st.tickets.length ? st.tickets.map(t => `<div class="card row"><div><b>${E(t.name)}</b><div class="muted">Expires ${RH.fmt(t.expires_on)}</div></div>
        <div style="display:flex;gap:8px;align-items:center">${ticketBadge(t)}<button class="ghost" data-del="${t.id}" aria-label="Remove ${E(t.name)}">Remove</button></div></div>`).join("") : '<div class="card muted">No tickets yet.</div>'}</div>
      <h2>Add a ticket</h2>
      <label for="tn">Ticket</label>
      <select id="tn">${RH.TICKETS.map(t => `<option>${E(t)}</option>`).join("")}<option value="__other">Other (WHMIS, Ground Disturbance, etc.)…</option></select>
      <input id="to" type="text" placeholder="Ticket name" style="margin-top:8px" hidden>
      <label for="te">Expiry date</label><input id="te" type="date">
      <button class="main" id="add">Add ticket</button><div id="msg"></div>`;
    $("#tn").onchange = () => { $("#to").hidden = $("#tn").value !== "__other"; };
    view.querySelectorAll("[data-del]").forEach(b => b.onclick = async () => {
      await RHData.deleteTicket(Number(b.dataset.del)); st.tickets = await RHData.tickets(st.session.user.id); renderTickets(); toast("Removed");
    });
    $("#add").onclick = async () => {
      const name = $("#tn").value === "__other" ? $("#to").value.trim() : $("#tn").value, exp = $("#te").value;
      if (!name || !exp) { $("#msg").innerHTML = '<p class="err">Add the ticket and its expiry date.</p>'; return; }
      await RHData.addTicket({ member_id: st.session.user.id, name, expires_on: exp });
      st.tickets = await RHData.tickets(st.session.user.id); renderTickets(); toast("Ticket added");
    };
  }

  function trialEnd(m) { return RH.trialEnd(m); }
  function trialText(m) {
    const end = trialEnd(m), left = Math.round((end - RH.today()) / 86400000);
    const when = end.toLocaleDateString("en-CA", { month: "long", day: "numeric" });
    const plans = `<br><br><b>Concierge, $7.99 a month:</b> we book for your days off (${RH.INCLUDED_BOOKINGS} bookings a month included, $3 each after that), plus all alerts.<br><b>Alerts, $3.99 a month:</b> home-week and ticket reminders only.<br><br>Prices locked in for the first ${RH.FOUNDING_SPOTS} members. Cancel anytime.`;
    return (left > 0 ? `Free trial: ${left} day${left === 1 ? "" : "s"} left (until ${when}). Unlimited bookings until then.` : `Your free ${RH.trialDays(m)} days are over.`) + plans;
  }
  // Founding offer text, using the live count of spots left (st.spots: null = unknown)
  function offerText() {
    const n = st.spots;
    if (n === 0) return "Free for your first 30 days.";
    return `Founding offer: free for 60 days for our first ${RH.FOUNDING_SPOTS} members${n != null ? ` (${n} spot${n === 1 ? "" : "s"} left)` : ""}.`;
  }
  function offerHTML() { return `<div class="card" style="margin-top:14px"><b>${E(offerText())}</b><div class="muted">Then Concierge $7.99 a month or Alerts $3.99. No card needed to start.</div></div>`; }

  // ---------- Me ----------
  function renderMe() {
    const m = st.member;
    view.innerHTML = `
      <h1>${E(m.first_name)}</h1>
      <p class="sub">${E(m.email)}</p>
      <label for="mph">Mobile number (optional)</label>
      <input id="mph" type="tel" inputmode="tel" value="${E(m.phone || "")}" placeholder="e.g. 780 555 0123">
      <label>Rotation (days on / days off)</label><div id="rp">${rotPicker(m.rotation)}</div>
      <label for="fo">First day of a days-off block</label>
      <input id="fo" type="date" value="${E(m.first_day_off)}">
      <div id="prev"></div>
      <div class="muted" style="margin-top:6px">Schedule changed? Update this and your home weeks move with it.</div>
      <button class="main" id="save">Save changes</button>
      <div class="card" style="margin-top:24px"><b>Plan</b><div class="muted">${trialText(m)}</div></div>
      <button class="ghost" id="out" style="margin-top:12px">Sign out</button>
      <div style="margin-top:28px;display:flex;gap:16px;align-items:center;flex-wrap:wrap">
        <a href="privacy.html" target="_blank" rel="noopener" class="link" style="text-decoration:none">Privacy policy</a>
        <button class="link" id="del" style="color:#9B2C1A">Delete my account</button>
      </div>
      ${RHData.demo ? '<a class="link" href="admin.html" style="display:inline-block;margin-top:16px;text-decoration:none">Open the admin screen (demo only) ›</a>' : ""}`;
    const ed = { rotation: m.rotation, custom: !RH.PRESETS.includes(m.rotation) };
    view.onclick = e => {
      const b = e.target.closest(".pills[data-group] .pill"); if (!b) return;
      const g = b.closest(".pills").dataset.group, v = b.dataset.v;
      if (g === "rotation") { ed.custom = v === "custom"; if (!ed.custom) ed.rotation = v; $("#rp").innerHTML = rotPicker(ed.custom ? "" : v, ed.custom); bindPreview(meRot); return; }
      ed[g] = v; view.querySelectorAll(`.pills[data-group="${g}"] .pill`).forEach(p => p.classList.toggle("on", p.dataset.v === v));
    };
    const meRot = () => ed.custom ? readCustom() : ed.rotation;
    bindPreview(meRot);
    $("#save").onclick = async () => {
      const fo = $("#fo").value; if (!fo) return toast("Add a date");
      if (ed.custom) ed.rotation = readCustom();
      if (!RH.parseRot(ed.rotation)) return toast("Enter days on and days off as numbers");
      const ph = $("#mph").value.trim(), pd = ph.replace(/\D/g, "");
      if (ph && (pd.length < 10 || pd.length > 11)) return toast("Check your mobile number");
      await RHData.saveMember({ ...m, phone: ph || null, rotation: ed.rotation, first_day_off: fo });
      await loadAll(); toast("Saved");
    };
    $("#del").onclick = async () => {
      const d = $("#del");
      if (d.dataset.sure !== "1") { d.dataset.sure = "1"; d.textContent = "Tap again to delete everything"; return; }
      d.disabled = true; d.textContent = "Deleting…";
      try { await RHData.notify("delete-account", {}); await RHData.signOut(); st.member = null; st.session = RHData.demo ? await RHData.session() : null; render(); toast("Your account was deleted"); }
      catch (e) { d.disabled = false; d.textContent = "Delete my account"; toast("Couldn't delete: " + e.message); }
    };
    $("#out").onclick = async () => { await RHData.signOut(); st.member = null; st.session = RHData.demo ? await RHData.session() : null; render(); };
  }

  boot();
})();
