import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useOutletContext } from 'react-router-dom';
import { ethers }           from 'ethers';
import { getGasOverrides }  from '../../../utils/gas';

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
const DarkSelect = ({ value, onChange, options, disabled, placeholder }) => {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    const handle = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', handle);
    return () => document.removeEventListener('mousedown', handle);
  }, []);

  const selected = value !== '' && value !== null && value !== undefined ? options[value] : null;

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        disabled={disabled}
        onClick={() => !disabled && setOpen(o => !o)}
        className="w-full flex items-center justify-between bg-white/5 border
                   border-white/10 rounded-xl px-4 py-3 text-sm text-white
                   hover:bg-white/8 transition-colors focus:outline-none
                   focus:border-purple-500/50 disabled:opacity-40 disabled:cursor-not-allowed">
        <span className="flex items-center gap-2">
          {selected !== null ? (
            <span className={`text-xs px-2 py-0.5 rounded-full border ${CAT_COLOURS[value]}`}>
              {selected}
            </span>
          ) : (
            <span className="text-gray-600">{placeholder ?? '— select —'}</span>
          )}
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

// ── Fee picker dropdown (shows category badge + deadline) ─────────────────────
const FeePicker = ({ value, onChange, fees, disabled, fetching }) => {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    const handle = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', handle);
    return () => document.removeEventListener('mousedown', handle);
  }, []);

  const selected = fees.find(f => f.feeId === value) ?? null;

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        disabled={disabled || fetching}
        onClick={() => !(disabled || fetching) && setOpen(o => !o)}
        className="w-full flex items-center justify-between bg-white/5 border
                   border-white/10 rounded-xl px-4 py-3 text-sm text-white
                   hover:bg-white/8 transition-colors focus:outline-none
                   focus:border-purple-500/50 disabled:opacity-40 disabled:cursor-not-allowed">
        <span className="flex items-center gap-2">
          {fetching ? (
            <span className="text-gray-600 text-sm">Loading fees...</span>
          ) : selected ? (
            <>
              <span className={`text-xs px-2 py-0.5 rounded-full border ${CAT_COLOURS[selected.category]}`}>
                {FEE_CATEGORIES[selected.category]}
              </span>
              <span className="text-gray-400 text-xs">due {selected.deadline.toLocaleDateString()}</span>
            </>
          ) : (
            <span className="text-gray-600">— select fee —</span>
          )}
        </span>
        <svg className={`w-4 h-4 text-gray-500 transition-transform ${open ? 'rotate-180' : ''}`}
          fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7"/>
        </svg>
      </button>

      {open && fees.length > 0 && (
        <div className="absolute z-20 w-full mt-1 bg-[#0f0f14] border border-white/10
                        rounded-xl shadow-2xl overflow-hidden">
          {fees.map((f) => (
            <button key={f.feeId} type="button"
              onClick={() => { onChange(f.feeId); setOpen(false); }}
              className={`w-full flex items-center gap-3 px-4 py-2.5 text-sm
                          transition-colors text-left
                          ${f.feeId === value ? 'bg-white/8' : 'hover:bg-white/5'}`}>
              <span className={`text-xs px-2 py-0.5 rounded-full border ${CAT_COLOURS[f.category]}`}>
                {FEE_CATEGORIES[f.category]}
              </span>
              <span className="text-gray-400 text-xs">due {f.deadline.toLocaleDateString()}</span>
              <span className="text-gray-600 text-xs font-mono ml-auto">{short(f.feeId)}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

// ── Status badge ──────────────────────────────────────────────────────────────
const StatusBadge = ({ status }) => {
  if (status === 'paid') return (
    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full
                     bg-emerald-500/10 border border-emerald-500/30 text-emerald-400
                     text-xs font-medium">
      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"/>PAID
    </span>
  );
  if (status === 'partial') return (
    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full
                     bg-amber-500/10 border border-amber-500/30 text-amber-400
                     text-xs font-medium">
      <span className="w-1.5 h-1.5 rounded-full bg-amber-400"/>PARTIAL
    </span>
  );
  if (status === 'unpaid') return (
    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full
                     bg-white/5 border border-white/15 text-gray-400
                     text-xs font-medium">
      <span className="w-1.5 h-1.5 rounded-full bg-gray-500"/>UNPAID
    </span>
  );
  return (
    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full
                     bg-white/5 border border-white/10 text-gray-600
                     text-xs font-medium">
      <span className="w-1.5 h-1.5 rounded-full bg-gray-700 animate-pulse"/>—
    </span>
  );
};

// ── Main ──────────────────────────────────────────────────────────────────────
const PaymentLinks = () => {
  const { schoolId, schoolContract } = useOutletContext();

  const [students,      setStudents]      = useState([]);
  const [selStu,        setSelStu]        = useState('');
  const [stuFees,       setStuFees]       = useState([]);
  const [selFee,        setSelFee]        = useState('');
  const [expiry,        setExpiry]        = useState('');
  const [links,         setLinks]         = useState(() => getLinksCache(schoolId));
  const [payStatus,     setPayStatus]     = useState({});
  const [statusLoading, setStatusLoading] = useState(false);
  const [loading,       setLoading]       = useState(false);
  const [fetching,      setFetching]      = useState(false);
  const [copied,        setCopied]        = useState(null);
  const [fb,            setFb]            = useState({ type: '', msg: '' });
  const [tab,           setTab]           = useState('ALL'); // ALL | ACTIVE | INACTIVE

  // Searchable student picker
  const [stuSearch,    setStuSearch]    = useState('');
  const [showDropdown, setShowDropdown] = useState(false);
  const stuRef = useRef(null);

  const flash = (type, msg) => {
    setFb({ type, msg });
    setTimeout(() => setFb({ type: '', msg: '' }), 4000);
  };

  const filteredStudents = useMemo(() =>
    students.filter(s =>
      s.code.toLowerCase().includes(stuSearch.toLowerCase()) ||
      s.name?.toLowerCase().includes(stuSearch.toLowerCase())
    ),
    [students, stuSearch]);

  useEffect(() => {
    const h = (e) => { if (stuRef.current && !stuRef.current.contains(e.target)) setShowDropdown(false); };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, []);

  // ── Load payment status ────────────────────────────────────────────────────
  const loadPayStatus = useCallback(async (linkList) => {
    if (!schoolContract || !linkList.length) return;
    setStatusLoading(true);
    try {
      const statuses = {};
      await Promise.all(linkList.map(async (l) => {
        try {
          const events = l.feeId
            ? await schoolContract.queryFilter(
                schoolContract.filters.PaymentProcessed(null, l.feeId),
                -50000
              )
            : [];
          if (!events.length) { statuses[l.linkId] = 'unpaid'; return; }
          const order = await schoolContract.getPaymentOrder(l.linkId);
          statuses[l.linkId] = order.isActive ? 'partial' : 'paid';
        } catch { statuses[l.linkId] = 'unknown'; }
      }));
      setPayStatus(statuses);
    } finally { setStatusLoading(false); }
  }, [schoolContract]);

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

  // ── Load fees for selected student ────────────────────────────────────────
  const loadFees = useCallback(async (id32) => {
    if (!schoolContract || !id32) return;
    setFetching(true);
    try {
      const feeIds = await schoolContract.getStudentFeeIds(id32);
      const rows   = await Promise.all(feeIds.map(async (feeId) => {
        const m = await schoolContract.getFeeMetadata(feeId);
        return {
          feeId,
          category: Number(m.category),
          deadline: new Date(Number(m.deadline) * 1000),
          isActive: m.isActive,
        };
      }));
      setStuFees(rows.filter(f => f.isActive));
    } catch (e) { flash('error', e.message); }
    finally { setFetching(false); }
  }, [schoolContract]);

  useEffect(() => { loadStudents(); }, [loadStudents]);
  useEffect(() => {
    if (selStu) loadFees(selStu);
    else { setStuFees([]); setSelFee(''); }
  }, [selStu, loadFees]);
  useEffect(() => { loadPayStatus(links); }, [links, loadPayStatus]);

  // ── Generate link ──────────────────────────────────────────────────────────
  const handleGenerate = async () => {
    if (!selFee) return flash('error', 'Select a fee first.');
    setLoading(true);
    try {
      const expiryTs  = expiry ? Math.floor(new Date(expiry).getTime() / 1000) : 0;
      const overrides = await getGasOverrides(schoolContract.runner.provider);
      const tx        = await schoolContract.createPaymentLink(selFee, expiryTs, overrides);
      const receipt   = await tx.wait();

      const event = receipt.logs
        .map(log => { try { return schoolContract.interface.parseLog(log); } catch { return null; } })
        .find(e => e?.name === 'PaymentLinkCreated');

      if (!event) { flash('error', 'Link created but could not read linkId.'); return; }

      const linkId  = event.args.linkId;
      const url     = `${window.location.origin}/pay/${linkId}`;
      const stuCode = students.find(s => s.id32 === selStu)?.code ?? short(selStu);
      const stuName = students.find(s => s.id32 === selStu)?.name ?? '';
      const fee     = stuFees.find(f => f.feeId === selFee);

      const newLink = {
        linkId,
        url,
        feeId:       selFee,
        studentCode: stuCode,
        studentName: stuName,
        category:    fee?.category ?? 0,
        deadline:    fee?.deadline?.toLocaleDateString() ?? '—',
        expiresAt:   expiry || null,
        createdAt:   new Date().toISOString(),
        active:      true,
      };

      const updated = [newLink, ...links];
      setLinks(updated);
      saveLinksCache(schoolId, updated);
      setSelFee(''); setExpiry('');
      flash('success', 'Payment link generated.');
    } catch (e) { flash('error', e.reason ?? e.message); }
    finally { setLoading(false); }
  };

  // ── Deactivate link ────────────────────────────────────────────────────────
  const handleDeactivate = async (linkId) => {
    if (!window.confirm('Deactivate this payment link?')) return;
    setLoading(true);
    try {
      const overrides = await getGasOverrides(schoolContract.runner.provider);
      await (await schoolContract.deactivatePaymentLink(linkId, overrides)).wait();
      const updated = links.map(l => l.linkId === linkId ? { ...l, active: false } : l);
      setLinks(updated);
      saveLinksCache(schoolId, updated);
      flash('success', 'Payment link deactivated.');
    } catch (e) { flash('error', e.reason ?? e.message); }
    finally { setLoading(false); }
  };

  const handleCopy = (text, id) => {
    navigator.clipboard.writeText(text);
    setCopied(id);
    setTimeout(() => setCopied(null), 1500);
  };

  const isOverdue = (d) => new Date(d) < new Date();

  const visibleLinks = useMemo(() => {
    if (tab === 'ACTIVE')   return links.filter(l => l.active);
    if (tab === 'INACTIVE') return links.filter(l => !l.active);
    return links;
  }, [links, tab]);

  return (
    <div className="min-h-[calc(100vh-64px)] bg-[#080810] px-6 py-8">
      <div className="max-w-5xl mx-auto space-y-6">

        {/* Header */}
        <div>
          <p className="text-xs text-purple-400 uppercase tracking-widest mb-1">Admin · Links</p>
          <h1 className="text-2xl font-bold text-white">Payment Links</h1>
          <p className="text-gray-600 text-sm mt-1">
            Generate shareable payment links for parent fee payments.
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

        {/* ── Generate form ─────────────────────────────────────────────────── */}
        <div className="bg-white/3 border border-white/8 rounded-2xl p-6">
          <h2 className="text-white font-semibold mb-5">Generate New Link</h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">

            {/* Searchable student picker */}
            <div ref={stuRef} className="relative">
              <label className="text-xs text-gray-500 mb-1.5 block">Student</label>
              <input
                className={inputCls}
                placeholder="Search by name or code..."
                value={stuSearch}
                onFocus={() => setShowDropdown(true)}
                onChange={e => {
                  setStuSearch(e.target.value);
                  setSelStu('');
                  setStuFees([]);
                  setSelFee('');
                }}
              />
              {showDropdown && filteredStudents.length > 0 && (
                <div className="absolute z-20 w-full mt-1 bg-[#0f0f14] border border-white/10
                                rounded-xl shadow-2xl overflow-hidden max-h-48 overflow-y-auto">
                  {filteredStudents.map(s => (
                    <button key={s.id32} type="button"
                      onClick={() => {
                        setSelStu(s.id32);
                        setStuSearch(s.name ? `${s.name} (${s.code})` : s.code);
                        setShowDropdown(false);
                        setSelFee('');
                      }}
                      className="w-full text-left px-4 py-2.5 hover:bg-white/5 transition-colors">
                      <p className="text-sm text-white">{s.name || s.code}</p>
                      {s.name && <p className="text-xs text-gray-500 font-mono">{s.code}</p>}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Fee picker */}
            <div>
              <label className="text-xs text-gray-500 mb-1.5 block">Fee</label>
              <FeePicker
                value={selFee}
                onChange={setSelFee}
                fees={stuFees}
                disabled={!selStu}
                fetching={fetching}
              />
              {selStu && !fetching && stuFees.length === 0 && (
                <p className="text-xs text-gray-600 mt-1.5">
                  No active fees for this student. Schedule one first.
                </p>
              )}
            </div>

            {/* Link expiry date */}
            <div>
              <label className="text-xs text-gray-500 mb-1.5 block">
                Link Expiry
                <span className="text-gray-700 ml-1">(optional)</span>
              </label>
              <input
                className={`${inputCls} [color-scheme:dark]`}
                type="date"
                value={expiry}
                min={new Date().toISOString().split('T')[0]}
                onChange={e => setExpiry(e.target.value)}
              />
            </div>
          </div>

          <div className="mt-5">
            <button
              onClick={handleGenerate}
              disabled={loading || !selFee}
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
                  Generating...
                </>
              ) : '🔗 Generate Link'}
            </button>
          </div>
        </div>

        {/* ── Generated links table ─────────────────────────────────────────── */}
        <div className="bg-white/3 border border-white/8 rounded-2xl overflow-hidden">

          {/* Table header */}
          <div className="flex items-center justify-between px-6 py-4 border-b border-white/5">
            <div className="flex items-center gap-3">
              <span className="w-2 h-2 rounded-full bg-purple-400" />
              <div>
                <h2 className="text-white font-semibold text-sm">
                  Generated Links
                  <span className="ml-2 text-xs text-gray-600 font-normal">({links.length})</span>
                </h2>
                {links.length === 0 && (
                  <p className="text-xs text-gray-600">No links generated yet</p>
                )}
              </div>
            </div>

            {links.length > 0 && (
              <div className="flex items-center gap-1 bg-white/5 rounded-full p-1">
                {['ALL', 'ACTIVE', 'INACTIVE'].map(t => (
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
          {links.length > 0 && (
            <div className="grid grid-cols-12 px-6 py-2.5 border-b border-white/5
                            text-xs text-gray-600 uppercase tracking-widest">
              <div className="col-span-3">Student</div>
              <div className="col-span-2">Category</div>
              <div className="col-span-2">Fee Due</div>
              <div className="col-span-2">Expiry</div>
              <div className="col-span-1">Status</div>
              <div className="col-span-2 text-right">Actions</div>
            </div>
          )}

          {/* Rows */}
          {links.length === 0 ? (
            <div className="text-center py-16">
              <p className="text-3xl mb-3">🔗</p>
              <p className="text-gray-600 text-sm">No links generated yet. Create one above to get started.</p>
            </div>
          ) : visibleLinks.length === 0 ? (
            <div className="text-center py-12">
              <p className="text-gray-600 text-sm">No {tab.toLowerCase()} links.</p>
            </div>
          ) : (
            <div className="divide-y divide-white/5">
              {visibleLinks.map(l => {
                const expired = l.expiresAt && isOverdue(l.expiresAt);
                const status  = payStatus[l.linkId];

                return (
                  <div key={l.linkId}
                    className={`grid grid-cols-12 items-center px-6 py-4
                                hover:bg-white/2 transition-colors group
                                ${!l.active ? 'opacity-50' : ''}`}>

                    {/* Student */}
                    <div className="col-span-3">
                      <p className="text-sm text-white font-medium">
                        {l.studentName || l.studentCode}
                      </p>
                      {l.studentName && (
                        <p className="text-xs text-gray-500 font-mono">{l.studentCode}</p>
                      )}
                    </div>

                    {/* Category */}
                    <div className="col-span-2">
                      <span className={`text-xs px-2 py-0.5 rounded-full border ${CAT_COLOURS[l.category ?? 5]}`}>
                        {FEE_CATEGORIES[l.category ?? 5]}
                      </span>
                    </div>

                    {/* Fee deadline */}
                    <div className="col-span-2">
                      <p className="text-xs text-gray-500">{l.deadline}</p>
                    </div>

                    {/* Expiry */}
                    <div className="col-span-2">
                      {l.expiresAt ? (
                        <span className={`text-xs px-2 py-0.5 rounded-full border ${
                          expired
                            ? 'bg-red-500/15 text-red-300 border-red-500/20'
                            : 'bg-amber-500/15 text-amber-300 border-amber-500/20'
                        }`}>
                          {expired ? 'Expired' : new Date(l.expiresAt).toLocaleDateString()}
                        </span>
                      ) : (
                        <span className="text-xs text-gray-600">No expiry</span>
                      )}
                    </div>

                    {/* Status */}
                    <div className="col-span-1">
                      {statusLoading ? (
                        <span className="w-1.5 h-1.5 rounded-full bg-gray-600 animate-pulse inline-block"/>
                      ) : !l.active ? (
                        <span className="text-xs text-gray-600">Off</span>
                      ) : (
                        <StatusBadge status={status} />
                      )}
                    </div>

                    {/* Actions */}
                    <div className="col-span-2 flex items-center justify-end gap-2">

                      {/* Copy */}
                      <button
                        onClick={() => handleCopy(l.url, l.linkId)}
                        title="Copy payment link"
                        className="flex items-center gap-1.5 px-3 py-1.5
                                   bg-white/5 hover:bg-white/10 border border-white/10
                                   hover:border-purple-500/30 text-gray-400 hover:text-purple-300
                                   text-xs rounded-lg transition-all">
                        {copied === l.linkId ? (
                          <span className="text-emerald-400">Copied!</span>
                        ) : (
                          <>
                            <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24"
                              stroke="currentColor" strokeWidth={2}>
                              <path strokeLinecap="round" strokeLinejoin="round"
                                d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0
                                   012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0
                                   00-2 2v8a2 2 0 002 2z"/>
                            </svg>
                            Copy
                          </>
                        )}
                      </button>

                      {/* Deactivate */}
                      {l.active && (
                        <button
                          onClick={() => handleDeactivate(l.linkId)}
                          className="px-3 py-1.5 bg-white/3 hover:bg-red-500/10
                                     border border-white/8 hover:border-red-500/20
                                     text-gray-600 hover:text-red-400
                                     text-xs rounded-lg transition-all">
                          Deactivate
                        </button>
                      )}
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

export default PaymentLinks;