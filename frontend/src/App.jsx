import { useEffect, useState } from 'react'
import { useLocation }         from 'react-router-dom'
import { usePrivy, useWallets } from '@privy-io/react-auth'
import { arbitrumSepolia }     from 'viem/chains'

import RouterConfig from './routes/RouterConfig'
import Navbar       from './components/Navbar'
import Preloader    from './components/Preloader'

function App() {
  const location          = useLocation()
  const { authenticated } = usePrivy()
  const { wallets }       = useWallets()

  const hideNavbar = ['/login'].includes(location.pathname)
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!authenticated || wallets.length === 0) return

    const wallet = wallets[0]
    if (wallet.walletClientType === 'privy') return   // embedded — already correct chain

    wallet.switchChain(arbitrumSepolia.id).catch((err) => {
      console.warn('Chain switch declined:', err.message)
    })
  }, [wallets, authenticated])

  return (
    <>
      {/* 1. The Preloader */}
      {loading && <Preloader onComplete={() => setLoading(false)} />}
      
      {/* 2. The Main App (hidden until loading is false, then fades in smoothly) */}
      <div className={`transition-opacity duration-500 ${loading ? 'opacity-0 h-screen overflow-hidden' : 'opacity-100'}`}>
        {!hideNavbar && <Navbar />}
        
        {/* pt-16 offsets the fixed navbar height on all pages */}
        <div className={!hideNavbar ? 'pt-16' : ''}>
          <RouterConfig />
        </div>
      </div>
    </>
  )
}

export default App