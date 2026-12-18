const EARTH_RADIUS_M = 6371000;

export function haversineMeters(lat1, lng1, lat2, lng2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * EARTH_RADIUS_M * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

export function filterVisiblePlaces(places, area = 'All') {
  return places.filter(
    (p) => p.legal_status !== 'unverified' && (area === 'All' || p.area === area)
  );
}

export function findNearestPlace(places, userLat, userLng) {
  const visible = filterVisiblePlaces(places, 'All');
  if (!visible.length) return null;
  let best = null;
  let bestDist = Infinity;
  for (const p of visible) {
    const d = haversineMeters(userLat, userLng, p.lat, p.lng);
    if (d < bestDist) {
      bestDist = d;
      best = { ...p, distanceMeters: d };
    }
  }
  return best;
}

export function findNearestAvailable(places, userLat, userLng, limit = 3) {
  return filterVisiblePlaces(places, 'All')
    .filter((p) => p.color === 'green' || p.color === 'yellow')
    .map((p) => ({
      ...p,
      distanceMeters: haversineMeters(userLat, userLng, p.lat, p.lng),
    }))
    .sort((a, b) => a.distanceMeters - b.distanceMeters)
    .slice(0, limit);
}

export function formatMinutesAgo(isoTimestamp, nowMs = Date.now()) {
  if (!isoTimestamp) return null;
  const diffMin = Math.max(0, Math.round((nowMs - new Date(isoTimestamp).getTime()) / 60000));
  if (diffMin < 1) return 'just now / अभी';
  return `${diffMin} min ago / ${diffMin} मिनट पहले`;
}

export function getLegalChipText(legalStatus) {
  if (legalStatus === 'notified') {
    return 'Police-notified / पुलिस अधिसूचित';
  }
  return 'No sign seen, check on site / कोई बोर्ड नहीं दिखा, मौके पर जांचें';
}

export function getStatusLabel(color) {
  switch (color) {
    case 'green':
      return 'Space for both / दोनों के लिए जगह';
    case 'yellow':
      return 'Only two-wheeler / सिर्फ दोपहिया';
    case 'red':
      return 'No space / जगह नहीं';
    default:
      return 'No recent info / हाल की जानकारी नहीं';
  }
}

export function friendlyReportError(error) {
  const msg = String(error?.message || error?.details || '');
  if (msg.toLowerCase().includes('wait before reporting')) {
    return 'You already reported this lane in the last 10 minutes. Please try again shortly. / आपने पिछले 10 मिनट में इस लेन की रिपोर्ट की है। कृपया थोड़ी देर बाद प्रयास करें।';
  }
  return 'Could not submit report. Please check your connection and try again. / रिपोर्ट सबमिट नहीं हो सकी। कृपया दोबारा प्रयास करें।';
}

export function getOrCreateDeviceId(storage = globalThis.localStorage) {
  const KEY = 'parksetu_device_id';
  let id = storage?.getItem?.(KEY);
  if (!id) {
    id =
      globalThis.crypto?.randomUUID?.() ||
      `dev-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    storage?.setItem?.(KEY, id);
  }
  return id;
}

export function googleMapsDirUrl(lat, lng) {
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=walking`;
}
