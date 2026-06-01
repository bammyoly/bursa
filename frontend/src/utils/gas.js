/**
 * getGasOverrides
 *
 * Builds gas fee overrides for ethers.js contract calls on Arbitrum Sepolia.
 *
 * Why this is needed:
 *  - Arbitrum Sepolia's RPC (including MetaMask's inpage provider) does not
 *    support eth_maxPriorityFeePerGas. Calling provider.getFeeData() triggers
 *    that method internally and throws -32601 "method not available".
 *  - Even when fee data is available, the baseFee can tick up between
 *    estimation and submission, causing "max fee per gas less than block
 *    base fee" reverts.
 *
 * Strategy:
 *  1. Try EIP-1559 fee data (maxFeePerGas). If maxPriorityFeePerGas is null
 *     or unavailable, default it to 0 (valid on Arbitrum — sequencer fee
 *     covers priority).
 *  2. If EIP-1559 data is missing entirely, fall back to legacy gasPrice.
 *  3. If getFeeData throws, call eth_gasPrice directly.
 *  4. If everything fails, return {} and let ethers use its own defaults.
 *
 * A 50% buffer is applied to whichever value is used.
 *
 * Usage:
 *   const overrides = await getGasOverrides(schoolContract.runner.provider)
 *   const tx = await schoolContract.addStudent(id32, wallet, overrides)
 */
export const getGasOverrides = async (provider) => {
  const BUFFER = 150n   // 150 / 100 = 1.5× — 50% above current estimate

  try {
    const feeData = await provider.getFeeData()

    // EIP-1559 path
    if (feeData.maxFeePerGas) {
      return {
        maxFeePerGas: (feeData.maxFeePerGas * BUFFER) / 100n,
        // Arbitrum sequencer doesn't require a priority tip.
        // Default to 0 if the RPC didn't return one.
        maxPriorityFeePerGas: feeData.maxPriorityFeePerGas != null
          ? (feeData.maxPriorityFeePerGas * BUFFER) / 100n
          : 0n,
      }
    }

    // Legacy gasPrice fallback
    if (feeData.gasPrice) {
      return { gasPrice: (feeData.gasPrice * BUFFER) / 100n }
    }
  } catch {
    // getFeeData threw (e.g. eth_maxPriorityFeePerGas not supported).
    // Call eth_gasPrice directly — universally supported.
    try {
      const hex = await provider.send('eth_gasPrice', [])
      return { gasPrice: (BigInt(hex) * BUFFER) / 100n }
    } catch {
      // Nothing worked — let ethers handle gas on its own
    }
  }

  return {}
}