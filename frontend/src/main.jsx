import { StrictMode }    from 'react'
import { createRoot }    from 'react-dom/client'
import './index.css'
import App               from './App.jsx'
import { BrowserRouter } from 'react-router-dom'
import { PrivyProvider } from '@privy-io/react-auth'
import { arbitrumSepolia } from 'viem/chains'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <PrivyProvider
        appId={import.meta.env.VITE_PRIVY_APP_ID}
        config={{

          // ── Login methods ──────────────────────────────────────────────────
          loginMethods: ['email', 'wallet'],

          // ── Chain ──────────────────────────────────────────────────────────
          // defaultChain sets the chain for embedded wallets (email users).
          // External wallets (MetaMask etc.) are switched programmatically
          // in App.jsx via wallet.switchChain() after connection.
          defaultChain:    arbitrumSepolia,
          supportedChains: [arbitrumSepolia],

          // ── Embedded wallets ───────────────────────────────────────────────
          embeddedWallets: {
            createOnLogin:       'users-without-wallets',
            noPromptOnSignature: false,
          },

          // ── Appearance ─────────────────────────────────────────────────────
          appearance: {
            theme:       'light',
            accentColor: '#4F46E5',
            logo:        '/logo.png',

            // Show email first — most users are parents, not crypto admins
            showWalletLoginFirst: false,

            // Only list EVM-compatible wallets.
            // 'detected_wallets' is intentionally excluded — it auto-detects
            // ALL injected browser extensions including non-EVM wallets
            // (1inch, Phantom, Backpack, etc.) which are not compatible
            // with this app's Arbitrum Sepolia contracts.
            walletList: [
              'metamask',
              'coinbase_wallet',
              'wallet_connect',
              'rainbow',
              'zerion',
            ],
          },

        }}
      >
        <App />
      </PrivyProvider>
    </BrowserRouter>
  </StrictMode>,
)