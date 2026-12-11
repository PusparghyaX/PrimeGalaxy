import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import type {
  PrimeDatasetStats,
  PrimeInfo,
  ProjectionMode,
  QualityMode,
  VisualizationConfig,
  VisualizationMode,
} from '../types/visualization';
import {
  computePrimeSieve,
  inspectPrime,
  MAX_SUPPORTED_N,
  type SieveResult,
} from '../math/primes';
import { COLOR_THEMES, sampleThemeColor } from '../math/themes';
import {
  buildCompositePointData,
  buildMathGuidesGeometry,
  buildPrimeCurveRibbons,
  buildPrimePointData,
  buildSieveWaveRibbons,
  buildVerticalRulerGeometry,
  SEQUENCE_TOTAL_DURATION,
  type MappingParams,
  type PrimePointCloudData,
  type SieveWaveBuildResult,
} from '../math/geometryEngine';
import {
  AMBIENT_DUST_FRAGMENT_SHADER,
  AMBIENT_DUST_VERTEX_SHADER,
  COIL_TRACK_FRAGMENT_SHADER,
  COIL_TRACK_VERTEX_SHADER,
  COMPOSITE_POINTS_FRAGMENT_SHADER,
  COMPOSITE_POINTS_VERTEX_SHADER,
  CURVE_RIBBON_FRAGMENT_SHADER,
  CURVE_RIBBON_VERTEX_SHADER,
  POLAR_COIL_POINTS_FRAGMENT_SHADER,
  POLAR_COIL_POINTS_VERTEX_SHADER,
  PRIME_POINTS_FRAGMENT_SHADER,
  PRIME_POINTS_VERTEX_SHADER,
  SIEVE_AXIS_PRIMES_FRAGMENT_SHADER,
  SIEVE_AXIS_PRIMES_VERTEX_SHADER,
  SIEVE_TIPS_FRAGMENT_SHADER,
  SIEVE_TIPS_VERTEX_SHADER,
  SIEVE_WAVE_FRAGMENT_SHADER,
  SIEVE_WAVE_VERTEX_SHADER,
} from './shaders';

export interface SceneCallbacks {
  onStatsChange: (stats: PrimeDatasetStats) => void;
  onPrimeSelect: (info: PrimeInfo | null) => void;
  onProgressChange: (progress: number) => void;
  onSequenceTimeChange: (seconds: number) => void;
  onContextLost: (lost: boolean) => void;
}

interface QualityBudgets {
  curveSegments: number;
  maxCurves: number;
  maxSieveHops: number;
  maxComposites: number;
  bloom: boolean;
  pixelRatioCap: number;
}

const _raycaster = new THREE.Raycaster();
const _ndc = new THREE.Vector2();
const _pt = new THREE.Vector3();
const _closest = new THREE.Vector3();
const _proj = new THREE.Vector3();
const _camOffset = new THREE.Vector3();
const _tmpColor = new THREE.Color();

function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function isMobileDevice(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)
  );
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = THREE.MathUtils.clamp((x - edge0) / Math.max(1e-6, edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function easeInOutCubic(t: number): number {
  const c = THREE.MathUtils.clamp(t, 0, 1);
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
}

export class PrimeSceneController {
  private container: HTMLElement;
  private labelCanvas: HTMLCanvasElement;
  private labelCtx: CanvasRenderingContext2D | null;
  private callbacks: SceneCallbacks;

  private isSoftwareGl: boolean;
  private isMobile: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private envTexture: THREE.Texture | null = null;

  // Root groups for clean layered rendering
  private rootGroup: THREE.Group;
  private sieveGroup: THREE.Group;
  private polarGroup: THREE.Group;
  private standardGroup: THREE.Group;
  private originBeacon: THREE.Group;

  // 1. Sieve of Eratosthenes Wave objects (Video Act I + Sieve Waves mode)
  private sieveWaveMesh: THREE.Mesh | null = null;
  private sieveWaveMat: THREE.ShaderMaterial | null = null;
  private sieveTipPoints: THREE.Points | null = null;
  private sieveTipMat: THREE.ShaderMaterial | null = null;
  private sieveTipPositions: Float32Array | null = null;
  private sieveTipActives: Float32Array | null = null;
  private sieveAxisPrimes: THREE.Points | null = null;
  private sieveAxisPrimesMat: THREE.ShaderMaterial | null = null;
  private sieveRulerLines: THREE.LineSegments | null = null;
  private sieveRulerMat: THREE.LineBasicMaterial | null = null;
  private sieveWaveMeta: SieveWaveBuildResult | null = null;

  // 2. GPU Polar-Coil Starburst objects (Video Acts II & III + Spiral & Radial modes)
  private fullSieve: SieveResult;
  private polarPoints: THREE.Points | null = null;
  private polarPointsMat: THREE.ShaderMaterial | null = null;
  private coilTrackLine: THREE.Line | null = null;
  private coilTrackMat: THREE.ShaderMaterial | null = null;
  private currentPolarCoil = 1.0;
  private currentPolarScale = 0.01;
  private currentPolarMaxN = MAX_SUPPORTED_N;
  private currentPolarElev = 0.0;

  // 3. Standard interactive 3D mode objects (Number Line, Galaxy, Combined, non-sieve rules)
  private primePoints: THREE.Points | null = null;
  private primeMaterial: THREE.ShaderMaterial | null = null;
  private compositePoints: THREE.Points | null = null;
  private compositeMaterial: THREE.ShaderMaterial | null = null;
  private curveMesh: THREE.Mesh | null = null;
  private curveMaterial: THREE.ShaderMaterial | null = null;
  private guidesLines: THREE.LineSegments | null = null;
  private guidesMaterial: THREE.LineBasicMaterial | null = null;

  // Subtle ambient starfield
  private ambientDust: THREE.Points | null = null;
  private ambientDustMaterial: THREE.ShaderMaterial | null = null;

  // Data state
  private config: VisualizationConfig;
  private sieve: SieveResult;
  private primeData: PrimePointCloudData | null = null;
  private prevPrimePositions: Float32Array | null = null;
  private selectedPrimeValue = -1;
  private selectedPrimeArrayIdx = -1;
  private hoveredPrimeArrayIdx = -1;

  // Animation & Sequence state
  private frameId = 0;
  private isDisposed = false;
  private lastTimeMs = 0;
  private elapsedTime = 0;
  private progress = 0.12;
  private morphProgress = 1.0;
  private sequenceTime = 0.0; // 0 .. 51 seconds for faithful 3-act video progression
  private userOverrodeSequenceCam = false;
  private lastReportedProgress = -1;
  private lastReportedSeqTime = -1;
  private lastReportedSeqStatsN = -1;

  // Camera smooth damping
  private cameraAnimating = false;
  private targetCamPos = new THREE.Vector3(0, 0, 48);
  private targetLookAt = new THREE.Vector3(0, 0, 0);

  // Adaptive quality tracking
  private autoQualityTier: 'high' | 'balanced' | 'performance';
  private fpsAccum = 0;
  private fpsFrames = 0;

  // Pointer interaction state
  private pointerDownPos = { x: 0, y: 0, time: 0 };
  private isPointerDragging = false;
  private lastHoverRaycast = 0;
  private resizeObserver: ResizeObserver | null = null;

  private handleResizeBound: () => void;
  private handlePointerDownBound: (e: PointerEvent) => void;
  private handlePointerUpBound: (e: PointerEvent) => void;
  private handlePointerMoveBound: (e: PointerEvent) => void;
  private handleDblClickBound: (e: MouseEvent) => void;
  private handleContextLostBound: (e: Event) => void;
  private handleContextRestoredBound: () => void;

  constructor(
    container: HTMLElement,
    labelCanvas: HTMLCanvasElement,
    initialConfig: VisualizationConfig,
    callbacks: SceneCallbacks
  ) {
    this.container = container;
    this.labelCanvas = labelCanvas;
    this.labelCtx = labelCanvas.getContext('2d');
    this.callbacks = callbacks;
    this.config = { ...initialConfig };

    this.isSoftwareGl = detectSoftwareWebGL();
    this.isMobile = isMobileDevice();
    this.autoQualityTier = this.isMobile ? 'balanced' : 'high';

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);

    this.scene = new THREE.Scene();
    const theme = COLOR_THEMES[this.config.theme];
    this.scene.background = new THREE.Color(theme.backgroundHex);

    this.camera = new THREE.PerspectiveCamera(46, width / height, 0.1, 1200);
    this.camera.position.set(2.4, 4.2, 11.2);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.getEffectivePixelRatio());
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = false;
    container.appendChild(this.renderer.domElement);

    // Procedural Studio Environment Map + 3-point lighting for PBR origin instrument
    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.envTexture = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.envTexture;
    pmremGenerator.dispose();

    const keyLight = new THREE.DirectionalLight(0xfff1dc, 1.3);
    keyLight.position.set(24, 36, 32);
    this.scene.add(keyLight);

    const hemiLight = new THREE.HemisphereLight(0x8cc8ff, 0x05070e, 0.6);
    this.scene.add(hemiLight);

    const rimLight = new THREE.DirectionalLight(0xb794f4, 0.75);
    rimLight.position.set(-28, -16, -24);
    this.scene.add(rimLight);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.055;
    this.controls.enableRotate = true;
    this.controls.enableZoom = true;
    this.controls.enablePan = true;
    this.controls.screenSpacePanning = true;
    this.controls.minDistance = 2.5;
    this.controls.maxDistance = 320;
    this.controls.rotateSpeed = 0.68;
    this.controls.zoomSpeed = 1.05;
    this.controls.panSpeed = 0.85;
    this.controls.addEventListener('start', () => {
      this.cameraAnimating = false;
      if (this.config.storyMode) {
        this.userOverrodeSequenceCam = true;
      }
    });

    if (!this.isSoftwareGl) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.setPixelRatio(this.getEffectivePixelRatio());
      this.composer.setSize(width, height);
      this.composer.addPass(new RenderPass(this.scene, this.camera));

      const bloomScale = this.isMobile ? 0.5 : 1.0;
      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(
          Math.max(1, width * bloomScale),
          Math.max(1, height * bloomScale)
        ),
        0.52,
        0.48,
        0.22
      );
      this.composer.addPass(this.bloomPass);
      this.composer.addPass(new OutputPass());
    }

    this.rootGroup = new THREE.Group();
    this.sieveGroup = new THREE.Group();
    this.polarGroup = new THREE.Group();
    this.standardGroup = new THREE.Group();
    this.originBeacon = this.createOriginBeacon();

    this.rootGroup.add(
      this.sieveGroup,
      this.polarGroup,
      this.standardGroup,
      this.originBeacon
    );
    this.scene.add(this.rootGroup);

    this.buildAmbientDust();

    // Compute full 350,000 prime sieve once (~6ms) for the GPU Polar Starburst & Video Acts II-III
    this.fullSieve = computePrimeSieve(MAX_SUPPORTED_N);
    this.sieve = computePrimeSieve(this.config.maxN);

    this.buildPolarCoilSystem();
    this.rebuildActiveModeGeometry(false);

    if (!this.config.storyMode) {
      this.applyCameraPreset(this.config.mode, this.config.projection, true);
    } else {
      this.applySequenceFrame(0.0, true);
    }

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.handleResizeBound = this.handleResize.bind(this);
    this.handlePointerDownBound = this.handlePointerDown.bind(this);
    this.handlePointerUpBound = this.handlePointerUp.bind(this);
    this.handlePointerMoveBound = this.handlePointerMove.bind(this);
    this.handleDblClickBound = this.handleDblClick.bind(this);
    this.handleContextLostBound = this.handleContextLost.bind(this);
    this.handleContextRestoredBound = this.handleContextRestored.bind(this);

    window.addEventListener('resize', this.handleResizeBound);
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(this.container);
    }

    const dom = this.renderer.domElement;
    dom.style.cursor = 'grab';
    dom.addEventListener('pointerdown', this.handlePointerDownBound);
    window.addEventListener('pointerup', this.handlePointerUpBound);
    dom.addEventListener('pointermove', this.handlePointerMoveBound);
    dom.addEventListener('dblclick', this.handleDblClickBound);
    dom.addEventListener('webglcontextlost', this.handleContextLostBound, false);
    dom.addEventListener('webglcontextrestored', this.handleContextRestoredBound, false);

    this.syncLabelCanvasSize();
    this.lastTimeMs = performance.now();
    this.startLoop();
  }

  private createOriginBeacon(): THREE.Group {
    const group = new THREE.Group();
    const coreMesh = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.38, 0),
      new THREE.MeshPhysicalMaterial({
        color: 0xe0f2fe,
        emissive: 0x7ec4f8,
        emissiveIntensity: 0.55,
        metalness: 0.25,
        roughness: 0.15,
        clearcoat: 1.0,
      })
    );
    const ringA = new THREE.Mesh(
      new THREE.TorusGeometry(0.88, 0.022, 12, 48),
      new THREE.MeshStandardMaterial({
        color: 0x94a3b8,
        metalness: 0.85,
        roughness: 0.28,
        transparent: true,
        opacity: 0.38,
      })
    );
    ringA.rotation.x = Math.PI / 2;
    const ringB = new THREE.Mesh(
      new THREE.TorusGeometry(1.22, 0.016, 10, 48),
      new THREE.MeshStandardMaterial({
        color: 0x64748b,
        metalness: 0.72,
        roughness: 0.55,
        transparent: true,
        opacity: 0.22,
      })
    );
    ringB.rotation.y = Math.PI / 4;
    group.add(coreMesh, ringA, ringB);
    group.visible = false;
    return group;
  }

  private getBudgets(): QualityBudgets {
    const mode: QualityMode = this.config.quality;
    const effective = mode === 'auto' ? this.autoQualityTier : mode;

    if (effective === 'performance') {
      return {
        curveSegments: 14,
        maxCurves: 1400,
        maxSieveHops: 950,
        maxComposites: 2500,
        bloom: false,
        pixelRatioCap: 1.25,
      };
    }
    if (effective === 'balanced') {
      return {
        curveSegments: 20,
        maxCurves: 2800,
        maxSieveHops: 1850,
        maxComposites: 5500,
        bloom: !this.isSoftwareGl,
        pixelRatioCap: 1.5,
      };
    }
    return {
      curveSegments: this.isMobile ? 24 : 32,
      maxCurves: this.isMobile ? 4000 : 6000,
      maxSieveHops: this.isMobile ? 2800 : 3600,
      maxComposites: this.isMobile ? 8000 : 12000,
      bloom: !this.isSoftwareGl,
      pixelRatioCap: 2.0,
    };
  }

  private getEffectivePixelRatio(): number {
    if (this.isSoftwareGl) return 1;
    return Math.min(window.devicePixelRatio || 1, this.getBudgets().pixelRatioCap);
  }

  private buildAmbientDust(): void {
    const dustCount = this.isMobile ? 280 : 850;
    const positions = new Float32Array(dustCount * 3);
    const scales = new Float32Array(dustCount);
    const phases = new Float32Array(dustCount);

    let seed = 133791;
    const nextRand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 0xffffffff;
    };

    for (let i = 0; i < dustCount; i++) {
      const r = 65 + nextRand() * 140;
      const theta = nextRand() * Math.PI * 2;
      const phi = Math.acos(2 * nextRand() - 1);
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.cos(phi);
      positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
      scales[i] = 0.5 + nextRand() * 1.1;
      phases[i] = nextRand() * Math.PI * 2;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aScale', new THREE.BufferAttribute(scales, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));

    this.ambientDustMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: this.getEffectivePixelRatio() },
        uColor: { value: new THREE.Color(0x94a3b8) },
      },
      vertexShader: AMBIENT_DUST_VERTEX_SHADER,
      fragmentShader: AMBIENT_DUST_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.ambientDust = new THREE.Points(geo, this.ambientDustMaterial);
    this.ambientDust.frustumCulled = false;
    this.scene.add(this.ambientDust);
  }

  /**
   * Builds the GPU Polar-Coil Starburst points (29,977 real primes up to 350,000)
   * and the continuous Archimedean spiral guide thread (00:16 - 00:51).
   */
  private buildPolarCoilSystem(): void {
    const primes = this.fullSieve.primes;
    const count = primes.length;

    const dummyPositions = new Float32Array(count * 3);
    const primeVals = new Float32Array(count);
    const colors = new Float32Array(count * 3);
    const primeIndices = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      const p = primes[i];
      primeVals[i] = p;
      primeIndices[i] = i;

      // Spectrum progression matching Act II (00:17 - 00:22): ice-blue -> lavender -> rose -> champagne gold
      const colorT = Math.min(1, Math.pow(p / 140, 0.52));
      sampleThemeColor(this.config.theme, colorT, _tmpColor);
      colors[i * 3] = _tmpColor.r;
      colors[i * 3 + 1] = _tmpColor.g;
      colors[i * 3 + 2] = _tmpColor.b;
    }

    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(dummyPositions, 3));
    pGeo.setAttribute('aPrimeVal', new THREE.BufferAttribute(primeVals, 1));
    pGeo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
    pGeo.setAttribute('aPrimeIndex', new THREE.BufferAttribute(primeIndices, 1));

    const themeStops = COLOR_THEMES[this.config.theme].stops;
    this.polarPointsMat = new THREE.ShaderMaterial({
      uniforms: {
        uCoil: { value: 0.0 },
        uScale: { value: 0.5 },
        uMaxVisibleN: { value: MAX_SUPPORTED_N },
        uElevation3D: { value: 0.0 },
        uPointSize: { value: this.config.pointSize },
        uPixelRatio: { value: this.getEffectivePixelRatio() },
        uOpacity: { value: 1.0 },
        uSelectedIndex: { value: -1 },
        uHoveredIndex: { value: -1 },
        uCoreColor: { value: new THREE.Color(themeStops[0]).lerp(new THREE.Color('#ffffff'), 0.45) },
        uMidColor: { value: new THREE.Color(themeStops[2]).lerp(new THREE.Color(themeStops[3]), 0.45) },
        uOuterColor: { value: new THREE.Color(themeStops[4]) },
      },
      vertexShader: POLAR_COIL_POINTS_VERTEX_SHADER,
      fragmentShader: POLAR_COIL_POINTS_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.polarPoints = new THREE.Points(pGeo, this.polarPointsMat);
    this.polarPoints.frustumCulled = false;
    this.polarPoints.renderOrder = 3;
    this.polarGroup.add(this.polarPoints);

    // Continuous smooth hairline Archimedean spiral guide thread (00:17 - 00:28)
    const trackSamples = 6400;
    const trackMaxS = 420;
    const trackDummy = new Float32Array(trackSamples * 3);
    const trackS = new Float32Array(trackSamples);
    for (let i = 0; i < trackSamples; i++) {
      // Denser sampling near the tight center coil, wider farther out
      const u = i / (trackSamples - 1);
      trackS[i] = Math.pow(u, 1.35) * trackMaxS;
    }

    const trackGeo = new THREE.BufferGeometry();
    trackGeo.setAttribute('position', new THREE.BufferAttribute(trackDummy, 3));
    trackGeo.setAttribute('aS', new THREE.BufferAttribute(trackS, 1));

    this.coilTrackMat = new THREE.ShaderMaterial({
      uniforms: {
        uCoil: { value: 0.0 },
        uScale: { value: 0.5 },
        uElevation3D: { value: 0.0 },
        uOpacity: { value: 0.34 },
        uColor: { value: new THREE.Color(0xcbd5e1) },
      },
      vertexShader: COIL_TRACK_VERTEX_SHADER,
      fragmentShader: COIL_TRACK_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
    });

    this.coilTrackLine = new THREE.Line(trackGeo, this.coilTrackMat);
    this.coilTrackLine.frustumCulled = false;
    this.coilTrackLine.renderOrder = 1;
    this.polarGroup.add(this.coilTrackLine);
  }

  private updatePolarThemeColors(): void {
    if (!this.polarPoints || !this.polarPointsMat) return;
    const primes = this.fullSieve.primes;
    const colorAttr = this.polarPoints.geometry.getAttribute('aColor') as THREE.BufferAttribute;
    const arr = colorAttr.array as Float32Array;
    for (let i = 0; i < primes.length; i++) {
      const colorT = Math.min(1, Math.pow(primes[i] / 140, 0.52));
      sampleThemeColor(this.config.theme, colorT, _tmpColor);
      arr[i * 3] = _tmpColor.r;
      arr[i * 3 + 1] = _tmpColor.g;
      arr[i * 3 + 2] = _tmpColor.b;
    }
    colorAttr.needsUpdate = true;

    const stops = COLOR_THEMES[this.config.theme].stops;
    this.polarPointsMat.uniforms.uCoreColor.value
      .set(stops[0])
      .lerp(new THREE.Color('#ffffff'), 0.45);
    this.polarPointsMat.uniforms.uMidColor.value
      .set(stops[2])
      .lerp(new THREE.Color(stops[3]), 0.45);
    this.polarPointsMat.uniforms.uOuterColor.value.set(stops[4]);
  }

  /**
   * Builds the Vertical Sieve of Eratosthenes Wave System (Act I of video + Sieve Waves mode).
   */
  private buildSieveWaveSystem(
    targetSieve: SieveResult,
    maxWaveN: number,
    unitScale: number,
    yOffset: number,
    fanSpreadRad: number,
    density: number
  ): void {
    // Clean old sieve meshes
    if (this.sieveWaveMesh) {
      this.sieveGroup.remove(this.sieveWaveMesh);
      this.sieveWaveMesh.geometry.dispose();
      this.sieveWaveMesh = null;
    }
    if (this.sieveTipPoints) {
      this.sieveGroup.remove(this.sieveTipPoints);
      this.sieveTipPoints.geometry.dispose();
      this.sieveTipPoints = null;
    }
    if (this.sieveAxisPrimes) {
      this.sieveGroup.remove(this.sieveAxisPrimes);
      this.sieveAxisPrimes.geometry.dispose();
      this.sieveAxisPrimes = null;
    }
    if (this.sieveRulerLines) {
      this.sieveGroup.remove(this.sieveRulerLines);
      this.sieveRulerLines.geometry.dispose();
      this.sieveRulerLines = null;
    }

    const budgets = this.getBudgets();
    const theme = COLOR_THEMES[this.config.theme];
    const pr = this.getEffectivePixelRatio();
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);

    const built = buildSieveWaveRibbons(
      targetSieve,
      maxWaveN,
      unitScale,
      yOffset,
      fanSpreadRad,
      this.config.theme,
      budgets.curveSegments,
      budgets.maxSieveHops,
      density
    );
    this.sieveWaveMeta = built;

    // 1. Semicircle Wave Ribbons
    if (built.curveCount > 0 && (this.config.showConnections || this.config.storyMode)) {
      if (!this.sieveWaveMat) {
        this.sieveWaveMat = new THREE.ShaderMaterial({
          uniforms: {
            uResolution: { value: new THREE.Vector2(w * pr, h * pr) },
            uLineThickness: { value: this.config.lineThickness },
            uPixelRatio: { value: pr },
            uWaveTime: { value: 2.0 },
            uFadeSpan: { value: 48.0 },
            uOpacity: { value: 0.72 },
          },
          vertexShader: SIEVE_WAVE_VERTEX_SHADER,
          fragmentShader: SIEVE_WAVE_FRAGMENT_SHADER,
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
        });
      } else {
        this.sieveWaveMat.uniforms.uResolution.value.set(w * pr, h * pr);
        this.sieveWaveMat.uniforms.uLineThickness.value = this.config.lineThickness;
        this.sieveWaveMat.uniforms.uPixelRatio.value = pr;
      }

      this.sieveWaveMesh = new THREE.Mesh(built.geometry, this.sieveWaveMat);
      this.sieveWaveMesh.frustumCulled = false;
      this.sieveWaveMesh.renderOrder = 2;
      this.sieveGroup.add(this.sieveWaveMesh);
    } else {
      built.geometry.dispose();
    }

    // 2. Advancing White Tip Dots riding every active prime wave
    const activeCount = built.activePrimes.length;
    this.sieveTipPositions = new Float32Array(activeCount * 3);
    this.sieveTipActives = new Float32Array(activeCount);
    const tipGeo = new THREE.BufferGeometry();
    tipGeo.setAttribute('position', new THREE.BufferAttribute(this.sieveTipPositions, 3));
    tipGeo.setAttribute('aActive', new THREE.BufferAttribute(this.sieveTipActives, 1));

    if (!this.sieveTipMat) {
      this.sieveTipMat = new THREE.ShaderMaterial({
        uniforms: {
          uPixelRatio: { value: pr },
          uPointSize: { value: this.config.pointSize },
          uOpacity: { value: 1.0 },
        },
        vertexShader: SIEVE_TIPS_VERTEX_SHADER,
        fragmentShader: SIEVE_TIPS_FRAGMENT_SHADER,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
    } else {
      this.sieveTipMat.uniforms.uPixelRatio.value = pr;
      this.sieveTipMat.uniforms.uPointSize.value = this.config.pointSize;
    }

    this.sieveTipPoints = new THREE.Points(tipGeo, this.sieveTipMat);
    this.sieveTipPoints.frustumCulled = false;
    this.sieveTipPoints.renderOrder = 4;
    this.sieveGroup.add(this.sieveTipPoints);

    // 3. Glowing Primes along the Vertical Axis
    const axisPositions = new Float32Array(activeCount * 3);
    const axisColors = new Float32Array(activeCount * 3);
    const axisVals = new Float32Array(activeCount);
    const axisIndices = new Float32Array(activeCount);

    for (let i = 0; i < activeCount; i++) {
      const p = built.activePrimes[i];
      axisPositions[i * 3] = 0;
      axisPositions[i * 3 + 1] = p * unitScale + yOffset;
      axisPositions[i * 3 + 2] = 0;

      const colorT = Math.pow(p / Math.max(12, built.maxWaveN), 0.58);
      sampleThemeColor(this.config.theme, colorT, _tmpColor);
      axisColors[i * 3] = _tmpColor.r;
      axisColors[i * 3 + 1] = _tmpColor.g;
      axisColors[i * 3 + 2] = _tmpColor.b;

      axisVals[i] = p;
      axisIndices[i] = i;
    }

    const axisGeo = new THREE.BufferGeometry();
    axisGeo.setAttribute('position', new THREE.BufferAttribute(axisPositions, 3));
    axisGeo.setAttribute('aColor', new THREE.BufferAttribute(axisColors, 3));
    axisGeo.setAttribute('aPrimeVal', new THREE.BufferAttribute(axisVals, 1));
    axisGeo.setAttribute('aPrimeIndex', new THREE.BufferAttribute(axisIndices, 1));

    if (!this.sieveAxisPrimesMat) {
      this.sieveAxisPrimesMat = new THREE.ShaderMaterial({
        uniforms: {
          uWaveTime: { value: 2.0 },
          uPointSize: { value: this.config.pointSize },
          uPixelRatio: { value: pr },
          uSelectedIndex: { value: -1 },
          uHoveredIndex: { value: -1 },
          uRingStrength: { value: 1.0 },
          uOpacity: { value: 1.0 },
        },
        vertexShader: SIEVE_AXIS_PRIMES_VERTEX_SHADER,
        fragmentShader: SIEVE_AXIS_PRIMES_FRAGMENT_SHADER,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
    } else {
      this.sieveAxisPrimesMat.uniforms.uPointSize.value = this.config.pointSize;
      this.sieveAxisPrimesMat.uniforms.uPixelRatio.value = pr;
    }

    this.sieveAxisPrimes = new THREE.Points(axisGeo, this.sieveAxisPrimesMat);
    this.sieveAxisPrimes.frustumCulled = false;
    this.sieveAxisPrimes.renderOrder = 3;
    this.sieveGroup.add(this.sieveAxisPrimes);

    // 4. Crisp Vertical Graduated Ruler (0, 1, 2, ... with major + 4 minor sub-ticks)
    const rulerGeo = buildVerticalRulerGeometry(
      Math.ceil(built.maxWaveN * 1.45),
      unitScale,
      yOffset
    );
    if (!this.sieveRulerMat) {
      this.sieveRulerMat = new THREE.LineBasicMaterial({
        color: theme.axisHex,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      });
    } else {
      this.sieveRulerMat.color.setHex(theme.axisHex);
      this.sieveRulerMat.opacity = 0.72;
    }
    this.sieveRulerLines = new THREE.LineSegments(rulerGeo, this.sieveRulerMat);
    this.sieveRulerLines.renderOrder = 1;
    this.sieveGroup.add(this.sieveRulerLines);
  }

  /**
   * Updates the exact live 3D positions of every sparkling white wave-tip dot at `waveTime`.
   */
  private updateSieveTips(waveTime: number, tipOpacity: number): void {
    if (!this.sieveWaveMeta || !this.sieveTipPoints || !this.sieveTipPositions || !this.sieveTipActives) {
      return;
    }
    const { activePrimes, primeAzimuths, unitScale, yOffset } = this.sieveWaveMeta;
    const count = activePrimes.length;

    for (let i = 0; i < count; i++) {
      const p = activePrimes[i];
      if (waveTime < p + 0.02) {
        this.sieveTipActives[i] = 0;
        continue;
      }

      const elapsed = (waveTime - p) / p;
      const k = 1 + Math.floor(elapsed);
      const frac = elapsed - Math.floor(elapsed);
      const theta = frac * Math.PI;
      const rUnits = p * 0.5;
      const rWorld = rUnits * unitScale;
      const az = primeAzimuths[i];
      const out = rWorld * Math.sin(theta);

      const i3 = i * 3;
      this.sieveTipPositions[i3] = out * Math.cos(az);
      this.sieveTipPositions[i3 + 1] = (k * p + rUnits * (1 - Math.cos(theta))) * unitScale + yOffset;
      this.sieveTipPositions[i3 + 2] = out * Math.sin(az);
      this.sieveTipActives[i] = 1;
    }

    (this.sieveTipPoints.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate =
      true;
    (this.sieveTipPoints.geometry.getAttribute('aActive') as THREE.BufferAttribute).needsUpdate =
      true;
    if (this.sieveTipMat) {
      this.sieveTipMat.uniforms.uOpacity.value = tipOpacity;
    }
  }

  private usesSieveWaveEngine(): boolean {
    return (
      !this.config.storyMode &&
      this.config.mode === 'prime-connections' &&
      this.config.connectionRule === 'sieve'
    );
  }

  private usesPolarGpuEngine(): boolean {
    return (
      !this.config.storyMode &&
      (this.config.mode === 'spiral' || this.config.mode === 'radial') &&
      !this.config.showConnections
    );
  }

  /**
   * Rebuilds geometry for whichever visualization subsystem is currently active.
   */
  private rebuildActiveModeGeometry(allowMorph: boolean): void {
    const theme = COLOR_THEMES[this.config.theme];
    this.scene.background = new THREE.Color(theme.backgroundHex);
    this.updatePolarThemeColors();

    // Reset group visibility
    this.sieveGroup.visible = false;
    this.polarGroup.visible = false;
    this.standardGroup.visible = false;
    this.originBeacon.visible = false;

    if (this.config.storyMode) {
      // Video Sequence uses Sieve Group (Act I) + Polar Group (Acts II & III)
      const fanSpread = this.config.projection === '3d' ? Math.max(0, (this.config.curveHeight - 1.0) * 0.42) : 0;
      this.buildSieveWaveSystem(this.fullSieve, 280, 1.0, 0, fanSpread, 1.0);
      this.applySequenceFrame(this.sequenceTime, false);
      return;
    }

    if (this.usesSieveWaveEngine()) {
      this.sieveGroup.visible = true;
      const maxWaveN = Math.min(this.sieve.maxN, 2000);
      const span = this.config.spiralRadius * 2.15;
      const unitScale = span / Math.max(10, maxWaveN);
      const yOffset = -span * 0.5;
      const fanSpread =
        this.config.projection === '2d'
          ? 0
          : Math.min(1.15, Math.max(0, this.config.curveHeight * 0.45));

      this.buildSieveWaveSystem(
        this.sieve,
        maxWaveN,
        unitScale,
        yOffset,
        fanSpread,
        this.config.curveDensity
      );

      const waveTime = 2 + this.progress * Math.max(2, maxWaveN - 2);
      if (this.sieveWaveMat) {
        this.sieveWaveMat.uniforms.uWaveTime.value = waveTime;
        this.sieveWaveMat.uniforms.uFadeSpan.value = Math.max(28, maxWaveN * 0.42);
        this.sieveWaveMat.uniforms.uOpacity.value = 0.78;
      }
      if (this.sieveAxisPrimesMat) {
        this.sieveAxisPrimesMat.uniforms.uWaveTime.value = waveTime;
        this.sieveAxisPrimesMat.uniforms.uOpacity.value = 1.0;
      }
      this.updateSieveTips(waveTime, this.config.showConnections ? 1.0 : 0.0);

      const totalPrimes = this.sieve.primes.length;
      this.callbacks.onStatsChange({
        maxN: this.sieve.maxN,
        totalPrimes,
        displayedPrimes: this.sieveWaveMeta?.activePrimes.length ?? 0,
        density: (totalPrimes / this.sieve.maxN) * 100,
        pntEstimate: this.sieve.maxN / Math.log(this.sieve.maxN),
        curveCount: this.sieveWaveMeta?.curveCount ?? 0,
      });
      return;
    }

    if (this.usesPolarGpuEngine()) {
      this.polarGroup.visible = true;
      this.syncInteractivePolarUniforms();
      const totalPrimes = this.sieve.primes.length;
      const displayed =
        this.config.maxPrimesDisplayed > 0
          ? Math.min(totalPrimes, this.config.maxPrimesDisplayed)
          : totalPrimes;
      this.callbacks.onStatsChange({
        maxN: this.sieve.maxN,
        totalPrimes,
        displayedPrimes: displayed,
        density: (totalPrimes / this.sieve.maxN) * 100,
        pntEstimate: this.sieve.maxN / Math.log(this.sieve.maxN),
        curveCount: 0,
      });
      return;
    }

    // Standard 3D interactive mode (Number Line, Galaxy, Combined, or Spiral/Radial with curves enabled)
    this.standardGroup.visible = true;
    this.buildStandard3DGeometry(allowMorph);
  }

  private syncInteractivePolarUniforms(): void {
    if (!this.polarPointsMat || !this.coilTrackMat) return;
    const maxN = this.sieve.maxN;
    const isSpiral = this.config.mode === 'spiral';
    const coil = isSpiral ? smoothstep(0.05, 0.88, this.progress) : 1.0;
    const scale = this.config.spiralRadius / Math.max(10, maxN);
    const elev =
      this.config.projection === '2d'
        ? 0
        : isSpiral
          ? this.config.curveHeight * 0.45
          : this.config.curveHeight * 0.35;

    let visibleN = maxN;
    if (this.config.maxPrimesDisplayed > 0 && this.config.maxPrimesDisplayed < this.sieve.primes.length) {
      visibleN = this.sieve.primes[this.config.maxPrimesDisplayed - 1];
    }
    if (!isSpiral && this.progress < 0.995) {
      visibleN = Math.max(10, visibleN * Math.pow(this.progress, 1.4));
    }

    this.currentPolarCoil = coil;
    this.currentPolarScale = scale;
    this.currentPolarMaxN = visibleN;
    this.currentPolarElev = elev;

    this.polarPointsMat.uniforms.uCoil.value = coil;
    this.polarPointsMat.uniforms.uScale.value = scale;
    this.polarPointsMat.uniforms.uMaxVisibleN.value = visibleN;
    this.polarPointsMat.uniforms.uElevation3D.value = elev;
    this.polarPointsMat.uniforms.uPointSize.value = this.config.pointSize;
    this.polarPointsMat.uniforms.uOpacity.value = 1.0;

    this.coilTrackMat.uniforms.uCoil.value = coil;
    this.coilTrackMat.uniforms.uScale.value = scale;
    this.coilTrackMat.uniforms.uElevation3D.value = elev;
    this.coilTrackMat.uniforms.uOpacity.value = isSpiral && maxN <= 600 ? 0.34 : 0.0;
    if (this.coilTrackLine) {
      this.coilTrackLine.visible = isSpiral && maxN <= 600;
    }
  }

  private buildStandard3DGeometry(allowMorph: boolean): void {
    const budgets = this.getBudgets();
    const theme = COLOR_THEMES[this.config.theme];

    const mapping: MappingParams = {
      maxN: this.sieve.maxN,
      mode: this.config.mode,
      projection: this.config.projection,
      spiralRadius: this.config.spiralRadius,
      curveHeight: this.config.curveHeight,
    };

    const oldData = this.primeData;
    const expectedCount =
      this.config.maxPrimesDisplayed > 0
        ? Math.min(this.sieve.primes.length, this.config.maxPrimesDisplayed)
        : this.sieve.primes.length;

    const canMorph = allowMorph && oldData !== null && oldData.count === expectedCount;
    let prevPositionsCopy: Float32Array | null = null;
    if (canMorph && oldData) {
      prevPositionsCopy = new Float32Array(oldData.positions.length);
      if (this.prevPrimePositions && this.morphProgress < 1) {
        const m = this.easeOutCubic(this.morphProgress);
        for (let i = 0; i < prevPositionsCopy.length; i++) {
          prevPositionsCopy[i] = THREE.MathUtils.lerp(
            this.prevPrimePositions[i],
            oldData.positions[i],
            m
          );
        }
      } else {
        prevPositionsCopy.set(oldData.positions);
      }
    }

    const newPrimeData = buildPrimePointData(
      this.sieve,
      this.config.maxPrimesDisplayed,
      mapping,
      this.config.theme
    );
    this.primeData = newPrimeData;

    if (canMorph && prevPositionsCopy) {
      this.prevPrimePositions = prevPositionsCopy;
      this.morphProgress = 0;
    } else {
      this.prevPrimePositions = new Float32Array(newPrimeData.positions);
      this.morphProgress = 1;
    }

    // 1. Prime Points
    if (this.primePoints) {
      this.standardGroup.remove(this.primePoints);
      this.primePoints.geometry.dispose();
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(newPrimeData.positions, 3));
    pGeo.setAttribute('aPrevPosition', new THREE.BufferAttribute(this.prevPrimePositions, 3));
    pGeo.setAttribute('aColor', new THREE.BufferAttribute(newPrimeData.colors, 3));
    pGeo.setAttribute('aSize', new THREE.BufferAttribute(newPrimeData.sizes, 1));
    pGeo.setAttribute('aReveal', new THREE.BufferAttribute(newPrimeData.reveals, 1));

    const indicesAttr = new Float32Array(newPrimeData.count);
    for (let i = 0; i < newPrimeData.count; i++) indicesAttr[i] = i;
    pGeo.setAttribute('aPrimeIndex', new THREE.BufferAttribute(indicesAttr, 1));
    pGeo.computeBoundingSphere();

    if (!this.primeMaterial) {
      this.primeMaterial = new THREE.ShaderMaterial({
        uniforms: {
          uMorph: { value: this.morphProgress },
          uProgress: { value: this.progress },
          uPointSize: { value: this.config.pointSize },
          uPixelRatio: { value: this.getEffectivePixelRatio() },
          uTime: { value: this.elapsedTime },
          uSelectedIndex: { value: this.selectedPrimeArrayIdx },
          uHoveredIndex: { value: this.hoveredPrimeArrayIdx },
        },
        vertexShader: PRIME_POINTS_VERTEX_SHADER,
        fragmentShader: PRIME_POINTS_FRAGMENT_SHADER,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
    } else {
      this.primeMaterial.uniforms.uMorph.value = this.morphProgress;
      this.primeMaterial.uniforms.uPointSize.value = this.config.pointSize;
      this.primeMaterial.uniforms.uPixelRatio.value = this.getEffectivePixelRatio();
    }

    this.primePoints = new THREE.Points(pGeo, this.primeMaterial);
    this.primePoints.frustumCulled = false;
    this.primePoints.renderOrder = 3;
    this.standardGroup.add(this.primePoints);

    // 2. Composite Points
    if (this.compositePoints) {
      this.standardGroup.remove(this.compositePoints);
      this.compositePoints.geometry.dispose();
      this.compositePoints = null;
    }
    if (this.config.showComposites) {
      const compData = buildCompositePointData(this.sieve, mapping, budgets.maxComposites);
      const cGeo = new THREE.BufferGeometry();
      cGeo.setAttribute('position', new THREE.BufferAttribute(compData.positions, 3));
      cGeo.setAttribute('aReveal', new THREE.BufferAttribute(compData.reveals, 1));

      if (!this.compositeMaterial) {
        this.compositeMaterial = new THREE.ShaderMaterial({
          uniforms: {
            uProgress: { value: this.progress },
            uPointSize: { value: this.config.pointSize },
            uPixelRatio: { value: this.getEffectivePixelRatio() },
            uColor: { value: new THREE.Color(theme.compositeHex) },
          },
          vertexShader: COMPOSITE_POINTS_VERTEX_SHADER,
          fragmentShader: COMPOSITE_POINTS_FRAGMENT_SHADER,
          transparent: true,
          depthWrite: false,
        });
      } else {
        this.compositeMaterial.uniforms.uColor.value.setHex(theme.compositeHex);
        this.compositeMaterial.uniforms.uPointSize.value = this.config.pointSize;
      }

      this.compositePoints = new THREE.Points(cGeo, this.compositeMaterial);
      this.compositePoints.frustumCulled = false;
      this.compositePoints.renderOrder = 1;
      this.standardGroup.add(this.compositePoints);
    }

    // 3. 3D Bézier Curves
    if (this.curveMesh) {
      this.standardGroup.remove(this.curveMesh);
      this.curveMesh.geometry.dispose();
      this.curveMesh = null;
    }
    let curveCount = 0;
    if (this.config.showConnections && this.config.mode !== 'number-line') {
      const built = buildPrimeCurveRibbons(
        this.sieve,
        newPrimeData,
        mapping,
        this.config.connectionRule,
        this.config.connectionDistance,
        this.config.curveDensity,
        this.config.theme,
        budgets.curveSegments,
        budgets.maxCurves
      );
      curveCount = built.curveCount;

      if (curveCount > 0) {
        const densityOpacity = THREE.MathUtils.clamp(
          0.62 - Math.log10(Math.max(10, curveCount)) * 0.12,
          0.16,
          0.56
        );
        const w = Math.max(1, this.container.clientWidth);
        const h = Math.max(1, this.container.clientHeight);
        const pr = this.getEffectivePixelRatio();

        if (!this.curveMaterial) {
          this.curveMaterial = new THREE.ShaderMaterial({
            uniforms: {
              uResolution: { value: new THREE.Vector2(w * pr, h * pr) },
              uLineThickness: { value: this.config.lineThickness },
              uPixelRatio: { value: pr },
              uProgress: { value: this.progress },
              uOpacity: { value: densityOpacity },
              uMorphAlpha: { value: 1.0 },
            },
            vertexShader: CURVE_RIBBON_VERTEX_SHADER,
            fragmentShader: CURVE_RIBBON_FRAGMENT_SHADER,
            transparent: true,
            depthWrite: false,
            side: THREE.DoubleSide,
            blending: THREE.AdditiveBlending,
          });
        } else {
          this.curveMaterial.uniforms.uResolution.value.set(w * pr, h * pr);
          this.curveMaterial.uniforms.uLineThickness.value = this.config.lineThickness;
          this.curveMaterial.uniforms.uOpacity.value = densityOpacity;
        }

        this.curveMesh = new THREE.Mesh(built.geometry, this.curveMaterial);
        this.curveMesh.frustumCulled = false;
        this.curveMesh.renderOrder = 2;
        this.standardGroup.add(this.curveMesh);
      } else {
        built.geometry.dispose();
      }
    }

    // 4. Math Guides
    if (this.guidesLines) {
      this.standardGroup.remove(this.guidesLines);
      this.guidesLines.geometry.dispose();
    }
    const guidesGeo = buildMathGuidesGeometry(mapping, newPrimeData);
    if (!this.guidesMaterial) {
      this.guidesMaterial = new THREE.LineBasicMaterial({
        color: theme.axisHex,
        transparent: true,
        opacity: 0.32,
        depthWrite: false,
      });
    } else {
      this.guidesMaterial.color.setHex(theme.axisHex);
      this.guidesMaterial.opacity = this.config.mode === 'number-line' ? 0.58 : 0.24;
    }
    this.guidesLines = new THREE.LineSegments(guidesGeo, this.guidesMaterial);
    this.guidesLines.renderOrder = 0;
    this.standardGroup.add(this.guidesLines);

    this.originBeacon.visible = this.config.mode === 'galaxy';

    const totalPrimes = this.sieve.primes.length;
    this.callbacks.onStatsChange({
      maxN: this.sieve.maxN,
      totalPrimes,
      displayedPrimes: newPrimeData.count,
      density: (totalPrimes / this.sieve.maxN) * 100,
      pntEstimate: this.sieve.maxN / Math.log(this.sieve.maxN),
      curveCount,
    });
  }

  /**
   * Evaluates the exact 51-second 3-Act Reference Video progression at time `sec` in [0, 51].
   * Act I  (0 - 16s):  Vertical graduated number line + Sieve of Eratosthenes semicircle waves zooming out
   * Act II (16 - 28s): Vertical prime line bends smoothly into Archimedean polar spiral with hairline guide track
   * Act III(28 - 51s): Guide track dissolves; exponential zoom out through 20 arms -> 280 starburst rays -> 350k golden pinwheel
   */
  private applySequenceFrame(sec: number, snapCamera: boolean): void {
    const t = THREE.MathUtils.clamp(sec, 0, SEQUENCE_TOTAL_DURATION);
    const fovRad = THREE.MathUtils.degToRad(this.camera.fov);
    const tanHalfFov = Math.tan(fovRad * 0.5);

    if (t < 16.2) {
      // ACT I: Vertical Sieve of Eratosthenes Semicircle Waves
      this.sieveGroup.visible = true;
      this.polarGroup.visible = t > 15.3;
      this.standardGroup.visible = false;
      this.originBeacon.visible = false;

      // Exact piecewise-smooth wavefront climb matching video timestamps:
      // 0s -> 2.0, 1s -> 4.3, 2s -> 7.6, 3s -> 12.6, 4s -> 20, 6s -> 46, 10s -> 125, 15s -> 265
      let waveTime: number;
      if (t <= 4.0) {
        waveTime = 2.0 + 2.05 * t + 0.62 * t * t;
      } else {
        const u = Math.min(1, (t - 4.0) / 11.2);
        waveTime = 20.12 * Math.pow(270 / 20.12, Math.pow(u, 1.08));
      }

      const fadeOutWaves = 1.0 - smoothstep(14.5, 15.8, t);
      const fadeOutAxis = 1.0 - smoothstep(15.2, 16.15, t);
      const fadeSpan = Math.max(18, waveTime * 0.56);

      if (this.sieveWaveMat) {
        this.sieveWaveMat.uniforms.uWaveTime.value = waveTime;
        this.sieveWaveMat.uniforms.uFadeSpan.value = fadeSpan;
        this.sieveWaveMat.uniforms.uOpacity.value = 0.78 * fadeOutWaves;
      }
      if (this.sieveAxisPrimesMat) {
        this.sieveAxisPrimesMat.uniforms.uWaveTime.value = waveTime;
        this.sieveAxisPrimesMat.uniforms.uRingStrength.value = 1.0 - smoothstep(4.5, 8.5, t);
        this.sieveAxisPrimesMat.uniforms.uOpacity.value = fadeOutAxis;
      }
      if (this.sieveRulerMat) {
        this.sieveRulerMat.opacity = 0.72 * fadeOutAxis;
      }
      this.updateSieveTips(waveTime, fadeOutWaves);

      // Cross-fade into Act II vertical prime line right at 15.3s - 16.2s
      if (this.polarGroup.visible && this.polarPointsMat && this.coilTrackMat) {
        const enterAlpha = smoothstep(15.3, 16.15, t);
        const viewRadius = 38;
        const scale = 20.0 / viewRadius;
        this.currentPolarCoil = 0.0;
        this.currentPolarScale = scale;
        this.currentPolarMaxN = 140;
        this.currentPolarElev = 0.0;

        this.polarPointsMat.uniforms.uCoil.value = 0.0;
        this.polarPointsMat.uniforms.uScale.value = scale;
        this.polarPointsMat.uniforms.uMaxVisibleN.value = 140;
        this.polarPointsMat.uniforms.uElevation3D.value = 0.0;
        this.polarPointsMat.uniforms.uOpacity.value = enterAlpha;

        this.coilTrackMat.uniforms.uCoil.value = 0.0;
        this.coilTrackMat.uniforms.uScale.value = scale;
        this.coilTrackMat.uniforms.uElevation3D.value = 0.0;
        this.coilTrackMat.uniforms.uOpacity.value = 0.34 * enterAlpha;
        if (this.coilTrackLine) this.coilTrackLine.visible = true;
      }

      // Camera frames [0 .. topVisibleN] with vertical axis on the left-third just like 00:00-00:15
      const topVisibleN = Math.max(8.5, waveTime * 1.44);
      const centerY = topVisibleN * 0.48;
      const halfHeight = topVisibleN * 0.54;
      const dist = halfHeight / tanHalfFov;
      const aspect = Math.max(0.45, this.camera.aspect);
      // Keep vertical axis harmoniously positioned on both standard and widescreen/ultrawide desktop displays
      const framedAspect = Math.min(aspect, 1.55);
      const shiftX = halfHeight * framedAspect * 0.28 * (1.0 - smoothstep(14.8, 16.1, t));

      if (!this.userOverrodeSequenceCam) {
        this.targetLookAt.set(shiftX, centerY, 0);
        this.targetCamPos.set(shiftX, centerY, dist);
        if (snapCamera) {
          this.camera.position.copy(this.targetCamPos);
          this.controls.target.copy(this.targetLookAt);
          this.controls.update();
        } else {
          this.camera.position.lerp(this.targetCamPos, 0.18);
          this.controls.target.lerp(this.targetLookAt, 0.18);
        }
      }

      const displayN = Math.min(280, Math.max(8, Math.floor(waveTime)));
      this.reportSequenceStats(displayN, this.sieveWaveMeta?.curveCount ?? 0);
    } else {
      // ACTS II & III (16.2s - 51.0s): Line Coiling into Polar Spiral -> 350,000 Cosmic Pinwheel
      this.sieveGroup.visible = false;
      this.polarGroup.visible = true;
      this.standardGroup.visible = false;
      this.originBeacon.visible = false;

      // Coil parameter c: stays 0 until 17.2s (vertical glowing prime line), then bends smoothly 0 -> 1 by 23.6s
      const coilPhase = easeInOutCubic((t - 17.2) / 6.4);
      // Gentle nonlinear ramp so initial right-whip (00:18) and tight inner curl (00:19-00:21) match the video pacing
      const coil = t < 17.2 ? 0.0 : Math.pow(coilPhase, 1.38);

      // Exponential viewRadius zoom:
      // 16.2s-17.2s: ~38 (vertical prime pearls)
      // 17.2s-23.6s: 38 -> 125 (coiling Archimedean spiral)
      // 23.6s-28.0s: 125 -> 480 (expanding tight spiral)
      // 28.0s-51.0s: 480 -> 340,000 (20 arms -> 280 starburst rays -> golden cosmic pinwheel)
      let viewRadius: number;
      if (t < 17.2) {
        viewRadius = 38;
      } else if (t < 23.6) {
        const u = (t - 17.2) / 6.4;
        viewRadius = 38 * Math.pow(125 / 38, smoothstep(0, 1, u));
      } else if (t < 28.0) {
        const u = (t - 23.6) / 4.4;
        viewRadius = 125 * Math.pow(480 / 125, u);
      } else {
        const u = (t - 28.0) / (SEQUENCE_TOTAL_DURATION - 28.0);
        viewRadius = 480 * Math.pow(340000 / 480, Math.pow(u, 1.04));
      }

      // Camera stays at a rock-solid canonical distance (z = 48); scale coverage to fill widescreen desktop edges cleanly
      const halfWorldH = 48 * tanHalfFov;
      const scale = halfWorldH / viewRadius;
      const aspectCoverage = Math.max(1.95, this.camera.aspect * 1.48);
      const maxVisibleN = Math.min(MAX_SUPPORTED_N, Math.max(180, viewRadius * aspectCoverage));

      // Continuous spiral guide thread fades smoothly out between 26.2s and 28.8s (matching 00:27-00:29)
      const trackOpacity = 0.36 * (1.0 - smoothstep(26.2, 28.8, t));

      // Subtle vertical centering during vertical prime line (16.2s-18.5s), gliding to origin (0,0,0) as spiral coils
      const centerShiftY = (1.0 - smoothstep(16.8, 19.6, t)) * (halfWorldH * 0.55);

      const elev3D =
        this.config.projection === '2d'
          ? 0
          : Math.max(0, (this.config.curveHeight - 1.0) * 0.55) * smoothstep(22, 32, t);

      this.currentPolarCoil = coil;
      this.currentPolarScale = scale;
      this.currentPolarMaxN = maxVisibleN;
      this.currentPolarElev = elev3D;

      if (this.polarPointsMat) {
        this.polarPointsMat.uniforms.uCoil.value = coil;
        this.polarPointsMat.uniforms.uScale.value = scale;
        this.polarPointsMat.uniforms.uMaxVisibleN.value = maxVisibleN;
        this.polarPointsMat.uniforms.uElevation3D.value = elev3D;
        this.polarPointsMat.uniforms.uPointSize.value = this.config.pointSize;
        this.polarPointsMat.uniforms.uOpacity.value = 1.0;
      }
      if (this.coilTrackMat && this.coilTrackLine) {
        this.coilTrackMat.uniforms.uCoil.value = coil;
        this.coilTrackMat.uniforms.uScale.value = scale;
        this.coilTrackMat.uniforms.uElevation3D.value = elev3D;
        this.coilTrackMat.uniforms.uOpacity.value = trackOpacity;
        this.coilTrackLine.visible = trackOpacity > 0.004;
      }

      if (!this.userOverrodeSequenceCam) {
        this.targetLookAt.set(0, centerShiftY, 0);
        this.targetCamPos.set(0, centerShiftY, 48);
        if (snapCamera || t < 16.35) {
          this.camera.position.copy(this.targetCamPos);
          this.controls.target.copy(this.targetLookAt);
          this.controls.update();
        } else {
          this.camera.position.lerp(this.targetCamPos, 0.16);
          this.controls.target.lerp(this.targetLookAt, 0.16);
        }
      }

      this.reportSequenceStats(Math.min(MAX_SUPPORTED_N, Math.round(viewRadius)), 0);
    }
  }

  private reportSequenceStats(effectiveN: number, curveCount: number): void {
    const bucketN = effectiveN < 100 ? effectiveN : Math.round(effectiveN / 25) * 25;
    if (bucketN === this.lastReportedSeqStatsN) return;
    this.lastReportedSeqStatsN = bucketN;

    const clamped = Math.max(10, Math.min(MAX_SUPPORTED_N, effectiveN));
    const sub = computePrimeSieve(clamped);
    const totalPrimes = sub.primes.length;
    this.callbacks.onStatsChange({
      maxN: clamped,
      totalPrimes,
      displayedPrimes: totalPrimes,
      density: (totalPrimes / clamped) * 100,
      pntEstimate: clamped / Math.log(clamped),
      curveCount,
    });
  }

  public updateConfig(next: VisualizationConfig): void {
    const prev = this.config;
    this.config = { ...next };

    const needsSieve = next.maxN !== prev.maxN;
    if (needsSieve) {
      this.sieve = computePrimeSieve(next.maxN);
    }

    const storyChanged = next.storyMode !== prev.storyMode;
    const modeChanged = next.mode !== prev.mode;
    const projChanged = next.projection !== prev.projection;
    const qualityChanged = next.quality !== prev.quality;

    if (storyChanged && next.storyMode) {
      this.userOverrodeSequenceCam = false;
      this.rootGroup.rotation.set(0, 0, 0);
      this.lastReportedSeqStatsN = -1;
    }

    if (qualityChanged) {
      const pr = this.getEffectivePixelRatio();
      this.renderer.setPixelRatio(pr);
      if (this.composer) this.composer.setPixelRatio(pr);
      this.handleResize();
    }

    const needsRebuild =
      storyChanged ||
      needsSieve ||
      modeChanged ||
      projChanged ||
      qualityChanged ||
      next.maxPrimesDisplayed !== prev.maxPrimesDisplayed ||
      next.connectionRule !== prev.connectionRule ||
      next.curveDensity !== prev.curveDensity ||
      next.connectionDistance !== prev.connectionDistance ||
      next.curveHeight !== prev.curveHeight ||
      next.spiralRadius !== prev.spiralRadius ||
      next.theme !== prev.theme ||
      next.showComposites !== prev.showComposites ||
      next.showConnections !== prev.showConnections;

    if (needsRebuild) {
      this.rebuildActiveModeGeometry((modeChanged || projChanged) && !needsSieve && !storyChanged);
    }

    if (this.primeMaterial) this.primeMaterial.uniforms.uPointSize.value = next.pointSize;
    if (this.compositeMaterial) this.compositeMaterial.uniforms.uPointSize.value = next.pointSize;
    if (this.polarPointsMat) this.polarPointsMat.uniforms.uPointSize.value = next.pointSize;
    if (this.sieveAxisPrimesMat) this.sieveAxisPrimesMat.uniforms.uPointSize.value = next.pointSize;
    if (this.sieveTipMat) this.sieveTipMat.uniforms.uPointSize.value = next.pointSize;
    if (this.curveMaterial) this.curveMaterial.uniforms.uLineThickness.value = next.lineThickness;
    if (this.sieveWaveMat) this.sieveWaveMat.uniforms.uLineThickness.value = next.lineThickness;

    if (!next.storyMode && (modeChanged || projChanged || storyChanged)) {
      this.applyCameraPreset(next.mode, next.projection, false);
    } else if (next.storyMode && storyChanged) {
      this.applySequenceFrame(this.sequenceTime, true);
    }

    if (!next.showLabels && this.labelCtx) {
      this.labelCtx.clearRect(0, 0, this.labelCanvas.width, this.labelCanvas.height);
    }
  }

  public restartAnimation(): void {
    if (this.config.storyMode) {
      this.sequenceTime = 0;
      this.userOverrodeSequenceCam = false;
      this.lastReportedSeqTime = -1;
      this.lastReportedSeqStatsN = -1;
      this.applySequenceFrame(0, true);
      this.callbacks.onSequenceTimeChange(0);
    } else {
      this.progress = 0.0;
      this.lastReportedProgress = 0;
      this.callbacks.onProgressChange(0);
    }
  }

  public setProgress(value: number): void {
    const clamped = THREE.MathUtils.clamp(value, 0, 1);
    if (this.config.storyMode) {
      this.sequenceTime = clamped * SEQUENCE_TOTAL_DURATION;
      this.lastReportedSeqTime = this.sequenceTime;
      this.applySequenceFrame(this.sequenceTime, !this.userOverrodeSequenceCam);
      this.callbacks.onSequenceTimeChange(this.sequenceTime);
    } else {
      this.progress = clamped;
      this.lastReportedProgress = clamped;
      this.callbacks.onProgressChange(clamped);
    }
  }

  public resetCamera(): void {
    this.rootGroup.rotation.set(0, 0, 0);
    if (this.config.storyMode) {
      this.userOverrodeSequenceCam = false;
      this.applySequenceFrame(this.sequenceTime, false);
      this.cameraAnimating = true;
    } else {
      this.applyCameraPreset(this.config.mode, this.config.projection, false);
    }
  }

  public focusSelectedPrime(): void {
    if (this.selectedPrimeValue < 2) return;
    if (!this.computePrimeWorldPos(this.selectedPrimeValue, _pt)) return;

    this.targetLookAt.copy(_pt);
    _camOffset.subVectors(this.camera.position, this.controls.target);
    const currentDist = Math.max(6, Math.min(22, _camOffset.length() * 0.42));
    if (_camOffset.lengthSq() < 0.01) _camOffset.set(0, 0.25, 1);
    _camOffset.normalize().multiplyScalar(currentDist);
    this.targetCamPos.copy(_pt).add(_camOffset);
    this.cameraAnimating = true;
  }

  public selectPrimeByValue(primeValue: number): void {
    const activeSieve = this.config.storyMode || this.usesPolarGpuEngine() ? this.fullSieve : this.sieve;
    if (primeValue < 2 || primeValue > activeSieve.maxN || activeSieve.isPrime[primeValue] !== 1) {
      return;
    }
    this.selectedPrimeValue = primeValue;
    const idx = activeSieve.primeIndex[primeValue] - 1;
    this.selectedPrimeArrayIdx = idx;
    this.syncSelectionUniforms();

    const pos = new THREE.Vector3();
    this.computePrimeWorldPos(primeValue, pos);
    const info = inspectPrime(primeValue, activeSieve, { x: pos.x, y: pos.y, z: pos.z });
    this.callbacks.onPrimeSelect(info);
  }

  public clearPrimeSelection(): void {
    this.selectedPrimeValue = -1;
    this.selectedPrimeArrayIdx = -1;
    this.syncSelectionUniforms();
    this.callbacks.onPrimeSelect(null);
  }

  private syncSelectionUniforms(): void {
    if (this.primeMaterial) {
      this.primeMaterial.uniforms.uSelectedIndex.value = this.selectedPrimeArrayIdx;
      this.primeMaterial.uniforms.uHoveredIndex.value = this.hoveredPrimeArrayIdx;
    }
    if (this.polarPointsMat) {
      this.polarPointsMat.uniforms.uSelectedIndex.value = this.selectedPrimeArrayIdx;
      this.polarPointsMat.uniforms.uHoveredIndex.value = this.hoveredPrimeArrayIdx;
    }
    if (this.sieveAxisPrimesMat) {
      this.sieveAxisPrimesMat.uniforms.uSelectedIndex.value = this.selectedPrimeArrayIdx;
      this.sieveAxisPrimesMat.uniforms.uHoveredIndex.value = this.hoveredPrimeArrayIdx;
    }
  }

  private computePrimeWorldPos(primeValue: number, out: THREE.Vector3): boolean {
    this.rootGroup.updateMatrixWorld();
    if (this.sieveGroup.visible && this.sieveWaveMeta) {
      out.set(0, primeValue * this.sieveWaveMeta.unitScale + this.sieveWaveMeta.yOffset, 0);
      out.applyMatrix4(this.rootGroup.matrixWorld);
      return true;
    }
    if (this.polarGroup.visible) {
      const rScaled = primeValue * this.currentPolarScale;
      const angle = this.currentPolarCoil * primeValue;
      const z3d =
        this.currentPolarElev *
        (Math.cos(Math.min(rScaled * 0.09, 2.2)) * 2.2 + ((primeValue % 6) - 2.5) * 0.12);
      out.set(rScaled * Math.sin(angle), rScaled * Math.cos(angle), z3d);
      out.applyMatrix4(this.rootGroup.matrixWorld);
      return true;
    }
    if (this.standardGroup.visible && this.primeData) {
      const idx = this.sieve.primeIndex[primeValue] - 1;
      if (idx >= 0 && idx < this.primeData.count) {
        const i3 = idx * 3;
        out.set(
          this.primeData.positions[i3],
          this.primeData.positions[i3 + 1],
          this.primeData.positions[i3 + 2]
        );
        out.applyMatrix4(this.rootGroup.matrixWorld);
        return true;
      }
    }
    return false;
  }

  private applyCameraPreset(
    mode: VisualizationMode,
    projection: ProjectionMode,
    immediate: boolean
  ): void {
    const r = this.config.spiralRadius;
    this.targetLookAt.set(0, 0, 0);

    if (projection === '2d') {
      if (mode === 'prime-connections') {
        this.targetLookAt.set(r * 0.38, 0, 0);
        this.targetCamPos.set(r * 0.38, 0, r * 2.55);
      } else {
        this.targetCamPos.set(0, 0, r * 2.45);
      }
    } else {
      switch (mode) {
        case 'number-line':
          this.targetCamPos.set(r * 0.2, 0, r * 2.45);
          break;
        case 'prime-connections':
          this.targetLookAt.set(r * 0.35, 0, 0);
          this.targetCamPos.set(r * 0.72, r * 0.12, r * 2.35);
          break;
        case 'spiral':
          this.targetCamPos.set(0, 0, r * 2.25);
          break;
        case 'radial':
          this.targetCamPos.set(0, 0, r * 2.15);
          break;
        case 'galaxy':
          this.targetCamPos.set(r * 1.15, r * 0.72, r * 1.85);
          break;
        case 'combined':
          this.targetCamPos.set(r * 1.28, r * 0.35, r * 2.15);
          break;
      }
    }

    if (immediate) {
      this.camera.position.copy(this.targetCamPos);
      this.controls.target.copy(this.targetLookAt);
      this.controls.update();
      this.cameraAnimating = false;
    } else {
      this.cameraAnimating = true;
    }
  }

  private easeOutCubic(t: number): number {
    const inv = 1 - THREE.MathUtils.clamp(t, 0, 1);
    return 1 - inv * inv * inv;
  }

  private handleResize(): void {
    if (this.isDisposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    const pr = this.getEffectivePixelRatio();

    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();

    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(width, height);

    if (this.composer) {
      this.composer.setPixelRatio(pr);
      this.composer.setSize(width, height);
    }
    if (this.bloomPass) {
      const bloomScale = this.isMobile ? 0.5 : 1.0;
      this.bloomPass.resolution.set(
        Math.max(1, width * bloomScale),
        Math.max(1, height * bloomScale)
      );
    }

    if (this.curveMaterial) {
      this.curveMaterial.uniforms.uResolution.value.set(width * pr, height * pr);
      this.curveMaterial.uniforms.uPixelRatio.value = pr;
    }
    if (this.sieveWaveMat) {
      this.sieveWaveMat.uniforms.uResolution.value.set(width * pr, height * pr);
      this.sieveWaveMat.uniforms.uPixelRatio.value = pr;
    }
    if (this.primeMaterial) this.primeMaterial.uniforms.uPixelRatio.value = pr;
    if (this.compositeMaterial) this.compositeMaterial.uniforms.uPixelRatio.value = pr;
    if (this.polarPointsMat) this.polarPointsMat.uniforms.uPixelRatio.value = pr;
    if (this.sieveAxisPrimesMat) this.sieveAxisPrimesMat.uniforms.uPixelRatio.value = pr;
    if (this.sieveTipMat) this.sieveTipMat.uniforms.uPixelRatio.value = pr;
    if (this.ambientDustMaterial) this.ambientDustMaterial.uniforms.uPixelRatio.value = pr;

    this.syncLabelCanvasSize();
  }

  private syncLabelCanvasSize(): void {
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.labelCanvas.width = Math.floor(width * dpr);
    this.labelCanvas.height = Math.floor(height * dpr);
    this.labelCanvas.style.width = `${width}px`;
    this.labelCanvas.style.height = `${height}px`;
  }

  private handlePointerDown(e: PointerEvent): void {
    this.pointerDownPos = { x: e.clientX, y: e.clientY, time: performance.now() };
    this.isPointerDragging = true;
    if (e.pointerType !== 'touch') {
      this.renderer.domElement.style.cursor = 'grabbing';
    }
  }

  private handlePointerUp(e: PointerEvent): void {
    const wasDragging = this.isPointerDragging;
    this.isPointerDragging = false;
    if (e.pointerType !== 'touch') {
      this.renderer.domElement.style.cursor =
        this.hoveredPrimeArrayIdx !== -1 ? 'pointer' : 'grab';
    }
    if (!wasDragging) return;
    const dx = e.clientX - this.pointerDownPos.x;
    const dy = e.clientY - this.pointerDownPos.y;
    const dt = performance.now() - this.pointerDownPos.time;
    if (dx * dx + dy * dy > 49 || dt > 450) return;

    const hit = this.pickPrimeAtClient(e.clientX, e.clientY);
    if (hit !== null) {
      this.selectPrimeByValue(hit.primeValue);
    }
  }

  private handleDblClick(e: MouseEvent): void {
    const hit = this.pickPrimeAtClient(e.clientX, e.clientY);
    if (hit !== null) {
      this.selectPrimeByValue(hit.primeValue);
      this.focusSelectedPrime();
    } else {
      this.resetCamera();
    }
  }

  private handlePointerMove(e: PointerEvent): void {
    if (e.pointerType === 'touch' || this.isPointerDragging) return;
    const now = performance.now();
    if (now - this.lastHoverRaycast < 45) return;
    this.lastHoverRaycast = now;

    const hit = this.pickPrimeAtClient(e.clientX, e.clientY);
    const nextIdx = hit ? hit.arrayIdx : -1;
    if (nextIdx !== this.hoveredPrimeArrayIdx) {
      this.hoveredPrimeArrayIdx = nextIdx;
      this.syncSelectionUniforms();
      this.renderer.domElement.style.cursor = nextIdx !== -1 ? 'pointer' : 'grab';
    }
  }

  private pickPrimeAtClient(
    clientX: number,
    clientY: number
  ): { primeValue: number; arrayIdx: number } | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;

    _ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    _ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    _raycaster.setFromCamera(_ndc, this.camera);

    const ray = _raycaster.ray;
    this.rootGroup.updateMatrixWorld();
    const worldMat = this.rootGroup.matrixWorld;
    const angularTol = (this.isMobile ? 0.032 : 0.022) * (0.75 + this.config.pointSize * 0.25);

    let bestPrime = -1;
    let bestIdx = -1;
    let bestScore = Infinity;

    if (this.sieveGroup.visible && this.sieveWaveMeta) {
      const { activePrimes, unitScale, yOffset } = this.sieveWaveMeta;
      const waveLimit = this.sieveAxisPrimesMat
        ? (this.sieveAxisPrimesMat.uniforms.uWaveTime.value as number)
        : Infinity;

      for (let i = 0; i < activePrimes.length; i++) {
        const p = activePrimes[i];
        if (p > waveLimit + 0.1) break;
        _pt.set(0, p * unitScale + yOffset, 0).applyMatrix4(worldMat);
        const depth = ray.origin.distanceTo(_pt);
        if (depth < 0.2) continue;
        ray.closestPointToPoint(_pt, _closest);
        const err = _closest.distanceTo(_pt) / depth;
        if (err < angularTol && err < bestScore) {
          bestScore = err;
          bestPrime = p;
          bestIdx = i;
        }
      }
    } else if (this.polarGroup.visible) {
      const primes = this.fullSieve.primes;
      const maxVis = this.currentPolarMaxN;
      const coil = this.currentPolarCoil;
      const scale = this.currentPolarScale;
      const elev = this.currentPolarElev;

      for (let i = 0; i < primes.length; i++) {
        const p = primes[i];
        if (p > maxVis) break;
        const rScaled = p * scale;
        const angle = coil * p;
        const z3d = elev * (Math.cos(Math.min(rScaled * 0.09, 2.2)) * 2.2 + ((p % 6) - 2.5) * 0.12);
        _pt.set(rScaled * Math.sin(angle), rScaled * Math.cos(angle), z3d).applyMatrix4(worldMat);

        const depth = ray.origin.distanceTo(_pt);
        if (depth < 0.2) continue;
        ray.closestPointToPoint(_pt, _closest);
        const err = _closest.distanceTo(_pt) / depth;
        if (err < angularTol && err < bestScore) {
          bestScore = err;
          bestPrime = p;
          bestIdx = i;
        }
      }
    } else if (this.standardGroup.visible && this.primeData) {
      const { positions, primeValues, reveals, count } = this.primeData;
      const prevPos = this.prevPrimePositions;
      const morphM = this.easeOutCubic(this.morphProgress);

      for (let i = 0; i < count; i++) {
        if (reveals[i] > this.progress + 0.01) continue;
        const i3 = i * 3;
        if (prevPos && morphM < 0.999) {
          _pt.set(
            THREE.MathUtils.lerp(prevPos[i3], positions[i3], morphM),
            THREE.MathUtils.lerp(prevPos[i3 + 1], positions[i3 + 1], morphM),
            THREE.MathUtils.lerp(prevPos[i3 + 2], positions[i3 + 2], morphM)
          );
        } else {
          _pt.set(positions[i3], positions[i3 + 1], positions[i3 + 2]);
        }
        _pt.applyMatrix4(worldMat);

        const depth = ray.origin.distanceTo(_pt);
        if (depth < 0.2) continue;
        ray.closestPointToPoint(_pt, _closest);
        const err = _closest.distanceTo(_pt) / depth;
        if (err < angularTol && err < bestScore) {
          bestScore = err;
          bestPrime = primeValues[i];
          bestIdx = i;
        }
      }
    }

    return bestPrime !== -1 ? { primeValue: bestPrime, arrayIdx: bestIdx } : null;
  }

  private handleContextLost(event: Event): void {
    event.preventDefault();
    this.callbacks.onContextLost(true);
  }

  private handleContextRestored(): void {
    this.callbacks.onContextLost(false);
    this.rebuildActiveModeGeometry(false);
  }

  /**
   * Renders crisp classic mathematical serif numerals along the vertical ruler (00:00-00:05)
   * or smartly culled prime labels in interactive 3D modes.
   */
  private renderLabelsOverlay(): void {
    const ctx = this.labelCtx;
    if (!ctx) return;

    const w = this.labelCanvas.width;
    const h = this.labelCanvas.height;
    ctx.clearRect(0, 0, w, h);
    if (!this.config.showLabels) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.rootGroup.updateMatrixWorld();
    const worldMat = this.rootGroup.matrixWorld;

    // 1. Vertical Number Line Serif Numerals (frames 00:00-00:05 & Sieve Waves / Number Line)
    if (this.sieveGroup.visible && this.sieveWaveMeta) {
      const { unitScale, yOffset, maxWaveN } = this.sieveWaveMeta;
      const waveTime = this.sieveAxisPrimesMat
        ? (this.sieveAxisPrimesMat.uniforms.uWaveTime.value as number)
        : maxWaveN;

      // Measure pixel spacing between consecutive integers to pick clean label step & fade
      _proj.set(0, yOffset, 0).applyMatrix4(worldMat).project(this.camera);
      const y0Px = (-_proj.y * 0.5 + 0.5) * h;
      _proj.set(0, unitScale + yOffset, 0).applyMatrix4(worldMat).project(this.camera);
      const y1Px = (-_proj.y * 0.5 + 0.5) * h;
      const pxPerUnit = Math.abs(y0Px - y1Px);

      if (pxPerUnit < 4.5 * dpr) return; // Zoomed far out like 00:06-00:15 -> cleanly hide dense labels

      const labelStep =
        pxPerUnit > 24 * dpr ? 1 : pxPerUnit > 12 * dpr ? 2 : pxPerUnit > 7 * dpr ? 5 : 10;
      const labelAlpha = smoothstep(4.5 * dpr, 10 * dpr, pxPerUnit);

      ctx.textBaseline = 'middle';
      ctx.textAlign = 'right';
      const fontSize = Math.round(
        THREE.MathUtils.clamp(pxPerUnit * 0.36, 9 * dpr, 17 * dpr)
      );
      ctx.font = `500 ${fontSize}px "Cormorant Garamond", Georgia, serif`;

      const maxLabelN = Math.min(Math.ceil(maxWaveN * 1.45), 140);
      for (let n = 0; n <= maxLabelN; n += labelStep) {
        _proj.set(0, n * unitScale + yOffset, 0).applyMatrix4(worldMat).project(this.camera);
        if (_proj.z < -1 || _proj.z > 1) continue;
        const sx = (_proj.x * 0.5 + 0.5) * w;
        const sy = (-_proj.y * 0.5 + 0.5) * h;
        if (sy < 20 * dpr || sy > h - 64 * dpr || sx < 26 * dpr || sx > w - 14 * dpr) continue;

        const isPrime = n >= 2 && this.fullSieve.isPrime[n] === 1;
        const discovered = n <= waveTime + 0.05;
        if (isPrime && discovered) {
          ctx.fillStyle = `rgba(255, 255, 255, ${(0.95 * labelAlpha).toFixed(3)})`;
        } else if (n === 0 || n === 1 || discovered) {
          ctx.fillStyle = `rgba(148, 163, 184, ${(0.52 * labelAlpha).toFixed(3)})`;
        } else {
          ctx.fillStyle = `rgba(226, 232, 240, ${(0.82 * labelAlpha).toFixed(3)})`;
        }
        ctx.fillText(String(n), sx - 13 * dpr, sy);
      }
      return;
    }

    // 2. Clean selected/hovered prime label in Polar Starburst or Video Acts II/III
    if (this.polarGroup.visible) {
      if (this.config.storyMode && this.selectedPrimeValue < 2) return;
      const primes = this.fullSieve.primes;
      const maxLabels = this.config.storyMode ? 2 : this.isMobile ? 20 : 34;
      const candidates: number[] = [];

      if (this.selectedPrimeArrayIdx >= 0) candidates.push(this.selectedPrimeArrayIdx);
      if (
        this.hoveredPrimeArrayIdx >= 0 &&
        this.hoveredPrimeArrayIdx !== this.selectedPrimeArrayIdx
      ) {
        candidates.push(this.hoveredPrimeArrayIdx);
      }

      if (!this.config.storyMode && this.currentPolarMaxN <= 1200) {
        for (let i = 0; i < primes.length && candidates.length < maxLabels * 2; i++) {
          if (primes[i] > this.currentPolarMaxN) break;
          if (i !== this.selectedPrimeArrayIdx && i !== this.hoveredPrimeArrayIdx) {
            candidates.push(i);
          }
        }
      }

      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      const placed: Array<{ x: number; y: number }> = [];
      const minDistSq = Math.pow(36 * dpr, 2);
      let drawn = 0;

      for (let k = 0; k < candidates.length && drawn < maxLabels; k++) {
        const idx = candidates[k];
        const p = primes[idx];
        if (!p || p > this.currentPolarMaxN) continue;
        const rScaled = p * this.currentPolarScale;
        const ang = this.currentPolarCoil * p;
        const z3d =
          this.currentPolarElev *
          (Math.cos(Math.min(rScaled * 0.09, 2.2)) * 2.2 + ((p % 6) - 2.5) * 0.12);
        _proj.set(rScaled * Math.sin(ang), rScaled * Math.cos(ang), z3d).applyMatrix4(worldMat).project(this.camera);
        if (_proj.z < -1 || _proj.z > 1) continue;

        const sx = (_proj.x * 0.5 + 0.5) * w;
        const sy = (-_proj.y * 0.5 + 0.5) * h;
        if (sx < 20 * dpr || sx > w - 34 * dpr || sy < 42 * dpr || sy > h - 100 * dpr) continue;

        const isPriority = idx === this.selectedPrimeArrayIdx || idx === this.hoveredPrimeArrayIdx;
        if (!isPriority) {
          let collides = false;
          for (let j = 0; j < placed.length; j++) {
            const dx = placed[j].x - sx;
            const dy = placed[j].y - sy;
            if (dx * dx + dy * dy < minDistSq) {
              collides = true;
              break;
            }
          }
          if (collides) continue;
        }

        placed.push({ x: sx, y: sy });
        drawn++;
        ctx.font = isPriority
          ? `600 ${Math.round(10 * dpr)}px "JetBrains Mono", monospace`
          : `500 ${Math.round(8.8 * dpr)}px "JetBrains Mono", monospace`;
        ctx.fillStyle = isPriority ? 'rgba(255,255,255,0.98)' : 'rgba(203,213,225,0.68)';
        ctx.fillText(String(p), sx + 7 * dpr, sy - 5 * dpr);
      }
      return;
    }

    // 3. Standard 3D mode prime labels
    if (!this.standardGroup.visible || !this.primeData || this.primeData.count === 0) return;

    const { positions, primeValues, reveals, count } = this.primeData;
    const prevPos = this.prevPrimePositions;
    const morphM = this.easeOutCubic(this.morphProgress);

    const maxLabels = this.isMobile ? 26 : 42;
    const candidates: number[] = [];
    if (this.selectedPrimeArrayIdx >= 0 && this.selectedPrimeArrayIdx < count) {
      candidates.push(this.selectedPrimeArrayIdx);
    }
    if (
      this.hoveredPrimeArrayIdx >= 0 &&
      this.hoveredPrimeArrayIdx < count &&
      this.hoveredPrimeArrayIdx !== this.selectedPrimeArrayIdx
    ) {
      candidates.push(this.hoveredPrimeArrayIdx);
    }

    const stride = Math.max(1, Math.floor(count / (maxLabels * 2.2)));
    for (let i = 0; i < count && candidates.length < maxLabels * 3; i += i < 16 ? 1 : stride) {
      if (i !== this.selectedPrimeArrayIdx && i !== this.hoveredPrimeArrayIdx) {
        candidates.push(i);
      }
    }

    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    const placed: Array<{ x: number; y: number }> = [];
    const minDistSq = Math.pow(38 * dpr, 2);
    let drawn = 0;

    for (let k = 0; k < candidates.length && drawn < maxLabels; k++) {
      const idx = candidates[k];
      if (reveals[idx] > this.progress) continue;
      const i3 = idx * 3;
      if (prevPos && morphM < 0.999) {
        _proj.set(
          THREE.MathUtils.lerp(prevPos[i3], positions[i3], morphM),
          THREE.MathUtils.lerp(prevPos[i3 + 1], positions[i3 + 1], morphM),
          THREE.MathUtils.lerp(prevPos[i3 + 2], positions[i3 + 2], morphM)
        );
      } else {
        _proj.set(positions[i3], positions[i3 + 1], positions[i3 + 2]);
      }

      _proj.applyMatrix4(worldMat).project(this.camera);
      if (_proj.z < -1 || _proj.z > 1) continue;

      const sx = (_proj.x * 0.5 + 0.5) * w;
      const sy = (-_proj.y * 0.5 + 0.5) * h;
      if (sx < 20 * dpr || sx > w - 34 * dpr || sy < 42 * dpr || sy > h - 100 * dpr) continue;

      const isPriority = idx === this.selectedPrimeArrayIdx || idx === this.hoveredPrimeArrayIdx;
      if (!isPriority) {
        let collides = false;
        for (let j = 0; j < placed.length; j++) {
          const dx = placed[j].x - sx;
          const dy = placed[j].y - sy;
          if (dx * dx + dy * dy < minDistSq) {
            collides = true;
            break;
          }
        }
        if (collides) continue;
      }

      placed.push({ x: sx, y: sy });
      drawn++;
      ctx.font = isPriority
        ? `600 ${Math.round(10 * dpr)}px "JetBrains Mono", monospace`
        : `500 ${Math.round(8.8 * dpr)}px "JetBrains Mono", monospace`;
      ctx.fillStyle = isPriority ? 'rgba(255,255,255,0.98)' : 'rgba(203,213,225,0.68)';
      ctx.fillText(String(primeValues[idx]), sx + 7 * dpr, sy - 5 * dpr);
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.isDisposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private startLoop(): void {
    const tick = () => {
      if (this.isDisposed) return;

      const now = performance.now();
      const rawDt = Math.min(0.1, Math.max(0.001, (now - this.lastTimeMs) / 1000));
      this.lastTimeMs = now;
      this.elapsedTime += rawDt;

      // Adaptive performance downgrade on real mobile GPUs if needed
      if (!this.isSoftwareGl && this.config.quality === 'auto') {
        this.fpsAccum += rawDt;
        this.fpsFrames++;
        if (this.fpsFrames >= 80) {
          const avgFps = this.fpsFrames / Math.max(0.001, this.fpsAccum);
          this.fpsAccum = 0;
          this.fpsFrames = 0;
          if (avgFps < 25 && this.autoQualityTier !== 'performance') {
            this.autoQualityTier = this.autoQualityTier === 'high' ? 'balanced' : 'performance';
            this.rebuildActiveModeGeometry(false);
          }
        }
      }

      if (this.config.storyMode) {
        // Advance faithful 51-second 3-act Video Sequence
        if (this.config.isPlaying && this.sequenceTime < SEQUENCE_TOTAL_DURATION) {
          this.sequenceTime = Math.min(
            SEQUENCE_TOTAL_DURATION,
            this.sequenceTime + rawDt * this.config.animationSpeed
          );
        }
        this.applySequenceFrame(this.sequenceTime, false);

        if (
          Math.abs(this.sequenceTime - this.lastReportedSeqTime) > 0.08 ||
          (this.sequenceTime >= SEQUENCE_TOTAL_DURATION &&
            this.lastReportedSeqTime < SEQUENCE_TOTAL_DURATION)
        ) {
          this.lastReportedSeqTime = this.sequenceTime;
          this.callbacks.onSequenceTimeChange(this.sequenceTime);
          this.callbacks.onProgressChange(this.sequenceTime / SEQUENCE_TOTAL_DURATION);
        }
      } else {
        // Interactive standalone mode progression
        if (this.config.isPlaying && this.progress < 1.0) {
          const rate = 0.075 * this.config.animationSpeed;
          this.progress = Math.min(1.0, this.progress + rawDt * rate);
        }

        if (
          Math.abs(this.progress - this.lastReportedProgress) > 0.012 ||
          (this.progress === 1 && this.lastReportedProgress !== 1)
        ) {
          this.lastReportedProgress = this.progress;
          this.callbacks.onProgressChange(this.progress);
        }

        if (this.usesSieveWaveEngine() && this.sieveWaveMeta) {
          const maxN = this.sieveWaveMeta.maxWaveN;
          const waveTime = 2 + Math.pow(this.progress, 1.35) * Math.max(2, maxN - 2);
          if (this.sieveWaveMat) {
            this.sieveWaveMat.uniforms.uWaveTime.value = waveTime;
            this.sieveWaveMat.uniforms.uFadeSpan.value = Math.max(26, waveTime * 0.56);
          }
          if (this.sieveAxisPrimesMat) {
            this.sieveAxisPrimesMat.uniforms.uWaveTime.value = waveTime;
          }
          this.updateSieveTips(waveTime, this.config.showConnections ? 1.0 : 0.0);
        } else if (this.usesPolarGpuEngine()) {
          this.syncInteractivePolarUniforms();
        } else {
          if (this.morphProgress < 1.0) {
            this.morphProgress = Math.min(1.0, this.morphProgress + rawDt * 1.25);
          }
          const easedMorph = this.easeOutCubic(this.morphProgress);

          if (this.primeMaterial) {
            this.primeMaterial.uniforms.uMorph.value = easedMorph;
            this.primeMaterial.uniforms.uProgress.value = this.progress;
            this.primeMaterial.uniforms.uTime.value = this.elapsedTime;
          }
          if (this.compositeMaterial) {
            this.compositeMaterial.uniforms.uProgress.value = this.progress;
          }
          if (this.curveMaterial) {
            this.curveMaterial.uniforms.uProgress.value = this.progress;
            this.curveMaterial.uniforms.uMorphAlpha.value = smoothstep(0.35, 1.0, easedMorph);
          }
        }

        // Gentle orbital rotation in 3D Galaxy & Combined modes
        if (
          this.config.isPlaying &&
          this.config.projection === '3d' &&
          !this.cameraAnimating &&
          (this.config.mode === 'galaxy' || this.config.mode === 'combined')
        ) {
          this.rootGroup.rotation.y += rawDt * 0.045 * Math.min(1.5, this.config.animationSpeed);
        } else if (
          this.config.projection === '2d' ||
          this.config.mode === 'number-line' ||
          this.config.mode === 'prime-connections'
        ) {
          this.rootGroup.rotation.y = THREE.MathUtils.damp(this.rootGroup.rotation.y, 0, 5.0, rawDt);
        }
      }

      if (this.originBeacon.visible) {
        this.originBeacon.children[0].rotation.y += rawDt * 0.4;
        this.originBeacon.children[1].rotation.z -= rawDt * 0.25;
        this.originBeacon.children[2].rotation.x += rawDt * 0.18;
      }

      if (this.ambientDustMaterial) {
        this.ambientDustMaterial.uniforms.uTime.value = this.elapsedTime;
      }

      if (this.cameraAnimating) {
        const lambda = 4.6;
        this.camera.position.x = THREE.MathUtils.damp(
          this.camera.position.x,
          this.targetCamPos.x,
          lambda,
          rawDt
        );
        this.camera.position.y = THREE.MathUtils.damp(
          this.camera.position.y,
          this.targetCamPos.y,
          lambda,
          rawDt
        );
        this.camera.position.z = THREE.MathUtils.damp(
          this.camera.position.z,
          this.targetCamPos.z,
          lambda,
          rawDt
        );
        this.controls.target.x = THREE.MathUtils.damp(
          this.controls.target.x,
          this.targetLookAt.x,
          lambda,
          rawDt
        );
        this.controls.target.y = THREE.MathUtils.damp(
          this.controls.target.y,
          this.targetLookAt.y,
          lambda,
          rawDt
        );
        this.controls.target.z = THREE.MathUtils.damp(
          this.controls.target.z,
          this.targetLookAt.z,
          lambda,
          rawDt
        );

        if (
          this.camera.position.distanceToSquared(this.targetCamPos) < 0.04 &&
          this.controls.target.distanceToSquared(this.targetLookAt) < 0.01
        ) {
          this.cameraAnimating = false;
        }
      }

      this.controls.update();

      const useBloom = !this.isSoftwareGl && this.composer && this.getBudgets().bloom;
      if (useBloom && this.composer) {
        this.composer.render();
      } else {
        this.renderer.render(this.scene, this.camera);
      }

      this.renderLabelsOverlay();

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    tick();
  }

  public dispose(): void {
    this.isDisposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('resize', this.handleResizeBound);
    window.removeEventListener('pointerup', this.handlePointerUpBound);
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;

    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.handlePointerDownBound);
    dom.removeEventListener('pointermove', this.handlePointerMoveBound);
    dom.removeEventListener('dblclick', this.handleDblClickBound);
    dom.removeEventListener('webglcontextlost', this.handleContextLostBound);
    dom.removeEventListener('webglcontextrestored', this.handleContextRestoredBound);

    this.controls.dispose();

    const disposeGroup = (grp: THREE.Group) => {
      grp.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.Points || obj instanceof THREE.Line) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material.dispose();
        }
      });
    };

    disposeGroup(this.rootGroup);
    if (this.ambientDust) this.ambientDust.geometry.dispose();
    if (this.ambientDustMaterial) this.ambientDustMaterial.dispose();
    if (this.envTexture) this.envTexture.dispose();
    if (this.composer) this.composer.dispose();
    this.renderer.dispose();

    if (dom.parentElement === this.container) {
      this.container.removeChild(dom);
    }
  }
}
