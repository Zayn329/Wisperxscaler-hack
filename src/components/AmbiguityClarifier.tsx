import React from 'react';
import { AlertTriangle, Check, X } from 'lucide-react';
import type { AmbiguousOrderDraft } from '../types/ops';

interface AmbiguityClarifierProps {
  draft: AmbiguousOrderDraft;
  onResolve: (draft: AmbiguousOrderDraft, chosenQty: number) => void;
  onDismiss: () => void;
}

export const AmbiguityClarifier: React.FC<AmbiguityClarifierProps> = ({
  draft,
  onResolve,
  onDismiss,
}) => {
  return (
    <div
      role="alertdialog"
      aria-label="Confirm uncertain order quantity"
      className="rounded-2xl border border-amber-500/60 bg-amber-500/10 p-4 space-y-3"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-bold text-amber-200">{draft.prompt}</p>
            <p className="text-xs text-zinc-300 mt-1">
              {draft.targetLabel} · {draft.menuItem.name}
              {draft.modifiers.length > 0 ? ` (${draft.modifiers.join(', ')})` : ''} · Confidence{' '}
              <span className="font-mono-tabular text-amber-300">
                {Math.round(draft.confidence * 100)}%
              </span>
            </p>
            <p className="text-xs text-zinc-400 mt-1 italic">"{draft.rawTranscript}"</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Cancel uncertain order"
          className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {draft.candidates.map((qty) => (
          <button
            key={qty}
            type="button"
            onClick={() => onResolve(draft, qty)}
            className="min-h-[44px] flex-1 min-w-[120px] px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-zinc-950 font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Check className="w-4 h-4" />
            Confirm {qty} {draft.menuItem.name}
          </button>
        ))}
      </div>
    </div>
  );
};
