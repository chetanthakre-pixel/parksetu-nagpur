import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import './styles.css';
import { createClient } from '@supabase/supabase-js';
import { SUPABASE_URL, SUPABASE_ANON_KEY, isConfigured } from './config.js';
import {
  filterVisiblePlaces,
  findNearestAvailable,
  findNearestPlace,
  formatMinutesAgo,
  friendlyReportError,
  getLegalChipText,
  getOrCreateDeviceId,
  getStatusLabel,
  googleMapsDirUrl,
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

let allPlaces = [];
let activeArea = 'All';
let selectedPlace = null;
let markersLayer = null;

// DOM refs
const elConfigBanner = document.getElementById('config-banner');
const elPlaceSheet = document.getElementById('place-sheet');
const elNearestSheet = document.getElementById('nearest-sheet');
const elImpactModal = document.getElementById('impact-modal');
const elAboutModal = document.getElementById('about-modal');
const elToast = document.getElementById('toast');

if (!supabase) {
  elConfigBanner.classList.remove('hidden');
}

// Initialize monochrome Leaflet map (CartoDB Positron)
const map = L.map('map', { zoomControl: false }).setView(SITABULDI_CENTER, 15);
L.control.zoom({ position: 'topright' }).addTo(map);
L.tileLayer('https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png', {
  maxZoom: 19,
  attribution: '&copy; OpenStreetMap &copy; CARTO',
}).addTo(map);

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
  const visible = filterVisiblePlaces(allPlaces, activeArea);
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
  document.getElementById('sheet-name').textContent = place.name;
  document.getElementById('sheet-location').textContent = place.main_road
    ? `${place.area} · Near ${place.main_road}`
    : place.area;

  const statusChip = document.getElementById('sheet-status-chip');
  const color = place.color || 'grey';
  statusChip.className = `status-chip ${color}`;
  statusChip.textContent = getStatusLabel(color);

  document.getElementById('sheet-legal-chip').textContent = getLegalChipText(place.legal_status);

  const count = Number(place.report_count || 0);
  const ago = formatMinutesAgo(place.last_report_at);
  document.getElementById('sheet-meta').textContent =
    count > 0 && ago
      ? `Last confirmed ${ago} · ${count} report${count === 1 ? '' : 's'}`
      : 'No recent reports / हाल की कोई रिपोर्ट नहीं';

  document.getElementById('sheet-parking-tag').textContent = place.parking_allowed
    ? 'Legal parking: yes / वैध पार्किंग: हाँ'
    : 'Legal parking: no / वैध पार्किंग: नहीं';

  const noteEl = document.getElementById('sheet-note');
  const noteParts = [place.note, place.source ? `Source: ${place.source}` : ''].filter(Boolean);
  noteEl.textContent = noteParts.join(' · ');
  noteEl.classList.toggle('hidden', noteParts.length === 0);

  const feedback = document.getElementById('sheet-feedback');
  feedback.classList.add('hidden');
  feedback.textContent = '';

  document.getElementById('sheet-nav').href = googleMapsDirUrl(place.lat, place.lng);

  elNearestSheet.classList.remove('open');
  elPlaceSheet.classList.add('open');
}

function closeSheets() {
  elPlaceSheet.classList.remove('open');
  elNearestSheet.classList.remove('open');
}

async function fetchPlaces() {
  if (!supabase) return;
  const { data, error } = await supabase.from('place_status').select('*').order('name');
  if (error) {
    showToast('Could not load lanes / डेटा लोड नहीं हो सका');
    return;
  }
  allPlaces = data || [];
  renderMarkers();

  // Refresh open place sheet if visible
  if (selectedPlace && elPlaceSheet.classList.contains('open')) {
    const updated = allPlaces.find((p) => p.id === selectedPlace.id);
    if (updated && updated.legal_status !== 'unverified') {
      openPlaceSheet(updated);
    }
  }
}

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
    const msg = friendlyReportError(error);
    feedback.textContent = msg;
    feedback.classList.remove('hidden');
    return;
  }

  feedback.textContent = 'Thank you! Live map updated. / धन्यवाद! लाइव मैप अपडेट हो गया।';
  feedback.classList.remove('hidden');
  showToast('Report saved! / रिपोर्ट सेव हो गई!');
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
  list.innerHTML = '';

  if (!places.length) {
    list.innerHTML =
      '<p class="meta-line">No green or yellow lanes reported right now. / अभी कोई हरी या पीली लेन रिपोर्ट नहीं है।</p>';
    return;
  }

  for (const p of places) {
    const card = document.createElement('div');
    card.className = 'nearest-card';
    const distBadge = showDistance
      ? `<span class="dist-badge">~${p.distanceMeters} m walk</span>`
      : '';
    card.innerHTML = `
      <div class="nearest-head">
        <h3>${p.name}</h3>
        ${distBadge}
      </div>
      <div class="chip-row">
        <span class="status-chip ${p.color}">${getStatusLabel(p.color)}</span>
        <span class="bw-chip">${getLegalChipText(p.legal_status)}</span>
      </div>
      <p class="sheet-sub">${p.area}${p.main_road ? ` · Near ${p.main_road}` : ''}</p>
      <div class="nearest-actions">
        <a class="nav-btn" href="${googleMapsDirUrl(p.lat, p.lng)}" target="_blank" rel="noopener noreferrer">
          Navigate / रास्ता देखें
        </a>
        <button class="open-btn" type="button">Details / विवरण</button>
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

  fallback.classList.add('hidden');
  list.innerHTML = '<p class="meta-line">Finding your location... / लोकेशन खोजी जा रही है...</p>';
  sub.textContent = '';

  try {
    const pos = await getUserLocation();
    const nearest = findNearestAvailable(allPlaces, pos.lat, pos.lng, 3);
    sub.textContent = '3 nearest available lanes / पास की 3 खाली लेन';
    renderNearestCards(nearest, true);
  } catch {
    sub.textContent = 'Choose an area to see available lanes / उपलब्ध लेन देखने के लिए क्षेत्र चुनें';
    fallback.classList.remove('hidden');
    list.innerHTML = '';
  }
}

async function handleParkedHere() {
  try {
    const pos = await getUserLocation();
    const nearest = findNearestPlace(allPlaces, pos.lat, pos.lng);
    if (!nearest) {
      showToast('No verified lanes loaded yet / अभी कोई लेन लोड नहीं है');
      return;
    }
    map.setView([nearest.lat, nearest.lng], 16);
    openPlaceSheet(nearest);
  } catch {
    showToast('Tap your lane pin on the map to report / रिपोर्ट करने के लिए मैप पर पिन टैप करें');
  }
}

// Event Listeners
document.querySelectorAll('.filter-chip').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.filter-chip').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    activeArea = btn.dataset.area;
    renderMarkers();
    const center = AREA_CENTERS[activeArea];
    if (center) map.setView(center, activeArea === 'All' ? 14 : 15);
  });
});

document.getElementById('sheet-close').addEventListener('click', closeSheets);
document.getElementById('nearest-close').addEventListener('click', closeSheets);

document.querySelectorAll('.report-btn').forEach((btn) => {
  btn.addEventListener('click', () => submitReport(btn.dataset.status));
});

document.getElementById('btn-find-near').addEventListener('click', handleFindNearest);
document.getElementById('btn-parked-here').addEventListener('click', handleParkedHere);

document.querySelectorAll('[data-fallback-area]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const area = btn.dataset.fallbackArea;
    const filtered = filterVisiblePlaces(allPlaces, area).filter(
      (p) => p.color === 'green' || p.color === 'yellow'
    );
    document.getElementById('nearest-sub').textContent = `${area} — available lanes`;
    renderNearestCards(filtered.slice(0, 3), false);
  });
});

document.getElementById('btn-impact').addEventListener('click', async () => {
  elImpactModal.classList.remove('hidden');
  await fetchImpact();
});
document.getElementById('impact-close').addEventListener('click', () =>
  elImpactModal.classList.add('hidden')
);

document.getElementById('btn-about').addEventListener('click', () =>
  elAboutModal.classList.remove('hidden')
);
document.getElementById('about-close').addEventListener('click', () =>
  elAboutModal.classList.add('hidden')
);
document.getElementById('about-ok').addEventListener('click', () =>
  elAboutModal.classList.add('hidden')
);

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
