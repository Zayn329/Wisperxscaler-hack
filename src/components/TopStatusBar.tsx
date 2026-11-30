import React from 'react';
import { FlaskConical, Volume2, VolumeX, Wifi, WifiOff } from 'lucide-react';
import type { ConnectionState, SpeechEngineType } from '../types/ops';
import { PWAInstallButton } from './PWAInstallButton';

interface TopStatusBarProps {
  activeEngine: SpeechEngineType;
  connectionState: ConnectionState;
  latencyMs: number;
  offlineMode: boolean;
  onToggleOfflineMode: () => void;
  queuedCount: number;
  muted: boolean;
  onToggleMute: () => void;
  onOpenDemoDrawer: () => void;
  bddPassedCount: number;
}

export const TopStatusBar: React.FC<TopStatusBarProps> = ({
  activeEngine,
  connectionState,
  latencyMs,
  offlineMode,
  onToggleOfflineMode,
  queuedCount,
  muted,
  onToggleMute,
  onOpenDemoDrawer,
  bddPassedCount,
}) => {
  const isWasm = activeEngine === 'WhisperCppWASM' || offlineMode;

  return (
    <header className="sticky top-0 z-30 h-11 bg-[#0B0D11]/95 backdrop-blur-md border-b border-white/[0.08] px-3 sm:px-5 flex items-center justify-between gap-2">
      <div className="flex items-center gap-2 min-w-0">
        <span className="font-display text-base font-extrabold tracking-tight text-white whitespace-nowrap shrink-0">
          CounterVoice
        </span>
        <span className="text-zinc-600" aria-hidden="true">·</span>
        <div className="flex items-center gap-1.5 text-xs min-w-0 truncate">
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${
              isWasm
                ? 'bg-amber-400'
                : connectionState === 'connected'
                ? 'bg-emerald-400'
                : 'bg-amber-400'
            }`}
          />
          <span className="font-mono-tabular text-zinc-200 truncate">
            {isWasm ? 'Offline whisper.cpp' : 'Whisper Flow'}
          </span>
          <span className="hidden sm:inline text-zinc-500 font-mono-tabular whitespace-nowrap">
            · {isWasm ? 'WASM' : `${latencyMs}ms`}
          </span>
          {queuedCount > 0 && (
            <span className="text-amber-400 font-mono-tabular font-semibold whitespace-nowrap">
              · {queuedCount} queued
            </span>
          )}
        </div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={onToggleMute}
          aria-label={muted ? 'Unmute voice-back' : 'Mute voice-back'}
          title={muted ? 'Unmute voice-back' : 'Mute voice-back'}
          className="h-8 w-8 flex items-center justify-center rounded-lg border border-white/10 bg-[#141820] text-zinc-300 hover:bg-white/10 transition-colors cursor-pointer"
        >
          {muted ? <VolumeX className="w-4 h-4 text-zinc-500" /> : <Volume2 className="w-4 h-4 text-orange-400" />}
        </button>

        <button
          type="button"
          onClick={onToggleOfflineMode}
          aria-label="Toggle Offline whisper.cpp Mode"
          title="Toggle Offline whisper.cpp Mode"
          className={`h-8 px-2.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            offlineMode
              ? 'bg-amber-500/15 border-amber-500/50 text-amber-300'
              : 'bg-[#141820] border-white/10 text-zinc-200 hover:bg-white/10'
          }`}
        >
          {offlineMode ? <WifiOff className="w-3.5 h-3.5" /> : <Wifi className="w-3.5 h-3.5 text-emerald-400" />}
          <span className="hidden sm:inline">{offlineMode ? 'Offline WASM' : 'Online'}</span>
        </button>

        <button
          type="button"
          onClick={onOpenDemoDrawer}
          aria-label="Open Demo and BDD Drawer"
          title="Demo & BDD Drawer"
          className="h-8 px-2.5 rounded-lg border border-white/10 bg-[#141820] hover:bg-white/10 text-xs font-semibold text-zinc-300 flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <FlaskConical className="w-3.5 h-3.5 text-orange-400" />
          <span className="hidden sm:inline">Demo &amp; BDD</span>
          {bddPassedCount > 0 && (
            <span className="font-mono-tabular text-[11px] text-emerald-400">
              {bddPassedCount}/4
            </span>
          )}
        </button>

        <PWAInstallButton />
      </div>
    </header>
  );
};
