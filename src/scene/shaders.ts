/**
 * Custom GLSL shaders for:
 * 1. Vertical Sieve of Eratosthenes semicircle waves (exact harmonic arrival-time clipping & fading plume)
 * 2. Live sparkling tip dots riding the front of every prime semicircle wave
 * 3. GPU Coiling Polar Spiral / Dirichlet Starburst prime points (smoothly bends vertical line -> polar spiral -> 350k cosmic pinwheel)
 * 4. Continuous thin Archimedean spiral guide thread synced with uCoil
 * 5. Standard interactive 3D prime stars, composite markers, Bézier ribbons, and ambient dust
 */

export const SIEVE_WAVE_VERTEX_SHADER = /* glsl */ `
  attribute vec3 aTangent;
  attribute vec3 aColor;
  attribute float aSide;
  attribute float aArrivalTime;
  attribute float aPrimeVal;

  uniform vec2 uResolution;
  uniform float uLineThickness;
  uniform float uPixelRatio;

  varying vec3 vColor;
  varying float vAcross;
  varying float vArrivalTime;
  varying float vPrimeVal;

  void main() {
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vec4 clipPos = projectionMatrix * mvPos;

    vec4 mvNext = modelViewMatrix * vec4(position + aTangent * 0.15, 1.0);
    vec4 clipNext = projectionMatrix * mvNext;

    float w0 = abs(clipPos.w) < 0.0001 ? 0.0001 : clipPos.w;
    float w1 = abs(clipNext.w) < 0.0001 ? 0.0001 : clipNext.w;

    vec2 screenPos = (clipPos.xy / w0) * uResolution * 0.5;
    vec2 screenNext = (clipNext.xy / w1) * uResolution * 0.5;

    vec2 screenDir = screenNext - screenPos;
    float dirLen = length(screenDir);
    vec2 perp = dirLen > 0.0001 ? vec2(-screenDir.y, screenDir.x) / dirLen : vec2(0.0, 1.0);

    float halfWidthPx = max(0.8, uLineThickness * uPixelRatio * 0.85);
    vec2 offsetNdc = (perp * aSide * halfWidthPx) / (uResolution * 0.5);
    clipPos.xy += offsetNdc * clipPos.w;

    vColor = aColor;
    vAcross = aSide;
    vArrivalTime = aArrivalTime;
    vPrimeVal = aPrimeVal;

    gl_Position = clipPos;
  }
`;

export const SIEVE_WAVE_FRAGMENT_SHADER = /* glsl */ `
  uniform float uWaveTime;
  uniform float uFadeSpan;
  uniform float uOpacity;

  varying vec3 vColor;
  varying float vAcross;
  varying float vArrivalTime;
  varying float vPrimeVal;

  void main() {
    float age = uWaveTime - vArrivalTime;
    if (age < 0.0) discard;

    // Graceful downward fade behind the rising wavefront matching frames 00:06-00:15
    float trailFade = 1.0 - smoothstep(0.0, max(12.0, uFadeSpan), age);
    if (trailFade <= 0.004) discard;

    float core = exp(-vAcross * vAcross * 4.2);

    // Subtle luminous boost right behind the advancing white tip
    float headBoost = exp(-age * age * 1.4) * 0.75;
    vec3 col = mix(vColor, vec3(1.0, 0.99, 0.96), clamp(headBoost * 0.75 + core * 0.14, 0.0, 1.0));

    float alpha = core * (0.28 + 0.72 * pow(trailFade, 1.15) + headBoost * 0.4) * uOpacity;
    gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.95));
  }
`;

export const SIEVE_TIPS_VERTEX_SHADER = /* glsl */ `
  attribute float aActive;

  uniform float uPixelRatio;
  uniform float uPointSize;
  uniform float uOpacity;

  varying float vAlpha;

  void main() {
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    float dist = max(1.0, -mvPos.z);

    gl_PointSize = aActive * clamp(uPointSize * uPixelRatio * 135.0 / dist, 3.0 * uPixelRatio, 10.0 * uPixelRatio);
    vAlpha = aActive * uOpacity;
    gl_Position = projectionMatrix * mvPos;
  }
`;

export const SIEVE_TIPS_FRAGMENT_SHADER = /* glsl */ `
  varying float vAlpha;

  void main() {
    if (vAlpha <= 0.01) discard;
    float d = length(gl_PointCoord - vec2(0.5)) * 2.0;
    if (d > 1.0) discard;
    float core = smoothstep(0.52, 0.0, d);
    float halo = exp(-d * d * 5.0) * 0.65;
    gl_FragColor = vec4(vec3(0.96, 0.98, 1.0), clamp((core + halo) * vAlpha, 0.0, 1.0));
  }
`;

export const SIEVE_AXIS_PRIMES_VERTEX_SHADER = /* glsl */ `
  attribute vec3 aColor;
  attribute float aPrimeVal;
  attribute float aPrimeIndex;

  uniform float uWaveTime;
  uniform float uPointSize;
  uniform float uPixelRatio;
  uniform float uSelectedIndex;
  uniform float uHoveredIndex;
  uniform float uRingStrength;
  uniform float uOpacity;

  varying vec3 vColor;
  varying float vAlpha;
  varying float vRing;
  varying float vSelected;

  void main() {
    float age = uWaveTime - aPrimeVal;
    float appeared = smoothstep(-0.08, 0.14, age);
    // Concentric discovery ring right when a prime is discovered on the axis (00:00-00:04)
    float discoveryRing = exp(-pow(max(0.0, age) * 0.45, 2.0)) * step(0.0, age) * uRingStrength;

    float isSel = 1.0 - step(0.5, abs(aPrimeIndex - uSelectedIndex));
    float isHov = 1.0 - step(0.5, abs(aPrimeIndex - uHoveredIndex));

    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    float dist = max(1.0, -mvPos.z);

    float ringExpand = 1.0 + discoveryRing * 0.95 + isSel * 0.9 + isHov * 0.4;
    float basePx = uPointSize * uPixelRatio * 210.0 / dist;
    gl_PointSize = clamp(basePx * ringExpand * appeared, 0.0, 44.0 * uPixelRatio);

    // Fresh primes ignite bright white, then gently reveal their spectrum tint
    float tintMix = smoothstep(0.5, 10.0, age);
    vColor = mix(vec3(1.0), aColor, tintMix * 0.72);
    vAlpha = appeared * uOpacity;
    vRing = max(discoveryRing, max(isSel, isHov * 0.6));
    vSelected = isSel;

    gl_Position = projectionMatrix * mvPos;
  }
`;

export const SIEVE_AXIS_PRIMES_FRAGMENT_SHADER = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  varying float vRing;
  varying float vSelected;

  void main() {
    if (vAlpha <= 0.005) discard;
    float d = length(gl_PointCoord - vec2(0.5)) * 2.0;
    if (d > 1.0) discard;

    float dotCore = smoothstep(0.42, 0.24, d);
    float softHalo = exp(-d * d * 5.2) * 0.55;
    // Crisp concentric discovery ring matching frames 00:00-00:02
    float outerRing = vRing * smoothstep(0.96, 0.86, d) * smoothstep(0.72, 0.82, d) * 0.85;

    float intensity = dotCore * 1.25 + softHalo + outerRing;
    vec3 col = mix(vColor, vec3(1.0), dotCore * 0.65 + vSelected * 0.4);
    gl_FragColor = vec4(col * intensity, clamp(intensity * vAlpha, 0.0, 1.0));
  }
`;

/**
 * GPU Polar-Coil Prime Points Shader (Acts II & III: 00:16 - 00:51 AND Spiral / Radial modes).
 * Transforms vertical prime line (uCoil=0) smoothly into exact Dirichlet polar spiral (uCoil=1)
 * across up to 350,000 integers at 60 FPS!
 */
export const POLAR_COIL_POINTS_VERTEX_SHADER = /* glsl */ `
  attribute float aPrimeVal;
  attribute vec3 aColor;
  attribute float aPrimeIndex;

  uniform float uCoil;
  uniform float uScale;
  uniform float uMaxVisibleN;
  uniform float uElevation3D;
  uniform float uPointSize;
  uniform float uPixelRatio;
  uniform float uOpacity;
  uniform float uSelectedIndex;
  uniform float uHoveredIndex;
  uniform vec3 uCoreColor;
  uniform vec3 uMidColor;
  uniform vec3 uOuterColor;

  varying vec3 vColor;
  varying float vAlpha;
  varying float vSelected;

  void main() {
    if (aPrimeVal > uMaxVisibleN) {
      gl_PointSize = 0.0;
      vAlpha = 0.0;
      vColor = vec3(0.0);
      vSelected = 0.0;
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      return;
    }

    float s = aPrimeVal;
    float angle = uCoil * s;

    // Exact bending equation: at uCoil=0 -> (0, s, 0) vertical line; at uCoil=1 -> (s sin s, s cos s, z)
    float rScaled = s * uScale;
    float z3d = uElevation3D * (cos(min(rScaled * 0.09, 2.2)) * 2.2 + (mod(s, 6.0) - 2.5) * 0.12);
    vec3 pos = vec3(rScaled * sin(angle), rScaled * cos(angle), z3d);

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    float dist = max(1.0, -mvPos.z);

    float isSel = 1.0 - step(0.5, abs(aPrimeIndex - uSelectedIndex));
    float isHov = 1.0 - step(0.5, abs(aPrimeIndex - uHoveredIndex));

    // Dynamic point sizing: larger glowing pearls when zoomed in (Act II), fine luminous stars at 350k zoom (Act III)
    float zoomFactor = clamp(uScale * 2.2, 0.0, 1.0);
    float baseSizePx = mix(2.15, 7.2, pow(zoomFactor, 0.55));
    float perspScale = clamp(48.0 / dist, 0.55, 2.6);
    float boost = 1.0 + isSel * 1.6 + isHov * 0.7;

    gl_PointSize = clamp(baseSizePx * uPointSize * uPixelRatio * perspScale * boost, 1.2 * uPixelRatio, 38.0 * uPixelRatio);

    // Radial screen-space color grading matching frames 00:39-00:51:
    // blazing ice-cyan/white core -> soft lavender/rose inner halo -> warm champagne gold outer pinwheel!
    float radialNorm = clamp(rScaled / 24.0, 0.0, 1.0);
    vec3 starburstCol = mix(uCoreColor, uMidColor, smoothstep(0.0, 0.24, radialNorm));
    starburstCol = mix(starburstCol, uOuterColor, smoothstep(0.18, 0.72, radialNorm));

    // Blend smoothly from individual prime spectrum (Act II) to radial cosmic grading (Act III)
    float cosmicMix = smoothstep(0.16, 0.012, uScale);
    vColor = mix(aColor, starburstCol, cosmicMix);
    if (isSel > 0.5) vColor = vec3(1.0);

    // Keep core dazzling without harsh over-clipping
    float edgeFade = 1.0 - smoothstep(uMaxVisibleN * 0.94, uMaxVisibleN, aPrimeVal);
    float densityAtten = mix(1.0, 0.68 + 0.32 * smoothstep(0.0, 0.35, radialNorm), cosmicMix);
    vAlpha = uOpacity * edgeFade * densityAtten;
    vSelected = max(isSel, isHov * 0.6);

    gl_Position = projectionMatrix * mvPos;
  }
`;

export const POLAR_COIL_POINTS_FRAGMENT_SHADER = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  varying float vSelected;

  void main() {
    if (vAlpha <= 0.004) discard;
    float d = length(gl_PointCoord - vec2(0.5)) * 2.0;
    if (d > 1.0) discard;

    float core = smoothstep(0.55, 0.0, d);
    float halo = exp(-d * d * 4.8) * 0.62;
    float ring = vSelected * smoothstep(0.96, 0.80, d) * smoothstep(0.64, 0.76, d) * 1.4;

    float intensity = core * 1.15 + halo + ring;
    vec3 col = mix(vColor, vec3(1.0), core * 0.52 + ring * 0.5);
    gl_FragColor = vec4(col * intensity, clamp(intensity * vAlpha, 0.0, 1.0));
  }
`;

/**
 * Continuous hairline Archimedean spiral guide thread synced with uCoil (00:17 - 00:28).
 */
export const COIL_TRACK_VERTEX_SHADER = /* glsl */ `
  attribute float aS;

  uniform float uCoil;
  uniform float uScale;
  uniform float uElevation3D;

  varying float vFade;

  void main() {
    float s = aS;
    float angle = uCoil * s;
    float rScaled = s * uScale;
    float z3d = uElevation3D * cos(min(rScaled * 0.09, 2.2)) * 2.2;
    vec3 pos = vec3(rScaled * sin(angle), rScaled * cos(angle), z3d);

    vFade = 1.0 - smoothstep(26.0, 46.0, rScaled);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

export const COIL_TRACK_FRAGMENT_SHADER = /* glsl */ `
  uniform float uOpacity;
  uniform vec3 uColor;
  varying float vFade;

  void main() {
    float a = uOpacity * vFade;
    if (a <= 0.004) discard;
    gl_FragColor = vec4(uColor, a);
  }
`;

export const PRIME_POINTS_VERTEX_SHADER = /* glsl */ `
  attribute vec3 aPrevPosition;
  attribute vec3 aColor;
  attribute float aSize;
  attribute float aReveal;
  attribute float aPrimeIndex;

  uniform float uMorph;
  uniform float uProgress;
  uniform float uPointSize;
  uniform float uPixelRatio;
  uniform float uTime;
  uniform float uSelectedIndex;
  uniform float uHoveredIndex;

  varying vec3 vColor;
  varying float vAlpha;
  varying float vSelected;
  varying float vSpark;

  void main() {
    vec3 morphed = mix(aPrevPosition, position, uMorph);

    float revealDelta = uProgress - aReveal;
    float appeared = smoothstep(0.0, 0.035, revealDelta);
    float ignition = exp(-pow((revealDelta - 0.015) * 30.0, 2.0)) * step(0.0, revealDelta) * step(uProgress, 0.995);

    float isSel = 1.0 - step(0.5, abs(aPrimeIndex - uSelectedIndex));
    float isHov = 1.0 - step(0.5, abs(aPrimeIndex - uHoveredIndex));

    vec4 mvPosition = modelViewMatrix * vec4(morphed, 1.0);
    float dist = max(1.0, -mvPosition.z);

    float breathe = 1.0 + 0.04 * sin(uTime * 1.5 + aPrimeIndex * 0.37);
    float boost = 1.0 + isSel * 1.45 + isHov * 0.65 + ignition * 0.85;
    float basePx = aSize * uPointSize * uPixelRatio * 215.0 / dist;
    gl_PointSize = clamp(basePx * boost * breathe * appeared, 0.0, 56.0 * uPixelRatio);

    vColor = mix(aColor, vec3(1.0, 0.98, 0.94), clamp(ignition * 0.7 + isSel * 0.5, 0.0, 1.0));
    vAlpha = appeared;
    vSelected = max(isSel, isHov * 0.6);
    vSpark = ignition;

    gl_Position = projectionMatrix * mvPosition;
  }
`;

export const PRIME_POINTS_FRAGMENT_SHADER = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  varying float vSelected;
  varying float vSpark;

  void main() {
    if (vAlpha <= 0.005) discard;

    vec2 uv = gl_PointCoord - vec2(0.5);
    float d = length(uv) * 2.0;
    if (d > 1.0) discard;

    float core = smoothstep(0.42, 0.0, d);
    float halo = exp(-d * d * 4.5) * 0.72;
    float ring = vSelected * smoothstep(0.95, 0.78, d) * smoothstep(0.62, 0.76, d) * 1.4;

    float intensity = core * 1.3 + halo + ring + vSpark * halo * 0.8;
    vec3 col = mix(vColor, vec3(1.0), core * 0.62 + ring * 0.5);

    gl_FragColor = vec4(col * intensity, clamp(intensity * vAlpha, 0.0, 1.0));
  }
`;

export const COMPOSITE_POINTS_VERTEX_SHADER = /* glsl */ `
  attribute float aReveal;

  uniform float uProgress;
  uniform float uPointSize;
  uniform float uPixelRatio;

  varying float vAlpha;

  void main() {
    float appeared = smoothstep(0.0, 0.04, uProgress - aReveal);
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    float dist = max(1.0, -mvPosition.z);

    gl_PointSize = clamp((uPointSize * uPixelRatio * 62.0) / dist * appeared, 0.0, 10.0 * uPixelRatio);
    vAlpha = appeared * 0.34;

    gl_Position = projectionMatrix * mvPosition;
  }
`;

export const COMPOSITE_POINTS_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uColor;
  varying float vAlpha;

  void main() {
    if (vAlpha <= 0.005) discard;
    float d = length(gl_PointCoord - vec2(0.5)) * 2.0;
    if (d > 1.0) discard;
    float soft = smoothstep(1.0, 0.15, d);
    gl_FragColor = vec4(uColor, soft * vAlpha);
  }
`;

export const CURVE_RIBBON_VERTEX_SHADER = /* glsl */ `
  attribute vec3 aTangent;
  attribute vec3 aColor;
  attribute float aSide;
  attribute float aCurveT;
  attribute vec2 aReveal;

  uniform vec2 uResolution;
  uniform float uLineThickness;
  uniform float uPixelRatio;

  varying vec3 vColor;
  varying float vAcross;
  varying float vCurveT;
  varying vec2 vReveal;
  varying float vDepth;

  void main() {
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vec4 clipPos = projectionMatrix * mvPos;

    vec4 mvNext = modelViewMatrix * vec4(position + aTangent * 0.25, 1.0);
    vec4 clipNext = projectionMatrix * mvNext;

    float w0 = abs(clipPos.w) < 0.0001 ? 0.0001 : clipPos.w;
    float w1 = abs(clipNext.w) < 0.0001 ? 0.0001 : clipNext.w;

    vec2 screenPos = (clipPos.xy / w0) * uResolution * 0.5;
    vec2 screenNext = (clipNext.xy / w1) * uResolution * 0.5;

    vec2 screenDir = screenNext - screenPos;
    float dirLen = length(screenDir);
    vec2 perp = dirLen > 0.0001 ? vec2(-screenDir.y, screenDir.x) / dirLen : vec2(0.0, 1.0);

    float distScale = clamp(34.0 / max(8.0, -mvPos.z), 0.52, 1.35);
    float halfWidthPx = max(0.75, uLineThickness * uPixelRatio * 0.9 * distScale);

    vec2 offsetNdc = (perp * aSide * halfWidthPx) / (uResolution * 0.5);
    clipPos.xy += offsetNdc * clipPos.w;

    vColor = aColor;
    vAcross = aSide;
    vCurveT = aCurveT;
    vReveal = aReveal;
    vDepth = -mvPos.z;

    gl_Position = clipPos;
  }
`;

export const CURVE_RIBBON_FRAGMENT_SHADER = /* glsl */ `
  uniform float uProgress;
  uniform float uOpacity;
  uniform float uMorphAlpha;

  varying vec3 vColor;
  varying float vAcross;
  varying float vCurveT;
  varying vec2 vReveal;
  varying float vDepth;

  void main() {
    float span = max(0.001, vReveal.y - vReveal.x);
    float localGrow = clamp((uProgress - vReveal.x) / span, 0.0, 1.0);

    if (localGrow <= 0.001 || vCurveT > localGrow) discard;

    float acrossSq = vAcross * vAcross;
    float core = exp(-acrossSq * 3.8);
    float endFade = smoothstep(0.0, 0.06, vCurveT) * smoothstep(1.0, 0.94, vCurveT);
    float tipDist = localGrow - vCurveT;
    float tipSpark = exp(-tipDist * tipDist * 260.0) * step(localGrow, 0.992) * 1.15;
    float depthFade = clamp(1.18 - vDepth * 0.0045, 0.35, 1.0);

    float alpha = (core * (0.28 + 0.72 * endFade) + tipSpark * core) * uOpacity * uMorphAlpha * depthFade;
    if (alpha <= 0.003) discard;

    vec3 finalCol = mix(vColor, vec3(1.0, 0.98, 0.95), clamp(tipSpark * 0.75 + core * 0.16, 0.0, 1.0));
    gl_FragColor = vec4(finalCol, clamp(alpha, 0.0, 0.95));
  }
`;

export const AMBIENT_DUST_VERTEX_SHADER = /* glsl */ `
  attribute float aScale;
  attribute float aPhase;

  uniform float uTime;
  uniform float uPixelRatio;

  varying float vAlpha;

  void main() {
    vec3 pos = position;
    pos.y += sin(uTime * 0.18 + aPhase) * 0.4;
    pos.x += cos(uTime * 0.14 + aPhase * 1.3) * 0.3;

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    float dist = max(10.0, -mvPos.z);
    gl_PointSize = clamp((aScale * uPixelRatio * 120.0) / dist, 1.0, 5.0 * uPixelRatio);

    vAlpha = 0.09 + 0.07 * sin(uTime * 0.65 + aPhase);
    gl_Position = projectionMatrix * mvPos;
  }
`;

export const AMBIENT_DUST_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uColor;
  varying float vAlpha;

  void main() {
    float d = length(gl_PointCoord - vec2(0.5)) * 2.0;
    if (d > 1.0) discard;
    float glow = exp(-d * d * 4.5);
    gl_FragColor = vec4(uColor, glow * vAlpha);
  }
`;
