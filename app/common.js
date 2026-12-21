// Shared helpers for the RotaHaus app and admin screen.
(function () {
  const DAY = 86400000;

  // Rotations: [days on, days off]
  const PRESETS = ["14/7", "21/7", "10/4", "7/7", "14/14", "8/6", "20/10"];
  // Any "days on/days off" works, e.g. "18/10". Returns [on, off] or null.
  function parseRot(s) { const m = /^(\d{1,2})\/(\d{1,2})$/.exec(String(s || "").trim()); if (!m) return null; const on = +m[1], off = +m[2]; return on >= 1 && off >= 1 && on + off <= 90 ? [on, off] : null; }
  const TICKETS = ["H2S Alive", "First Aid", "CSTS", "Fall Protection", "Driver's licence"];
  const SERVICE_GROUPS = [
    ["Personal", ["Haircut", "Massage", "Dry cleaning"]],
    ["Health", ["Dentist", "Doctor", "Eye exam", "Physio", "Chiropractor"]],
    ["Vehicle", ["Oil change", "Tire swap", "Car detailing", "Licence & registration"]],
    ["Home", ["House cleaning", "Snow removal", "Furnace service"]],
    ["Pets", ["Vet", "Pet grooming"]],
    ["Work", ["Ticket renewal course"]],
    ["", ["Other"]]
  ];
  const SERVICES = SERVICE_GROUPS.flatMap(g => g[1]);

  function toDate(s) { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); }
  function toISO(d) { return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
  function today() { const t = new Date(); return new Date(t.getFullYear(), t.getMonth(), t.getDate()); }
  function addDays(d, n) { return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); }
  function daysBetween(a, b) { return Math.round((b - a) / DAY); }

  // Given the first day of a known days-off block and the rotation, list the next `count` home blocks
  // that haven't ended yet (as of `from`).
  function homeWeeks(firstOffISO, rotation, count, from) {
    const r = parseRot(rotation); if (!r || !firstOffISO) return [];
    const [on, off] = r, cycle = on + off;
    from = from || today();
    let start = toDate(firstOffISO);
    // Jump close by whole cycles, then step so `start` is the first block that hasn't ended yet
    start = addDays(start, Math.floor(daysBetween(start, from) / cycle) * cycle);
    while (addDays(start, off - 1) < from) start = addDays(start, cycle);
    while (addDays(start, off - 1 - cycle) >= from) start = addDays(start, -cycle);
    const out = [];
    for (let i = 0; i < count; i++) {
      const s = addDays(start, i * cycle), e = addDays(s, off - 1);
      out.push({ start: toISO(s), end: toISO(e), isHomeNow: s <= from && from <= e, daysUntil: daysBetween(from, s) });
    }
    return out;
  }

  function fmt(iso) { if (!iso) return ""; return toDate(iso).toLocaleDateString("en-CA", { weekday: "short", month: "short", day: "numeric" }); }
  function daysLeft(iso) { return daysBetween(today(), toDate(iso)); }

  const LOGO = '<span class="logo"><b>R</b><svg viewBox="0 0 40 40" aria-hidden="true"><path d="M30.34 12.82A13.5 13.5 0 1 1 17.66 8.21" fill="none" stroke="#e2682b" stroke-width="5.6"/><path d="M16.79 3.29 25.54 6.82 18.53 13.13z" fill="#e2682b"/><path d="M13.4 21.6 20 15.8l6.6 5.8V29H13.4z" fill="#e2682b"/><rect x="18.1" y="23.2" width="3.8" height="5.8" fill="#F4EFE6"/></svg><b>TA</b><span class="haus">HAUS</span></span>';

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }

  // Data layer: Supabase when configured, otherwise a local demo store in this browser.
  function makeStore() {
    const cfg = window.ROTAHAUS_CONFIG || {};
    if (cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY && window.supabase) {
      const sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
      return { demo: false, sb, cfg };
    }
    return { demo: true, cfg };
  }

  window.RH = { PRESETS, parseRot, SERVICE_GROUPS, TICKETS, SERVICES, homeWeeks, fmt, daysLeft, toISO, today, addDays, LOGO, esc, makeStore };
})();
