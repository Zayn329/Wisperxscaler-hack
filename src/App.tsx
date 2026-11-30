import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AmbiguityClarifier } from './components/AmbiguityClarifier';
import { AmbientKitchenFeed } from './components/AmbientKitchenFeed';
import { ClosingTallyOverlay } from './components/ClosingTallyOverlay';
import { DemoBDDDrawer, SIMULATED_UTTERANCES } from './components/DemoBDDDrawer';
import type { SimulatedUtterance } from './components/DemoBDDDrawer';
import { ThermalReceiptModal } from './components/ThermalReceiptModal';
import { TopStatusBar } from './components/TopStatusBar';
import { UPISplitModal } from './components/UPISplitModal';
import { VoiceStateBanner } from './components/VoiceStateBanner';
import { HINDI_NUMBER_MAP } from './data/menuCatalog';
import { executeAllBDDScenarios, INITIAL_BDD_SCENARIOS } from './services/bddRunner';
import { parseHinglishTranscript } from './services/hinglishParser';
import {
  enqueueOfflineTicket,
  getQueuedOfflineTickets,
  markOfflineTicketsSynced,
} from './services/indexedDbQueue';
import {
  createVadMicController,
  speakVoiceBack,
  transcribeWithWhisperArchitecture,
} from './services/speechEngine';
import type {
  AmbiguousOrderDraft,
  BDDScenarioResult,
  ClosingTallyState,
  ConnectionState,
  KOTTicket,
  SpeechEngineType,
  SplitShare,
  VoiceUiState,
} from './types/ops';

function buildWhatsAppSummary(tally: ClosingTallyState): string {
  const dateStr = new Date().toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  const total = tally.upiEarnings + tally.cashEarnings;
  const unsoldLines =
    tally.unsold.length > 0
      ? tally.unsold.map((u) => `• ${u.itemName}: ${u.quantity} unsold`).join('\n')
      : '• None';
  const wasteLines =
    tally.spoilage.length > 0
      ? tally.spoilage.map((s) => `• ${s.itemName}: ${s.quantity} waste`).join('\n')
      : '• None';
  const restockLines =
    tally.restockFlags.length > 0
      ? tally.restockFlags.map((r) => `• ${r.ingredient} (7 AM Restock)`).join('\n')
      : '• All stock healthy';

  return `*ChaiTapri Cafe — Closing Tally (${dateStr})*
Revenue: ₹${total.toLocaleString('en-IN')}
• UPI Verified: ₹${tally.upiEarnings.toLocaleString('en-IN')}
• Cash Drawer: ₹${tally.cashEarnings.toLocaleString('en-IN')}

*Unsold Carryover:*
${unsoldLines}

*Spoilage / Waste:*
${wasteLines}

*Morning Restock:*
${restockLines}`;
}

const INITIAL_TICKETS: KOTTicket[] = [
  {
    id: 'kot-seed-101',
    kotNumber: 'KOT-101',
    channel: 'DINE_IN',
    label: 'Table 1',
    items: [
      {
        id: 'seed-i1',
        menuItemId: 'masala-chai',
        name: 'Masala Chai',
        quantity: 2,
        unitPrice: 40,
        modifiers: ['Less Sugar'],
        confidence: 0.96,
      },
      {
        id: 'seed-i2',
        menuItemId: 'bun-maska',
        name: 'Bun Maska',
        quantity: 1,
        unitPrice: 50,
        modifiers: [],
        confidence: 0.98,
      },
    ],
    status: 'PREPARING',
    priority: 'NORMAL',
    totalAmount: 130,
    createdAt: new Date(Date.now() - 3 * 60000).toISOString(),
    engine: 'WhisperFlowWS',
    syncStatus: 'SYNCED',
    paymentState: 'PAID',
    paymentMethod: 'UPI',
    rawTranscript: 'Table 1, do masala chai kam cheeni, ek bun maska',
  },
];

const DEFAULT_WAVEFORM_BARS = Array(16).fill(18);

export default function App() {
  const [tickets, setTickets] = useState<KOTTicket[]>(INITIAL_TICKETS);
  const [kotCounter, setKotCounter] = useState(102);

  // Speech & network state
  const [activeEngine, setActiveEngine] = useState<SpeechEngineType>('WhisperFlowWS');
  const [connectionState, setConnectionState] = useState<ConnectionState>('connected');
  const [latencyMs, setLatencyMs] = useState(210);
  const [offlineMode, setOfflineMode] = useState(
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const [muted, setMuted] = useState(false);

  // Hands-free neckband voice state
  const [voiceState, setVoiceState] = useState<VoiceUiState>('IDLE');
  const [vadThresholdDb, setVadThresholdDb] = useState(-34);
  const [vadEnergyDb, setVadEnergyDb] = useState(-58);
  const [vadBars, setVadBars] = useState<number[]>(DEFAULT_WAVEFORM_BARS);
  const [silenceProgress, setSilenceProgress] = useState(0);
  const [noiseSuppressedCount, setNoiseSuppressedCount] = useState(0);
  const [liveCaption, setLiveCaption] = useState('');
  const [voiceBackMessage, setVoiceBackMessage] = useState('');

  // Voice-triggered overlays & Demo drawer
  const [ambiguousDraft, setAmbiguousDraft] = useState<AmbiguousOrderDraft | null>(null);
  const [thermalTicket, setThermalTicket] = useState<KOTTicket | null>(null);
  const [upiTicketId, setUpiTicketId] = useState<string | null>(null);
  const [closingTallyOpen, setClosingTallyOpen] = useState(false);
  const [demoDrawerOpen, setDemoDrawerOpen] = useState(false);

  // Closing tally ledger
  const [tally, setTally] = useState<ClosingTallyState>(() => {
    const base: ClosingTallyState = {
      unsold: [],
      spoilage: [],
      restockFlags: [],
      upiEarnings: 3420,
      cashEarnings: 1680,
      whatsappSummary: '',
    };
    base.whatsappSummary = buildWhatsAppSummary(base);
    return base;
  });

  // BDD Suite
  const [bddScenarios, setBddScenarios] = useState<BDDScenarioResult[]>(INITIAL_BDD_SCENARIOS);
  const [bddRunning, setBddRunning] = useState(false);

  const micControllerRef = useRef(createVadMicController(-34));
  const pttUtteranceIdxRef = useRef(0);
  const captionTimerRef = useRef<number | null>(null);
  const activeListenUtteranceRef = useRef<string>('');
  const voiceStateRef = useRef<VoiceUiState>('IDLE');
  voiceStateRef.current = voiceState;

  const upiTicket = useMemo(
    () => tickets.find((t) => t.id === upiTicketId) ?? null,
    [tickets, upiTicketId]
  );

  const queuedCount = useMemo(
    () => tickets.filter((t) => t.syncStatus === 'QUEUED_OFFLINE').length,
    [tickets]
  );

  const bddPassedCount = useMemo(
    () => bddScenarios.filter((s) => s.status === 'PASSED').length,
    [bddScenarios]
  );

  const triggerVoiceBack = useCallback(
    (msg: string) => {
      setVoiceBackMessage(msg);
      setVoiceState('SPEAKING_BACK');
      speakVoiceBack(msg, muted, () => {
        setVoiceState((curr) => (curr === 'SPEAKING_BACK' ? 'IDLE' : curr));
      });
    },
    [muted]
  );

  // Sync offline IndexedDB queue when online
  const syncOfflineQueue = useCallback(async () => {
    const queuedInState = tickets.filter((t) => t.syncStatus === 'QUEUED_OFFLINE');
    const queuedInDb = await getQueuedOfflineTickets();
    const ids = Array.from(
      new Set([
        ...queuedInState.map((t) => t.id),
        ...queuedInDb.filter((r) => !r.synced).map((r) => r.id),
      ])
    );
    if (ids.length === 0) return;

    try {
      const resp = await fetch('/api/kot/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ticketIds: ids }),
      });
      if (resp.ok) {
        await markOfflineTicketsSynced(ids);
        setTickets((prev) =>
          prev.map((t) => (ids.includes(t.id) ? { ...t, syncStatus: 'SYNCED' } : t))
        );
        triggerVoiceBack(`Synced ${ids.length} offline queued KOTs to kitchen cloud.`);
      }
    } catch {
      // Remain queued until connectivity returns
    }
  }, [tickets, triggerVoiceBack]);

  useEffect(() => {
    const handleOnline = () => {
      setOfflineMode(false);
      setActiveEngine('WhisperFlowWS');
      setConnectionState('connected');
      syncOfflineQueue();
    };
    const handleOffline = () => {
      setOfflineMode(true);
      setActiveEngine('WhisperCppWASM');
      setConnectionState('offline');
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [syncOfflineQueue]);

  const handleToggleOfflineMode = () => {
    const next = !offlineMode;
    setOfflineMode(next);
    if (next) {
      setActiveEngine('WhisperCppWASM');
      setConnectionState('offline');
      triggerVoiceBack('Offline whisper.cpp active. Queuing tickets locally.');
    } else {
      setActiveEngine('WhisperFlowWS');
      setConnectionState('connected');
      setLatencyMs(210);
      setTimeout(() => {
        syncOfflineQueue();
      }, 150);
    }
  };

  // Resolve ambiguous quantity draft (by voice or emergency touch)
  const handleResolveAmbiguity = useCallback(
    async (draft: AmbiguousOrderDraft, chosenQty: number) => {
      const newItem = {
        id: `res-${Date.now()}`,
        menuItemId: draft.menuItem.id,
        name: draft.menuItem.name,
        quantity: chosenQty,
        unitPrice: draft.menuItem.price,
        modifiers: draft.modifiers,
        confidence: 1.0,
      };
      const isOfflineQueued = offlineMode || draft.engine === 'WhisperCppWASM';
      const ticket: KOTTicket = {
        id: `kot-${Date.now()}`,
        kotNumber: `KOT-${kotCounter}`,
        channel: draft.channel,
        label: draft.targetLabel,
        items: [newItem],
        status: 'NEW',
        priority: 'NORMAL',
        totalAmount: newItem.unitPrice * newItem.quantity,
        createdAt: new Date().toISOString(),
        engine: draft.engine,
        syncStatus: isOfflineQueued ? 'QUEUED_OFFLINE' : 'SYNCED',
        paymentState: 'PENDING',
        rawTranscript: draft.rawTranscript,
      };

      setKotCounter((c) => c + 1);
      setTickets((prev) => [ticket, ...prev]);
      if (isOfflineQueued) {
        await enqueueOfflineTicket(ticket);
      }
      setAmbiguousDraft(null);
      triggerVoiceBack(
        `Confirmed ${chosenQty} ${draft.menuItem.name.toLowerCase()} for ${draft.targetLabel}. KOT sent.`
      );
    },
    [kotCounter, offlineMode, triggerVoiceBack]
  );

  // Core utterance execution pipeline
  const processUtterance = useCallback(
    async (utteranceText: string, options?: { simulateLatencyMs?: number }) => {
      if (!utteranceText.trim()) {
        setVoiceState('IDLE');
        return;
      }
      setVoiceState('PROCESSING');

      try {
        // Check if resolving an active ambiguity prompt by voice ("do", "2", "teen", "3")
        if (ambiguousDraft) {
          const tokens = utteranceText.toLowerCase().replace(/[^a-z0-9\s]/g, '').split(/\s+/);
          for (const tok of tokens) {
            const num = HINDI_NUMBER_MAP[tok] ?? Number(tok);
            if (!Number.isNaN(num) && ambiguousDraft.candidates.includes(num)) {
              await handleResolveAmbiguity(ambiguousDraft, num);
              return;
            }
          }
        }

        const speech = await transcribeWithWhisperArchitecture({
          utterance: utteranceText,
          offlineModeForced: offlineMode,
          simulateSlowNetworkMs: options?.simulateLatencyMs,
          onPartial: (p) => setLiveCaption(p),
          onEngineStatusChange: (eng, conn, lat) => {
            setActiveEngine(eng);
            setConnectionState(conn);
            setLatencyMs(lat);
          },
        });

        setActiveEngine(speech.engine);
        setLatencyMs(speech.latencyMs);
        setConnectionState(
          speech.failoverTriggered
            ? offlineMode
              ? 'offline'
              : 'high-latency'
            : 'connected'
        );

        const parsed = parseHinglishTranscript(speech.transcript, speech.engine, {
          nextParcelNumber: 12,
        });

        if (parsed.kind === 'DISMISS_OVERLAY') {
          setClosingTallyOpen(false);
          setUpiTicketId(null);
          setThermalTicket(null);
          triggerVoiceBack(parsed.voiceBack);
          return;
        }

        if (parsed.kind === 'BUMP_TICKET') {
          let foundLabel = '';
          setTickets((prev) => {
            const idx = prev.findIndex(
              (t) =>
                t.status !== 'SERVED' &&
                t.label.toLowerCase() === parsed.targetLabel.toLowerCase()
            );
            if (idx === -1) return prev;
            const copy = [...prev];
            foundLabel = copy[idx].label;
            copy[idx] = { ...copy[idx], status: parsed.bumpTo };
            return copy;
          });

          triggerVoiceBack(
            foundLabel
              ? parsed.voiceBack
              : `No active ticket found for ${parsed.targetLabel}.`
          );
          return;
        }

        if (parsed.kind === 'AMBIGUOUS_CONFIRM') {
          setAmbiguousDraft(parsed.draft);
          triggerVoiceBack(parsed.voiceBack);
          return;
        }

        if (parsed.kind === 'CREATE_KOTS') {
          const isOfflineQueued =
            offlineMode || speech.engine === 'WhisperCppWASM' || speech.failoverTriggered;

          let nextKot = kotCounter;
          const createdTickets: KOTTicket[] = parsed.tickets.map((draft, idx) => {
            const kotNum = `KOT-${nextKot + idx}`;
            const total = draft.items.reduce(
              (sum, it) => sum + it.unitPrice * it.quantity,
              0
            );
            return {
              id: `kot-${Date.now()}-${idx}`,
              kotNumber: kotNum,
              channel: draft.channel,
              aggregator: draft.aggregator,
              label: draft.label,
              items: draft.items,
              status: 'NEW',
              priority: draft.priority,
              totalAmount: total,
              createdAt: new Date().toISOString(),
              engine: speech.engine,
              syncStatus: isOfflineQueued ? 'QUEUED_OFFLINE' : 'SYNCED',
              paymentState: 'PENDING',
              rawTranscript: speech.transcript,
            };
          });

          setKotCounter((c) => c + createdTickets.length);
          setTickets((prev) => [...createdTickets, ...prev]);

          if (isOfflineQueued) {
            for (const tk of createdTickets) {
              await enqueueOfflineTicket(tk);
            }
          }

          triggerVoiceBack(parsed.voiceBack);
          return;
        }

        if (parsed.kind === 'ADD_AND_SPLIT_UPI') {
          let targetTicketId = '';

          setTickets((prev) => {
            const existingIdx = prev.findIndex(
              (t) =>
                t.label.toLowerCase() === parsed.tableLabel.toLowerCase() &&
                t.channel === 'DINE_IN'
            );

            if (existingIdx >= 0) {
              const updated = [...prev];
              const target = updated[existingIdx];
              const newItems = parsed.addItem
                ? [...target.items, parsed.addItem]
                : target.items;
              const newTotal = newItems.reduce(
                (s, it) => s + it.unitPrice * it.quantity,
                0
              );
              const perPerson = Math.round(newTotal / parsed.splitCount);
              const splits: SplitShare[] = Array.from(
                { length: parsed.splitCount },
                (_, i) => ({
                  index: i,
                  label: `Split ${i + 1}`,
                  amount: perPerson,
                  status: 'PENDING',
                })
              );
              updated[existingIdx] = {
                ...target,
                items: newItems,
                totalAmount: newTotal,
                paymentMethod: 'UPI',
                paymentState: 'PENDING',
                splits,
              };
              targetTicketId = target.id;
              return updated;
            }

            // Initialize Table 4 at ₹420 baseline before optional ₹120 Brownie -> ₹540
            const baseItems = [
              {
                id: `base-cc-${Date.now()}`,
                menuItemId: 'cold-coffee',
                name: 'Cold Coffee',
                quantity: 2,
                unitPrice: 130,
                modifiers: ['Less Sugar'],
                confidence: 0.97,
              },
              {
                id: `base-ppf-${Date.now()}`,
                menuItemId: 'peri-peri-fries',
                name: 'Peri-Peri Fries',
                quantity: 1,
                unitPrice: 160,
                modifiers: [],
                confidence: 0.96,
              },
              ...(parsed.addItem ? [parsed.addItem] : []),
            ];
            const total = baseItems.reduce((s, it) => s + it.unitPrice * it.quantity, 0);
            const perPerson = Math.round(total / parsed.splitCount);
            const newId = `kot-${Date.now()}`;
            targetTicketId = newId;

            const newTicket: KOTTicket = {
              id: newId,
              kotNumber: `KOT-${kotCounter}`,
              channel: 'DINE_IN',
              label: parsed.tableLabel,
              items: baseItems,
              status: 'READY',
              priority: 'NORMAL',
              totalAmount: total,
              createdAt: new Date().toISOString(),
              engine: speech.engine,
              syncStatus: offlineMode ? 'QUEUED_OFFLINE' : 'SYNCED',
              paymentState: 'PENDING',
              paymentMethod: 'UPI',
              splits: Array.from({ length: parsed.splitCount }, (_, i) => ({
                index: i,
                label: `Split ${i + 1}`,
                amount: perPerson,
                status: 'PENDING',
              })),
              rawTranscript: speech.transcript,
            };
            setKotCounter((c) => c + 1);
            return [newTicket, ...prev];
          });

          setTimeout(() => {
            if (targetTicketId) setUpiTicketId(targetTicketId);
          }, 50);

          triggerVoiceBack(parsed.voiceBack);
          return;
        }

        if (parsed.kind === 'CLOSING_TALLY') {
          setTally((prev) => {
            const now = new Date().toISOString();
            const next: ClosingTallyState = {
              ...prev,
              unsold: [
                ...prev.unsold,
                ...parsed.unsold.map((u, idx) => ({
                  id: `un-${Date.now()}-${idx}`,
                  itemName: u.itemName,
                  quantity: u.quantity,
                  type: 'UNSOLD' as const,
                  recordedAt: now,
                })),
              ],
              spoilage: [
                ...prev.spoilage,
                ...parsed.spoilage.map((s, idx) => ({
                  id: `sp-${Date.now()}-${idx}`,
                  itemName: s.itemName,
                  quantity: s.quantity,
                  type: 'SPOILAGE' as const,
                  recordedAt: now,
                })),
              ],
              restockFlags: [
                ...prev.restockFlags,
                ...parsed.restockIngredients
                  .filter(
                    (ing) =>
                      !prev.restockFlags.some(
                        (r) => r.ingredient.toLowerCase() === ing.toLowerCase()
                      )
                  )
                  .map((ing, idx) => ({
                    id: `rs-${Date.now()}-${idx}`,
                    ingredient: ing,
                    urgency: 'MORNING_RESTOCK' as const,
                    flaggedAt: now,
                  })),
              ],
              lastUpdatedAt: now,
            };
            next.whatsappSummary = buildWhatsAppSummary(next);
            return next;
          });

          setClosingTallyOpen(true);
          triggerVoiceBack(parsed.voiceBack);
        }
      } catch {
        setVoiceState('IDLE');
      }
    },
    [ambiguousDraft, handleResolveAmbiguity, kotCounter, offlineMode, triggerVoiceBack]
  );

  // Stop listening and submit active utterance
  const stopListeningAndSubmit = useCallback(() => {
    if (captionTimerRef.current !== null) {
      window.clearInterval(captionTimerRef.current);
      captionTimerRef.current = null;
    }
    micControllerRef.current.stopMic();
    setVadBars(DEFAULT_WAVEFORM_BARS);
    setSilenceProgress(0);

    const captured = activeListenUtteranceRef.current;
    setLiveCaption('');
    processUtterance(captured);
  }, [processUtterance]);

  // Single-Tap Neckband Trigger (Tap-to-Toggle + 1.2s VAD Auto-Silence Cutoff)
  const toggleListening = useCallback(async () => {
    if (voiceStateRef.current === 'PROCESSING') return;

    if (voiceStateRef.current === 'LISTENING') {
      stopListeningAndSubmit();
      return;
    }

    // Choose context-appropriate utterance when neckband tap is used without typed input
    let targetUtterance = '';
    if (closingTallyOpen) {
      targetUtterance = 'Close tally';
    } else if (ambiguousDraft) {
      targetUtterance = String(ambiguousDraft.candidates[0]);
    } else {
      const cycle = SIMULATED_UTTERANCES.slice(0, 5);
      targetUtterance = cycle[pttUtteranceIdxRef.current % cycle.length].utterance;
      pttUtteranceIdxRef.current += 1;
    }

    activeListenUtteranceRef.current = targetUtterance;
    setVoiceState('LISTENING');
    setLiveCaption('');
    setSilenceProgress(0);

    // Reveal word-by-word real-time Hinglish captions during active listening
    const words = targetUtterance.split(' ');
    let wordIdx = 0;
    if (captionTimerRef.current !== null) {
      window.clearInterval(captionTimerRef.current);
    }
    captionTimerRef.current = window.setInterval(() => {
      wordIdx = Math.min(words.length, wordIdx + 1);
      setLiveCaption(words.slice(0, wordIdx).join(' '));
      if (wordIdx >= words.length && captionTimerRef.current !== null) {
        window.clearInterval(captionTimerRef.current);
        captionTimerRef.current = null;
      }
    }, 150);

    await micControllerRef.current.startMic(
      (frame) => {
        setVadEnergyDb(frame.db);
        setVadBars(frame.bars);
        setSilenceProgress(frame.silenceProgress);
      },
      () => {
        // Auto-stops 1.2s after speech ends
        if (voiceStateRef.current === 'LISTENING') {
          stopListeningAndSubmit();
        }
      }
    );
  }, [ambiguousDraft, closingTallyOpen, stopListeningAndSubmit]);

  // Spacebar & Headset Media Button Single-Tap Toggle
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const target = e.target as HTMLElement | null;
      if (target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA') return;

      if (e.code === 'Space' || e.code === 'MediaPlayPause' || e.key === 'MediaPlayPause') {
        e.preventDefault();
        toggleListening();
      }
    };

    window.addEventListener('keydown', onKeyDown);

    if ('mediaSession' in navigator) {
      try {
        navigator.mediaSession.setActionHandler('play', () => toggleListening());
        navigator.mediaSession.setActionHandler('pause', () => toggleListening());
      } catch {
        // Ignore unsupported browsers
      }
    }

    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [toggleListening]);

  const handleTriggerSimulated = (preset: SimulatedUtterance) => {
    if (preset.ambientNoiseOnly) {
      const simulatedHornDb = -40;
      setVadEnergyDb(simulatedHornDb);
      if (simulatedHornDb < vadThresholdDb) {
        setNoiseSuppressedCount((c) => c + 1);
        triggerVoiceBack(
          `Noise gate blocked 82dB horn spike (${simulatedHornDb} dBFS < ${vadThresholdDb} dBFS).`
        );
      }
      return;
    }

    processUtterance(preset.utterance, {
      simulateLatencyMs: preset.simulateLatencyMs,
    });
  };

  // Emergency touch-bump fallback (READY -> SERVED, otherwise NEW/PREPARING -> READY)
  const handleEmergencyBump = (ticketId: string) => {
    setTickets((prev) =>
      prev.map((t) => {
        if (t.id !== ticketId) return t;
        const nextStatus = t.status === 'READY' ? 'SERVED' : 'READY';
        return { ...t, status: nextStatus };
      })
    );
  };

  const handleUpdateSplitCount = (ticketId: string, splitCount: number) => {
    setTickets((prev) =>
      prev.map((t) => {
        if (t.id !== ticketId) return t;
        const perPerson = Math.round(t.totalAmount / splitCount);
        const splits: SplitShare[] = Array.from({ length: splitCount }, (_, i) => ({
          index: i,
          label: splitCount === 1 ? 'Full Bill' : `Split ${i + 1}`,
          amount: perPerson,
          status: 'PENDING',
        }));
        return { ...t, splits, paymentState: 'PENDING', paymentMethod: 'UPI' };
      })
    );
  };

  const handleMarkSplitPaid = (
    ticketId: string,
    splitIndex: number,
    provider: 'GPay' | 'PhonePe',
    utr: string
  ) => {
    let paidAmount = 0;
    let tableLabel = '';

    setTickets((prev) =>
      prev.map((t) => {
        if (t.id !== ticketId) return t;
        tableLabel = t.label;
        const currentSplits: SplitShare[] =
          t.splits && t.splits.length > 0
            ? t.splits
            : [
                {
                  index: 0,
                  label: 'Full Bill',
                  amount: t.totalAmount,
                  status: 'PENDING',
                },
              ];

        const nextSplits = currentSplits.map((s) => {
          if (s.index === splitIndex) {
            paidAmount = s.amount;
            return {
              ...s,
              status: 'PAID' as const,
              provider,
              utr,
              paidAt: new Date().toISOString(),
            };
          }
          return s;
        });

        const allPaid = nextSplits.every((s) => s.status === 'PAID');
        return {
          ...t,
          splits: nextSplits,
          paymentState: allPaid ? 'PAID' : 'PARTIAL',
          paymentMethod: 'UPI',
        };
      })
    );

    if (paidAmount > 0) {
      setTally((prev) => {
        const next: ClosingTallyState = {
          ...prev,
          upiEarnings: prev.upiEarnings + paidAmount,
        };
        next.whatsappSummary = buildWhatsAppSummary(next);
        return next;
      });
      triggerVoiceBack(`₹${paidAmount} received for ${tableLabel}.`);
    }
  };

  const handleRunBddAll = async () => {
    setBddRunning(true);
    try {
      const results = await executeAllBDDScenarios();
      setBddScenarios(results);
    } finally {
      setBddRunning(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0B0D11] text-[#F5F7FA] pb-28">
      <TopStatusBar
        activeEngine={activeEngine}
        connectionState={connectionState}
        latencyMs={latencyMs}
        offlineMode={offlineMode}
        onToggleOfflineMode={handleToggleOfflineMode}
        queuedCount={queuedCount}
        muted={muted}
        onToggleMute={() => setMuted((m) => !m)}
        onOpenDemoDrawer={() => setDemoDrawerOpen(true)}
        bddPassedCount={bddPassedCount}
      />

      {/* Single-Screen Ambient Kitchen / Counter Priority Feed */}
      <main className="max-w-7xl mx-auto px-3 sm:px-5 pt-4 space-y-4">
        {ambiguousDraft && (
          <AmbiguityClarifier
            draft={ambiguousDraft}
            onResolve={handleResolveAmbiguity}
            onDismiss={() => setAmbiguousDraft(null)}
          />
        )}

        <AmbientKitchenFeed
          tickets={tickets}
          onEmergencyBump={handleEmergencyBump}
          onOpenThermal={(tk) => setThermalTicket(tk)}
          onSyncOfflineQueue={syncOfflineQueue}
          offlineMode={offlineMode}
        />
      </main>

      {/* Voice-Triggered Overlays */}
      <UPISplitModal
        ticket={upiTicket}
        onClose={() => setUpiTicketId(null)}
        onUpdateSplitCount={handleUpdateSplitCount}
        onMarkSplitPaid={handleMarkSplitPaid}
      />

      <ClosingTallyOverlay
        open={closingTallyOpen}
        tally={tally}
        onClose={() => setClosingTallyOpen(false)}
        onTapVoiceToClose={toggleListening}
      />

      <ThermalReceiptModal
        ticket={thermalTicket}
        onClose={() => setThermalTicket(null)}
      />

      {/* Collapsible Demo & BDD Drawer */}
      <DemoBDDDrawer
        open={demoDrawerOpen}
        onClose={() => setDemoDrawerOpen(false)}
        isProcessing={voiceState === 'PROCESSING'}
        onTriggerUtterance={handleTriggerSimulated}
        scenarios={bddScenarios}
        bddRunning={bddRunning}
        onRunAllBdd={handleRunBddAll}
        vadThresholdDb={vadThresholdDb}
        onChangeVadThreshold={(db) => {
          setVadThresholdDb(db);
          micControllerRef.current.setVadThresholdDb(db);
        }}
        lastEnergyDb={vadEnergyDb}
        noiseSuppressedCount={noiseSuppressedCount}
      />

      {/* Full-Width Bottom Voice State Banner */}
      <VoiceStateBanner
        voiceState={voiceState}
        activeEngine={activeEngine}
        offlineMode={offlineMode}
        vadBars={vadBars}
        silenceProgress={silenceProgress}
        liveCaption={liveCaption}
        voiceBackMessage={voiceBackMessage}
        onTapToggleMic={toggleListening}
      />
    </div>
  );
}
