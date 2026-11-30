export type OrderChannel = 'DINE_IN' | 'TAKEAWAY' | 'AGGREGATOR';
export type AggregatorSource = 'ZOMATO' | 'SWIGGY' | 'PHONE';
export type KOTStatus = 'NEW' | 'PREPARING' | 'READY' | 'SERVED';
export type SpeechEngineType = 'WhisperFlowWS' | 'WhisperCppWASM';
export type ConnectionState = 'connected' | 'high-latency' | 'offline';
export type PaymentState = 'PENDING' | 'PARTIAL' | 'PAID';

export interface MenuItem {
  id: string;
  name: string;
  price: number;
  category: 'Beverages' | 'Snacks' | 'Rolls' | 'Mains' | 'Desserts';
  aliases: string[];
}

export interface OrderLineItem {
  id: string;
  menuItemId: string;
  name: string;
  quantity: number;
  unitPrice: number;
  modifiers: string[];
  confidence: number;
}

export interface SplitShare {
  index: number;
  label: string;
  amount: number;
  status: 'PENDING' | 'PAID';
  provider?: 'GPay' | 'PhonePe';
  utr?: string;
  paidAt?: string;
}

export interface KOTTicket {
  id: string;
  kotNumber: string;
  channel: OrderChannel;
  aggregator?: AggregatorSource;
  label: string; // e.g. "Table 4", "Parcel #12", "ZOMATO #904"
  items: OrderLineItem[];
  status: KOTStatus;
  priority: 'NORMAL' | 'HIGH';
  totalAmount: number;
  createdAt: string;
  engine: SpeechEngineType;
  syncStatus: 'SYNCED' | 'QUEUED_OFFLINE';
  paymentState: PaymentState;
  paymentMethod?: 'UPI' | 'CASH';
  splits?: SplitShare[];
  rawTranscript: string;
}

export interface AmbiguousOrderDraft {
  id: string;
  rawTranscript: string;
  targetLabel: string;
  channel: OrderChannel;
  menuItem: MenuItem;
  modifiers: string[];
  prompt: string; // e.g. "Confirm: 2 or 3 paneer roll?"
  candidates: number[];
  confidence: number;
  engine: SpeechEngineType;
}

export interface StockTallyEntry {
  id: string;
  itemName: string;
  quantity: number;
  type: 'UNSOLD' | 'SPOILAGE';
  recordedAt: string;
}

export interface RestockFlag {
  id: string;
  ingredient: string;
  urgency: 'MORNING_RESTOCK' | 'CRITICAL';
  flaggedAt: string;
}

export interface ClosingTallyState {
  unsold: StockTallyEntry[];
  spoilage: StockTallyEntry[];
  restockFlags: RestockFlag[];
  upiEarnings: number;
  cashEarnings: number;
  whatsappSummary: string;
  lastUpdatedAt?: string;
}

export interface QueuedOfflineRecord {
  id: string;
  ticket: KOTTicket;
  queuedAt: string;
  synced: boolean;
  syncedAt?: string;
}

export type VoiceUiState = 'IDLE' | 'LISTENING' | 'PROCESSING' | 'SPEAKING_BACK';

export type ParsedAction =
  | {
      kind: 'CREATE_KOTS';
      tickets: Array<{
        channel: OrderChannel;
        aggregator?: AggregatorSource;
        label: string;
        priority: 'NORMAL' | 'HIGH';
        items: OrderLineItem[];
      }>;
      voiceBack: string;
    }
  | {
      kind: 'ADD_AND_SPLIT_UPI';
      tableLabel: string;
      addItem: OrderLineItem | null;
      splitCount: number;
      voiceBack: string;
    }
  | {
      kind: 'BUMP_TICKET';
      targetLabel: string;
      bumpTo: 'READY' | 'SERVED';
      voiceBack: string;
    }
  | {
      kind: 'CLOSING_TALLY';
      unsold: Array<{ itemName: string; quantity: number }>;
      spoilage: Array<{ itemName: string; quantity: number }>;
      restockIngredients: string[];
      voiceBack: string;
    }
  | {
      kind: 'DISMISS_OVERLAY';
      voiceBack: string;
    }
  | {
      kind: 'AMBIGUOUS_CONFIRM';
      draft: AmbiguousOrderDraft;
      voiceBack: string;
    };

export interface BDDAssertionStep {
  keyword: 'Given' | 'When' | 'Then' | 'And';
  text: string;
  passed: boolean;
  detail?: string;
}

export interface BDDScenarioResult {
  id: string;
  title: string;
  status: 'IDLE' | 'RUNNING' | 'PASSED' | 'FAILED';
  durationMs?: number;
  steps: BDDAssertionStep[];
}
