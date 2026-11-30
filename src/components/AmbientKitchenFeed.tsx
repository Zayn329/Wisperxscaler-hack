import React from 'react';
import { Check, CloudOff, Printer, RefreshCw } from 'lucide-react';
import type { KOTTicket } from '../types/ops';

interface AmbientKitchenFeedProps {
  tickets: KOTTicket[];
  onEmergencyBump: (ticketId: string) => void;
  onOpenThermal: (ticket: KOTTicket) => void;
  onSyncOfflineQueue: () => void;
  offlineMode: boolean;
}

export const AmbientKitchenFeed: React.FC<AmbientKitchenFeedProps> = ({
  tickets,
  onEmergencyBump,
  onOpenThermal,
  onSyncOfflineQueue,
  offlineMode,
}) => {
  // Unified priority queue: active aggregator priority first, then active orders, served tucked at end
  const sorted = [...tickets].sort((a, b) => {
    const aServed = a.status === 'SERVED' ? 1 : 0;
    const bServed = b.status === 'SERVED' ? 1 : 0;
    if (aServed !== bServed) return aServed - bServed;

    const aPrio = a.priority === 'HIGH' ? 0 : 1;
    const bPrio = b.priority === 'HIGH' ? 0 : 1;
    if (aPrio !== bPrio) return aPrio - bPrio;

    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });

  const activeOrders = sorted.filter((t) => t.status !== 'SERVED');
  const clearedOrders = sorted.filter((t) => t.status === 'SERVED');
  const queuedCount = tickets.filter((t) => t.syncStatus === 'QUEUED_OFFLINE').length;

  return (
    <section aria-label="Ambient Live Kitchen Priority Feed" className="space-y-4">
      {/* Quiet operational header line — zero pill clutter */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-zinc-200">
            Live Counter Feed ({activeOrders.length} active)
          </span>
          <span aria-hidden="true">·</span>
          <span>Say &ldquo;Table 4 ready&rdquo; or &ldquo;Parcel 12 done&rdquo; to bump</span>
        </div>

        {queuedCount > 0 && (
          <button
            type="button"
            disabled={offlineMode}
            onClick={onSyncOfflineQueue}
            className="min-h-[38px] px-3 rounded-xl border border-amber-500/40 bg-amber-500/10 text-amber-300 text-xs font-semibold flex items-center gap-1.5 hover:bg-amber-500/20 disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Sync {queuedCount} Queued
          </button>
        )}
      </div>

      {activeOrders.length === 0 && clearedOrders.length === 0 ? (
        <div className="rounded-2xl border border-white/[0.08] bg-[#141820] p-10 text-center space-y-2">
          <p className="font-display text-xl font-bold text-zinc-100">Kitchen Queue Clear</p>
          <p className="text-sm text-zinc-400">
            Tap the neckband mic bar below or press Spacebar to speak an order.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {activeOrders.map((ticket) => {
            const isAggregator = ticket.channel === 'AGGREGATOR';
            const isTakeaway = ticket.channel === 'TAKEAWAY';
            const isQueued = ticket.syncStatus === 'QUEUED_OFFLINE';
            const isReady = ticket.status === 'READY';

            return (
              <article
                key={ticket.id}
                className={`rounded-2xl border p-4 sm:p-5 flex flex-col justify-between gap-4 transition-colors ${
                  isAggregator
                    ? 'bg-[#20140D] border-orange-500/75'
                    : isReady
                    ? 'bg-[#101C18] border-emerald-500/60'
                    : 'bg-[#141820] border-white/[0.1]'
                }`}
              >
                <div className="space-y-3">
                  {/* Top glanceable row readable from 3 feet away */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs font-mono-tabular text-zinc-400">
                        <span className="font-bold text-zinc-300">{ticket.kotNumber}</span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={
                            isAggregator
                              ? 'text-orange-400 font-bold'
                              : isTakeaway
                              ? 'text-sky-300 font-semibold'
                              : 'text-zinc-300 font-semibold'
                          }
                        >
                          {isAggregator
                            ? `${ticket.aggregator || 'ZOMATO'} PRIORITY`
                            : isTakeaway
                            ? 'TAKEAWAY PARCEL'
                            : 'DINE-IN'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {new Date(ticket.createdAt).toLocaleTimeString('en-IN', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>

                      <h2
                        className={`font-display text-2xl sm:text-3xl font-extrabold tracking-tight mt-1 truncate ${
                          isAggregator
                            ? 'text-orange-300'
                            : isReady
                            ? 'text-emerald-300'
                            : 'text-white'
                        }`}
                      >
                        {ticket.label}
                      </h2>
                    </div>

                    <div className="text-right shrink-0">
                      <p className="font-mono-tabular text-xl font-extrabold text-white">
                        ₹{ticket.totalAmount}
                      </p>
                      <p
                        className={`text-xs font-bold tracking-wide mt-0.5 ${
                          ticket.paymentState === 'PAID'
                            ? 'text-emerald-400'
                            : isReady
                            ? 'text-emerald-300'
                            : 'text-orange-400'
                        }`}
                      >
                        {ticket.paymentState === 'PAID' ? 'PAID' : ticket.status}
                      </p>
                    </div>
                  </div>

                  {/* Offline Whisper indicator when queued */}
                  {isQueued && (
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-300">
                      <CloudOff className="w-4 h-4 shrink-0" />
                      <span>Offline Whisper · Queued Sync</span>
                    </div>
                  )}

                  {/* High-contrast large item lines for 3-foot legibility */}
                  <ul className="divide-y divide-white/[0.08] border-t border-white/[0.08]">
                    {ticket.items.map((item) => (
                      <li key={item.id} className="py-2.5 flex items-baseline justify-between gap-3">
                        <div className="min-w-0">
                          <span className="font-mono-tabular text-xl font-extrabold text-orange-400 mr-2.5">
                            {item.quantity}×
                          </span>
                          <span className="text-lg font-bold text-white leading-snug">
                            {item.name}
                          </span>
                          {item.modifiers.length > 0 && (
                            <span className="block text-sm font-semibold text-amber-300 mt-0.5 pl-8">
                              {item.modifiers.join(' · ')}
                            </span>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Large emergency touch-bump fallback + compact 58mm slip button */}
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => onEmergencyBump(ticket.id)}
                    className={`min-h-[46px] flex-1 px-4 rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                      isReady
                        ? 'bg-emerald-500 hover:bg-emerald-400 text-zinc-950'
                        : 'bg-white/10 hover:bg-white/15 text-white'
                    }`}
                  >
                    <Check className="w-4 h-4" />
                    {isReady ? 'Bump Done' : 'Emergency Bump Ready'}
                  </button>

                  <button
                    type="button"
                    onClick={() => onOpenThermal(ticket)}
                    aria-label={`58mm thermal receipt for ${ticket.label}`}
                    title="58mm Thermal Slip"
                    className="min-h-[46px] min-w-[48px] px-3 rounded-xl border border-white/10 bg-[#0B0D11] hover:bg-white/10 text-zinc-300 flex items-center justify-center cursor-pointer"
                  >
                    <Printer className="w-4 h-4" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Recently bumped / cleared tickets */}
      {clearedOrders.length > 0 && (
        <div className="pt-2 space-y-2">
          <p className="text-xs font-medium text-zinc-500">
            Recently Cleared ({clearedOrders.length})
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {clearedOrders.slice(0, 4).map((ticket) => (
              <div
                key={ticket.id}
                className="rounded-xl border border-white/[0.06] bg-[#11141B] px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs text-zinc-400"
              >
                <div className="min-w-0">
                  <span className="font-display font-bold text-zinc-200 block truncate">
                    {ticket.label}
                  </span>
                  <span className="font-mono-tabular text-zinc-500">
                    {ticket.items.map((i) => `${i.quantity}× ${i.name}`).join(', ')}
                  </span>
                </div>
                <span className="font-mono-tabular font-bold text-emerald-400 shrink-0">
                  {ticket.paymentState === 'PAID' ? `₹${ticket.totalAmount} PAID` : 'DONE'}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};
