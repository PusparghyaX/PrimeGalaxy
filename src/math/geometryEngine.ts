import * as THREE from 'three';
import type {
  ColorThemeId,
  ConnectionRule,
  ModeDefinition,
  ProjectionMode,
  RuleDefinition,
  SequenceChapter,
  VisualizationMode,
} from '../types/visualization';
import type { SieveResult } from './primes';
import { sampleThemeColor } from './themes';

export const SEQUENCE_TOTAL_DURATION = 51.0;

export const SEQUENCE_CHAPTERS: SequenceChapter[] = [
  {
    id: 0,
    title: 'I. Sieve of Eratosthenes Waves',
    caption: 'Each prime p launches bouncing semicircles of diameter p across its multiples',
    startSec: 0,
    endSec: 16,
  },
  {
    id: 1,
    title: 'II. Coiling into the Polar Spiral',
    caption: 'The vertical prime line bends continuously via (p sin(cp), p cos(cp))',
    startSec: 16,
    endSec: 28,
  },
  {
    id: 2,
    title: 'III. Dirichlet Spiral Arms (44 / 7)',
    caption: 'Zooming out reveals 20 crisp prime arms aligned with 44 / 7 ≈ 2π',
    startSec: 28,
    endSec: 38.5,
  },
  {
    id: 3,
    title: 'IV. Radial Starburst (710 / 113)',
    caption: '280 straight prime rays burst outward from the luminous core',
    startSec: 38.5,
    endSec: 44.5,
  },
  {
    id: 4,
    title: 'V. Cosmic Prime Pinwheel',
    caption: 'Beyond 100,000, the 710 / 113 overshoot curves rays into a golden vortex',
    startSec: 44.5,
    endSec: 51,
  },
];

export const MODE_DEFINITIONS: ModeDefinition[] = [
  {
    id: 'prime-connections',
    label: 'Sieve Waves',
    shortLabel: 'Sieve Waves',
    formula: 'x(θ) = (p/2)sin θ,  y(θ) = kp + (p/2)(1 − cos θ),  θ = π(t − p)/p',
    description:
      'Vertical number line where every prime p emits continuous semicircle waves hitting every multiple kp simultaneously, leaving unhit integers to ignite as primes.',
  },
  {
    id: 'number-line',
    label: 'Number Line',
    shortLabel: 'Number Line',
    formula: 'x = 0,  y(n) = L · (n / N − 0.5),  z = 0',
    description:
      'Vertical integer axis with major and minor subdivisions, highlighting primes verified by the Sieve of Eratosthenes.',
  },
  {
    id: 'spiral',
    label: 'Coiling Spiral',
    shortLabel: 'Spiral',
    formula: 'x(n) = n sin(c·n),  y(n) = n cos(c·n),  c ∈ [0, 1]',
    description:
      'Bends the straight vertical prime line continuously into an Archimedean polar spiral traced by a delicate continuous thread.',
  },
  {
    id: 'radial',
    label: 'Polar Starburst',
    shortLabel: 'Radial',
    formula: 'r(p) = p,  θ(p) = p rad  (20 arms → 280 rays → golden vortex)',
    description:
      'Full-scale Dirichlet polar prime plot up to N = 350,000. Rational approximations of 2π (44/7 and 710/113) self-organize primes into spiral arms, straight rays, and a cosmic pinwheel.',
  },
  {
    id: 'galaxy',
    label: '3D Galaxy',
    shortLabel: '3D Galaxy',
    formula: 'θ = p rad,  φ = φ_golden(p),  r = R(0.12 + 0.88(p/N)^0.62)',
    description:
      'Lifts the polar prime universe into a multi-shell 3D spherical starburst with curved harmonic filaments weaving through the glowing core.',
  },
  {
    id: 'combined',
    label: 'Combined 3D',
    shortLabel: 'Combined',
    formula: 'Vertical prime spine + 3D fanned Sieve waves + helical prime shell',
    description:
      'Unifies the vertical number line, 3D fanned prime arcs, and surrounding polar spiral geometry into one continuous 3D sculpture.',
  },
];

export const RULE_DEFINITIONS: RuleDefinition[] = [
  {
    id: 'sieve',
    label: 'Sieve Multiples (Video)',
    formula: 'p → 2p → 3p → … → kp  (semicircle diameter p)',
    description:
      'Exact Sieve of Eratosthenes wave from the reference video: every prime p bounces along semicircles of diameter p hitting all of its composite multiples.',
  },
  {
    id: 'consecutive',
    label: 'Consecutive Prime Gaps',
    formula: 'pₖ → pₖ₊ₘ  for m ∈ {1 … d}',
    description:
      'Connects each prime pₖ to its next d successive primes with smooth 3D Bézier arches whose curvature scales with the prime gap.',
  },
  {
    id: 'constellations',
    label: 'Prime Constellations',
    formula: '(p, p + 2m)  where both are prime,  m ∈ {1 … d}',
    description:
      'Links prime pairs separated by fixed even gaps: Twin (+2), Cousin (+4), Sexy (+6), and higher constellations.',
  },
  {
    id: 'modular',
    label: 'Modular Congruence',
    formula: 'pᵢ → pⱼ  consecutive with pᵢ ≡ pⱼ (mod M)',
    description:
      'Connects consecutive primes sharing the same residue class modulo M, illustrating Dirichlet progressions.',
  },
  {
    id: 'harmonic',
    label: 'Fibonacci Index Jumps',
    formula: 'pₖ → pₖ₊Fₘ  for Fibonacci offsets Fₘ',
    description:
      'Links primes across Fibonacci index offsets (1, 2, 3, 5, 8, 13…), weaving intricate multi-scale interference caustics.',
  },
  {
    id: 'mirror',
    label: 'Goldbach & Radial Symmetry',
    formula: 'pₖ → p_{π(N)−k}  &  O → pₖ',
    description:
      'Pairs primes symmetrically across the interval midpoint alongside radial filaments from the origin.',
  },
];

export interface MappingParams {
  maxN: number;
  mode: VisualizationMode;
  projection: ProjectionMode;
  spiralRadius: number;
  curveHeight: number;
}

const GOLDEN_RATIO = 1.618033988749895;
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

/**
 * Deterministic mathematical coordinate mapping for interactive 3D modes.
 */
export function mapIntegerTo3D(
  n: number,
  params: MappingParams,
  out: THREE.Vector3
): THREE.Vector3 {
  const { maxN, mode, projection, spiralRadius, curveHeight } = params;
  const is2D = projection === '2d';
  const t = maxN > 1 ? n / maxN : 0;
  const lineSpan = spiralRadius * 2.15;

  switch (mode) {
    case 'number-line':
    case 'prime-connections': {
      // Vertical number line matching the video (bottom = 0, top = maxN)
      const y = (t - 0.5) * lineSpan;
      out.set(0, y, 0);
      return out;
    }

    case 'spiral': {
      const r = spiralRadius * t;
      const theta = n;
      const x = r * Math.sin(theta);
      const y = r * Math.cos(theta);
      if (is2D) {
        out.set(x, y, 0);
      } else {
        const z = (t - 0.4) * spiralRadius * 0.42 * Math.min(1.6, curveHeight);
        out.set(x, y, z);
      }
      return out;
    }

    case 'radial': {
      // Exact Dirichlet polar prime coordinate (r = p, θ = p rad), scaled linearly to spiralRadius
      const r = spiralRadius * t;
      const theta = n;
      const x = r * Math.sin(theta);
      const y = r * Math.cos(theta);
      if (is2D) {
        out.set(x, y, 0);
      } else {
        const dish = Math.cos(t * Math.PI * 0.55) * 1.8 * curveHeight;
        const layer = ((n % 6) - 2.5) * 0.16 * curveHeight;
        out.set(x, y, dish + layer);
      }
      return out;
    }

    case 'galaxy': {
      const r = spiralRadius * (0.12 + 0.88 * Math.pow(t, 0.62));
      const theta = n;
      if (is2D) {
        out.set(r * Math.sin(theta), r * Math.cos(theta), 0);
      } else {
        const frac = (n * GOLDEN_RATIO) % 1;
        const signed = frac * 2 - 1;
        const envelope = 0.28 + 0.72 * Math.sin(t * Math.PI);
        const lat = Math.asin(THREE.MathUtils.clamp(signed * 0.82 * envelope, -0.94, 0.94));
        const cosLat = Math.cos(lat);
        out.set(
          r * cosLat * Math.sin(theta),
          r * cosLat * Math.cos(theta),
          r * Math.sin(lat) * (0.52 + 0.28 * Math.min(2.0, curveHeight))
        );
      }
      return out;
    }

    case 'combined': {
      const y = (t - 0.5) * lineSpan;
      const rEnv = spiralRadius * 0.4 * Math.sqrt(t);
      const theta = n;
      if (is2D) {
        out.set(rEnv * Math.sin(theta), y, 0);
      } else {
        out.set(rEnv * Math.sin(theta), y, rEnv * Math.cos(theta));
      }
      return out;
    }
  }
}

export interface PrimePointCloudData {
  count: number;
  primeValues: Int32Array;
  positions: Float32Array;
  colors: Float32Array;
  sizes: Float32Array;
  reveals: Float32Array;
}

/**
 * Generates GPU buffer attributes for displayed primes in interactive modes.
 */
export function buildPrimePointData(
  sieve: SieveResult,
  maxPrimesDisplayed: number,
  mapping: MappingParams,
  themeId: ColorThemeId
): PrimePointCloudData {
  const totalPrimes = sieve.primes.length;
  const count =
    maxPrimesDisplayed > 0 ? Math.min(totalPrimes, maxPrimesDisplayed) : totalPrimes;

  const primeValues = new Int32Array(count);
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const reveals = new Float32Array(count);

  const vec = new THREE.Vector3();
  const color = new THREE.Color();
  const maxN = Math.max(1, sieve.maxN);

  for (let i = 0; i < count; i++) {
    const p = sieve.primes[i];
    primeValues[i] = p;
    mapIntegerTo3D(p, mapping, vec);

    const i3 = i * 3;
    positions[i3] = vec.x;
    positions[i3 + 1] = vec.y;
    positions[i3 + 2] = vec.z;

    const radialT = Math.pow(p / maxN, 0.55);
    sampleThemeColor(themeId, radialT, color);

    colors[i3] = color.r;
    colors[i3 + 1] = color.g;
    colors[i3 + 2] = color.b;

    const earlyBoost = i < 20 ? 1.3 - i * 0.014 : 1.0;
    sizes[i] = earlyBoost;

    // Reveal directly proportional to p / maxN so primes appear in exact numerical order
    reveals[i] = p / maxN;
  }

  return { count, primeValues, positions, colors, sizes, reveals };
}

/**
 * Generates GPU attributes for subtle composite integer markers.
 */
export function buildCompositePointData(
  sieve: SieveResult,
  mapping: MappingParams,
  maxCompositesBudget: number
): { positions: Float32Array; reveals: Float32Array; count: number } {
  const maxN = sieve.maxN;
  const stride = Math.max(1, Math.ceil(maxN / maxCompositesBudget));
  const tempPos: number[] = [];
  const tempRev: number[] = [];
  const vec = new THREE.Vector3();

  for (let n = 1; n <= maxN; n += stride) {
    if (sieve.isPrime[n] === 1) continue;
    mapIntegerTo3D(n, mapping, vec);
    tempPos.push(vec.x, vec.y, vec.z);
    tempRev.push(n / Math.max(1, maxN));
  }

  return {
    positions: new Float32Array(tempPos),
    reveals: new Float32Array(tempRev),
    count: tempRev.length,
  };
}

export interface SieveWaveBuildResult {
  geometry: THREE.BufferGeometry;
  curveCount: number;
  activePrimes: Int32Array;
  primeAzimuths: Float32Array;
  maxWaveN: number;
  yOffset: number;
  unitScale: number;
}

/**
 * Builds the exact Sieve of Eratosthenes semicircle wave geometry from the reference video:
 * Every prime p emits continuous bouncing semicircles of diameter p: p -> 2p -> 3p -> ... -> kp.
 * Each vertex carries exact mathematical arrival time t_v = k*p + (p/π)*θ so all waves advance
 * in exact harmonic lockstep and strike composite multiples simultaneously!
 */
export function buildSieveWaveRibbons(
  sieve: SieveResult,
  maxWaveN: number,
  unitScale: number,
  yOffset: number,
  fanSpreadRad: number,
  themeId: ColorThemeId,
  segmentsPerHop: number,
  maxHopsBudget: number,
  density: number
): SieveWaveBuildResult {
  const effectiveMaxN = Math.max(10, Math.min(sieve.maxN, maxWaveN));

  // Collect primes <= effectiveMaxN
  const primesList: number[] = [];
  for (let i = 0; i < sieve.primes.length; i++) {
    const p = sieve.primes[i];
    if (p > effectiveMaxN) break;
    primesList.push(p);
  }

  // Count how many hops each prime produces up to effectiveMaxN, respecting budget & density
  const hopCap = Math.max(24, Math.floor(maxHopsBudget * THREE.MathUtils.clamp(density, 0.08, 1.0)));
  interface HopSpec {
    prime: number;
    primeIdx: number;
    k: number; // hop starts at k*p and ends at (k+1)*p
    azimuth: number;
  }

  const hops: HopSpec[] = [];
  const activePrimesArr = new Int32Array(primesList.length);
  const primeAzimuths = new Float32Array(primesList.length);

  for (let i = 0; i < primesList.length; i++) {
    const p = primesList[i];
    activePrimesArr[i] = p;
    // Deterministic 3D fan azimuth: 0 in pure video plane, symmetric gentle 3D wedge when fanSpreadRad > 0
    const fanSign = i % 2 === 0 ? 1 : -1;
    const fanFrac = ((i * GOLDEN_RATIO) % 1) * 0.85 + 0.15;
    primeAzimuths[i] = fanSpreadRad > 0.001 ? fanSign * fanFrac * fanSpreadRad : 0;
  }

  // Prioritize early hops across all primes so even when budget caps, every prime emits its signature arcs
  for (let k = 1; hops.length < hopCap; k++) {
    let addedInRound = 0;
    for (let i = 0; i < primesList.length; i++) {
      const p = primesList[i];
      if (k * p >= effectiveMaxN) break;
      hops.push({
        prime: p,
        primeIdx: i,
        k,
        azimuth: primeAzimuths[i],
      });
      addedInRound++;
      if (hops.length >= hopCap) break;
    }
    if (addedInRound === 0) break;
  }

  const hopCount = hops.length;
  if (hopCount === 0) {
    return {
      geometry: new THREE.BufferGeometry(),
      curveCount: 0,
      activePrimes: activePrimesArr,
      primeAzimuths,
      maxWaveN: effectiveMaxN,
      yOffset,
      unitScale,
    };
  }

  const segs = Math.max(14, Math.min(36, segmentsPerHop));
  const vertsPerHop = (segs + 1) * 2;
  const indicesPerHop = segs * 6;
  const totalVerts = hopCount * vertsPerHop;
  const totalIndices = hopCount * indicesPerHop;

  const positions = new Float32Array(totalVerts * 3);
  const tangents = new Float32Array(totalVerts * 3);
  const colors = new Float32Array(totalVerts * 3);
  const sides = new Float32Array(totalVerts);
  const arrivalTimes = new Float32Array(totalVerts);
  const primeVals = new Float32Array(totalVerts);
  const indices =
    totalVerts > 65535 ? new Uint32Array(totalIndices) : new Uint16Array(totalIndices);

  const col = new THREE.Color();
  let vCursor = 0;
  let iCursor = 0;

  for (let h = 0; h < hopCount; h++) {
    const { prime: p, k, azimuth } = hops[h];
    const cosA = Math.cos(azimuth);
    const sinA = Math.sin(azimuth);
    const radiusUnits = p * 0.5;
    const radiusWorld = radiusUnits * unitScale;
    const baseY = k * p;

    // Color progresses smoothly by prime magnitude (blue -> lavender -> pink -> champagne gold)
    const colorT = Math.pow(p / Math.max(12, effectiveMaxN), 0.58);
    sampleThemeColor(themeId, colorT, col);

    const baseVertex = vCursor;

    for (let s = 0; s <= segs; s++) {
      const frac = s / segs;
      const theta = frac * Math.PI;
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);

      const radialOut = radiusWorld * sinT;
      const px = radialOut * cosA;
      const py = (baseY + radiusUnits * (1 - cosT)) * unitScale + yOffset;
      const pz = radialOut * sinA;

      // Exact unit tangent of semicircle: d/dθ [R sinθ cosα, R(1 - cosθ), R sinθ sinα]
      const tx = cosT * cosA;
      const ty = sinT;
      const tz = cosT * sinA;

      // Exact arrival time along the harmonic wave: t = k*p + p*(θ/π)
      const arrival = baseY + p * frac;

      for (let sideIdx = 0; sideIdx < 2; sideIdx++) {
        const side = sideIdx === 0 ? -1 : 1;
        const v3 = vCursor * 3;
        positions[v3] = px;
        positions[v3 + 1] = py;
        positions[v3 + 2] = pz;

        tangents[v3] = tx;
        tangents[v3 + 1] = ty;
        tangents[v3 + 2] = tz;

        colors[v3] = col.r;
        colors[v3 + 1] = col.g;
        colors[v3 + 2] = col.b;

        sides[vCursor] = side;
        arrivalTimes[vCursor] = arrival;
        primeVals[vCursor] = p;
        vCursor++;
      }
    }

    for (let s = 0; s < segs; s++) {
      const row0 = baseVertex + s * 2;
      const row1 = row0 + 2;
      indices[iCursor++] = row0;
      indices[iCursor++] = row0 + 1;
      indices[iCursor++] = row1;

      indices[iCursor++] = row0 + 1;
      indices[iCursor++] = row1 + 1;
      indices[iCursor++] = row1;
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aTangent', new THREE.BufferAttribute(tangents, 3));
  geometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute('aSide', new THREE.BufferAttribute(sides, 1));
  geometry.setAttribute('aArrivalTime', new THREE.BufferAttribute(arrivalTimes, 1));
  geometry.setAttribute('aPrimeVal', new THREE.BufferAttribute(primeVals, 1));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.computeBoundingSphere();

  return {
    geometry,
    curveCount: hopCount,
    activePrimes: activePrimesArr,
    primeAzimuths,
    maxWaveN: effectiveMaxN,
    yOffset,
    unitScale,
  };
}

interface PrimeConnectionPair {
  idxA: number;
  idxB: number;
  weight: number;
}

function generateConnectionPairs(
  sieve: SieveResult,
  primeValues: Int32Array,
  rule: ConnectionRule,
  distance: number,
  density: number,
  maxCurveBudget: number
): PrimeConnectionPair[] {
  const count = primeValues.length;
  if (count < 2) return [];

  const targetMax = Math.max(12, Math.floor(maxCurveBudget * THREE.MathUtils.clamp(density, 0.05, 1)));
  const rawPairs: PrimeConnectionPair[] = [];

  const valToIdx = new Int32Array(sieve.maxN + 1).fill(-1);
  for (let i = 0; i < count; i++) {
    valToIdx[primeValues[i]] = i;
  }

  if (rule === 'consecutive' || rule === 'sieve') {
    const steps = Math.max(1, Math.min(8, Math.round(distance)));
    for (let s = 1; s <= steps; s++) {
      for (let i = 0; i + s < count; i++) {
        rawPairs.push({ idxA: i, idxB: i + s, weight: (s - 1) / Math.max(1, steps) });
      }
    }
  } else if (rule === 'constellations') {
    const maxGap = Math.max(2, Math.round(distance) * 2);
    for (let gap = 2; gap <= maxGap; gap += 2) {
      for (let i = 0; i < count; i++) {
        const q = primeValues[i] + gap;
        if (q <= sieve.maxN) {
          const j = valToIdx[q];
          if (j !== -1) {
            rawPairs.push({ idxA: i, idxB: j, weight: (gap - 2) / Math.max(2, maxGap) });
          }
        }
      }
    }
  } else if (rule === 'modular') {
    const moduli = [6, 10, 12, 18, 24, 30];
    const modIdx = Math.min(moduli.length - 1, Math.max(0, Math.floor((distance - 1) / 2)));
    const M = moduli[modIdx];
    const lastByResidue = new Map<number, number>();
    for (let i = 0; i < count; i++) {
      const rem = primeValues[i] % M;
      const prev = lastByResidue.get(rem);
      if (prev !== undefined) {
        rawPairs.push({ idxA: prev, idxB: i, weight: rem / M });
      }
      lastByResidue.set(rem, i);
    }
  } else if (rule === 'harmonic') {
    const fibSteps = [1, 2, 3, 5, 8, 13, 21, 34, 55, 89, 144, 233];
    const numSteps = Math.max(1, Math.min(fibSteps.length, Math.round(distance)));
    for (let sIdx = 0; sIdx < numSteps; sIdx++) {
      const step = fibSteps[sIdx];
      if (step >= count) break;
      for (let i = 0; i + step < count; i++) {
        rawPairs.push({ idxA: i, idxB: i + step, weight: sIdx / Math.max(1, numSteps - 1) });
      }
    }
  } else if (rule === 'mirror') {
    const step = Math.max(1, Math.floor(count / Math.max(1, targetMax * 0.6)));
    const half = Math.floor(count / 2);
    for (let i = 0; i < half; i += step) {
      const mirrorIdx = count - 1 - i;
      if (mirrorIdx > i) {
        rawPairs.push({ idxA: i, idxB: mirrorIdx, weight: i / Math.max(1, half) });
      }
    }
    const rayStep = Math.max(1, Math.floor(count / Math.max(1, targetMax * 0.4)));
    for (let i = 0; i < count; i += rayStep) {
      rawPairs.push({ idxA: -1, idxB: i, weight: i / Math.max(1, count - 1) });
    }
  }

  if (rawPairs.length <= targetMax) return rawPairs;

  const sampled: PrimeConnectionPair[] = [];
  const stride = rawPairs.length / targetMax;
  for (let k = 0; k < targetMax; k++) {
    sampled.push(rawPairs[Math.floor(k * stride)]);
  }
  return sampled;
}

export interface CurveRibbonBuildResult {
  geometry: THREE.BufferGeometry;
  curveCount: number;
}

/**
 * Builds GPU BufferGeometry of smooth 3D Bézier prime connection ribbons for non-sieve rules
 * and 3D Galaxy / Spiral / Radial modes.
 */
export function buildPrimeCurveRibbons(
  sieve: SieveResult,
  primeData: PrimePointCloudData,
  mapping: MappingParams,
  rule: ConnectionRule,
  distance: number,
  density: number,
  themeId: ColorThemeId,
  segmentsPerCurve: number,
  maxCurveBudget: number
): CurveRibbonBuildResult {
  const pairs = generateConnectionPairs(
    sieve,
    primeData.primeValues,
    rule,
    distance,
    density,
    maxCurveBudget
  );

  const curveCount = pairs.length;
  if (curveCount === 0) {
    return { geometry: new THREE.BufferGeometry(), curveCount: 0 };
  }

  const segs = Math.max(10, Math.min(32, segmentsPerCurve));
  const vertsPerCurve = (segs + 1) * 2;
  const indicesPerCurve = segs * 6;
  const totalVerts = curveCount * vertsPerCurve;
  const totalIndices = curveCount * indicesPerCurve;

  const positions = new Float32Array(totalVerts * 3);
  const tangents = new Float32Array(totalVerts * 3);
  const colors = new Float32Array(totalVerts * 3);
  const sides = new Float32Array(totalVerts);
  const curveTs = new Float32Array(totalVerts);
  const reveals = new Float32Array(totalVerts * 2);
  const indices =
    totalVerts > 65535 ? new Uint32Array(totalIndices) : new Uint16Array(totalIndices);

  const p0 = new THREE.Vector3();
  const p2 = new THREE.Vector3();
  const ctrl = new THREE.Vector3();
  const mid = new THREE.Vector3();
  const dir = new THREE.Vector3();
  const up = new THREE.Vector3();
  const samplePts: THREE.Vector3[] = Array.from({ length: segs + 1 }, () => new THREE.Vector3());
  const tan = new THREE.Vector3();
  const colA = new THREE.Color();
  const colB = new THREE.Color();
  const colMix = new THREE.Color();

  const is2D = mapping.projection === '2d';
  const heightScale = mapping.curveHeight;
  const radiusScale = mapping.spiralRadius;
  const primePos = primeData.positions;
  const primeRev = primeData.reveals;

  let vCursor = 0;
  let iCursor = 0;

  for (let c = 0; c < curveCount; c++) {
    const pair = pairs[c];
    if (pair.idxA === -1) {
      p0.set(0, 0, 0);
    } else {
      const a3 = pair.idxA * 3;
      p0.set(primePos[a3], primePos[a3 + 1], primePos[a3 + 2]);
    }
    const b3 = pair.idxB * 3;
    p2.set(primePos[b3], primePos[b3 + 1], primePos[b3 + 2]);

    mid.addVectors(p0, p2).multiplyScalar(0.5);
    const chord = p0.distanceTo(p2);

    if (mapping.mode === 'number-line' || mapping.mode === 'prime-connections') {
      const archR = Math.min(radiusScale * 0.92, Math.max(0.7, chord * 0.48 * Math.max(0.35, heightScale)));
      if (is2D) {
        ctrl.set(archR, mid.y, 0);
      } else {
        const fanAngle = (((c * GOLDEN_RATIO) % 1) - 0.5) * Math.PI * 0.65 * Math.min(1.5, heightScale);
        ctrl.set(Math.cos(fanAngle) * archR, mid.y, Math.sin(fanAngle) * archR);
      }
    } else if (mapping.mode === 'spiral' || mapping.mode === 'radial') {
      if (is2D) {
        dir.subVectors(p2, p0);
        up.set(-dir.y, dir.x, 0).normalize();
        const sign = c % 2 === 0 ? 1 : -1;
        ctrl.copy(mid).addScaledVector(up, chord * 0.22 * heightScale * sign);
      } else {
        const lift = Math.min(radiusScale * 0.65, chord * 0.3 * heightScale);
        ctrl.copy(mid);
        ctrl.z += lift * (pair.weight > 0.5 ? 0.85 : -0.45);
      }
    } else if (mapping.mode === 'galaxy') {
      const radialLen = mid.length();
      if (radialLen > 0.001) up.copy(mid).divideScalar(radialLen);
      else up.set(0, 0, 1);
      if (is2D) {
        up.z = 0;
        if (up.lengthSq() < 0.0001) up.set(1, 0, 0);
        up.normalize();
      }
      const bow = Math.min(radiusScale * 0.6, chord * 0.3 * heightScale);
      ctrl.copy(mid).addScaledVector(up, bow * (c % 3 === 0 ? -0.45 : 0.72));
    } else {
      const radialAxis = up.set(mid.x, 0, mid.z);
      if (radialAxis.lengthSq() < 0.001) {
        const ang = GOLDEN_ANGLE * (c + 1);
        radialAxis.set(Math.cos(ang), 0, Math.sin(ang));
      } else {
        radialAxis.normalize();
      }
      if (is2D) radialAxis.set(1, 0, 0);
      const bow = Math.min(radiusScale * 0.65, Math.max(1.0, chord * 0.34 * heightScale));
      ctrl.copy(mid).addScaledVector(radialAxis, bow);
    }

    for (let s = 0; s <= segs; s++) {
      const t = s / segs;
      const omt = 1 - t;
      samplePts[s].set(
        omt * omt * p0.x + 2 * omt * t * ctrl.x + t * t * p2.x,
        omt * omt * p0.y + 2 * omt * t * ctrl.y + t * t * p2.y,
        omt * omt * p0.z + 2 * omt * t * ctrl.z + t * t * p2.z
      );
    }

    const uStart = pair.idxA >= 0 ? primeRev[pair.idxA] : 0.02;
    const uEnd = primeRev[pair.idxB];
    sampleThemeColor(themeId, Math.pow(uStart, 0.55), colA);
    sampleThemeColor(themeId, Math.pow(uEnd, 0.55), colB);

    const startReveal = Math.max(uStart, uEnd) * 0.9 + 0.02;
    const endReveal = Math.min(1.0, startReveal + 0.16);

    const baseVertex = vCursor;
    for (let s = 0; s <= segs; s++) {
      const pt = samplePts[s];
      if (s === 0) tan.subVectors(samplePts[1], samplePts[0]);
      else if (s === segs) tan.subVectors(samplePts[segs], samplePts[segs - 1]);
      else tan.subVectors(samplePts[s + 1], samplePts[s - 1]);
      if (tan.lengthSq() < 1e-10) tan.set(0, 1, 0);
      else tan.normalize();

      const t = s / segs;
      colMix.copy(colA).lerp(colB, t);

      for (let sideIdx = 0; sideIdx < 2; sideIdx++) {
        const side = sideIdx === 0 ? -1 : 1;
        const v3 = vCursor * 3;
        const v2 = vCursor * 2;

        positions[v3] = pt.x;
        positions[v3 + 1] = pt.y;
        positions[v3 + 2] = pt.z;

        tangents[v3] = tan.x;
        tangents[v3 + 1] = tan.y;
        tangents[v3 + 2] = tan.z;

        colors[v3] = colMix.r;
        colors[v3 + 1] = colMix.g;
        colors[v3 + 2] = colMix.b;

        sides[vCursor] = side;
        curveTs[vCursor] = t;
        reveals[v2] = startReveal;
        reveals[v2 + 1] = endReveal;
        vCursor++;
      }
    }

    for (let s = 0; s < segs; s++) {
      const row0 = baseVertex + s * 2;
      const row1 = row0 + 2;
      indices[iCursor++] = row0;
      indices[iCursor++] = row0 + 1;
      indices[iCursor++] = row1;

      indices[iCursor++] = row0 + 1;
      indices[iCursor++] = row1 + 1;
      indices[iCursor++] = row1;
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aTangent', new THREE.BufferAttribute(tangents, 3));
  geometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute('aSide', new THREE.BufferAttribute(sides, 1));
  geometry.setAttribute('aCurveT', new THREE.BufferAttribute(curveTs, 1));
  geometry.setAttribute('aReveal', new THREE.BufferAttribute(reveals, 2));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.computeBoundingSphere();

  return { geometry, curveCount };
}

/**
 * Builds the crisp vertical graduated number-line ruler (major integer ticks + 4 minor sub-ticks)
 * directly inspired by frames 00:00-00:15 of the reference video.
 */
export function buildVerticalRulerGeometry(
  maxTicksN: number,
  unitScale: number,
  yOffset: number
): THREE.BufferGeometry {
  const verts: number[] = [];
  const topY = maxTicksN * unitScale + yOffset;
  const bottomY = yOffset;

  // Vertical hairline axis
  verts.push(0, bottomY, 0, 0, topY, 0);

  // Calibrated major + minor ticks (when maxTicksN is large, keep dense ticks on lower range + clean major ticks higher)
  const fineLimit = Math.min(maxTicksN, 120);
  const majorHalf = 0.24 * unitScale;
  const minorHalf = 0.11 * unitScale;

  for (let n = 0; n <= fineLimit; n++) {
    const y = n * unitScale + yOffset;
    verts.push(-majorHalf, y, 0, majorHalf, y, 0);

    if (n < fineLimit && n < 60) {
      for (let sub = 1; sub <= 4; sub++) {
        const sy = (n + sub * 0.2) * unitScale + yOffset;
        verts.push(-minorHalf, sy, 0, minorHalf, sy, 0);
      }
    }
  }

  if (maxTicksN > fineLimit) {
    const step = maxTicksN > 2000 ? Math.max(10, Math.round(maxTicksN / 180)) : 5;
    for (let n = fineLimit + step; n <= maxTicksN; n += step) {
      const y = n * unitScale + yOffset;
      const tickW = majorHalf * 1.15;
      verts.push(-tickW, y, 0, tickW, y, 0);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Builds mode-appropriate minimal mathematical coordinate guides.
 */
export function buildMathGuidesGeometry(
  mapping: MappingParams,
  primeData: PrimePointCloudData
): THREE.BufferGeometry {
  const verts: number[] = [];
  const { mode, projection, spiralRadius, maxN } = mapping;
  const is2D = projection === '2d';
  const span = spiralRadius * 2.15;
  const half = span * 0.5;

  const pushSeg = (x1: number, y1: number, z1: number, x2: number, y2: number, z2: number) => {
    verts.push(x1, y1, z1, x2, y2, z2);
  };

  if (mode === 'number-line' || mode === 'prime-connections' || mode === 'combined') {
    const unitScale = span / Math.max(1, maxN);
    if (maxN <= 160 && mode !== 'combined') {
      return buildVerticalRulerGeometry(maxN, unitScale, -half);
    }

    // Crisp vertical number line with calibrated ticks
    pushSeg(0, -half * 1.04, 0, 0, half * 1.04, 0);
    const tickCount = 60;
    for (let i = 0; i <= tickCount; i++) {
      const u = i / tickCount - 0.5;
      const y = u * span;
      const isMajor = i % 5 === 0;
      const tickW = isMajor ? 0.55 : 0.22;
      pushSeg(-tickW, y, 0, tickW, y, 0);
    }

    if (mode === 'combined') {
      const stemStride = Math.max(1, Math.ceil(primeData.count / 240));
      for (let i = 0; i < primeData.count; i += stemStride) {
        const i3 = i * 3;
        pushSeg(0, primeData.positions[i3 + 1], 0, primeData.positions[i3], primeData.positions[i3 + 1], primeData.positions[i3 + 2]);
      }
    }
  } else if (mode === 'galaxy') {
    const ringCount = 4;
    const circleSegs = 72;
    for (let rIdx = 1; rIdx <= ringCount; rIdx++) {
      const r = (spiralRadius * rIdx) / ringCount;
      for (let s = 0; s < circleSegs; s++) {
        const a0 = (s / circleSegs) * Math.PI * 2;
        const a1 = ((s + 1) / circleSegs) * Math.PI * 2;
        pushSeg(r * Math.cos(a0), r * Math.sin(a0), 0, r * Math.cos(a1), r * Math.sin(a1), 0);
      }
    }
    if (!is2D) {
      const r = spiralRadius;
      for (let s = 0; s < circleSegs; s++) {
        const a0 = (s / circleSegs) * Math.PI * 2;
        const a1 = ((s + 1) / circleSegs) * Math.PI * 2;
        pushSeg(r * Math.cos(a0), 0, r * Math.sin(a0) * 0.65, r * Math.cos(a1), 0, r * Math.sin(a1) * 0.65);
      }
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geometry.computeBoundingSphere();
  return geometry;
}
