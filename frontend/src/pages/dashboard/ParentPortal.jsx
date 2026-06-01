import React, { useState, useCallback } from 'react';
import { ethers }          from 'ethers';
import deployments         from '../../contracts/deployments.json';
import { getGasOverrides } from '../../utils/gas';
import useCofhe            from '../../hooks/useCofhe';

const FEE_CATEGORIES = ['Tuition', 'Transport', 'Lunch', 'Books', 'Sports', 'Other'];

const fmt  = (microUsdc) => (Number(microUsdc) / 1e6).toFixed(2);  // micro-USDC → display
const short = (hex) => hex ? `${hex.slice(0, 8)}...${hex.slice(-6)}` : '';

/**
 * ParentPortal
 *
 * Flow:
 *  1. Parent pastes payment link / linkId
 *  2. App resolves PaymentOrder → FeeSchedule on-chain
 *  3. App decrypts encAmount + encAmountPaid via CoFHE SDK
 *     (parent wallet must have been granted FHE.allow by scheduleFee / processPayment)
 *  4. Amounts shown in plain USDC; remaining balance auto-fills pay input
 *  5. Parent approves USDC → processPayment()
 */
const ParentPortal = ({ schoolId, studentId, schoolContract }) => {
  const { cofhe, ready: cofheReady, loading: cofheLoading } = useCofhe();

  const [linkInput,   setLinkInput]   = useState('');
  const [order,       setOrder]       = useState(null);
  const [feeMeta,     setFeeMeta]     = useState(null);

  // Decrypted plain amounts (in USDC, 6 decimals as BigInt)
  const [totalMicro,  setTotalMicro]  = useState(null);
  const [paidMicro,   setPaidMicro]   = useState(null);

  const [payAmount,   setPayAmount]   = useState('');
  const [loading,     setLoading]     = useState(false);
  const [decrypting,  setDecrypting]  = useState(false);
  const [lookingUp,   setLookingUp]   = useState(false);
  const [feedback,    setFeedback]    = useState({ type: '', msg: '' });

  const flash = (type, msg) => {
    setFeedback({ type, msg });
    setTimeout(() => setFeedback({ type: '', msg: '' }), 5000);
  };

  const resetFee = () => {
    setOrder(null); setFeeMeta(null);
    setTotalMicro(null); setPaidMicro(null);
    setPayAmount('');
  };

  // ── Decrypt handles via CoFHE SDK ─────────────────────────────────────────
  const decryptHandles = useCallback(async (feeId) => {
    if (!cofheReady) {
      flash('error', 'CoFHE client not ready. Please wait and try again.');
      return false;
    }
    setDecrypting(true);
    try {
      // Returns euint64 handles (BigInt in JS)
      const { totalHandle, paidHandle } = await schoolContract.getMyFeeHandles(feeId);

      // Decrypt via CoFHE coprocessor.
      // The coprocessor checks the on-chain ACL (FHE.allow was called with
      // parent's wallet in scheduleFee + processPayment) and returns plaintext.
      //
      // If cofhe.decrypt is not the correct method name for your SDK version,
      // check the @cofhe/sdk docs — it may be cofhe.unseal() or
      // cofhe.decryptInputs([handle]).execute() depending on the version.
      const totalRaw = await cofhe.decrypt(totalHandle);
      const paidRaw  = await cofhe.decrypt(paidHandle);

      setTotalMicro(BigInt(totalRaw));
      setPaidMicro(BigInt(paidRaw));

      // Auto-fill remaining balance as default pay amount
      const remaining = BigInt(totalRaw) - BigInt(paidRaw);
      if (remaining > 0n) {
        setPayAmount(fmt(remaining));
      }
      return true;
    } catch (e) {
      flash('error', `Could not decrypt fee amount: ${e.message}. Ensure your wallet matches the registered parent address.`);
      return false;
    } finally {
      setDecrypting(false);
    }
  }, [cofhe, cofheReady, schoolContract]);

  // ── Resolve payment link ───────────────────────────────────────────────────
  const handleLookup = useCallback(async () => {
    const raw = linkInput.trim();
    if (!raw) { flash('error', 'Paste your payment link or link ID.'); return; }

    // Accept full URL or bare bytes32
    const linkId = raw.startsWith('0x') ? raw : raw.split('/').pop();

    setLookingUp(true);
    resetFee();

    try {
      const o = await schoolContract.getPaymentOrder(linkId);

      if (!o.isActive) {
        flash('error', 'This payment link has been deactivated.'); return;
      }
      if (o.expiresAt !== 0n && BigInt(Math.floor(Date.now() / 1000)) > o.expiresAt) {
        flash('error', 'This payment link has expired.'); return;
      }

      const meta = await schoolContract.getFeeMetadata(o.feeId);
      if (!meta.isActive) { flash('error', 'This fee has been deactivated.'); return; }

      setOrder({ ...o, linkId });
      setFeeMeta(meta);

      // Decrypt amounts right after resolving the link
      await decryptHandles(o.feeId);

    } catch (e) {
      flash('error', e.reason ?? e.message ?? 'Link not found.');
    } finally {
      setLookingUp(false);
    }
  }, [linkInput, schoolContract, decryptHandles]);

  // ── Pay ───────────────────────────────────────────────────────────────────
  const handlePay = async () => {
    if (!payAmount || isNaN(payAmount) || parseFloat(payAmount) <= 0) {
      flash('error', 'Enter a valid USDC amount.'); return;
    }
    setLoading(true);
    try {
      const signer   = schoolContract.runner;
      const provider = signer.provider;
      const amount   = ethers.parseUnits(payAmount, 6);

      const overrides = await getGasOverrides(provider);

      // Approve SchoolContract to spend parent's USDC
      const usdcContract = new ethers.Contract(
        deployments.contracts.USDC,
        ['function approve(address spender, uint256 amount) returns (bool)'],
        signer
      );
      const approveTx = await usdcContract.approve(
        await schoolContract.getAddress(), amount, overrides
      );
      await approveTx.wait();

      // Pay
      const payTx = await schoolContract.processPayment(
        order.linkId, amount, overrides
      );
      await payTx.wait();

      flash('success', `Payment of ${payAmount} USDC submitted successfully.`);

      // Refresh decrypted amounts to show updated balance
      await decryptHandles(order.feeId);
    } catch (e) {
      flash('error', e.reason ?? e.message ?? 'Payment failed.');
    } finally {
      setLoading(false);
    }
  };

  // ── Derived display values ─────────────────────────────────────────────────
  const totalDisplay     = totalMicro !== null ? fmt(totalMicro)                    : null;
  const paidDisplay      = paidMicro  !== null ? fmt(paidMicro)                     : null;
  const remainingMicro   = totalMicro !== null && paidMicro !== null
    ? totalMicro - paidMicro : null;
  const remainingDisplay = remainingMicro !== null ? fmt(remainingMicro)             : null;
  const isFullyPaid      = remainingMicro !== null && remainingMicro <= 0n;

  const inputCls =
    'w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2.5 text-sm ' +
    'text-white placeholder-gray-600 focus:outline-none focus:border-cyan-500/50 transition-colors';

  return (
    <div className="min-h-[calc(100vh-64px)] bg-[#121212] px-6 py-8">
      <div className="max-w-lg mx-auto">

        {/* Header */}
        <div className="mb-8">
          <p className="text-xs text-gray-500 uppercase tracking-widest mb-1">
            Parent Portal
          </p>
          <h1 className="text-2xl font-bold text-white">Pay School Fees</h1>
          <p className="text-gray-500 text-sm mt-1">
            Student: <span className="text-gray-400 font-mono">{studentId}</span>
          </p>
        </div>

        {/* CoFHE status */}
        {cofheLoading && (
          <div className="flex items-center gap-2 bg-blue-500/10 border border-blue-500/20 rounded-xl px-4 py-3 mb-4">
            <svg className="w-4 h-4 animate-spin text-blue-400 shrink-0" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
            </svg>
            <p className="text-blue-400 text-xs">Initialising encryption client...</p>
          </div>
        )}

        {/* Feedback */}
        {feedback.msg && (
          <div className={`mb-6 flex items-start gap-2 px-4 py-3 rounded-xl border text-sm ${
            feedback.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400'
              : 'bg-red-500/10 border-red-500/20 text-red-400'
          }`}>
            <span className="shrink-0">{feedback.type === 'success' ? '✓' : '✕'}</span>
            <span>{feedback.msg}</span>
          </div>
        )}

        {/* Link lookup */}
        <div className="bg-white/5 border border-white/10 rounded-2xl p-6 mb-6">
          <h2 className="text-white font-semibold mb-2">Enter Payment Link</h2>
          <p className="text-gray-500 text-xs mb-3 leading-relaxed">
            Paste the link or link ID sent to you by your school.
          </p>
          <div className="flex gap-2">
            <input
              className={inputCls}
              placeholder="https://…/pay/0x… or bare 0x…"
              value={linkInput}
              onChange={(e) => setLinkInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleLookup()}
            />
            <button
              onClick={handleLookup}
              disabled={lookingUp || decrypting || cofheLoading}
              className="shrink-0 px-4 py-2.5 bg-cyan-500 hover:bg-cyan-400 text-black text-sm font-bold rounded-lg transition-all hover:scale-105 active:scale-95 disabled:opacity-40"
            >
              {lookingUp || decrypting ? (
                <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
              ) : 'Look up'}
            </button>
          </div>
        </div>

        {/* Fee card — shown after successful lookup + decryption */}
        {order && feeMeta && (
          <div className="bg-white/5 border border-white/10 rounded-2xl p-6 space-y-5">

            {/* Category + deadline */}
            <div>
              <p className="text-xs text-gray-500 uppercase tracking-widest mb-3">
                Fee Details
              </p>
              <div className="grid grid-cols-2 gap-3">
                <div className="bg-white/3 border border-white/5 rounded-xl p-3">
                  <p className="text-xs text-gray-500 mb-1">Category</p>
                  <p className="text-white text-sm font-medium">
                    {FEE_CATEGORIES[Number(feeMeta.category)] ?? 'Other'}
                  </p>
                </div>
                <div className="bg-white/3 border border-white/5 rounded-xl p-3">
                  <p className="text-xs text-gray-500 mb-1">Deadline</p>
                  <p className="text-white text-sm font-medium">
                    {new Date(Number(feeMeta.deadline) * 1000).toLocaleDateString()}
                  </p>
                </div>
              </div>
            </div>

            {/* Decrypting spinner */}
            {decrypting && (
              <div className="flex items-center gap-3 bg-cyan-500/10 border border-cyan-500/20 rounded-xl px-4 py-3">
                <svg className="w-4 h-4 animate-spin text-cyan-400 shrink-0" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
                <p className="text-cyan-400 text-xs">
                  Decrypting fee amount from encrypted handle...
                </p>
              </div>
            )}

            {/* Decrypted amounts */}
            {totalDisplay !== null && !decrypting && (
              <div className="space-y-2">
                <p className="text-xs text-gray-500 uppercase tracking-widest">
                  Fee Breakdown
                </p>

                <div className="bg-white/3 border border-white/5 rounded-xl divide-y divide-white/5">
                  <div className="flex items-center justify-between px-4 py-3">
                    <span className="text-gray-400 text-sm">Total Fee</span>
                    <span className="text-white font-semibold">
                      {totalDisplay} <span className="text-gray-500 text-xs">USDC</span>
                    </span>
                  </div>
                  <div className="flex items-center justify-between px-4 py-3">
                    <span className="text-gray-400 text-sm">Already Paid</span>
                    <span className="text-emerald-400 font-semibold">
                      {paidDisplay} <span className="text-gray-500 text-xs">USDC</span>
                    </span>
                  </div>
                  <div className="flex items-center justify-between px-4 py-3">
                    <span className="text-gray-400 text-sm font-semibold">
                      Remaining
                    </span>
                    <span className={`font-bold text-lg ${
                      isFullyPaid ? 'text-emerald-400' : 'text-cyan-400'
                    }`}>
                      {isFullyPaid ? '✓ Paid in full' : `${remainingDisplay} USDC`}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* Payment input — hidden if fully paid */}
            {!isFullyPaid && totalDisplay !== null && !decrypting && (
              <>
                <div>
                  <label className="block text-xs text-gray-400 mb-1.5">
                    Amount to Pay (USDC)
                    <span className="text-gray-600 ml-1">
                      — partial payments supported
                    </span>
                  </label>
                  <input
                    className={inputCls}
                    type="number"
                    step="0.01"
                    min="0.01"
                    max={remainingDisplay ?? undefined}
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
                  />
                  {remainingDisplay && parseFloat(payAmount) > parseFloat(remainingDisplay) && (
                    <p className="text-yellow-400 text-xs mt-1">
                      Amount exceeds remaining balance. You only owe {remainingDisplay} USDC.
                    </p>
                  )}
                </div>

                <button
                  onClick={handlePay}
                  disabled={loading || !payAmount}
                  className="w-full py-3 bg-cyan-500 hover:bg-cyan-400 text-black font-bold text-sm rounded-xl transition-all hover:scale-[1.02] active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed shadow-lg shadow-cyan-500/20"
                >
                  {loading ? (
                    <span className="flex items-center justify-center gap-2">
                      <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                      </svg>
                      Processing payment...
                    </span>
                  ) : `Pay ${payAmount ? payAmount + ' USDC' : ''}`}
                </button>
              </>
            )}

            {/* Fully paid state */}
            {isFullyPaid && (
              <div className="flex items-center gap-3 bg-emerald-500/10 border border-emerald-500/20 rounded-xl px-4 py-4">
                <div className="w-8 h-8 rounded-full bg-emerald-500/20 flex items-center justify-center shrink-0">
                  <svg className="w-4 h-4 text-emerald-400" fill="none" viewBox="0 0 24 24"
                    stroke="currentColor" strokeWidth={2.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                  </svg>
                </div>
                <div>
                  <p className="text-emerald-300 text-sm font-semibold">Payment complete</p>
                  <p className="text-emerald-400/70 text-xs">
                    This fee has been paid in full.
                  </p>
                </div>
              </div>
            )}

            <p className="text-center text-gray-600 text-xs font-mono">
              Link: {short(order.linkId)}
            </p>
          </div>
        )}

      </div>
    </div>
  );
};

export default ParentPortal;