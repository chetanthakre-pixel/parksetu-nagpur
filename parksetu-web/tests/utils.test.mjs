import test from 'node:test';
import assert from 'node:assert/strict';
import {
  haversineMeters,
  filterVisiblePlaces,
  findNearestAvailable,
  findNearestPlace,
  getLegalChipText,
  friendlyReportError,
  getOrCreateDeviceId,
} from '../src/utils.js';

const SAMPLE_PLACES = [
  { id: '1', name: 'Lane A', area: 'Sitabuldi', lat: 21.1472, lng: 79.0861, color: 'green', legal_status: 'notified' },
  { id: '2', name: 'Lane B', area: 'Sitabuldi', lat: 21.1479, lng: 79.0849, color: 'red', legal_status: 'no_sign_seen' },
  { id: '3', name: 'Lane C', area: 'Dharampeth', lat: 21.1432, lng: 79.0604, color: 'yellow', legal_status: 'notified' },
  { id: '4', name: 'Lane D', area: 'Sitabuldi', lat: 21.1466, lng: 79.0868, color: 'green', legal_status: 'unverified' },
  { id: '5', name: 'Lane E', area: 'Sadar', lat: 21.1588, lng: 79.0809, color: 'grey', legal_status: 'no_sign_seen' },
];

test('filterVisiblePlaces excludes unverified places and filters by area', () => {
  const all = filterVisiblePlaces(SAMPLE_PLACES, 'All');
  assert.equal(all.length, 4);
  assert.ok(all.every((p) => p.legal_status !== 'unverified'));

  const sitabuldi = filterVisiblePlaces(SAMPLE_PLACES, 'Sitabuldi');
  assert.deepEqual(
    sitabuldi.map((p) => p.id),
    ['1', '2']
  );

  const carOnly = filterVisiblePlaces(SAMPLE_PLACES, 'All', true);
  assert.deepEqual(
    carOnly.map((p) => p.id),
    ['1']
  );
});

test('findNearestAvailable returns only green/yellow verified places sorted by distance', () => {
  const nearest = findNearestAvailable(SAMPLE_PLACES, 21.147, 79.086, 3);
  assert.deepEqual(
    nearest.map((p) => p.id),
    ['1', '3']
  );
  assert.ok(nearest[0].distanceMeters < nearest[1].distanceMeters);

  const nearestCar = findNearestAvailable(SAMPLE_PLACES, 21.147, 79.086, 3, true);
  assert.deepEqual(
    nearestCar.map((p) => p.id),
    ['1']
  );
});

test('findNearestPlace finds closest verified place regardless of color', () => {
  const nearest = findNearestPlace(SAMPLE_PLACES, 21.148, 79.085);
  assert.equal(nearest.id, '2');
});

test('haversineMeters computes realistic Nagpur distances', () => {
  const d = haversineMeters(21.1466, 79.0868, 21.1472, 79.0861);
  assert.ok(d > 60 && d < 140);
});

test('getLegalChipText maps legal_status values across en/hi/mr', () => {
  assert.equal(getLegalChipText('notified', 'en'), 'Police-notified');
  assert.equal(getLegalChipText('no_sign_seen', 'en'), 'No sign seen, check on site');
  assert.equal(getLegalChipText('notified', 'hi'), 'पुलिस अधिसूचित');
  assert.equal(getLegalChipText('notified', 'mr'), 'पोलिस अधिसूचित');
});

test('friendlyReportError returns cooldown message in en/hi/mr', () => {
  const err = { message: 'Please wait before reporting this place again' };
  assert.match(friendlyReportError(err, 'en'), /10 minutes/);
  assert.match(friendlyReportError(err, 'hi'), /10 मिनट/);
  assert.match(friendlyReportError(err, 'mr'), /10 मिनिटांत/);
});

test('getOrCreateDeviceId persists a generated ID in storage', () => {
  const store = new Map();
  const mockStorage = {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => store.set(k, v),
  };
  const id1 = getOrCreateDeviceId(mockStorage);
  const id2 = getOrCreateDeviceId(mockStorage);
  assert.ok(id1.length >= 8);
  assert.equal(id1, id2);
});
