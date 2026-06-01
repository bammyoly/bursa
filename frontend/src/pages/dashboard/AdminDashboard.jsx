import React, { useState, useEffect, useCallback } from 'react';
import { ethers }          from 'ethers';
import { Encryptable }     from '@cofhe/sdk';
import { getGasOverrides } from '../../utils/gas';
import useCofhe            from '../../hooks/useCofhe';

const FEE_CATEGORIES = ['Tuition', 'Transport', 'Lunch', 'Books', 'Sports', 'Other'];

const short = (hex) => (hex ? `${hex.slice(0, 8)}...${hex.slice(-6)}` : '');

// Persist human-readable student codes against their bytes32 hashes in localStorage
const getStudentCache = (schoolId) => {
  try { return JSON.parse(localStorage.getItem(`sp_students_${schoolId}`) || '{}'); }
  catch { return {}; }
};
const saveStudentCache = (schoolId, map) =>
  localStorage.setItem(`sp_students_${schoolId}`, JSON.stringify(map));

// ── Reusable primitives ──────────────────────────────────────────────────────
const inputCls =
  'w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2.5 text-sm ' +
  'text-white placeholder-gray-600 focus:outline-none focus:border-cyan-500/50 transition-colors';

const Label = ({ children }) => (
  <label className="block text-xs text-gray-400 mb-1.5">{children}</label>
);

const Spinner = () => (
  <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
    <circle className="opacity-25" cx="12" cy="12" r="10"
      stroke="currentColor" strokeWidth="4" />
    <path className="opacity-75" fill="currentColor"
      d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
  </svg>
);

const Feedback = ({ type, msg }) => {
  if (!msg) return null;
  const isOk = type === 'success';
  return (
    <div className={`mb-6 flex items-start gap-2 px-4 py-3 rounded-xl border text-sm ${
      isOk
        ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400'
        : 'bg-red-500/10 border-red-500/20 text-red-400'
    }`}>
      <span className="shrink-0">{isOk ? '✓' : '✕'}</span>
      <span>{msg}</span>
    </div>
  );
};

const Card = ({ children, className = '' }) => (
  <div className={`bg-white/5 border border-white/10 rounded-2xl p-6 ${className}`}>
    {children}
  </div>
);

const SectionTitle = ({ children }) => (
  <h2 className="text-white font-semibold mb-4">{children}</h2>
);

// ── Main component ───────────────────────────────────────────────────────────
const AdminDashboard = ({ schoolId, schoolContract }) => {
  const [tab, setTab]       = useState('students');
  const [loading, setLoading] = useState(false);
  const [fb, setFb]         = useState({ type: '', msg: '' });

  // CoFHE client for FHE encryption of fee amounts
  const { cofhe, ready: cofheReady, loading: cofheLoading, error: cofheError } = useCofhe();

  // Students state
  const [students, setStudents]     = useState([]);
  const [stuCache, setStuCache]     = useState({});
  const [newCode, setNewCode]       = useState('');
  const [newWallet, setNewWallet]   = useState('');

  // Fees state
  const [selStu, setSelStu]         = useState('');
  const [stuFees, setStuFees]       = useState([]);
  const [feeAmt, setFeeAmt]         = useState('');
  const [feeCat, setFeeCat]         = useState(0);
  const [feeDeadline, setFeeDeadline] = useState('');

  // Links state
  const [linkFeeId, setLinkFeeId]   = useState('');
  const [linkExpiry, setLinkExpiry] = useState('');
  const [genLink, setGenLink]       = useState('');
  const [copied, setCopied]         = useState(false);

  // Treasury state
  const [shadowBal, setShadowBal]   = useState(null);
  const [wdAmt, setWdAmt]           = useState('');
  const [wdTo, setWdTo]             = useState('');

  const flash = useCallback((type, msg) => {
    setFb({ type, msg });
    setTimeout(() => setFb({ type: '', msg: '' }), 4000);
  }, []);

  // ── Loaders ────────────────────────────────────────────────────────────────

  const loadStudents = useCallback(async () => {
    if (!schoolContract) return;
    try {
      const cache = getStudentCache(schoolId);
      setStuCache(cache);
      const ids = await schoolContract.getAllStudentIds();
      const rows = await Promise.all(
        ids.map(async (id32) => {
          const s = await schoolContract.getStudent(id32);
          return {
            id32,
            code:         cache[id32]?.code ?? cache[id32] ?? short(id32),
            parentWallet: s.parentWallet,
            isActive:     s.isActive,
          };
        })
      );
      setStudents(rows);
    } catch (e) { flash('error', e.message); }
  }, [schoolContract, schoolId, flash]);

  const loadFees = useCallback(async (id32) => {
    if (!schoolContract || !id32) return;
    try {
      const feeIds = await schoolContract.getStudentFeeIds(id32);
      const rows = await Promise.all(
        feeIds.map(async (feeId) => {
          const m = await schoolContract.getFeeMetadata(feeId);
          return {
            feeId,
            category: FEE_CATEGORIES[Number(m.category)] ?? 'Other',
            deadline: new Date(Number(m.deadline) * 1000).toLocaleDateString(),
            isActive: m.isActive,
          };
        })
      );
      setStuFees(rows);
    } catch (e) { flash('error', e.message); }
  }, [schoolContract, flash]);

  const loadTreasury = useCallback(async () => {
    if (!schoolContract) return;
    try {
      const bal = await schoolContract.getShadowBalance();
      setShadowBal(ethers.formatUnits(bal, 6));
    } catch (e) { flash('error', e.message); }
  }, [schoolContract, flash]);

  useEffect(() => { if (tab === 'students') loadStudents(); }, [tab, loadStudents]);
  useEffect(() => { if (tab === 'treasury') loadTreasury(); }, [tab, loadTreasury]);
  useEffect(() => { if (selStu) loadFees(selStu); else setStuFees([]); }, [selStu, loadFees]);

  // ── Actions ────────────────────────────────────────────────────────────────

  const handleAddStudent = async () => {
    if (!newCode.trim())              return flash('error', 'Enter a student code.');
    if (!ethers.isAddress(newWallet)) return flash('error', 'Enter a valid wallet address.');
    setLoading(true);
    try {
      const id32 = ethers.keccak256(ethers.toUtf8Bytes(newCode.trim()));
      const overrides = await getGasOverrides(schoolContract.runner.provider);
      const tx   = await schoolContract.addStudent(id32, newWallet.trim(), overrides);
      await tx.wait();
      const cache = { ...stuCache, [id32]: { code: newCode.trim(), name: '' } };
      saveStudentCache(schoolId, cache);
      setStuCache(cache);
      setNewCode('');
      setNewWallet('');
      flash('success', `Student "${newCode}" added successfully.`);
      loadStudents();
    } catch (e) { flash('error', e.reason ?? e.message); }
    finally { setLoading(false); }
  };

  const handleScheduleFee = async () => {
    if (!selStu)      return flash('error', 'Select a student.');
    if (!feeAmt)      return flash('error', 'Enter a fee amount.');
    if (!feeDeadline) return flash('error', 'Set a deadline.');
    if (!cofheReady)  return flash('error', 'CoFHE client is not ready yet. Please wait.');

    setLoading(true);
    try {
      const deadlineTs = Math.floor(new Date(feeDeadline).getTime() / 1000);

      // Convert USDC to micro-USDC (6 decimals) as BigInt
      const microUsdc = BigInt(Math.round(parseFloat(feeAmt) * 1e6));

      // FHE-encrypt using the @cofhe/sdk builder pattern.
      // Encryptable.uint64() wraps the value for encryption.
      // encryptInputs().execute() fetches the FHE public key (first call only)
      // and returns the encrypted InEuint64 struct ready for the contract.
      const [encAmount] = await cofhe
        .encryptInputs([Encryptable.uint64(microUsdc)])
        .execute();

      const overrides = await getGasOverrides(schoolContract.runner.provider);
      const tx = await schoolContract.scheduleFee(
        selStu, encAmount, Number(feeCat), deadlineTs, overrides
      );
      await tx.wait();

      setFeeAmt('');
      setFeeDeadline('');
      flash('success', 'Fee scheduled successfully.');
      loadFees(selStu);
    } catch (e) {
      // CofheError has a .code and .message; regular errors have just .message
      flash('error', e.reason ?? e.message ?? 'Fee scheduling failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateLink = async () => {
    if (!linkFeeId) return flash('error', 'Select a fee first.');
    setLoading(true);
    try {
      const expiryTs = linkExpiry
        ? Math.floor(new Date(linkExpiry).getTime() / 1000)
        : 0;
      const overrides = await getGasOverrides(schoolContract.runner.provider);
      const tx      = await schoolContract.createPaymentLink(linkFeeId, expiryTs, overrides);
      const receipt = await tx.wait();

      const event = receipt.logs
        .map((log) => { try { return schoolContract.interface.parseLog(log); } catch { return null; } })
        .find((e) => e?.name === 'PaymentLinkCreated');

      if (event) {
        const linkId = event.args.linkId;
        setGenLink(`${window.location.origin}/pay/${linkId}`);
        flash('success', 'Payment link created.');
      }
    } catch (e) { flash('error', e.reason ?? e.message); }
    finally { setLoading(false); }
  };

  const handleCopyLink = () => {
    navigator.clipboard.writeText(genLink);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const handleWithdraw = async () => {
    if (!wdAmt)                return flash('error', 'Enter an amount.');
    if (!ethers.isAddress(wdTo)) return flash('error', 'Enter a valid recipient address.');
    setLoading(true);
    try {
      const amount   = ethers.parseUnits(wdAmt, 6);
      const overrides = await getGasOverrides(schoolContract.runner.provider);
      const tx       = await schoolContract.adminWithdraw(amount, wdTo, overrides);
      await tx.wait();
      flash('success', `Withdrew ${wdAmt} USDC successfully.`);
      setWdAmt('');
      setWdTo('');
      loadTreasury();
    } catch (e) { flash('error', e.reason ?? e.message); }
    finally { setLoading(false); }
  };

  // ── Tab config ─────────────────────────────────────────────────────────────
  const TABS = [
    { id: 'students', label: 'Students' },
    { id: 'fees',     label: 'Fees'     },
    { id: 'links',    label: 'Links'    },
    { id: 'treasury', label: 'Treasury' },
  ];

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <div className="min-h-[calc(100vh-64px)] bg-[#121212] px-6 py-8">
      <div className="max-w-4xl mx-auto">

        {/* Page header */}
        <div className="mb-8">
          <p className="text-xs text-gray-500 uppercase tracking-widest mb-1">Admin Dashboard</p>
          <h1 className="text-2xl font-bold text-white">
            School&nbsp;
            <span className="text-cyan-400 font-mono text-lg">{schoolId}</span>
          </h1>
        </div>

        <Feedback type={fb.type} msg={fb.msg} />

        {/* Tab bar */}
        <div className="flex gap-1 p-1 bg-white/5 rounded-xl mb-8 w-fit">
          {TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`px-4 py-2 text-sm font-medium rounded-lg transition-all ${
                tab === t.id
                  ? 'bg-cyan-500 text-black'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* ── STUDENTS ──────────────────────────────────────────────────────── */}
        {tab === 'students' && (
          <div className="space-y-6">

            {/* Add student form */}
            <Card>
              <SectionTitle>Add Student</SectionTitle>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
                <div>
                  <Label>Student Code</Label>
                  <input className={inputCls} placeholder="e.g. STU_2024_042"
                    value={newCode} onChange={(e) => setNewCode(e.target.value)} />
                </div>
                <div>
                  <Label>Parent Wallet Address</Label>
                  <input className={inputCls} placeholder="0x..."
                    value={newWallet} onChange={(e) => setNewWallet(e.target.value)} />
                </div>
              </div>
              <button
                onClick={handleAddStudent}
                disabled={loading}
                className="flex items-center gap-2 px-5 py-2.5 bg-cyan-500 hover:bg-cyan-400 text-black text-sm font-bold rounded-lg transition-all hover:scale-105 active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {loading && <Spinner />}
                {loading ? 'Adding...' : 'Add Student'}
              </button>
            </Card>

            {/* Student list */}
            <Card>
              <SectionTitle>
                Registered Students
                <span className="ml-2 text-xs text-gray-500 font-normal">
                  ({students.length})
                </span>
              </SectionTitle>

              {students.length === 0 ? (
                <p className="text-gray-600 text-sm">No students registered yet.</p>
              ) : (
                <div className="space-y-2">
                  {students.map((s) => (
                    <div
                      key={s.id32}
                      className="flex items-center justify-between px-4 py-3 bg-white/3 border border-white/5 rounded-xl"
                    >
                      <div>
                        <p className="text-white text-sm font-medium">{s.code}</p>
                        <p className="text-gray-500 text-xs font-mono mt-0.5">
                          {short(s.parentWallet)}
                        </p>
                      </div>
                      <span className={`text-xs px-2 py-0.5 rounded-full border ${
                        s.isActive
                          ? 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20'
                          : 'text-gray-500 bg-white/5 border-white/10'
                      }`}>
                        {s.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        )}

        {/* ── FEES ──────────────────────────────────────────────────────────── */}
        {tab === 'fees' && (
          <Card className="space-y-5">
            <SectionTitle>Schedule Fee</SectionTitle>

            {/* Student selector */}
            <div>
              <Label>Select Student</Label>
              <select className={inputCls} value={selStu}
                onChange={(e) => setSelStu(e.target.value)}>
                <option value="">— choose student —</option>
                {students.map((s) => (
                  <option key={s.id32} value={s.id32}>{s.code}</option>
                ))}
              </select>
            </div>

            {selStu && (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <Label>Amount (USDC)</Label>
                    <input className={inputCls} type="number" min="0"
                      placeholder="e.g. 500" value={feeAmt}
                      onChange={(e) => setFeeAmt(e.target.value)} />
                  </div>
                  <div>
                    <Label>Category</Label>
                    <select className={inputCls} value={feeCat}
                      onChange={(e) => setFeeCat(Number(e.target.value))}>
                      {FEE_CATEGORIES.map((c, i) => (
                        <option key={i} value={i}>{c}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <Label>Payment Deadline</Label>
                  <input className={inputCls} type="date" value={feeDeadline}
                    onChange={(e) => setFeeDeadline(e.target.value)} />
                </div>

                {/* CoFHE client status */}
                {cofheLoading && (
                  <div className="flex items-center gap-2 bg-blue-500/10 border border-blue-500/20 rounded-xl px-4 py-3">
                    <svg className="w-4 h-4 animate-spin text-blue-400 shrink-0" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10"
                        stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor"
                        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                    </svg>
                    <p className="text-blue-400 text-xs">
                      Initialising CoFHE encryption client...
                    </p>
                  </div>
                )}

                {cofheError && (
                  <div className="bg-red-500/10 border border-red-500/20 rounded-xl px-4 py-3">
                    <p className="text-red-400 text-xs font-semibold mb-0.5">
                      CoFHE initialisation failed
                    </p>
                    <p className="text-red-400/70 text-xs">{cofheError}</p>
                  </div>
                )}

                {cofheReady && (
                  <div className="flex items-center gap-2 bg-emerald-500/10 border border-emerald-500/20 rounded-xl px-4 py-2.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
                    <p className="text-emerald-400 text-xs">
                      CoFHE encryption ready — fee amount will be encrypted before sending
                    </p>
                  </div>
                )}

                <button
                  onClick={handleScheduleFee}
                  disabled={loading || !cofheReady}
                  className="flex items-center gap-2 px-5 py-2.5 bg-cyan-500 hover:bg-cyan-400 text-black text-sm font-bold rounded-lg transition-all hover:scale-105 active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:scale-100"
                >
                  {loading && <Spinner />}
                  {loading ? 'Scheduling...' : cofheLoading ? 'Waiting for CoFHE...' : 'Schedule Fee'}
                </button>

                {/* Existing fees for selected student */}
                {stuFees.length > 0 && (
                  <div className="pt-2 space-y-2 border-t border-white/5">
                    <p className="text-xs text-gray-500 uppercase tracking-widest pt-2">
                      Scheduled Fees
                    </p>
                    {stuFees.map((f) => (
                      <div
                        key={f.feeId}
                        className="flex items-center justify-between px-4 py-3 bg-white/3 border border-white/5 rounded-xl"
                      >
                        <div>
                          <p className="text-white text-sm">{f.category}</p>
                          <p className="text-gray-500 text-xs">Due {f.deadline}</p>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className={`text-xs px-2 py-0.5 rounded-full border ${
                            f.isActive
                              ? 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20'
                              : 'text-gray-500 bg-white/5 border-white/10'
                          }`}>
                            {f.isActive ? 'Active' : 'Inactive'}
                          </span>
                          <span className="text-xs font-mono text-gray-600">
                            {short(f.feeId)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </Card>
        )}

        {/* ── LINKS ─────────────────────────────────────────────────────────── */}
        {tab === 'links' && (
          <Card className="space-y-5">
            <SectionTitle>Generate Payment Link</SectionTitle>
            <p className="text-gray-500 text-xs -mt-2">
              Create a link for a scheduled fee and share it with the parent via
              email or SMS.
            </p>

            <div>
              <Label>Select Student</Label>
              <select className={inputCls} value={selStu}
                onChange={(e) => { setSelStu(e.target.value); setLinkFeeId(''); setGenLink(''); }}>
                <option value="">— choose student —</option>
                {students.map((s) => (
                  <option key={s.id32} value={s.id32}>{s.code}</option>
                ))}
              </select>
            </div>

            {selStu && (
              <div>
                <Label>Select Fee</Label>
                <select className={inputCls} value={linkFeeId}
                  onChange={(e) => setLinkFeeId(e.target.value)}>
                  <option value="">— choose fee —</option>
                  {stuFees.filter((f) => f.isActive).map((f) => (
                    <option key={f.feeId} value={f.feeId}>
                      {f.category} — due {f.deadline}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <Label>Link Expiry Date (optional)</Label>
              <input className={inputCls} type="date" value={linkExpiry}
                onChange={(e) => setLinkExpiry(e.target.value)} />
            </div>

            <button
              onClick={handleCreateLink}
              disabled={loading || !linkFeeId}
              className="flex items-center gap-2 px-5 py-2.5 bg-cyan-500 hover:bg-cyan-400 text-black text-sm font-bold rounded-lg transition-all hover:scale-105 active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {loading && <Spinner />}
              {loading ? 'Creating...' : 'Generate Link'}
            </button>

            {/* Generated link */}
            {genLink && (
              <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-xl p-4 space-y-3">
                <p className="text-emerald-400 text-xs font-semibold">
                  Payment link ready — share with parent
                </p>
                <p className="text-white text-xs font-mono break-all leading-relaxed">
                  {genLink}
                </p>
                <button
                  onClick={handleCopyLink}
                  className="flex items-center gap-2 px-3 py-1.5 bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/30 text-emerald-400 text-xs rounded-lg transition-colors"
                >
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24"
                    stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round"
                      d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                  </svg>
                  {copied ? 'Copied!' : 'Copy link'}
                </button>
              </div>
            )}
          </Card>
        )}

        {/* ── TREASURY ──────────────────────────────────────────────────────── */}
        {tab === 'treasury' && (
          <div className="space-y-6">

            {/* Balance */}
            <Card>
              <p className="text-xs text-gray-500 uppercase tracking-widest mb-2">
                Treasury Balance
              </p>
              <p className="text-4xl font-bold text-white mb-1">
                {shadowBal !== null ? (
                  <>
                    {shadowBal}
                    <span className="text-lg text-gray-400 ml-2">USDC</span>
                  </>
                ) : (
                  <span className="text-gray-600 text-xl animate-pulse">Loading...</span>
                )}
              </p>
              <p className="text-gray-600 text-xs">
                Plain accounting total (deposited minus withdrawn).
                Encrypted balance readable via CoFHE SDK using{' '}
                <code className="text-gray-500">getTreasuryBalanceHandle()</code>.
              </p>
            </Card>

            {/* Withdraw */}
            <Card className="space-y-4">
              <SectionTitle>Withdraw USDC</SectionTitle>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <Label>Amount (USDC)</Label>
                  <input className={inputCls} type="number" min="0"
                    placeholder="e.g. 200" value={wdAmt}
                    onChange={(e) => setWdAmt(e.target.value)} />
                </div>
                <div>
                  <Label>Recipient Address</Label>
                  <input className={inputCls} placeholder="0x..."
                    value={wdTo} onChange={(e) => setWdTo(e.target.value)} />
                </div>
              </div>
              <button
                onClick={handleWithdraw}
                disabled={loading}
                className="flex items-center gap-2 px-5 py-2.5 bg-white/10 hover:bg-white/15 border border-white/10 text-white text-sm font-bold rounded-lg transition-all hover:scale-105 active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {loading && <Spinner />}
                {loading ? 'Processing...' : 'Withdraw'}
              </button>
            </Card>
          </div>
        )}

      </div>
    </div>
  );
};

export default AdminDashboard;