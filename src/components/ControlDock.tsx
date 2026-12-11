import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Film,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  RefreshCw,
} from 'lucide-react';
import type {
  ColorThemeId,
  ConnectionRule,
  PrimeDatasetStats,
  QualityMode,
  VisualizationConfig,
  VisualizationMode,
} from '../types/visualization';
import {
  MODE_DEFINITIONS,
  RULE_DEFINITIONS,
  SEQUENCE_TOTAL_DURATION,
} from '../math/geometryEngine';
import { MAX_SUPPORTED_N } from '../math/primes';
import { COLOR_THEMES } from '../math/themes';

interface ControlDockProps {
  config: VisualizationConfig;
  stats: PrimeDatasetStats;
  progress: number;
  sequenceTime: number;
  isFullscreen: boolean;
  dockCollapsed: boolean;
  onToggleDock: () => void;
  onUpdateConfig: (patch: Partial<VisualizationConfig>) => void;
  onRestartAnimation: () => void;
  onScrubProgress: (value: number) => void;
  onResetCamera: () => void;
  onToggleFullscreen: () => void;
  onToggleStoryMode: () => void;
}

type DockTab = 'numbers' | 'geometry' | 'display';

const MIN_N = 10;
const LOG_MIN = Math.log10(MIN_N);
const LOG_MAX = Math.log10(MAX_SUPPORTED_N);

function nToSlider(n: number): number {
  const clamped = Math.max(MIN_N, Math.min(MAX_SUPPORTED_N, n));
  return (Math.log10(clamped) - LOG_MIN) / (LOG_MAX - LOG_MIN);
}

function sliderToN(s: number): number {
  const val = Math.pow(10, LOG_MIN + s * (LOG_MAX - LOG_MIN));
  if (val < 100) return Math.round(val);
  if (val < 1000) return Math.round(val / 10) * 10;
  if (val < 10000) return Math.round(val / 100) * 100;
  return Math.round(val / 1000) * 1000;
}

function formatClock(sec: number): string {
  const total = Math.max(0, Math.floor(sec));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

const N_PRESETS = [
  { label: '100', value: 100 },
  { label: '500', value: 500 },
  { label: '2k', value: 2000 },
  { label: '10k', value: 10000 },
  { label: '100k', value: 100000 },
  { label: '350k', value: 350000 },
];

export const ControlDock: React.FC<ControlDockProps> = ({
  config,
  stats,
  progress,
  sequenceTime,
  isFullscreen,
  dockCollapsed,
  onToggleDock,
  onUpdateConfig,
  onRestartAnimation,
  onScrubProgress,
  onResetCamera,
  onToggleFullscreen,
  onToggleStoryMode,
}) => {
  const [activeTab, setActiveTab] = useState<DockTab>('numbers');
  const [drawerOpen, setDrawerOpen] = useState<boolean>(false);

  const displayedCapValue =
    config.maxPrimesDisplayed === 0
      ? stats.totalPrimes
      : Math.min(config.maxPrimesDisplayed, stats.totalPrimes);

  const handleModeSelect = (mode: VisualizationMode) => {
    if (mode === 'prime-connections') {
      onUpdateConfig({
        mode,
        storyMode: false,
        connectionRule: 'sieve',
        showConnections: true,
        maxN: config.maxN > 2000 ? 250 : config.maxN,
      });
    } else if (mode === 'radial') {
      onUpdateConfig({
        mode,
        storyMode: false,
        showConnections: false,
        maxN: config.maxN < 15000 ? 120000 : config.maxN,
      });
    } else if (mode === 'spiral') {
      onUpdateConfig({
        mode,
        storyMode: false,
        showConnections: false,
        maxN: config.maxN > 5000 ? 600 : config.maxN,
      });
    } else if (mode === 'number-line') {
      onUpdateConfig({
        mode,
        storyMode: false,
        showConnections: false,
        maxN: config.maxN > 500 ? 120 : config.maxN,
      });
    } else {
      onUpdateConfig({
        mode,
        storyMode: false,
        showConnections: true,
        connectionRule: config.connectionRule === 'sieve' ? 'harmonic' : config.connectionRule,
        maxN: config.maxN > 10000 ? 2000 : config.maxN,
      });
    }
  };

  return (
    <div className="pointer-events-none fixed bottom-3 sm:bottom-4 left-1/2 -translate-x-1/2 z-20 w-[min(850px,calc(100vw-20px))] flex flex-col items-center">
      {/* Collapse / Expand Handle (Zen Mode) */}
      <button
        type="button"
        onClick={onToggleDock}
        aria-label={dockCollapsed ? 'Show controls' : 'Hide controls'}
        title={dockCollapsed ? 'Show Controls (H)' : 'Hide Controls (H)'}
        className="pointer-events-auto mb-1.5 inline-flex items-center gap-1.5 rounded-lg bg-[#05070c]/92 hover:bg-[#0d1322] border border-white/12 px-3 py-1 text-[9.5px] font-medium text-slate-300 hover:text-white transition-colors cursor-pointer whitespace-nowrap shadow-md"
      >
        {dockCollapsed ? (
          <>
            <ChevronUp className="w-3.5 h-3.5" />
            <span>Show Controls</span>
          </>
        ) : (
          <>
            <ChevronDown className="w-3.5 h-3.5" />
            <span>Hide Controls</span>
          </>
        )}
      </button>

      {/* Main Dock Container */}
      <div
        className={`pointer-events-auto w-full rounded-2xl bg-[#05070c]/94 border border-white/12 shadow-2xl overflow-hidden transition-all duration-200 ease-out ${
          dockCollapsed
            ? 'opacity-0 translate-y-6 pointer-events-none max-h-0 border-transparent'
            : 'opacity-100 translate-y-0 max-h-[450px]'
        }`}
      >
        {/* Row 1: Sequence + 6 Visualization Modes + Transport Actions */}
        <div className="flex flex-wrap lg:flex-nowrap items-center justify-between gap-2 px-3 lg:px-4 py-2.5 border-b border-white/8">
          <div
            role="tablist"
            aria-label="Visualization modes"
            className="flex items-center gap-1 overflow-x-auto thin-scroll max-w-full pb-0.5 lg:pb-0"
          >
            <button
              type="button"
              role="tab"
              aria-selected={config.storyMode}
              onClick={onToggleStoryMode}
              title="Play the full 51-second 3-act sequence (0)"
              className={`inline-flex items-center gap-1.5 px-2.5 lg:px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-sky-400 ${
                config.storyMode
                  ? 'bg-sky-500/24 text-sky-100 border border-sky-400/45'
                  : 'text-slate-300 hover:text-white hover:bg-white/7 border border-transparent'
              }`}
            >
              <Film className="w-3.5 h-3.5" />
              <span>Full Sequence</span>
            </button>

            <span aria-hidden="true" className="h-4 w-px bg-white/10 mx-0.5 shrink-0" />

            {MODE_DEFINITIONS.map((m, idx) => {
              const active = !config.storyMode && config.mode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  title={`${m.label} (${idx + 1})`}
                  onClick={() => handleModeSelect(m.id)}
                  className={`px-2.5 lg:px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-sky-400 ${
                    active
                      ? 'bg-sky-500/22 text-sky-100 border border-sky-400/40'
                      : 'text-slate-300 hover:text-white hover:bg-white/7 border border-transparent'
                  }`}
                >
                  {m.shortLabel}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5 shrink-0 ml-auto">
            <button
              type="button"
              onClick={() => onUpdateConfig({ isPlaying: !config.isPlaying })}
              aria-label={config.isPlaying ? 'Pause animation' : 'Play animation'}
              title={config.isPlaying ? 'Pause (Space)' : 'Play (Space)'}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 hover:bg-white/18 text-white px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
            >
              {config.isPlaying ? (
                <Pause className="w-3.5 h-3.5" />
              ) : (
                <Play className="w-3.5 h-3.5" />
              )}
              <span className="hidden sm:inline">
                {config.isPlaying ? 'Pause' : 'Play'}
              </span>
            </button>

            <button
              type="button"
              onClick={onRestartAnimation}
              aria-label="Restart animation"
              title="Restart animation"
              className="p-1.5 rounded-lg bg-white/6 hover:bg-white/14 text-slate-200 hover:text-white transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() =>
                onUpdateConfig({
                  projection: config.projection === '3d' ? '2d' : '3d',
                })
              }
              title="Toggle between genuine 3D space and 2D flat projection"
              className="rounded-lg bg-white/6 hover:bg-white/14 text-slate-200 hover:text-white px-2.5 py-1.5 text-xs font-mono-tabular font-medium transition-colors cursor-pointer whitespace-nowrap"
            >
              {config.projection === '3d' ? '3D' : '2D'}
            </button>

            <button
              type="button"
              onClick={onResetCamera}
              aria-label="Reset camera"
              title="Reset camera (R)"
              className="p-1.5 rounded-lg bg-white/6 hover:bg-white/14 text-slate-200 hover:text-white transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={onToggleFullscreen}
              aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
              title="Fullscreen (F)"
              className="p-1.5 rounded-lg bg-white/6 hover:bg-white/14 text-slate-200 hover:text-white transition-colors cursor-pointer"
            >
              {isFullscreen ? (
                <Minimize2 className="w-3.5 h-3.5" />
              ) : (
                <Maximize2 className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </div>

        {/* Row 2: Parameter Tab Switcher + Live Timeline Scrubber */}
        <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 px-3 lg:px-4 py-2 bg-white/[0.02]">
          <div className="flex items-center gap-1">
            {(
              [
                { id: 'numbers', label: 'Numbers & Rules' },
                { id: 'geometry', label: 'Geometry & Color' },
                { id: 'display', label: 'Display & Motion' },
              ] as const
            ).map((tab) => {
              const isSelected = drawerOpen && activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    if (drawerOpen && activeTab === tab.id) {
                      setDrawerOpen(false);
                    } else {
                      setActiveTab(tab.id);
                      setDrawerOpen(true);
                    }
                  }}
                  className={`px-2.5 lg:px-3 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isSelected
                      ? 'bg-white/14 text-white'
                      : 'text-slate-400 hover:text-slate-100 hover:bg-white/6'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Live Video / Build Timeline Scrubber */}
          <div className="flex items-center gap-2.5 flex-1 min-w-[144px] max-w-[290px] lg:max-w-[352px]">
            <span className="text-[9.5px] text-slate-400 whitespace-nowrap">
              {config.storyMode ? 'Timeline' : 'Build'}
            </span>
            <input
              type="range"
              aria-label={config.storyMode ? 'Sequence timeline' : 'Animation construction progress'}
              min={0}
              max={1}
              step={0.002}
              value={progress}
              onChange={(e) => onScrubProgress(parseFloat(e.target.value))}
              className="prime-slider"
            />
            <span className="text-[9.5px] font-mono-tabular text-slate-300 whitespace-nowrap text-right min-w-[60px]">
              {config.storyMode
                ? `${formatClock(sequenceTime)} / ${formatClock(SEQUENCE_TOTAL_DURATION)}`
                : `${Math.round(progress * 100)}%`}
            </span>
          </div>
        </div>

        {/* Row 3: Expandable Tab Body */}
        {drawerOpen && (
          <div className="px-4 py-3.5 border-t border-white/8 bg-[#030408]/96 max-h-[42vh] overflow-y-auto thin-scroll">
            {activeTab === 'numbers' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-4">
                {/* Maximum Number (N) */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="max-n-input" className="text-xs font-medium text-slate-200">
                      Maximum Number (N)
                    </label>
                    <input
                      id="max-n-input"
                      type="number"
                      min={MIN_N}
                      max={MAX_SUPPORTED_N}
                      value={config.maxN}
                      onChange={(e) => {
                        const parsed = parseInt(e.target.value, 10);
                        if (!Number.isNaN(parsed)) {
                          const clamped = Math.max(MIN_N, Math.min(MAX_SUPPORTED_N, parsed));
                          onUpdateConfig({ maxN: clamped, maxPrimesDisplayed: 0, storyMode: false });
                        }
                      }}
                      className="w-24 rounded-md bg-white/8 border border-white/12 px-2 py-0.5 text-right text-xs font-mono-tabular text-white focus:outline-none focus:border-sky-400"
                    />
                  </div>
                  <input
                    type="range"
                    aria-label="Maximum number N"
                    min={0}
                    max={1}
                    step={0.002}
                    value={nToSlider(config.maxN)}
                    onChange={(e) =>
                      onUpdateConfig({
                        maxN: sliderToN(parseFloat(e.target.value)),
                        maxPrimesDisplayed: 0,
                        storyMode: false,
                      })
                    }
                    className="prime-slider"
                  />
                  <div className="flex items-center justify-between gap-1">
                    {N_PRESETS.map((preset) => (
                      <button
                        key={preset.value}
                        type="button"
                        onClick={() =>
                          onUpdateConfig({
                            maxN: preset.value,
                            maxPrimesDisplayed: 0,
                            storyMode: false,
                          })
                        }
                        className={`px-1.5 py-0.5 rounded text-[9.5px] font-mono-tabular transition-colors cursor-pointer ${
                          config.maxN === preset.value && !config.storyMode
                            ? 'bg-sky-500/25 text-sky-200'
                            : 'text-slate-400 hover:text-white hover:bg-white/8'
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Primes Displayed */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-200">
                      Primes Displayed
                    </span>
                    <span className="text-xs font-mono-tabular text-sky-300">
                      {displayedCapValue.toLocaleString()} / {stats.totalPrimes.toLocaleString()}
                    </span>
                  </div>
                  <input
                    type="range"
                    aria-label="Number of primes displayed"
                    min={Math.min(4, stats.totalPrimes)}
                    max={Math.max(4, stats.totalPrimes)}
                    step={1}
                    value={displayedCapValue}
                    onChange={(e) => {
                      const v = parseInt(e.target.value, 10);
                      onUpdateConfig({
                        maxPrimesDisplayed: v >= stats.totalPrimes ? 0 : v,
                        storyMode: false,
                      });
                    }}
                    className="prime-slider"
                  />
                  <div className="flex items-center justify-between text-[9.5px] text-slate-400">
                    <span>Limit visible prime prefix</span>
                    {config.maxPrimesDisplayed > 0 && (
                      <button
                        type="button"
                        onClick={() => onUpdateConfig({ maxPrimesDisplayed: 0 })}
                        className="text-sky-300 hover:text-sky-200 cursor-pointer"
                      >
                        Show all
                      </button>
                    )}
                  </div>
                </div>

                {/* Deterministic Connection Rule */}
                <div className="space-y-2">
                  <label htmlFor="rule-select" className="block text-xs font-medium text-slate-200">
                    Connection Algorithm
                  </label>
                  <select
                    id="rule-select"
                    value={config.connectionRule}
                    onChange={(e) =>
                      onUpdateConfig({
                        connectionRule: e.target.value as ConnectionRule,
                        showConnections: true,
                        storyMode: false,
                      })
                    }
                    className="w-full rounded-lg bg-[#0c101b] border border-white/14 px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-sky-400 cursor-pointer"
                  >
                    {RULE_DEFINITIONS.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                  <div className="text-[9.5px] font-mono-tabular text-slate-400 truncate">
                    {RULE_DEFINITIONS.find((r) => r.id === config.connectionRule)?.formula}
                  </div>
                </div>

                {/* Curve Density */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-200">Curve Density</span>
                    <span className="text-xs font-mono-tabular text-slate-300">
                      {Math.round(config.curveDensity * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    aria-label="Curve density"
                    min={0.05}
                    max={1}
                    step={0.05}
                    value={config.curveDensity}
                    onChange={(e) =>
                      onUpdateConfig({ curveDensity: parseFloat(e.target.value) })
                    }
                    className="prime-slider"
                  />
                </div>

                {/* Connection Distance */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-200">
                      Connection Distance
                    </span>
                    <span className="text-xs font-mono-tabular text-slate-300">
                      {config.connectionDistance}
                    </span>
                  </div>
                  <input
                    type="range"
                    aria-label="Connection distance"
                    min={1}
                    max={12}
                    step={1}
                    value={config.connectionDistance}
                    onChange={(e) =>
                      onUpdateConfig({ connectionDistance: parseInt(e.target.value, 10) })
                    }
                    className="prime-slider"
                  />
                </div>
              </div>
            )}

            {activeTab === 'geometry' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-4">
                {/* Curve Height / 3D Spread */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-200">
                      Curve Height / 3D Depth
                    </span>
                    <span className="text-xs font-mono-tabular text-slate-300">
                      {config.curveHeight.toFixed(2)}
                    </span>
                  </div>
                  <input
                    type="range"
                    aria-label="Curve height and 3D depth"
                    min={0}
                    max={2.4}
                    step={0.05}
                    value={config.curveHeight}
                    onChange={(e) =>
                      onUpdateConfig({ curveHeight: parseFloat(e.target.value) })
                    }
                    className="prime-slider"
                  />
                </div>

                {/* Spiral Radius */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-200">Spiral Radius</span>
                    <span className="text-xs font-mono-tabular text-slate-300">
                      {config.spiralRadius.toFixed(0)}
                    </span>
                  </div>
                  <input
                    type="range"
                    aria-label="Spiral radius"
                    min={14}
                    max={46}
                    step={1}
                    value={config.spiralRadius}
                    onChange={(e) =>
                      onUpdateConfig({ spiralRadius: parseFloat(e.target.value) })
                    }
                    className="prime-slider"
                  />
                </div>

                {/* Point Size */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-200">Point Size</span>
                    <span className="text-xs font-mono-tabular text-slate-300">
                      {config.pointSize.toFixed(2)}×
                    </span>
                  </div>
                  <input
                    type="range"
                    aria-label="Prime point size"
                    min={0.45}
                    max={2.4}
                    step={0.05}
                    value={config.pointSize}
                    onChange={(e) =>
                      onUpdateConfig({ pointSize: parseFloat(e.target.value) })
                    }
                    className="prime-slider"
                  />
                </div>

                {/* Line Thickness */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-200">Line Thickness</span>
                    <span className="text-xs font-mono-tabular text-slate-300">
                      {config.lineThickness.toFixed(1)} px
                    </span>
                  </div>
                  <input
                    type="range"
                    aria-label="Curve line thickness"
                    min={0.5}
                    max={3.5}
                    step={0.1}
                    value={config.lineThickness}
                    onChange={(e) =>
                      onUpdateConfig({ lineThickness: parseFloat(e.target.value) })
                    }
                    className="prime-slider"
                  />
                </div>

                {/* Color Theme Selector */}
                <div className="space-y-2 sm:col-span-2">
                  <span className="block text-xs font-medium text-slate-200">Color Theme</span>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {(Object.keys(COLOR_THEMES) as ColorThemeId[]).map((id) => {
                      const palette = COLOR_THEMES[id];
                      const active = config.theme === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => onUpdateConfig({ theme: id })}
                          className={`flex flex-col items-start gap-1.5 rounded-lg px-2.5 py-2 text-left transition-colors cursor-pointer ${
                            active
                              ? 'bg-white/12 border border-sky-400/50 text-white'
                              : 'bg-white/[0.04] hover:bg-white/[0.08] border border-white/8 text-slate-300'
                          }`}
                        >
                          <div className="flex items-center gap-1">
                            {palette.swatches.map((hex) => (
                              <span
                                key={hex}
                                className="w-3 h-3 rounded-full"
                                style={{ backgroundColor: hex }}
                              />
                            ))}
                          </div>
                          <span className="text-[9.5px] font-medium truncate w-full">
                            {palette.name}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'display' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-4">
                {/* Animation Speed */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-200">Animation Speed</span>
                    <span className="text-xs font-mono-tabular text-slate-300">
                      {config.animationSpeed.toFixed(2)}×
                    </span>
                  </div>
                  <input
                    type="range"
                    aria-label="Animation speed"
                    min={0.15}
                    max={3.0}
                    step={0.05}
                    value={config.animationSpeed}
                    onChange={(e) =>
                      onUpdateConfig({ animationSpeed: parseFloat(e.target.value) })
                    }
                    className="prime-slider"
                  />
                </div>

                {/* Visibility Toggles */}
                <div className="space-y-2">
                  <span className="block text-xs font-medium text-slate-200">
                    Visible Layers
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={config.showConnections}
                      onClick={() =>
                        onUpdateConfig({ showConnections: !config.showConnections })
                      }
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        config.showConnections
                          ? 'bg-sky-500/22 text-sky-100 border border-sky-400/40'
                          : 'bg-white/5 text-slate-400 border border-white/10 hover:text-slate-200'
                      }`}
                    >
                      Connections
                    </button>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={config.showComposites}
                      onClick={() =>
                        onUpdateConfig({ showComposites: !config.showComposites })
                      }
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        config.showComposites
                          ? 'bg-sky-500/22 text-sky-100 border border-sky-400/40'
                          : 'bg-white/5 text-slate-400 border border-white/10 hover:text-slate-200'
                      }`}
                    >
                      Composites
                    </button>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={config.showLabels}
                      onClick={() => onUpdateConfig({ showLabels: !config.showLabels })}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        config.showLabels
                          ? 'bg-sky-500/22 text-sky-100 border border-sky-400/40'
                          : 'bg-white/5 text-slate-400 border border-white/10 hover:text-slate-200'
                      }`}
                    >
                      Number Labels
                    </button>
                  </div>
                </div>

                {/* Rendering Quality */}
                <div className="space-y-2">
                  <span className="block text-xs font-medium text-slate-200">
                    Rendering Quality
                  </span>
                  <div className="flex items-center gap-1 bg-white/[0.04] p-1 rounded-lg border border-white/8">
                    {(['auto', 'high', 'balanced', 'performance'] as QualityMode[]).map(
                      (q) => (
                        <button
                          key={q}
                          type="button"
                          onClick={() => onUpdateConfig({ quality: q })}
                          className={`flex-1 px-2 py-1 rounded-md text-[9.5px] font-medium capitalize transition-colors cursor-pointer whitespace-nowrap ${
                            config.quality === q
                              ? 'bg-white/14 text-white'
                              : 'text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {q === 'performance' ? 'Fast' : q}
                        </button>
                      )
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Desktop Keyboard & Mouse Reference Footer */}
            <div className="hidden lg:flex items-center justify-between gap-4 mt-4 pt-2.5 border-t border-white/8 text-[9.5px] text-slate-400 font-mono-tabular">
              <span>Drag: Orbit · Right-Drag: Pan · Scroll: Zoom · Double-Click: Focus / Reset</span>
              <span>Space: Play · ←/→: Scrub · [ / ]: Speed · 0–6: Modes · I: Info · H: Hide · F: Fullscreen</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
