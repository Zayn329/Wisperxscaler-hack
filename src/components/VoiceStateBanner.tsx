import React from 'react';
import { Loader2, Mic, Radio, Volume2 } from 'lucide-react';
import type { SpeechEngineType, VoiceUiState } from '../types/ops';

interface VoiceStateBannerProps {
  voiceState: VoiceUiState;
  activeEngine: SpeechEngineType;
  offlineMode: boolean;
  vadBars: number[];
  silenceProgress: number; // 0..1 leading up to 1.2s auto-cutoff
  liveCaption: string;
  voiceBackMessage: string;
  onTapToggleMic: () => void;
}

export const VoiceStateBanner: React.FC<VoiceStateBannerProps> = ({
  voiceState,
  activeEngine,
  offlineMode,
  vadBars,
  silenceProgress,
  liveCaption,
  voiceBackMessage,
  onTapToggleMic,
}) => {
  const isWasm = activeEngine === 'WhisperCppWASM' || offlineMode;
  const engineLabel = isWasm ? 'Offline whisper.cpp' : 'Whisper Flow';

  if (voiceState === 'SPEAKING_BACK') {
    return (
      <div
        role="status"
        aria-live="polite"
        className="fixed bottom-0 left-0 right-0 z-40 bg-emerald-950/95 border-t-2 border-emerald-400 backdrop-blur-md px-4 py-3.5 shadow-2xl"
      >
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-emerald-400 text-zinc-950 flex items-center justify-center shrink-0">
              <Volume2 className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                Speaking Back · {engineLabel}
              </p>
              <p className="font-display text-base sm:text-lg font-extrabold text-white leading-snug">
                &ldquo;{voiceBackMessage}&rdquo;
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onTapToggleMic}
            className="min-h-[44px] px-4 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            Tap Mic
          </button>
        </div>
      </div>
    );
  }

  if (voiceState === 'LISTENING') {
    return (
      <button
        type="button"
        onClick={onTapToggleMic}
        aria-label="Listening via neckband mic. Tap to stop now or wait 1.2 seconds of silence."
        className="fixed bottom-0 left-0 right-0 z-40 w-full text-left bg-[#1A120D]/98 border-t-2 border-orange-500 backdrop-blur-md px-4 py-3.5 shadow-2xl cursor-pointer"
      >
        <div className="max-w-5xl mx-auto space-y-2.5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-2xl bg-rose-500 text-white flex items-center justify-center shrink-0">
                <Radio className="w-5 h-5" />
              </div>
              <div>
                <p className="text-xs font-bold text-orange-300">
                  Listening ({engineLabel} · [&quot;hi&quot;,&quot;en&quot;])
                </p>
                <p className="text-[11px] font-mono-tabular text-zinc-300">
                  {silenceProgress > 0.05
                    ? `Silence detected — auto-sending (${Math.max(
                        0,
                        1.2 - silenceProgress * 1.2
                      ).toFixed(1)}s)`
                    : 'Auto-stops 1.2s after speech ends · Tap to send now'}
                </p>
              </div>
            </div>

            {/* Live animated 16-bar Web Audio waveform */}
            <div className="flex items-end gap-1 h-8 shrink-0" aria-hidden="true">
              {vadBars.map((level, idx) => (
                <span
                  key={idx}
                  className="w-1 rounded-full bg-orange-400 transition-all duration-75"
                  style={{ height: `${Math.max(18, level)}%` }}
                />
              ))}
            </div>
          </div>

          {/* Real-time word-by-word Hinglish captions */}
          <p className="font-display text-base sm:text-lg font-bold text-white leading-snug min-h-[26px]">
            {liveCaption ? `"${liveCaption}"` : 'Speak Hinglish order now...'}
          </p>

          {/* 1.2s silence cutoff progress bar */}
          <div className="w-full h-1 rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full bg-emerald-400 transition-all duration-75"
              style={{ width: `${Math.round(silenceProgress * 100)}%` }}
            />
          </div>
        </div>
      </button>
    );
  }

  if (voiceState === 'PROCESSING') {
    return (
      <div
        role="status"
        className="fixed bottom-0 left-0 right-0 z-40 h-[72px] bg-[#141820]/98 border-t border-orange-500/50 backdrop-blur-md px-4 flex items-center justify-center gap-3"
      >
        <Loader2 className="w-5 h-5 text-orange-400 animate-spin" />
        <span className="font-display text-base font-bold text-white">
          Processing via {engineLabel}...
        </span>
      </div>
    );
  }

  // IDLE State (Compact 72px banner keeping total sticky height < 15% of 800px)
  return (
    <button
      type="button"
      onClick={onTapToggleMic}
      aria-label="Tap Neckband Mic to Speak"
      className="fixed bottom-0 left-0 right-0 z-40 w-full h-[72px] bg-[#11151D]/98 hover:bg-[#161B25] active:scale-[0.995] border-t border-white/[0.12] backdrop-blur-md px-4 transition-all cursor-pointer"
    >
      <div className="max-w-5xl mx-auto h-full flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0 text-left">
          <div className="w-11 h-11 rounded-2xl bg-orange-500 text-zinc-950 flex items-center justify-center shrink-0">
            <Mic className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="font-display text-base sm:text-lg font-extrabold text-white truncate">
              Tap Neckband Mic to Speak
            </p>
            <p className="text-xs text-zinc-400 truncate font-mono-tabular">
              {engineLabel} · Spacebar or Headset Button · Auto-stop 1.2s silence
            </p>
          </div>
        </div>

        <span className="hidden sm:inline-flex items-center px-3 py-1.5 rounded-xl bg-orange-500/15 border border-orange-500/40 text-xs font-bold text-orange-300 shrink-0">
          Tap to Talk
        </span>
      </div>
    </button>
  );
};
