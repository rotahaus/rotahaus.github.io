// Nearby places for a service, from OpenStreetMap (free, no key).
(function () {
  // Which kinds of map places match each service. Services not listed here are picked by RotaHaus.
  const TAGS = {
    "Haircut": ['["shop"="hairdresser"]', '["shop"="barber"]'],
    "Oil change": ['["shop"="car_repair"]', '["shop"="car"]["service"]'],
    "Tire swap": ['["shop"="tyres"]', '["shop"="car_repair"]'],
    "Car detailing": ['["amenity"="car_wash"]', '["shop"="car_repair"]["service:vehicle:detailing"]'],
    "Dentist": ['["amenity"="dentist"]', '["healthcare"="dentist"]'],
    "Doctor": ['["amenity"="doctors"]', '["amenity"="clinic"]', '["healthcare"="doctor"]']
  };
  const RADIUS = 8000; // metres
  const OVERPASS = "https://overpass-api.de/api/interpreter";

  function km(aLat, aLon, bLat, bLon) {
    const R = 6371, r = Math.PI / 180;
    const dLat = (bLat - aLat) * r, dLon = (bLon - aLon) * r;
    const x = Math.sin(dLat / 2) ** 2 + Math.cos(aLat * r) * Math.cos(bLat * r) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(x));
  }
  function address(t) {
    const street = [t["addr:housenumber"], t["addr:street"]].filter(Boolean).join(" ");
    return street ? street + (t["addr:city"] ? ", " + t["addr:city"] : "") : "";
  }

  async function nearby(service, lat, lon, limit) {
    const tags = TAGS[service]; if (!tags) return [];
    const q = `[out:json][timeout:20];(${tags.map(t => `nwr${t}(around:${RADIUS},${lat},${lon});`).join("")});out center tags 80;`;
    const res = await fetch(OVERPASS, { method: "POST", body: "data=" + encodeURIComponent(q) });
    if (!res.ok) throw new Error("Map search is busy. Try again in a minute.");
    const data = await res.json();
    const seen = new Set();
    return data.elements
      .map(e => {
        const t = e.tags || {}, pLat = e.lat ?? (e.center && e.center.lat), pLon = e.lon ?? (e.center && e.center.lon);
        return { name: t.name, address: address(t), phone: t.phone || t["contact:phone"] || "", lat: pLat, lon: pLon, km: km(lat, lon, pLat, pLon) };
      })
      .filter(p => p.name && p.lat != null && !seen.has(p.name.toLowerCase()) && seen.add(p.name.toLowerCase()))
      .sort((a, b) => a.km - b.km)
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

  window.RHPlaces = { hasPlaces: s => !!TAGS[s], nearby, myLocation, lookup, mapLink };
})();
