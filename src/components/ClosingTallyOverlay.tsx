import React, { useState } from 'react';
import { AlertCircle, Check, Copy, MessageSquare, Mic, PackageMinus, Trash2, X } from 'lucide-react';
import type { ClosingTallyState } from '../types/ops';

interface ClosingTallyOverlayProps {
  open: boolean;
  tally: ClosingTallyState;
  onClose: () => void;
  onTapVoiceToClose: () => void;
}

export const ClosingTallyOverlay: React.FC<ClosingTallyOverlayProps> = ({
  open,
  tally,
  onClose,
  onTapVoiceToClose,
}) => {
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const totalSales = tally.upiEarnings + tally.cashEarnings;
  const upiPercent = totalSales > 0 ? Math.round((tally.upiEarnings / totalSales) * 100) : 0;

  const handleCopyWhatsApp = async () => {
    try {
      await navigator.clipboard.writeText(tally.whatsappSummary);
    } catch {
      // ignore clipboard errors
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Voice-Triggered Closing Tally Overlay"
      className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex items-center justify-center p-3 sm:p-6"
    >
      <div className="w-full max-w-4xl max-h-[92vh] overflow-y-auto rounded-3xl border border-white/15 bg-[#11151D] p-5 sm:p-6 space-y-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-mono-tabular text-sky-400 font-semibold">
              VOICE CLOSING REPORT · SHIFT RECONCILIATION
            </p>
            <h2 className="font-display text-2xl font-extrabold text-white mt-0.5">
              End-of-Day Stock &amp; Cash/UPI Tally
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close tally overlay"
            className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl border border-white/10 bg-[#141820] text-zinc-300 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Revenue Reconciliation */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="rounded-2xl border border-white/10 bg-[#141820] p-4">
            <p className="text-xs text-zinc-400">Total Shift Sales</p>
            <p className="font-display text-2xl font-extrabold text-white font-mono-tabular mt-1">
              ₹{totalSales.toLocaleString('en-IN')}
            </p>
            <p className="text-xs text-zinc-400 mt-0.5">
              UPI {upiPercent}% · Cash {100 - upiPercent}%
            </p>
          </div>

          <div className="rounded-2xl border border-emerald-500/35 bg-[#141820] p-4">
            <p className="text-xs text-emerald-300">UPI Settled</p>
            <p className="font-display text-2xl font-extrabold text-emerald-400 font-mono-tabular mt-1">
              ₹{tally.upiEarnings.toLocaleString('en-IN')}
            </p>
            <p className="text-xs text-zinc-400 mt-0.5">GPay / PhonePe QR verified</p>
          </div>

          <div className="rounded-2xl border border-white/10 bg-[#141820] p-4">
            <p className="text-xs text-zinc-400">Cash Drawer</p>
            <p className="font-display text-2xl font-extrabold text-zinc-100 font-mono-tabular mt-1">
              ₹{tally.cashEarnings.toLocaleString('en-IN')}
            </p>
            <p className="text-xs text-zinc-400 mt-0.5">Counter cash register</p>
          </div>
        </div>

        {/* Unsold vs Spoilage vs Restock */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="rounded-2xl border border-white/10 bg-[#141820] p-4 space-y-2.5">
            <h3 className="font-display text-sm font-bold text-white flex items-center gap-2">
              <PackageMinus className="w-4 h-4 text-sky-400" />
              Unsold Carryover
            </h3>
            {tally.unsold.length === 0 ? (
              <p className="text-xs text-zinc-400">None logged</p>
            ) : (
              <ul className="divide-y divide-white/[0.06]">
                {tally.unsold.map((u) => (
                  <li key={u.id} className="py-1.5 flex justify-between text-sm">
                    <span className="text-zinc-200">{u.itemName}</span>
                    <span className="font-mono-tabular font-bold text-sky-300">
                      {u.quantity} left
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="rounded-2xl border border-white/10 bg-[#141820] p-4 space-y-2.5">
            <h3 className="font-display text-sm font-bold text-white flex items-center gap-2">
              <Trash2 className="w-4 h-4 text-rose-400" />
              Spoilage &amp; Waste
            </h3>
            {tally.spoilage.length === 0 ? (
              <p className="text-xs text-zinc-400">None logged</p>
            ) : (
              <ul className="divide-y divide-white/[0.06]">
                {tally.spoilage.map((w) => (
                  <li key={w.id} className="py-1.5 flex justify-between text-sm">
                    <span className="text-zinc-200">{w.itemName}</span>
                    <span className="font-mono-tabular font-bold text-rose-400">
                      {w.quantity} waste
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="rounded-2xl border border-amber-500/40 bg-[#141820] p-4 space-y-2.5">
            <h3 className="font-display text-sm font-bold text-white flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-amber-400" />
              Morning Restock
            </h3>
            {tally.restockFlags.length === 0 ? (
              <p className="text-xs text-zinc-400">Stock healthy</p>
            ) : (
              <ul className="divide-y divide-white/[0.06]">
                {tally.restockFlags.map((r) => (
                  <li key={r.id} className="py-1.5 flex justify-between text-sm">
                    <span className="text-zinc-100 font-semibold">{r.ingredient}</span>
                    <span className="text-xs font-bold text-amber-300">RESTOCK</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {/* WhatsApp Summary */}
        <div className="rounded-2xl border border-white/10 bg-[#141820] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-sm font-bold text-white flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-emerald-400" />
              WhatsApp Summary Preview
            </h3>
            <button
              type="button"
              onClick={handleCopyWhatsApp}
              className="min-h-[38px] px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied' : 'Copy WhatsApp Report'}
            </button>
          </div>
          <pre className="rounded-xl bg-[#0B0D11] border border-white/[0.06] p-3 text-xs font-mono-tabular text-zinc-200 whitespace-pre-wrap leading-relaxed">
            {tally.whatsappSummary}
          </pre>
        </div>

        {/* Voice-confirmed close bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <button
            type="button"
            onClick={onTapVoiceToClose}
            className="min-h-[46px] flex-1 px-4 rounded-xl bg-orange-500 hover:bg-orange-400 text-zinc-950 font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            <Mic className="w-4 h-4" />
            Tap Mic &amp; Say &ldquo;Close tally&rdquo;
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[46px] px-5 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-sm font-semibold text-zinc-200 cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
