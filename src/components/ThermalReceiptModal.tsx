import React, { useState } from 'react';
import { Check, Printer, X } from 'lucide-react';
import type { KOTTicket } from '../types/ops';

interface ThermalReceiptModalProps {
  ticket: KOTTicket | null;
  onClose: () => void;
}

export const ThermalReceiptModal: React.FC<ThermalReceiptModalProps> = ({ ticket, onClose }) => {
  const [printed, setPrinted] = useState(false);

  if (!ticket) return null;

  const handleSimPrint = () => {
    setPrinted(true);
    setTimeout(() => setPrinted(false), 2200);
  };

  const formattedTime = new Date(ticket.createdAt).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="58mm Thermal KOT Receipt Preview"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
    >
      <div className="w-full max-w-xs space-y-3">
        <div className="flex items-center justify-between text-xs text-zinc-300">
          <span className="font-semibold">58mm Thermal KOT Preview (32-col ESC/POS)</span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close receipt preview"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg bg-[#141820] border border-white/10 text-zinc-300 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 58mm thermal paper sheet */}
        <div className="bg-[#F8FAFC] text-zinc-950 font-mono-tabular text-xs p-4 pb-6 rounded-t-lg shadow-2xl thermal-edge-bottom leading-relaxed">
          <div className="text-center border-b border-dashed border-zinc-400 pb-2">
            <p className="font-bold text-sm tracking-tight">CHAITAPRI CAFE &amp; QSR</p>
            <p className="text-[11px] text-zinc-600">KITCHEN ORDER TICKET (58mm)</p>
          </div>

          <div className="py-2 border-b border-dashed border-zinc-400 space-y-0.5 text-[11px]">
            <div className="flex justify-between">
              <span>KOT: {ticket.kotNumber}</span>
              <span>{formattedTime}</span>
            </div>
            <div className="flex justify-between font-bold text-xs">
              <span>DEST: {ticket.label.toUpperCase()}</span>
              <span>{ticket.channel}</span>
            </div>
            <div className="flex justify-between text-zinc-600">
              <span>ENGINE: {ticket.engine === 'WhisperCppWASM' ? 'WASM-OFFLINE' : 'WF-WS'}</span>
              <span>{ticket.priority}</span>
            </div>
          </div>

          <div className="py-2 border-b border-dashed border-zinc-400">
            <div className="flex justify-between font-bold text-[11px] pb-1 border-b border-zinc-300">
              <span>QTY ITEM</span>
              <span>AMT</span>
            </div>
            <ul className="divide-y divide-zinc-200 pt-1">
              {ticket.items.map((item) => (
                <li key={item.id} className="py-1.5">
                  <div className="flex justify-between font-bold">
                    <span>
                      {item.quantity} x {item.name}
                    </span>
                    <span>₹{item.unitPrice * item.quantity}</span>
                  </div>
                  {item.modifiers.length > 0 && (
                    <div className="text-[11px] text-zinc-700 pl-3">
                      &gt;&gt; {item.modifiers.join(', ').toUpperCase()}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </div>

          <div className="pt-2 flex justify-between font-bold text-sm">
            <span>TOTAL</span>
            <span>₹{ticket.totalAmount}.00</span>
          </div>

          <p className="text-center text-[10px] text-zinc-600 mt-3 pt-2 border-t border-dashed border-zinc-400">
            *** COUNTERVOICE HANDS-FREE KOT ***
          </p>
        </div>

        <button
          type="button"
          onClick={handleSimPrint}
          className="w-full min-h-[46px] rounded-xl bg-orange-500 hover:bg-orange-400 text-zinc-950 font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          {printed ? (
            <>
              <Check className="w-4 h-4" />
              Sent to Simulated Bluetooth 58mm Printer
            </>
          ) : (
            <>
              <Printer className="w-4 h-4" />
              Print 58mm KOT Slip (Simulated)
            </>
          )}
        </button>
      </div>
    </div>
  );
};
