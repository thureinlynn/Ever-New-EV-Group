import test from 'node:test';
import assert from 'node:assert/strict';
import {
  findNearestCityFromCoords,
  getNotificationPermissionState,
  normalizePermissionValue,
  queryLocationPermissionState,
  requestCurrentGeoPosition,
  requestNotificationPermissionState,
  shouldShowPermissionPromptBanner,
} from './permissions';

test('normalizePermissionValue maps browser prompt/default/granted/denied states', () => {
  assert.equal(normalizePermissionValue('granted'), 'granted');
  assert.equal(normalizePermissionValue('denied'), 'denied');
  assert.equal(normalizePermissionValue('default'), 'default');
  assert.equal(normalizePermissionValue('prompt'), 'default');
  assert.equal(normalizePermissionValue(undefined), 'unsupported');
});

test('getNotificationPermissionState and requestNotificationPermissionState handle granted & unsupported', async () => {
  assert.equal(getNotificationPermissionState(null), 'unsupported');
  assert.equal(
    getNotificationPermissionState({ permission: 'default' }),
    'default'
  );

  const next = await requestNotificationPermissionState({
    permission: 'default',
    requestPermission: async (): Promise<NotificationPermission> => 'granted',
  });
  assert.equal(next, 'granted');

  const legacyCallback = await requestNotificationPermissionState({
    permission: 'default',
    requestPermission: (cb) => cb?.('denied'),
  });
  assert.equal(legacyCallback, 'denied');
});

test('queryLocationPermissionState reads Permissions API or falls back to default when geolocation exists', async () => {
  assert.equal(await queryLocationPermissionState({}), 'unsupported');
  assert.equal(
    await queryLocationPermissionState({
      geolocation: { getCurrentPosition: () => {} },
    }),
    'default'
  );
  assert.equal(
    await queryLocationPermissionState({
      geolocation: { getCurrentPosition: () => {} },
      permissions: {
        query: async () => ({ state: 'prompt' }),
      },
    }),
    'default'
  );
  assert.equal(
    await queryLocationPermissionState({
      geolocation: { getCurrentPosition: () => {} },
      permissions: {
        query: async () => ({ state: 'granted' }),
      },
    }),
    'granted'
  );
});

test('requestCurrentGeoPosition handles success and permission denial cleanly', async () => {
  const okRes = await requestCurrentGeoPosition({
    geolocation: {
      getCurrentPosition: (success) =>
        success({ coords: { latitude: 16.87, longitude: 96.15 } }),
    },
  });
  assert.equal(okRes.ok, true);
  if (okRes.ok) {
    assert.equal(okRes.permission, 'granted');
    assert.equal(okRes.lat, 16.87);
  }

  const deniedRes = await requestCurrentGeoPosition({
    geolocation: {
      getCurrentPosition: (_s, err) =>
        err?.({ code: 1, message: 'User denied Geolocation' }),
    },
  });
  assert.equal(deniedRes.ok, false);
  assert.equal(deniedRes.permission, 'denied');
});

test('findNearestCityFromCoords resolves closest Myanmar corridor hub', () => {
  const yangonNear = findNearestCityFromCoords(16.87, 96.16);
  assert.ok(yangonNear);
  assert.equal(yangonNear.cityId, 'yangon');
  assert.equal(yangonNear.distanceKm, 1);

  const mandalayNear = findNearestCityFromCoords(21.96, 96.09);
  assert.ok(mandalayNear);
  assert.equal(mandalayNear.cityId, 'mandalay');

  assert.equal(findNearestCityFromCoords(Number.NaN, 96.1), null);
});

test('shouldShowPermissionPromptBanner respects dismissal and prompt states', () => {
  assert.equal(
    shouldShowPermissionPromptBanner({
      notifPerm: 'default',
      locationPerm: 'granted',
      dismissed: false,
    }),
    true
  );
  assert.equal(
    shouldShowPermissionPromptBanner({
      notifPerm: 'granted',
      locationPerm: 'default',
      dismissed: false,
    }),
    true
  );
  assert.equal(
    shouldShowPermissionPromptBanner({
      notifPerm: 'granted',
      locationPerm: 'granted',
      dismissed: false,
    }),
    false
  );
  assert.equal(
    shouldShowPermissionPromptBanner({
      notifPerm: 'default',
      locationPerm: 'default',
      dismissed: true,
    }),
    false
  );
});
