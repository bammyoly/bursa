const { ethers, artifacts, network } = require("hardhat");
const fs   = require("fs");
const path = require("path");

/**
 * SchoolPay deployment script — JavaScript version
 *
 * Target network: Arbitrum Sepolia (chainId 421614)
 * NOTE: CoFHE runs as a coprocessor — deploy to arb-sepolia, eth-sepolia, or base-sepolia.
 *       Sepolia or any standard EVM — all FHE calls will revert at runtime.
 *
 * Deployment order:
 *  1. Deploy ConfidentialUSDC  (owner = deployer, transferred to factory after)
 *  2. Deploy SchoolFactory     (owner = deployer)
 *  3. Transfer ConfidentialUSDC ownership → SchoolFactory
 *  4. Export ABI + address JSON → ../../frontend/src/contracts/
 *
 * Run:
 *   USDC_ADDRESS=0x... PRIVATE_KEY=0x... npx hardhat run scripts/deploy.js --network arb-sepolia
 */

// ── Helpers ───────────────────────────────────────────────────────────────────

/**
 * Resolve the frontend/src/contracts output directory.
 * scripts/ → securepay-school/ → ../ → frontend/src/contracts/
 */
function getFrontendContractsDir() {
  const dir = path.resolve(__dirname, "..", "..", "frontend", "src", "contracts");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

/**
 * Write { contractName, address, network, abi } JSON for a deployed contract.
 */
async function exportContract(name, address, outDir) {
  const artifact = await artifacts.readArtifact(name);
  const networkInfo = await ethers.provider.getNetwork();

  const payload = {
    contractName: name,
    address,
    network: {
      name:    network.name,
      chainId: networkInfo.chainId.toString(),
    },
    abi: artifact.abi,
  };

  const outPath = path.join(outDir, `${name}.json`);
  fs.writeFileSync(outPath, JSON.stringify(payload, null, 2));
  console.log(`  ✓ ${name}.json  →  ${outPath}`);
}

/**
 * Write ABI-only JSON for contracts whose address is resolved at runtime
 * (SchoolContract is deployed per school via SchoolFactory.createSchool()).
 */
async function exportAbiOnly(name, outDir) {
  const artifact = await artifacts.readArtifact(name);

  const payload = {
    contractName: name,
    address: null, // resolved at runtime: factory.getSchool(schoolId)
    abi: artifact.abi,
  };

  const outPath = path.join(outDir, `${name}.json`);
  fs.writeFileSync(outPath, JSON.stringify(payload, null, 2));
  console.log(`  ✓ ${name}.json  (ABI only — address resolved per school at runtime)`);
}

// ── Main ──────────────────────────────────────────────────────────────────────

async function main() {
  const [deployer] = await ethers.getSigners();
  const networkInfo = await ethers.provider.getNetwork();

  console.log("=".repeat(55));
  console.log("  SchoolPay Deployment");
  console.log("=".repeat(55));
  console.log("  Network:  ", network.name, `(chainId: ${networkInfo.chainId})`);
  console.log("  Deployer: ", deployer.address);
  console.log("=".repeat(55));

  const USDC_ADDRESS =
    process.env.USDC_ADDRESS || "0x0000000000000000000000000000000000000000";

  // ── 1. ConfidentialUSDC ─────────────────────────────────────────────────────
  console.log("\n[1/3] Deploying ConfidentialUSDC...");
  const ConfidentialUSDC = await ethers.getContractFactory("ConfidentialUSDC");
  const cusdc = await ConfidentialUSDC.deploy(USDC_ADDRESS, deployer.address);
  await cusdc.waitForDeployment();
  const cusdcAddress = await cusdc.getAddress();
  console.log("      Address:", cusdcAddress);

  // ── 2. SchoolFactory ────────────────────────────────────────────────────────
  console.log("\n[2/3] Deploying SchoolFactory...");
  const SchoolFactory = await ethers.getContractFactory("SchoolFactory");
  const factory = await SchoolFactory.deploy(cusdcAddress, USDC_ADDRESS);
  await factory.waitForDeployment();
  const factoryAddress = await factory.getAddress();
  console.log("      Address:", factoryAddress);

  // ── 3. Transfer cUSDC ownership → SchoolFactory ──────────────────────────
  console.log("\n[3/3] Transferring ConfidentialUSDC ownership to SchoolFactory...");
  const tx = await cusdc.transferOwnership(factoryAddress);
  await tx.wait();
  console.log("      Done.");

  // ── 4. Export contract files to frontend ────────────────────────────────────
  console.log("\n── Exporting contract files to frontend ──");
  const outDir = getFrontendContractsDir();

  await exportContract("ConfidentialUSDC", cusdcAddress,  outDir);
  await exportContract("SchoolFactory",    factoryAddress, outDir);
  await exportAbiOnly("SchoolContract",   outDir);

  // Single deployments.json — frontend source of truth for all addresses
  const deploymentsPath = path.join(outDir, "deployments.json");
  const deployments = {
    network: {
      name:    network.name,
      chainId: networkInfo.chainId.toString(),
    },
    contracts: {
      ConfidentialUSDC: cusdcAddress,
      SchoolFactory:    factoryAddress,
      USDC:             USDC_ADDRESS,
    },
    deployedAt: new Date().toISOString(),
    deployedBy: deployer.address,
  };
  fs.writeFileSync(deploymentsPath, JSON.stringify(deployments, null, 2));
  console.log(`  ✓ deployments.json  →  ${deploymentsPath}`);

  // ── Example: create a school after deployment ──────────────────────────────
  // createSchool no longer takes an admin address — msg.sender becomes admin.
  //
  //   const schoolCode = "SCHOOL_001";
  //   const schoolId   = ethers.keccak256(ethers.toUtf8Bytes(schoolCode));
  //   const tx         = await factory.createSchool(schoolId, "Springfield Academy");
  //   await tx.wait();
  //   console.log("School deployed at:", await factory.getSchool(schoolId));

  // ── Summary ─────────────────────────────────────────────────────────────────
  console.log("\n" + "=".repeat(55));
  console.log("  Deployment complete");
  console.log("=".repeat(55));
  console.log("  USDC:              ", USDC_ADDRESS);
  console.log("  ConfidentialUSDC:  ", cusdcAddress);
  console.log("  SchoolFactory:     ", factoryAddress);
  console.log("=".repeat(55));
  console.log("\n  Frontend contracts written to:");
  console.log(" ", outDir);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});