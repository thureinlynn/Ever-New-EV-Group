import type { CityConfig, CityId, Language, RouteConfig, RouteId, SeatPricing } from '../types';

/**
 * Central Multi-City Registry for Ever New EV Group.
 *
 * To add a new city (for example "Pyay" or "Mawlamyine"):
 * 1) Add one entry to `EV_CITIES` below with normalized `mapX` (15..85) and `mapY` (26..68).
 * 2) Optionally add custom fare/schedule overrides in `EV_ROUTES` (or rely on automatic corridor synthesis).
 * No UI components need to be modified.
 */
export const EV_CITIES: CityConfig[] = [
  {
    id: 'taungoo',
    code: 'TGO',
    nameMm: 'တောင်ငူ',
    nameEn: 'Taungoo',
    hubLabelMm: 'ဘုရင့်နောင် EV ဂိတ်',
    hubLabelEn: 'Bayintnaung EV Hub',
    defaultPickupMm: 'တောင်ငူ ဘုရင့်နောင်ဂိတ်',
    defaultPickupEn: 'Taungoo Bayintnaung Gate',
    defaultDropoffMm: 'တောင်ငူ မြို့တွင်း',
    defaultDropoffEn: 'Taungoo Downtown',
    charterPickupMm: 'တောင်ငူ မြို့တွင်း / ဟိုတယ်',
    charterPickupEn: 'Taungoo Door-to-Door Pickup',
    mapX: 54,
    mapY: 46,
    highwayKmFromYangon: 280,
    isActive: true,
  },
  {
    id: 'yangon',
    code: 'YGN',
    nameMm: 'ရန်ကုန်',
    nameEn: 'Yangon',
    hubLabelMm: 'အောင်မင်္ဂလာ / ၈ မိုင်',
    hubLabelEn: 'Aung Mingalar · 8-Mile',
    defaultPickupMm: 'ရန်ကုန် အောင်မင်္ဂလာ / ၈ မိုင်',
    defaultPickupEn: 'Yangon Aung Mingalar / 8-Mile',
    defaultDropoffMm: 'ရန်ကုန် အောင်မင်္ဂလာ',
    defaultDropoffEn: 'Yangon Aung Mingalar',
    charterPickupMm: 'ရန်ကုန် လေဆိပ် / မြို့တွင်း',
    charterPickupEn: 'Yangon Airport / City Address',
    mapX: 20,
    mapY: 66,
    highwayKmFromYangon: 0,
    isActive: true,
  },
  {
    id: 'bago',
    code: 'BGO',
    nameMm: 'ပဲခူး',
    nameEn: 'Bago',
    hubLabelMm: 'ပဲခူး EV အမြန်ဂိတ်',
    hubLabelEn: 'Bago Expressway Gate',
    defaultPickupMm: 'ပဲခူး မြို့ရှောင်လမ်းဂိတ်',
    defaultPickupEn: 'Bago Bypass EV Gate',
    defaultDropoffMm: 'ပဲခူး မြို့တွင်း',
    defaultDropoffEn: 'Bago City Center',
    charterPickupMm: 'ပဲခူး မြို့တွင်း / ဟိုတယ်',
    charterPickupEn: 'Bago Door-to-Door Pickup',
    mapX: 36,
    mapY: 57,
    highwayKmFromYangon: 82,
    isActive: true,
  },
  {
    id: 'naypyitaw',
    code: 'NPT',
    nameMm: 'နေပြည်တော်',
    nameEn: 'Naypyitaw',
    hubLabelMm: 'မြို့မဈေး / ဘောဂသီရိ',
    hubLabelEn: 'Myoma Market · Bawga Thiri',
    defaultPickupMm: 'နေပြည်တော် ဘောဂသီရိဂိတ်',
    defaultPickupEn: 'Naypyitaw Bawga Thiri Gate',
    defaultDropoffMm: 'နေပြည်တော် မြို့မဈေး',
    defaultDropoffEn: 'Naypyitaw Myoma Market',
    charterPickupMm: 'နေပြည်တော် ဟိုတယ်ဇုန် / လေဆိပ်',
    charterPickupEn: 'Naypyitaw Hotel Zone / Airport',
    mapX: 70,
    mapY: 36,
    highwayKmFromYangon: 372,
    isActive: true,
  },
  {
    id: 'mandalay',
    code: 'MDY',
    nameMm: 'မန္တလေး',
    nameEn: 'Mandalay',
    hubLabelMm: 'ကျွဲဆည်ကန် / ၇၈ လမ်း',
    hubLabelEn: 'Kywe Se Kan · 78th St',
    defaultPickupMm: 'မန္တလေး ကျွဲဆည်ကန်ဂိတ်',
    defaultPickupEn: 'Mandalay Kywe Se Kan Gate',
    defaultDropoffMm: 'မန္တလေး မြို့တွင်း',
    defaultDropoffEn: 'Mandalay Downtown',
    charterPickupMm: 'မန္တလေး မြို့တွင်း / တံတားဦးလေဆိပ်',
    charterPickupEn: 'Mandalay City / Airport',
    mapX: 84,
    mapY: 27,
    highwayKmFromYangon: 625,
    isActive: true,
  },
];

export const DEFAULT_ORIGIN_CITY_ID: CityId = 'taungoo';
export const DEFAULT_DESTINATION_CITY_ID: CityId = 'yangon';
export const DEFAULT_ROUTE_ID: RouteId = 'tgo-ygn';

function makeBiDirectionalRoutes(
  cityA: CityId,
  cityB: CityId,
  distanceKm: number,
  durationMinutes: number,
  defaultPricing: SeatPricing,
  defaultCharterPriceMmk: number,
  evHubLabel?: string
): RouteConfig[] {
  const a = EV_CITIES.find((c) => c.id === cityA);
  const b = EV_CITIES.find((c) => c.id === cityB);
  const codeA = (a?.code ?? cityA).toLowerCase();
  const codeB = (b?.code ?? cityB).toLowerCase();
  return [
    {
      id: `${codeA}-${codeB}`,
      originCityId: cityA,
      destinationCityId: cityB,
      distanceKm,
      durationMinutes,
      defaultPricing,
      defaultCharterPriceMmk,
      availableSchedules: ['06:30', '09:00', '14:30'],
      evHubLabel,
      isActive: true,
    },
    {
      id: `${codeB}-${codeA}`,
      originCityId: cityB,
      destinationCityId: cityA,
      distanceKm,
      durationMinutes,
      defaultPricing,
      defaultCharterPriceMmk,
      availableSchedules: ['07:00', '13:30', '16:30'],
      evHubLabel,
      isActive: true,
    },
  ];
}

export const EV_ROUTES: RouteConfig[] = [
  ...makeBiDirectionalRoutes(
    'taungoo',
    'yangon',
    280,
    270,
    { front: 38000, window: 33000, middle: 27000 },
    195000,
    '115 Mi · EV Hub'
  ),
  ...makeBiDirectionalRoutes(
    'taungoo',
    'naypyitaw',
    112,
    110,
    { front: 22000, window: 19000, middle: 16000 },
    125000,
    'Expressway · EV Hub'
  ),
  ...makeBiDirectionalRoutes(
    'yangon',
    'naypyitaw',
    372,
    330,
    { front: 46000, window: 41000, middle: 35000 },
    265000,
    '115 Mi · EV Supercharge'
  ),
  ...makeBiDirectionalRoutes(
    'naypyitaw',
    'mandalay',
    265,
    240,
    { front: 36000, window: 31000, middle: 26000 },
    190000,
    'Meiktila · EV Hub'
  ),
  ...makeBiDirectionalRoutes(
    'taungoo',
    'mandalay',
    355,
    315,
    { front: 44000, window: 39000, middle: 33000 },
    255000,
    'Naypyitaw · EV Hub'
  ),
  ...makeBiDirectionalRoutes(
    'yangon',
    'mandalay',
    625,
    510,
    { front: 68000, window: 60000, middle: 52000 },
    395000,
    '115 Mi & NPT · EV Hubs'
  ),
  ...makeBiDirectionalRoutes(
    'yangon',
    'bago',
    82,
    95,
    { front: 18000, window: 15000, middle: 13000 },
    95000,
    'Htaukkyant · EV Link'
  ),
  ...makeBiDirectionalRoutes(
    'bago',
    'taungoo',
    198,
    195,
    { front: 28000, window: 24000, middle: 20000 },
    155000,
    '115 Mi · EV Hub'
  ),
  ...makeBiDirectionalRoutes(
    'bago',
    'naypyitaw',
    290,
    260,
    { front: 38000, window: 33000, middle: 28000 },
    210000,
    '115 Mi · EV Hub'
  ),
  ...makeBiDirectionalRoutes(
    'bago',
    'mandalay',
    545,
    450,
    { front: 59000, window: 52000, middle: 45000 },
    355000,
    'Taungoo & NPT · EV Hubs'
  ),
];

export function getActiveCities(): CityConfig[] {
  return EV_CITIES.filter((c) => c.isActive);
}

export function getActiveRoutes(): RouteConfig[] {
  return EV_ROUTES.filter((r) => {
    if (!r.isActive) return false;
    const orig = getCityById(r.originCityId);
    const dest = getCityById(r.destinationCityId);
    return Boolean(orig?.isActive && dest?.isActive);
  });
}

export function getCityById(cityId?: string | null): CityConfig | undefined {
  if (!cityId) return undefined;
  const clean = cityId.trim().toLowerCase();
  return EV_CITIES.find(
    (c) =>
      c.id.toLowerCase() === clean ||
      c.code.toLowerCase() === clean ||
      c.nameEn.toLowerCase() === clean ||
      c.nameMm === cityId.trim()
  );
}

export function findCityByToken(token: string): CityConfig | undefined {
  const clean = token.trim().toLowerCase();
  if (!clean) return undefined;
  // Legacy misspelling fallback ('Taungon' / 'TGO')
  if (clean === 'taungon' || clean === 'taungoo' || clean === 'tgo') {
    return getCityById('taungoo');
  }
  if (clean === 'yangon' || clean === 'ygn') return getCityById('yangon');
  if (clean === 'naypyitaw' || clean === 'naypyidaw' || clean === 'npt') {
    return getCityById('naypyitaw');
  }
  if (clean === 'mandalay' || clean === 'mdy') return getCityById('mandalay');
  if (clean === 'bago' || clean === 'bgo') return getCityById('bago');
  return getCityById(clean);
}

export function getCityDisplayName(city: CityConfig | undefined, lang: Language): string {
  if (!city) return '';
  return lang === 'my' ? city.nameMm : city.nameEn;
}

export function getCityHubLabel(city: CityConfig | undefined, lang: Language): string {
  if (!city) return '';
  return lang === 'my' ? city.hubLabelMm : city.hubLabelEn;
}

function estimateDistanceKm(origin: CityConfig, destination: CityConfig): number {
  if (
    typeof origin.highwayKmFromYangon === 'number' &&
    typeof destination.highwayKmFromYangon === 'number'
  ) {
    const diff = Math.abs(origin.highwayKmFromYangon - destination.highwayKmFromYangon);
    if (diff > 0) return diff;
  }
  const dx = destination.mapX - origin.mapX;
  const dy = destination.mapY - origin.mapY;
  return Math.max(60, Math.round(Math.hypot(dx, dy) * 7.5));
}

function synthesizeRoute(origin: CityConfig, destination: CityConfig): RouteConfig {
  const distanceKm = estimateDistanceKm(origin, destination);
  const durationMinutes = Math.max(60, Math.round((distanceKm / 72) * 60 / 5) * 5);
  const windowFare = Math.max(15000, Math.round((distanceKm * 115) / 1000) * 1000);
  const frontFare = windowFare + 5000;
  const middleFare = Math.max(12000, windowFare - 5000);
  const charterFare = Math.max(90000, Math.round((distanceKm * 680) / 5000) * 5000);

  return {
    id: `${origin.code.toLowerCase()}-${destination.code.toLowerCase()}`,
    originCityId: origin.id,
    destinationCityId: destination.id,
    distanceKm,
    durationMinutes,
    defaultPricing: {
      front: frontFare,
      window: windowFare,
      middle: middleFare,
    },
    defaultCharterPriceMmk: charterFare,
    availableSchedules: ['07:00', '10:30', '14:30'],
    evHubLabel: `${Math.round(distanceKm * 0.5)} km · EV Hub`,
    isActive: origin.isActive && destination.isActive,
  };
}

export function findRouteBetweenCities(
  originCityId: CityId,
  destinationCityId: CityId
): RouteConfig | null {
  const origin = getCityById(originCityId);
  const dest = getCityById(destinationCityId);
  if (!origin || !dest || origin.id === dest.id) return null;

  const existing = EV_ROUTES.find(
    (r) => r.originCityId === origin.id && r.destinationCityId === dest.id
  );
  if (existing) return existing;

  return synthesizeRoute(origin, dest);
}

/**
 * Resolves any route ID or cloud label (e.g. 'tgo-ygn', 'ygn-mdy', 'Taungoo -> Yangon',
 * 'Yangon -> Naypyitaw') into a canonical RouteConfig + origin/destination cities.
 */
export function resolveRouteConfig(
  rawRoute?: string | null,
  fallbackOriginId?: CityId,
  fallbackDestId?: CityId
): RouteConfig {
  if (fallbackOriginId && fallbackDestId && fallbackOriginId !== fallbackDestId) {
    const byExplicit = findRouteBetweenCities(fallbackOriginId, fallbackDestId);
    if (byExplicit) return byExplicit;
  }

  const trimmed = String(rawRoute ?? '').trim();
  if (trimmed) {
    const lower = trimmed.toLowerCase();
    const direct = EV_ROUTES.find((r) => r.id.toLowerCase() === lower);
    if (direct) return direct;

    // Parse arrow strings ("Taungoo -> Yangon", "Yangon → Mandalay") or hyphen/arrow IDs ("tgo-npt")
    const parts = trimmed.includes('->')
      ? trimmed.split('->')
      : trimmed.includes('→')
        ? trimmed.split('→')
        : trimmed.split('-');

    if (parts.length === 2) {
      const orig = findCityByToken(parts[0]);
      const dest = findCityByToken(parts[1]);
      if (orig && dest && orig.id !== dest.id) {
        const found = findRouteBetweenCities(orig.id, dest.id);
        if (found) return found;
      }
    }
  }

  return EV_ROUTES[0];
}

export function resolveRouteId(rawRoute: unknown): RouteId {
  return resolveRouteConfig(typeof rawRoute === 'string' ? rawRoute : undefined).id;
}

export function formatRouteCloudValue(
  routeId: RouteId,
  originCityId?: CityId,
  destinationCityId?: CityId
): string {
  const cfg = resolveRouteConfig(routeId, originCityId, destinationCityId);
  const orig = getCityById(cfg.originCityId);
  const dest = getCityById(cfg.destinationCityId);
  if (orig && dest) {
    return `${orig.nameEn} -> ${dest.nameEn}`;
  }
  return routeId === 'ygn-tgo' ? 'Yangon -> Taungoo' : 'Taungoo -> Yangon';
}

export function validateCityPair(
  originCityId?: CityId | null,
  destinationCityId?: CityId | null
): { ok: boolean; reason?: string } {
  const origin = getCityById(originCityId);
  const dest = getCityById(destinationCityId);
  if (!origin || !origin.isActive) {
    return { ok: false, reason: 'Please select an active origin city.' };
  }
  if (!dest || !dest.isActive) {
    return { ok: false, reason: 'Please select an active destination city.' };
  }
  if (origin.id === dest.id) {
    return { ok: false, reason: 'Origin and destination cities must be different.' };
  }
  return { ok: true };
}

export function swapRouteId(route: RouteId): RouteId {
  const cfg = resolveRouteConfig(route);
  return findRouteBetweenCities(cfg.destinationCityId, cfg.originCityId)?.id ?? DEFAULT_ROUTE_ID;
}

export function getOtherActiveCityId(excludeCityId: CityId): CityId {
  const active = getActiveCities();
  return active.find((c) => c.id !== excludeCityId)?.id ?? DEFAULT_DESTINATION_CITY_ID;
}

const MYANMAR_DIGITS = ['၀', '၁', '၂', '၃', '၄', '၅', '၆', '၇', '၈', '၉'];

export function toMyanmarDigits(num: number): string {
  return String(Math.round(num))
    .split('')
    .map((ch) => (ch >= '0' && ch <= '9' ? MYANMAR_DIGITS[Number(ch)] : ch))
    .join('');
}

export function formatDistanceLabel(distanceKm: number, lang: Language): string {
  if (lang === 'my') {
    return `${toMyanmarDigits(distanceKm)} ကီလိုမီတာ`;
  }
  return `${Math.round(distanceKm)} km`;
}

export function formatDurationLabel(durationMinutes: number, lang: Language): string {
  const hrs = Math.floor(durationMinutes / 60);
  const mins = durationMinutes % 60;
  if (lang === 'my') {
    if (hrs > 0 && mins > 0) {
      return `${toMyanmarDigits(hrs)} နာရီ ${toMyanmarDigits(mins)} မိနစ်`;
    }
    if (hrs > 0) return `${toMyanmarDigits(hrs)} နာရီ`;
    return `${toMyanmarDigits(mins)} မိနစ်`;
  }
  if (hrs > 0 && mins > 0) return `${hrs}h ${mins}m`;
  if (hrs > 0) return `${hrs}h`;
  return `${mins}m`;
}

export function getDefaultRoutePoints(
  route: RouteId,
  lang: Language,
  mode: 'seat' | 'charter' = 'seat'
): { pickup: string; dropoff: string } {
  const cfg = resolveRouteConfig(route);
  const orig = getCityById(cfg.originCityId);
  const dest = getCityById(cfg.destinationCityId);
  if (!orig || !dest) {
    return {
      pickup: lang === 'my' ? 'တောင်ငူ ဘုရင့်နောင်ဂိတ်' : 'Taungoo Gate',
      dropoff: lang === 'my' ? 'ရန်ကုန် အောင်မင်္ဂလာ' : 'Yangon Aung Mingalar',
    };
  }
  return {
    pickup:
      mode === 'charter'
        ? lang === 'my'
          ? orig.charterPickupMm
          : orig.charterPickupEn
        : lang === 'my'
          ? orig.defaultPickupMm
          : orig.defaultPickupEn,
    dropoff: lang === 'my' ? dest.defaultDropoffMm : dest.defaultDropoffEn,
  };
}

export interface SvgPoint {
  x: number;
  y: number;
}

export function projectCityToSvg(city: Pick<CityConfig, 'mapX' | 'mapY'>): SvgPoint {
  return {
    x: Math.round((city.mapX / 100) * 800),
    y: Math.round((city.mapY / 100) * 260),
  };
}

export interface MapCamera {
  centerX: number;
  centerY: number;
  targetX: number;
  targetY: number;
  zoom: number;
}

/**
 * Computes a framing camera so the active route midpoint sits at (targetX, targetY)
 * and both endpoints remain well inside safe mobile/desktop viewport bounds.
 */
export function computeActiveRouteCamera(
  originPt: SvgPoint,
  destPt: SvgPoint | null,
  targetX = 400,
  targetY = 122
): MapCamera {
  if (!destPt) {
    return {
      centerX: originPt.x,
      centerY: originPt.y,
      targetX,
      targetY,
      zoom: 1.08,
    };
  }
  const centerX = (originPt.x + destPt.x) / 2;
  const centerY = (originPt.y + destPt.y) / 2;
  const spanX = Math.max(Math.abs(destPt.x - originPt.x), 1);
  const spanY = Math.max(Math.abs(destPt.y - originPt.y), 1);
  const zoomX = 320 / spanX;
  const zoomY = 78 / spanY;
  const zoom = Math.max(0.62, Math.min(1.38, Math.min(zoomX, zoomY)));

  return { centerX, centerY, targetX, targetY, zoom };
}

export function projectPointToCamera(pt: SvgPoint, camera: MapCamera): SvgPoint {
  return {
    x: Math.round((pt.x - camera.centerX) * camera.zoom + camera.targetX),
    y: Math.round((pt.y - camera.centerY) * camera.zoom + camera.targetY),
  };
}

export function buildDynamicCorridorCurve(p0: SvgPoint, p3: SvgPoint): {
  pathD: string;
  midpoint: SvgPoint;
} {
  const dx = p3.x - p0.x;
  const dy = p3.y - p0.y;
  const dist = Math.hypot(dx, dy) || 1;
  const nx = -dy / dist;
  const ny = dx / dist;
  // Bias the arch gracefully northward/upward so labels stay clear of bottom sheet overlap
  const archSign = ny > 0 ? -1 : 1;
  const bow = Math.min(52, Math.max(22, dist * 0.16));

  const c1: SvgPoint = {
    x: Math.round(p0.x + dx * 0.34 + nx * archSign * bow * 0.9),
    y: Math.round(p0.y + dy * 0.34 + ny * archSign * bow * 0.9),
  };
  const c2: SvgPoint = {
    x: Math.round(p0.x + dx * 0.66 - nx * archSign * bow * 0.45),
    y: Math.round(p0.y + dy * 0.66 - ny * archSign * bow * 0.45),
  };

  const midpoint: SvgPoint = {
    x: Math.round(0.125 * p0.x + 0.375 * c1.x + 0.375 * c2.x + 0.125 * p3.x),
    y: Math.round(0.125 * p0.y + 0.375 * c1.y + 0.375 * c2.y + 0.125 * p3.y),
  };

  return {
    pathD: `M ${p0.x} ${p0.y} C ${c1.x} ${c1.y}, ${c2.x} ${c2.y}, ${p3.x} ${p3.y}`,
    midpoint,
  };
}

