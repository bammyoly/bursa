import React, { useState, useEffect } from 'react';
import { useOutletContext, useNavigate, Link } from 'react-router-dom';
import { ethers } from 'ethers';

// ── Stat card ─────────────────────────────────────────────────────────────────
const StatCard = ({ label, value, sub, icon, accent }) => (
  <div className={`bg-[#0D0D14]/80 backdrop-blur-xl border ${accent ?? 'border-white/10'} rounded-3xl p-6 flex flex-col gap-2 shadow-lg`}>
    <div className="flex items-center justify-between">
      <span className="text-[10px] text-gray-400 uppercase tracking-widest font-bold">
        {label}
      </span>
      <span className="text-lg">{icon}</span>
    </div>
    <div>
      <p className="text-2xl font-bold text-white tracking-tight">{value ?? '—'}</p>
      {sub && <p className="text-[11px] text-gray-500 mt-0.5">{sub}</p>}
    </div>
  </div>
);

// ── Quick action card ─────────────────────────────────────────────────────────
const ActionCard = ({ to, icon, label, description, color }) => (
  <Link to={to}
    className="group flex items-start gap-4 p-5 bg-[#0D0D14]/80 backdrop-blur-xl border border-white/10 rounded-2xl hover:border-purple-500/30 transition-all duration-300">
    <div className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 ${color} transition-transform group-hover:scale-105`}>
      {icon}
    </div>
    <div className="flex-1">
      <p className="text-sm font-bold text-white mb-0.5">{label}</p>
      <p className="text-xs text-gray-500 leading-relaxed">{description}</p>
    </div>
    <svg className="w-4 h-4 text-gray-600 group-hover:text-purple-400 ml-auto shrink-0 mt-1 transition-colors"
      fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
    </svg>
  </Link>
);

// ── Setup step ────────────────────────────────────────────────────────────────
const SetupStep = ({ done, step, label, to, navigate }) => (
  <div className={`flex items-center gap-4 px-5 py-4 rounded-2xl border ${done ? 'bg-emerald-500/5 border-emerald-500/20' : 'bg-[#0D0D14]/80 border-white/10'}`}>
    <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 text-xs font-bold ${done ? 'bg-emerald-500/20 text-emerald-400' : 'bg-white/5 text-gray-500'}`}>
      {done ? '✓' : step}
    </div>
    <p className={`text-sm flex-1 ${done ? 'text-emerald-400/70' : 'text-gray-300'}`}>
      {label}
    </p>
    {!done && to && (
      <button onClick={() => navigate(to)}
        className="text-[10px] uppercase tracking-widest text-purple-400 hover:text-white font-bold transition-colors shrink-0">
        Start →
      </button>
    )}
  </div>
);

const AdminOverview = () => {
  const navigate = useNavigate();
  const { schoolId, schoolContract } = useOutletContext();

  const [schoolName, setSchoolName] = useState('');
  const [studentCount, setStudentCount] = useState(null);
  const [shadowBalance, setShadowBalance] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!schoolContract) return;
    const load = async () => {
      setLoading(true);
      try {
        const [name, ids, bal] = await Promise.all([
          schoolContract.schoolName(),
          schoolContract.getAllStudentIds(),
          schoolContract.getShadowBalance(),
        ]);
        setSchoolName(name);
        setStudentCount(ids.length);
        setShadowBalance(ethers.formatUnits(bal, 6));
      } catch (e) { console.error('Load error:', e); } finally { setLoading(false); }
    };
    load();
  }, [schoolContract]);

  const hasStudents = studentCount !== null && studentCount > 0;
  const hasFunds = shadowBalance !== null && parseFloat(shadowBalance) > 0;

  return (
    <div className="min-h-screen bg-[#0A0A0A] px-6 py-12 relative">
      {/* Background Atmosphere */}
      <div className="absolute inset-0 opacity-40 pointer-events-none" style={{ backgroundImage: 'radial-gradient(circle at 1px 1px, rgba(255,255,255,0.03) 1px, transparent 0)', backgroundSize: '32px 32px' }} />

      <div className="max-w-4xl mx-auto relative z-10 space-y-10">
        
        {/* Header */}
        <div className="flex items-end justify-between">
          <div>
            <h1 className="text-4xl font-bold text-white tracking-tight">{loading ? 'Loading...' : schoolName}</h1>
            <p className="text-xs text-gray-500 font-mono mt-2 uppercase tracking-widest">ID: {schoolId}</p>
          </div>
          <div className="flex items-center gap-2 px-3 py-1 bg-emerald-500/10 border border-emerald-500/20 rounded-full">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            <span className="text-[10px] text-emerald-400 uppercase tracking-widest font-bold">Live</span>
          </div>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <StatCard label="Students" value={loading ? '...' : studentCount} icon="🎓" accent="border-purple-500/20" />
          <StatCard label="Treasury" value={loading ? '...' : `$${shadowBalance ?? '0.00'}`} icon="💰" accent="border-indigo-500/20" />
          <StatCard label="Network" value="Arb Sepolia" icon="⛓" accent="border-white/10" />
        </div>

        {/* Quick Actions */}
        <div>
          <h2 className="text-[10px] font-bold text-gray-500 uppercase tracking-widest mb-4">Quick Actions</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <ActionCard to="/dashboard/students" label="Manage Students" description="Register and link wallets" icon="👤" color="bg-purple-500/10" />
            <ActionCard to="/dashboard/fees" label="Schedule Fees" description="Set encrypted requirements" icon="⚖️" color="bg-indigo-500/10" />
          </div>
        </div>

        {/* Getting Started */}
        {!loading && (
          <div>
            <h2 className="text-[10px] font-bold text-gray-500 uppercase tracking-widest mb-4">Setup Checklist</h2>
            <div className="space-y-3">
              <SetupStep done={true} step={1} label="Contract Initialized" />
              <SetupStep done={hasStudents} step={2} label="Add Student" to="/dashboard/students" navigate={navigate} />
              <SetupStep done={false} step={3} label="Schedule Fee" to="/dashboard/fees" navigate={navigate} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default AdminOverview;