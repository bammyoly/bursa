import React, { useEffect, useState, useRef } from 'react';
import { useNavigate }      from 'react-router-dom';
import { usePrivy }         from '@privy-io/react-auth';

// ── Looping Text Scramble Effect ─────────────────────────────────────────────
const ScrambleText = ({ text }) => {
  const [display, setDisplay] = useState(text);
  const chars = '!<>-_\\/[]{}—=+*^?#_';

  useEffect(() => {
    let isMounted = true;
    let interval;
    let timeout;

    const triggerScramble = () => {
      let iteration = 0;
      clearInterval(interval);
      interval = setInterval(() => {
        if (!isMounted) return;
        setDisplay(() =>
          text.split('').map((letter, index) => {
            if (text[index] === ' ') return ' ';
            if (index < iteration)   return text[index];
            return chars[Math.floor(Math.random() * chars.length)];
          }).join('')
        );
        if (iteration >= text.length) {
          clearInterval(interval);
          timeout = setTimeout(() => { if (isMounted) triggerScramble(); }, 4000);
        }
        iteration += 1 / 2;
      }, 30);
    };

    triggerScramble();
    return () => { isMounted = false; clearInterval(interval); clearTimeout(timeout); };
  }, [text]);

  return <span>{display}</span>;
};

// ── Intersection Observer Fade-in ────────────────────────────────────────────
const useIntersectionReveal = () => {
  const ref = useRef(null);
  const [isVisible, setIsVisible] = useState(false);
  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => { if (entry.isIntersecting) { setIsVisible(true); observer.unobserve(entry.target); } },
      { threshold: 0.1 }
    );
    if (ref.current) observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  return [ref, isVisible];
};

const RevealBlock = ({ children }) => {
  const [ref, isVisible] = useIntersectionReveal();
  return (
    <div ref={ref}
      className={`transition-all duration-1000 transform ${
        isVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-8'
      }`}>
      {children}
    </div>
  );
};

// ── Main ─────────────────────────────────────────────────────────────────────
const Home = () => {
  const navigate = useNavigate();
  const { ready, authenticated } = usePrivy();
  const [mousePos, setMousePos] = useState({ x: 0, y: 0 });

  useEffect(() => {
    if (ready && authenticated) navigate('/dashboard');
  }, [ready, authenticated, navigate]);

  useEffect(() => {
    const handle = (e) => setMousePos({ x: e.clientX, y: e.clientY });
    window.addEventListener('mousemove', handle);
    return () => window.removeEventListener('mousemove', handle);
  }, []);

  return (
    <div className="min-h-screen bg-[#080810] selection:bg-purple-500/30 text-white relative overflow-x-hidden">

      {/* ── Reactive background ───────────────────────────────────────────── */}
      <div className="fixed inset-0 z-0 pointer-events-none overflow-hidden bg-[#080810]">
        <div className="absolute inset-0 opacity-60 transition-opacity duration-300"
          style={{ background: `radial-gradient(800px circle at ${mousePos.x}px ${mousePos.y}px, rgba(147,51,234,0.12), transparent 40%)` }}
        />
        <div className="absolute top-1/4 left-1/4 w-[600px] h-[600px] bg-purple-600/10 rounded-full blur-[100px] transition-transform duration-700 ease-out"
          style={{ transform: `translate(${mousePos.x * -0.02}px, ${mousePos.y * -0.02}px)` }}
        />
        <div className="absolute bottom-1/4 right-1/4 w-[500px] h-[500px] bg-indigo-600/10 rounded-full blur-[100px] transition-transform duration-700 ease-out"
          style={{ transform: `translate(${mousePos.x * 0.03}px, ${mousePos.y * 0.03}px)` }}
        />
        <div className="absolute inset-0 opacity-40"
          style={{
            backgroundImage: `linear-gradient(rgba(255,255,255,0.03) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.03) 1px, transparent 1px)`,
            backgroundSize: '48px 48px',
            backgroundPosition: `${mousePos.x * -0.02}px ${mousePos.y * -0.02}px`,
            transition: 'background-position 0.1s ease-out',
          }}
        />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,transparent_0%,#080810_100%)]" />
      </div>

      {/* ── Page content ──────────────────────────────────────────────────── */}
      <div className="relative z-10 flex flex-col items-center">

        {/* ── Hero ──────────────────────────────────────────────────────────── */}
        <section className="min-h-screen flex flex-col items-center justify-center px-6 pt-20 text-center max-w-4xl mx-auto w-full">

          <span className="inline-flex items-center gap-2 px-4 py-1.5 mb-8
                           text-xs font-medium tracking-widest uppercase
                           text-purple-300 bg-purple-500/10 backdrop-blur-sm
                           rounded-full border border-purple-500/20
                           shadow-[0_0_15px_rgba(168,85,247,0.15)]">
            <span className="w-1.5 h-1.5 rounded-full bg-purple-400 animate-pulse" />
            POWERED BY FHENIX COFHE ON ARBITRUM
          </span>

          <h1 className="text-5xl md:text-7xl font-extrabold tracking-tight mb-6 leading-tight">
            School Payments,{' '}
            <br className="md:hidden" />
            <span className="bg-gradient-to-r from-purple-400 via-violet-400 to-indigo-400
                             bg-clip-text text-transparent inline-block min-w-[300px] font-mono">
              <ScrambleText text="Fully Private" />
            </span>
          </h1>

          <p className="text-lg md:text-xl text-gray-400 mb-10 leading-relaxed max-w-2xl">
            Bursa is a confidential payment protocol for institutions. Fee amounts are
            FHE-encrypted on-chain — only the registered payer and admininstrator
            can see the numbers. Everyone else sees nothing but a transaction.
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-4 w-full sm:w-auto">
            <button
              onClick={() => navigate('/login')}
              className="w-full sm:w-auto px-8 py-3.5 bg-purple-600 hover:bg-purple-500
                         text-white font-bold rounded-full transition-all duration-200
                         hover:scale-105 active:scale-95
                         shadow-[0_0_30px_rgba(147,51,234,0.3)]
                         hover:shadow-[0_0_40px_rgba(147,51,234,0.5)]">
              Enter App →
            </button>
            <button
              className="w-full sm:w-auto px-8 py-3.5 bg-transparent border border-white/15
                         hover:border-white/30 hover:bg-white/5 text-white font-semibold
                         rounded-full transition-all duration-200 backdrop-blur-sm">
              How It Works
            </button>
          </div>

          <div className="mt-16 flex items-center justify-center gap-8 flex-wrap opacity-60">
            {[
              { icon: '🔒', label: 'FHE Encrypted Fees' },
              { icon: '💵', label: 'USDC Payments'      },
              { icon: '🛡',  label: 'Non-custodial'     },
            ].map((item) => (
              <div key={item.label} className="flex items-center gap-2 text-sm font-medium tracking-wide">
                <span>{item.icon}</span><span>{item.label}</span>
              </div>
            ))}
          </div>
        </section>

        {/* ── What makes Bursa different ─────────────────────────────────── */}
        <section className="py-24 px-6 w-full max-w-6xl mx-auto border-t border-white/5">
          <RevealBlock>
            <div className="text-center mb-16">
              <h2 className="text-3xl md:text-4xl font-bold mb-4">
                Every Amount, Encrypted By Default
              </h2>
              <p className="text-gray-400 max-w-2xl mx-auto">
                Traditional school payment platforms store fee amounts in plaintext — visible
                to anyone who inspects the database or the blockchain. Bursa flips this:
                amounts are encrypted before they ever leave the browser.
              </p>
            </div>
          </RevealBlock>

          <div className="grid md:grid-cols-3 gap-6">
            {[
              {
                icon: '👁️‍🗨️',
                title: 'Encrypted Fee Amounts',
                desc: 'Fee values are FHE-encrypted using the CoFHE coprocessor before being stored on-chain. Block explorers and third parties see zero-knowledge transaction records — not the amounts inside.',
              },
              {
                icon: '🔐',
                title: 'Permissioned Decryption',
                desc: 'Each encrypted value carries an on-chain ACL. Only the school admin and the registered parent wallet hold decryption rights. Amounts are revealed locally on your device — never in transit.',
              },
              {
                icon: '⚡',
                title: 'USDC on Arbitrum',
                desc: 'Parents pay in Circle USDC. Funds are wrapped into confidential cUSDC inside the school treasury and withdrawn by the admin as plain USDC to their bank wallet — settlement in seconds.',
              },
            ].map((f, i) => (
              <RevealBlock key={i}>
                <div className="h-full bg-white/5 backdrop-blur-md border border-white/10
                                rounded-3xl p-8 hover:bg-white/10 hover:border-white/20
                                transition-all duration-300 group">
                  <div className="w-12 h-12 bg-purple-500/15 group-hover:bg-purple-500/25
                                  rounded-2xl flex items-center justify-center
                                  text-purple-400 mb-6 transition-colors text-2xl">
                    {f.icon}
                  </div>
                  <h3 className="text-xl font-semibold mb-3">{f.title}</h3>
                  <p className="text-gray-400 text-sm leading-relaxed">{f.desc}</p>
                </div>
              </RevealBlock>
            ))}
          </div>
        </section>

        {/* ── How a payment flows ────────────────────────────────────────── */}
        <section className="py-24 px-6 w-full max-w-6xl mx-auto border-t border-white/5">
          <RevealBlock>
            <div className="text-center mb-16">
              <span className="text-purple-400 uppercase font-mono text-xs tracking-widest">
                The Payment Pipeline
              </span>
              <h2 className="text-3xl md:text-4xl font-bold mt-2 mb-4">
                From Fee Creation To Treasury — All Encrypted
              </h2>
              <p className="text-gray-400 max-w-2xl mx-auto">
                Every step keeps the financial data confidential. Here is what happens
                when a school schedules a fee and a parent pays it.
              </p>
            </div>
          </RevealBlock>

          <div className="grid md:grid-cols-4 gap-8">
            {[
              {
                step: '01',
                title: 'Admin schedules fee',
                body: 'The school admin enters the fee amount. Bursa FHE-encrypts it client-side using the CoFHE SDK before it ever touches the contract — the amount is sealed on-chain.',
              },
              {
                step: '02',
                title: 'Parent sees their fee',
                body: 'The parent logs in with their email or wallet. Bursa decrypts their fee amount locally using their wallet key. Only they can read the number.',
              },
              {
                step: '03',
                title: 'USDC payment processed',
                body: 'Parent approves Circle USDC. The contract wraps it into confidential cUSDC and deposits it into the school treasury. The paid amount updates — still encrypted.',
              },
              {
                step: '04',
                title: 'Admin withdraws',
                body: 'The admin decrypts the treasury balance on their device to verify, then withdraws plain USDC to the school bank wallet in a single on-chain transaction.',
              },
            ].map((item, idx) => (
              <RevealBlock key={idx}>
                <div className="relative bg-gradient-to-b from-white/5 to-transparent
                                border border-white/5 rounded-2xl p-6 h-full
                                flex flex-col justify-between">
                  <div>
                    <div className="text-4xl font-black text-purple-500/20 font-mono mb-4">
                      {item.step}
                    </div>
                    <h4 className="text-lg font-bold mb-2 text-white">{item.title}</h4>
                    <p className="text-gray-400 text-xs leading-relaxed">{item.body}</p>
                  </div>
                </div>
              </RevealBlock>
            ))}
          </div>
        </section>

        {/* ── Two roles, one protocol ────────────────────────────────────── */}
        <section className="py-24 px-6 w-full max-w-6xl mx-auto border-t border-white/5">
          <RevealBlock>
            <div className="text-center mb-16">
              <span className="text-purple-400 uppercase font-mono text-xs tracking-widest">
                Role-Based Access
              </span>
              <h2 className="text-3xl md:text-4xl font-bold mt-2 mb-4">
                One Protocol. Two Dashboards.
              </h2>
              <p className="text-gray-400 max-w-2xl mx-auto">
                Bursa detects your role on-chain after login and routes you to the
                experience built for you — no configuration, no extra steps.
              </p>
            </div>
          </RevealBlock>

          <div className="grid md:grid-cols-2 gap-8">

            {/* Admin */}
            <RevealBlock>
              <div className="bg-white/5 border border-white/10 rounded-3xl p-8
                              hover:bg-white/8 transition-all h-full flex flex-col justify-between">
                <div>
                  <div className="flex items-center gap-3 mb-6">
                    <span className="px-3 py-1 bg-purple-500/10 text-purple-300
                                     border border-purple-500/20 rounded-md text-xs font-mono">
                      ROLE: ADMIN
                    </span>
                  </div>
                  <h3 className="text-2xl font-bold mb-4">School Administration</h3>
                  <p className="text-gray-400 text-sm leading-relaxed mb-6">
                    Deploy your school contract, register students with their parent wallets,
                    schedule encrypted fees per student, generate payment links to share with
                    parents, and track payment status — all from one dashboard. Withdraw
                    collected USDC to your school wallet at any time.
                  </p>
                  <ul className="space-y-2 text-sm text-gray-300">
                    <li className="flex items-center gap-2">
                      <span className="text-purple-400">✔</span>
                      Institution registry — name, code, payee wallet
                    </li>
                    <li className="flex items-center gap-2">
                      <span className="text-purple-400">✔</span>
                      FHE-encrypted fee scheduling per student
                    </li>
                    <li className="flex items-center gap-2">
                      <span className="text-purple-400">✔</span>
                      Auto-generated payment links on fee creation
                    </li>
                    <li className="flex items-center gap-2">
                      <span className="text-purple-400">✔</span>
                      Encrypted treasury with one-click USDC withdrawal
                    </li>
                  </ul>
                </div>
              </div>
            </RevealBlock>

            {/* Parent */}
            <RevealBlock>
              <div className="bg-white/5 border border-white/10 rounded-3xl p-8
                              hover:bg-white/8 transition-all h-full flex flex-col justify-between">
                <div>
                  <div className="flex items-center gap-3 mb-6">
                    <span className="px-3 py-1 bg-cyan-500/10 text-cyan-300
                                     border border-cyan-500/20 rounded-md text-xs font-mono">
                      ROLE: PAYEE
                    </span>
                  </div>
                  <h3 className="text-2xl font-bold mb-4">Payee Payment Portal</h3>
                  <p className="text-gray-400 text-sm leading-relaxed mb-6">
                    Sign in with just your email — no crypto knowledge required. Bursa creates
                    a secure embedded wallet for you automatically. See all fees scheduled for
                    your child, decrypt the amounts with your wallet key, and pay in USDC with
                    one tap. Partial payments and payment history are fully supported.
                  </p>
                  <ul className="space-y-2 text-sm text-gray-300">
                    <li className="flex items-center gap-2">
                      <span className="text-cyan-400">✔</span>
                      Email or Metamask Login
                    </li>
                    <li className="flex items-center gap-2">
                      <span className="text-cyan-400">✔</span>
                      Decrypt and view your exact fee amounts
                    </li>
                    <li className="flex items-center gap-2">
                      <span className="text-cyan-400">✔</span>
                      Make instant payment via link without accessing the dashboard
                    </li>
                    <li className="flex items-center gap-2">
                      <span className="text-cyan-400">✔</span>
                      Full payment history verified on-chain
                    </li>
                  </ul>
                </div>
              </div>
            </RevealBlock>
          </div>
        </section>

        {/* ── Bottom CTA ────────────────────────────────────────────────── */}
        <section className="py-32 px-6 w-full text-center border-t border-white/5 max-w-4xl mx-auto">
          <RevealBlock>
            <h2 className="text-4xl font-bold mb-6">
              Ready to run a confidential Institution treasury?
            </h2>
            <p className="text-gray-400 mb-10 max-w-md mx-auto">
              Deploy your institution contract on Arbitrum in minutes.
              No custody. No plaintext amounts. No compromise.
            </p>
            <button
              onClick={() => navigate('/login')}
              className="px-10 py-4 bg-white text-black hover:bg-gray-200 font-bold
                         rounded-full transition-transform duration-200
                         hover:scale-105 active:scale-95 shadow-2xl shadow-white/10">
              Launch Bursa
            </button>
          </RevealBlock>
        </section>

      </div>
    </div>
  );
};

export default Home;