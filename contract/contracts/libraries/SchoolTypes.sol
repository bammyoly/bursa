// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import { euint64 } from "@fhenixprotocol/cofhe-contracts/FHE.sol";

/**
 * @title SchoolTypes
 * @notice Shared structs and enums for the SchoolPay confidential payment system.
 */
library SchoolTypes {

    // ─── Enums ────────────────────────────────────────────────────────────────

    enum FeeCategory {
        TUITION,
        TRANSPORT,
        LUNCH,
        BOOKS,
        SPORTS,
        OTHER
    }

    // ─── Structs ──────────────────────────────────────────────────────────────

    /**
     * @notice Represents a registered student.
     * @param parentWallet   Wallet address of the parent/guardian authorised to pay.
     * @param isActive       Whether the student record is currently active.
     * @param registeredAt   Block timestamp of registration.
     */
    struct Student {
        address parentWallet;
        bool    isActive;
        uint256 registeredAt;
    }

    /**
     * @notice An encrypted fee item assigned to a student.
     * @param studentId      The student this fee belongs to.
     * @param encAmount      FHE-encrypted total fee amount (euint64).
     * @param encAmountPaid  FHE-encrypted cumulative amount paid so far.
     * @param isPaid         Encrypted boolean: true when amountPaid >= amount.
     * @param category       Logical category of the fee.
     * @param deadline       Unix timestamp by which payment should be made.
     * @param isActive       Whether this fee schedule is still active.
     * @param createdAt      Block timestamp of creation.
     */
    struct FeeSchedule {
        bytes32     studentId;
        euint64     encAmount;
        euint64     encAmountPaid;
        FeeCategory category;
        uint32      deadline;
        bool        isActive;
        uint256     createdAt;
    }

    /**
     * @notice On-chain record for a payment link issued to a parent.
     * @param studentId  Student the payment is for.
     * @param feeId      The specific fee being paid.
     * @param expiresAt  Unix timestamp of link expiry (0 = no expiry).
     * @param isActive   Whether this link can still be used.
     */
    struct PaymentOrder {
        bytes32 studentId;
        bytes32 feeId;
        uint32  expiresAt;
        bool    isActive;
    }
}
