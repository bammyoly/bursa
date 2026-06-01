import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useOutletContext } from 'react-router-dom';
import { ethers }           from 'ethers';
import { Encryptable }      from '@cofhe/sdk';
import { getGasOverrides }  from '../../../utils/gas';
import useCofhe             from '../../../hooks/useCofhe';

const FEE_CATEGORIES = ['Tuition', 'Transport', 'Lunch', 'Books', 'Sports', 'Other'];
const short = (hex) => hex ? `${hex.slice(0, 8)}...${hex.slice(-6)}` : '';

const getStudentCache = (schoolId) => {
  try { return JSON.parse(localStorage.getItem(`sp_students_${schoolId}`) || '{}'); }
  catch { return {}; }
};
const getLinksCache = (schoolId) => {
  try { return JSON.parse(localStorage.getItem(`sp_links_${schoolId}`) || '[]'); }
  catch { return []; }
};
const saveLinksCache = (schoolId, links) =>
  localStorage.setItem(`sp_links_${schoolId}`, JSON.stringify(links));

const inputCls = `w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3
  text-sm text-white placeholder-gray-600
  focus:outline-none focus:border-purple-500/50 transition-colors`;

const CAT_COLOURS = [
  'bg-purple-500/15 text-purple-300 border-purple-500/20',
  'bg-blue-500/15   text-blue-300   border-blue-500/20',
  'bg-emerald-500/15 text-emerald-300 border-emerald-500/20',
  'bg-amber-500/15  text-amber-300  border-amber-500/20',
  'bg-rose-500/15   text-rose-300   border-rose-500/20',
  'bg-gray-500/15   text-gray-300   border-gray-500/20',
];

// ── Custom dark dropdown ──────────────────────────────────────────────────────
const DarkSelect = ({ value, onChange, options }) => {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    const handle = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', handle);
    return () => document.removeEventListener('mousedown', handle);
  }, []);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center justify-between bg-white/5 border
                   border-white/10 rounded-xl px-4 py-3 text-sm text-white
                   hover:bg-white/8 transition-colors focus:outline-none
                   focus:border-purple-500/50">
        <span className="flex items-center gap-2">
          <span className={`text-xs px-2 py-0.5 rounded-full border ${CAT_COLOURS[value]}`}>
            {options[value]}
          </span>
        </span>
        <svg className={`w-4 h-4 text-gray-500 transition-transform ${open ? 'rotate-180' : ''}`}
          fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7"/>
        </svg>
      </button>

      {open && (
        <div className="absolute z-20 w-full mt-1 bg-[#0f0f14] border border-white/10
                        rounded-xl shadow-2xl overflow-hidden">
          {options.map((opt, i) => (
            <button key={i} type="button"
              onClick={() => { onChange(i); setOpen(false); }}
              className={`w-full flex items-center gap-3 px-4 py-2.5 text-sm
                          transition-colors text-left
                          ${i === value ? 'bg-white/8' : 'hover:bg-white/5'}`}>
              <span className={`text-xs px-2 py-0.5 rounded-full border ${CAT_COLOURS[i]}`}>
                {opt}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

// ── Status badge ──────────────────────────────────────────────────────────────
const StatusBadge = ({ status }) => {
  if (status === 'SETTLED') return (
    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full
                     bg-emerald-500/10 border border-emerald-500/30 text-emerald-400
                     text-xs font-medium">
      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"/>SETTLED
    </span>
  );
  if (status === 'PARTIAL') return (
    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full
                     bg-amber-500/10 border border-amber-500/30 text-amber-400
                     text-xs font-medium">
      <span className="w-1.5 h-1.5 rounded-full bg-amber-400"/>PARTIAL
    </span>
  );
  return (
    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full
                     bg-white/5 border border-white/15 text-gray-400
                     text-xs font-medium">
      <span className="w-1.5 h-1.5 rounded-full bg-gray-500"/>PENDING
    </span>
  );
};

// ── Main ──────────────────────────────────────────────────────────────────────
const Fees = () => {
  const { schoolId, schoolContract } = useOutletContext();
  const { cofhe, ready: cofheReady, loading: cofheLoading, error: cofheError } = useCofhe();

  const [students,  setStudents]  = useState([]);
  const [selStu,    setSelStu]    = useState('');
  const [stuFees,   setStuFees]   = useState([]);
  const [paidFees,  setPaidFees]  = useState({}); // feeId → [{txHash, ...}]
  const [loading,   setLoading]   = useState(false);
  const [fetching,  setFetching]  = useState(false);
  const [fb,        setFb]        = useState({ type: '', msg: '' });
  const [lastLink,  setLastLink]  = useState(null);
  const [tab,       setTab]       = useState('ALL');  // ALL | PENDING | SETTLED
  const [copied,    setCopied]    = useState(null);

  // Searchable student picker
  const [stuSearch,    setStuSearch]    = useState('');
  const [showDropdown, setShowDropdown] = useState(false);
  const stuRef = useRef(null);

  // Form
  const [feeAmt,      setFeeAmt]      = useState('');
  const [feeCat,      setFeeCat]      = useState(0);
  const [feeDeadline, setFeeDeadline] = useState('');

  const flash = (type, msg) => {
    setFb({ type, msg });
    setTimeout(() => setFb({ type: '', msg: '' }), 4000);
  };

  const filteredStudents = useMemo(() =>
    students.filter(s => s.code.toLowerCase().includes(stuSearch.toLowerCase()) ||
                         s.name?.toLowerCase().includes(stuSearch.toLowerCase())),
    [students, stuSearch]);

  // Close student dropdown on outside click
  useEffect(() => {
    const h = (e) => { if (stuRef.current && !stuRef.current.contains(e.target)) setShowDropdown(false); };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, []);

  // ── Load students ──────────────────────────────────────────────────────────
  const loadStudents = useCallback(async () => {
    if (!schoolContract) return;
    try {
      const cache = getStudentCache(schoolId);
      const ids   = await schoolContract.getAllStudentIds();
      const rows  = await Promise.all(ids.map(async (id32) => {
        const s     = await schoolContract.getStudent(id32);
        const entry = cache[id32];
        return {
          id32,
          code: entry?.code ?? entry ?? short(id32),
          name: entry?.name ?? '',
          isActive: s.isActive,
        };
      }));
      setStudents(rows.filter(s => s.isActive));
    } catch (e) { flash('error', e.message); }
  }, [schoolContract, schoolId]);

  // ── Load fees + payment events ─────────────────────────────────────────────
  const loadFees = useCallback(async (id32) => {
    if (!schoolContract || !id32) return;
    setFetching(true);
    try {
      const feeIds = await schoolContract.getStudentFeeIds(id32);
      const rows   = await Promise.all(feeIds.map(async (feeId) => {
        const m = await schoolContract.getFeeMetadata(feeId);
        return {
          feeId,
          category:  Number(m.category),
          deadline:  new Date(Number(m.deadline) * 1000),
          isActive:  m.isActive,
          createdAt: Number(m.createdAt),
        };
      }));
      // Sort newest first
      rows.sort((a, b) => b.createdAt - a.createdAt);
      setStuFees(rows);

      // Query payment events for all these feeIds in one batch
      const allPayments = await schoolContract.queryFilter(
        schoolContract.filters.PaymentProcessed(null, null, null), -50000
      );
      const byFee = {};
      allPayments.forEach(ev => {
        const fid = ev.args.feeId;
        if (!byFee[fid]) byFee[fid] = [];
        byFee[fid].push({ txHash: ev.transactionHash, block: ev.blockNumber });
      });
      setPaidFees(byFee);
    } catch (e) { flash('error', e.message); }
    finally { setFetching(false); }
  }, [schoolContract]);

  useEffect(() => { loadStudents(); }, [loadStudents]);
  useEffect(() => {
    if (selStu) loadFees(selStu);
    else { setStuFees([]); setPaidFees({}); }
  }, [selStu, loadFees]);

  // ── Schedule fee + auto-create link ───────────────────────────────────────
  const handleSchedule = async () => {
    if (!selStu)      return flash('error', 'Select a student.');
    if (!feeAmt)      return flash('error', 'Enter a fee amount.');
    if (!feeDeadline) return flash('error', 'Set a payment deadline.');
    if (!cofheReady)  return flash('error', 'CoFHE encryption client not ready.');

    setLoading(true);
    try {
      const deadlineTs = Math.floor(new Date(feeDeadline).getTime() / 1000);
      const microUsdc  = BigInt(Math.round(parseFloat(feeAmt) * 1e6));
      const [encAmount] = await cofhe.encryptInputs([Encryptable.uint64(microUsdc)]).execute();
      const overrides  = await getGasOverrides(schoolContract.runner.provider);

      const tx      = await schoolContract.scheduleFee(selStu, encAmount, Number(feeCat), deadlineTs, overrides);
      const receipt = await tx.wait();

      const feeEvent = receipt.logs
        .map(l => { try { return schoolContract.interface.parseLog(l); } catch { return null; } })
        .find(e => e?.name === 'FeeScheduled');

      if (feeEvent) {
        const feeId   = feeEvent.args.feeId;
        const linkTx  = await schoolContract.createPaymentLink(feeId, 0, overrides);
        const linkRx  = await linkTx.wait();
        const linkEv  = linkRx.logs
          .map(l => { try { return schoolContract.interface.parseLog(l); } catch { return null; } })
          .find(e => e?.name === 'PaymentLinkCreated');

        if (linkEv) {
          const linkId  = linkEv.args.linkId;
          const url     = `${window.location.origin}/pay/${linkId}`;
          const stuCode = students.find(s => s.id32 === selStu)?.code ?? '';
          setLastLink({ url, linkId, feeId });
          const existing = getLinksCache(schoolId);
          saveLinksCache(schoolId, [{
            linkId, url, feeId,
            studentCode: stuCode,
            category:    Number(feeCat),
            deadline:    new Date(feeDeadline).toLocaleDateString(),
            expiresAt:   null,
            createdAt:   new Date().toISOString(),
            active:      true,
          }, ...existing]);
        }
      }

      setFeeAmt(''); setFeeDeadline('');
      flash('success', 'Fee scheduled and payment link created.');
      loadFees(selStu);
    } catch (e) { flash('error', e.reason ?? e.message); }
    finally { setLoading(false); }
  };

  const handleDeactivate = async (feeId) => {
    if (!window.confirm('Deactivate this fee?')) return;
    setLoading(true);
    try {
      const overrides = await getGasOverrides(schoolContract.runner.provider);
      await (await schoolContract.deactivateFee(feeId, overrides)).wait();
      flash('success', 'Fee deactivated.');
      loadFees(selStu);
    } catch (e) { flash('error', e.reason ?? e.message); }
    finally { setLoading(false); }
  };

  const copyLink = (feeId, id) => {
    const cached = getLinksCache(schoolId).find(l => l.feeId === feeId);
    if (cached) {
      navigator.clipboard.writeText(cached.url);
      setCopied(id);
      setTimeout(() => setCopied(null), 1500);
    } else {
      flash('error', 'No payment link found for this fee — generate one on the Links page.');
    }
  };

  const getStatus = (fee) => {
    if (!fee.isActive) return 'SETTLED';
    if (paidFees[fee.feeId]?.length) return 'PARTIAL';
    return 'PENDING';
  };

  // Filter fees by tab
  const visibleFees = useMemo(() => {
    if (tab === 'PENDING')  return stuFees.filter(f => getStatus(f) === 'PENDING');
    if (tab === 'SETTLED')  return stuFees.filter(f => getStatus(f) === 'SETTLED');
    return stuFees;
  }, [stuFees, tab, paidFees]);

  const selStudent = students.find(s => s.id32 === selStu);

  return (
    <div className="min-h-[calc(100vh-64px)] bg-[#080810] px-6 py-8">
      <div className="max-w-5xl mx-auto space-y-6">

        {/* Header */}
        <div>
          <p className="text-xs text-purple-400 uppercase tracking-widest mb-1">Admin · Fees</p>
          <h1 className="text-2xl font-bold text-white">Fee Scheduler</h1>
          <p className="text-gray-600 text-sm mt-1">
            Encrypt and schedule fee payments per student.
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

        {/* ── Schedule form (top, 2-col grid) ──────────────────────────────── */}
        <div className="bg-white/3 border border-white/8 rounded-2xl p-6">
          <h2 className="text-white font-semibold mb-5">Schedule New Fee</h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">

            {/* Searchable student picker */}
            <div ref={stuRef} className="relative">
              <label className="text-xs text-gray-500 mb-1.5 block">Student</label>
              <input
                className={inputCls}
                placeholder="Search by name or code..."
                value={stuSearch}
                onFocus={() => setShowDropdown(true)}
                onChange={e => { setStuSearch(e.target.value); setSelStu(''); setLastLink(null); }}
              />
              {showDropdown && filteredStudents.length > 0 && (
                <div className="absolute z-20 w-full mt-1 bg-[#0f0f14] border border-white/10
                                rounded-xl shadow-2xl overflow-hidden max-h-48 overflow-y-auto">
                  {filteredStudents.map(s => (
                    <button key={s.id32} type="button"
                      onClick={() => { setSelStu(s.id32); setStuSearch(s.name ? `${s.name} (${s.code})` : s.code); setShowDropdown(false); setLastLink(null); }}
                      className="w-full text-left px-4 py-2.5 hover:bg-white/5
                                 transition-colors">
                      <p className="text-sm text-white">{s.name || s.code}</p>
                      {s.name && <p className="text-xs text-gray-500 font-mono">{s.code}</p>}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Amount */}
            <div>
              <label className="text-xs text-gray-500 mb-1.5 block">Amount (USDC)</label>
              <div className="relative">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-500 text-sm">$</span>
                <input className={`${inputCls} pl-7`}
                  type="number" min="0" step="0.01"
                  placeholder="0.00" value={feeAmt}
                  onChange={e => setFeeAmt(e.target.value)} />
              </div>
            </div>

            {/* Category — custom dark dropdown */}
            <div>
              <label className="text-xs text-gray-500 mb-1.5 block">Category</label>
              <DarkSelect
                value={feeCat}
                onChange={setFeeCat}
                options={FEE_CATEGORIES}
              />
            </div>

            {/* Deadline */}
            <div>
              <label className="text-xs text-gray-500 mb-1.5 block">Payment Deadline</label>
              <input className={`${inputCls} [color-scheme:dark]`}
                type="date" value={feeDeadline}
                min={new Date().toISOString().split('T')[0]}
                onChange={e => setFeeDeadline(e.target.value)} />
            </div>
          </div>

          {/* CoFHE status */}
          <div className="mt-4">
            {cofheLoading && (
              <div className="flex items-center gap-2">
                <svg className="w-3.5 h-3.5 animate-spin text-blue-400" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
                </svg>
                <span className="text-xs text-blue-400">Initialising CoFHE encryption...</span>
              </div>
            )}
            {cofheReady && (
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-400"/>
                <span className="text-xs text-emerald-400">Encryption ready — amount will be encrypted on-chain</span>
              </div>
            )}
          </div>

          <div className="mt-5 flex items-center gap-3">
            <button
              onClick={handleSchedule}
              disabled={loading || !cofheReady || !selStu}
              className="flex items-center gap-2 px-6 py-2.5 bg-purple-600 hover:bg-purple-500
                         text-white font-bold text-sm rounded-xl transition-all
                         hover:scale-105 active:scale-95 disabled:opacity-40
                         disabled:cursor-not-allowed shadow-lg shadow-purple-500/20">
              {loading ? (
                <>
                  <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
                  </svg>
                  Encrypting & scheduling...
                </>
              ) : '🔒 Schedule Fee'}
            </button>
          </div>

          {/* Auto-generated link */}
          {lastLink && (
            <div className="mt-4 bg-emerald-500/10 border border-emerald-500/20 rounded-xl p-4 space-y-2">
              <p className="text-emerald-300 text-xs font-semibold">
                ✓ Fee scheduled · Payment link ready
              </p>
              <div className="flex items-center gap-2 bg-black/20 border border-white/5 rounded-lg px-3 py-2">
                <p className="text-xs text-gray-400 font-mono truncate flex-1">{lastLink.url}</p>
                <button
                  onClick={() => { navigator.clipboard.writeText(lastLink.url); }}
                  className="shrink-0 px-2.5 py-1 bg-emerald-500/20 hover:bg-emerald-500/30
                             border border-emerald-500/30 text-emerald-400 text-xs rounded-lg">
                  Copy
                </button>
              </div>
              <button onClick={() => setLastLink(null)}
                className="text-xs text-gray-600 hover:text-gray-400">Dismiss</button>
            </div>
          )}
        </div>

        {/* ── Transactions table (below) ────────────────────────────────────── */}
        <div className="bg-white/3 border border-white/8 rounded-2xl overflow-hidden">

          {/* Table header */}
          <div className="flex items-center justify-between px-6 py-4 border-b border-white/5">
            <div className="flex items-center gap-3">
              <span className="w-2 h-2 rounded-full bg-purple-400" />
              <div>
                <h2 className="text-white font-semibold text-sm">
                  {selStudent
                    ? <>{selStudent.name || selStudent.code}
                        {selStudent.name && (
                          <span className="ml-2 text-xs text-gray-500 font-mono font-normal">
                            {selStudent.code}
                          </span>
                        )}
                      </>
                    : 'Transactions'}
                </h2>
                {!selStudent && (
                  <p className="text-xs text-gray-600">Select a student to view their fees</p>
                )}
              </div>
            </div>

            {/* Filter tabs */}
            {selStu && (
              <div className="flex items-center gap-1 bg-white/5 rounded-full p-1">
                {['ALL','PENDING','SETTLED'].map(t => (
                  <button key={t}
                    onClick={() => setTab(t)}
                    className={`px-4 py-1 rounded-full text-xs font-semibold transition-all ${
                      tab === t
                        ? 'bg-white text-black'
                        : 'text-gray-500 hover:text-gray-300'}`}>
                    {t}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Column headers */}
          {selStu && (
            <div className="grid grid-cols-12 px-6 py-2.5 border-b border-white/5
                            text-xs text-gray-600 uppercase tracking-widest">
              <div className="col-span-3">Fee Hash</div>
              <div className="col-span-2">Category</div>
              <div className="col-span-2">Deadline</div>
              <div className="col-span-2">Status</div>
              <div className="col-span-3 text-right">Actions</div>
            </div>
          )}

          {/* Rows */}
          {!selStu ? (
            <div className="text-center py-16">
              <p className="text-3xl mb-3">📋</p>
              <p className="text-gray-600 text-sm">Search and select a student above to see their fees.</p>
            </div>
          ) : fetching ? (
            <div className="space-y-px">
              {[1,2,3].map(i => (
                <div key={i} className="h-14 bg-white/2 animate-pulse" />
              ))}
            </div>
          ) : visibleFees.length === 0 ? (
            <div className="text-center py-12">
              <p className="text-gray-600 text-sm">
                {tab === 'ALL' ? 'No fees scheduled yet.' : `No ${tab.toLowerCase()} fees.`}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-white/5">
              {visibleFees.map(fee => {
                const status    = getStatus(fee);
                const payments  = paidFees[fee.feeId] ?? [];
                const latestTx  = payments[payments.length - 1];
                const isOverdue = fee.deadline < new Date() && status !== 'SETTLED';

                return (
                  <div key={fee.feeId}
                    className="grid grid-cols-12 items-center px-6 py-4
                               hover:bg-white/2 transition-colors group">

                    {/* Fee hash */}
                    <div className="col-span-3">
                      <p className="text-xs font-mono text-gray-400">
                        {short(fee.feeId)}
                      </p>
                    </div>

                    {/* Category */}
                    <div className="col-span-2">
                      <span className={`text-xs px-2 py-0.5 rounded-full border ${CAT_COLOURS[fee.category]}`}>
                        {FEE_CATEGORIES[fee.category]}
                      </span>
                    </div>

                    {/* Deadline */}
                    <div className="col-span-2">
                      <p className={`text-xs ${isOverdue ? 'text-red-400' : 'text-gray-500'}`}>
                        {fee.deadline.toLocaleDateString()}
                        {isOverdue && <span className="ml-1 text-red-500">!</span>}
                      </p>
                    </div>

                    {/* Status */}
                    <div className="col-span-2">
                      <StatusBadge status={status} />
                    </div>

                    {/* Actions */}
                    <div className="col-span-3 flex items-center justify-end gap-2">

                      {/* Copy payment link */}
                      <button
                        onClick={() => copyLink(fee.feeId, fee.feeId)}
                        title="Copy payment link"
                        className="flex items-center gap-1.5 px-3 py-1.5
                                   bg-white/5 hover:bg-white/10 border border-white/10
                                   hover:border-purple-500/30 text-gray-400 hover:text-purple-300
                                   text-xs rounded-lg transition-all">
                        {copied === fee.feeId ? (
                          <span className="text-emerald-400">Copied!</span>
                        ) : (
                          <>
                            <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24"
                              stroke="currentColor" strokeWidth={2}>
                              <path strokeLinecap="round" strokeLinejoin="round"
                                d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2
                                   m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0
                                   00-2 2v8a2 2 0 002 2z"/>
                            </svg>
                            Copy Link
                          </>
                        )}
                      </button>

                      {/* Tx hash / count */}
                      {payments.length > 0 ? (
                        <a
                          href={`https://sepolia.arbiscan.io/tx/${latestTx.txHash}`}
                          target="_blank" rel="noreferrer"
                          className="flex items-center gap-1.5 px-3 py-1.5
                                     bg-emerald-500/10 hover:bg-emerald-500/15
                                     border border-emerald-500/20 text-emerald-400
                                     text-xs rounded-lg transition-all">
                          <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24"
                            stroke="currentColor" strokeWidth={2}>
                            <path strokeLinecap="round" strokeLinejoin="round"
                              d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/>
                          </svg>
                          Tx {payments.length > 1 ? `(${payments.length})` : ''}
                        </a>
                      ) : fee.isActive ? (
                        <button
                          onClick={() => handleDeactivate(fee.feeId)}
                          className="px-3 py-1.5 bg-white/3 hover:bg-red-500/10
                                     border border-white/8 hover:border-red-500/20
                                     text-gray-600 hover:text-red-400
                                     text-xs rounded-lg transition-all">
                          Deactivate
                        </button>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

      </div>
    </div>
  );
};

export default Fees;