/**
 * Clean studio-grade inline SVG vehicle illustrations styled in the official
 * Ever New EV Group white / gold (#FFD302) / crimson (#CD0006) / obsidian livery.
 * Used for secondary fleet slots until admin uploads each vehicle's real photo.
 */
function encodeSvg(svg: string): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export function createEvIllustration(options: {
  bodyColor: string;
  roofColor: string;
  stripeColor: string;
  accentRed: string;
  type: 'suv' | 'sedan' | 'mpv' | 'crossover';
}): string {
  const { bodyColor, roofColor, stripeColor, accentRed, type } = options;

  let carPath = '';
  let roofBand = '';
  let windowPath = '';
  const wheels = `
    <circle cx="156" cy="190" r="26" fill="#0B0F17"/>
    <circle cx="156" cy="190" r="14" fill="#E2E8F0"/>
    <circle cx="156" cy="190" r="5" fill="#0B0F17"/>
    <circle cx="386" cy="190" r="26" fill="#0B0F17"/>
    <circle cx="386" cy="190" r="14" fill="#E2E8F0"/>
    <circle cx="386" cy="190" r="5" fill="#0B0F17"/>
  `;

  if (type === 'sedan') {
    carPath = `<path d="M80 172C80 152 94 140 124 136L180 126C216 96 264 84 322 86C364 88 394 106 418 130L448 138C462 142 468 156 468 172V182C468 188 462 192 450 192H96C86 192 80 186 80 172Z" fill="${bodyColor}" stroke="#E2E8F0" stroke-width="2"/>`;
    roofBand = `<path d="M180 126C216 96 264 84 322 86C364 88 394 106 418 130L402 132C382 112 356 96 320 94C268 92 226 102 196 126Z" fill="${roofColor}"/>`;
    windowPath = `<path d="M196 126C224 102 262 96 314 98C348 99 374 112 392 128L196 126Z" fill="#0B0F17" opacity="0.88"/>
      <path d="M278 97V127" stroke="${roofColor}" stroke-width="5"/>`;
  } else if (type === 'mpv') {
    carPath = `<path d="M74 176V134C74 106 94 84 126 80L352 76C390 76 416 96 432 130L458 140C468 144 474 156 474 172V182C474 188 468 192 456 192H90C80 192 74 186 74 176Z" fill="${bodyColor}" stroke="#E2E8F0" stroke-width="2"/>`;
    roofBand = `<path d="M126 80L352 76C390 76 416 96 432 130L416 130C402 104 380 88 350 88L116 92C102 94 94 102 90 112L78 112C84 94 102 82 126 80Z" fill="${roofColor}"/>`;
    windowPath = `<path d="M100 128V106C100 98 110 94 126 94H348C376 94 396 106 410 128H100Z" fill="#0B0F17" opacity="0.88"/>
      <path d="M188 94V128M276 94V128M354 94V128" stroke="#CBD5E1" stroke-width="4" opacity="0.7"/>`;
  } else {
    carPath = `<path d="M80 176V138C80 126 92 118 110 116L170 112C198 86 242 78 312 80C360 81 394 98 416 124L452 134C464 138 470 150 470 170V182C470 188 464 192 452 192H94C84 192 80 186 80 176Z" fill="${bodyColor}" stroke="#E2E8F0" stroke-width="2"/>`;
    roofBand = `<path d="M170 112C198 86 242 78 312 80C360 81 394 98 416 124L400 124C380 102 352 90 310 89C246 88 206 96 184 114Z" fill="${roofColor}"/>`;
    windowPath = `<path d="M184 114C208 94 246 90 308 91C348 92 376 102 394 122H184Z" fill="#0B0F17" opacity="0.88"/>
      <path d="M270 91V122M342 95V122" stroke="#CBD5E1" stroke-width="4" opacity="0.7"/>`;
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 540 280" fill="none">
    <defs>
      <linearGradient id="studio" x1="0" y1="0" x2="0" y2="280" gradientUnits="userSpaceOnUse">
        <stop stop-color="#FFFFFF"/>
        <stop offset="0.78" stop-color="#F6F7F9"/>
        <stop offset="1" stop-color="#EBEEF3"/>
      </linearGradient>
    </defs>
    <rect width="540" height="280" fill="url(#studio)"/>
    <g transform="translate(27 12) scale(0.9)">
      <ellipse cx="274" cy="214" rx="200" ry="12" fill="#0B0F17" opacity="0.14"/>
      ${carPath}
      ${roofBand}
      ${windowPath}
      <path d="M98 160H438" stroke="${stripeColor}" stroke-width="6" stroke-linecap="round"/>
      <path d="M98 167H432" stroke="${accentRed}" stroke-width="2.5" stroke-linecap="round"/>
      <rect x="440" y="148" width="24" height="6" rx="3" fill="#0B0F17"/>
      <rect x="84" y="144" width="15" height="8" rx="4" fill="${accentRed}"/>
      <path d="M312 136L302 150H312L308 162L320 146H310L312 136Z" fill="${accentRed}"/>
      ${wheels}
    </g>
  </svg>`;

  return encodeSvg(svg);
}

const LEGACY_BZ3X_PHOTO = '/assets/aistudio/1000300799_b81038d4.jpg';
export const REAL_BZ3X_PHOTO = '/assets/aistudio/1000300799-removebg-preview_bbd2bb3b.png';

/**
 * Maps legacy white-background default car URLs stored in Firestore/localStorage
 * to the transparent-background Ever New EV PNG while leaving custom photos untouched.
 */
export function resolveDefaultCarPhoto(src?: string | null): string {
  const trimmed = src?.trim() ?? '';
  if (!trimmed || trimmed === LEGACY_BZ3X_PHOTO) {
    return REAL_BZ3X_PHOTO;
  }
  return trimmed;
}

export const EV_VISUALS = {
  bz3x: REAL_BZ3X_PHOTO,
  bydM6: createEvIllustration({
    bodyColor: '#FFFFFF',
    roofColor: '#FFD302',
    stripeColor: '#FFD302',
    accentRed: '#CD0006',
    type: 'mpv',
  }),
  aionY: createEvIllustration({
    bodyColor: '#F8FAFC',
    roofColor: '#0B0F17',
    stripeColor: '#FFD302',
    accentRed: '#CD0006',
    type: 'crossover',
  }),
  bydSeal: createEvIllustration({
    bodyColor: '#111827',
    roofColor: '#FFD302',
    stripeColor: '#FFD302',
    accentRed: '#CD0006',
    type: 'sedan',
  }),
};
