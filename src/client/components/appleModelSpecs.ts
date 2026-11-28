export type CameraLayout =
  | 'duo-fold'
  | 'pro-18-bar'
  | 'pro-17-bar'
  | 'air-bar'
  | 'pro-triple'
  | 'dual-pill-16'
  | 'dual-diagonal'
  | 'dual-vertical'
  | 'xs-pill'
  | 'single-lens'
  | 'ipad'
  | 'android-triple';

export interface AppleVisualSpec {
  layout: CameraLayout;
  bodyTop: string;
  bodyBottom: string;
  frameStroke: string;
  islandFill: string;
  islandStroke: string;
  logoColor: string;
  logoOpacity: number;
  isApple: boolean;
  isLargeBody?: boolean;
}

/** Complete Apple lineup from latest 2026 flagships (iPhone Duo & 18 Pro) down to classic series */
export const APPLE_MODEL_PRESETS: string[] = [
  'iPhone Duo',
  'iPhone 18 Pro Max',
  'iPhone 18 Pro',
  'iPhone 17 Pro Max',
  'iPhone 17 Pro',
  'iPhone Air',
  'iPhone 17',
  'iPhone 17e',
  'iPhone 16 Pro Max',
  'iPhone 16 Pro',
  'iPhone 16 Plus',
  'iPhone 16',
  'iPhone 16e',
  'iPhone 15 Pro Max',
  'iPhone 15 Pro',
  'iPhone 15 Plus',
  'iPhone 15',
  'iPhone 14 Pro Max',
  'iPhone 14 Pro',
  'iPhone 14 Plus',
  'iPhone 14',
  'iPhone 13 Pro Max',
  'iPhone 13 Pro',
  'iPhone 13',
  'iPhone 13 mini',
  'iPhone 12 Pro Max',
  'iPhone 12 Pro',
  'iPhone 12',
  'iPhone 12 mini',
  'iPhone 11 Pro Max',
  'iPhone 11 Pro',
  'iPhone 11',
  'iPhone XS Max',
  'iPhone XS',
  'iPhone XR',
  'iPhone SE (Gen 3)',
  'iPad Pro M4',
  'iPad Air M3',
  'iPad mini A17 Pro',
];

/** 30 curated store devices covering iPhone Duo, 18 Pro, 17 series, Air & classic models */
export const SEED_APPLE_MODELS: string[] = [
  'iPhone 13 Pro',      // 1 (Custody repair)
  'iPhone 12',          // 2 -> Lavender vertical dual (BH-0083)
  'iPhone 18 Pro Max',  // 3 (Custody repair)
  'iPhone 17 Pro',      // 4 (Custody repair)
  'iPhone Air',         // 5 (Custody repair)
  'iPhone 16 Pro',      // 6 (Custody repair)
  'iPhone 13',          // 7 -> Pink diagonal dual (BH-0086)
  'iPhone 14 Pro',      // 8 -> Deep Purple triple Pro (BH-0085)
  'iPhone Duo',         // 9
  'iPhone 18 Pro Max',  // 10
  'iPhone 18 Pro',      // 11
  'iPhone 17 Pro Max',  // 12
  'iPhone 17 Pro',      // 13
  'iPhone Air',         // 14
  'iPhone 17',          // 15
  'iPhone 14 Pro',      // 16 (Warranty hold)
  'iPhone Duo',         // 17 (IN_STOCK flagship foldable!)
  'iPhone 18 Pro Max',  // 18 (IN_STOCK)
  'iPhone 18 Pro',      // 19 (IN_STOCK)
  'iPhone 17 Pro Max',  // 20 (IN_STOCK)
  'iPhone 17 Pro',      // 21 (IN_STOCK)
  'iPhone Air',         // 22 (IN_STOCK)
  'iPhone 17',          // 23 (IN_STOCK)
  'iPhone 17e',         // 24 (IN_STOCK)
  'iPhone 16 Pro Max',  // 25 (IN_STOCK)
  'iPhone 16 Pro',      // 26 (IN_STOCK)
  'iPhone 16',          // 27 (IN_STOCK)
  'iPhone 16e',         // 28 (IN_STOCK)
  'iPhone 15 Pro Max',  // 29 (IN_STOCK)
  'iPhone 14 Pro Max',  // 30 (IN_STOCK)
];

export function resolveSeedModelName(seedIndex: number): string {
  const idx = (Math.max(1, seedIndex) - 1) % SEED_APPLE_MODELS.length;
  return SEED_APPLE_MODELS[idx];
}

interface ColorPalette {
  bodyTop: string;
  bodyBottom: string;
  frameStroke: string;
  islandFill: string;
  islandStroke: string;
  logoColor: string;
  logoOpacity: number;
}

const PALETTES: Record<string, ColorPalette> = {
  nightSky: { bodyTop: '#26304D', bodyBottom: '#141A2E', frameStroke: '#94A3B8', islandFill: '#1E2640', islandStroke: '#64748B', logoColor: '#94A3B8', logoOpacity: 0.48 },
  starWhite: { bodyTop: '#F8FAFC', bodyBottom: '#E2E8F0', frameStroke: '#94A3B8', islandFill: '#EEF2F6', islandStroke: '#CBD5E1', logoColor: '#64748B', logoOpacity: 0.45 },
  burgundy: { bodyTop: '#723142', bodyBottom: '#4D1D2A', frameStroke: '#3B141F', islandFill: '#612736', islandStroke: '#8F4659', logoColor: '#2A0D15', logoOpacity: 0.58 },
  glacierBlue: { bodyTop: '#CFE4F2', bodyBottom: '#B0CCE0', frameStroke: '#8FB1CA', islandFill: '#C2DAE9', islandStroke: '#E6F2FA', logoColor: '#486880', logoOpacity: 0.5 },
  skyBlue: { bodyTop: '#D4E7F7', bodyBottom: '#B6D2EA', frameStroke: '#93B6D4', islandFill: '#C6DEF2', islandStroke: '#EAF4FC', logoColor: '#4B6B88', logoOpacity: 0.5 },
  sageGreen: { bodyTop: '#C8DFCC', bodyBottom: '#ABC9B0', frameStroke: '#8BB092', islandFill: '#BAD5BF', islandStroke: '#E2F0E4', logoColor: '#46694D', logoOpacity: 0.5 },
  deepPurple: { bodyTop: '#635674', bodyBottom: '#473D56', frameStroke: '#3A3147', islandFill: '#554965', islandStroke: '#7B6D8D', logoColor: '#241D2E', logoOpacity: 0.55 },
  softPink: { bodyTop: '#FADFD9', bodyBottom: '#F0C7BF', frameStroke: '#E2B2A9', islandFill: '#F5D2CB', islandStroke: '#FBEAE6', logoColor: '#8B655F', logoOpacity: 0.52 },
  softLavender: { bodyTop: '#E0D9F6', bodyBottom: '#CBC1EC', frameStroke: '#B6AAE0', islandFill: '#D6CEF1', islandStroke: '#ECE8FA', logoColor: '#695F8D', logoOpacity: 0.52 },
  desertTitanium: { bodyTop: '#D2C0AC', bodyBottom: '#B59E86', frameStroke: '#9A826A', islandFill: '#C7B39D', islandStroke: '#E3D5C5', logoColor: '#5B4B3B', logoOpacity: 0.48 },
  naturalTitanium: { bodyTop: '#C4C0B8', bodyBottom: '#A29D94', frameStroke: '#858077', islandFill: '#B7B2A9', islandStroke: '#D8D4CD', logoColor: '#4A4741', logoOpacity: 0.48 },
  ultramarine: { bodyTop: '#8496F0', bodyBottom: '#6578DC', frameStroke: '#4F62C4', islandFill: '#7487E6', islandStroke: '#A3B1F7', logoColor: '#28367A', logoOpacity: 0.48 },
  iceBlue: { bodyTop: '#DFECF5', bodyBottom: '#C5D9E8', frameStroke: '#A8C2D6', islandFill: '#D3E3EF', islandStroke: '#EEF5FA', logoColor: '#567085', logoOpacity: 0.5 },
  sierraBlue: { bodyTop: '#A4BDD5', bodyBottom: '#84A2BE', frameStroke: '#6B8AA8', islandFill: '#95B0CA', islandStroke: '#C1D4E6', logoColor: '#364F66', logoOpacity: 0.5 },
  pacificBlue: { bodyTop: '#456579', bodyBottom: '#2F4A5B', frameStroke: '#233846', islandFill: '#3B596C', islandStroke: '#608297', logoColor: '#172731', logoOpacity: 0.58 },
  midnightGreen: { bodyTop: '#56635A', bodyBottom: '#3E4942', frameStroke: '#2E3831', islandFill: '#4B574F', islandStroke: '#6E7D73', logoColor: '#1E2621', logoOpacity: 0.55 },
  mintGreen: { bodyTop: '#D1EEDC', bodyBottom: '#B5DFC5', frameStroke: '#96C9AA', islandFill: '#C4E6D1', islandStroke: '#E6F6EC', logoColor: '#4A755B', logoOpacity: 0.5 },
  starlight: { bodyTop: '#F1EFEA', bodyBottom: '#DCD8D0', frameStroke: '#C2BDB3', islandFill: '#E7E4DD', islandStroke: '#FAF9F6', logoColor: '#6E6A63', logoOpacity: 0.5 },
  spaceBlack: { bodyTop: '#43464E', bodyBottom: '#2B2E35', frameStroke: '#1D1F24', islandFill: '#383B43', islandStroke: '#5A5E69', logoColor: '#121418', logoOpacity: 0.65 },
  cosmicOrange: { bodyTop: '#D98A5F', bodyBottom: '#B96B42', frameStroke: '#96512D', islandFill: '#C97B51', islandStroke: '#E8A47E', logoColor: '#592D16', logoOpacity: 0.5 },
  productRed: { bodyTop: '#D94854', bodyBottom: '#B5303C', frameStroke: '#8F202A', islandFill: '#C83B47', islandStroke: '#EA6B76', logoColor: '#561017', logoOpacity: 0.52 },
};

function pickExplicitColor(hint: string): ColorPalette | null {
  const s = hint.toLowerCase();
  if (/night\s*sky|xanh\s*đêm/.test(s)) return PALETTES.nightSky;
  if (/star\s*white/.test(s)) return PALETTES.starWhite;
  if (/burgundy|rượu\s*vang|đỏ\s*ẫm|mận/.test(s)) return PALETTES.burgundy;
  if (/glacier|sky\s*blue|xanh\s*băng/.test(s)) return PALETTES.glacierBlue;
  if (/tím|purple|lavender/.test(s)) return /14\s*pro/.test(s) ? PALETTES.deepPurple : PALETTES.softLavender;
  if (/hồng|pink|rose/.test(s)) return PALETTES.softPink;
  if (/sage|xanh\s*lá|mint|alpine|midnight\s*green/.test(s)) return /pro/.test(s) ? PALETTES.midnightGreen : PALETTES.mintGreen;
  if (/xanh\s*navy|pacific/.test(s)) return PALETTES.pacificBlue;
  if (/sierra/.test(s)) return PALETTES.sierraBlue;
  if (/ultramarine/.test(s)) return PALETTES.ultramarine;
  if (/xanh|blue/.test(s)) return PALETTES.sierraBlue;
  if (/sa\s*mạc|desert|vàng|gold/.test(s)) return PALETTES.desertTitanium;
  if (/titan|natural/.test(s)) return PALETTES.naturalTitanium;
  if (/cam|orange/.test(s)) return PALETTES.cosmicOrange;
  if (/đỏ|red/.test(s)) return PALETTES.productRed;
  if (/đen|black|midnight|graphite|xám/.test(s)) return PALETTES.spaceBlack;
  if (/trắng|white|silver|starlight|bạc/.test(s)) return PALETTES.starlight;
  return null;
}

export function getAppleVisualSpec(rawModel: string, colorHint = ''): AppleVisualSpec {
  let text = `${rawModel || ''} ${colorHint || ''}`.trim();

  const seedMatch = text.match(/seed\s*(\d+)/i);
  if (seedMatch) {
    text = `${resolveSeedModelName(Number(seedMatch[1]))} ${colorHint}`;
  }

  const lower = text.toLowerCase();
  const isLargeBody = /pro\s*max|plus/.test(lower);

  if (/samsung|galaxy|xiaomi|redmi|oppo|vivo|realme|pixel/.test(lower) && !/iphone|ipad|apple/.test(lower)) {
    const pal = pickExplicitColor(text) || PALETTES.spaceBlack;
    return { ...pal, layout: 'android-triple', isApple: false, isLargeBody };
  }

  if (/ipad/.test(lower)) {
    const pal = pickExplicitColor(text) || PALETTES.naturalTitanium;
    return { ...pal, layout: 'ipad', isApple: true, isLargeBody: true };
  }

  // iPhone Duo / Dou / Fold (2026 book-style foldable flagship)
  if (/iphone\s*(duo|dou|fold|ultra\s*fold)|\b(duo|dou)\b/.test(lower)) {
    const pal = pickExplicitColor(text) || PALETTES.nightSky;
    return { ...pal, layout: 'duo-fold', isApple: true, isLargeBody: true };
  }

  let layout: CameraLayout = 'pro-triple';
  let defaultPalette: ColorPalette = PALETTES.deepPurple;

  if (/iphone\s*18\s*pro/.test(lower)) {
    layout = 'pro-18-bar';
    defaultPalette = PALETTES.burgundy;
  } else if (/iphone\s*18e/.test(lower)) {
    layout = 'single-lens';
    defaultPalette = PALETTES.starWhite;
  } else if (/iphone\s*18/.test(lower)) {
    layout = 'dual-pill-16';
    defaultPalette = PALETTES.glacierBlue;
  } else if (/iphone\s*(17\s*)?air/.test(lower)) {
    layout = 'air-bar';
    defaultPalette = PALETTES.skyBlue;
  } else if (/iphone\s*17\s*pro/.test(lower)) {
    layout = 'pro-17-bar';
    defaultPalette = PALETTES.cosmicOrange;
  } else if (/iphone\s*(17e|16e|se|xr|\b8\b|\b7\b)/.test(lower)) {
    layout = 'single-lens';
    defaultPalette = /xr/.test(lower) ? PALETTES.productRed : /17e|16e/.test(lower) ? PALETTES.spaceBlack : PALETTES.starlight;
  } else if (/iphone\s*17/.test(lower)) {
    layout = 'dual-pill-16';
    defaultPalette = PALETTES.sageGreen;
  } else if (/iphone\s*16\s*pro/.test(lower)) {
    layout = 'pro-triple';
    defaultPalette = PALETTES.desertTitanium;
  } else if (/iphone\s*16/.test(lower)) {
    layout = 'dual-pill-16';
    defaultPalette = PALETTES.ultramarine;
  } else if (/iphone\s*15\s*pro/.test(lower)) {
    layout = 'pro-triple';
    defaultPalette = PALETTES.naturalTitanium;
  } else if (/iphone\s*15/.test(lower)) {
    layout = 'dual-diagonal';
    defaultPalette = PALETTES.iceBlue;
  } else if (/iphone\s*14\s*pro/.test(lower)) {
    layout = 'pro-triple';
    defaultPalette = PALETTES.deepPurple;
  } else if (/iphone\s*14/.test(lower)) {
    layout = 'dual-diagonal';
    defaultPalette = PALETTES.sierraBlue;
  } else if (/iphone\s*13\s*pro/.test(lower)) {
    layout = 'pro-triple';
    defaultPalette = PALETTES.sierraBlue;
  } else if (/iphone\s*13/.test(lower)) {
    layout = 'dual-diagonal';
    defaultPalette = PALETTES.softPink;
  } else if (/iphone\s*12\s*pro/.test(lower)) {
    layout = 'pro-triple';
    defaultPalette = PALETTES.pacificBlue;
  } else if (/iphone\s*12/.test(lower)) {
    layout = 'dual-vertical';
    defaultPalette = PALETTES.softLavender;
  } else if (/iphone\s*11\s*pro/.test(lower)) {
    layout = 'pro-triple';
    defaultPalette = PALETTES.midnightGreen;
  } else if (/iphone\s*11/.test(lower)) {
    layout = 'dual-vertical';
    defaultPalette = PALETTES.mintGreen;
  } else if (/iphone\s*(xs|x\b)/.test(lower)) {
    layout = 'xs-pill';
    defaultPalette = PALETTES.spaceBlack;
  }

  const chosen = pickExplicitColor(text) || defaultPalette;
  return { ...chosen, layout, isApple: true, isLargeBody };
}
