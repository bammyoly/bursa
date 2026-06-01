import React, { useState, useRef, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { usePrivy, useWallets } from '@privy-io/react-auth';

// ── Helpers ──────────────────────────────────────────────────────────────────

const truncate = (addr) => addr ? `${addr.slice(0, 6)}...${addr.slice(-4)}` : '';

const copyToClipboard = (text) => navigator.clipboard.writeText(text);

/** Read cached role from localStorage so Navbar stays in sync with Dashboard */
const getCachedRole = (authenticated) => {
  if (!authenticated) return null;
  try {
    const raw = localStorage.getItem('schoolpay_session');
    return raw ? JSON.parse(raw).role : null;
  } catch { return null; }
};

// ── Nav link sets ─────────────────────────────────────────────────────────────
const NAV = {
  public: [
    { label: 'Home',         to: '/'    },
    { label: 'How It Works', to: '/howitworks'    },
    { label: 'Docs',         to: '#'    },
  ],
  admin: [
    { label: 'Overview', to: '/dashboard'          },
    { label: 'Students', to: '/dashboard/students' },
    { label: 'Fees',     to: '/dashboard/fees'     },
    { label: 'Links',    to: '/dashboard/links'    },
    { label: 'Treasury', to: '/dashboard/treasury' },
  ],
  parent: [
    { label: 'My Fees', to: '/dashboard/fees'    },
    { label: 'History', to: '/dashboard/history' },
  ],
};

// ── Logo ──────────────────────────────────────────────────────────────────────
const BursaIcon = () => (
  <svg viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg"
    className="w-9 h-9 shrink-0">
    <rect width="36" height="36" rx="10" fill="url(#bursaGrad)" />
    <path d="M18 8 L28 13 L28 14.5 L18 19.5 L8 14.5 L8 13 Z"
      fill="white" fillOpacity="0.95" />
    <path d="M13 16.2 L13 23 Q13 26 18 27 Q23 26 23 23 L23 16.2 L18 19 Z"
      fill="white" fillOpacity="0.7" />
    <rect x="26" y="14" width="2" height="7" rx="1" fill="white" fillOpacity="0.6" />
    <circle cx="27" cy="22.5" r="1.5" fill="white" fillOpacity="0.6" />
    <defs>
      <linearGradient id="bursaGrad" x1="0" y1="0" x2="36" y2="36"
        gradientUnits="userSpaceOnUse">
        <stop offset="0%"   stopColor="#7C3AED" />
        <stop offset="100%" stopColor="#4F46E5" />
      </linearGradient>
    </defs>
  </svg>
);

// ── Main component ────────────────────────────────────────────────────────────
const Navbar = ({ onLogout }) => {
  const navigate                         = useNavigate();
  const location                         = useLocation();
  const { ready, authenticated, logout } = usePrivy();
  const { wallets }                      = useWallets();

  const [dropdownOpen, setDropdownOpen]     = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [copied, setCopied]              = useState(false);
  const [role, setRole]                  = useState(null);
  const dropdownRef                      = useRef(null);
  const navRef                           = useRef(null);

  // Sync role from localStorage whenever auth state or route changes
  useEffect(() => {
    setRole(getCachedRole(authenticated));
  }, [authenticated, location.pathname]);

  // Close wallet dropdown and mobile menu on outside click
  useEffect(() => {
    const handler = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setDropdownOpen(false);
      }
      if (navRef.current && !navRef.current.contains(e.target)) {
        setMobileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  // Close mobile menu when changing paths
  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  const activeWallet = wallets[0];
  const address      = activeWallet?.address ?? '';
  const isEmbedded   = activeWallet?.walletClientType === 'privy';

  const handleCopy = () => {
    copyToClipboard(address);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const handleLogout = async () => {
    setDropdownOpen(false);
    setMobileMenuOpen(false);
    localStorage.removeItem('schoolpay_session');
    if (onLogout) { await onLogout(); }
    else          { await logout(); navigate('/'); }
  };

  // Pick the right link set
  const links = !authenticated
    ? NAV.public
    : role === 'admin'  ? NAV.admin
    : role === 'parent' ? NAV.parent
    : [];

  const isActive = (to) => {
    const currentPath = location.pathname.replace(/\/$/, '') || '/';
    
    // Prevent every item highlighting when on the homepage
    if (to === '/') return currentPath === '/';

    // Strict match for base dashboard so sub-routes don't highlight the overview
    if (to === '/dashboard') return currentPath === '/dashboard';
    
    // If a parent lands directly on /dashboard, highlight 'My Fees' by default
    if (to === '/dashboard/fees' && role === 'parent' && currentPath === '/dashboard') {
      return true;
    }

    return currentPath.startsWith(to);
  };

  return (
    <nav ref={navRef} className="fixed top-0 left-0 right-0 z-50 px-4 md:px-6 py-3
                  bg-black/20 backdrop-blur-xl border-b border-white/5">
      <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">

        {/* ── Logo ─────────────────────────────────────────────────────── */}
        <Link to="/" className="flex items-center gap-2.5 shrink-0">
          <BursaIcon />
          <div className="leading-none">
            <p className="text-white font-bold text-lg tracking-tight">Bursa</p>
          </div>
        </Link>

        {/* ── Centre pill nav (Desktop Only) ───────────────────────────── */}
        {links.length > 0 && (
          <div className="hidden md:flex flex-1 justify-center">
            <div className="flex items-center gap-1 px-2 py-1.5
                            bg-white/5 border border-white/10 rounded-full">
              {links.map((link) => (
                <Link
                  key={link.to}
                  to={link.to}
                  className={`px-4 py-1.5 rounded-full text-sm font-medium
                              transition-all duration-200
                              ${isActive(link.to)
                                ? 'bg-white/15 text-white shadow-sm'
                                : 'text-gray-400 hover:text-white hover:bg-white/8'
                              }`}
                >
                  {link.label}
                </Link>
              ))}
            </div>
          </div>
        )}

        {/* ── Right side Action Bar ───────────────────────────────────────── */}
        <div className="flex items-center gap-2 shrink-0">
          
          {/* Desktop Auth Controls */}
          <div className="hidden md:flex items-center gap-2">
            {!ready ? null : !authenticated ? (
              <>
                <button
                  onClick={() => navigate('/login')}
                  className="px-4 py-2 text-sm font-bold text-white
                             bg-purple-600 hover:bg-purple-500
                             rounded-full transition-all duration-200
                             shadow-lg shadow-purple-500/25 hover:shadow-purple-500/40
                             hover:scale-105 active:scale-95"
                >
                  Get Started →
                </button>
              </>
            ) : (
              <div className="relative" ref={dropdownRef}>
                <button
                  onClick={() => setDropdownOpen((o) => !o)}
                  className="flex items-center gap-2 px-3 py-2
                             bg-white/5 hover:bg-white/10
                             border border-white/10 rounded-full
                             transition-all duration-200"
                >
                  <span className={`w-2 h-2 rounded-full shrink-0
                    ${isEmbedded ? 'bg-purple-400' : 'bg-emerald-400'}`} />
                  <span className="text-sm text-white font-mono">
                    {address ? truncate(address) : 'Connected'}
                  </span>
                  {role && (
                    <span className={`text-xs px-2 py-0.5 rounded-full font-medium
                      ${role === 'admin'
                        ? 'bg-purple-500/20 text-purple-300'
                        : 'bg-cyan-500/20 text-cyan-300'}`}>
                      {role}
                    </span>
                  )}
                  <svg
                    className={`w-3.5 h-3.5 text-gray-400 transition-transform duration-200
                                ${dropdownOpen ? 'rotate-180' : ''}`}
                    fill="none" viewBox="0 0 24 24"
                    stroke="currentColor" strokeWidth={2.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                  </svg>
                </button>

                {/* Desktop Dropdown */}
                {dropdownOpen && (
                  <div className="absolute right-0 mt-2 w-56
                                  bg-[#0f0f14] border border-white/10
                                  rounded-2xl shadow-2xl shadow-black/60
                                  overflow-hidden">
                    <div className="px-4 py-3 border-b border-white/5">
                      <p className="text-xs text-gray-500 mb-0.5">
                        {isEmbedded ? 'Embedded wallet' : 'External wallet'}
                      </p>
                      <p className="text-sm text-white font-mono truncate">{address}</p>
                    </div>

                    <button onClick={handleCopy}
                      className="w-full flex items-center gap-3 px-4 py-2.5 text-sm
                                 text-gray-300 hover:bg-white/5 hover:text-white
                                 transition-colors">
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24"
                        stroke="currentColor" strokeWidth={1.8}>
                        <path strokeLinecap="round" strokeLinejoin="round"
                          d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2
                             m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8
                             a2 2 0 002 2z" />
                      </svg>
                      {copied ? 'Copied!' : 'Copy address'}
                    </button>

                    <button
                      onClick={() => { setDropdownOpen(false); navigate('/dashboard'); }}
                      className="w-full flex items-center gap-3 px-4 py-2.5 text-sm
                                 text-gray-300 hover:bg-white/5 hover:text-white
                                 transition-colors">
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24"
                        stroke="currentColor" strokeWidth={1.8}>
                        <path strokeLinecap="round" strokeLinejoin="round"
                          d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3
                             m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0
                             001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
                      </svg>
                      Dashboard
                    </button>

                    <div className="border-t border-white/5" />

                    <button onClick={handleLogout}
                      className="w-full flex items-center gap-3 px-4 py-2.5 text-sm
                                 text-red-400 hover:bg-red-500/10 hover:text-red-300
                                 transition-colors">
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24"
                        stroke="currentColor" strokeWidth={1.8}>
                        <path strokeLinecap="round" strokeLinejoin="round"
                          d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3
                             3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                      </svg>
                      Logout
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* ── Mobile Menu Toggle Button ───────────────────────────────── */}
          <button
            onClick={() => setMobileMenuOpen((o) => !o)}
            className="p-2 md:hidden text-gray-400 hover:text-white transition-colors"
            aria-label="Toggle Menu"
          >
            {mobileMenuOpen ? (
              <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            ) : (
              <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            )}
          </button>

        </div>
      </div>

      {/* ── Mobile Dropdown Drawer ─────────────────────────────────────── */}
      {mobileMenuOpen && (
        <div className="md:hidden absolute top-full left-0 right-0 mt-px 
                        bg-[#0f0f14]/95 backdrop-blur-2xl border-b border-white/10
                        px-4 py-4 flex flex-col gap-4 shadow-2xl">
          
          {/* Navigation Links inside Mobile Drawer */}
          {links.length > 0 && (
            <div className="flex flex-col gap-1">
              <p className="px-3 text-[10px] font-bold uppercase tracking-wider text-gray-500 mb-1">
                Navigation
              </p>
              {links.map((link) => (
                <Link
                  key={link.to}
                  to={link.to}
                  className={`px-3 py-2 rounded-xl text-base font-medium transition-all
                              ${isActive(link.to)
                                ? 'bg-white/10 text-white font-semibold'
                                : 'text-gray-400 hover:text-white hover:bg-white/5'
                              }`}
                >
                  {link.label}
                </Link>
              ))}
            </div>
          )}

          {/* Authenticated / Non-Authenticated Mobile Context actions */}
          {ready && (
            <div className="pt-2 border-t border-white/5 flex flex-col gap-2">
              {!authenticated ? (
                <>
                  <button
                    onClick={() => navigate('/login')}
                    className="w-full px-4 py-2.5 text-center text-sm font-bold text-white
                               bg-purple-600 rounded-xl hover:bg-purple-500 
                               transition-all duration-200
                               shadow-lg shadow-purple-500/25 hover:shadow-purple-500/40"
                  >
                    Get Started →
                  </button>
                </>
              ) : (
                <div className="bg-white/5 border border-white/10 rounded-2xl p-3 flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className={`w-2 h-2 rounded-full ${isEmbedded ? 'bg-purple-400' : 'bg-emerald-400'}`} />
                      <span className="text-sm font-mono text-white truncate max-w-[140px]">
                        {truncate(address)}
                      </span>
                      {role && (
                        <span className={`text-[10px] px-2 py-0.5 rounded-full font-semibold uppercase tracking-wider
                          ${role === 'admin' ? 'bg-purple-500/20 text-purple-300' : 'bg-cyan-500/20 text-cyan-300'}`}>
                          {role}
                        </span>
                      )}
                    </div>
                    
                    <button 
                      onClick={handleCopy} 
                      className="text-xs text-purple-400 font-medium active:text-purple-300 px-2 py-1 bg-white/5 rounded-md"
                    >
                      {copied ? 'Copied!' : 'Copy'}
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <button
                      onClick={() => navigate('/dashboard')}
                      className="flex items-center justify-center gap-2 p-2.5 rounded-xl bg-white/5 text-sm text-gray-300 active:bg-white/10"
                    >
                      Dashboard
                    </button>
                    <button
                      onClick={handleLogout}
                      className="flex items-center justify-center gap-2 p-2.5 rounded-xl bg-red-500/10 text-sm text-red-400 active:bg-red-500/20"
                    >
                      Logout
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </nav>
  );
};

export default Navbar;