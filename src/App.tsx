import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  PrimeDatasetStats,
  PrimeInfo,
  VisualizationConfig,
} from './types/visualization';
import { MODE_DEFINITIONS, SEQUENCE_CHAPTERS } from './math/geometryEngine';
import { PrimeSceneController } from './scene/PrimeSceneController';
import { TopHud } from './components/TopHud';
import { ControlDock } from './components/ControlDock';

const INITIAL_CONFIG: VisualizationConfig = {
  maxN: 250,
  maxPrimesDisplayed: 0,
  mode: 'prime-connections',
  projection: '3d',
  connectionRule: 'sieve',
  curveDensity: 0.9,
  connectionDistance: 4,
  curveHeight: 1.0,
  spiralRadius: 28,
  animationSpeed: 1.0,
  pointSize: 0.9,
  lineThickness: 0.95,
  theme: 'celestial',
  showLabels: true,
  showComposites: false,
  showConnections: true,
  quality: 'auto',
  isPlaying: true,
  storyMode: true,
};

export default function App() {
  const appRootRef = useRef<HTMLDivElement | null>(null);
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const labelCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const controllerRef = useRef<PrimeSceneController | null>(null);

  const [config, setConfig] = useState<VisualizationConfig>(INITIAL_CONFIG);
  const [stats, setStats] = useState<PrimeDatasetStats>({
    maxN: 10,
    totalPrimes: 4,
    displayedPrimes: 4,
    density: 40.0,
    pntEstimate: 4.3,
    curveCount: 0,
  });
  const [selectedPrime, setSelectedPrime] = useState<PrimeInfo | null>(null);
  const [progress, setProgress] = useState<number>(0);
  const [sequenceTime, setSequenceTime] = useState<number>(0);
  const [infoOpen, setInfoOpen] = useState<boolean>(false);
  const [dockCollapsed, setDockCollapsed] = useState<boolean>(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [contextLost, setContextLost] = useState<boolean>(false);

  // Initialize Three.js scene controller once
  useEffect(() => {
    const mount = canvasMountRef.current;
    const labelCanvas = labelCanvasRef.current;
    if (!mount || !labelCanvas) return;

    const controller = new PrimeSceneController(mount, labelCanvas, INITIAL_CONFIG, {
      onStatsChange: (nextStats) => setStats(nextStats),
      onPrimeSelect: (info) => setSelectedPrime(info),
      onProgressChange: (p) => setProgress(p),
      onSequenceTimeChange: (sec) => setSequenceTime(sec),
      onContextLost: (lost) => setContextLost(lost),
    });
    controllerRef.current = controller;

    return () => {
      controller.dispose();
      controllerRef.current = null;
    };
  }, []);

  // Push config updates into Three.js controller without recreating WebGL context
  useEffect(() => {
    controllerRef.current?.updateConfig(config);
  }, [config]);

  useEffect(() => {
    const onFsChange = () => {
      const fs = Boolean(document.fullscreenElement);
      setIsFullscreen(fs);
      setDockCollapsed(fs);
      if (fs) setInfoOpen(false);
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const handleUpdateConfig = useCallback((patch: Partial<VisualizationConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleRestartAnimation = useCallback(() => {
    controllerRef.current?.restartAnimation();
    setConfig((prev) => ({ ...prev, isPlaying: true }));
  }, []);

  const handleScrubProgress = useCallback((val: number) => {
    controllerRef.current?.setProgress(val);
  }, []);

  const handleResetCamera = useCallback(() => {
    controllerRef.current?.resetCamera();
  }, []);

  const handleToggleFullscreen = useCallback(() => {
    const target = appRootRef.current ?? document.documentElement;
    if (!document.fullscreenElement) {
      target.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  }, []);

  const handleToggleStoryMode = useCallback(() => {
    setConfig((prev) => {
      if (prev.storyMode) {
        return { ...prev, storyMode: false, mode: 'radial', maxN: 120000, showConnections: false };
      }
      controllerRef.current?.restartAnimation();
      return { ...prev, storyMode: true, isPlaying: true };
    });
  }, []);

  // Desktop keyboard shortcuts (Space, R, H, F, I, Esc, 0-6, Left/Right, [ / ])
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'SELECT' ||
          target.tagName === 'TEXTAREA')
      ) {
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        setConfig((prev) => ({ ...prev, isPlaying: !prev.isPlaying }));
      } else if (e.key === 'r' || e.key === 'R') {
        handleResetCamera();
      } else if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((c) => !c);
      } else if (e.key === 'f' || e.key === 'F') {
        handleToggleFullscreen();
      } else if (e.key === 'i' || e.key === 'I') {
        setInfoOpen((open) => !open);
      } else if (e.key === 'Escape') {
        setInfoOpen(false);
        controllerRef.current?.clearPrimeSelection();
      } else if (e.key === '0') {
        controllerRef.current?.restartAnimation();
        setConfig((prev) => ({ ...prev, storyMode: true, isPlaying: true }));
      } else if (e.key === '[') {
        setConfig((prev) => ({
          ...prev,
          animationSpeed: Math.max(0.15, Number((prev.animationSpeed - 0.15).toFixed(2))),
        }));
      } else if (e.key === ']') {
        setConfig((prev) => ({
          ...prev,
          animationSpeed: Math.min(3.0, Number((prev.animationSpeed + 0.15).toFixed(2))),
        }));
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (selectedPrime?.prevPrime) {
          controllerRef.current?.selectPrimeByValue(selectedPrime.prevPrime);
        } else {
          controllerRef.current?.setProgress(Math.max(0, progress - 0.03));
        }
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (selectedPrime?.nextPrime) {
          controllerRef.current?.selectPrimeByValue(selectedPrime.nextPrime);
        } else {
          controllerRef.current?.setProgress(Math.min(1, progress + 0.03));
        }
      } else if (e.key >= '1' && e.key <= '6') {
        const modeDef = MODE_DEFINITIONS[parseInt(e.key, 10) - 1];
        if (modeDef) {
          setConfig((prev) => ({
            ...prev,
            mode: modeDef.id,
            storyMode: false,
            showConnections:
              modeDef.id === 'prime-connections' ||
              modeDef.id === 'galaxy' ||
              modeDef.id === 'combined',
          }));
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleResetCamera, handleToggleFullscreen, progress, selectedPrime]);

  const activeChapter = config.storyMode
    ? SEQUENCE_CHAPTERS.find(
        (ch) => sequenceTime >= ch.startSec && sequenceTime <= ch.endSec
      ) ?? SEQUENCE_CHAPTERS[SEQUENCE_CHAPTERS.length - 1]
    : null;

  return (
    <div
      ref={appRootRef}
      className="relative w-screen h-screen overflow-hidden bg-black select-none"
    >
      {/* Dedicated Isolated WebGL Viewport Container */}
      <div
        ref={canvasMountRef}
        className="absolute inset-0 w-full h-full z-0"
        aria-label="Interactive 3D Prime Number Visualization Canvas"
      />

      {/* Lightweight Projected Number Labels Overlay Canvas */}
      <canvas
        ref={labelCanvasRef}
        className="pointer-events-none absolute inset-0 w-full h-full z-10"
        aria-hidden="true"
      />

      {/* Graceful WebGL Context Loss Fallback */}
      {contextLost && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/95 p-6 text-center">
          <div className="max-w-sm rounded-xl border border-white/12 bg-[#090d18] p-5 space-y-2">
            <h2 className="text-sm font-semibold text-white">Graphics Context Paused</h2>
            <p className="text-xs text-slate-400">
              WebGL context was temporarily interrupted. Reload to restore PrimeGalaxy.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-2 rounded-lg bg-sky-500/25 border border-sky-400/40 px-3.5 py-1.5 text-xs font-medium text-sky-100 cursor-pointer"
            >
              Restore Visualization
            </button>
          </div>
        </div>
      )}

      {/* Minimal Top-Left Info HUD & Selected Prime Inspector */}
      <TopHud
        config={config}
        stats={stats}
        selectedPrime={selectedPrime}
        infoOpen={infoOpen}
        onToggleInfo={() => setInfoOpen((open) => !open)}
        onSelectPrimeValue={(val) => controllerRef.current?.selectPrimeByValue(val)}
        onFocusPrime={() => controllerRef.current?.focusSelectedPrime()}
        onClearPrime={() => controllerRef.current?.clearPrimeSelection()}
        activeChapter={activeChapter}
        sequenceTime={sequenceTime}
        onExitSequence={() =>
          handleUpdateConfig({
            storyMode: false,
            mode: sequenceTime < 16 ? 'prime-connections' : 'radial',
            maxN: sequenceTime < 16 ? 250 : 120000,
            showConnections: sequenceTime < 16,
          })
        }
        hudHidden={dockCollapsed && !infoOpen && !selectedPrime}
        isFullscreen={isFullscreen}
      />

      {/* Collapsible Bottom-Center Interactive Control Dock */}
      <ControlDock
        config={config}
        stats={stats}
        progress={progress}
        sequenceTime={sequenceTime}
        isFullscreen={isFullscreen}
        dockCollapsed={dockCollapsed}
        onToggleDock={() => setDockCollapsed((c) => !c)}
        onUpdateConfig={handleUpdateConfig}
        onRestartAnimation={handleRestartAnimation}
        onScrubProgress={handleScrubProgress}
        onResetCamera={handleResetCamera}
        onToggleFullscreen={handleToggleFullscreen}
        onToggleStoryMode={handleToggleStoryMode}
      />
    </div>
  );
}
