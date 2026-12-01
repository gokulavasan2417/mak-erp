/**
 * Road distance calculator using OpenStreetMap Nominatim + OSRM (no API key required),
 * with Haversine fallback.
 */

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

async function geocodePlace(place) {
  const q = String(place || '').trim();
  if (q.length < 2) return null;

  const tryFetch = async (url) => {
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
    return null;
  };

  // Prefer India results first, then global
  const indiaUrl = `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=in&q=${encodeURIComponent(q)}`;
  const hit = await tryFetch(indiaUrl);
  if (hit) return hit;

  const globalUrl = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(q)}`;
  return tryFetch(globalUrl);
}

export async function calculateRoadDistanceKm(pickup, destination, isRoundTrip = true) {
  const [from, to] = await Promise.all([geocodePlace(pickup), geocodePlace(destination)]);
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
