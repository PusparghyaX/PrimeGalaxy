import React from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Crosshair,
  Heart,
  Info,
  X,
} from 'lucide-react';
import type {
  PrimeDatasetStats,
  PrimeInfo,
  SequenceChapter,
  VisualizationConfig,
} from '../types/visualization';
import { MODE_DEFINITIONS, RULE_DEFINITIONS } from '../math/geometryEngine';

interface TopHudProps {
  config: VisualizationConfig;
  stats: PrimeDatasetStats;
  selectedPrime: PrimeInfo | null;
  infoOpen: boolean;
  onToggleInfo: () => void;
  onSelectPrimeValue: (value: number) => void;
  onFocusPrime: () => void;
  onClearPrime: () => void;
  activeChapter: SequenceChapter | null;
  sequenceTime: number;
  onExitSequence: () => void;
  hudHidden: boolean;
  isFullscreen: boolean;
}

function formatOrdinal(n: number): string {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  switch (n % 10) {
    case 1:
      return `${n}st`;
    case 2:
      return `${n}nd`;
    case 3:
      return `${n}rd`;
    default:
      return `${n}th`;
  }
}

export const TopHud: React.FC<TopHudProps> = ({
  config,
  stats,
  selectedPrime,
  infoOpen,
  onToggleInfo,
  onSelectPrimeValue,
  onFocusPrime,
  onClearPrime,
  activeChapter,
  sequenceTime,
  onExitSequence,
  hudHidden,
  isFullscreen,
}) => {
  const activeModeDef =
    MODE_DEFINITIONS.find((m) => m.id === config.mode) ?? MODE_DEFINITIONS[0];
  const activeRuleDef =
    RULE_DEFINITIONS.find((r) => r.id === config.connectionRule) ?? RULE_DEFINITIONS[0];

  const primeTraits: string[] = [];
  if (selectedPrime) {
    if (selectedPrime.isTwin) primeTraits.push('Twin prime');
    if (selectedPrime.isCousin) primeTraits.push('Cousin prime');
    if (selectedPrime.isSexy) primeTraits.push('Sexy prime');
    if (selectedPrime.isSophieGermain) primeTraits.push('Sophie Germain');
    if (selectedPrime.isSafe) primeTraits.push('Safe prime');
    if (selectedPrime.isMersenne) primeTraits.push('Mersenne prime');
    if (primeTraits.length === 0) primeTraits.push('Isolated prime');
  }

  const chapterProgress = activeChapter
    ? Math.max(
        0,
        Math.min(
          1,
          (sequenceTime - activeChapter.startSec) /
            Math.max(0.1, activeChapter.endSec - activeChapter.startSec)
        )
      )
    : 0;

  return (
    <>
      {/* Top HUD Row: Left Observatory Readout + Right Attribution Signature */}
      <div
        className={`pointer-events-none fixed top-3 left-3 right-3 sm:top-4 sm:left-4 sm:right-4 z-20 flex items-start justify-between gap-2 transition-all duration-200 ${
          isFullscreen || hudHidden
            ? 'opacity-0 -translate-y-2 pointer-events-none'
            : 'opacity-100 translate-y-0'
        }`}
      >
        {/* Top-Left Compact Observatory Readout + Expandable Panels */}
        <div className="min-w-0 flex flex-col gap-2.5 flex-1 max-w-[320px]">
          <div className="pointer-events-auto flex items-center justify-between gap-2 sm:gap-4 rounded-xl bg-[#05070c]/92 border border-white/10 px-2.5 py-2 sm:px-3.5 sm:py-2.5 lg:px-4 shadow-lg">
            <div className="min-w-0">
              <div className="flex items-baseline gap-1.5 sm:gap-2.5">
                <h1 className="text-[11px] sm:text-[12.5px] lg:text-[13px] font-semibold tracking-tight text-white whitespace-nowrap shrink-0">
                  PrimeGalaxy
                </h1>
                <span className="text-[9.5px] sm:text-xs text-slate-400 truncate">
                  {config.storyMode && activeChapter ? activeChapter.title : activeModeDef.label}
                </span>
              </div>
              <div className="mt-0.5 flex items-center gap-x-1 sm:gap-x-1.5 text-[8.5px] sm:text-xs text-slate-300 font-mono-tabular whitespace-nowrap overflow-hidden">
                <span className="truncate">N={stats.maxN.toLocaleString()}</span>
                <span aria-hidden="true" className="text-slate-600">·</span>
                <span className="truncate">{stats.displayedPrimes.toLocaleString()}p</span>
                <span aria-hidden="true" className="hidden sm:inline text-slate-600">·</span>
                <span className="hidden sm:inline">{stats.density.toFixed(2)}% density</span>
              </div>
            </div>

            <button
              type="button"
              onClick={onToggleInfo}
              aria-expanded={infoOpen}
              aria-label="Toggle mathematical explanation"
              title="Mathematical Info (I)"
              className={`flex items-center gap-1.5 rounded-lg p-1.5 sm:px-2.5 sm:py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-sky-400 ${
                infoOpen
                  ? 'bg-sky-500/20 text-sky-200 border border-sky-400/35'
                  : 'bg-white/6 text-slate-200 hover:bg-white/12 border border-white/10'
              }`}
            >
              <Info className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Math Info</span>
            </button>
          </div>

          {/* Collapsible Mathematical Info & Explanation Drawer */}
          {infoOpen && (
            <div className="pointer-events-auto rounded-xl bg-[#05070c]/96 border border-white/12 p-4 text-xs text-slate-300 shadow-2xl space-y-3.5 max-h-[60vh] overflow-y-auto thin-scroll">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[11px] font-semibold text-white">
                  Mathematical Specification
                </h2>
                <button
                  type="button"
                  onClick={onToggleInfo}
                  aria-label="Close mathematical info"
                  className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-x-4 gap-y-2 border-y border-white/8 py-2.5 font-mono-tabular">
                <div>
                  <div className="text-[9.5px] text-slate-400 font-sans">Current Range N</div>
                  <div className="text-sm font-medium text-white">
                    {stats.maxN.toLocaleString()}
                  </div>
                </div>
                <div>
                  <div className="text-[9.5px] text-slate-400 font-sans">Primes Found π(N)</div>
                  <div className="text-sm font-medium text-sky-300">
                    {stats.totalPrimes.toLocaleString()}
                  </div>
                </div>
                <div>
                  <div className="text-[9.5px] text-slate-400 font-sans">Prime Density</div>
                  <div className="text-sm font-medium text-white">
                    {stats.density.toFixed(2)}%
                    <span className="text-[9.5px] text-slate-400 ml-1">
                      (PNT ≈ {((stats.pntEstimate / stats.maxN) * 100).toFixed(2)}%)
                    </span>
                  </div>
                </div>
                <div>
                  <div className="text-[9.5px] text-slate-400 font-sans">Active Arcs</div>
                  <div className="text-sm font-medium text-violet-300">
                    {stats.curveCount.toLocaleString()}
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="text-[9.5px] font-medium text-slate-400">
                  Coordinate Mapping · {activeModeDef.label} ({config.projection.toUpperCase()})
                </div>
                <div className="font-mono-tabular text-[9.5px] text-sky-200 bg-white/[0.04] rounded-md px-2.5 py-1.5 border border-white/8">
                  {activeModeDef.formula}
                </div>
                <p className="text-[10.5px] leading-relaxed text-slate-300">
                  {activeModeDef.description}
                </p>
              </div>

              <div className="space-y-1.5">
                <div className="text-[9.5px] font-medium text-slate-400">
                  Connection Algorithm · {activeRuleDef.label}
                </div>
                <div className="font-mono-tabular text-[9.5px] text-violet-200 bg-white/[0.04] rounded-md px-2.5 py-1.5 border border-white/8">
                  {activeRuleDef.formula}
                </div>
                <p className="text-[10.5px] leading-relaxed text-slate-300">
                  {activeRuleDef.description}
                </p>
              </div>

              <div className="pt-1 border-t border-white/8 text-[9.5px] text-slate-400 leading-relaxed">
                Every glowing point is verified strictly via the Sieve of Eratosthenes up to 350,000. In Polar coordinates (r = p, θ = p rad), rational approximations of 2π (44/7 and 710/113) naturally create the 20 spiral arms, 280 starburst rays, and outer golden pinwheel. Drag to orbit in 3D, scroll or pinch to zoom, and tap any prime to inspect it.
              </div>
            </div>
          )}

          {/* Selected Prime Inspector */}
          {selectedPrime && (
            <div className="pointer-events-auto rounded-xl bg-[#05070c]/96 border border-sky-400/30 p-3.5 text-xs text-slate-200 shadow-2xl space-y-2.5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-baseline gap-2">
                    <span className="font-mono-tabular text-lg font-semibold text-white">
                      {selectedPrime.value.toLocaleString()}
                    </span>
                    <span className="text-slate-400 font-mono-tabular text-[9.5px]">
                      {formatOrdinal(selectedPrime.index)} prime · π({selectedPrime.value}) ={' '}
                      {selectedPrime.index}
                    </span>
                  </div>
                  <div className="mt-0.5 text-[9.5px] text-sky-300">
                    {primeTraits.join(' · ')}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onClearPrime}
                  aria-label="Close prime inspector"
                  className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2 border-y border-white/8 py-2 font-mono-tabular text-[9.5px]">
                <div>
                  <div className="text-slate-400 font-sans">Prev Gap</div>
                  <div className="text-slate-100">
                    {selectedPrime.gapBefore !== null
                      ? `−${selectedPrime.gapBefore} (${selectedPrime.prevPrime})`
                      : 'First prime'}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400 font-sans">Next Gap</div>
                  <div className="text-slate-100">
                    {selectedPrime.gapAfter !== null
                      ? `+${selectedPrime.gapAfter} (${selectedPrime.nextPrime})`
                      : 'Max range'}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400 font-sans">Residues</div>
                  <div className="text-slate-100">
                    ≡{selectedPrime.mod6} (6) · ≡{selectedPrime.mod30} (30)
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={selectedPrime.prevPrime === null}
                    onClick={() =>
                      selectedPrime.prevPrime !== null &&
                      onSelectPrimeValue(selectedPrime.prevPrime)
                    }
                    className="inline-flex items-center gap-1 rounded-md bg-white/6 hover:bg-white/12 disabled:opacity-35 px-2 py-1 text-[9.5px] text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <ChevronLeft className="w-3 h-3" />
                    Prev
                  </button>
                  <button
                    type="button"
                    disabled={selectedPrime.nextPrime === null}
                    onClick={() =>
                      selectedPrime.nextPrime !== null &&
                      onSelectPrimeValue(selectedPrime.nextPrime)
                    }
                    className="inline-flex items-center gap-1 rounded-md bg-white/6 hover:bg-white/12 disabled:opacity-35 px-2 py-1 text-[9.5px] text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Next
                    <ChevronRight className="w-3 h-3" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={onFocusPrime}
                  className="inline-flex items-center gap-1.5 rounded-md bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/35 px-2.5 py-1 text-[9.5px] font-medium text-sky-100 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Crosshair className="w-3 h-3" />
                  Focus Camera
                </button>
              </div>
            </div>
          )}

          {/* Sequence Chapter Caption stacked cleanly below readout on narrow viewports */}
          {config.storyMode && activeChapter && !infoOpen && !selectedPrime && (
            <div className="pointer-events-auto lg:hidden flex items-center gap-3 rounded-xl bg-[#05070c]/92 border border-white/10 px-3 py-2 shadow-xl">
              <div className="min-w-0 flex-1">
                <div className="text-[9.5px] sm:text-xs font-semibold text-white whitespace-nowrap truncate">
                  {activeChapter.title}
                </div>
                <div className="text-[8.5px] sm:text-[9.5px] text-slate-400 truncate">
                  {activeChapter.caption}
                </div>
                <div className="mt-1.5 h-0.5 w-full rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full bg-sky-300 transition-transform duration-150 origin-left"
                    style={{ transform: `scaleX(${Math.max(0.02, chapterProgress)})` }}
                  />
                </div>
              </div>
              <button
                type="button"
                onClick={onExitSequence}
                className="rounded-md bg-white/8 hover:bg-white/16 px-2 py-1 text-[9.5px] font-medium text-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Free Explore
              </button>
            </div>
          )}
        </div>

        {/* Top-Right Attribution Signature (always pinned top-right, hidden in Full Screen / Zen mode) */}
        <div className="pointer-events-auto shrink-0 inline-flex items-center gap-1 sm:gap-1.5 rounded-xl bg-[#05070c]/92 border border-white/10 px-2.5 py-2 sm:px-3.5 sm:py-2.5 shadow-lg whitespace-nowrap">
          <span className="text-[8.5px] sm:text-[9.5px] text-slate-400 tracking-wide">Made with</span>
          <Heart
            className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-rose-400 fill-rose-400/85 shrink-0"
            aria-label="love"
          />
          <span className="text-[8.5px] sm:text-[9.5px] text-slate-400 tracking-wide">by</span>
          <span className="font-serif-display text-[11px] sm:text-[12.5px] font-medium tracking-wide text-slate-100 leading-none">
            Pusparghya
          </span>
        </div>
      </div>

      {/* Desktop Top-Center Sequence Chapter Caption (centered cleanly on desktop >= 1024px) */}
      {config.storyMode && activeChapter && !hudHidden && !isFullscreen && (
        <div className="pointer-events-auto hidden lg:flex fixed top-4 left-1/2 -translate-x-1/2 z-20 items-center gap-4 rounded-xl bg-[#05070c]/92 border border-white/10 px-4 py-2 shadow-xl w-[min(340px,calc(100vw-530px))]">
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold text-white whitespace-nowrap truncate">
              {activeChapter.title}
            </div>
            <div className="text-[9.5px] text-slate-400 truncate">
              {activeChapter.caption}
            </div>
            <div className="mt-1.5 h-0.5 w-full rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full bg-sky-300 transition-transform duration-150 origin-left"
                style={{ transform: `scaleX(${Math.max(0.02, chapterProgress)})` }}
              />
            </div>
          </div>
          <button
            type="button"
            onClick={onExitSequence}
            className="rounded-md bg-white/8 hover:bg-white/16 px-2.5 py-1 text-[9.5px] font-medium text-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Free Explore
          </button>
        </div>
      )}
    </>
  );
};
