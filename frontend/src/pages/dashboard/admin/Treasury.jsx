import React, { useState, useEffect, useCallback } from 'react';
import { useOutletContext } from 'react-router-dom';
import { ethers }           from 'ethers';
import { getGasOverrides }  from '../../../utils/gas';
import useCofhe             from '../../../hooks/useCofhe';

const inputCls = `w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3
  text-sm text-white placeholder-gray-600
  focus:outline-none focus:border-purple-500/50 transition-colors`;

const Treasury = () => {
  const { schoolContract }                             = useOutletContext();
  const { ready: cofheReady, loading: cofheLoading, decrypt } = useCofhe();

  const [shadowBal,    setShadowBal]    = useState(null);
  const [decryptedBal, setDecryptedBal] = useState(null);
  const [decrypting,   setDecrypting]   = useState(false);

  const [wdAmt,        setWdAmt]        = useState('');
  const [wdTo,         setWdTo]         = useState('');
  const [loading,      setLoading]      = useState(false);
  const [fb,           setFb]           = useState({ type: '', msg: '' });

  const [history,      setHistory]      = useState([]);
  const [histLoading,  setHistLoading]  = useState(false);

  const flash = (type, msg) => {
    setFb({ type, msg });
    setTimeout(() => setFb({ type: '', msg: '' }), 4000);
  };

  const loadBalances = useCallback(async () => {
    if (!schoolContract) return;
    try {
      const bal = await schoolContract.getShadowBalance();
      setShadowBal(ethers.formatUnits(bal, 6));
    } catch (e) { flash('error', e.message); }
  }, [schoolContract]);

  // ── Decrypt treasury balance via cofhe SDK ────────────────────────────────
  const handleDecrypt = async () => {
    if (!cofheReady) return flash('error', 'CoFHE client not ready.');
    setDecrypting(true);
    try {
      // Get encrypted handle (ACL already granted to admin in constructor + withdrawals)
      const handle = await schoolContract.getTreasuryBalanceHandle();
      // Decrypt via cofhe SDK — discovers correct method automatically
      const raw = await decrypt(handle);
      setDecryptedBal(ethers.formatUnits(BigInt(raw), 6));
    } catch (e) {
      flash('error', `Decryption failed: ${e.message}`);
    } finally {
      setDecrypting(false);
    }
  };

  // ── Load withdrawal history from events ───────────────────────────────────
  const loadHistory = useCallback(async () => {
    if (!schoolContract) return;
    setHistLoading(true);
    try {
      const filter = schoolContract.filters.AdminWithdrawal();
      const events = await schoolContract.queryFilter(filter, -10000);
      const rows   = events.reverse().map(e => ({
        txHash:    e.transactionHash,
        recipient: e.args.recipient,
        amount:    ethers.formatUnits(e.args.amount, 6),
        block:     e.blockNumber,
      }));
      setHistory(rows);
    } catch (e) {
      // Event query can fail on some RPCs — fail silently
      console.warn('Could not load withdrawal history:', e.message);
    } finally {
      setHistLoading(false);
    }
  }, [schoolContract]);

  useEffect(() => {
    loadBalances();
    loadHistory();
  }, [loadBalances, loadHistory]);

  // ── Withdraw ───────────────────────────────────────────────────────────────
  const handleWithdraw = async () => {
    if (!wdAmt || parseFloat(wdAmt) <= 0)
      return flash('error', 'Enter a valid amount.');
    if (!ethers.isAddress(wdTo))
      return flash('error', 'Enter a valid recipient address.');
    if (shadowBal && parseFloat(wdAmt) > parseFloat(shadowBal))
      return flash('error', `Amount exceeds available balance (${shadowBal} USDC).`);

    setLoading(true);
    try {
      const amount    = ethers.parseUnits(wdAmt, 6);
      const overrides = await getGasOverrides(schoolContract.runner.provider);
      const tx        = await schoolContract.adminWithdraw(amount, wdTo, overrides);
      await tx.wait();
      flash('success', `Withdrew ${wdAmt} USDC successfully.`);
      setWdAmt(''); setWdTo('');
      setDecryptedBal(null); // invalidate cached decrypted value
      loadBalances();
      loadHistory();
    } catch (e) { flash('error', e.reason ?? e.message); }
    finally { setLoading(false); }
  };

  const short = (hex) => hex ? `${hex.slice(0, 8)}...${hex.slice(-6)}` : '';

  return (
    <div className="min-h-[calc(100vh-64px)] bg-[#080810] px-6 py-8">
      <div className="max-w-5xl mx-auto space-y-8">

        {/* Header */}
        <div>
          <p className="text-xs text-purple-400 uppercase tracking-widest mb-1">
            Admin · Treasury
          </p>
          <h1 className="text-2xl font-bold text-white">School Treasury</h1>
          <p className="text-gray-600 text-sm mt-1">
            View encrypted balances and withdraw USDC to your school wallet.
          </p>
        </div>

        {/* Feedback */}
        {fb.msg && (
          <div className={`flex items-start gap-2 px-4 py-3 rounded-xl border text-sm ${
            fb.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400'
              : 'bg-red-500/10 border-red-500/20 text-red-400'
          }`}>
            <span>{fb.type === 'success' ? '✓' : '✕'}</span>
            <span>{fb.msg}</span>
          </div>
        )}

        {/* ── Balance cards ──────────────────────────────────────────────── */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">

          {/* Plain shadow balance */}
          <div className="bg-white/3 border border-white/8 rounded-2xl p-6">
            <p className="text-xs text-gray-500 uppercase tracking-widest mb-3">
              Available Balance
            </p>
            <p className="text-4xl font-bold text-white mb-1">
              {shadowBal !== null ? (
                <>{shadowBal} <span className="text-lg text-gray-500">USDC</span></>
              ) : (
                <span className="text-gray-700 text-2xl animate-pulse">Loading...</span>
              )}
            </p>
            <p className="text-xs text-gray-600">
              Plain accounting total — deposits minus withdrawals.
            </p>
          </div>

          {/* Encrypted balance with decrypt */}
          <div className="bg-white/3 border border-purple-500/20 rounded-2xl p-6">
            <p className="text-xs text-gray-500 uppercase tracking-widest mb-3">
              Encrypted Balance
              <span className="ml-2 text-purple-400">🔒 FHE</span>
            </p>

            {decryptedBal !== null ? (
              <>
                <p className="text-4xl font-bold text-purple-300 mb-1">
                  {decryptedBal}
                  <span className="text-lg text-gray-500 ml-1">USDC</span>
                </p>
                <p className="text-xs text-gray-600">
                  Decrypted on-chain via CoFHE coprocessor.
                </p>
                <button
                  onClick={() => setDecryptedBal(null)}
                  className="mt-3 text-xs text-gray-600 hover:text-gray-400
                             transition-colors">
                  Hide
                </button>
              </>
            ) : (
              <>
                <p className="text-sm text-gray-600 mb-4">
                  Balance is stored encrypted on-chain.
                  Decrypt to verify against the plain total.
                </p>

                {/* CoFHE status */}
                {cofheLoading && (
                  <div className="flex items-center gap-2 mb-3">
                    <svg className="w-3.5 h-3.5 animate-spin text-blue-400"
                      fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10"
                        stroke="currentColor" strokeWidth="4"/>
                      <path className="opacity-75" fill="currentColor"
                        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
                    </svg>
                    <span className="text-xs text-blue-400">
                      Initialising CoFHE...
                    </span>
                  </div>
                )}

                <button
                  onClick={handleDecrypt}
                  disabled={decrypting || !cofheReady}
                  className="flex items-center gap-2 px-4 py-2.5
                             bg-purple-600 hover:bg-purple-500 text-white
                             text-sm font-bold rounded-xl transition-all
                             hover:scale-105 active:scale-95
                             disabled:opacity-40 disabled:cursor-not-allowed
                             shadow-lg shadow-purple-500/20">
                  {decrypting ? (
                    <>
                      <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10"
                          stroke="currentColor" strokeWidth="4"/>
                        <path className="opacity-75" fill="currentColor"
                          d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
                      </svg>
                      Decrypting...
                    </>
                  ) : '🔓 Decrypt Balance'}
                </button>
              </>
            )}
          </div>
        </div>

        {/* ── Withdraw form ──────────────────────────────────────────────── */}
        <div className="bg-white/3 border border-white/8 rounded-2xl p-6">
          <h2 className="text-white font-semibold mb-5">Withdraw USDC</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
            <div>
              <label className="text-xs text-gray-500 mb-1.5 block">
                Amount (USDC)
                {shadowBal && (
                  <button
                    onClick={() => setWdAmt(shadowBal)}
                    className="ml-2 text-purple-400 hover:text-purple-300
                               transition-colors text-xs">
                    Max: {shadowBal}
                  </button>
                )}
              </label>
              <div className="relative">
                <span className="absolute left-4 top-1/2 -translate-y-1/2
                                 text-gray-500 text-sm">$</span>
                <input className={`${inputCls} pl-7`}
                  type="number" min="0" step="0.01"
                  placeholder="0.00" value={wdAmt}
                  onChange={e => setWdAmt(e.target.value)} />
              </div>
            </div>
            <div>
              <label className="text-xs text-gray-500 mb-1.5 block">
                Recipient Address
              </label>
              <input className={inputCls} placeholder="0x..."
                value={wdTo} onChange={e => setWdTo(e.target.value)} />
            </div>
          </div>
          <button
            onClick={handleWithdraw}
            disabled={loading || !wdAmt || !wdTo}
            className="flex items-center gap-2 px-6 py-3
                       bg-white/8 hover:bg-white/12 border border-white/10
                       text-white text-sm font-bold rounded-xl transition-all
                       hover:scale-105 active:scale-95
                       disabled:opacity-40 disabled:cursor-not-allowed">
            {loading ? (
              <>
                <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10"
                    stroke="currentColor" strokeWidth="4"/>
                  <path className="opacity-75" fill="currentColor"
                    d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
                </svg>
                Processing...
              </>
            ) : '↑ Withdraw'}
          </button>
        </div>

        {/* ── Withdrawal history ─────────────────────────────────────────── */}
        <div className="bg-white/3 border border-white/8 rounded-2xl p-6">
          <h2 className="text-white font-semibold mb-5">
            Withdrawal History
          </h2>

          {histLoading ? (
            <div className="space-y-2">
              {[1,2].map(i => (
                <div key={i} className="h-14 bg-white/3 rounded-xl animate-pulse" />
              ))}
            </div>
          ) : history.length === 0 ? (
            <div className="text-center py-10">
              <p className="text-3xl mb-3">📭</p>
              <p className="text-gray-600 text-sm">No withdrawals yet.</p>
            </div>
          ) : (
            <div className="space-y-2">
              {history.map((h, i) => (
                <div key={i}
                  className="flex items-center justify-between px-4 py-3.5
                             bg-white/2 border border-white/6 rounded-xl">
                  <div>
                    <p className="text-white text-sm font-medium">
                      {h.amount} USDC
                    </p>
                    <p className="text-gray-500 text-xs font-mono mt-0.5">
                      → {short(h.recipient)}
                      <span className="text-gray-700 mx-2">·</span>
                      Block {h.block}
                    </p>
                  </div>
                  <a
                    href={`https://sepolia.arbiscan.io/tx/${h.txHash}`}
                    target="_blank" rel="noreferrer"
                    className="text-xs text-purple-400 hover:text-purple-300
                               transition-colors">
                    View ↗
                  </a>
                </div>
              ))}
            </div>
          )}
        </div>

      </div>
    </div>
  );
};

export default Treasury;