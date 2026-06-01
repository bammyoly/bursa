// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import { FHE, euint64 }  from "@fhenixprotocol/cofhe-contracts/FHE.sol";
import { IERC20 }        from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import { SafeERC20 }     from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import { Ownable }       from "@openzeppelin/contracts/access/Ownable.sol";
import { IConfidentialUSDC } from "./interfaces/IConfidentialUSDC.sol";

/**
 * @title ConfidentialUSDC
 * @notice FHERC-20 wrapper that converts plain Circle USDC into FHE-encrypted
 *         cUSDC for use inside the SchoolPay confidential payment system.
 *
 *  Flow
 *  ────
 *  1. SchoolContract receives plain USDC from parent.
 *  2. SchoolContract transfers USDC here, then calls wrap().
 *  3. wrap() encrypts the amount and returns an euint64 to SchoolContract.
 *  4. SchoolContract stores the euint64 in its own encrypted treasury.
 *  5. On admin withdrawal, SchoolContract calls unwrap() which transfers
 *     plain USDC to the specified recipient.
 *
 *  Authorization
 *  ─────────────
 *  Only addresses registered by SchoolFactory (via authorizeCaller) may
 *  call wrap() or unwrap(). SchoolFactory is the Ownable owner.
 *
 *  Note on ERC-4626 / FHERC-20
 *  ────────────────────────────
 *  This contract intentionally does NOT track per-address encrypted balances;
 *  that accounting lives inside each SchoolContract's private treasury.
 *  The only on-chain aggregate tracked here is `totalLocked` (plain uint256),
 *  which gives an auditable liquidity figure without revealing school-level data.
 */
contract ConfidentialUSDC is IConfidentialUSDC, Ownable {
    using SafeERC20 for IERC20;

    // ─── Immutables ───────────────────────────────────────────────────────────

    /// @notice The underlying Circle USDC ERC-20 token.
    IERC20 public immutable usdc;

    // ─── State ────────────────────────────────────────────────────────────────

    /// @notice Total plain USDC held in this contract (for liquidity audits).
    uint256 public totalLocked;

    /// @notice Addresses (SchoolContracts) permitted to call wrap/unwrap.
    mapping(address => bool) public authorizedCallers;

    // ─── Constructor ──────────────────────────────────────────────────────────

    /**
     * @param _usdc   Address of the Circle USDC ERC-20 on this network.
     * @param _owner  SchoolFactory address (becomes Ownable owner).
     */
    constructor(address _usdc, address _owner) Ownable(_owner) {
        usdc = IERC20(_usdc);
    }

    // ─── Modifiers ────────────────────────────────────────────────────────────

    modifier onlyAuthorized() {
        if (!authorizedCallers[msg.sender]) revert Unauthorized();
        _;
    }

    // ─── Owner: Authorization ─────────────────────────────────────────────────

    /**
     * @notice Grant a SchoolContract permission to wrap and unwrap.
     *         Called by SchoolFactory immediately after deploying a school.
     */
    function authorizeCaller(address caller) external onlyOwner {
        authorizedCallers[caller] = true;
        emit CallerAuthorized(caller);
    }

    /**
     * @notice Revoke a SchoolContract's permission (e.g. school closed).
     */
    function revokeCaller(address caller) external onlyOwner {
        authorizedCallers[caller] = false;
        emit CallerRevoked(caller);
    }

    // ─── Core: Wrap / Unwrap ──────────────────────────────────────────────────

    /**
     * @notice Convert plain USDC (already transferred to this contract) into
     *         an FHE-encrypted euint64 amount.
     *
     * @dev    The caller (SchoolContract) is responsible for transferring
     *         `amount` USDC to this address before invoking wrap().
     *         No safeTransferFrom is performed here to avoid a double-transfer.
     *
     * @param  amount     The plain USDC amount that was transferred.
     * @return encAmount  FHE-encrypted representation of `amount`.
     */
    function wrap(uint256 amount) external onlyAuthorized returns (euint64 encAmount) {
        if (amount == 0) revert ZeroAmount();

        totalLocked += amount;

        encAmount = FHE.asEuint64(uint64(amount));

        // Allow this contract to reference the handle in future (e.g. totalLocked checks)
        FHE.allowThis(encAmount);
        // Allow the calling SchoolContract to use the handle in FHE.add / FHE.sub
        FHE.allow(encAmount, msg.sender);

        emit Wrapped(msg.sender, amount);
    }

    /**
     * @notice Burn cUSDC accounting and transfer plain USDC to `recipient`.
     *         Called by SchoolContract during an admin withdrawal.
     *
     * @dev    The encrypted balance check (hasSufficient) is performed inside
     *         SchoolContract before calling this function. This contract trusts
     *         authorizedCallers to call unwrap() only with validated amounts.
     *
     * @param amount     Plain USDC amount to release.
     * @param recipient  Address receiving the plain USDC.
     */
    function unwrap(uint256 amount, address recipient) external onlyAuthorized {
        if (amount == 0) revert ZeroAmount();
        if (amount > totalLocked) revert InsufficientLocked();

        totalLocked -= amount;
        usdc.safeTransfer(recipient, amount);

        emit Unwrapped(msg.sender, recipient, amount);
    }
}
