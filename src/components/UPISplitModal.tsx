import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { CheckCircle2, Clock, Smartphone, X } from 'lucide-react';
import type { KOTTicket, SplitShare } from '../types/ops';

interface UPISplitModalProps {
  ticket: KOTTicket | null;
  onClose: () => void;
  onUpdateSplitCount: (ticketId: string, splitCount: number) => void;
  onMarkSplitPaid: (
    ticketId: string,
    splitIndex: number,
    provider: 'GPay' | 'PhonePe',
    utr: string
  ) => void;
}

export const UPISplitModal: React.FC<UPISplitModalProps> = ({
  ticket,
  onClose,
  onUpdateSplitCount,
  onMarkSplitPaid,
}) => {
  const [selectedSplitIdx, setSelectedSplitIdx] = useState(0);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [webhookBusy, setWebhookBusy] = useState(false);
  const [justPaidAmount, setJustPaidAmount] = useState<number | null>(null);

  const splits: SplitShare[] =
    ticket?.splits && ticket.splits.length > 0
      ? ticket.splits
      : ticket
      ? [
          {
            index: 0,
            label: 'Full Bill',
            amount: ticket.totalAmount,
            status: ticket.paymentState === 'PAID' ? 'PAID' : 'PENDING',
          },
        ]
      : [];

  const activeSplit = splits[selectedSplitIdx] || splits[0];

  useEffect(() => {
    setSelectedSplitIdx(0);
    setJustPaidAmount(null);
  }, [ticket?.id]);

  // Auto-dismiss overlay with chime confirmation 1.8s after webhook fires
  useEffect(() => {
    if (justPaidAmount === null) return;
    const timer = window.setTimeout(() => {
      onClose();
    }, 1800);
    return () => window.clearTimeout(timer);
  }, [justPaidAmount, onClose]);

  useEffect(() => {
    if (!ticket || !activeSplit) return;
    const upiUri = `upi://pay?pa=countervoice@okicici&pn=ChaiTapri%20Cafe&am=${activeSplit.amount.toFixed(
      2
    )}&cu=INR&tn=${encodeURIComponent(`${ticket.label}-${activeSplit.label}`)}`;

    QRCode.toDataURL(upiUri, {
      width: 240,
      margin: 2,
      color: { dark: '#0B0D11', light: '#FFFFFF' },
    })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(''));
  }, [ticket, activeSplit]);

  if (!ticket || !activeSplit) return null;

  const triggerSimulatedWebhook = async (provider: 'GPay' | 'PhonePe') => {
    setWebhookBusy(true);
    try {
      const resp = await fetch('/api/upi/webhook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ticketId: ticket.id,
          splitIndex: activeSplit.index,
          amount: activeSplit.amount,
          provider,
        }),
      });
      const json = (await resp.json()) as {
        ok: boolean;
        utr?: string;
        provider?: 'GPay' | 'PhonePe';
      };
      if (json.ok) {
        onMarkSplitPaid(
          ticket.id,
          activeSplit.index,
          json.provider || provider,
          json.utr || `${provider.toUpperCase()}9042`
        );
        setJustPaidAmount(activeSplit.amount);
      }
    } finally {
      setWebhookBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Voice-Triggered UPI Split QR Overlay"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 backdrop-blur-md p-4"
    >
      <div className="w-full max-w-md rounded-3xl border border-white/15 bg-[#141820] p-5 sm:p-6 space-y-4 max-h-[92vh] overflow-y-auto shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-mono-tabular text-orange-400 font-semibold">
              VOICE UPI COLLECT · {ticket.kotNumber}
            </p>
            <h2 className="font-display text-2xl font-extrabold text-white mt-0.5">
              {ticket.label} — ₹{ticket.totalAmount}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close UPI overlay"
            className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl border border-white/10 text-zinc-300 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Split count indicator */}
        {splits.length > 1 && (
          <div className="grid grid-cols-2 gap-2">
            {splits.map((s) => (
              <button
                key={s.index}
                type="button"
                onClick={() => setSelectedSplitIdx(s.index)}
                className={`min-h-[52px] p-3 rounded-2xl border text-left transition-colors cursor-pointer ${
                  selectedSplitIdx === s.index
                    ? 'border-orange-500 bg-orange-500/10'
                    : 'border-white/10 bg-[#0B0D11]'
                }`}
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-zinc-200">{s.label}</span>
                  <span
                    className={`font-bold ${
                      s.status === 'PAID' ? 'text-emerald-400' : 'text-amber-300'
                    }`}
                  >
                    {s.status}
                  </span>
                </div>
                <p className="font-mono-tabular text-lg font-extrabold text-white mt-0.5">
                  ₹{s.amount}
                </p>
              </button>
            ))}
          </div>
        )}

        {/* Scannable QR Code or Auto-Dismiss Paid Banner */}
        <div className="rounded-2xl bg-white p-5 flex flex-col items-center text-center space-y-2">
          {activeSplit.status === 'PAID' || justPaidAmount !== null ? (
            <div className="py-8 flex flex-col items-center gap-2 text-emerald-700">
              <CheckCircle2 className="w-16 h-16 text-emerald-600" />
              <p className="font-display text-2xl font-extrabold">
                ₹{justPaidAmount ?? activeSplit.amount} RECEIVED
              </p>
              <p className="font-mono-tabular text-xs text-zinc-700">
                {activeSplit.provider || 'UPI'} · UTR {activeSplit.utr || 'CONFIRMED'}
              </p>
              {justPaidAmount !== null && (
                <p className="text-xs font-semibold text-emerald-700 mt-1">
                  Auto-closing overlay...
                </p>
              )}
            </div>
          ) : (
            <>
              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt={`UPI QR for ₹${activeSplit.amount}`}
                  className="w-48 h-48"
                />
              ) : (
                <div className="w-48 h-48 flex items-center justify-center text-zinc-500 text-xs">
                  Generating QR...
                </div>
              )}
              <div className="text-zinc-900">
                <p className="font-mono-tabular text-2xl font-extrabold">
                  ₹{activeSplit.amount}.00
                </p>
                <p className="text-xs font-semibold text-zinc-600 flex items-center justify-center gap-1 mt-0.5">
                  <Clock className="w-3.5 h-3.5 text-amber-600" />
                  WAITING FOR UPI · countervoice@okicici
                </p>
              </div>
            </>
          )}
        </div>

        {/* Emergency split adjuster & simulated webhook test trigger */}
        {activeSplit.status !== 'PAID' && justPaidAmount === null && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span>Split Ways</span>
              <div className="flex items-center gap-1.5">
                {[1, 2, 3, 4].map((count) => (
                  <button
                    key={count}
                    type="button"
                    onClick={() => {
                      setSelectedSplitIdx(0);
                      onUpdateSplitCount(ticket.id, count);
                    }}
                    className={`min-h-[34px] px-2.5 rounded-lg text-xs font-bold cursor-pointer ${
                      splits.length === count
                        ? 'bg-orange-500 text-zinc-950'
                        : 'bg-[#0B0D11] border border-white/10 text-zinc-300'
                    }`}
                  >
                    {count === 1 ? 'Full' : `${count}x`}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={webhookBusy}
                onClick={() => triggerSimulatedWebhook('GPay')}
                className="min-h-[46px] px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-bold text-xs flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                <Smartphone className="w-4 h-4" />
                Simulate GPay Paid
              </button>
              <button
                type="button"
                disabled={webhookBusy}
                onClick={() => triggerSimulatedWebhook('PhonePe')}
                className="min-h-[46px] px-3 rounded-xl border border-emerald-500/40 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 font-bold text-xs flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                <Smartphone className="w-4 h-4" />
                PhonePe Paid
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
