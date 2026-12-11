export type VisualizationMode =
  | 'number-line'
  | 'prime-connections'
  | 'spiral'
  | 'radial'
  | 'galaxy'
  | 'combined';

export type ConnectionRule =
  | 'sieve'
  | 'consecutive'
  | 'constellations'
  | 'modular'
  | 'harmonic'
  | 'mirror';

export type ColorThemeId = 'celestial' | 'solar' | 'nebula' | 'blueprint';

export type QualityMode = 'auto' | 'high' | 'balanced' | 'performance';

export type ProjectionMode = '3d' | '2d';

export interface VisualizationConfig {
  maxN: number;
  maxPrimesDisplayed: number; // 0 means display all primes up to maxN
  mode: VisualizationMode;
  projection: ProjectionMode;
  connectionRule: ConnectionRule;
  curveDensity: number; // 0.05 to 1.0
  connectionDistance: number; // 1 to 12
  curveHeight: number; // 0.0 to 2.4 (controls 3D fan / curvature / elevation)
  spiralRadius: number; // 14 to 48
  animationSpeed: number; // 0.15 to 3.0
  pointSize: number; // 0.45 to 2.4
  lineThickness: number; // 0.5 to 3.5
  theme: ColorThemeId;
  showLabels: boolean;
  showComposites: boolean;
  showConnections: boolean;
  quality: QualityMode;
  isPlaying: boolean;
  storyMode: boolean;
}

export interface PrimeInfo {
  value: number;
  index: number; // 1-based π(p)
  prevPrime: number | null;
  nextPrime: number | null;
  gapBefore: number | null;
  gapAfter: number | null;
  isTwin: boolean;
  isCousin: boolean;
  isSexy: boolean;
  isSophieGermain: boolean;
  isSafe: boolean;
  isMersenne: boolean;
  mod6: number;
  mod30: number;
  coordinates: { x: number; y: number; z: number };
}

export interface PrimeDatasetStats {
  maxN: number;
  totalPrimes: number;
  displayedPrimes: number;
  density: number; // percentage 0..100
  pntEstimate: number; // N / ln(N)
  curveCount: number;
}

export interface ModeDefinition {
  id: VisualizationMode;
  label: string;
  shortLabel: string;
  formula: string;
  description: string;
}

export interface RuleDefinition {
  id: ConnectionRule;
  label: string;
  formula: string;
  description: string;
}

export interface SequenceChapter {
  id: number;
  title: string;
  caption: string;
  startSec: number;
  endSec: number;
}
