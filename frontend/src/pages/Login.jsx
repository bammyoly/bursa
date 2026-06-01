import React, { useState, useEffect } from 'react';
import { usePrivy }                    from '@privy-io/react-auth';
import { useNavigate }                 from 'react-router-dom';

const Login = () => {
  const { login, ready, authenticated } = usePrivy();
  const navigate                        = useNavigate();
  const [walletsOpen, setWalletsOpen]   = useState(false);
  const [isLoading, setIsLoading]       = useState(false);
  const [activeWallet, setActiveWallet] = useState(null);

  useEffect(() => {
    if (ready && authenticated) navigate('/dashboard');
  }, [ready, authenticated, navigate]);

  // Wallet options — all call login(); Privy handles the actual selector internally
  const wallets = [
    { name: 'MetaMask',       emoji: '🦊', color: 'bg-orange-500/15 border-orange-500/20', desc: 'Most popular' },
    { name: 'Coinbase',       emoji: '🔵', color: 'bg-blue-500/15   border-blue-500/20',   desc: 'Easy onboarding' },
    { name: 'Rainbow',        emoji: '🌈', color: 'bg-pink-500/15   border-pink-500/20',   desc: 'Beautiful UX' },
    { name: 'WalletConnect',  emoji: '🔗', color: 'bg-indigo-500/15 border-indigo-500/20', desc: 'Universal' },
  ];

  const handleLogin = (walletName = null) => {
    setIsLoading(true);
    setActiveWallet(walletName);
    // Privy login handles the actual auth flow
    login();
    // Reset after a timeout in case login fails or is cancelled
    setTimeout(() => {
      setIsLoading(false);
      setActiveWallet(null);
    }, 8000);
  };

  return (
    <div className="min-h-screen flex bg-[#080810] text-white">

      {/* ── LEFT: Branding panel ───────────────────────────────────────────── */}
      <div className="hidden lg:flex w-1/2 flex-col justify-between p-16
                      bg-gradient-to-br from-purple-950/40 to-black
                      relative overflow-hidden">

        {/* Glow blobs */}
        <div className="absolute top-[-10%] left-[-10%] w-80 h-80
                        bg-purple-600/15 rounded-full blur-[100px] pointer-events-none" />
        <div className="absolute bottom-[10%] right-[-5%] w-64 h-64
                        bg-indigo-600/10 rounded-full blur-[80px] pointer-events-none" />

        {/* Logo */}
        <div className="flex items-center gap-3 relative z-10">
          <div className="w-10 h-10 rounded-xl flex items-center justify-center
                          bg-gradient-to-br from-purple-500 to-indigo-600
                          shadow-lg shadow-purple-500/30">
            {/* Inline graduation cap icon */}
            <svg viewBox="0 0 20 20" fill="none" className="w-5 h-5">
              <path d="M10 3 L18 7 L10 11 L2 7 Z" fill="white" fillOpacity="0.95"/>
              <path d="M6 9 L6 14 Q6 17 10 17 Q14 17 14 14 L14 9 L10 11 Z"
                fill="white" fillOpacity="0.65"/>
              <rect x="17" y="7" width="1.5" height="5" rx="0.75"
                fill="white" fillOpacity="0.6"/>
              <circle cx="17.75" cy="13" r="1.25" fill="white" fillOpacity="0.6"/>
            </svg>
          </div>
          <div>
            <span className="text-xl font-bold tracking-tight">Bursa</span>
          </div>
        </div>

        {/* Hero copy */}
        <div className="relative z-10">
          <h2 className="text-6xl font-bold leading-[1.1] mb-8">
            Manage school{' '}
            <br />
            <span className="bg-gradient-to-r from-purple-400 to-indigo-400
                             bg-clip-text text-transparent font-serif italic">
              finances
            </span>{' '}
            effortlessly.
          </h2>
          <div className="flex gap-4 items-start border-l-2 border-purple-500/40 pl-6">
            <p className="text-gray-400 text-base leading-relaxed">
              Secure, transparent, and decentralised payments for the next generation of students.
            </p>
          </div>
        </div>

        {/* Footer stamp */}
        <div className="text-xs text-gray-600 relative z-10 font-mono tracking-widest">
          [ 2026 // BURSA_PROTOCOL ]
        </div>
      </div>

      {/* ── RIGHT: Auth panel ──────────────────────────────────────────────── */}
      <div className="w-full lg:w-1/2 flex flex-col items-center justify-center
                      p-8 bg-[#0a0a10]">
        <div className="w-full max-w-md bg-[#111118] border border-white/5
                        rounded-3xl p-8 md:p-12 shadow-2xl shadow-black/60">

          {/* Heading */}
          <div className="mb-10 text-center">
            <h1 className="text-2xl font-bold mb-2">Connect to Bursa</h1>
            <p className="text-gray-500 text-sm">
              Choose your preferred way to sign in
            </p>
          </div>

          <div className="space-y-3">

            {/* ── Email / Social ─────────────────────────────────────────── */}
            <button
              onClick={() => handleLogin()}
              disabled={isLoading}
              className="w-full py-4 bg-purple-600 hover:bg-purple-500
                         text-white font-bold rounded-xl transition-all
                         flex items-center justify-center gap-3
                         shadow-lg shadow-purple-500/20 hover:shadow-purple-500/40
                         hover:scale-[1.02] active:scale-[0.98]
                         disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100"
            >
              {isLoading && !activeWallet ? (
                <svg className="w-5 h-5 animate-spin" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
              ) : (
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24"
                  stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round"
                    d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0
                       002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                </svg>
              )}
              <span className="text-sm">
                {isLoading && !activeWallet ? 'Connecting...' : 'Continue with Email or Social'}
              </span>
            </button>

            {/* ── Divider ────────────────────────────────────────────────── */}
            <div className="flex items-center gap-4 py-2">
              <div className="h-px bg-white/5 flex-grow" />
              <span className="text-[10px] text-gray-600 uppercase
                               font-bold tracking-widest whitespace-nowrap">
                or connect wallet
              </span>
              <div className="h-px bg-white/5 flex-grow" />
            </div>

            {/* ── Creative wallet reveal ─────────────────────────────────── */}
            {!walletsOpen ? (

              /* Closed state — animated lock button */
              <button
                onClick={() => setWalletsOpen(true)}
                disabled={isLoading}
                className="w-full group relative py-4 px-6
                           bg-white/3 border border-white/8
                           hover:bg-white/6 hover:border-purple-500/30
                           rounded-xl transition-all duration-300
                           flex items-center justify-between overflow-hidden
                           disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {/* Shimmer sweep on hover */}
                <span className="absolute inset-0 translate-x-[-100%]
                                 group-hover:translate-x-[100%] transition-transform
                                 duration-700 bg-gradient-to-r from-transparent
                                 via-purple-500/8 to-transparent" />

                <div className="flex items-center gap-3 relative z-10">
                  {/* Lock icon */}
                  <div className="w-9 h-9 rounded-lg bg-purple-500/15
                                  border border-purple-500/20
                                  flex items-center justify-center
                                  group-hover:bg-purple-500/25 transition-colors">
                    <svg className="w-4 h-4 text-purple-400" fill="none"
                      viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round"
                        d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0
                           00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm
                           10-10V7a4 4 0 00-8 0v4h8z" />
                    </svg>
                  </div>
                  <div className="text-left">
                    <p className="text-sm font-semibold text-white">
                      Connect a Wallet
                    </p>
                    <p className="text-xs text-gray-500">
                      MetaMask, Rainbow, Coinbase & more
                    </p>
                  </div>
                </div>

                {/* Arrow */}
                <svg className="w-4 h-4 text-gray-500
                                group-hover:text-purple-400
                                group-hover:translate-x-1
                                transition-all duration-200 relative z-10"
                  fill="none" viewBox="0 0 24 24"
                  stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round"
                    d="M9 5l7 7-7 7" />
                </svg>
              </button>

            ) : (

              /* Open state — wallet grid with stagger animation */
              <div className="space-y-2">

                {/* Close header */}
                <div className="flex items-center justify-between mb-3">
                  <p className="text-xs text-gray-500 font-medium uppercase tracking-widest">
                    Select wallet
                  </p>
                  <button
                    onClick={() => {
                      setWalletsOpen(false);
                      setActiveWallet(null);
                    }}
                    disabled={isLoading}
                    className="text-gray-600 hover:text-gray-400 transition-colors
                               disabled:opacity-30 disabled:cursor-not-allowed"
                  >
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24"
                      stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round"
                        d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {wallets.map((w, i) => (
                    <button
                      key={w.name}
                      onClick={() => handleLogin(w.name)}
                      disabled={isLoading}
                      style={{ animationDelay: `${i * 60}ms` }}
                      className={`animate-in fade-in slide-in-from-bottom-2
                                  flex flex-col items-center gap-2 p-3.5
                                  bg-white/3 border ${w.color}
                                  rounded-xl hover:bg-white/8
                                  hover:border-purple-500/30
                                  transition-all group
                                  disabled:opacity-40 disabled:cursor-not-allowed
                                  ${activeWallet === w.name ? 'ring-2 ring-purple-500/50 bg-purple-500/10' : ''}`}
                    >
                      <div className={`w-10 h-10 rounded-lg ${w.color}
                                       flex items-center justify-center text-xl
                                       group-hover:scale-110 transition-transform`}>
                        {activeWallet === w.name ? (
                          <svg className="w-5 h-5 animate-spin text-purple-400" fill="none" viewBox="0 0 24 24">
                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                          </svg>
                        ) : (
                          w.emoji
                        )}
                      </div>
                      <div className="text-center">
                        <span className="text-xs font-medium text-gray-300
                                         group-hover:text-white transition-colors block">
                          {w.name}
                        </span>
                        <span className="text-[10px] text-gray-600 group-hover:text-gray-500 transition-colors">
                          {w.desc}
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Terms */}
          <p className="text-center text-[11px] text-gray-600 mt-10 leading-relaxed">
            By accessing Bursa, you agree to our{' '}
            <span className="text-gray-400 underline cursor-pointer
                             hover:text-purple-400 transition-colors">
              Security Protocols
            </span>{' '}
            and{' '}
            <span className="text-gray-400 underline cursor-pointer
                             hover:text-purple-400 transition-colors">
              User Terms
            </span>.
          </p>
        </div>
      </div>
    </div>
  );
};

export default Login;