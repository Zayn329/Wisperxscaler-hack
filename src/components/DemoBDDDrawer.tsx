import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  IndianRupee,
  Mic,
  Moon,
  Package,
  Play,
  ShieldAlert,
  Sliders,
  X,
  XCircle,
  Zap,
} from 'lucide-react';
import type { BDDScenarioResult } from '../types/ops';

export interface SimulatedUtterance {
  id: string;
  tag: string;
  label: string;
  utterance: string;
  simulateLatencyMs?: number;
  ambientNoiseOnly?: boolean;
}

export const SIMULATED_UTTERANCES: SimulatedUtterance[] = [
  {
    id: 'wf-a',
    tag: 'A',
    label: 'Rush Split (T4 + Parcel #12)',
    utterance:
      'Table 4, do cold coffee less sugar, ek peri-peri fries, aur parcel mein do paneer roll extra spicy.',
  },
  {
    id: 'wf-b',
    tag: 'B',
    label: 'Brownie + ₹270 UPI Split',
    utterance: 'Table 4 mein ek brownie add karo, bill do logon mein split karo, UPI.',
  },
  {
    id: 'wf-c',
    tag: 'C',
    label: 'Zomato #904 Priority',
    utterance: 'Zomato order 904, teen steamed momos, ek schezwan fried rice, packing.',
  },
  {
    id: 'wf-d',
    tag: 'D',
    label: 'Closing Tally + Milk Restock',
    utterance: 'Aaj 6 paneer roll bach gaye, 2 cold coffee waste, aur doodh khatam hone wala hai.',
  },
  {
    id: 'bump',
    tag: 'BUMP',
    label: 'Voice Bump: "Table 4 ready"',
    utterance: 'Table 4 ready.',
  },
  {
    id: 'ambig',
    tag: '?',
    label: 'Low-Confidence Ambiguity',
    utterance: 'Table 2, do ya teen paneer roll extra spicy.',
  },
  {
    id: 'slow',
    tag: '>1.5s',
    label: '1750ms whisper.cpp Failover',
    utterance: 'Table 3, ek masala chai, do bun maska.',
    simulateLatencyMs: 1750,
  },
  {
    id: 'noise',
    tag: '82dB',
    label: 'Horn Noise Gate Check',
    utterance: '[Kitchen Horn & Blender 82dB]',
    ambientNoiseOnly: true,
  },
];

interface DemoBDDDrawerProps {
  open: boolean;
  onClose: () => void;
  isProcessing: boolean;
  onTriggerUtterance: (preset: SimulatedUtterance) => void;
  scenarios: BDDScenarioResult[];
  bddRunning: boolean;
  onRunAllBdd: () => void;
  vadThresholdDb: number;
  onChangeVadThreshold: (db: number) => void;
  lastEnergyDb: number;
  noiseSuppressedCount: number;
}

export const DemoBDDDrawer: React.FC<DemoBDDDrawerProps> = ({
  open,
  onClose,
  isProcessing,
  onTriggerUtterance,
  scenarios,
  bddRunning,
  onRunAllBdd,
  vadThresholdDb,
  onChangeVadThreshold,
  lastEnergyDb,
  noiseSuppressedCount,
}) => {
  if (!open) return null;

  const passedCount = scenarios.filter((s) => s.status === 'PASSED').length;

  const iconFor = (id: string) => {
    switch (id) {
      case 'wf-a':
      case 'bump':
        return <Mic className="w-3.5 h-3.5 text-orange-400 shrink-0" />;
      case 'wf-b':
        return <IndianRupee className="w-3.5 h-3.5 text-emerald-400 shrink-0" />;
      case 'wf-c':
        return <Package className="w-3.5 h-3.5 text-orange-400 shrink-0" />;
      case 'wf-d':
        return <Moon className="w-3.5 h-3.5 text-sky-400 shrink-0" />;
      case 'ambig':
        return <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />;
      case 'slow':
        return <Zap className="w-3.5 h-3.5 text-amber-400 shrink-0" />;
      default:
        return <ShieldAlert className="w-3.5 h-3.5 text-zinc-400 shrink-0" />;
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Demo and BDD Testing Drawer"
      className="fixed inset-0 z-50 flex justify-end bg-black/75 backdrop-blur-sm"
    >
      <div className="w-full max-w-xl h-full bg-[#0F131A] border-l border-white/10 overflow-y-auto p-5 space-y-6">
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div>
            <h2 className="font-display text-lg font-extrabold text-white">
              Demo &amp; BDD Drawer
            </h2>
            <p className="text-xs text-zinc-400">
              1-click Hinglish simulations, VAD threshold tuner, and Gherkin suite
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Demo and BDD Drawer"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-white/10 bg-[#141820] text-zinc-300 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 1-Click Simulated Hinglish Workflows */}
        <section className="space-y-2.5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400">
            Simulated Hinglish Voice Utterances
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {SIMULATED_UTTERANCES.map((preset) => (
              <button
                key={preset.id}
                type="button"
                disabled={isProcessing}
                onClick={() => {
                  onClose();
                  onTriggerUtterance(preset);
                }}
                className="min-h-[46px] px-3 py-2 rounded-xl border border-white/10 bg-[#141820] hover:bg-[#1C2330] hover:border-orange-500/50 text-left flex items-center gap-2.5 text-xs font-semibold text-zinc-100 disabled:opacity-50 cursor-pointer"
              >
                {iconFor(preset.id)}
                <div className="min-w-0">
                  <span className="font-mono-tabular text-zinc-400 mr-1.5">{preset.tag}</span>
                  <span className="truncate">{preset.label}</span>
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* Web Audio VAD Threshold */}
        <section className="rounded-2xl border border-white/10 bg-[#141820] p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Sliders className="w-4 h-4 text-orange-400" />
              Web Audio VAD Noise Gate
            </h3>
            <span className="font-mono-tabular text-xs text-zinc-400">
              Blocked spikes: {noiseSuppressedCount}
            </span>
          </div>
          <div className="flex justify-between text-xs font-mono-tabular text-zinc-300">
            <span>Threshold: {vadThresholdDb} dBFS</span>
            <span>Input: {lastEnergyDb} dBFS</span>
          </div>
          <input
            type="range"
            min={-55}
            max={-15}
            step={1}
            value={vadThresholdDb}
            onChange={(e) => onChangeVadThreshold(Number(e.target.value))}
            aria-label="VAD energy threshold in dBFS"
            className="w-full accent-orange-500 cursor-pointer"
          />
        </section>

        {/* Executable BDD Acceptance Suite */}
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-white">BDD Gherkin Scenarios</h3>
              <p className="text-xs text-zinc-400 font-mono-tabular">
                {passedCount}/4 scenarios passed
              </p>
            </div>
            <button
              type="button"
              disabled={bddRunning}
              onClick={onRunAllBdd}
              className="min-h-[42px] px-4 rounded-xl bg-orange-500 hover:bg-orange-400 text-zinc-950 font-bold text-xs flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              {bddRunning ? 'Running...' : 'Run All 4 Scenarios'}
            </button>
          </div>

          <div className="space-y-2.5">
            {scenarios.map((sc) => (
              <div
                key={sc.id}
                className={`rounded-2xl border p-3.5 space-y-2 ${
                  sc.status === 'PASSED'
                    ? 'border-emerald-500/40 bg-[#141820]'
                    : sc.status === 'FAILED'
                    ? 'border-rose-500/50 bg-[#141820]'
                    : 'border-white/10 bg-[#141820]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <h4 className="text-xs font-bold text-white leading-snug">{sc.title}</h4>
                  <span
                    className={`font-mono-tabular text-[11px] font-bold shrink-0 ${
                      sc.status === 'PASSED'
                        ? 'text-emerald-400'
                        : sc.status === 'FAILED'
                        ? 'text-rose-400'
                        : 'text-zinc-500'
                    }`}
                  >
                    {sc.status}
                    {sc.durationMs !== undefined ? ` · ${sc.durationMs}ms` : ''}
                  </span>
                </div>

                <ul className="space-y-1 text-[11px]">
                  {sc.steps.map((step, i) => (
                    <li key={i} className="flex items-start gap-1.5">
                      {sc.status === 'IDLE' ? (
                        <span className="w-3.5 h-3.5 rounded-full border border-zinc-600 shrink-0 mt-0.5" />
                      ) : step.passed ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                      ) : (
                        <XCircle className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" />
                      )}
                      <div className="min-w-0">
                        <span className="font-mono-tabular font-bold text-orange-300 mr-1">
                          {step.keyword}
                        </span>
                        <span className="text-zinc-300">{step.text}</span>
                        {step.detail && (
                          <span className="block font-mono-tabular text-zinc-400">
                            → {step.detail}
                          </span>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>

        {/* Live vs Simulated Matrix */}
        <section className="rounded-2xl border border-white/10 bg-[#141820] p-4 space-y-2 text-xs">
          <h3 className="font-bold text-white">Live vs. Simulated Architecture</h3>
          <div className="flex justify-between gap-2 text-zinc-300">
            <span className="text-zinc-400">Web Audio VAD + IndexedDB + PWA SW</span>
            <span className="text-emerald-400 font-semibold">Live Browser APIs</span>
          </div>
          <div className="flex justify-between gap-2 text-zinc-300">
            <span className="text-zinc-400">Hinglish Parser + QR + /api/upi/webhook</span>
            <span className="text-emerald-400 font-semibold">Live Deterministic</span>
          </div>
          <div className="flex justify-between gap-2 text-zinc-300">
            <span className="text-zinc-400">Whisper Flow WS (/ws/whisper-flow)</span>
            <span className="text-amber-300 font-semibold">Local WS Simulator</span>
          </div>
          <div className="flex justify-between gap-2 text-zinc-300">
            <span className="text-zinc-400">whisper.cpp WASM &amp; ESC/POS 58mm</span>
            <span className="text-amber-300 font-semibold">Simulated Edge</span>
          </div>
        </section>
      </div>
    </div>
  );
};
