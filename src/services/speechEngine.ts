import { buildWhisperDictionaryContext } from '../data/menuCatalog';
import type { ConnectionState, SpeechEngineType } from '../types/ops';

export const LATENCY_FAILOVER_MS = 1500;
export const AUTO_SILENCE_CUTOFF_MS = 1200;

export interface SpeechResult {
  transcript: string;
  engine: SpeechEngineType;
  latencyMs: number;
  failoverTriggered: boolean;
  failoverReason?: string;
  languages: ['hi', 'en'];
  dictionaryCount: number;
}

export interface VadFrame {
  db: number;
  aboveVad: boolean;
  bars: number[];
  silenceProgress: number; // 0..1 leading up to 1.2s cutoff
  heardSpeech: boolean;
}

export interface VadMicController {
  startMic: (
    onFrame: (frame: VadFrame) => void,
    onAutoSilenceCutoff: () => void
  ) => Promise<{
    usingRealMic: boolean;
    error?: string;
  }>;
  stopMic: () => void;
  setVadThresholdDb: (db: number) => void;
  getVadThresholdDb: () => number;
}

export function createVadMicController(initialThresholdDb = -34): VadMicController {
  let audioCtx: AudioContext | null = null;
  let stream: MediaStream | null = null;
  let rafId: number | null = null;
  let simInterval: number | null = null;
  let thresholdDb = initialThresholdDb;

  const stopMic = () => {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    if (simInterval !== null) {
      window.clearInterval(simInterval);
      simInterval = null;
    }
    if (stream) {
      stream.getTracks().forEach((t) => t.stop());
      stream = null;
    }
    if (audioCtx) {
      audioCtx.close().catch(() => {});
      audioCtx = null;
    }
  };

  const startSyntheticStream = (
    onFrame: (frame: VadFrame) => void,
    onAutoSilenceCutoff: () => void
  ) => {
    const startedAt = performance.now();
    let cutoffFired = false;

    simInterval = window.setInterval(() => {
      const elapsed = performance.now() - startedAt;
      // Simulate 2.1s of natural speech, then 1.2s silence -> auto-cutoff
      const speakingPhase = elapsed < 2100;
      const db = speakingPhase
        ? Math.round(-22 + (Math.random() * 10 - 5))
        : Math.round(-50 + (Math.random() * 6 - 3));
      const aboveVad = db >= thresholdDb;
      const bars = Array.from({ length: 16 }, (_, idx) => {
        if (!speakingPhase) return 10 + Math.round(Math.random() * 10);
        const wave = Math.sin(elapsed / 95 + idx * 0.55) * 0.5 + 0.5;
        return Math.round(25 + wave * 70);
      });
      const silenceElapsed = speakingPhase ? 0 : elapsed - 2100;
      const silenceProgress = Math.min(1, Math.max(0, silenceElapsed / AUTO_SILENCE_CUTOFF_MS));

      onFrame({
        db,
        aboveVad,
        bars,
        silenceProgress,
        heardSpeech: elapsed > 200,
      });

      if (!cutoffFired && silenceElapsed >= AUTO_SILENCE_CUTOFF_MS) {
        cutoffFired = true;
        stopMic();
        onAutoSilenceCutoff();
      }
    }, 75);
  };

  const startMic = async (
    onFrame: (frame: VadFrame) => void,
    onAutoSilenceCutoff: () => void
  ): Promise<{ usingRealMic: boolean; error?: string }> => {
    stopMic();
    try {
      if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            noiseSuppression: true,
            echoCancellation: true,
            autoGainControl: true,
            channelCount: 1,
          },
        });
        const AudioContextCtor =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        audioCtx = new AudioContextCtor();
        const source = audioCtx.createMediaStreamSource(stream);
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 256;
        source.connect(analyser);

        const timeData = new Float32Array(analyser.fftSize);
        const freqData = new Uint8Array(analyser.frequencyBinCount);
        let heardSpeech = false;
        let lastSpeechAt = performance.now();
        const sessionStart = performance.now();
        let cutoffFired = false;

        const tick = () => {
          analyser.getFloatTimeDomainData(timeData);
          analyser.getByteFrequencyData(freqData);

          let sumSq = 0;
          for (let i = 0; i < timeData.length; i++) {
            sumSq += timeData[i] * timeData[i];
          }
          const rms = Math.sqrt(sumSq / timeData.length);
          const db = rms > 0.00001 ? Math.max(-65, Math.min(0, 20 * Math.log10(rms))) : -65;
          const aboveVad = db >= thresholdDb;
          const now = performance.now();

          if (aboveVad) {
            heardSpeech = true;
            lastSpeechAt = now;
          }

          // Build 16 waveform bars from frequency bins
          const bars = Array.from({ length: 16 }, (_, idx) => {
            const val = freqData[idx * 2 + 1] ?? 0;
            return Math.max(12, Math.min(100, Math.round((val / 255) * 100)));
          });

          // If mic is live and silent for >4s without speech, fallback or wait; once speech occurred, 1.2s silence triggers auto-submit
          const silenceElapsed = heardSpeech ? now - lastSpeechAt : 0;
          const silenceProgress = heardSpeech
            ? Math.min(1, Math.max(0, silenceElapsed / AUTO_SILENCE_CUTOFF_MS))
            : 0;

          onFrame({
            db: Math.round(db),
            aboveVad,
            bars,
            silenceProgress,
            heardSpeech,
          });

          if (!cutoffFired && heardSpeech && silenceElapsed >= AUTO_SILENCE_CUTOFF_MS) {
            cutoffFired = true;
            stopMic();
            onAutoSilenceCutoff();
            return;
          }

          // Safety auto-cutoff after 6s if user tapped mic in a quiet room
          if (!cutoffFired && !heardSpeech && now - sessionStart > 6000) {
            cutoffFired = true;
            stopMic();
            onAutoSilenceCutoff();
            return;
          }

          rafId = requestAnimationFrame(tick);
        };
        tick();
        return { usingRealMic: true };
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Mic permission denied';
      startSyntheticStream(onFrame, onAutoSilenceCutoff);
      return { usingRealMic: false, error: msg };
    }

    startSyntheticStream(onFrame, onAutoSilenceCutoff);
    return { usingRealMic: false };
  };

  return {
    startMic,
    stopMic,
    setVadThresholdDb: (db: number) => {
      thresholdDb = db;
    },
    getVadThresholdDb: () => thresholdDb,
  };
}

export async function transcribeWithWhisperArchitecture(params: {
  utterance: string;
  offlineModeForced: boolean;
  simulateSlowNetworkMs?: number;
  onPartial?: (partial: string) => void;
  onEngineStatusChange?: (engine: SpeechEngineType, conn: ConnectionState, latencyMs: number) => void;
}): Promise<SpeechResult> {
  const dictionary = buildWhisperDictionaryContext();

  const isBrowserOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
  if (params.offlineModeForced || isBrowserOffline) {
    params.onEngineStatusChange?.('WhisperCppWASM', 'offline', 310);
    const wasmLatency = await runLocalWhisperCppWasm(params.utterance, params.onPartial);
    return {
      transcript: params.utterance,
      engine: 'WhisperCppWASM',
      latencyMs: wasmLatency,
      failoverTriggered: true,
      failoverReason: params.offlineModeForced
        ? 'Offline Whisper Mode enabled'
        : 'Network disconnected — routed to whisper.cpp WASM',
      languages: ['hi', 'en'],
      dictionaryCount: dictionary.length,
    };
  }

  try {
    const wsResult = await streamViaWhisperFlowWS({
      utterance: params.utterance,
      dictionary,
      simulateLatencyMs: params.simulateSlowNetworkMs,
      onPartial: params.onPartial,
    });

    if (wsResult.latencyMs > LATENCY_FAILOVER_MS) {
      params.onEngineStatusChange?.('WhisperCppWASM', 'high-latency', wsResult.latencyMs);
      const wasmLatency = await runLocalWhisperCppWasm(params.utterance, params.onPartial);
      return {
        transcript: params.utterance,
        engine: 'WhisperCppWASM',
        latencyMs: wasmLatency,
        failoverTriggered: true,
        failoverReason: `Whisper Flow latency ${wsResult.latencyMs}ms > 1500ms threshold`,
        languages: ['hi', 'en'],
        dictionaryCount: dictionary.length,
      };
    }

    params.onEngineStatusChange?.('WhisperFlowWS', 'connected', wsResult.latencyMs);
    return {
      transcript: wsResult.transcript,
      engine: 'WhisperFlowWS',
      latencyMs: wsResult.latencyMs,
      failoverTriggered: false,
      languages: ['hi', 'en'],
      dictionaryCount: dictionary.length,
    };
  } catch {
    params.onEngineStatusChange?.('WhisperCppWASM', 'offline', 320);
    const wasmLatency = await runLocalWhisperCppWasm(params.utterance, params.onPartial);
    return {
      transcript: params.utterance,
      engine: 'WhisperCppWASM',
      latencyMs: wasmLatency,
      failoverTriggered: true,
      failoverReason: 'Whisper Flow WS disconnected — routed to whisper.cpp WASM',
      languages: ['hi', 'en'],
      dictionaryCount: dictionary.length,
    };
  }
}

function streamViaWhisperFlowWS(params: {
  utterance: string;
  dictionary: string[];
  simulateLatencyMs?: number;
  onPartial?: (partial: string) => void;
}): Promise<{ transcript: string; latencyMs: number }> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || typeof WebSocket === 'undefined') {
      reject(new Error('WebSocket unavailable'));
      return;
    }

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws/whisper-flow`;
    const ws = new WebSocket(wsUrl);
    const started = performance.now();
    let settled = false;

    const timeoutHandle = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        try {
          ws.close();
        } catch {
          // ignore
        }
        resolve({
          transcript: params.utterance,
          latencyMs: LATENCY_FAILOVER_MS + 120,
        });
      }
    }, LATENCY_FAILOVER_MS + 80);

    ws.onopen = () => {
      ws.send(
        JSON.stringify({
          type: 'config',
          languages: ['hi', 'en'],
          dictionary_context: params.dictionary,
          simulateLatencyMs: params.simulateLatencyMs ?? 210,
        })
      );
      ws.send(
        JSON.stringify({
          type: 'audio_frame',
          transcriptHint: params.utterance,
          simulateLatencyMs: params.simulateLatencyMs ?? 210,
        })
      );
    };

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(String(event.data)) as {
          type: string;
          transcript?: string;
          latencyMs?: number;
        };
        if (data.type === 'transcript_partial' && data.transcript) {
          params.onPartial?.(data.transcript);
        }
        if (data.type === 'transcript_final') {
          if (!settled) {
            settled = true;
            window.clearTimeout(timeoutHandle);
            const elapsed = Math.round(performance.now() - started);
            ws.close();
            resolve({
              transcript: data.transcript || params.utterance,
              latencyMs: data.latencyMs ?? elapsed,
            });
          }
        }
      } catch {
        // ignore parse errors
      }
    };

    ws.onerror = () => {
      if (!settled) {
        settled = true;
        window.clearTimeout(timeoutHandle);
        reject(new Error('Whisper Flow WebSocket connection failed'));
      }
    };
  });
}

async function runLocalWhisperCppWasm(
  utterance: string,
  onPartial?: (partial: string) => void
): Promise<number> {
  const words = utterance.split(' ');
  const mid = words.slice(0, Math.max(2, Math.floor(words.length / 2))).join(' ');
  await new Promise((r) => setTimeout(r, 110));
  onPartial?.(mid);
  await new Promise((r) => setTimeout(r, 190));
  return 300;
}

export function playConfirmationTone(): void {
  try {
    const AudioContextCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioContextCtor();
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(784, now);
    osc.frequency.setValueAtTime(1046.5, now + 0.09);

    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.25);

    setTimeout(() => {
      ctx.close().catch(() => {});
    }, 300);
  } catch {
    // Audio playback optional
  }
}

export function speakVoiceBack(text: string, muted: boolean, onFinished?: () => void): void {
  if (!muted) {
    playConfirmationTone();
  }

  const fallbackMs = Math.min(4800, Math.max(2400, text.length * 52));
  let finished = false;
  const finishOnce = () => {
    if (!finished) {
      finished = true;
      onFinished?.();
    }
  };

  const safetyTimer = window.setTimeout(finishOnce, fallbackMs);

  if (muted || typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return;
  }

  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'en-IN';
    utterance.rate = 1.05;
    utterance.pitch = 1.0;
    utterance.onend = () => {
      window.clearTimeout(safetyTimer);
      setTimeout(finishOnce, 350);
    };
    utterance.onerror = () => {
      window.clearTimeout(safetyTimer);
      finishOnce();
    };
    window.speechSynthesis.speak(utterance);
  } catch {
    // Safety timer will still fire finishOnce
  }
}
