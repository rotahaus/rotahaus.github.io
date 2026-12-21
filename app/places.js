// Nearby places for a service, from OpenStreetMap (free, no key).
(function () {
  // Service -> place categories in the database (D dentist, M doctor/clinic, H hair, T tires, R car repair,
  // W car wash, O eye care, C chiropractor, P physio, K massage, L dry cleaning, V vet, Y pet grooming, A furnace/HVAC, G registry).
  // Services not listed are picked by RotaHaus.
  const CATS = {
    "Haircut": ["H"], "Massage": ["K"], "Dry cleaning": ["L"],
    "Dentist": ["D"], "Doctor": ["M"], "Eye exam": ["O"], "Physio": ["P"], "Chiropractor": ["C"],
    "Oil change": ["R"], "Tire swap": ["T", "R"], "Car detailing": ["W"], "Licence & registration": ["G"],
    "Furnace service": ["A"], "Vet": ["V"], "Pet grooming": ["Y"]
  };
  function km(aLat, aLon, bLat, bLon) {
    const R = 6371, r = Math.PI / 180;
    const dLat = (bLat - aLat) * r, dLon = (bLon - aLon) * r;
    const x = Math.sin(dLat / 2) ** 2 + Math.cos(aLat * r) * Math.cos(bLat * r) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(x));
  }

  async function nearby(service, lat, lon, limit) {
    const cats = CATS[service]; if (!cats) return [];
    const rows = await RHData.places(cats);
    const seen = new Set();
    return rows
      .map(p => ({ ...p, km: km(lat, lon, p.lat, p.lon) }))
      .filter(p => !seen.has(p.name.toLowerCase()) && seen.add(p.name.toLowerCase()))
      .sort((a, b) => (b.partner === true) - (a.partner === true) || a.km - b.km)
      .slice(0, limit || 6);
  }

  function myLocation() {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) return reject(new Error("This phone can't share its location. Type your area instead."));
      navigator.geolocation.getCurrentPosition(
        p => resolve({ lat: p.coords.latitude, lon: p.coords.longitude }),
        () => reject(new Error("Location is off. Type your area or postal code instead.")),
        { enableHighAccuracy: false, timeout: 10000, maximumAge: 600000 });
    });
  }

  // Area or postal code -> coordinates (Edmonton area first)
  async function lookup(text) {
    const url = "https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=ca&q=" + encodeURIComponent(text + ", Alberta");
    const res = await fetch(url, { headers: { "Accept-Language": "en" } });
    const j = await res.json();
    if (!j.length) throw new Error("Couldn't find that area. Try a postal code like T6W 1A2.");
    return { lat: +j[0].lat, lon: +j[0].lon };
  }

  function mapLink(p) { return "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(p.name + (p.address ? ", " + p.address : "") + " Edmonton"); }

  window.RHPlaces = { hasPlaces: s => !!CATS[s], nearby, myLocation, lookup, mapLink };
})();
