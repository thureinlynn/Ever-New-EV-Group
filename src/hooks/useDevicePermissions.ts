import { useCallback, useEffect, useState } from 'react';
import type { CityId, Language } from '../types';
import { sendRoleTestNotification } from '../utils/notifications';
import {
  findNearestCityFromCoords,
  getNotificationPermissionState,
  queryLocationPermissionState,
  readPermissionPromptDismissed,
  requestCurrentGeoPosition,
  requestNotificationPermissionState,
  savePermissionPromptDismissed,
  shouldShowPermissionPromptBanner,
  type BrowserPermissionState,
} from '../utils/permissions';

const PASSENGER_PROMPT_DISMISSED_KEY = 'evernew_passenger_perm_prompt_dismissed_v1';
const PERM_SYNC_EVENT = 'evernew-device-permissions-sync';

export interface NearestCityDetection {
  cityId: CityId;
  distanceKm: number;
  labelEn: string;
  labelMy: string;
  lat: number;
  lng: number;
}

interface SharedPermStore {
  notifPerm: BrowserPermissionState;
  locationPerm: BrowserPermissionState;
  dismissed: boolean;
  nearestCity: NearestCityDetection | null;
  locationError: string | null;
  notifNote: string | null;
}

let cachedNearestCity: NearestCityDetection | null = null;
let cachedLocationGranted = false;

function broadcastSync() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(PERM_SYNC_EVENT));
  }
}

export function useDevicePermissions(lang: Language) {
  const [notifPerm, setNotifPerm] = useState<BrowserPermissionState>(() =>
    getNotificationPermissionState()
  );
  const [locationPerm, setLocationPerm] = useState<BrowserPermissionState>(() =>
    cachedLocationGranted ? 'granted' : 'default'
  );
  const [dismissed, setDismissed] = useState<boolean>(() =>
    readPermissionPromptDismissed(PASSENGER_PROMPT_DISMISSED_KEY)
  );
  const [nearestCity, setNearestCity] = useState<NearestCityDetection | null>(
    () => cachedNearestCity
  );
  const [requestingNotif, setRequestingNotif] = useState(false);
  const [requestingLocation, setRequestingLocation] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [notifNote, setNotifNote] = useState<string | null>(null);

  const refreshPermissions = useCallback(async () => {
    setNotifPerm(getNotificationPermissionState());
    const locState = await queryLocationPermissionState();
    if (locState === 'denied') {
      cachedLocationGranted = false;
      setLocationPerm('denied');
    } else if (locState === 'granted' || cachedLocationGranted) {
      setLocationPerm('granted');
    } else {
      setLocationPerm(locState);
    }
    setDismissed(readPermissionPromptDismissed(PASSENGER_PROMPT_DISMISSED_KEY));
    setNearestCity(cachedNearestCity);
  }, []);

  useEffect(() => {
    void refreshPermissions();
    const onFocusOrSync = () => {
      void refreshPermissions();
    };
    window.addEventListener('focus', onFocusOrSync);
    window.addEventListener(PERM_SYNC_EVENT, onFocusOrSync);
    return () => {
      window.removeEventListener('focus', onFocusOrSync);
      window.removeEventListener(PERM_SYNC_EVENT, onFocusOrSync);
    };
  }, [refreshPermissions]);

  const requestNotifications = useCallback(async () => {
    setRequestingNotif(true);
    setNotifNote(null);
    try {
      const next = await requestNotificationPermissionState();
      setNotifPerm(next);
      if (next === 'granted') {
        sendRoleTestNotification('user', lang);
        setNotifNote(
          lang === 'my'
            ? 'ခရီးစဉ် အသိပေးချက်များ ဖွင့်ပြီးပါပြီ။'
            : 'Trip notifications are now enabled.'
        );
      } else if (next === 'denied') {
        setNotifNote(
          lang === 'my'
            ? 'ဘရောက်ဇာ ဆက်တင်မှ Notifications ကို ခွင့်ပြုပေးပါ။'
            : 'Notifications are blocked. Allow alerts in your browser site settings.'
        );
      }
      broadcastSync();
      return next;
    } finally {
      setRequestingNotif(false);
    }
  }, [lang]);

  const requestLocation = useCallback(async () => {
    setRequestingLocation(true);
    setLocationError(null);
    try {
      const res = await requestCurrentGeoPosition();
      cachedLocationGranted = res.ok;
      setLocationPerm(res.permission);
      if (res.ok) {
        const nearest = findNearestCityFromCoords(res.lat, res.lng);
        if (nearest) {
          cachedNearestCity = {
            cityId: nearest.cityId,
            distanceKm: nearest.distanceKm,
            labelEn: nearest.coord.labelEn,
            labelMy: nearest.coord.labelMy,
            lat: res.lat,
            lng: res.lng,
          };
          setNearestCity(cachedNearestCity);
        }
      } else if (res.permission === 'denied') {
        cachedLocationGranted = false;
        setLocationError(
          lang === 'my'
            ? 'တည်နေရာ ခွင့်ပြုချက် ပိတ်ထားပါသည် — ဘရောက်ဇာ ဆက်တင်တွင် ဖွင့်ပေးပါ။'
            : 'Location access is blocked. Enable location in your browser site settings.'
        );
      } else {
        setLocationError(
          lang === 'my'
            ? 'လက်ရှိတည်နေရာ ရယူ၍ မရသေးပါ။ ထပ်မံကြိုးစားကြည့်ပါ။'
            : res.error || 'Could not detect your location right now.'
        );
      }
      broadcastSync();
      return res;
    } finally {
      setRequestingLocation(false);
    }
  }, [lang]);

  const dismissPrompt = useCallback(() => {
    savePermissionPromptDismissed(PASSENGER_PROMPT_DISMISSED_KEY, true);
    setDismissed(true);
    broadcastSync();
  }, []);

  const showPromptBanner = shouldShowPermissionPromptBanner({
    notifPerm,
    locationPerm,
    dismissed,
  });

  const storeSnapshot: SharedPermStore = {
    notifPerm,
    locationPerm,
    dismissed,
    nearestCity,
    locationError,
    notifNote,
  };

  return {
    ...storeSnapshot,
    requestingNotif,
    requestingLocation,
    showPromptBanner,
    requestNotifications,
    requestLocation,
    dismissPrompt,
    refreshPermissions,
  };
}
