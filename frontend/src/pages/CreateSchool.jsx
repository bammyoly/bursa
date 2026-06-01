import React, { useState } from 'react';
import { useNavigate }      from 'react-router-dom';
import { useWallets }       from '@privy-io/react-auth';
import { ethers }           from 'ethers';

import SchoolFactoryABI from '../contracts/SchoolFactory.json';
import deployments      from '../contracts/deployments.json';
import { getGasOverrides } from '../utils/gas';

const inputCls = `w-full bg-[#1A1A24]/50 border border-white/5 rounded-xl px-4 py-3 
  text-sm text-white placeholder-gray-600 backdrop-blur-sm
  focus:outline-none focus:border-purple-500/50 focus:bg-[#1A1A24]/80 transition-all`;

/**
 * CreateSchool
 *
 * Reached from RoleSetup when the entered school code has no on-chain record.
 * The admin fills in their school name, confirms, and SchoolFactory.createSchool()
 * is called with msg.sender set as admin automatically.
 *
 * After success, the school code is stored in localStorage and the user is
 * redirected to /dashboard where useSchoolRole will verify and grant admin role.
 *
 * Props:
 * initialCode — the school code already typed in RoleSetup (pre-fills the field)
 */
const CreateSchool = ({ initialCode = '' }) => {
  const navigate       = useNavigate();
  const { wallets }    = useWallets();

  const [schoolCode, setSchoolCode] = useState(initialCode);
  const [schoolName, setSchoolName] = useState('');
  const [loading, setLoading]       = useState(false);
  const [error, setError]           = useState('');
  const [preview, setPreview]       = useState('');

  // Show the bytes32 preview as the user types the code
  const handleCodeChange = (val) => {
    setSchoolCode(val);
    if (val.trim()) {
      const hash = ethers.keccak256(ethers.toUtf8Bytes(val.trim()));
      setPreview(hash);
    } else {
      setPreview('');
    }
  };

  const handleCreate = async () => {
    if (!schoolName.trim()) { setError('Enter the institution name.'); return; }
    if (!schoolCode.trim()) { setError('Enter an institution code.'); return; }

    // Validation: Exactly 3 letters followed by 3 digits (e.g., SCH001)
    const codeRegex = /^[A-Za-z]{3}\d{3}$/;
    if (!codeRegex.test(schoolCode.trim())) {
      setError('Institution code must be exactly 3 letters followed by 3 numbers (e.g., SCH001).');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const wallet    = wallets[0];
      if (!wallet) throw new Error('No wallet connected.');

      const eip1193   = await wallet.getEthereumProvider();
      const provider  = new ethers.BrowserProvider(eip1193);
      const signer    = await provider.getSigner();

      const factory   = new ethers.Contract(
        deployments.contracts.SchoolFactory,
        SchoolFactoryABI.abi,
        signer
      );

      const schoolId  = ethers.keccak256(ethers.toUtf8Bytes(schoolCode.trim()));
      const overrides = await getGasOverrides(provider);
      
      // Contract call reverted to its correct, original state
      const tx        = await factory.createSchool(schoolId, schoolName.trim(), overrides);
      await tx.wait();

      // Cache the school code so RoleSetup can use it immediately
      localStorage.setItem('sp_pending_school', schoolCode.trim());

      navigate('/dashboard');
    } catch (e) {
      setError(e.reason ?? e.message ?? 'Transaction failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0A0A0A] flex flex-col items-center justify-center px-6 py-12 relative overflow-hidden font-sans">
      
      {/* ── Background Effects ────────────────────────────────────────── */}
      <div 
        className="absolute inset-0 opacity-40 pointer-events-none" 
        style={{ 
          backgroundImage: 'radial-gradient(circle at 1px 1px, rgba(255,255,255,0.05) 1px, transparent 0)', 
          backgroundSize: '32px 32px' 
        }} 
      />
      <div className="absolute top-0 right-0 w-[800px] h-[800px] bg-[radial-gradient(ellipse_at_top_right,rgba(168,85,247,0.05),transparent_50%)] pointer-events-none" />
      <div className="absolute bottom-0 left-0 w-[600px] h-[600px] bg-[radial-gradient(ellipse_at_bottom_left,rgba(168,85,247,0.03),transparent_50%)] pointer-events-none" />

      <div className="relative z-10 w-full max-w-xl mx-auto flex flex-col items-center">

        {/* ── Header ────────────────────────────────────────────────────── */}
        <div className="text-center mb-10">
          <h1 className="text-5xl md:text-6xl font-bold text-white tracking-tight mb-2">
            Initialize <span className="text-5xl md:text-6xl font-bold text-purple-500 tracking-tight">Institution</span>
          </h1>
          <p className="mt-4 text-gray-500 text-sm tracking-wide uppercase font-medium">
            Register on-chain. Secure the admin role.
          </p>
        </div>

        {/* ── Form Card ─────────────────────────────────────────────────── */}
        <div className="w-full bg-[#0D0D14]/80 backdrop-blur-xl border border-white/10 rounded-3xl p-8 md:p-10 shadow-2xl">
          
          <div className="space-y-6">
            
            {/* School Name (Moved to Top) */}
            <div>
              <label className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2 block">
                Institution Name
              </label>
              <input
                className={inputCls}
                placeholder="e.g. Springfield Academy"
                value={schoolName}
                onChange={(e) => setSchoolName(e.target.value)}
              />
            </div>

            {/* School Code (Moved Below) */}
            <div>
              <label className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2 flex items-center justify-between">
                <span>Institution Code</span>
                <span className="text-gray-600 font-normal lowercase tracking-normal">(unique identifier)</span>
              </label>
              <input
                className={inputCls}
                placeholder="e.g. SCH001"
                value={schoolCode}
                onChange={(e) => handleCodeChange(e.target.value)}
              />
              <p className="text-xs text-gray-600 mt-2">
                Format: 3 letters followed by 3 numbers (e.g., SCH001). Cannot be modified post-deployment.
              </p>

              {/* Hash Preview Block */}
              {preview && (
                <div className="mt-4 bg-[#151520] border border-purple-500/20 rounded-xl p-4 flex items-start gap-3 animate-in fade-in slide-in-from-top-2 duration-300">
                  <div className="mt-0.5 shrink-0 text-purple-500">
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" />
                    </svg>
                  </div>
                  <div className="overflow-hidden">
                    <p className="text-[10px] text-purple-400/70 uppercase tracking-widest font-semibold mb-1">Generated Hash ID</p>
                    <p className="text-xs text-purple-300 font-mono break-all leading-relaxed">
                      {preview}
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* Info Box */}
            <div className="bg-purple-500/5 border border-purple-500/20 rounded-2xl p-6 mt-8">
              <p className="text-purple-400 text-xs font-bold mb-4 uppercase tracking-widest flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-purple-500 animate-pulse" />
                Deployment Sequence
              </p>
              <ul className="text-gray-400 text-sm space-y-3">
                <li className="flex items-start gap-3">
                  <span className="text-purple-500 opacity-70 mt-0.5">▹</span>
                  <span>A school contract is deployed on Arbitrum Sepolia</span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="text-purple-500 opacity-70 mt-0.5">▹</span>
                  <span>Your wallet is set as the permanent administrative key</span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="text-purple-500 opacity-70 mt-0.5">▹</span>
                  <span>You can begin registering students and scheduling fees</span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="text-purple-500 opacity-70 mt-0.5">▹</span>
                  <span>Share the institution code with guardians for secure settlement</span>
                </li>
              </ul>
            </div>

            {/* Error Message */}
            {error && (
              <div className="flex items-start gap-3 bg-red-500/10 border border-red-500/20 rounded-xl px-4 py-3">
                <svg className="w-4 h-4 text-red-400 shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <p className="text-red-400 text-sm">{error}</p>
              </div>
            )}

            {/* Action Buttons */}
            <div className="pt-4">
              <button
                onClick={handleCreate}
                disabled={loading}
                className="w-full h-[60px] flex items-center justify-center gap-3 bg-purple-600 hover:bg-purple-500 text-white font-bold text-sm uppercase tracking-wider rounded-xl transition-all disabled:opacity-40 disabled:cursor-not-allowed shadow-[0_0_20px_rgba(168,85,247,0.2)]"
              >
                {loading ? (
                  <>
                    <svg className="w-5 h-5 animate-spin text-white" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                    </svg>
                    Deploying Contract...
                  </>
                ) : 'Initialize Institution'}
              </button>

              <button
                onClick={() => navigate('/dashboard')}
                disabled={loading}
                className="w-full mt-4 py-3 text-center text-gray-500 hover:text-white text-xs uppercase tracking-widest font-semibold transition-colors disabled:opacity-40"
              >
                ← Return to Dashboard
              </button>
            </div>

          </div>
        </div>
      </div>
    </div>
  );
};

export default CreateSchool;