# Bursa — Confidential School Payment Protocol

> FHE-encrypted fee payments on Arbitrum Sepolia. Only the school admin and registered parent can see the amounts. Everyone else sees nothing but a transaction.

[![License: MIT](https://img.shields.io/badge/License-MIT-purple.svg)](LICENSE)
[![Network: Arbitrum Sepolia](https://img.shields.io/badge/Network-Arbitrum%20Sepolia-blue)](https://sepolia.arbiscan.io)
[![Encryption: CoFHE](https://img.shields.io/badge/Encryption-CoFHE%20by%20Fhenix-violet)](https://fhenix.io)

---

## What is Bursa?

Bursa is a confidential payment protocol for schools and institutions. Fee amounts are encrypted using **Fully Homomorphic Encryption (FHE)** via the [CoFHE coprocessor](https://fhenix.io) before they are stored on-chain. Block explorers and third parties see that a transaction occurred — not the amount inside.

**Key properties:**
- Fee amounts encrypted client-side before hitting the blockchain
- Only admin + registered parent wallet can decrypt their own fee data
- Parents pay in Circle USDC — no crypto knowledge required (email login via Privy)
- School treasury stored as encrypted cUSDC; admin withdraws as plain USDC
- Non-custodial — contracts hold funds, no Bursa backend

---

## Architecture

```
frontend/               React + Vite + Tailwind + Privy + ethers.js
  src/
    contracts/          ABI + address JSON (written by deploy.js)
    hooks/
      useCofhe.js       @cofhe/sdk client — encrypt/decrypt wrapper
      useSchoolRole.js  On-chain role detection (admin / parent)
    pages/
      Home.jsx          Landing page
      Login.jsx         Privy auth
      HowItWorks.jsx    Protocol explainer
      CreateSchool.jsx  School on-chain registration
      dashboard/
        RoleSetup.jsx   Quick Pay + role entry point
        admin/          Overview, Students, Fees, Links, Treasury
        parent/         MyFees, History

contracts/ (Hardhat)
  contracts/
    SchoolFactory.sol   Deploys SchoolContracts, link registry
    SchoolContract.sol  Per-school: students, fees, treasury
    ConfidentialUSDC.sol  cUSDC wrapper
    libraries/
      SchoolTypes.sol
    interfaces/
      IConfidentialUSDC.sol
  scripts/
    deploy.js           Deploys + writes ABIs to frontend/src/contracts/
  hardhat.config.js
```

---

## Prerequisites

| Tool | Version |
|------|---------|
| Node.js | ≥ 18 |
| npm | ≥ 9 |
| MetaMask or any EVM wallet | — |
| Arbitrum Sepolia ETH (testnet) | [Faucet](https://faucet.triangleplatform.com/arbitrum/sepolia) |
| Arbitrum Sepolia USDC (testnet) | [Circle Faucet](https://faucet.circle.com) |

---

## Local Setup

### 1. Clone the repository

```bash
git clone https://github.com/YOUR_USERNAME/bursa.git
cd bursa
```

### 2. Install contract dependencies

```bash
npm install
```

### 3. Install frontend dependencies

```bash
cd frontend
npm install
cd ..
```

### 4. Configure environment variables

```bash
# Root — contract deployment
cp .env.example .env
# Edit .env and fill in PRIVATE_KEY and USDC_ADDRESS

# Frontend — Privy auth
cp frontend/.env.example frontend/.env.local
# Edit frontend/.env.local and fill in VITE_PRIVY_APP_ID
```

---

## Contract Deployment

```bash
# Deploy to Arbitrum Sepolia
PRIVATE_KEY=0x... USDC_ADDRESS=0x... \
  npx hardhat run scripts/deploy.js --network arb-sepolia
```

This command:
1. Deploys `ConfidentialUSDC` → `SchoolFactory`
2. Transfers cUSDC ownership to the factory
3. Writes ABI + address JSON files to `frontend/src/contracts/`

After deployment, commit the updated `frontend/src/contracts/*.json` files.

> **Re-deployment:** If you change the contracts and redeploy, commit the new JSON files and push. Vercel will automatically rebuild and serve the updated addresses.

---

## Running the Frontend Locally

```bash
cd frontend
npm run dev
```

Open [http://localhost:5173](http://localhost:5173).

---

## How It Works

### For School Admins
1. Connect wallet → register school on-chain (`SchoolFactory.createSchool`)
2. Add students with name, code, and parent wallet address
3. Schedule fees — amount is FHE-encrypted by CoFHE SDK before the tx
4. A payment link is auto-generated and ready to share
5. Decrypt treasury balance on-chain → withdraw USDC to school wallet

### For Parents
**Quick Pay (no account needed):**
- Paste payment link on the entry page → fee details load → enter amount → pay

**Full Dashboard:**
- Sign in with email (Privy creates an embedded wallet) or MetaMask
- View all scheduled fees → click Reveal Amount → wallet signature → CoFHE decrypts
- Pay directly from the fee card (`payDirect`) or via payment link
- View full on-chain payment history

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Smart Contracts | Solidity 0.8.24, Hardhat |
| FHE Encryption | [@fhenixprotocol/cofhe-contracts](https://github.com/FhenixProtocol), @cofhe/sdk |
| Network | Arbitrum Sepolia (chainId 421614) |
| Frontend | React 18, Vite, Tailwind CSS v4 |
| Auth & Wallets | [Privy](https://privy.io) |
| Blockchain client | ethers.js v6, viem |
| Stablecoin | Circle USDC |

---

## Deployed Contracts (Arbitrum Sepolia)

> Update these after your deployment run.

| Contract | Address |
|----------|---------|
| ConfidentialUSDC | `0x...` |
| SchoolFactory | `0x...` |

---

## Environment Variables

### Frontend (`frontend/.env.local`)

| Variable | Required | Description |
|----------|----------|-------------|
| `VITE_PRIVY_APP_ID` | ✅ | Privy app ID from [dashboard.privy.io](https://dashboard.privy.io) |

### Contracts (`.env`)

| Variable | Required | Description |
|----------|----------|-------------|
| `PRIVATE_KEY` | ✅ | Deployer wallet private key |
| `USDC_ADDRESS` | ✅ | USDC contract on Arbitrum Sepolia |
| `ARBITRUM_SEPOLIA_RPC_URL` | Optional | Custom RPC (defaults to public) |

---

## Deploying to Vercel

1. Push this repository to GitHub
2. Go to [vercel.com](https://vercel.com) → **New Project** → import the repo
3. In **Configure Project**:
   - **Root Directory:** `frontend`
   - **Framework Preset:** Vite
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
4. Under **Environment Variables**, add:
   ```
   VITE_PRIVY_APP_ID = your_privy_app_id
   ```
5. Click **Deploy**

The `frontend/vercel.json` handles React Router SPA routing automatically — all paths serve `index.html`.

---

## Known Limitations (Testnet)

- CoFHE coprocessor is on Arbitrum Sepolia testnet only — not mainnet
- `decryptForView` requires a wallet signature on every decrypt call
- USDC used is Circle's testnet token — no real value
- Event queries use a `-50000` block lookback which may miss very old events on some RPCs

---

## License

MIT — see [LICENSE](LICENSE)

---

## Acknowledgements

- [Fhenix Protocol](https://fhenix.io) — CoFHE coprocessor and cofhe-contracts
- [Privy](https://privy.io) — embedded wallet infrastructure
- [Arbitrum](https://arbitrum.io) — L2 network
- [Circle](https://circle.com) — USDC stablecoin