import * as THREE from 'three';
import type { ColorThemeId } from '../types/visualization';

export interface ThemePalette {
  id: ColorThemeId;
  name: string;
  swatches: [string, string, string, string];
  backgroundHex: number;
  axisHex: number;
  compositeHex: number;
  /** 5-stop progression matching the reference video: ice-blue -> lavender -> rose -> peach -> champagne gold */
  stops: [string, string, string, string, string];
  highlightHex: string;
  accentCss: string;
}

export const COLOR_THEMES: Record<ColorThemeId, ThemePalette> = {
  celestial: {
    id: 'celestial',
    name: 'Reference Spectrum',
    swatches: ['#8CC8FF', '#B794F4', '#F6A5C0', '#FDE6A8'],
    backgroundHex: 0x000000,
    axisHex: 0x94a3b8,
    compositeHex: 0x525d70,
    stops: ['#7EC4F8', '#9FB4F8', '#C9A0E8', '#F2B5C4', '#F3DFAA'],
    highlightHex: '#FFFFFF',
    accentCss: '#7EC4F8',
  },
  solar: {
    id: 'solar',
    name: 'Sapphire & Gold',
    swatches: ['#38BDF8', '#7DD3FC', '#FBBF24', '#FEF3C7'],
    backgroundHex: 0x000000,
    axisHex: 0x64748b,
    compositeHex: 0x475569,
    stops: ['#38BDF8', '#7DD3FC', '#E0E7FF', '#FBBF24', '#FEF3C7'],
    highlightHex: '#FFFFFF',
    accentCss: '#FBBF24',
  },
  nebula: {
    id: 'nebula',
    name: 'Violet Nebula',
    swatches: ['#6366F1', '#A855F7', '#F472B6', '#FDE68A'],
    backgroundHex: 0x000000,
    axisHex: 0x6b5b8a,
    compositeHex: 0x4c3f66,
    stops: ['#6366F1', '#A855F7', '#EC4899', '#FDA4AF', '#FDE68A'],
    highlightHex: '#FFFFFF',
    accentCss: '#C084FC',
  },
  blueprint: {
    id: 'blueprint',
    name: 'Starlight White',
    swatches: ['#93C5FD', '#CBD5E1', '#F1F5F9', '#FFFFFF'],
    backgroundHex: 0x000000,
    axisHex: 0x64748b,
    compositeHex: 0x475569,
    stops: ['#7DD3FC', '#BAE6FD', '#E2E8F0', '#F8FAFC', '#FFFFFF'],
    highlightHex: '#FFFFFF',
    accentCss: '#BAE6FD',
  },
};

const _cA = new THREE.Color();
const _cB = new THREE.Color();

/**
 * Samples a smooth multi-stop color along t in [0, 1] into `target`.
 */
export function sampleThemeColor(
  themeId: ColorThemeId,
  t: number,
  target: THREE.Color,
  boostGold = 0
): THREE.Color {
  const stops = COLOR_THEMES[themeId].stops;
  const clamped = Math.max(0, Math.min(1, t));
  const scaled = clamped * (stops.length - 1);
  const idx = Math.min(stops.length - 2, Math.floor(scaled));
  const frac = scaled - idx;

  _cA.set(stops[idx]);
  _cB.set(stops[idx + 1]);
  target.copy(_cA).lerp(_cB, frac);

  if (boostGold > 0) {
    _cA.set(stops[4]);
    target.lerp(_cA, boostGold);
  }
  return target;
}
