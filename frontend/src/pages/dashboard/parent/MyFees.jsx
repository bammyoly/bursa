import React, { useState, useEffect, useCallback } from 'react';
import { useOutletContext } from 'react-router-dom';
import { ethers }           from 'ethers';
import { getGasOverrides }  from '../../../utils/gas';
import useCofhe             from '../../../hooks/useCofhe';

const FEE_CATEGORIES = ['Tuition', 'Transport', 'Lunch', 'Books', 'Sports', 'Other'];
const fmt   = (micro) => (Number(BigInt(micro)) / 1e6).toFixed(2);
const short = (hex)   => hex ? `${hex.slice(0, 6)}...${hex.slice(-4)}` : '';

const inputCls = `w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3
  text-sm text-white placeholder-gray-600
  focus:outline-none focus:border-purple-500/50 transition-colors`;

// ── Individual fee card ───────────────────────────────────────────────────────
const FeeCard = ({ fee, decrypt, cofheReady, schoolContract, onPaid }) => {
  const [amounts,    setAmounts]    = useState(null);
  const [decrypting, setDecrypting] = useState(false);
  const [payOpen,    setPayOpen]    = useState(false);
  const [payAmt,     setPayAmt]     = useState('');
  const [paying,     setPaying]     = useState(false);
  const [fb,         setFb]         = useState('');

  const isOverdue   = fee.deadline < new Date();
  const isFullyPaid = amounts !== null && parseFloat(amounts.remaining) <= 0;

  // ── Decrypt via cofhe SDK ─────────────────────────────────────────────────
  const handleDecrypt = async () => {
    if (!cofheReady) { setFb('Encryption client not ready yet.'); return; }
    setDecrypting(true);
    setFb('');
    try {
      // Get encrypted handles from contract (ACL already granted in scheduleFee)
      const { totalHandle, paidHandle } =
        await schoolContract.getMyFeeHandles(fee.feeId);

      // Decrypt via cofhe SDK — discovers correct method automatically
      const [total, paid] = await Promise.all([
        decrypt(totalHandle),
        decrypt(paidHandle),
      ]);

      const remaining = total - paid;
      setAmounts({ total: fmt(total), paid: fmt(paid), remaining: fmt(remaining) });
      if (remaining > 0n) setPayAmt(fmt(remaining));
    } catch (e) {
      setFb(e.message);
    } finally {
      setDecrypting(false);
    }
  };

  // ── Pay directly — no link required ─────────────────────────────────────
  const handlePay = async () => {
    if (!payAmt || parseFloat(payAmt) <= 0) return;
    setPaying(true);
    setFb('');
    try {
      const signer   = schoolContract.runner;
      const provider = signer.provider;
      const amount   = ethers.parseUnits(payAmt, 6);
      const overrides = await getGasOverrides(provider);

      // Approve SchoolContract to spend parent's USDC
      const deployments = (await import('../../../contracts/deployments.json')).default;
      const usdc = new ethers.Contract(
        deployments.contracts.USDC,
        ['function approve(address spender, uint256 amount) returns (bool)'],
        signer
      );
      const approveTx = await usdc.approve(
        await schoolContract.getAddress(), amount, overrides
      );
      await approveTx.wait();

      // payDirect — no linkId needed, contract verifies msg.sender === parentWallet
      const payTx = await schoolContract.payDirect(fee.feeId, amount, overrides);
      await payTx.wait();

      setPayOpen(false);
      setAmounts(null);   // reset — parent re-decrypts to see updated balance
      setPayAmt('');
      onPaid?.();
    } catch (e) {
      setFb(e.reason ?? e.message ?? 'Payment failed.');
    } finally {
      setPaying(false);
    }
  };

  return (
    <div className={`bg-white/3 border rounded-2xl overflow-hidden transition-all
      ${isFullyPaid
        ? 'border-emerald-500/20'
        : isOverdue ? 'border-red-500/15' : 'border-white/8'}`}>

      {/* Card body */}
      <div className="p-5">
        <div className="flex items-start justify-between gap-3">

          {/* Left — category + deadline */}
          <div>
            <div className="flex items-center gap-2 flex-wrap mb-2">
              <span className="text-xs px-2.5 py-0.5 rounded-full border
                               bg-purple-500/15 text-purple-300 border-purple-500/20">
                {FEE_CATEGORIES[fee.category]}
              </span>
              {isFullyPaid && (
                <span className="text-xs px-2.5 py-0.5 rounded-full border
                                 bg-emerald-500/15 text-emerald-300 border-emerald-500/20">
                  ✓ Paid
                </span>
              )}
              {!isFullyPaid && isOverdue && (
                <span className="text-xs px-2.5 py-0.5 rounded-full border
                                 bg-red-500/15 text-red-300 border-red-500/20">
                  Overdue
                </span>
              )}
            </div>
            <p className="text-xs text-gray-500">
              Due {fee.deadline.toLocaleDateString()}
              <span className="mx-1.5 text-gray-700">·</span>
              <span className="font-mono">{short(fee.feeId)}</span>
            </p>
          </div>

          {/* Right — amount or decrypt button */}
          <div className="text-right shrink-0">
            {amounts ? (
              <div>
                <p className={`text-xl font-bold
                  ${isFullyPaid ? 'text-emerald-400' : 'text-white'}`}>
                  {isFullyPaid
                    ? '✓ Paid'
                    : `${amounts.remaining} USDC`}
                </p>
                <p className="text-xs text-gray-600 mt-0.5">
                  {amounts.paid} of {amounts.total} paid
                </p>
              </div>
            ) : (
              <button
                onClick={handleDecrypt}
                disabled={decrypting || !cofheReady}
                className="flex items-center gap-1.5 px-3 py-1.5
                           bg-purple-500/15 hover:bg-purple-500/25
                           border border-purple-500/20 text-purple-300
                           text-xs rounded-lg transition-all
                           disabled:opacity-40 disabled:cursor-not-allowed">
                {decrypting
                  ? <svg className="w-3 h-3 animate-spin" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10"
                        stroke="currentColor" strokeWidth="4"/>
                      <path className="opacity-75" fill="currentColor"
                        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
                    </svg>
                  : '🔒'}
                {decrypting ? 'Signing...' : 'Reveal Amount'}
              </button>
            )}
          </div>
        </div>

        {/* Progress bar */}
        {amounts && (
          <div className="mt-4 h-1.5 bg-white/5 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-purple-500 to-indigo-500
                         rounded-full transition-all duration-700"
              style={{ width: `${Math.min(100,
                (parseFloat(amounts.paid) / parseFloat(amounts.total)) * 100
              )}%` }}
            />
          </div>
        )}

        {/* Error */}
        {fb && <p className="text-xs text-red-400 mt-3">{fb}</p>}

        {/* Pay button — only shown after decrypt reveals a remaining balance */}
        {amounts && !isFullyPaid && fee.isActive && (
          <div className="mt-4">
            <button
              onClick={() => setPayOpen(o => !o)}
              disabled={paying}
              className="flex items-center gap-2 px-4 py-2
                         bg-purple-600 hover:bg-purple-500 text-white
                         text-sm font-bold rounded-xl transition-all
                         hover:scale-105 active:scale-95
                         disabled:opacity-40 shadow-lg shadow-purple-500/20">
              {payOpen ? 'Cancel' : 'Pay Fee →'}
            </button>
          </div>
        )}
      </div>

      {/* Inline payment panel */}
      {payOpen && amounts && !isFullyPaid && (
        <div className="border-t border-white/8 bg-black/20 px-5 py-4 space-y-3">
          <p className="text-xs text-gray-500 uppercase tracking-widest">
            Make Payment
          </p>

          <div>
            <label className="text-xs text-gray-500 mb-1.5 block">
              Amount (USDC)
              <button
                onClick={() => setPayAmt(amounts.remaining)}
                className="ml-2 text-purple-400 hover:text-purple-300 text-xs">
                Max: {amounts.remaining}
              </button>
            </label>
            <input
              className={inputCls}
              type="number" min="0.01" step="0.01"
              placeholder="0.00"
              value={payAmt}
              onChange={e => setPayAmt(e.target.value)}
            />
            <p className="text-xs text-gray-600 mt-1">
              Partial payments supported — pay any amount up to the remaining balance.
            </p>
          </div>

          <button
            onClick={handlePay}
            disabled={paying || !payAmt}
            className="w-full flex items-center justify-center gap-2 py-3
                       bg-purple-600 hover:bg-purple-500 text-white
                       font-bold text-sm rounded-xl transition-all
                       disabled:opacity-40 disabled:cursor-not-allowed">
            {paying ? (
              <>
                <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10"
                    stroke="currentColor" strokeWidth="4"/>
                  <path className="opacity-75" fill="currentColor"
                    d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
                </svg>
                Processing...
              </>
            ) : `Pay ${payAmt ? payAmt + ' USDC' : ''}`}
          </button>
        </div>
      )}
    </div>
  );
};

// ── Main ──────────────────────────────────────────────────────────────────────
const MyFees = () => {
  const { studentId, schoolContract } = useOutletContext();
  const { ready: cofheReady, loading: cofheLoading, decrypt } = useCofhe();

  const [fees,       setFees]      = useState([]);
  const [loading,    setLoading]   = useState(true);
  const [error,      setError]     = useState('');

  // Quick pay via pasted link
  const [quickLink,  setQuickLink] = useState('');
  const [quickOrder, setQuickOrder] = useState(null);
  const [quickMeta,  setQuickMeta]  = useState(null);
  const [quickAmt,   setQuickAmt]   = useState('');
  const [quickErr,   setQuickErr]   = useState('');
  const [quickLooking, setQuickLooking] = useState(false);
  const [quickPaying,  setQuickPaying]  = useState(false);

  const loadFees = useCallback(async () => {
    if (!schoolContract || !studentId) return;
    setLoading(true);
    setError('');
    try {
      const studentId32 = ethers.keccak256(ethers.toUtf8Bytes(studentId));
      const filter      = schoolContract.filters.FeeScheduled(null, studentId32);
      const events      = await schoolContract.queryFilter(filter, -50000);

      const rows = await Promise.all(events.map(async ev => {
        const m = await schoolContract.getFeeMetadata(ev.args.feeId);
        return {
          feeId:     ev.args.feeId,
          category:  Number(m.category),
          deadline:  new Date(Number(m.deadline) * 1000),
          isActive:  m.isActive,
          createdAt: Number(m.createdAt),
        };
      }));

      rows.sort((a, b) => {
        if (a.isActive !== b.isActive) return a.isActive ? -1 : 1;
        return b.createdAt - a.createdAt;
      });

      setFees(rows);
    } catch (e) {
      setError(`Could not load fees: ${e.message}`);
    } finally {
      setLoading(false);
    }
  }, [schoolContract, studentId]);

  // ── Quick pay: resolve pasted link ────────────────────────────────────────
  const handleQuickLookup = async () => {
    const raw = quickLink.trim();
    if (!raw) return;
    const linkId = raw.startsWith('0x') ? raw : raw.split('/').pop();
    setQuickLooking(true);
    setQuickErr(''); setQuickOrder(null); setQuickMeta(null);
    try {
      const o = await schoolContract.getPaymentOrder(linkId);
      if (!o.isActive) { setQuickErr('This link has been deactivated.'); return; }
      if (o.expiresAt !== 0n && BigInt(Math.floor(Date.now() / 1000)) > o.expiresAt) {
        setQuickErr('This link has expired.'); return;
      }
      const meta = await schoolContract.getFeeMetadata(o.feeId);
      setQuickOrder({ ...o, linkId });
      setQuickMeta(meta);
    } catch (e) { setQuickErr(e.reason ?? e.message ?? 'Link not found.'); }
    finally { setQuickLooking(false); }
  };

  const handleQuickPay = async () => {
    if (!quickAmt || !quickOrder) return;
    setQuickPaying(true);
    setQuickErr('');
    try {
      const signer    = schoolContract.runner;
      const amount    = ethers.parseUnits(quickAmt, 6);
      const overrides = await getGasOverrides(signer.provider);
      const deployments = (await import('../../../contracts/deployments.json')).default;
      const usdc = new ethers.Contract(
        deployments.contracts.USDC,
        ['function approve(address spender, uint256 amount) returns (bool)'],
        signer
      );
      await (await usdc.approve(await schoolContract.getAddress(), amount, overrides)).wait();
      await (await schoolContract.processPayment(quickOrder.linkId, amount, overrides)).wait();
      setQuickLink(''); setQuickOrder(null); setQuickMeta(null); setQuickAmt('');
      loadFees();
    } catch (e) { setQuickErr(e.reason ?? e.message ?? 'Payment failed.'); }
    finally { setQuickPaying(false); }
  };

  useEffect(() => { loadFees(); }, [loadFees]);
  const active   = fees.filter(f =>  f.isActive);
  const inactive = fees.filter(f => !f.isActive);

  return (
    <div className="min-h-[calc(100vh-64px)] bg-[#080810] px-6 py-8">
      <div className="max-w-2xl mx-auto space-y-8">

        {/* Header */}
        <div>
          <p className="text-xs text-purple-400 uppercase tracking-widest mb-1">
            Parent Portal
          </p>
          <h1 className="text-2xl font-bold text-white">My Fees</h1>
          <p className="text-gray-600 text-sm mt-1">
            Student: <span className="font-mono text-gray-500">{studentId}</span>
          </p>
        </div>

        {/* ── Quick Pay panel ──────────────────────────────────────────── */}
        <div className="bg-white/3 border border-purple-500/20 rounded-2xl p-5">
          <div className="flex items-center gap-2 mb-3">
            <span className="text-base">⚡</span>
            <h2 className="text-white font-semibold text-sm">Quick Pay</h2>
            <span className="text-xs text-gray-600">
              — paste a payment link to pay instantly
            </span>
          </div>

          <div className="flex gap-2">
            <input
              className={`flex-1 bg-white/5 border border-white/10 rounded-xl
                         px-4 py-2.5 text-sm text-white placeholder-gray-600
                         focus:outline-none focus:border-purple-500/50 transition-colors`}
              placeholder="Paste link or 0x… link ID"
              value={quickLink}
              onChange={e => { setQuickLink(e.target.value); setQuickOrder(null); setQuickErr(''); }}
              onKeyDown={e => e.key === 'Enter' && handleQuickLookup()}
            />
            <button
              onClick={handleQuickLookup}
              disabled={quickLooking || !quickLink.trim()}
              className="px-4 py-2.5 bg-purple-600 hover:bg-purple-500 text-white
                         text-sm font-bold rounded-xl transition-all
                         disabled:opacity-40 shrink-0">
              {quickLooking
                ? <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10"
                      stroke="currentColor" strokeWidth="4"/>
                    <path className="opacity-75" fill="currentColor"
                      d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
                  </svg>
                : 'Look up'}
            </button>
          </div>

          {quickErr && (
            <p className="text-xs text-red-400 mt-2">{quickErr}</p>
          )}

          {quickOrder && quickMeta && (
            <div className="mt-4 space-y-3 border-t border-white/5 pt-4">
              <div className="flex items-center gap-3">
                <span className="text-xs px-2.5 py-0.5 rounded-full border
                                 bg-purple-500/15 text-purple-300 border-purple-500/20">
                  {['Tuition','Transport','Lunch','Books','Sports','Other'][Number(quickMeta.category)] ?? 'Fee'}
                </span>
                <span className="text-xs text-gray-500">
                  Due {new Date(Number(quickMeta.deadline) * 1000).toLocaleDateString()}
                </span>
              </div>
              <div>
                <label className="text-xs text-gray-500 mb-1.5 block">
                  Amount (USDC)
                </label>
                <input
                  className="w-full bg-white/5 border border-white/10 rounded-xl
                             px-4 py-2.5 text-sm text-white placeholder-gray-600
                             focus:outline-none focus:border-purple-500/50 transition-colors"
                  type="number" min="0.01" step="0.01"
                  placeholder="0.00"
                  value={quickAmt}
                  onChange={e => setQuickAmt(e.target.value)}
                />
              </div>
              <button
                onClick={handleQuickPay}
                disabled={quickPaying || !quickAmt}
                className="w-full flex items-center justify-center gap-2 py-3
                           bg-purple-600 hover:bg-purple-500 text-white font-bold
                           text-sm rounded-xl transition-all
                           disabled:opacity-40 shadow-lg shadow-purple-500/20">
                {quickPaying ? (
                  <>
                    <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10"
                        stroke="currentColor" strokeWidth="4"/>
                      <path className="opacity-75" fill="currentColor"
                        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
                    </svg>
                    Processing...
                  </>
                ) : `Pay ${quickAmt ? quickAmt + ' USDC' : ''}`}
              </button>
            </div>
          )}
        </div>

        {/* CoFHE status */}
        {cofheLoading && (
          <div className="flex items-center gap-2 bg-blue-500/10
                          border border-blue-500/20 rounded-xl px-4 py-3">
            <svg className="w-4 h-4 animate-spin text-blue-400 shrink-0"
              fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10"
                stroke="currentColor" strokeWidth="4"/>
              <path className="opacity-75" fill="currentColor"
                d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
            </svg>
            <p className="text-blue-400 text-xs">
              Initialising encryption client — amounts can be revealed once ready.
            </p>
          </div>
        )}

        {cofheReady && (
          <div className="flex items-center gap-2 px-4 py-2.5
                          bg-emerald-500/8 border border-emerald-500/15
                          rounded-xl">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0"/>
            <p className="text-emerald-400 text-xs">
              Encryption ready — click "Reveal Amount" on any fee to decrypt it.
            </p>
          </div>
        )}

        {/* Error */}
        {error && (
          <div className="flex items-start gap-2 px-4 py-3 rounded-xl border
                          bg-red-500/10 border-red-500/20 text-red-400 text-sm">
            <span>✕</span><span>{error}</span>
          </div>
        )}

        {/* Loading */}
        {loading ? (
          <div className="space-y-3">
            {[1,2,3].map(i => (
              <div key={i}
                className="h-28 bg-white/3 border border-white/5
                           rounded-2xl animate-pulse"/>
            ))}
          </div>
        ) : fees.length === 0 ? (
          <div className="text-center py-20">
            <p className="text-4xl mb-4">📋</p>
            <p className="text-gray-500 text-sm">No fees scheduled yet.</p>
            <p className="text-gray-700 text-xs mt-1">
              Contact your school admin to schedule your fees.
            </p>
          </div>
        ) : (
          <>
            {active.length > 0 && (
              <div className="space-y-3">
                <p className="text-xs text-gray-500 uppercase tracking-widest">
                  Pending · {active.length}
                </p>
                {active.map(fee => (
                  <FeeCard key={fee.feeId} fee={fee}
                    decrypt={decrypt}
                    cofheReady={cofheReady}
                    schoolContract={schoolContract}
                    onPaid={loadFees}
                  />
                ))}
              </div>
            )}

            {inactive.length > 0 && (
              <div className="space-y-3">
                <p className="text-xs text-gray-500 uppercase tracking-widest">
                  Inactive · {inactive.length}
                </p>
                {inactive.map(fee => (
                  <FeeCard key={fee.feeId} fee={fee}
                    decrypt={decrypt}
                    cofheReady={cofheReady}
                    schoolContract={schoolContract}
                    onPaid={loadFees}
                  />
                ))}
              </div>
            )}
          </>
        )}

      </div>
    </div>
  );
};

export default MyFees;