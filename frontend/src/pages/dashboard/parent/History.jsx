import React, { useState, useEffect, useCallback } from 'react';
import { useOutletContext } from 'react-router-dom';
import { ethers }           from 'ethers';

const FEE_CATEGORIES = ['Tuition', 'Transport', 'Lunch', 'Books', 'Sports', 'Other'];
const short = (hex) => hex ? `${hex.slice(0, 6)}...${hex.slice(-4)}` : '';

// ── Status pill ───────────────────────────────────────────────────────────────
const CategoryPill = ({ index }) => {
  const colours = [
    'bg-purple-500/15 text-purple-300 border-purple-500/20',
    'bg-blue-500/15   text-blue-300   border-blue-500/20',
    'bg-emerald-500/15 text-emerald-300 border-emerald-500/20',
    'bg-amber-500/15  text-amber-300  border-amber-500/20',
    'bg-rose-500/15   text-rose-300   border-rose-500/20',
    'bg-gray-500/15   text-gray-300   border-gray-500/20',
  ];
  return (
    <span className={`text-xs px-2 py-0.5 rounded-full border
                      ${colours[index] ?? colours[5]}`}>
      {FEE_CATEGORIES[index] ?? 'Other'}
    </span>
  );
};

const History = () => {
  const { studentId, schoolContract } = useOutletContext();

  const [events,    setEvents]   = useState([]);
  const [loading,   setLoading]  = useState(true);
  const [error,     setError]    = useState('');
  const [chainId,   setChainId]  = useState(null);

  // Stats derived from events
  const totalPaid    = events.reduce((sum, e) => sum + parseFloat(e.amount || '0'), 0);
  const uniqueFees   = new Set(events.map(e => e.feeId)).size;

  // ── Load payment events ────────────────────────────────────────────────────
  const loadHistory = useCallback(async () => {
    if (!schoolContract) return;
    setLoading(true);
    setError('');
    try {
      const signer   = schoolContract.runner;
      const provider = signer.provider;
      const network  = await provider.getNetwork();
      setChainId(Number(network.chainId));

      const parentAddress = await signer.getAddress();

      // Query PaymentProcessed events where payer === parentAddress
      const filter = schoolContract.filters.PaymentProcessed(
        null, null, parentAddress
      );
      const rawEvents = await schoolContract.queryFilter(filter, -50000);

      // Enrich with fee metadata + block timestamp
      const rows = await Promise.all(
        rawEvents.map(async (ev) => {
          const { linkId, feeId } = ev.args;

          let category = null;
          let deadline = null;
          try {
            const meta = await schoolContract.getFeeMetadata(feeId);
            category   = Number(meta.category);
            deadline   = new Date(Number(meta.deadline) * 1000);
          } catch { /* fee may have been deactivated */ }

          let timestamp = null;
          try {
            const block = await provider.getBlock(ev.blockNumber);
            timestamp   = block ? new Date(block.timestamp * 1000) : null;
          } catch { /* block fetch optional */ }

          return {
            txHash:    ev.transactionHash,
            blockNum:  ev.blockNumber,
            linkId,
            feeId,
            category,
            deadline,
            timestamp,
            // Amount is encrypted on-chain — not available without CoFHE decrypt.
            // We surface the tx hash so parents can verify on-chain.
            amount: null,
          };
        })
      );

      // Newest first
      rows.sort((a, b) => b.blockNum - a.blockNum);
      setEvents(rows);
    } catch (e) {
      setError(`Could not load payment history: ${e.message}`);
    } finally {
      setLoading(false);
    }
  }, [schoolContract]);

  useEffect(() => { loadHistory(); }, [loadHistory]);

  // Build Arbiscan URL based on chainId
  const explorerTx = (txHash) => {
    if (chainId === 421614)
      return `https://sepolia.arbiscan.io/tx/${txHash}`;
    if (chainId === 11155111)
      return `https://sepolia.etherscan.io/tx/${txHash}`;
    return `#`;
  };

  return (
    <div className="min-h-[calc(100vh-64px)] bg-[#080810] px-6 py-8">
      <div className="max-w-2xl mx-auto space-y-8">

        {/* Header */}
        <div>
          <p className="text-xs text-purple-400 uppercase tracking-widest mb-1">
            Parent Portal
          </p>
          <h1 className="text-2xl font-bold text-white">Payment History</h1>
          <p className="text-gray-600 text-sm mt-1">
            Student: <span className="font-mono text-gray-500">{studentId}</span>
          </p>
        </div>

        {/* Summary stats */}
        {!loading && events.length > 0 && (
          <div className="grid grid-cols-2 gap-4">
            <div className="bg-white/3 border border-white/8 rounded-2xl p-5">
              <p className="text-xs text-gray-500 uppercase tracking-widest mb-2">
                Payments Made
              </p>
              <p className="text-3xl font-bold text-white">{events.length}</p>
              <p className="text-xs text-gray-600 mt-1">on-chain transactions</p>
            </div>
            <div className="bg-white/3 border border-purple-500/20 rounded-2xl p-5">
              <p className="text-xs text-gray-500 uppercase tracking-widest mb-2">
                Fees Covered
              </p>
              <p className="text-3xl font-bold text-white">{uniqueFees}</p>
              <p className="text-xs text-gray-600 mt-1">unique fee schedules</p>
            </div>
          </div>
        )}

        {/* Privacy note */}
        <div className="flex items-start gap-3 px-4 py-3
                        bg-purple-500/5 border border-purple-500/15 rounded-2xl">
          <span className="text-base shrink-0 mt-0.5">🔒</span>
          <p className="text-gray-600 text-xs leading-relaxed">
            Payment amounts are encrypted on-chain via FHE.
            Transaction hashes link to the public blockchain record —
            amounts are only visible to your wallet and the school admin.
          </p>
        </div>

        {/* Error */}
        {error && (
          <div className="flex items-start gap-2 px-4 py-3 rounded-xl border
                          bg-red-500/10 border-red-500/20 text-red-400 text-sm">
            <span>✕</span><span>{error}</span>
          </div>
        )}

        {/* List */}
        {loading ? (
          <div className="space-y-3">
            {[1,2,3,4].map(i => (
              <div key={i}
                className="h-20 bg-white/3 border border-white/5
                           rounded-2xl animate-pulse" />
            ))}
          </div>
        ) : events.length === 0 && !error ? (
          <div className="text-center py-20">
            <p className="text-4xl mb-4">🧾</p>
            <p className="text-gray-500 text-sm mb-1">No payments made yet.</p>
            <p className="text-gray-700 text-xs">
              Payments you make will appear here.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {events.map((ev, i) => (
              <div key={ev.txHash + i}
                className="bg-white/3 border border-white/8 rounded-2xl
                           overflow-hidden">

                {/* Main row */}
                <div className="flex items-center justify-between px-5 py-4">
                  <div className="flex items-start gap-3 min-w-0">
                    {/* Icon */}
                    <div className="w-9 h-9 rounded-full bg-emerald-500/15
                                    border border-emerald-500/20
                                    flex items-center justify-center shrink-0">
                      <svg className="w-4 h-4 text-emerald-400" fill="none"
                        viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round"
                          d="M5 13l4 4L19 7"/>
                      </svg>
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap mb-1">
                        <span className="text-white text-sm font-medium">
                          Payment confirmed
                        </span>
                        {ev.category !== null && (
                          <CategoryPill index={ev.category} />
                        )}
                      </div>
                      <div className="flex items-center gap-2 flex-wrap">
                        {ev.timestamp && (
                          <span className="text-xs text-gray-500">
                            {ev.timestamp.toLocaleDateString('en-GB', {
                              day:   '2-digit',
                              month: 'short',
                              year:  'numeric',
                              hour:  '2-digit',
                              minute:'2-digit',
                            })}
                          </span>
                        )}
                        {ev.deadline && (
                          <span className="text-xs text-gray-600">
                            · Fee due {ev.deadline.toLocaleDateString()}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Amount + link */}
                  <div className="text-right shrink-0 ml-3">
                    <div className="flex items-center gap-1.5 mb-1">
                      <span className="text-purple-400 text-xs">🔒</span>
                      <span className="text-xs text-gray-500 font-mono">encrypted</span>
                    </div>
                    <a
                      href={explorerTx(ev.txHash)}
                      target="_blank" rel="noreferrer"
                      className="text-xs text-purple-400 hover:text-purple-300
                                 transition-colors">
                      View tx ↗
                    </a>
                  </div>
                </div>

                {/* Tx hash strip */}
                <div className="flex items-center gap-2 mx-5 mb-4
                                bg-black/20 border border-white/5
                                rounded-lg px-3 py-1.5">
                  <span className="text-xs text-gray-600 font-mono truncate">
                    {ev.txHash}
                  </span>
                  <button
                    onClick={() => navigator.clipboard.writeText(ev.txHash)}
                    className="shrink-0 text-gray-600 hover:text-gray-400
                               transition-colors p-0.5">
                    <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24"
                      stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round"
                        d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2
                           m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0
                           00-2 2v8a2 2 0 002 2z"/>
                    </svg>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Refresh */}
        {!loading && (
          <div className="text-center">
            <button
              onClick={loadHistory}
              className="text-xs text-gray-600 hover:text-gray-400
                         transition-colors underline">
              Refresh history
            </button>
          </div>
        )}

      </div>
    </div>
  );
};

export default History;