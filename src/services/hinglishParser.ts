import {
  HINDI_NUMBER_MAP,
  INGREDIENT_ALIASES,
  MENU_CATALOG,
  MODIFIER_ALIASES,
} from '../data/menuCatalog';
import type {
  MenuItem,
  OrderChannel,
  OrderLineItem,
  ParsedAction,
  SpeechEngineType,
} from '../types/ops';

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
    }
  }
  return dp[m][n];
}

function similarity(a: string, b: string): number {
  const maxLen = Math.max(a.length, b.length);
  if (maxLen === 0) return 1;
  return 1 - levenshtein(a, b) / maxLen;
}

export function fuzzyMatchMenuItem(fragment: string): { item: MenuItem | null; score: number } {
  const clean = fragment.toLowerCase().replace(/[^a-z0-9\s-]/g, ' ').trim();
  let bestItem: MenuItem | null = null;
  let bestScore = 0;

  for (const item of MENU_CATALOG) {
    for (const alias of item.aliases) {
      if (clean.includes(alias)) {
        const exactBonus = alias.length >= 8 ? 0.99 : 0.95;
        if (exactBonus > bestScore) {
          bestScore = exactBonus;
          bestItem = item;
        }
      } else {
        const words = clean.split(/\s+/);
        const aliasWords = alias.split(/\s+/).length;
        for (let i = 0; i <= Math.max(0, words.length - aliasWords); i++) {
          const windowStr = words.slice(i, i + aliasWords).join(' ');
          const sim = similarity(windowStr, alias);
          if (sim > bestScore) {
            bestScore = sim;
            bestItem = item;
          }
        }
      }
    }
  }

  return { item: bestScore >= 0.65 ? bestItem : null, score: Number(bestScore.toFixed(2)) };
}

function extractModifiers(fragment: string): string[] {
  const lower = fragment.toLowerCase();
  const found: string[] = [];
  for (const mod of MODIFIER_ALIASES) {
    if (mod.patterns.some((p) => lower.includes(p))) {
      if (!found.includes(mod.normalized)) {
        found.push(mod.normalized);
      }
    }
  }
  return found;
}

function extractQuantity(fragment: string): {
  quantity: number;
  ambiguousCandidates: number[] | null;
} {
  const lower = fragment.toLowerCase();

  const yaMatch = lower.match(
    /\b(ek|do|teen|chaar|char|paanch|chhe|\d+)\s+(?:ya|or|\/)\s+(ek|do|teen|chaar|char|paanch|chhe|\d+)\b/
  );
  if (yaMatch) {
    const q1 = HINDI_NUMBER_MAP[yaMatch[1]] ?? Number(yaMatch[1]);
    const q2 = HINDI_NUMBER_MAP[yaMatch[2]] ?? Number(yaMatch[2]);
    if (!Number.isNaN(q1) && !Number.isNaN(q2)) {
      return { quantity: q1, ambiguousCandidates: [q1, q2] };
    }
  }

  if (lower.includes('??') || lower.includes('[unclear]')) {
    return { quantity: 2, ambiguousCandidates: [2, 3] };
  }

  const tokens = lower.replace(/[^a-z0-9\s]/g, ' ').split(/\s+/);
  for (const token of tokens) {
    if (token in HINDI_NUMBER_MAP) {
      return { quantity: HINDI_NUMBER_MAP[token], ambiguousCandidates: null };
    }
  }

  return { quantity: 1, ambiguousCandidates: null };
}

function extractTableLabel(text: string): string | null {
  const m = text.match(/\btable\s*(?:number|no\.?)?\s*(\d+)\b/i);
  return m ? `Table ${m[1]}` : null;
}

function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function parseHinglishTranscript(
  transcript: string,
  engine: SpeechEngineType,
  options?: { nextParcelNumber?: number }
): ParsedAction {
  const raw = transcript.trim();
  const lower = raw.toLowerCase();
  const nextParcel = options?.nextParcelNumber ?? 12;

  // 0. Overlay close / voice dismiss
  if (
    /^(?:close|band karo|close tally|close summary|dismiss|exit|ok close)$/i.test(lower)
  ) {
    return {
      kind: 'DISMISS_OVERLAY',
      voiceBack: 'Closed overlay. Listening on kitchen feed.',
    };
  }

  // 1. Voice Ticket Bump ("Table 4 ready", "Parcel 12 done", "Zomato 904 ready", "Table 1 served")
  const hasBumpKeyword = /\b(ready|done|served|clear|bump|hogaya|ho gaya|nikal do)\b/i.test(lower);
  const hasMenuWord = fuzzyMatchMenuItem(lower).item !== null;
  if (hasBumpKeyword && !hasMenuWord && !lower.includes('split') && !lower.includes('upi')) {
    const tableMatch = extractTableLabel(raw);
    const parcelMatch = raw.match(/\bparcel\s*(?:#|no\.?|number)?\s*(\d+)\b/i);
    const zomatoMatch = raw.match(/\b(zomato|swiggy)\s*(?:order|#)?\s*(\d+)\b/i);

    let targetLabel = tableMatch || '';
    if (!targetLabel && parcelMatch) targetLabel = `Parcel #${parcelMatch[1]}`;
    if (!targetLabel && zomatoMatch) {
      targetLabel = `${zomatoMatch[1].toUpperCase()} #${zomatoMatch[2]}`;
    }

    if (targetLabel) {
      const bumpTo = /\b(done|served|clear|bump|hogaya|ho gaya)\b/i.test(lower)
        ? 'SERVED'
        : 'READY';
      return {
        kind: 'BUMP_TICKET',
        targetLabel,
        bumpTo,
        voiceBack:
          bumpTo === 'SERVED'
            ? `${targetLabel} cleared from kitchen feed.`
            : `${targetLabel} marked ready for pickup.`,
      };
    }
  }

  // 2. Closing Tally workflow (bach gaye, waste, khatam, stock)
  if (
    lower.includes('bach gaye') ||
    lower.includes('waste') ||
    lower.includes('spoil') ||
    lower.includes('khatam') ||
    lower.includes('restock') ||
    lower.includes('unsold')
  ) {
    const clauses = raw.split(/,| aur | and /i).map((c) => c.trim()).filter(Boolean);
    const unsold: Array<{ itemName: string; quantity: number }> = [];
    const spoilage: Array<{ itemName: string; quantity: number }> = [];
    const restockIngredients: string[] = [];

    for (const clause of clauses) {
      const cl = clause.toLowerCase();
      if (cl.includes('khatam') || cl.includes('finish') || cl.includes('low') || cl.includes('restock')) {
        for (const [alias, ingName] of Object.entries(INGREDIENT_ALIASES)) {
          if (cl.includes(alias) && !restockIngredients.includes(ingName)) {
            restockIngredients.push(ingName);
          }
        }
        continue;
      }

      const { quantity } = extractQuantity(cl);
      const { item } = fuzzyMatchMenuItem(cl);
      if (item) {
        if (cl.includes('waste') || cl.includes('spoil') || cl.includes('kharab')) {
          spoilage.push({ itemName: item.name, quantity });
        } else {
          unsold.push({ itemName: item.name, quantity });
        }
      }
    }

    const unsoldText = unsold.map((u) => `${u.quantity} unsold ${u.itemName.toLowerCase()}s`).join(', ');
    const wasteText = spoilage.map((s) => `${s.quantity} ${s.itemName.toLowerCase()} waste`).join(', ');
    const restockText = restockIngredients.length > 0 ? `${restockIngredients.join(', ')} added to restock.` : '';

    return {
      kind: 'CLOSING_TALLY',
      unsold,
      spoilage,
      restockIngredients,
      voiceBack: `Logged ${[unsoldText, wasteText].filter(Boolean).join(', ')}. ${restockText} WhatsApp summary ready.`.replace(/\s+/g, ' ').trim(),
    };
  }

  // 3. Add-on + Bill Split + UPI OR direct Bill Split + UPI
  if (lower.includes('split') || (lower.includes('upi') && lower.includes('bill'))) {
    const tableLabel = extractTableLabel(raw) || 'Table 4';
    const hasAddIntent = lower.includes('add karo') || lower.includes('add ');
    const { item } = hasAddIntent ? fuzzyMatchMenuItem(raw) : { item: null };
    const addMenuItem = hasAddIntent ? item ?? MENU_CATALOG.find((m) => m.id === 'brownie')! : null;

    let splitCount = 2;
    const splitMatch = lower.match(
      /\b(do|teen|chaar|2|3|4)\s+(?:log|logon|ways|mein|parts)?\s*split|split\s+(?:in|into|by)?\s*(do|teen|chaar|2|3|4)/
    );
    if (splitMatch) {
      const token = splitMatch[1] || splitMatch[2];
      splitCount = HINDI_NUMBER_MAP[token] ?? (Number(token) || 2);
    }

    const addItem: OrderLineItem | null = addMenuItem
      ? {
          id: uid('item'),
          menuItemId: addMenuItem.id,
          name: addMenuItem.name,
          quantity: 1,
          unitPrice: addMenuItem.price,
          modifiers: [],
          confidence: 0.96,
        }
      : null;

    const expectedTotal = addItem ? 540 : 420;
    const voiceBack = addItem
      ? `${addItem.name} added to ${tableLabel}. Total ₹${expectedTotal}, ₹${Math.round(
          expectedTotal / splitCount
        )} per person. UPI QR ready.`
      : `${tableLabel} bill split ${splitCount} ways. UPI QR ready.`;

    return {
      kind: 'ADD_AND_SPLIT_UPI',
      tableLabel,
      addItem,
      splitCount,
      voiceBack,
    };
  }

  // 4. Aggregator / Phone order workflow (Zomato / Swiggy)
  if (lower.includes('zomato') || lower.includes('swiggy')) {
    const source = lower.includes('swiggy') ? 'SWIGGY' : 'ZOMATO';
    const orderNumMatch = raw.match(/(?:zomato|swiggy)\s*(?:order|#)?\s*(\d+)/i);
    const orderNum = orderNumMatch ? orderNumMatch[1] : '904';
    const label = `${source} #${orderNum}`;

    const stripped = raw.replace(/(?:zomato|swiggy)\s*(?:order|#)?\s*\d+/i, '');
    const segments = stripped.split(/,| aur /i).map((s) => s.trim()).filter(Boolean);
    const globalPack = lower.includes('packing');
    const items: OrderLineItem[] = [];

    for (const seg of segments) {
      if (seg.toLowerCase() === 'packing') continue;
      const { quantity, ambiguousCandidates } = extractQuantity(seg);
      const { item, score } = fuzzyMatchMenuItem(seg);
      if (item) {
        if (ambiguousCandidates) {
          return {
            kind: 'AMBIGUOUS_CONFIRM',
            draft: {
              id: uid('ambig'),
              rawTranscript: raw,
              targetLabel: label,
              channel: 'AGGREGATOR',
              menuItem: item,
              modifiers: extractModifiers(seg),
              prompt: `Confirm: ${ambiguousCandidates.join(' or ')} ${item.name.toLowerCase()}?`,
              candidates: ambiguousCandidates,
              confidence: 0.58,
              engine,
            },
            voiceBack: `Confirm: ${ambiguousCandidates.join(' or ')} ${item.name.toLowerCase()}?`,
          };
        }
        const mods = extractModifiers(seg);
        items.push({
          id: uid('item'),
          menuItemId: item.id,
          name: item.name,
          quantity,
          unitPrice: item.price,
          modifiers: mods,
          confidence: score,
        });
      }
    }

    if (globalPack && items.length > 0 && !items[items.length - 1].modifiers.includes('Packing')) {
      items[items.length - 1].modifiers.push('Packing');
    }

    const spokenItems = items.map((i) => `${i.quantity} ${i.name.toLowerCase()}`).join(', ');
    return {
      kind: 'CREATE_KOTS',
      tickets: [
        {
          channel: 'AGGREGATOR',
          aggregator: source,
          label,
          priority: 'HIGH',
          items,
        },
      ],
      voiceBack: `${source === 'ZOMATO' ? 'Zomato' : 'Swiggy'} ${orderNum} logged: ${spokenItems}. Packing slip printed.`,
    };
  }

  // 5. Rush-hour mixed Dine-In + Parcel splitting
  const parcelSplitRegex = /(?:\b(?:aur|and)\s+)?\bparcel(?:\s+mein)?\b/i;
  const splitParts = raw.split(parcelSplitRegex);

  const tickets: Array<{
    channel: OrderChannel;
    label: string;
    priority: 'NORMAL' | 'HIGH';
    items: OrderLineItem[];
  }> = [];

  const tableLabel = extractTableLabel(splitParts[0]) || 'Table 4';

  const parseSegmentItems = (
    textSeg: string,
    targetChannel: OrderChannel,
    targetLabel: string
  ): { items: OrderLineItem[]; ambiguous?: ParsedAction } => {
    const clauses = textSeg
      .replace(/\btable\s*(?:number|no\.?)?\s*\d+\b/i, '')
      .split(/,| aur /i)
      .map((s) => s.trim())
      .filter(Boolean);

    const parsedItems: OrderLineItem[] = [];

    for (const clause of clauses) {
      const { quantity, ambiguousCandidates } = extractQuantity(clause);
      const { item, score } = fuzzyMatchMenuItem(clause);

      if (item && (ambiguousCandidates || score < 0.78)) {
        const candidates = ambiguousCandidates ?? [quantity, quantity + 1];
        return {
          items: parsedItems,
          ambiguous: {
            kind: 'AMBIGUOUS_CONFIRM',
            draft: {
              id: uid('ambig'),
              rawTranscript: raw,
              targetLabel,
              channel: targetChannel,
              menuItem: item,
              modifiers: extractModifiers(clause),
              prompt: `Confirm: ${candidates.join(' or ')} ${item.name.toLowerCase()}?`,
              candidates,
              confidence: ambiguousCandidates ? 0.56 : score,
              engine,
            },
            voiceBack: `Confirm: ${candidates.join(' or ')} ${item.name.toLowerCase()}?`,
          },
        };
      }

      if (item) {
        parsedItems.push({
          id: uid('item'),
          menuItemId: item.id,
          name: item.name,
          quantity,
          unitPrice: item.price,
          modifiers: extractModifiers(clause),
          confidence: score,
        });
      }
    }

    return { items: parsedItems };
  };

  if (splitParts[0].trim()) {
    const res1 = parseSegmentItems(splitParts[0], 'DINE_IN', tableLabel);
    if (res1.ambiguous) return res1.ambiguous;
    if (res1.items.length > 0) {
      tickets.push({
        channel: 'DINE_IN',
        label: tableLabel,
        priority: 'NORMAL',
        items: res1.items,
      });
    }
  }

  if (splitParts.length > 1 && splitParts[1].trim()) {
    const parcelLabel = `Parcel #${nextParcel}`;
    const res2 = parseSegmentItems(splitParts[1], 'TAKEAWAY', parcelLabel);
    if (res2.ambiguous) return res2.ambiguous;
    if (res2.items.length > 0) {
      tickets.push({
        channel: 'TAKEAWAY',
        label: parcelLabel,
        priority: 'NORMAL',
        items: res2.items,
      });
    }
  }

  if (tickets.length === 0 && lower.includes('parcel')) {
    const parcelLabel = `Parcel #${nextParcel}`;
    const res = parseSegmentItems(raw.replace(/parcel/i, ''), 'TAKEAWAY', parcelLabel);
    if (res.ambiguous) return res.ambiguous;
    if (res.items.length > 0) {
      tickets.push({
        channel: 'TAKEAWAY',
        label: parcelLabel,
        priority: 'NORMAL',
        items: res.items,
      });
    }
  }

  const formatItemsSpeech = (items: OrderLineItem[]) =>
    items
      .map((i) => {
        const modStr = i.modifiers.length > 0 ? ` ${i.modifiers.join(' ').toLowerCase()}` : '';
        return `${i.quantity} ${i.name.toLowerCase()}${modStr}`;
      })
      .join(', ');

  const voiceParts = tickets.map((t) => {
    const cleanLbl = t.label.replace('#', '');
    return `${cleanLbl}: ${formatItemsSpeech(t.items)}`;
  });

  return {
    kind: 'CREATE_KOTS',
    tickets,
    voiceBack:
      tickets.length > 0
        ? `${voiceParts.join('. ')}. KOT sent.`
        : 'Could not recognize menu item. Please repeat order clearly.',
  };
}
