import { useState, useEffect, useCallback } from 'react';
import { usePrivy, useWallets }             from '@privy-io/react-auth';
import { ethers }                           from 'ethers';

import SchoolFactoryABI  from '../contracts/SchoolFactory.json';
import SchoolContractABI from '../contracts/SchoolContract.json';
import deployments       from '../contracts/deployments.json';

/**
 * useSchoolRole
 *
 * Encapsulates all on-chain role detection logic.
 *
 * Roles:
 *   'loading'  — Privy or wallet not ready yet
 *   'unknown'  — logged in but not verified against any school
 *   'admin'    — wallet matches school.admin()
 *   'parent'   — wallet matches student.parentWallet
 *
 * School IDs and student IDs are entered as human-readable codes
 * (e.g. "SCHOOL_001", "STU_2024_042") and hashed to bytes32 on-chain.
 *
 * Verified session is cached in localStorage so users don't re-enter
 * their IDs on every visit. The contract instance is rebuilt from the
 * cached school address on mount (ethers objects are not serialisable).
 *
 * Usage:
 *   const { role, schoolContract, verify, clear } = useSchoolRole();
 */
const CACHE_KEY = 'schoolpay_session';

const useSchoolRole = () => {
  const { ready, authenticated }       = usePrivy();
  const { wallets }                    = useWallets();

  const [role, setRole]               = useState('loading');
  const [schoolId, setSchoolId]       = useState(null);   // human-readable code
  const [studentId, setStudentId]     = useState(null);   // human-readable code
  const [schoolAddress, setSchoolAddress] = useState(null);
  const [schoolContract, setSchoolContract] = useState(null);
  const [error, setError]             = useState(null);
  const [verifying, setVerifying]     = useState(false);

  // ── Build an ethers read-only provider ──────────────────────────────────────
  const getProvider = useCallback(async () => {
    if (!wallets || wallets.length === 0) throw new Error('No wallet connected');
    // Prefer an external wallet (MetaMask, Coinbase, etc.) over the Privy
    // embedded wallet, since the admin is more likely to have registered the
    // external address. Falls back to wallets[0] if no external wallet exists.
    const wallet =
      wallets.find(w => w.walletClientType !== 'privy') ?? wallets[0];
    const eip1193 = await wallet.getEthereumProvider();
    return new ethers.BrowserProvider(eip1193);
  }, [wallets]);

  // ── Build an ethers signer ───────────────────────────────────────────────────
  const getSigner = useCallback(async () => {
    const provider = await getProvider();
    return provider.getSigner();
  }, [getProvider]);

  // ── Restore cached session on mount ─────────────────────────────────────────
  useEffect(() => {
    if (!ready || !authenticated) {
      setRole('loading');
      return;
    }

    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) {
      setRole('unknown');
      return;
    }

    const session = JSON.parse(raw);

    // Re-create the school contract from the cached address
    const rebuildContract = async () => {
      try {
        const signer = await getSigner();
        const contract = new ethers.Contract(
          session.schoolAddress,
          SchoolContractABI.abi,
          signer
        );
        setRole(session.role);
        setSchoolId(session.schoolId);
        setStudentId(session.studentId ?? null);
        setSchoolAddress(session.schoolAddress);
        setSchoolContract(contract);
      } catch {
        // Cached session is stale — clear it
        localStorage.removeItem(CACHE_KEY);
        setRole('unknown');
      }
    };

    rebuildContract();
  }, [ready, authenticated, getSigner]);

  // ── verify ───────────────────────────────────────────────────────────────────
  /**
   * Run on-chain role check.
   *
   * @param {string} inputSchoolId   Human-readable school code e.g. "SCHOOL_001"
   * @param {string} [inputStudentId] Human-readable student ID e.g. "STU_042"
   *                                  Required when checking the parent role.
   * @returns {{ success: boolean, role: string, error?: string }}
   */
  const verify = useCallback(async (inputSchoolId, inputStudentId = null) => {
    setVerifying(true);
    setError(null);

    try {
      const signer      = await getSigner();
      const userAddress = await signer.getAddress();

      // Hash human-readable codes to bytes32 (must match how admin created them)
      const schoolIdBytes  = ethers.keccak256(ethers.toUtf8Bytes(inputSchoolId));
      const studentIdBytes = inputStudentId
        ? ethers.keccak256(ethers.toUtf8Bytes(inputStudentId))
        : null;

      // ── Look up school address from factory ─────────────────────────────────
      const provider = await getProvider();
      const factory   = new ethers.Contract(
        deployments.contracts.SchoolFactory,
        SchoolFactoryABI.abi,
        provider
      );

      let resolvedAddress;
      try {
        resolvedAddress = await factory.getSchool(schoolIdBytes);
      } catch {
        throw new Error('School not found. Check your school code.');
      }

      // ── Instantiate school contract with signer ──────────────────────────────
      const school = new ethers.Contract(
        resolvedAddress,
        SchoolContractABI.abi,
        signer
      );

      // ── Check admin ──────────────────────────────────────────────────────────
      const adminAddress = await school.admin();
      if (adminAddress.toLowerCase() === userAddress.toLowerCase()) {
        const session = {
          role:          'admin',
          schoolId:      inputSchoolId,
          schoolAddress: resolvedAddress,
          studentId:     null,
        };
        localStorage.setItem(CACHE_KEY, JSON.stringify(session));
        setRole('admin');
        setSchoolId(inputSchoolId);
        setStudentId(null);
        setSchoolAddress(resolvedAddress);
        setSchoolContract(school);
        return { success: true, role: 'admin' };
      }

      // ── Check parent ─────────────────────────────────────────────────────────
      if (studentIdBytes) {
        const student = await school.getStudent(studentIdBytes);

        if (
          student.isActive &&
          student.parentWallet.toLowerCase() === userAddress.toLowerCase()
        ) {
          const session = {
            role:          'parent',
            schoolId:      inputSchoolId,
            schoolAddress: resolvedAddress,
            studentId:     inputStudentId,
          };
          localStorage.setItem(CACHE_KEY, JSON.stringify(session));
          setRole('parent');
          setSchoolId(inputSchoolId);
          setStudentId(inputStudentId);
          setSchoolAddress(resolvedAddress);
          setSchoolContract(school);
          return { success: true, role: 'parent' };
        }

        throw new Error(
          `Wallet not registered for this student. ` +
          `Connected address: ${userAddress}. ` +
          `Please ensure the admin registered this exact address, or contact your school admin.`
        );
      }

      // Provided a school ID but no student ID, and not the admin
      throw new Error(
        'Wallet is not the admin for this school. If you are a parent, please also enter your student ID.'
      );

    } catch (err) {
      const message = err.message ?? 'Verification failed';
      setError(message);
      setRole('unknown');
      return { success: false, error: message };
    } finally {
      setVerifying(false);
    }
  }, [getSigner, getProvider]);

  // ── clear ────────────────────────────────────────────────────────────────────
  /**
   * Wipe the cached session. Call this on logout.
   */
  const clear = useCallback(() => {
    localStorage.removeItem(CACHE_KEY);
    setRole('unknown');
    setSchoolId(null);
    setStudentId(null);
    setSchoolAddress(null);
    setSchoolContract(null);
    setError(null);
  }, []);

  return {
    role,           // 'loading' | 'unknown' | 'admin' | 'parent'
    schoolId,       // human-readable school code
    studentId,      // human-readable student ID (parents only)
    schoolAddress,  // resolved contract address
    schoolContract, // ethers Contract instance, signer attached — ready to call
    error,          // last verification error message
    verifying,      // true while on-chain check is in progress
    verify,
    clear,
  };
};

export default useSchoolRole;