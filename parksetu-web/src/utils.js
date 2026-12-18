import { TRANSLATIONS } from './i18n.js';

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

export function filterVisiblePlaces(places, area = 'All', carOnly = false) {
  return places.filter(
    (p) =>
      p.legal_status !== 'unverified' &&
      (area === 'All' || p.area === area) &&
      (!carOnly || p.color === 'green')
  );
}

export function findNearestPlace(places, userLat, userLng) {
  const visible = filterVisiblePlaces(places, 'All', false);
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

export function findNearestAvailable(places, userLat, userLng, limit = 3, carOnly = false) {
  return filterVisiblePlaces(places, 'All', carOnly)
    .filter((p) => (carOnly ? p.color === 'green' : p.color === 'green' || p.color === 'yellow'))
    .map((p) => ({
      ...p,
      distanceMeters: haversineMeters(userLat, userLng, p.lat, p.lng),
    }))
    .sort((a, b) => a.distanceMeters - b.distanceMeters)
    .slice(0, limit);
}

export function formatMinutesAgo(isoTimestamp, lang = 'en', nowMs = Date.now()) {
  if (!isoTimestamp) return null;
  const t = TRANSLATIONS[lang] || TRANSLATIONS.en;
  const diffMin = Math.max(0, Math.round((nowMs - new Date(isoTimestamp).getTime()) / 60000));
  if (diffMin < 1) return t.justNow;
  return t.minAgo(diffMin);
}

export function freshnessPercent(isoTimestamp, nowMs = Date.now()) {
  if (!isoTimestamp) return 0;
  const ageMin = Math.max(0, (nowMs - new Date(isoTimestamp).getTime()) / 60000);
  return Math.max(0, Math.min(100, Math.round(((45 - ageMin) / 45) * 100)));
}

export function getLegalChipText(legalStatus, lang = 'en') {
  const t = TRANSLATIONS[lang] || TRANSLATIONS.en;
  return legalStatus === 'notified' ? t.legalNotified : t.legalNoSign;
}

export function getStatusLabel(color, lang = 'en') {
  const t = TRANSLATIONS[lang] || TRANSLATIONS.en;
  switch (color) {
    case 'green':
      return t.statusGreen;
    case 'yellow':
      return t.statusYellow;
    case 'red':
      return t.statusRed;
    default:
      return t.statusGrey;
  }
}

export function friendlyReportError(error, lang = 'en') {
  const t = TRANSLATIONS[lang] || TRANSLATIONS.en;
  const msg = String(error?.message || error?.details || '');
  if (msg.toLowerCase().includes('wait before reporting')) {
    return t.errCooldown;
  }
  if (error?.code === '42501' || msg.toLowerCase().includes('permission denied')) {
    return 'Database permission missing (GRANT INSERT ON reports TO anon).';
  }
  return t.errGeneric;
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

export function whatsappShareUrl(place, lang = 'en', baseUrl = '') {
  const t = TRANSLATIONS[lang] || TRANSLATIONS.en;
  const status = getStatusLabel(place.color || 'grey', lang);
  const shareLink = `${baseUrl}?place=${place.id}`;
  const text = t.whatsappMsg(place.name, place.area, status, shareLink);
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}
