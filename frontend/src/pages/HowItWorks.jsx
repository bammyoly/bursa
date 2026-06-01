import React, { useEffect, useState, useRef } from 'react';
import { useNavigate, Link } from 'react-router-dom';

// ── Shared animation primitives (same as Home) ───────────────────────────────
const ScrambleText = ({ text }) => {
  const [display, setDisplay] = useState(text);
  const chars = '!<>-_\\/[]{}—=+*^?#_';
  useEffect(() => {
    let isMounted = true, interval, timeout;
    const run = () => {
      let iteration = 0;
      clearInterval(interval);
      interval = setInterval(() => {
        if (!isMounted) return;
        setDisplay(() => text.split('').map((_, i) => {
          if (text[i] === ' ') return ' ';
          if (i < iteration)  return text[i];
          return chars[Math.floor(Math.random() * chars.length)];
        }).join(''));
        if (iteration >= text.length) {
          clearInterval(interval);
          timeout = setTimeout(() => { if (isMounted) run(); }, 4000);
        }
        iteration += 1 / 2;
      }, 30);
    };
    run();
    return () => { isMounted = false; clearInterval(interval); clearTimeout(timeout); };
  }, [text]);
  return <span>{display}</span>;
};

const useReveal = () => {
  const ref = useRef(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const obs = new IntersectionObserver(
      ([e]) => { if (e.isIntersecting) { setVisible(true); obs.unobserve(e.target); } },
      { threshold: 0.08 }
    );
    if (ref.current) obs.observe(ref.current);
    return () => obs.disconnect();
  }, []);
  return [ref, visible];
};

const Reveal = ({ children, delay = 0 }) => {
  const [ref, visible] = useReveal();
  return (
    <div ref={ref} style={{ transitionDelay: `${delay}ms` }}
      className={`transition-all duration-1000 transform ${
        visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-8'}`}>
      {children}
    </div>
  );
};

// ── Step card ─────────────────────────────────────────────────────────────────
const Step = ({ n, title, body, sub, accent, delay }) => (
  <Reveal delay={delay}>
    <div className={`relative bg-gradient-to-b from-white/5 to-transparent
                     border ${accent ?? 'border-white/8'} rounded-2xl p-6 h-full`}>
      <div className="text-5xl font-black font-mono text-purple-500/15 mb-4">{n}</div>
      <h4 className="text-base font-bold text-white mb-2">{title}</h4>
      <p className="text-gray-400 text-xs leading-relaxed mb-3">{body}</p>
      {sub && (
        <div className="bg-white/5 border border-white/8 rounded-lg px-3 py-2">
          <p className="text-gray-500 text-xs font-mono leading-relaxed">{sub}</p>
        </div>
      )}
    </div>
  </Reveal>
);

// ── Pill label ─────────────────────────────────────────────────────────────────
const Pill = ({ text, colour }) => (
  <span className={`px-3 py-1 rounded-md text-xs font-mono border ${colour}`}>{text}</span>
);

// ── Main page ─────────────────────────────────────────────────────────────────
const HowItWorks = () => {
  const navigate = useNavigate();
  const [mouse, setMouse] = useState({ x: 0, y: 0 });
  useEffect(() => {
    const h = e => setMouse({ x: e.clientX, y: e.clientY });
    window.addEventListener('mousemove', h);
    return () => window.removeEventListener('mousemove', h);
  }, []);

  return (
    <div className="min-h-screen bg-[#080810] text-white selection:bg-purple-500/30 overflow-x-hidden">

      {/* Reactive background — identical to Home */}
      <div className="fixed inset-0 z-0 pointer-events-none overflow-hidden bg-[#080810]">
        <div className="absolute inset-0 opacity-60"
          style={{ background: `radial-gradient(800px circle at ${mouse.x}px ${mouse.y}px, rgba(147,51,234,0.10), transparent 40%)` }}
        />
        <div className="absolute top-1/4 left-1/4 w-[600px] h-[600px] bg-purple-600/8
                        rounded-full blur-[100px] transition-transform duration-700"
          style={{ transform: `translate(${mouse.x*-0.02}px,${mouse.y*-0.02}px)` }}
        />
        <div className="absolute bottom-1/4 right-1/4 w-[500px] h-[500px] bg-indigo-600/8
                        rounded-full blur-[100px] transition-transform duration-700"
          style={{ transform: `translate(${mouse.x*0.03}px,${mouse.y*0.03}px)` }}
        />
        <div className="absolute inset-0 opacity-30"
          style={{
            backgroundImage: 'linear-gradient(rgba(255,255,255,0.025) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,0.025) 1px,transparent 1px)',
            backgroundSize: '48px 48px',
          }}
        />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,transparent_0%,#080810_100%)]"/>
      </div>

      <div className="relative z-10 flex flex-col items-center">

        {/* ── Hero ─────────────────────────────────────────────────────── */}
        <section className="min-h-[60vh] flex flex-col items-center justify-center
                            px-6 pt-24 pb-12 text-center max-w-4xl mx-auto w-full">
          <Reveal>
            <span className="inline-flex items-center gap-2 px-4 py-1.5 mb-8
                             text-xs font-medium tracking-widest uppercase
                             text-purple-300 bg-purple-500/10 backdrop-blur-sm
                             rounded-full border border-purple-500/20
                             shadow-[0_0_15px_rgba(168,85,247,0.15)]">
              <span className="w-1.5 h-1.5 rounded-full bg-purple-400 animate-pulse"/>
              Documentation · Bursa Protocol
            </span>
          </Reveal>

          <Reveal delay={100}>
            <h1 className="text-5xl md:text-7xl font-extrabold tracking-tight mb-6 leading-tight">
              How{' '}
              <span className="bg-gradient-to-r from-purple-400 via-violet-400 to-indigo-400
                               bg-clip-text text-transparent font-mono">
                <ScrambleText text="Bursa Works" />
              </span>
            </h1>
          </Reveal>

          <Reveal delay={200}>
            <p className="text-lg md:text-xl text-gray-400 mb-10 max-w-2xl leading-relaxed">
              Bursa is a confidential payment protocol. This page explains
              how FHE encryption works in practice — from fee creation to
              settlement — and what each user role can see and do.
            </p>
          </Reveal>

          <Reveal delay={300}>
            <div className="flex flex-wrap items-center justify-center gap-3">
              {[
                { label: 'CoFHE Coprocessor',   colour: 'bg-purple-500/10 text-purple-300 border-purple-500/20' },
                { label: 'Arbitrum Sepolia',     colour: 'bg-indigo-500/10 text-indigo-300 border-indigo-500/20' },
                { label: 'Circle USDC',          colour: 'bg-emerald-500/10 text-emerald-300 border-emerald-500/20' },
                { label: 'Privy Auth',           colour: 'bg-cyan-500/10 text-cyan-300 border-cyan-500/20' },
              ].map(p => <Pill key={p.label} text={p.label} colour={p.colour} />)}
            </div>
          </Reveal>
        </section>

        {/* ── The Problem ──────────────────────────────────────────────── */}
        <section className="py-20 px-6 w-full max-w-6xl mx-auto border-t border-white/5">
          <Reveal>
            <div className="text-center mb-14">
              <span className="text-purple-400 uppercase font-mono text-xs tracking-widest">
                The Problem
              </span>
              <h2 className="text-3xl md:text-4xl font-bold mt-2 mb-4">
                School payments leak financial data
              </h2>
              <p className="text-gray-400 max-w-2xl mx-auto text-sm leading-relaxed">
                Every existing school payment platform stores fee amounts in a database.
                Those databases get breached, audited, sold, or simply left readable.
                On public blockchains, it's even worse — anyone can inspect every transaction.
              </p>
            </div>
          </Reveal>

          <div className="grid md:grid-cols-3 gap-5">
            {[
              {
                icon: '📂',
                title: 'Plaintext databases',
                body: 'Traditional platforms store tuition amounts, payment histories, and student financial records in plaintext. A single breach exposes every family\'s financial situation.',
              },
              {
                icon: '🔍',
                title: 'Public ledger exposure',
                body: 'Naive blockchain implementations make every transaction amount publicly readable. A parent\'s payment history becomes visible to employers, competitors, or creditors.',
              },
              {
                icon: '🏛',
                title: 'Regulatory blind spots',
                body: 'Schools operating across jurisdictions face conflicting data privacy rules. Storing less information by default — using encryption — is a stronger compliance posture.',
              },
            ].map((c, i) => (
              <Reveal key={i} delay={i * 80}>
                <div className="bg-white/3 border border-white/8 rounded-2xl p-6
                                hover:bg-white/5 transition-all group h-full">
                  <div className="text-2xl mb-4">{c.icon}</div>
                  <h3 className="text-base font-semibold text-white mb-2">{c.title}</h3>
                  <p className="text-gray-400 text-xs leading-relaxed">{c.body}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </section>

        {/* ── FHE Explained ────────────────────────────────────────────── */}
        <section className="py-20 px-6 w-full max-w-6xl mx-auto border-t border-white/5">
          <Reveal>
            <div className="text-center mb-14">
              <span className="text-purple-400 uppercase font-mono text-xs tracking-widest">
                The Solution
              </span>
              <h2 className="text-3xl md:text-4xl font-bold mt-2 mb-4">
                Fully Homomorphic Encryption — simply explained
              </h2>
            </div>
          </Reveal>

          <div className="grid md:grid-cols-2 gap-8 items-start">
            <Reveal>
              <div className="space-y-4 text-gray-400 text-sm leading-relaxed">
                <p>
                  <span className="text-white font-semibold">FHE</span> is a type of encryption
                  that lets a computer perform calculations on encrypted data
                  <span className="text-white"> without ever decrypting it.</span>
                </p>
                <p>
                  In Bursa, when a school admin schedules a fee of, say, $500 USDC, that number
                  is encrypted into a ciphertext on the admin's browser before it's sent
                  to the smart contract. The blockchain stores the encrypted form.
                </p>
                <p>
                  The <span className="text-purple-300 font-semibold">CoFHE coprocessor</span> —
                  a trusted off-chain processor by Fhenix — handles the arithmetic on
                  ciphertexts. When a parent pays, the contract adds the payment amount to
                  the encrypted balance — without either value ever being decrypted on-chain.
                </p>
                <p>
                  Decryption happens only when an <span className="text-white font-semibold">
                  authorised wallet</span> explicitly requests it on their own device.
                  The on-chain ACL (Access Control List) governs who that is.
                </p>
              </div>
            </Reveal>

            <Reveal delay={100}>
              <div className="bg-white/3 border border-purple-500/20 rounded-2xl p-6 font-mono text-xs">
                <p className="text-purple-400 mb-4 text-[10px] uppercase tracking-widest">
                  Simplified FHE flow
                </p>
                {[
                  { label: 'Admin input',   value: '$500.00 USDC',                            colour: 'text-white'    },
                  { label: 'After encrypt', value: 'Enc(500_000_000)',                         colour: 'text-purple-300' },
                  { label: 'On-chain',      value: '0x7a3f... (ciphertext stored)',            colour: 'text-gray-500' },
                  { label: 'Parent pays',   value: 'Enc(balance) += Enc(amount) ← no decrypt',colour: 'text-indigo-300' },
                  { label: 'Admin decrypts',value: 'CoFHE → ACL check → $500.00 USDC',        colour: 'text-emerald-300' },
                  { label: 'Third party',   value: '0x7a3f... (nothing visible)',              colour: 'text-gray-600' },
                ].map((r, i) => (
                  <div key={i} className="flex gap-3 py-2 border-b border-white/5 last:border-0">
                    <span className="text-gray-600 w-28 shrink-0">{r.label}</span>
                    <span className={r.colour}>{r.value}</span>
                  </div>
                ))}
              </div>
            </Reveal>
          </div>
        </section>

        {/* ── Admin flow ───────────────────────────────────────────────── */}
        <section className="py-20 px-6 w-full max-w-6xl mx-auto border-t border-white/5">
          <Reveal>
            <div className="flex items-center gap-4 mb-12">
              <Pill text="ROLE: ADMIN" colour="bg-purple-500/10 text-purple-300 border-purple-500/20"/>
              <div>
                <h2 className="text-2xl md:text-3xl font-bold">School Administrator Flow</h2>
                <p className="text-gray-500 text-sm mt-1">
                  From deploying a school contract to withdrawing collected funds.
                </p>
              </div>
            </div>
          </Reveal>

          <div className="grid md:grid-cols-4 gap-5">
            {[
              {
                n: '01', title: 'Deploy school contract',
                body: 'Connect your wallet and register your school on-chain. A SchoolContract is deployed on Arbitrum Sepolia with your wallet set as the permanent admin.',
                sub: 'SchoolFactory.createSchool(schoolId, name)\n→ msg.sender becomes admin',
                accent: 'border-purple-500/20',
              },
              {
                n: '02', title: 'Register students',
                body: 'Add each student with a human-readable code, a name, and their parent\'s wallet address. The student ID is hashed to bytes32 on-chain.',
                sub: 'SchoolContract.addStudent(\n  keccak256(code), parentWallet\n)',
                accent: 'border-purple-500/15',
              },
              {
                n: '03', title: 'Schedule encrypted fees',
                body: 'Enter a fee amount. Bursa encrypts it client-side using CoFHE SDK before sending to the contract. A payment link is auto-generated and ready to share.',
                sub: 'Encryptable.uint64(amount)\n→ scheduleFee(id, encAmt, cat, deadline)\n→ createPaymentLink(feeId)',
                accent: 'border-purple-500/15',
              },
              {
                n: '04', title: 'Withdraw treasury',
                body: 'Decrypt the treasury balance on your device to verify, then withdraw plain USDC to your school wallet. The encrypted balance updates instantly on-chain.',
                sub: 'getTreasuryBalanceHandle()\n→ decryptForView(handle)\n→ adminWithdraw(amount, recipient)',
                accent: 'border-purple-500/15',
              },
            ].map((s, i) => <Step key={i} delay={i * 80} {...s} />)}
          </div>
        </section>

        {/* ── Parent flow ──────────────────────────────────────────────── */}
        <section className="py-20 px-6 w-full max-w-6xl mx-auto border-t border-white/5">
          <Reveal>
            <div className="flex items-center gap-4 mb-12">
              <Pill text="ROLE: PAYEE" colour="bg-cyan-500/10 text-cyan-300 border-cyan-500/20"/>
              <div>
                <h2 className="text-2xl md:text-3xl font-bold">Parent / Payee Flow</h2>
                <p className="text-gray-500 text-sm mt-1">
                  Two paths: instant payment via link, or full dashboard access.
                </p>
              </div>
            </div>
          </Reveal>

          <div className="grid md:grid-cols-2 gap-8 mb-8">
            {/* Path A — Quick Pay */}
            <Reveal>
              <div className="bg-white/3 border border-cyan-500/20 rounded-2xl p-6">
                <div className="flex items-center gap-2 mb-5">
                  <span className="text-base">⚡</span>
                  <h3 className="text-white font-semibold">Path A — Quick Pay (no login needed)</h3>
                </div>
                <div className="space-y-4">
                  {[
                    { n:'1', t:'Receive link', b:'School admin shares a payment link via WhatsApp, email, or SMS.' },
                    { n:'2', t:'Paste & look up', b:'Paste the link on the Bursa landing page. The protocol resolves the school contract and fee details from the link ID — no school code needed.' },
                    { n:'3', t:'Approve & pay', b:'Approve Circle USDC spend and confirm. Payment is processed on-chain in one transaction.' },
                  ].map((s,i) => (
                    <div key={i} className="flex gap-4">
                      <div className="w-6 h-6 rounded-full bg-cyan-500/20 border border-cyan-500/30
                                      flex items-center justify-center shrink-0 mt-0.5">
                        <span className="text-cyan-400 text-xs font-bold">{s.n}</span>
                      </div>
                      <div>
                        <p className="text-white text-sm font-medium mb-0.5">{s.t}</p>
                        <p className="text-gray-400 text-xs leading-relaxed">{s.b}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </Reveal>

            {/* Path B — Dashboard */}
            <Reveal delay={100}>
              <div className="bg-white/3 border border-indigo-500/20 rounded-2xl p-6">
                <div className="flex items-center gap-2 mb-5">
                  <span className="text-base">🔐</span>
                  <h3 className="text-white font-semibold">Path B — Full Dashboard</h3>
                </div>
                <div className="space-y-4">
                  {[
                    { n:'1', t:'Sign in', b:'Log in with email (Privy creates a secure embedded wallet) or connect MetaMask / Rainbow.' },
                    { n:'2', t:'Enter school & student codes', b:'The system verifies your wallet matches the registered parent address for the student — on-chain, no trust required.' },
                    { n:'3', t:'Reveal encrypted amounts', b:'Click "Reveal Amount" on any fee. Bursa requests decryption from the CoFHE coprocessor — your wallet must sign to prove ownership.' },
                    { n:'4', t:'Pay & track history', b:'Pay directly from the fee card (payDirect) or via a link. Full payment history is indexed from on-chain events.' },
                  ].map((s,i) => (
                    <div key={i} className="flex gap-4">
                      <div className="w-6 h-6 rounded-full bg-indigo-500/20 border border-indigo-500/30
                                      flex items-center justify-center shrink-0 mt-0.5">
                        <span className="text-indigo-300 text-xs font-bold">{s.n}</span>
                      </div>
                      <div>
                        <p className="text-white text-sm font-medium mb-0.5">{s.t}</p>
                        <p className="text-gray-400 text-xs leading-relaxed">{s.b}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </Reveal>
          </div>
        </section>

        {/* ── Technical architecture ───────────────────────────────────── */}
        <section className="py-20 px-6 w-full max-w-6xl mx-auto border-t border-white/5">
          <Reveal>
            <div className="text-center mb-14">
              <span className="text-purple-400 uppercase font-mono text-xs tracking-widest">
                Technical Architecture
              </span>
              <h2 className="text-3xl md:text-4xl font-bold mt-2 mb-4">
                The stack powering Bursa
              </h2>
            </div>
          </Reveal>

          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-5">
            {[
              {
                layer: 'Encryption',
                name: 'CoFHE by Fhenix',
                desc: 'FHE coprocessor on Arbitrum Sepolia. Handles arithmetic on encrypted uint64 values. Client SDK encrypts inputs, decryptForView retrieves outputs.',
                colour: 'border-purple-500/20 bg-purple-500/5',
                badge: 'bg-purple-500/15 text-purple-300 border-purple-500/20',
              },
              {
                layer: 'Smart Contracts',
                name: 'Solidity 0.8.24',
                desc: 'SchoolFactory deploys isolated SchoolContracts per school. All fee amounts, paid balances, and treasury are stored as euint64 encrypted handles.',
                colour: 'border-indigo-500/20 bg-indigo-500/5',
                badge: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/20',
              },
              {
                layer: 'Auth & Wallets',
                name: 'Privy',
                desc: 'Email login creates embedded wallets automatically. MetaMask, Rainbow, and WalletConnect supported for external wallets. Chain auto-switches to Arbitrum Sepolia.',
                colour: 'border-cyan-500/20 bg-cyan-500/5',
                badge: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/20',
              },
              {
                layer: 'Settlement',
                name: 'Circle USDC',
                desc: 'All payments are made in USDC — stable, globally accessible. Wrapped into cUSDC inside the treasury. Admin withdraws as plain USDC to their bank wallet.',
                colour: 'border-emerald-500/20 bg-emerald-500/5',
                badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/20',
              },
            ].map((s, i) => (
              <Reveal key={i} delay={i * 80}>
                <div className={`border ${s.colour} rounded-2xl p-6 h-full`}>
                  <span className={`text-xs px-2 py-0.5 rounded-full border font-mono
                                   ${s.badge} mb-4 inline-block`}>
                    {s.layer}
                  </span>
                  <h3 className="text-white font-semibold mb-2 mt-2">{s.name}</h3>
                  <p className="text-gray-400 text-xs leading-relaxed">{s.desc}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </section>

        {/* ── FAQ ──────────────────────────────────────────────────────── */}
        <section className="py-20 px-6 w-full max-w-4xl mx-auto border-t border-white/5">
          <Reveal>
            <div className="text-center mb-14">
              <span className="text-purple-400 uppercase font-mono text-xs tracking-widest">FAQ</span>
              <h2 className="text-3xl font-bold mt-2">Common questions</h2>
            </div>
          </Reveal>

          <div className="space-y-3">
            {[
              {
                q: 'Can anyone see how much a parent paid?',
                a: 'No. Payment amounts are encrypted using FHE before they touch the blockchain. Only the school admin and the specific parent wallet can decrypt the numbers. Block explorer observers see only that a transaction occurred.',
              },
              {
                q: 'What happens if a parent loses their wallet?',
                a: 'Parents who used email login can recover their embedded wallet through Privy\'s recovery flow. External wallet users should maintain their own seed phrase. The school admin can update the parent wallet address on-chain if needed.',
              },
              {
                q: 'Does the school admin see individual parent amounts?',
                a: 'Admins can decrypt fee amounts for specific students using their wallet key. They cannot decrypt amounts for other schools\' students. Each school contract is isolated with its own admin.',
              },
              {
                q: 'Is Bursa currently on mainnet?',
                a: 'Bursa is deployed on Arbitrum Sepolia testnet. CoFHE is in its testnet phase. Mainnet deployment will follow when the CoFHE coprocessor is available on Arbitrum mainnet.',
              },
              {
                q: 'Can I use Bursa for non-school payments?',
                a: 'The protocol is designed around the school payment use case but the underlying architecture — encrypted invoices, permissioned decryption, USDC settlement — is applicable to any invoice-based payment system.',
              },
            ].map((item, i) => (
              <Reveal key={i} delay={i * 50}>
                <details className="group bg-white/3 border border-white/8 rounded-2xl
                                    overflow-hidden cursor-pointer">
                  <summary className="flex items-center justify-between px-6 py-4
                                      text-white font-medium text-sm list-none
                                      hover:bg-white/3 transition-colors">
                    {item.q}
                    <svg className="w-4 h-4 text-gray-500 shrink-0 transition-transform
                                    group-open:rotate-180"
                      fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7"/>
                    </svg>
                  </summary>
                  <div className="px-6 pb-4 text-gray-400 text-sm leading-relaxed border-t border-white/5 pt-4">
                    {item.a}
                  </div>
                </details>
              </Reveal>
            ))}
          </div>
        </section>

        {/* ── CTA ──────────────────────────────────────────────────────── */}
        <section className="py-28 px-6 w-full text-center border-t border-white/5 max-w-4xl mx-auto">
          <Reveal>
            <h2 className="text-4xl font-bold mb-6">Ready to get started?</h2>
            <p className="text-gray-400 mb-10 max-w-md mx-auto">
              Deploy your school contract on Arbitrum Sepolia in minutes.
              No custody. No plaintext amounts. No compromise.
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
              <button
                onClick={() => navigate('/login')}
                className="px-10 py-4 bg-purple-600 hover:bg-purple-500 text-white font-bold
                           rounded-full transition-all hover:scale-105 active:scale-95
                           shadow-[0_0_30px_rgba(147,51,234,0.3)]">
                Launch Bursa →
              </button>
              <Link to="/"
                className="px-10 py-4 border border-white/15 hover:border-white/30
                           text-white font-semibold rounded-full transition-all
                           hover:bg-white/5">
                ← Back to home
              </Link>
            </div>
          </Reveal>
        </section>

      </div>
    </div>
  );
};

export default HowItWorks;