/**
 * Road distance & location autocomplete utility using Photon (OSM),
 * Nominatim fallback, OSRM routing, and built-in Indian city coordinates fallback.
 */

const INDIA_CITIES = [
  { name: 'Chennai', state: 'Tamil Nadu', lat: 13.0827, lon: 80.2707 },
  { name: 'Coimbatore', state: 'Tamil Nadu', lat: 11.0168, lon: 76.9558 },
  { name: 'Madurai', state: 'Tamil Nadu', lat: 9.9252, lon: 78.1198 },
  { name: 'Rameswaram', state: 'Tamil Nadu', lat: 9.2876, lon: 79.3129 },
  { name: 'Rameshwaram', state: 'Tamil Nadu', lat: 9.2876, lon: 79.3129 },
  { name: 'Tiruchirappalli', state: 'Tamil Nadu', lat: 10.7905, lon: 78.7047 },
  { name: 'Trichy', state: 'Tamil Nadu', lat: 10.7905, lon: 78.7047 },
  { name: 'Kanyakumari', state: 'Tamil Nadu', lat: 8.0883, lon: 77.5385 },
  { name: 'Kanchipuram', state: 'Tamil Nadu', lat: 12.8342, lon: 79.7036 },
  { name: 'Salem', state: 'Tamil Nadu', lat: 11.6643, lon: 78.146 },
  { name: 'Erode', state: 'Tamil Nadu', lat: 11.341, lon: 77.7172 },
  { name: 'Tirunelveli', state: 'Tamil Nadu', lat: 8.7139, lon: 77.7567 },
  { name: 'Thoothukudi', state: 'Tamil Nadu', lat: 8.7642, lon: 78.1348 },
  { name: 'Vellore', state: 'Tamil Nadu', lat: 12.9165, lon: 79.1325 },
  { name: 'Thanjavur', state: 'Tamil Nadu', lat: 10.787, lon: 79.1378 },
  { name: 'Dindigul', state: 'Tamil Nadu', lat: 10.3624, lon: 77.9695 },
  { name: 'Tiruppur', state: 'Tamil Nadu', lat: 11.1085, lon: 77.3411 },
  { name: 'Ooty', state: 'Tamil Nadu', lat: 11.4102, lon: 76.695 },
  { name: 'Kodaikanal', state: 'Tamil Nadu', lat: 10.2381, lon: 77.4892 },
  { name: 'Hosur', state: 'Tamil Nadu', lat: 12.7409, lon: 77.8253 },
  { name: 'Nagercoil', state: 'Tamil Nadu', lat: 8.1833, lon: 77.4119 },
  { name: 'Karur', state: 'Tamil Nadu', lat: 10.9601, lon: 78.0766 },
  { name: 'Puducherry', state: 'Puducherry', lat: 11.9416, lon: 79.8083 },
  { name: 'Pondicherry', state: 'Puducherry', lat: 11.9416, lon: 79.8083 },
  { name: 'Bengaluru', state: 'Karnataka', lat: 12.9716, lon: 77.5946 },
  { name: 'Bangalore', state: 'Karnataka', lat: 12.9716, lon: 77.5946 },
  { name: 'Mysuru', state: 'Karnataka', lat: 12.2958, lon: 76.6394 },
  { name: 'Mysore', state: 'Karnataka', lat: 12.2958, lon: 76.6394 },
  { name: 'Mangaluru', state: 'Karnataka', lat: 12.9141, lon: 74.856 },
  { name: 'Coorg', state: 'Karnataka', lat: 12.3375, lon: 75.8069 },
  { name: 'Kochi', state: 'Kerala', lat: 9.9312, lon: 76.2673 },
  { name: 'Ernakulam', state: 'Kerala', lat: 9.9816, lon: 76.2999 },
  { name: 'Thiruvananthapuram', state: 'Kerala', lat: 8.5241, lon: 76.9366 },
  { name: 'Trivandrum', state: 'Kerala', lat: 8.5241, lon: 76.9366 },
  { name: 'Munnar', state: 'Kerala', lat: 10.0889, lon: 77.0595 },
  { name: 'Alappuzha', state: 'Kerala', lat: 9.4981, lon: 76.3388 },
  { name: 'Kozhikode', state: 'Kerala', lat: 11.2588, lon: 75.7804 },
  { name: 'Hyderabad', state: 'Telangana', lat: 17.385, lon: 78.4867 },
  { name: 'Vijayawada', state: 'Andhra Pradesh', lat: 16.5062, lon: 80.648 },
  { name: 'Tirupati', state: 'Andhra Pradesh', lat: 13.6288, lon: 79.4192 },
  { name: 'Visakhapatnam', state: 'Andhra Pradesh', lat: 17.6868, lon: 83.2185 },
  { name: 'Mumbai', state: 'Maharashtra', lat: 19.076, lon: 72.8777 },
  { name: 'Pune', state: 'Maharashtra', lat: 18.5204, lon: 73.8567 },
  { name: 'Goa', state: 'Goa', lat: 15.2993, lon: 74.124 },
  { name: 'New Delhi', state: 'Delhi', lat: 28.6139, lon: 77.209 },
];

const geocodeCache = new Map();
const suggestionCache = new Map();

function haversineKm(lat1, lon1, lat2, lon2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function matchLocalCities(query) {
  const q = String(query || '').trim().toLowerCase();
  if (q.length < 2) return [];
  return INDIA_CITIES
    .filter((c) => c.name.toLowerCase().includes(q) || q.includes(c.name.toLowerCase()))
    .slice(0, 6)
    .map((c) => ({
      label: `${c.name}, ${c.state}, India`,
      name: c.name,
      lat: c.lat,
      lon: c.lon,
    }));
}

function formatPhotonLabel(props = {}) {
  const parts = [props.name, props.city || props.town || props.village, props.state, props.country]
    .filter(Boolean)
    .filter((v, idx, arr) => arr.indexOf(v) === idx);
  return parts.join(', ');
}

export async function searchLocationSuggestions(query) {
  const q = String(query || '').trim();
  if (q.length < 2) return [];

  const cacheKey = q.toLowerCase();
  if (suggestionCache.has(cacheKey)) {
    return suggestionCache.get(cacheKey);
  }

  const results = [];
  const seen = new Set();
  const pushUnique = (item) => {
    const key = `${item.label.toLowerCase()}`;
    if (!item.label || seen.has(key)) return;
    seen.add(key);
    results.push(item);
  };

  try {
    const photonUrl = `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=6&lat=11.5&lon=78.5`;
    const res = await fetch(photonUrl, { headers: { Accept: 'application/json' } });
    if (res.ok) {
      const data = await res.json();
      const features = Array.isArray(data?.features) ? data.features : [];
      // Sort India matches first
      features.sort((a, b) => {
        const aIn = a?.properties?.countrycode === 'IN' ? 0 : 1;
        const bIn = b?.properties?.countrycode === 'IN' ? 0 : 1;
        return aIn - bIn;
      });
      features.forEach((f) => {
        const coords = f?.geometry?.coordinates;
        if (!Array.isArray(coords) || coords.length < 2) return;
        const label = formatPhotonLabel(f.properties);
        pushUnique({
          label,
          name: f.properties?.name || label,
          lat: Number(coords[1]),
          lon: Number(coords[0]),
        });
      });
    }
  } catch (_) {}

  // Merge local Indian city matches as reliable fallback
  matchLocalCities(q).forEach(pushUnique);

  const trimmed = results.slice(0, 6);
  if (trimmed.length > 0) {
    suggestionCache.set(cacheKey, trimmed);
  }
  return trimmed;
}

async function geocodeViaPhoton(q) {
  try {
    const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=3&lat=11.5&lon=78.5`;
    const res = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!res.ok) return null;
    const data = await res.json();
    const features = Array.isArray(data?.features) ? data.features : [];
    const inFeature = features.find((f) => f?.properties?.countrycode === 'IN') || features[0];
    const coords = inFeature?.geometry?.coordinates;
    if (Array.isArray(coords) && coords.length >= 2) {
      return {
        lat: Number(coords[1]),
        lon: Number(coords[0]),
        displayName: formatPhotonLabel(inFeature.properties) || q,
      };
    }
  } catch (_) {}
  return null;
}

async function geocodeViaNominatim(q) {
  const tryFetch = async (url) => {
    try {
      const res = await fetch(url, { headers: { Accept: 'application/json' } });
      if (!res.ok) return null;
      const data = await res.json();
      if (Array.isArray(data) && data.length > 0) {
        return {
          lat: parseFloat(data[0].lat),
          lon: parseFloat(data[0].lon),
          displayName: data[0].display_name || q,
        };
      }
    } catch (_) {}
    return null;
  };

  const indiaUrl = `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=in&q=${encodeURIComponent(q)}`;
  const hit = await tryFetch(indiaUrl);
  if (hit) return hit;

  const globalUrl = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(q)}`;
  return tryFetch(globalUrl);
}

async function geocodePlace(place) {
  const q = String(place || '').trim();
  if (q.length < 2) return null;

  const key = q.toLowerCase();
  if (geocodeCache.has(key)) return geocodeCache.get(key);

  let result = await geocodeViaPhoton(q);
  if (!result) {
    result = await geocodeViaNominatim(q);
  }
  if (!result) {
    const local = matchLocalCities(q)[0];
    if (local) {
      result = { lat: local.lat, lon: local.lon, displayName: local.label };
    }
  }

  if (result) {
    geocodeCache.set(key, result);
  }
  return result;
}

export async function calculateRoadDistanceKm(pickup, destination, isRoundTrip = true, coords = {}) {
  // Resolve sequentially if coords aren't already known to avoid rate-limit collisions
  const from =
    coords?.fromCoords && Number.isFinite(coords.fromCoords.lat) && Number.isFinite(coords.fromCoords.lon)
      ? coords.fromCoords
      : await geocodePlace(pickup);

  const to =
    coords?.toCoords && Number.isFinite(coords.toCoords.lat) && Number.isFinite(coords.toCoords.lon)
      ? coords.toCoords
      : await geocodePlace(destination);

  if (!from || !to) {
    throw new Error('Could not locate pickup or destination on map.');
  }

  let oneWayKm = 0;
  let durationMinutes = 0;

  try {
    const osrmUrl = `https://router.project-osrm.org/route/v1/driving/${from.lon},${from.lat};${to.lon},${to.lat}?overview=false`;
    const res = await fetch(osrmUrl);
    if (res.ok) {
      const data = await res.json();
      const route = data?.routes?.[0];
      if (route && typeof route.distance === 'number') {
        oneWayKm = Math.max(1, Math.round(route.distance / 1000));
        durationMinutes = Math.round((route.duration || 0) / 60);
      }
    }
  } catch (_) {}

  if (!oneWayKm) {
    const straight = haversineKm(from.lat, from.lon, to.lat, to.lon);
    oneWayKm = Math.max(1, Math.round(straight * 1.25));
  }

  const totalKm = isRoundTrip ? oneWayKm * 2 : oneWayKm;
  return { oneWayKm, totalKm, durationMinutes };
}
