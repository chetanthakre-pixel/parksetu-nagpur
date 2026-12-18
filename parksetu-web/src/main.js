import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import './styles.css';
import { createClient } from '@supabase/supabase-js';
import { SUPABASE_URL, SUPABASE_ANON_KEY, isConfigured } from './config.js';
import { TRANSLATIONS, getSavedLang, saveLang } from './i18n.js';
import {
  filterVisiblePlaces,
  findNearestAvailable,
  findNearestPlace,
  formatMinutesAgo,
  freshnessPercent,
  friendlyReportError,
  getLegalChipText,
  getOrCreateDeviceId,
  getStatusLabel,
  googleMapsDirUrl,
  whatsappShareUrl,
} from './utils.js';

const SITABULDI_CENTER = [21.1468, 79.0865];
const AREA_CENTERS = {
  All: [21.1468, 79.082],
  Sitabuldi: [21.1474, 79.0865],
  Dharampeth: [21.1422, 79.062],
  Sadar: [21.1573, 79.081],
};

const supabase = isConfigured() ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY) : null;
const deviceId = getOrCreateDeviceId();

let currentLang = getSavedLang();
let currentTheme =
  localStorage.getItem('parksetu_theme') ||
  (window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
let allPlaces = [];
let activeArea = 'All';
let carOnly = false;
let selectedPlace = null;
let nearestSnapshot = null; // { places, showDistance, subKey, areaLabel }
let markersLayer = null;
let deepLinkHandled = false;
let suggestMode = false;
let suggestPin = null;
let suggestCoords = null;

// DOM refs
const elConfigBanner = document.getElementById('config-banner');
const elOfflineBanner = document.getElementById('offline-banner');
const elPlaceSheet = document.getElementById('place-sheet');
const elNearestSheet = document.getElementById('nearest-sheet');
const elSuggestSheet = document.getElementById('suggest-sheet');
const elSuggestBanner = document.getElementById('suggest-banner');
const elImpactModal = document.getElementById('impact-modal');
const elAboutModal = document.getElementById('about-modal');
const elToast = document.getElementById('toast');

if (!supabase) {
  elConfigBanner.classList.remove('hidden');
}

function t() {
  return TRANSLATIONS[currentLang] || TRANSLATIONS.en;
}

function applyLanguage(lang) {
  currentLang = lang;
  saveLang(lang);
  document.documentElement.lang = lang;

  document.querySelectorAll('.lang-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.lang === lang);
  });

  const dict = t();
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.dataset.i18n;
    if (typeof dict[key] === 'string') {
      el.textContent = dict[key];
    }
  });
  const suggestInput = document.getElementById('suggest-name');
  if (suggestInput) suggestInput.placeholder = dict.suggestNamePlaceholder;

  // Re-render open dynamic views in the newly selected language
  if (selectedPlace && elPlaceSheet.classList.contains('open')) {
    openPlaceSheet(selectedPlace);
  }
  if (nearestSnapshot && elNearestSheet.classList.contains('open')) {
    const sub = document.getElementById('nearest-sub');
    if (nearestSnapshot.subKey === 'found') {
      sub.textContent = dict.nearestFound;
    } else if (nearestSnapshot.areaLabel) {
      sub.textContent = `${nearestSnapshot.areaLabel}`;
    } else {
      sub.textContent = dict.nearestChooseArea;
    }
    renderNearestCards(nearestSnapshot.places, nearestSnapshot.showDistance);
  }
}

// Initialize monochrome Leaflet map (OpenStreetMap with grayscale filter — no API key required)
const map = L.map('map', { zoomControl: false }).setView(SITABULDI_CENTER, 15);
L.control.zoom({ position: 'topright' }).addTo(map);

L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
  maxZoom: 19,
  attribution: '&copy; OpenStreetMap contributors',
}).addTo(map);

map.getPane('tilePane')?.classList.add('bw-fallback');

setTimeout(() => map.invalidateSize(), 150);
window.addEventListener('resize', () => map.invalidateSize());

markersLayer = L.layerGroup().addTo(map);

function showToast(msg) {
  elToast.textContent = msg;
  elToast.classList.add('show');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => elToast.classList.remove('show'), 3200);
}

function pinIcon(color) {
  const letter = color === 'green' ? 'P' : color === 'yellow' ? '2W' : color === 'red' ? '!' : '?';
  return L.divIcon({
    className: '',
    html: `<div class="custom-pin ${color}"><span>${letter}</span></div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 28],
  });
}

function renderMarkers() {
  markersLayer.clearLayers();
  const visible = filterVisiblePlaces(allPlaces, activeArea, carOnly);
  for (const place of visible) {
    const marker = L.marker([place.lat, place.lng], {
      icon: pinIcon(place.color || 'grey'),
    });
    marker.on('click', () => openPlaceSheet(place));
    marker.addTo(markersLayer);
  }
}

function openPlaceSheet(place) {
  selectedPlace = place;
  const dict = t();
  document.getElementById('sheet-name').textContent = place.name;
  document.getElementById('sheet-location').textContent = dict.nearRoad(place.area, place.main_road);

  const statusChip = document.getElementById('sheet-status-chip');
  const color = place.color || 'grey';
  statusChip.className = `status-chip ${color}`;
  statusChip.textContent = getStatusLabel(color, currentLang);

  document.getElementById('sheet-legal-chip').textContent = getLegalChipText(
    place.legal_status,
    currentLang
  );

  const count = Number(place.report_count || 0);
  const ago = formatMinutesAgo(place.last_report_at, currentLang);
  document.getElementById('sheet-meta').textContent =
    count > 0 && ago ? dict.lastConfirmed(ago, count) : dict.noRecentReports;
  const pct = count > 0 ? freshnessPercent(place.last_report_at) : 0;
  document.getElementById('sheet-freshness-bar').style.width = `${pct}%`;

  document.getElementById('sheet-parking-tag').textContent = place.parking_allowed
    ? dict.legalYes
    : dict.legalNo;

  const noteEl = document.getElementById('sheet-note');
  const noteParts = [place.note, place.source ? `Source: ${place.source}` : ''].filter(Boolean);
  noteEl.textContent = noteParts.join(' · ');
  noteEl.classList.toggle('hidden', noteParts.length === 0);

  const feedback = document.getElementById('sheet-feedback');
  feedback.classList.add('hidden');
  feedback.textContent = '';

  document.getElementById('sheet-nav').href = googleMapsDirUrl(place.lat, place.lng);
  const baseUrl = `${window.location.origin}${window.location.pathname}`;
  document.getElementById('sheet-whatsapp').href = whatsappShareUrl(place, currentLang, baseUrl);

  elNearestSheet.classList.remove('open');
  elPlaceSheet.classList.add('open');
}

function closeSheets() {
  elPlaceSheet.classList.remove('open');
  elNearestSheet.classList.remove('open');
  elSuggestSheet.classList.remove('open');
}

function exitSuggestMode() {
  suggestMode = false;
  elSuggestBanner.classList.add('hidden');
  document.getElementById('map').style.cursor = '';
  if (suggestPin) {
    map.removeLayer(suggestPin);
    suggestPin = null;
  }
  suggestCoords = null;
}

map.on('click', (e) => {
  if (!suggestMode) return;
  suggestCoords = {
    lat: Number(e.latlng.lat.toFixed(6)),
    lng: Number(e.latlng.lng.toFixed(6)),
  };
  if (suggestPin) map.removeLayer(suggestPin);
  suggestPin = L.marker([suggestCoords.lat, suggestCoords.lng], {
    icon: L.divIcon({
      className: '',
      html: '<div class="suggest-pin">+</div>',
      iconSize: [26, 26],
      iconAnchor: [13, 13],
    }),
  }).addTo(map);
  document.getElementById('suggest-coords').textContent = `${suggestCoords.lat}, ${suggestCoords.lng}`;
  document.getElementById('suggest-feedback').classList.add('hidden');
  closeSheets();
  elSuggestSheet.classList.add('open');
});

let retryTimer = null;

function scheduleRetry() {
  if (retryTimer) return;
  retryTimer = setTimeout(() => {
    retryTimer = null;
    fetchPlaces();
  }, 30000);
}

async function fetchPlaces() {
  if (!supabase) return;
  try {
    const { data, error } = await supabase.from('place_status').select('*').order('name');
    if (error) throw error;

    elOfflineBanner.classList.add('hidden');
    if (retryTimer) {
      clearTimeout(retryTimer);
      retryTimer = null;
    }

    allPlaces = data || [];
    renderMarkers();

    // Handle QR deep-link (?place=<id>) once on first load
    if (!deepLinkHandled) {
      deepLinkHandled = true;
      const placeId = new URLSearchParams(window.location.search).get('place');
      if (placeId) {
        const target = allPlaces.find((p) => p.id === placeId && p.legal_status !== 'unverified');
        if (target) {
          map.setView([target.lat, target.lng], 17);
          openPlaceSheet(target);
        }
      }
    }

    if (selectedPlace && elPlaceSheet.classList.contains('open')) {
      const updated = allPlaces.find((p) => p.id === selectedPlace.id);
      if (updated && updated.legal_status !== 'unverified') {
        openPlaceSheet(updated);
      }
    }
  } catch {
    // Keep last loaded pins in allPlaces and retry every 30s
    elOfflineBanner.classList.remove('hidden');
    scheduleRetry();
  }
}

window.addEventListener('offline', () => {
  elOfflineBanner.classList.remove('hidden');
  scheduleRetry();
});
window.addEventListener('online', fetchPlaces);

async function fetchImpact() {
  if (!supabase) return;
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);

  const { count } = await supabase
    .from('reports')
    .select('id', { count: 'exact', head: true })
    .gte('created_at', startOfDay.toISOString());

  const confirmedCount = filterVisiblePlaces(allPlaces, 'All').filter(
    (p) => Number(p.report_count || 0) > 0
  ).length;

  document.getElementById('stat-today').textContent = count ?? 0;
  document.getElementById('stat-confirmed').textContent = confirmedCount;

  const { data: recent } = await supabase
    .from('reports')
    .select('status, created_at, place_id')
    .order('created_at', { ascending: false })
    .limit(5);

  const listEl = document.getElementById('impact-activity');
  const dict = t();
  listEl.innerHTML = '';

  if (!recent?.length) {
    listEl.innerHTML = `<li class="activity-item">${dict.noActivityYet}</li>`;
    return;
  }

  const placeById = new Map(allPlaces.map((p) => [p.id, p.name]));
  const statusColor = { both: 'green', two_wheeler: 'yellow', full: 'red' };
  for (const r of recent) {
    const color = statusColor[r.status] || 'grey';
    const name = placeById.get(r.place_id) || 'Side lane';
    const ago = formatMinutesAgo(r.created_at, currentLang) || '';
    const li = document.createElement('li');
    li.className = 'activity-item';
    li.innerHTML = `<i class="dot ${color}"></i><span><strong>${name}</strong> · ${getStatusLabel(color, currentLang)} (${ago})</span>`;
    listEl.appendChild(li);
  }
}

async function submitReport(status) {
  if (!selectedPlace) return;
  if (!supabase) {
    showToast('Configure Supabase .env first');
    return;
  }
  const btns = elPlaceSheet.querySelectorAll('.report-btn');
  btns.forEach((b) => (b.disabled = true));

  const feedback = document.getElementById('sheet-feedback');
  feedback.classList.add('hidden');

  const { error } = await supabase.from('reports').insert({
    place_id: selectedPlace.id,
    status,
    device_id: deviceId,
  });

  btns.forEach((b) => (b.disabled = false));

  if (error) {
    feedback.textContent = friendlyReportError(error, currentLang);
    feedback.classList.remove('hidden');
    return;
  }

  feedback.textContent = t().thankYou;
  feedback.classList.remove('hidden');
  showToast(t().toastSaved);
  await fetchPlaces();
}

function getUserLocation() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('Geolocation unsupported'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      (err) => reject(err),
      { enableHighAccuracy: true, timeout: 7000, maximumAge: 60000 }
    );
  });
}

function renderNearestCards(places, showDistance) {
  const list = document.getElementById('nearest-list');
  const dict = t();
  list.innerHTML = '';

  if (!places.length) {
    list.innerHTML = `<p class="meta-line">${dict.noGreenYellow}</p>`;
    return;
  }

  for (const p of places) {
    const card = document.createElement('div');
    card.className = 'nearest-card';
    const distBadge = showDistance
      ? `<span class="dist-badge">${dict.walkDist(p.distanceMeters)}</span>`
      : '';
    card.innerHTML = `
      <div class="nearest-head">
        <h3>${p.name}</h3>
        ${distBadge}
      </div>
      <div class="chip-row">
        <span class="status-chip ${p.color}">${getStatusLabel(p.color, currentLang)}</span>
        <span class="bw-chip">${getLegalChipText(p.legal_status, currentLang)}</span>
      </div>
      <p class="sheet-sub">${dict.nearRoad(p.area, p.main_road)}</p>
      <div class="nearest-actions">
        <a class="nav-btn" href="${googleMapsDirUrl(p.lat, p.lng)}" target="_blank" rel="noopener noreferrer">
          ${dict.navigateShort}
        </a>
        <button class="open-btn" type="button">${dict.detailsShort}</button>
      </div>
    `;
    card.querySelector('.open-btn').addEventListener('click', () => openPlaceSheet(p));
    list.appendChild(card);
  }
}

async function handleFindNearest() {
  elPlaceSheet.classList.remove('open');
  elNearestSheet.classList.add('open');
  const sub = document.getElementById('nearest-sub');
  const fallback = document.getElementById('area-fallback');
  const list = document.getElementById('nearest-list');
  const dict = t();

  fallback.classList.add('hidden');
  list.innerHTML = `<p class="meta-line">${dict.nearestSearching}</p>`;
  sub.textContent = '';

  try {
    const pos = await getUserLocation();
    const nearest = findNearestAvailable(allPlaces, pos.lat, pos.lng, 3, carOnly);
    nearestSnapshot = { places: nearest, showDistance: true, subKey: 'found', areaLabel: null };
    sub.textContent = dict.nearestFound;
    renderNearestCards(nearest, true);
  } catch {
    nearestSnapshot = { places: [], showDistance: false, subKey: 'choose', areaLabel: null };
    sub.textContent = dict.nearestChooseArea;
    fallback.classList.remove('hidden');
    list.innerHTML = '';
  }
}

async function handleParkedHere() {
  try {
    const pos = await getUserLocation();
    const nearest = findNearestPlace(allPlaces, pos.lat, pos.lng);
    if (!nearest) {
      showToast(t().toastNoLanes);
      return;
    }
    map.setView([nearest.lat, nearest.lng], 16);
    openPlaceSheet(nearest);
  } catch {
    showToast(t().toastTapPin);
  }
}

// Language switcher
document.querySelectorAll('.lang-btn').forEach((btn) => {
  btn.addEventListener('click', () => applyLanguage(btn.dataset.lang));
});

// Area filter
document.querySelectorAll('.filter-chip[data-area]').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.filter-chip[data-area]').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    activeArea = btn.dataset.area;
    renderMarkers();
    const center = AREA_CENTERS[activeArea];
    if (center) map.setView(center, activeArea === 'All' ? 14 : 15);
  });
});

// 4W Car-only filter
document.getElementById('btn-car-only').addEventListener('click', (e) => {
  carOnly = !carOnly;
  e.currentTarget.classList.toggle('active', carOnly);
  renderMarkers();
});

// Copy QR deep-link for selected lane
document.getElementById('btn-copy-link').addEventListener('click', async () => {
  if (!selectedPlace) return;
  const url = `${window.location.origin}${window.location.pathname}?place=${selectedPlace.id}`;
  try {
    await navigator.clipboard.writeText(url);
    showToast(t().linkCopied);
  } catch {
    showToast(url);
  }
});

document.getElementById('sheet-close').addEventListener('click', closeSheets);
document.getElementById('nearest-close').addEventListener('click', closeSheets);
document.getElementById('suggest-close').addEventListener('click', () => {
  closeSheets();
  exitSuggestMode();
});

document.getElementById('btn-suggest').addEventListener('click', () => {
  closeSheets();
  suggestMode = true;
  elSuggestBanner.classList.remove('hidden');
  document.getElementById('map').style.cursor = 'crosshair';
});

document.getElementById('suggest-cancel').addEventListener('click', exitSuggestMode);

document.getElementById('suggest-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const dict = t();
  const name = document.getElementById('suggest-name').value.trim();
  const area = document.getElementById('suggest-area').value;
  const feedback = document.getElementById('suggest-feedback');

  if (!name || name.length > 60 || !suggestCoords) {
    feedback.textContent = dict.suggestErrName;
    feedback.classList.remove('hidden');
    return;
  }
  if (!supabase) {
    showToast('Configure Supabase .env first');
    return;
  }

  const submitBtn = document.getElementById('suggest-submit');
  submitBtn.disabled = true;
  const { error } = await supabase.from('place_suggestions').insert({
    name,
    lat: suggestCoords.lat,
    lng: suggestCoords.lng,
    area,
    device_id: deviceId,
  });
  submitBtn.disabled = false;

  if (error) {
    feedback.textContent = dict.suggestErrFail;
    feedback.classList.remove('hidden');
    return;
  }

  document.getElementById('suggest-form').reset();
  closeSheets();
  exitSuggestMode();
  showToast(dict.suggestThanks);
});

document.querySelectorAll('.report-btn').forEach((btn) => {
  btn.addEventListener('click', () => submitReport(btn.dataset.status));
});

document.getElementById('btn-find-near').addEventListener('click', handleFindNearest);
document.getElementById('btn-parked-here').addEventListener('click', handleParkedHere);

document.querySelectorAll('[data-fallback-area]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const area = btn.dataset.fallbackArea;
    const filtered = filterVisiblePlaces(allPlaces, area, carOnly).filter((p) =>
      carOnly ? p.color === 'green' : p.color === 'green' || p.color === 'yellow'
    );
    const slice = filtered.slice(0, 3);
    nearestSnapshot = { places: slice, showDistance: false, subKey: 'area', areaLabel: area };
    document.getElementById('nearest-sub').textContent = area;
    renderNearestCards(slice, false);
  });
});

document.getElementById('btn-impact').addEventListener('click', async () => {
  elImpactModal.classList.remove('hidden');
  await fetchImpact();
});
document.getElementById('impact-close').addEventListener('click', () =>
  elImpactModal.classList.add('hidden')
);

document.getElementById('btn-theme').addEventListener('click', () => {
  applyTheme(currentTheme === 'dark' ? 'light' : 'dark');
});

document.getElementById('btn-about').addEventListener('click', () =>
  elAboutModal.classList.remove('hidden')
);
document.getElementById('about-close').addEventListener('click', () =>
  elAboutModal.classList.add('hidden')
);
document.getElementById('about-ok').addEventListener('click', () =>
  elAboutModal.classList.add('hidden')
);

function applyTheme(theme) {
  currentTheme = theme === 'dark' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', currentTheme);
  localStorage.setItem('parksetu_theme', currentTheme);
  const btn = document.getElementById('btn-theme');
  if (btn) btn.textContent = currentTheme === 'dark' ? '☀' : '☾';
}

applyTheme(currentTheme);

// Apply initial language
applyLanguage(currentLang);

// Realtime subscription on reports table
if (supabase) {
  fetchPlaces();
  supabase
    .channel('reports-live')
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'reports' },
      async () => {
        await fetchPlaces();
        if (!elImpactModal.classList.contains('hidden')) {
          await fetchImpact();
        }
      }
    )
    .subscribe();
}
