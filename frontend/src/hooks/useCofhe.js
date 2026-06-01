import { useState, useEffect, useRef, useCallback } from 'react';
import { useWallets }                                from '@privy-io/react-auth';
import { createPublicClient, createWalletClient, custom, http } from 'viem';
import { arbitrumSepolia }                           from 'viem/chains';
import { createCofheConfig, createCofheClient }     from '@cofhe/sdk/web';
import { chains }                                    from '@cofhe/sdk/chains';

/**
 * toSafeBigInt
 *
 * Converts whatever the CoFHE SDK returns into a BigInt.
 * The SDK is inconsistent across versions — it may return:
 *   - bigint         → pass through directly
 *   - number         → Math.round to avoid float precision issues
 *   - decimal string → "500000000"
 *   - hex string     → "0x1DCD6500"
 *   - BN / object    → call .toString() first
 *   - null/undefined → throw with a clear message
 */
const toSafeBigInt = (val) => {
  if (val === null || val === undefined) {
    throw new Error(`Cannot convert ${val} to BigInt — SDK returned empty value.`);
  }
  if (typeof val === 'bigint')  return val;
  if (typeof val === 'number')  return BigInt(Math.round(val));
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (trimmed === '') throw new Error('Cannot convert empty string to BigInt.');
    // Hex string
    if (trimmed.startsWith('0x') || trimmed.startsWith('0X')) return BigInt(trimmed);
    // Decimal string (may have trailing .0 from some SDKs)
    const clean = trimmed.split('.')[0];
    return BigInt(clean);
  }
  // BN.js, ethers BigNumber, or any object with toString()
  if (typeof val === 'object' && typeof val.toString === 'function') {
    const str = val.toString();
    if (str.startsWith('0x')) return BigInt(str);
    return BigInt(str.split('.')[0]);
  }
  throw new Error(
    `Cannot convert ${typeof val} to BigInt. Raw value: ${JSON.stringify(val)}`
  );
};

/**
 * unwrapResult
 *
 * CoFHE SDK methods return either:
 *   a) { success: true,  data: <value> }
 *   b) { success: false, error: { message, cause } }
 *   c) The raw value directly (bigint / number / string)
 *
 * This normalises all three cases.
 */
const unwrapResult = (result, methodName = 'decrypt') => {
  if (result === null || result === undefined) {
    throw new Error(`${methodName} returned null/undefined.`);
  }
  // Wrapped { success, data } object
  if (typeof result === 'object' && 'success' in result) {
    if (!result.success) {
      const msg =
        result.error?.cause?.message ??
        result.error?.message ??
        `${methodName} failed with unknown error`;
      throw new Error(msg);
    }
    return toSafeBigInt(result.data);
  }
  // Direct value
  return toSafeBigInt(result);
};

const useCofhe = () => {
  const { wallets }            = useWallets();
  const [cofhe, setCofhe]     = useState(null);
  const [ready, setReady]     = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError]     = useState(null);
  const initRef               = useRef(false);

  useEffect(() => {
    const wallet = wallets[0];

    if (!wallet) {
      setCofhe(null);
      setReady(false);
      setError(null);
      initRef.current = false;
      return;
    }

    if (initRef.current) return;

    const init = async () => {
      initRef.current = true;
      setLoading(true);
      setError(null);
      try {
        const eip1193 = await wallet.getEthereumProvider();

        const publicClient = createPublicClient({
          chain:     arbitrumSepolia,
          transport: http(),
        });
        const walletClient = createWalletClient({
          chain:     arbitrumSepolia,
          transport: custom(eip1193),
        });

        const arbSepoliaChain = chains.arbSepolia ?? chains['arb-sepolia'];
        if (!arbSepoliaChain) throw new Error(
          'Arbitrum Sepolia not in @cofhe/sdk/chains. ' +
          'Run console.log(Object.keys(chains)) to find the correct key.'
        );

        const config = createCofheConfig({ supportedChains: [arbSepoliaChain] });
        const client = createCofheClient(config);
        await client.connect(publicClient, walletClient);

        setCofhe(client);
        setReady(true);
        console.log('[CoFHE] Client ready ✓');
      } catch (e) {
        console.error('[CoFHE] init failed:', e);
        setError(e.message ?? 'CoFHE initialisation failed');
        initRef.current = false;
      } finally {
        setLoading(false);
      }
    };

    init();
  }, [wallets]);

  /**
   * decrypt
   *
   * Decrypts an encrypted handle returned from a contract view function.
   * Tries decryptForView first (confirmed available), then decryptHandle.
   * Uses toSafeBigInt + unwrapResult to handle any SDK return shape.
   *
   * @param  {bigint|string|number} handle  euint64 handle from contract
   * @returns {Promise<bigint>}             plaintext as BigInt
   */
  const decrypt = useCallback(async (handle) => {
    if (!cofhe) throw new Error('CoFHE client not ready.');

    if (typeof cofhe.decryptForView === 'function') {
      const result = await cofhe.decryptForView(handle);
      return unwrapResult(result, 'decryptForView');
    }

    if (typeof cofhe.decryptHandle === 'function') {
      const result = await cofhe.decryptHandle(handle);
      return unwrapResult(result, 'decryptHandle');
    }

    // Surface available methods so developer can update this hook
    const available = Object.getOwnPropertyNames(Object.getPrototypeOf(cofhe))
      .filter(m => typeof cofhe[m] === 'function')
      .join(', ');
    throw new Error(
      `No decrypt method found on CoFHE client.\n` +
      `Available: ${available}`
    );
  }, [cofhe]);

  /**
   * encrypt
   *
   * Encrypts a uint64 value for use in contract calls (scheduleFee etc).
   *
   * @param  {bigint} value  micro-USDC amount (6 decimals)
   * @returns {Promise<InEuint64>}
   */
  const encrypt = useCallback(async (value) => {
    if (!cofhe) throw new Error('CoFHE client not ready.');
    const { Encryptable } = await import('@cofhe/sdk');
    const result = await cofhe.encryptInputs([Encryptable.uint64(value)]).execute();
    if (!result || !result[0]) throw new Error('Encryption failed — empty result.');
    return result[0];
  }, [cofhe]);

  return { cofhe, ready, loading, error, decrypt, encrypt };
};

export default useCofhe;