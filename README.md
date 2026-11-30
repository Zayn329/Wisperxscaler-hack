# CounterVoice — Voice-First Café Operations Agent

> **Eyes-free, Hinglish voice POS & kitchen operations PWA built for Indian cafés, QSRs (10–35 covers), and street-side stalls.**

CounterVoice turns a budget Android phone (`360×800`) and a ₹800 Bluetooth neckband into a hands-free kitchen & billing co-pilot. Staff speak naturally in mixed Hindi, English, and Hinglish—even in `75–85 dB` rush-hour noise or dropped internet—to dispatch split KOTs, generate dynamic UPI split QRs, track Zomato/Swiggy priority pickups, bump ready orders, and close daily inventory.

---

## Problem Statement

Independent Indian cafés, QSRs, and chai/roll stalls operate under extreme operational constraints that break traditional touchscreen POS systems:

1. **Wet, Oily, & Occupied Hands**: Baristas, cooks, and stall owners cannot wipe their hands to tap nested POS menus during peak evening rush.
2. **Code-Switched Hinglish & Regional Accents**: Staff naturally switch mid-sentence (*"Table 4, do cold coffee less sugar, aur parcel mein do paneer roll extra spicy"*), causing standard monolingual voice tools to fail.
3. **Noisy Kitchens & Budget Hardware**: `75–85 dB` espresso grinders, blenders, and street horns trigger false speech events on cheap Bluetooth neckband microphones.
4. **Unreliable Connectivity**: Basement cafés and street stalls suffer intermittent 4G drops where cloud-only POS apps stall mid-rush.
5. **End-of-Day Leakage**: Unsold stock, spoilage/waste, low ingredients (*"doodh khatam"*), and UPI-vs-cash reconciliation go untracked or take 30+ minutes manually at closing.

---

## Impact & Value

| Metric / Operational Area | Traditional Touch POS | CounterVoice (Voice-First PWA) |
| :--- | :--- | :--- |
| **Order Capture Interaction** | 6–12 screen taps with clean hands | **Single-tap neckband + 1.2s auto-silence cutoff** |
| **Multi-Channel Split Orders** | Separate dine-in & parcel tickets manually | **One utterance splits Dine-In + Parcel KOTs** |
| **Offline Continuity** | Blocks or loses tickets on network drop | **Automatic `<1500ms` failover to `whisper.cpp` WASM + IndexedDB** |
| **Bill Split & UPI Settlement** | Manual calculator + static QR + verbal check | **Voice-triggered dynamic split QR + auto-PAID webhook** |
| **Closing Reconciliation** | Paper tally & manual WhatsApp message | **Voice-logged unsold/waste/restock + instant WhatsApp report** |
| **Hardware Cost Barrier** | ₹18,000+ POS terminal + tablet | **Existing budget Android (`360×800`) + Bluetooth neckband** |

---

## Core Features

### 1. Eyes-Free, Single-Screen Ambient Kitchen Feed
- **Zero Main-Screen Clutter**: No workspace tabs, filter bars, or manual text boxes on the primary display.
- **Unified Priority Queue**: Priority aggregator tickets (`ZOMATO #904`), Dine-In tables (`Table 4`), and Takeaway parcels (`Parcel #12`) render in one high-contrast dark stream designed to be glanced at from 3 feet away.
- **58mm Thermal KOT Preview**: Any ticket opens a 32-column ESC/POS 58mm thermal slip preview.

### 2. True Hands-Free Neckband Interaction
- **Single-Tap Toggle**: Trigger listening via the Bluetooth headset media button (`MediaSession` / `MediaPlayPause`), `Spacebar`, or a single tap on the bottom **Voice State Banner**.
- **1.2s VAD Auto-Silence Cutoff**: Web Audio API (`noiseSuppression`, `echoCancellation`, `autoGainControl`, and configurable dBFS energy threshold) monitors speech and automatically stops & submits **1.2 seconds** after the speaker finishes.
- **Full-Width Voice State Banner**:
  - `IDLE`: *"Tap Neckband Mic to Speak"* with live active engine indicator.
  - `LISTENING`: Live 16-bar Web Audio frequency waveform, word-by-word Hinglish captions, and 1.2s silence cutoff progress bar.
  - `SPEAKING BACK`: High-contrast emerald confirmation banner paired with audio chime and spoken voice-back (`speechSynthesis`).

### 3. Four End-to-End Hinglish Voice Workflows
1. **Rush-Hour Mixed Order & Channel Split**:
   - *Utterance*: `"Table 4, do cold coffee less sugar, ek peri-peri fries, aur parcel mein do paneer roll extra spicy."`
   - *Result*: Creates separate **Table 4 (Dine-In, ₹420)** and **Parcel #12 (Takeaway, ₹220)** KOTs and speaks back confirmation.
2. **Add-On, Bill Split & Auto-Dismiss UPI QR**:
   - *Utterance*: `"Table 4 mein ek brownie add karo, bill do logon mein split karo, UPI."`
   - *Result*: Updates Table 4 from `₹420` → `₹540`, calculates `₹270` per person, pops open a scannable dynamic UPI QR overlay, and **auto-dismisses after 1.8s** with an audio chime once the simulated GPay/PhonePe webhook marks it `PAID`.
3. **Priority Aggregator Orders**:
   - *Utterance*: `"Zomato order 904, teen steamed momos, ek schezwan fried rice, packing."`
   - *Result*: Pins a high-contrast orange **ZOMATO #904** priority packing ticket to the top of the feed.
4. **Voice-Triggered Closing Tally & WhatsApp Summary**:
   - *Utterance*: `"Aaj 6 paneer roll bach gaye, 2 cold coffee waste, aur doodh khatam hone wala hai."`
   - *Result*: Opens the full-screen Closing Tally overlay separating **6 unsold Paneer Rolls** from **2 spoiled Cold Coffees**, flags **Milk** for 7 AM restock, reconciles UPI vs. Cash earnings, and generates a copy-ready WhatsApp closing report (dismissible by saying *"Close tally"* or *"Done"*).

### 4. Voice Ticket Bump & Low-Confidence Safety
- **Voice Ticket Bump**: Saying *"Table 4 ready"* or *"Parcel 12 done"* updates or clears orders hands-free (with a large emergency touch-bump fallback on each card).
- **Ambiguity Guard**: Low-confidence quantities or phonetic matches (e.g., *"Table 2, do ya teen paneer roll"*) **never** auto-submit—an amber clarification card prompts *"Confirm: 2 or 3 paneer roll?"* for spoken or tapped confirmation.
- **Collapsible Demo & BDD Drawer**: Top-right `Demo & BDD` icon houses 1-click Hinglish simulation triggers, the Web Audio VAD dBFS threshold tuner, and the executable 4-scenario BDD Gherkin runner without cluttering the counter display.

---

## System Architecture

CounterVoice strictly enforces a two-tier speech pipeline (**Whisper Flow WebSocket** primary + **`whisper.cpp` WebAssembly** offline fallback) paired with deterministic Hinglish NLP and browser-native IndexedDB persistence.

```mermaid
flowchart TD
    Mic["Bluetooth Neckband / Browser Mic\n(Web Audio API: Noise Suppression + Echo Cancel)"] --> VAD{"VAD Energy Gate\n(dBFS Threshold + 1.2s Silence Cutoff)"}
    VAD -- "< Threshold (75-85dB Horn/Blender)" --> Drop["Blocked by Noise Gate\n(No Phantom Order)"]
    VAD -- ">= Threshold (Valid Speech)" --> Router{"Connectivity & Latency Check\n(<= 1500ms Threshold)"}

    Router -- "Online & <= 1500ms" --> WF["Primary: Whisper Flow WS\n(/ws/whisper-flow · hi/en + Menu Dictionary)"]
    Router -- "Offline or > 1500ms" --> WCPP["Fallback: whisper.cpp WASM\n(Local Browser Inference)"]

    WF --> Parser["Hinglish Fuzzy NLP Parser\n(Hindi Numbers + Modifiers + Levenshtein Match)"]
    WCPP --> Parser
    WCPP --> IDB[("Browser IndexedDB Queue\ncountervoice_ops_db")]
    IDB -- "Auto-Sync on Reconnect\nPOST /api/kot/sync" --> Sync["Synced Kitchen Ledger"]

    Parser -- "Low Confidence (< 0.78)" --> Ambig["Amber Clarification Banner\n(Confirm: 2 or 3?)"]
    Parser -- "Order / Aggregator" --> Feed["Ambient Kitchen Priority Feed\n+ 58mm Thermal Slip"]
    Parser -- "Voice Bump" --> Feed
    Parser -- "Bill Split + UPI" --> UPI["Full-Screen UPI QR Overlay\n+ POST /api/upi/webhook"]
    Parser -- "Closing Tally" --> Tally["Closing Tally Overlay\n(Unsold / Waste / Restock / WhatsApp)"]

    Feed --> TTS["Voice-Back Confirmation\n(Audio Chime + SpeechSynthesis)"]
    UPI -- "PAID -> 1.8s Auto-Dismiss" --> TTS
    Tally --> TTS
```

### Offline Failover & UPI Webhook Sequence

```mermaid
sequenceDiagram
    actor Staff as Staff / Owner
    participant UI as CounterVoice PWA
    participant WS as Whisper Flow WS
    participant WASM as whisper.cpp WASM
    participant IDB as IndexedDB Queue
    participant API as Express Server (/api/*)

    Staff->>UI: Single-tap Neckband Mic + speak Hinglish
    UI->>WS: Stream audio + ["hi","en"] dictionary context
    alt Latency > 1500ms or Offline
        UI->>WASM: Automatic failover to local WASM
        WASM-->>UI: Hinglish transcript (~300ms)
        UI->>IDB: Persist KOT (QUEUED_OFFLINE)
        UI-->>Staff: Voice-Back + "Offline Whisper · Queued Sync"
        WS-->>UI: Connectivity restored
        UI->>API: POST /api/kot/sync
        API-->>IDB: Mark SYNCED & clear offline badge
    else Healthy Connection
        WS-->>UI: Streaming partial + final transcript (~210ms)
        UI-->>Staff: Voice-Back confirmation & UI update
    end

    Staff->>UI: "Table 4 mein ek brownie add karo, split, UPI"
    UI->>UI: Update ₹420 -> ₹540 (₹270 x 2) & show QR
    API->>UI: POST /api/upi/webhook (GPay/PhonePe PAID)
    UI-->>Staff: Chime + "₹270 received" + auto-dismiss (1.8s)
```

---

## Live vs. Simulated Integrations

| Component | Mode | Notes |
| :--- | :--- | :--- |
| **Web Audio VAD & Noise Gate** | **Live Browser API** | Uses `MediaDevices.getUserMedia` + `AnalyserNode` (`noiseSuppression`, `echoCancellation`) with synthetic fallback if mic permission is denied. |
| **IndexedDB Offline Queue** | **Live Browser API** | Persists `QUEUED_OFFLINE` tickets in `countervoice_ops_db` across reloads and syncs via `POST /api/kot/sync`. |
| **PWA Manifest & Service Worker** | **Live Browser API** | Configured via `vite-plugin-pwa` with Workbox precaching, standalone manifest, and install prompt. |
| **Hinglish Fuzzy Parser & UPI QR** | **Live Deterministic** | Custom Levenshtein + phonetic alias matcher and real `upi://pay` QR generation via `qrcode`. |
| **Whisper Flow Streaming WS** | **Local WS Simulator** | Real WebSocket endpoint at `/ws/whisper-flow` simulating bilingual streaming and configurable `>1500ms` latency failover without requiring paid API keys. |
| **`whisper.cpp` WASM & ESC/POS** | **Simulated Edge** | Models local WASM execution timings and 58mm 32-column thermal receipt formatting in-browser. |
| **GPay / PhonePe Webhook** | **Simulated Express Endpoint** | Real `POST /api/upi/webhook` endpoint generating UTR references and settling active split shares. |

---

## BDD Acceptance Coverage

All 4 Gherkin acceptance scenarios are executable live inside the **Demo & BDD** drawer (`src/services/bddRunner.ts`):

1. **Mixed Hinglish Order Splitting**: Validates `"Table 4, do cold coffee less sugar, ek peri-peri fries, aur parcel mein do paneer roll extra spicy"` creates separate Table 4 (`₹420`) and Parcel #12 (`₹220`) KOTs.
2. **Add-On, UPI Split & Webhook Settlement**: Validates Brownie add-on transitions `₹420 → ₹540`, creates `₹270 × 2` UPI QR shares, and `POST /api/upi/webhook` settles status to `PAID`.
3. **>1500ms Failover & IndexedDB Sync**: Validates `1750ms` latency triggers `WhisperCppWASM` failover, queues `ZOMATO #904` in IndexedDB (`QUEUED_OFFLINE`), and flushes via `POST /api/kot/sync`.
4. **Closing Tally & Restock**: Validates `"Aaj 6 paneer roll bach gaye, 2 cold coffee waste, aur doodh khatam hone wala hai"` separates unsold stock from spoilage, flags `Milk` for restock, and generates the WhatsApp summary.

---

## Quick Start

CounterVoice starts cleanly with **zero secret keys or `.env` files required**.

### Option 1: Docker (One Command)

```bash
docker compose up --build
```

Open **`http://localhost:3000`** on desktop or mobile (`360×800` responsive viewport).

### Option 2: Local Node.js (`v22+`)

```bash
npm install
npm run dev
```

For a production build:

```bash
npm run build
NODE_ENV=production npm start
```

Optional environment variables are documented in `.env.example`.

---

## Project Structure

```text
├── Dockerfile
├── docker-compose.yml
├── server.ts                          # Express API (/api/upi/webhook, /api/kot/sync) + /ws/whisper-flow WS
├── vite.config.ts                     # Vite + Tailwind v4 + VitePWA manifest/service worker
├── public/                            # PWA icons (192x192, 512x512, maskable, apple-touch-icon)
└── src/
    ├── App.tsx                        # Voice-first state orchestration & 1.2s VAD auto-cutoff
    ├── data/menuCatalog.ts            # Indian café menu, Hindi number map & Whisper dictionary context
    ├── services/
    │   ├── speechEngine.ts            # Whisper Flow WS + whisper.cpp WASM fallback + Web Audio VAD
    │   ├── hinglishParser.ts          # Hinglish fuzzy matcher, channel splitter, bump & tally parser
    │   ├── indexedDbQueue.ts          # Browser IndexedDB offline KOT persistence & sync
    │   └── bddRunner.ts               # Executable 4-scenario Gherkin BDD verification suite
    └── components/
        ├── TopStatusBar.tsx           # Active engine telemetry, offline toggle & Demo/BDD trigger
        ├── AmbientKitchenFeed.tsx     # Tabless 3-foot-glanceable priority KOT stream
        ├── VoiceStateBanner.tsx       # Full-width IDLE / LISTENING / PROCESSING / SPEAKING_BACK dock
        ├── AmbiguityClarifier.tsx     # Amber confirmation banner for low-confidence orders
        ├── UPISplitModal.tsx          # Voice-triggered UPI QR overlay with 1.8s paid auto-dismiss
        ├── ClosingTallyOverlay.tsx    # Voice-triggered EOD stock, waste, restock & WhatsApp report
        ├── ThermalReceiptModal.tsx    # 58mm (32-col) ESC/POS thermal slip preview
        └── DemoBDDDrawer.tsx          # Collapsible testing drawer (1-click demos, VAD slider, BDD runner)
```
