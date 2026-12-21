// Data access for RotaHaus. Uses Supabase when config.js is filled in;
// otherwise runs in demo mode, saving to this browser only.
(function () {
  const S = RH.makeStore();
  const LS = "rotahaus_demo_v1";

  function load() { try { return JSON.parse(localStorage.getItem(LS)) || {}; } catch (e) { return {}; } }
  function save(d) { try { localStorage.setItem(LS, JSON.stringify(d)); } catch (e) {} }
  function db() { const d = load(); d.members = d.members || []; d.tickets = d.tickets || []; d.bookings = d.bookings || []; d.seq = d.seq || 1; return d; }
  const DEMO_ID = "demo-user";

  async function q(p) { const { data, error } = await p; if (error) throw new Error(error.message); return data; }

  const API = {
    demo: S.demo,
    adminEmail: (S.cfg && S.cfg.ADMIN_EMAIL) || "hello@rotahaus.ca",

    async session() {
      if (S.demo) return { user: { id: DEMO_ID, email: "demo@rotahaus.ca" } };
      const { data } = await S.sb.auth.getSession();
      return data.session;
    },
    onAuth(cb) { if (!S.demo) S.sb.auth.onAuthStateChange((_e, s) => cb(s)); },
    async sendLink(email, redirect) {
      if (S.demo) return;
      await q(S.sb.auth.signInWithOtp({ email, options: { emailRedirectTo: redirect } }));
    },
    async signOut() { if (S.demo) { localStorage.removeItem(LS); return; } await S.sb.auth.signOut(); },

    // ----- member -----
    async getMember(uid) {
      if (S.demo) return db().members.find(m => m.id === uid) || null;
      const rows = await q(S.sb.from("members").select("*").eq("id", uid).limit(1));
      return rows[0] || null;
    },
    async saveMember(m) {
      if (S.demo) { const d = db(); d.members = d.members.filter(x => x.id !== m.id); d.members.push({ created_at: new Date().toISOString(), ...m }); save(d); return; }
      await q(S.sb.from("members").upsert(m));
    },
    async tickets(uid) {
      if (S.demo) return db().tickets.filter(t => t.member_id === uid).sort((a, b) => a.expires_on.localeCompare(b.expires_on));
      return q(S.sb.from("tickets").select("*").eq("member_id", uid).order("expires_on"));
    },
    async addTicket(t) {
      if (S.demo) { const d = db(); d.tickets.push({ id: d.seq++, ...t }); save(d); return; }
      await q(S.sb.from("tickets").insert(t));
    },
    async deleteTicket(id) {
      if (S.demo) { const d = db(); d.tickets = d.tickets.filter(t => t.id !== id); save(d); return; }
      await q(S.sb.from("tickets").delete().eq("id", id));
    },
    async bookings(uid) {
      if (S.demo) return db().bookings.filter(b => b.member_id === uid).sort((a, b) => b.created_at.localeCompare(a.created_at));
      return q(S.sb.from("bookings").select("*").eq("member_id", uid).order("created_at", { ascending: false }));
    },
    async addBooking(b) {
      if (S.demo) { const d = db(); const id = d.seq++; d.bookings.push({ id, status: "Requested", created_at: new Date().toISOString(), ...b }); save(d); return id; }
      const row = await q(S.sb.from("bookings").insert(b).select("id").single());
      return row.id;
    },
    // Emails: "request", "booked", "report", "delete-account"
    async notify(action, payload) {
      if (S.demo) return { ok: true, demo: true };
      const { data, error } = await S.sb.functions.invoke("notify", { body: { action, ...payload } });
      if (error) { let msg = error.message; try { msg = (await error.context.json()).error || msg; } catch (e) {} throw new Error(msg); }
      if (data && data.error) throw new Error(data.error);
      return data;
    },
    // Founding offer: how many of the first 100 spots are left (public, no sign-in needed)
    async spotsLeft() {
      if (S.demo) return 100 - db().members.length;
      try { const { data, error } = await S.sb.rpc("founding_spots_left"); if (error) throw error; return data; } catch (e) { return null; }
    },
    // AI booking calls (admin only): "status", "setup", "call"
    async aiCall(action, payload) {
      if (S.demo) return { demo: true, has_key: false };
      const { data, error } = await S.sb.functions.invoke("ai-call", { body: { action, ...(payload || {}) } });
      if (error) { let msg = error.message; try { msg = (await error.context.json()).error || msg; } catch (e) {} throw new Error(msg); }
      if (data && data.error) throw new Error(data.error);
      return data;
    },
    async cancelBooking(id) { return API.updateBooking(id, { status: "Cancelled" }); },

    // ----- places (Edmonton list in the database) -----
    async places(cats) {
      if (S.demo) return [];
      return q(S.sb.from("places").select("id,name,address,phone,lat,lon,partner").in("cat", cats).eq("hidden", false).limit(1000));
    },

    // ----- admin -----
    async searchPlaces(text, cat) {
      if (S.demo) return [];
      let qy = S.sb.from("places").select("*").order("partner", { ascending: false }).order("name").limit(40);
      if (cat) qy = qy.eq("cat", cat);
      if (text) qy = qy.ilike("name", "%" + text + "%");
      return q(qy);
    },
    async updatePlace(id, patch) { if (S.demo) return; await q(S.sb.from("places").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", id)); },
    async allMembers() { if (S.demo) return db().members; return q(S.sb.from("members").select("*").order("created_at", { ascending: false })); },
    async allTickets() { if (S.demo) return db().tickets; return q(S.sb.from("tickets").select("*").order("expires_on")); },
    async allBookings() { if (S.demo) return db().bookings.slice().sort((a, b) => b.created_at.localeCompare(a.created_at)); return q(S.sb.from("bookings").select("*").order("created_at", { ascending: false })); },
    async updateBooking(id, patch) {
      if (S.demo) { const d = db(); const b = d.bookings.find(x => x.id === id); if (b) Object.assign(b, patch); save(d); return; }
      await q(S.sb.from("bookings").update(patch).eq("id", id));
    }
  };
  window.RHData = API;
})();
