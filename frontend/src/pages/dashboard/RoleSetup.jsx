import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate }                from 'react-router-dom';
import { useWallets }                 from '@privy-io/react-auth';
import { ethers }                     from 'ethers';
import { getGasOverrides }            from '../../utils/gas';
import useCofhe                       from '../../hooks/useCofhe';
import SchoolContractABI              from '../../contracts/SchoolContract.json';
import SchoolFactoryABI               from '../../contracts/SchoolFactory.json';
import deployments                    from '../../contracts/deployments.json';

const FEE_CATEGORIES = ['Tuition','Transport','Lunch','Books','Sports','Other'];

const fmt = (micro) => (Number(BigInt(micro)) / 1e6).toFixed(2);

const inputCls = `w-full bg-[#1A1A24]/50 border border-white/5 rounded-xl px-4 py-3 
  text-sm text-white placeholder-gray-600 backdrop-blur-sm
  focus:outline-none focus:border-purple-500/50 focus:bg-[#1A1A24]/80 transition-all`;

const RoleSetup = ({ verify, verifying, error }) => {
  const navigate    = useNavigate();
  const { wallets } = useWallets();

  // CoFHE — initialises lazily when decrypt is requested
  const { decrypt, ready: cofheReady, loading: cofheLoading } = useCofhe();

  // ── Role selection ─────────────────────────────────────────────────────────
  const [selected,       setSelected]       = useState(null);
  const [schoolCode,     setSchoolCode]      = useState('');
  const [studentCode,    setStudentCode]     = useState('');
  const [localError,     setLocalError]      = useState('');
  const [schoolNotFound, setSchoolNotFound]  = useState(false);

  // ── Quick Pay ──────────────────────────────────────────────────────────────
  const [qLink,    setQLink]    = useState('');
  const [qOrder,   setQOrder]   = useState(null);
  const [qMeta,    setQMeta]    = useState(null);
  const [qAddr,    setQAddr]    = useState('');
  const [qAmt,     setQAmt]     = useState('');
  const [qErr,     setQErr]     = useState('');
  const [qLooking, setQLooking] = useState(false);
  const [qPaying,  setQPaying]  = useState(false);
  const [qDone,    setQDone]    = useState(false);

  // ── Decrypt state ──────────────────────────────────────────────────────────
  const [decrypting,  setDecrypting]  = useState(false);
  const [decryptedAmt, setDecryptedAmt] = useState(null); // { total, paid, remaining }
  const [decryptErr,  setDecryptErr]  = useState('');

  useEffect(() => {
    const pending = localStorage.getItem('sp_pending_school');
    if (pending) {
      setSchoolCode(pending);
      setSelected('admin');
      localStorage.removeItem('sp_pending_school');
    }
  }, []);

  useEffect(() => {
    if (error?.toLowerCase().includes('school not found') ||
        error?.toLowerCase().includes('not found')) {
      setSchoolNotFound(true);
    } else { setSchoolNotFound(false); }
  }, [error]);

  // ── Quick Pay: look up link ────────────────────────────────────────────────
  const handleQLookup = async () => {
    const raw = qLink.trim();
    if (!raw) return;
    const linkId = raw.startsWith('0x') ? raw : raw.split('/').filter(Boolean).pop();
    setQLooking(true);
    setQErr(''); setQOrder(null); setQMeta(null); setQAddr('');
    setDecryptedAmt(null); setDecryptErr('');
    try {
      const wallet   = wallets[0];
      const eip1193  = await wallet.getEthereumProvider();
      const provider = new ethers.BrowserProvider(eip1193);
      const factory  = new ethers.Contract(
        deployments.contracts.SchoolFactory, SchoolFactoryABI.abi, provider
      );
      const schoolAddress = await factory.linkSchool(linkId);
      if (!schoolAddress || schoolAddress === ethers.ZeroAddress) {
        setQErr('Link not found. Make sure you copied the full link.'); return;
      }
      const school = new ethers.Contract(schoolAddress, SchoolContractABI.abi, provider);
      const order  = await school.getPaymentOrder(linkId);
      if (!order.isActive) { setQErr('This payment link has been deactivated.'); return; }
      if (order.expiresAt !== 0n && BigInt(Math.floor(Date.now() / 1000)) > order.expiresAt) {
        setQErr('This payment link has expired.'); return;
      }
      const meta = await school.getFeeMetadata(order.feeId);
      if (!meta.isActive) { setQErr('The fee for this link has been deactivated.'); return; }
      setQOrder({ linkId, feeId: order.feeId, expiresAt: order.expiresAt });
      setQMeta(meta);
      setQAddr(schoolAddress);
    } catch (e) {
      setQErr(e.reason ?? e.message ?? 'Could not resolve link.');
    } finally { setQLooking(false); }
  };

  // ── Decrypt amount via CoFHE ───────────────────────────────────────────────
  // Requires the connected wallet to be the registered parent for this fee.
  // If not — the contract call reverts and we show a clear error.
  const handleDecrypt = useCallback(async () => {
    if (!cofheReady) {
      setDecryptErr('CoFHE encryption client is not ready yet. Please wait.');
      return;
    }
    if (!qOrder || !qAddr) return;
    setDecrypting(true);
    setDecryptErr('');
    try {
      const wallet   = wallets[0];
      const eip1193  = await wallet.getEthereumProvider();
      const provider = new ethers.BrowserProvider(eip1193);
      const signer   = await provider.getSigner();

      // Contract instance with signer (msg.sender check happens inside getMyFeeHandles)
      const school   = new ethers.Contract(qAddr, SchoolContractABI.abi, signer);

      // Get encrypted handles — reverts if wallet is not the registered parent
      const { totalHandle, paidHandle } = await school.getMyFeeHandles(qOrder.feeId);

      // Decrypt via CoFHE coprocessor (decryptForView)
      const [totalRaw, paidRaw] = await Promise.all([
        decrypt(totalHandle),
        decrypt(paidHandle),
      ]);

      const total     = BigInt(totalRaw);
      const paid      = BigInt(paidRaw);
      const remaining = total - paid;

      setDecryptedAmt({
        total:     fmt(total),
        paid:      fmt(paid),
        remaining: fmt(remaining),
      });

      // Pre-fill remaining balance in payment input
      if (remaining > 0n) setQAmt(fmt(remaining));

    } catch (e) {
      const msg = e.reason ?? e.message ?? '';
      if (msg.toLowerCase().includes('notparent') || msg.toLowerCase().includes('not parent')) {
        setDecryptErr('Your wallet is not the registered parent for this fee. Connect the correct wallet to decrypt.');
      } else {
        setDecryptErr(`Decrypt failed: ${msg}`);
      }
    } finally { setDecrypting(false); }
  }, [cofheReady, qOrder, qAddr, wallets, decrypt]);

  // ── Quick Pay: pay ─────────────────────────────────────────────────────────
  const handleQPay = async () => {
    if (!qAmt || parseFloat(qAmt) <= 0 || !qOrder || !qAddr) return;
    setQPaying(true); setQErr('');
    try {
      const wallet   = wallets[0];
      const eip1193  = await wallet.getEthereumProvider();
      const provider = new ethers.BrowserProvider(eip1193);
      const signer   = await provider.getSigner();
      const school   = new ethers.Contract(qAddr, SchoolContractABI.abi, signer);
      const amount   = ethers.parseUnits(qAmt, 6);
      const overrides = await getGasOverrides(provider);
      const usdc = new ethers.Contract(
        deployments.contracts.USDC,
        ['function approve(address spender, uint256 amount) returns (bool)'],
        signer
      );
      await (await usdc.approve(qAddr, amount, overrides)).wait();
      await (await school.processPayment(qOrder.linkId, amount, overrides)).wait();
      setQDone(true);
      setQOrder(null); setQMeta(null); setQAmt(''); setQLink('');
      setDecryptedAmt(null);
    } catch (e) {
      setQErr(e.reason ?? e.message ?? 'Payment failed.');
    } finally { setQPaying(false); }
  };

  // ── Role submit ────────────────────────────────────────────────────────────
  const handleSubmit = async () => {
    setLocalError(''); setSchoolNotFound(false);
    if (!schoolCode.trim()) { setLocalError('Enter your school code.'); return; }
    if (selected === 'parent' && !studentCode.trim()) {
      setLocalError('Enter your student ID.'); return;
    }
    await verify(schoolCode.trim(), selected === 'parent' ? studentCode.trim() : null);
  };

  const displayError = schoolNotFound ? '' : (localError || error);

  return (
    <div className="min-h-screen bg-[#0A0A0A] flex flex-col items-center justify-center
                    px-6 py-12 relative overflow-hidden font-sans">

      {/* Background */}
      <div className="absolute inset-0 opacity-40 pointer-events-none"
        style={{
          backgroundImage: 'radial-gradient(circle at 1px 1px, rgba(255,255,255,0.05) 1px, transparent 0)',
          backgroundSize: '32px 32px'
        }}
      />
      <div className="absolute top-0 right-0 w-[800px] h-[800px]
                      bg-[radial-gradient(ellipse_at_top_right,rgba(168,85,247,0.05),transparent_50%)]
                      pointer-events-none"/>

      <div className="relative z-10 w-full max-w-5xl mx-auto flex flex-col items-center">

        {/* ── Quick Pay header ──────────────────────────────────────────── */}
        <div className="text-center mb-10 mt-8">
          <h1 className="text-5xl md:text-6xl font-bold text-white tracking-tight mb-2">
            Make Instant{' '}
            <span className="text-5xl md:text-6xl font-bold text-purple-500 tracking-tight">
              Payment
            </span>
          </h1>
          <p className="mt-4 text-gray-500 text-sm tracking-wide uppercase font-medium">
            Make Instant Payment With A Payment Link
          </p>
        </div>

        {/* ── Prominent search bar ─────────────────────────────────────── */}
        <div className="w-full max-w-2xl relative mb-12">
          <div className="relative group">
            <div className="absolute -inset-0.5 bg-gradient-to-r from-purple-500/20 to-white/5
                            rounded-[2rem] blur opacity-50 group-hover:opacity-100 transition duration-500"/>
            <div className="relative flex items-center bg-[#12121A]/80 backdrop-blur-xl
                            border border-white/10 shadow-[inset_0_1px_4px_rgba(255,255,255,0.05)]
                            rounded-[2rem] pl-6 pr-3 py-3">
              <svg className="w-5 h-5 text-purple-400/50 mr-4 shrink-0" fill="none"
                viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round"
                  d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"/>
              </svg>
              <input
                className="flex-1 bg-transparent border-none outline-none text-white text-sm
                           tracking-widest placeholder-gray-500 uppercase font-medium"
                placeholder="SEARCH BY PAYMENT LINK"
                value={qLink}
                onChange={e => { setQLink(e.target.value); setQOrder(null); setQErr(''); setDecryptedAmt(null); }}
                onKeyDown={e => e.key === 'Enter' && handleQLookup()}
              />
              <button
                onClick={handleQLookup}
                disabled={qLooking || !qLink.trim()}
                className="shrink-0 px-6 py-3 bg-white/5 hover:bg-purple-500/20
                           border border-white/5 hover:border-purple-500/30
                           text-white hover:text-purple-300 text-xs tracking-wider
                           font-bold rounded-[1.5rem] transition-all disabled:opacity-40 ml-2">
                {qLooking
                  ? <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10"
                        stroke="currentColor" strokeWidth="4"/>
                      <path className="opacity-75" fill="currentColor"
                        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
                    </svg>
                  : 'LOOK UP'}
              </button>
            </div>
          </div>

          {qErr && (
            <p className="absolute -bottom-8 w-full text-center text-red-400 text-sm font-medium">
              {qErr}
            </p>
          )}
          {qDone && (
            <div className="absolute -bottom-16 w-full flex items-center justify-center gap-3
                            bg-emerald-500/10 border border-emerald-500/20 rounded-xl
                            px-4 py-3 backdrop-blur-md">
              <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0"/>
              <p className="text-emerald-300 text-sm font-semibold">
                Payment submitted successfully!
              </p>
              <button onClick={() => setQDone(false)}
                className="ml-auto text-xs text-gray-400 hover:text-white uppercase tracking-wide">
                Pay another
              </button>
            </div>
          )}
        </div>

        {/* ── Invoice details + decrypt ─────────────────────────────────── */}
        {qOrder && qMeta && !qDone && (
          <div className="w-full max-w-2xl bg-[#0D0D14]/80 backdrop-blur-xl
                          border border-purple-500/20 rounded-3xl p-8 mb-12
                          shadow-2xl animate-in fade-in slide-in-from-top-4 duration-300">

            {/* Header row */}
            <div className="flex items-center justify-between mb-6 pb-6 border-b border-white/5">
              <div>
                <h3 className="text-white text-lg font-bold mb-1">Invoice Details</h3>
                <p className="text-sm text-gray-500">Review and confirm your payment</p>
              </div>
              <div className="flex flex-col items-end gap-2">
                <span className="text-xs px-3 py-1 rounded-full border
                                 bg-purple-500/10 text-purple-300 border-purple-500/20
                                 uppercase tracking-wider font-semibold">
                  {FEE_CATEGORIES[Number(qMeta.category)] ?? 'Fee'}
                </span>
                <span className="text-xs text-gray-500 font-medium">
                  Due {new Date(Number(qMeta.deadline) * 1000).toLocaleDateString()}
                </span>
              </div>
            </div>

            {/* ── Decrypt section ───────────────────────────────────────── */}
            {!decryptedAmt ? (
              <div className="mb-6">
                <div className="flex items-center justify-between bg-white/3 border
                                border-white/8 rounded-2xl px-5 py-4">
                  <div>
                    <p className="text-white text-sm font-semibold mb-0.5">
                      Amount due
                    </p>
                    <p className="text-gray-500 text-xs">
                      🔒 Encrypted on-chain · decrypt with your registered wallet
                    </p>
                  </div>

                  <button
                    onClick={handleDecrypt}
                    disabled={decrypting || cofheLoading || !cofheReady}
                    className="flex items-center gap-2 px-5 py-2.5 ml-4 shrink-0
                               bg-purple-600 hover:bg-purple-500 text-white
                               font-bold text-xs uppercase tracking-wider rounded-xl
                               transition-all disabled:opacity-40
                               shadow-[0_0_20px_rgba(168,85,247,0.2)]">
                    {decrypting || cofheLoading ? (
                      <>
                        <svg className="w-3.5 h-3.5 animate-spin" fill="none" viewBox="0 0 24 24">
                          <circle className="opacity-25" cx="12" cy="12" r="10"
                            stroke="currentColor" strokeWidth="4"/>
                          <path className="opacity-75" fill="currentColor"
                            d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
                        </svg>
                        {cofheLoading ? 'Initialising...' : 'Decrypting...'}
                      </>
                    ) : (
                      <>
                        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24"
                          stroke="currentColor" strokeWidth={2}>
                          <path strokeLinecap="round" strokeLinejoin="round"
                            d="M8 11V7a4 4 0 118 0m-4 8v2m-6 4h12a2 2 0
                               002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2z"/>
                        </svg>
                        Decrypt Amount
                      </>
                    )}
                  </button>
                </div>

                {decryptErr && (
                  <p className="text-red-400 text-xs mt-3 font-medium px-1">{decryptErr}</p>
                )}

                {!cofheReady && !cofheLoading && (
                  <p className="text-gray-600 text-xs mt-2 px-1">
                    CoFHE encryption client is initialising in the background...
                  </p>
                )}
              </div>
            ) : (
              /* Decrypted amounts breakdown */
              <div className="mb-6">
                <div className="bg-white/3 border border-white/8 rounded-2xl
                                divide-y divide-white/5 overflow-hidden">
                  <div className="flex items-center justify-between px-5 py-3">
                    <span className="text-gray-400 text-xs uppercase tracking-wider">Total Fee</span>
                    <span className="text-white font-semibold text-sm">
                      {decryptedAmt.total}
                      <span className="text-gray-500 text-xs ml-1">USDC</span>
                    </span>
                  </div>
                  <div className="flex items-center justify-between px-5 py-3">
                    <span className="text-gray-400 text-xs uppercase tracking-wider">Paid</span>
                    <span className="text-emerald-400 font-semibold text-sm">
                      {decryptedAmt.paid}
                      <span className="text-gray-500 text-xs ml-1">USDC</span>
                    </span>
                  </div>
                  <div className="flex items-center justify-between px-5 py-3 bg-white/2">
                    <span className="text-white text-xs uppercase tracking-wider font-semibold">
                      Remaining
                    </span>
                    <span className="text-purple-300 font-bold text-base">
                      {decryptedAmt.remaining}
                      <span className="text-gray-500 text-xs ml-1 font-normal">USDC</span>
                    </span>
                  </div>
                </div>

                {parseFloat(decryptedAmt.remaining) <= 0 && (
                  <div className="mt-3 flex items-center gap-2 bg-emerald-500/10
                                  border border-emerald-500/20 rounded-xl px-4 py-3">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0"/>
                    <p className="text-emerald-300 text-sm font-semibold">
                      This fee is fully paid.
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* ── Payment input + button ────────────────────────────────── */}
            {(parseFloat(decryptedAmt?.remaining ?? '1') > 0) && (
              <div className="flex items-end gap-4">
                <div className="flex-1">
                  <label className="text-xs font-semibold text-gray-400 uppercase
                                   tracking-wider mb-2 block">
                    Amount to Pay (USDC)
                    {decryptedAmt && (
                      <button
                        onClick={() => setQAmt(decryptedAmt.remaining)}
                        className="ml-2 text-purple-400 hover:text-purple-300 normal-case
                                   tracking-normal font-normal transition-colors">
                        Use {decryptedAmt.remaining}
                      </button>
                    )}
                  </label>
                  <input
                    className={`${inputCls} text-lg py-4`}
                    type="number" min="0.01" step="0.01"
                    placeholder="0.00"
                    value={qAmt}
                    onChange={e => setQAmt(e.target.value)}
                  />
                </div>
                <button
                  onClick={handleQPay}
                  disabled={qPaying || !qAmt}
                  className="h-[60px] px-8 bg-purple-600 hover:bg-purple-500 text-white
                             font-bold text-sm uppercase tracking-wider rounded-xl
                             transition-all disabled:opacity-40
                             shadow-[0_0_20px_rgba(168,85,247,0.2)]">
                  {qPaying ? 'Processing...' : 'Settle Invoice'}
                </button>
              </div>
            )}
          </div>
        )}

        {/* ── Divider ───────────────────────────────────────────────────── */}
        <div className="w-full max-w-4xl h-px bg-gradient-to-r from-transparent
                        via-white/10 to-transparent my-10"/>

        {/* ── Dashboard entry header ────────────────────────────────────── */}
        <div className="text-center mb-10">
          <h1 className="text-4xl md:text-5xl font-bold text-white tracking-tight mb-2">
            Access{' '}
            <span className="text-4xl md:text-5xl font-bold text-purple-500 tracking-tight">
              Dashboard
            </span>
          </h1>
          <p className="mt-4 text-gray-500 text-sm tracking-wide uppercase font-medium">
            Select your role to manage or view records
          </p>
        </div>

        {/* ── Role cards ────────────────────────────────────────────────── */}
        <div className="w-full grid grid-cols-1 md:grid-cols-2 gap-6 pb-12">

          {/* Admin */}
          <div className={`p-8 rounded-3xl border transition-all duration-300 ${
            selected === 'admin'
              ? 'bg-[#151520] border-purple-500/40 shadow-[0_0_30px_rgba(168,85,247,0.05)]'
              : 'bg-[#0D0D14] border-white/5 hover:border-white/10 hover:bg-[#101018]'}`}>

            <div className="flex items-start justify-between mb-8">
              <div>
                <h3 className="text-white text-xl font-bold mb-1">Administrator</h3>
                <p className="text-sm text-gray-500">Manage institutional parameters</p>
              </div>
              <button
                onClick={() => { setSelected('admin'); setLocalError(''); setSchoolNotFound(false); }}
                className={`w-10 h-10 rounded-full flex items-center justify-center
                            border transition-all ${
                  selected === 'admin'
                    ? 'bg-purple-500/10 border-purple-500/50 text-purple-500'
                    : 'bg-transparent border-white/10 text-gray-500 hover:text-white'}`}>
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24"
                  stroke="currentColor" strokeWidth={2}>
                  {selected === 'admin'
                    ? <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7"/>
                    : <path strokeLinecap="round" strokeLinejoin="round"
                        d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2
                           0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-2
                           10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4"/>}
                </svg>
              </button>
            </div>

            {selected === 'admin' && (
              <div className="space-y-4 animate-in fade-in slide-in-from-top-4 duration-300">
                <div>
                  <label className="text-xs font-semibold text-gray-400 uppercase
                                   tracking-wider mb-2 block">Institution ID</label>
                  <input className={inputCls} value={schoolCode}
                    placeholder="Enter provided hash or code"
                    onChange={e => { setSchoolCode(e.target.value); setSchoolNotFound(false); }}/>
                </div>
                {schoolNotFound && (
                  <div className="bg-purple-500/10 border border-purple-500/20 rounded-xl p-4">
                    <p className="text-purple-400 text-sm font-semibold mb-2">Registry Not Found</p>
                    <p className="text-gray-400 text-xs mb-4">
                      No institution matches "{schoolCode}". Create a new one on-chain.
                    </p>
                    <button
                      onClick={() => { localStorage.setItem('sp_pending_school', schoolCode.trim()); navigate('/create-school'); }}
                      className="px-4 py-2 bg-purple-600 text-white text-xs font-bold
                                 uppercase tracking-wider rounded-lg hover:bg-purple-500 transition-all">
                      Create Institution
                    </button>
                  </div>
                )}
                {displayError && !schoolNotFound && (
                  <p className="text-red-400 text-xs font-medium px-1">{displayError}</p>
                )}
                {!schoolNotFound && (
                  <button onClick={handleSubmit} disabled={verifying}
                    className="w-full py-3.5 mt-2 bg-white/5 hover:bg-white/10 border
                               border-white/10 text-white font-bold text-sm uppercase
                               tracking-wider rounded-xl transition-all disabled:opacity-50
                               hover:border-purple-500/30 hover:text-purple-300">
                    {verifying ? 'Authenticating...' : 'Access Dashboard'}
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Parent */}
          <div className={`p-8 rounded-3xl border transition-all duration-300 ${
            selected === 'parent'
              ? 'bg-[#151520] border-white/30 shadow-[0_0_30px_rgba(255,255,255,0.05)]'
              : 'bg-[#0D0D14] border-white/5 hover:border-white/10 hover:bg-[#101018]'}`}>

            <div className="flex items-start justify-between mb-8">
              <div>
                <h3 className="text-white text-xl font-bold mb-1">Guardian / Payer</h3>
                <p className="text-sm text-gray-500">Access and settle internal statements</p>
              </div>
              <button
                onClick={() => { setSelected('parent'); setLocalError(''); setSchoolNotFound(false); }}
                className={`w-10 h-10 rounded-full flex items-center justify-center
                            border transition-all ${
                  selected === 'parent'
                    ? 'bg-white/10 border-white/50 text-white'
                    : 'bg-transparent border-white/10 text-gray-500 hover:text-white'}`}>
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24"
                  stroke="currentColor" strokeWidth={2}>
                  {selected === 'parent'
                    ? <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7"/>
                    : <path strokeLinecap="round" strokeLinejoin="round"
                        d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"/>}
                </svg>
              </button>
            </div>

            {selected === 'parent' && (
              <div className="space-y-4 animate-in fade-in slide-in-from-top-4 duration-300">
                <div>
                  <label className="text-xs font-semibold text-gray-400 uppercase
                                   tracking-wider mb-2 block">Institution ID</label>
                  <input className={inputCls} value={schoolCode}
                    placeholder="Enter provided hash or code"
                    onChange={e => { setSchoolCode(e.target.value); setSchoolNotFound(false); }}/>
                </div>
                <div>
                  <label className="text-xs font-semibold text-gray-400 uppercase
                                   tracking-wider mb-2 block">Student ID</label>
                  <input className={inputCls} value={studentCode}
                    placeholder="e.g. STU_2024_042"
                    onChange={e => setStudentCode(e.target.value)}/>
                </div>
                {schoolNotFound && (
                  <div className="bg-red-500/10 border border-red-500/20 rounded-xl px-4 py-3">
                    <p className="text-red-400 text-xs font-medium">
                      Institution not found. Verify your credentials.
                    </p>
                  </div>
                )}
                {displayError && !schoolNotFound && (
                  <p className="text-red-400 text-xs font-medium px-1">{displayError}</p>
                )}
                {!schoolNotFound && (
                  <button onClick={handleSubmit} disabled={verifying}
                    className="w-full py-3.5 mt-2 bg-white text-black hover:bg-gray-200
                               font-bold text-sm uppercase tracking-wider rounded-xl
                               transition-all disabled:opacity-50">
                    {verifying ? 'Authenticating...' : 'Access Records'}
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default RoleSetup;