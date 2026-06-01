// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import { FHE, euint64, InEuint64 } from "@fhenixprotocol/cofhe-contracts/FHE.sol";
import { IERC20 }      from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import { SafeERC20 }   from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import { SchoolTypes } from "./libraries/SchoolTypes.sol";
import { IConfidentialUSDC } from "./interfaces/IConfidentialUSDC.sol";

/// @dev Minimal interface so SchoolContract can call factory.registerLink()
interface ISchoolFactory {
    function registerLink(bytes32 linkId) external;
}

/**
 * @title SchoolContract
 * @notice Per-school confidential payment contract deployed by SchoolFactory.
 *
 * Privacy model (CoFHE coprocessor on Arbitrum Sepolia):
 *   Encrypted values (euint64) are handles pointing to ciphertexts managed by
 *   the CoFHE coprocessor. The ACL contract ensures a handle is usable only by
 *   addresses that have been explicitly granted permission.
 *
 *   After every encrypted write the contract calls:
 *     FHE.allowThis(handle)            contract retains access for future ops
 *     FHE.allow(handle, admin)         admin can decrypt via cofhe SDK
 *     FHE.allow(handle, parentWallet)  parent can see their own data
 *
 * Reading encrypted values (client side):
 *   View functions return raw handles. Decrypt with the cofhe SDK:
 *     const handle  = await contract.getTreasuryBalanceHandle();
 *     const balance = await cofheClient.decrypt(handle, permit);
 *
 * isPaid logic:
 *   There is no on-chain ebool. Clients determine paid status by decrypting
 *   encAmountPaid and encAmount handles and comparing off-chain.
 *   _shadowBalance (plain uint256) tracks deposited minus withdrawn USDC for
 *   on-chain withdrawal validation without needing FHE.decrypt.
 */
contract SchoolContract {
    using SafeERC20 for IERC20;

    // -------------------------------------------------------------------------
    // Immutables
    // -------------------------------------------------------------------------

    bytes32 public immutable schoolId;
    address public immutable factory;
    IConfidentialUSDC public immutable cusdc;
    IERC20  public immutable usdc;

    // -------------------------------------------------------------------------
    // State
    // -------------------------------------------------------------------------

    string  public schoolName;
    address public admin;

    // Encrypted treasury balance handle — decrypted client-side via SDK
    euint64 private _treasuryBalance;

    // Plain shadow balance used for on-chain withdrawal validation only.
    // Incremented on every processPayment, decremented on every adminWithdraw.
    uint256 private _shadowBalance;

    mapping(bytes32 => SchoolTypes.Student)      private _students;
    bytes32[]                                    private _studentIds;
    mapping(bytes32 => SchoolTypes.FeeSchedule)  private _feeSchedules;
    mapping(bytes32 => SchoolTypes.PaymentOrder) private _paymentOrders;
    mapping(bytes32 => bytes32[])                private _studentFees;
    uint256 private _nonce;

    // -------------------------------------------------------------------------
    // Events
    // -------------------------------------------------------------------------

    event StudentAdded(bytes32 indexed studentId, address indexed parentWallet);
    event StudentDeactivated(bytes32 indexed studentId);
    event ParentUpdated(bytes32 indexed studentId, address indexed newParent);
    event FeeScheduled(bytes32 indexed feeId, bytes32 indexed studentId, SchoolTypes.FeeCategory category);
    event FeeDeactivated(bytes32 indexed feeId);
    event PaymentLinkCreated(bytes32 indexed linkId, bytes32 indexed feeId, uint32 expiresAt);
    event PaymentLinkDeactivated(bytes32 indexed linkId);
    event PaymentProcessed(bytes32 indexed linkId, bytes32 indexed feeId, address indexed payer);
    event AdminWithdrawal(address indexed recipient, uint256 amount);
    event AdminTransferred(address indexed oldAdmin, address indexed newAdmin);

    // -------------------------------------------------------------------------
    // Errors
    // -------------------------------------------------------------------------

    error NotAdmin();
    error NotParent();
    error StudentNotFound();
    error StudentAlreadyExists();
    error StudentInactive();
    error FeeNotFound();
    error LinkNotFound();
    error LinkExpired();
    error LinkInactive();
    error InsufficientTreasuryBalance();
    error ZeroAmount();
    error InvalidDeadline();
    error InvalidAddress();

    // -------------------------------------------------------------------------
    // Modifiers
    // -------------------------------------------------------------------------

    modifier onlyAdmin() {
        if (msg.sender != admin) revert NotAdmin();
        _;
    }

    modifier studentExists(bytes32 studentId) {
        if (_students[studentId].parentWallet == address(0)) revert StudentNotFound();
        if (!_students[studentId].isActive)                  revert StudentInactive();
        _;
    }

    // -------------------------------------------------------------------------
    // Constructor
    // -------------------------------------------------------------------------

    constructor(
        bytes32       _schoolId,
        string memory _schoolName,
        address       _admin,
        address       _factory,
        address       _cusdc,
        address       _usdc
    ) {
        if (_admin == address(0) || _cusdc == address(0) || _usdc == address(0))
            revert InvalidAddress();

        schoolId   = _schoolId;
        schoolName = _schoolName;
        admin      = _admin;
        factory    = _factory;
        cusdc      = IConfidentialUSDC(_cusdc);
        usdc       = IERC20(_usdc);

        // Initialise encrypted treasury at zero; grant ACL access to this contract and admin
        _treasuryBalance = FHE.asEuint64(uint64(0));
        FHE.allowThis(_treasuryBalance);
        FHE.allow(_treasuryBalance, _admin);
    }

    // =========================================================================
    // ADMIN: Student Management
    // =========================================================================

    function addStudent(bytes32 studentId, address parentWallet) external onlyAdmin {
        if (parentWallet == address(0))                       revert InvalidAddress();
        if (_students[studentId].parentWallet != address(0)) revert StudentAlreadyExists();

        _students[studentId] = SchoolTypes.Student({
            parentWallet: parentWallet,
            isActive:     true,
            registeredAt: block.timestamp
        });
        _studentIds.push(studentId);
        emit StudentAdded(studentId, parentWallet);
    }

    /**
     * @notice Batch-register students for CSV / upload onboarding.
     * Silently skips already-registered IDs.
     */
    function addStudentsBatch(
        bytes32[] calldata studentIds,
        address[] calldata parentWallets
    ) external onlyAdmin {
        uint256 len = studentIds.length;
        for (uint256 i = 0; i < len; ) {
            bytes32 sid    = studentIds[i];
            address parent = parentWallets[i];
            if (parent != address(0) && _students[sid].parentWallet == address(0)) {
                _students[sid] = SchoolTypes.Student({
                    parentWallet: parent,
                    isActive:     true,
                    registeredAt: block.timestamp
                });
                _studentIds.push(sid);
                emit StudentAdded(sid, parent);
            }
            unchecked { ++i; }
        }
    }

    function deactivateStudent(bytes32 studentId) external onlyAdmin {
        if (_students[studentId].parentWallet == address(0)) revert StudentNotFound();
        _students[studentId].isActive = false;
        emit StudentDeactivated(studentId);
    }

    function updateParentWallet(bytes32 studentId, address newParent)
        external onlyAdmin studentExists(studentId)
    {
        if (newParent == address(0)) revert InvalidAddress();
        _students[studentId].parentWallet = newParent;
        emit ParentUpdated(studentId, newParent);
    }

    // =========================================================================
    // ADMIN: Fee Scheduling
    // =========================================================================

    /**
     * @notice Schedule an encrypted fee for a student.
     * encAmount is produced client-side using the cofhe SDK encrypt_uint64.
     * FHE.allow is granted to this contract, admin, and parent on all handles.
     */
    function scheduleFee(
        bytes32                 studentId,
        InEuint64 calldata      encAmount,
        SchoolTypes.FeeCategory category,
        uint32                  deadline
    ) external onlyAdmin studentExists(studentId) returns (bytes32 feeId) {
        if (deadline <= uint32(block.timestamp)) revert InvalidDeadline();

        feeId = _generateId(studentId, ++_nonce);
        address parentWallet = _students[studentId].parentWallet;

        euint64 encAmt  = FHE.asEuint64(encAmount);
        euint64 encZero = FHE.asEuint64(uint64(0));

        FHE.allowThis(encAmt);  FHE.allow(encAmt,  admin); FHE.allow(encAmt,  parentWallet);
        FHE.allowThis(encZero); FHE.allow(encZero, admin); FHE.allow(encZero, parentWallet);

        _feeSchedules[feeId] = SchoolTypes.FeeSchedule({
            studentId:     studentId,
            encAmount:     encAmt,
            encAmountPaid: encZero,
            category:      category,
            deadline:      deadline,
            isActive:      true,
            createdAt:     block.timestamp
        });

        _studentFees[studentId].push(feeId);
        emit FeeScheduled(feeId, studentId, category);
    }

    function deactivateFee(bytes32 feeId) external onlyAdmin {
        if (!_feeSchedules[feeId].isActive) revert FeeNotFound();
        _feeSchedules[feeId].isActive = false;
        emit FeeDeactivated(feeId);
    }

    // =========================================================================
    // ADMIN: Payment Links
    // =========================================================================

    function createPaymentLink(bytes32 feeId, uint32 expiresAt)
        external onlyAdmin returns (bytes32 linkId)
    {
        if (!_feeSchedules[feeId].isActive) revert FeeNotFound();

        linkId = _generateId(feeId, ++_nonce);
        _paymentOrders[linkId] = SchoolTypes.PaymentOrder({
            studentId: _feeSchedules[feeId].studentId,
            feeId:     feeId,
            expiresAt: expiresAt,
            isActive:  true
        });

        // Register with factory so Quick Pay can resolve linkId → this contract
        if (factory != address(0)) {
            ISchoolFactory(factory).registerLink(linkId);
        }

        emit PaymentLinkCreated(linkId, feeId, expiresAt);
    }

    function deactivatePaymentLink(bytes32 linkId) external onlyAdmin {
        if (!_paymentOrders[linkId].isActive) revert LinkNotFound();
        _paymentOrders[linkId].isActive = false;
        emit PaymentLinkDeactivated(linkId);
    }

    // =========================================================================
    // PARENT: Payment
    // =========================================================================

    /**
     * @notice Pay a fee using a payment link. Partial payments are supported —
     * call again on the same linkId until the full amount is covered.
     *
     * Steps:
     *   1. Validate link, expiry, and caller.
     *   2. Pull USDC from parent into this contract.
     *   3. Transfer USDC to cUSDC, call wrap() to get a euint64 handle.
     *   4. Add encrypted amount to treasury and fee.encAmountPaid.
     *   5. Increment _shadowBalance for plain withdrawal accounting.
     *   6. Refresh FHE.allowThis and FHE.allow on all updated handles.
     */
    function processPayment(bytes32 linkId, uint256 usdcAmount) external {
        if (usdcAmount == 0) revert ZeroAmount();

        SchoolTypes.PaymentOrder storage order = _paymentOrders[linkId];
        if (!order.isActive)                                            revert LinkInactive();
        if (order.expiresAt != 0 && block.timestamp > order.expiresAt) revert LinkExpired();

        SchoolTypes.Student storage student = _students[order.studentId];
        if (student.parentWallet != msg.sender)                         revert NotParent();

        SchoolTypes.FeeSchedule storage fee = _feeSchedules[order.feeId];
        if (!fee.isActive)                                              revert FeeNotFound();

        address parentWallet = student.parentWallet;

        // Pull USDC from parent into this contract
        usdc.safeTransferFrom(msg.sender, address(this), usdcAmount);

        // Wrap USDC to encrypted euint64 via cUSDC
        euint64 encPaid = _wrapForTreasury(usdcAmount);

        // Update encrypted treasury balance
        _treasuryBalance = FHE.add(_treasuryBalance, encPaid);
        FHE.allowThis(_treasuryBalance);
        FHE.allow(_treasuryBalance, admin);

        // Update encrypted fee paid amount
        fee.encAmountPaid = FHE.add(fee.encAmountPaid, encPaid);
        FHE.allowThis(fee.encAmountPaid);
        FHE.allow(fee.encAmountPaid, admin);
        FHE.allow(fee.encAmountPaid, parentWallet);

        // Update plain shadow balance for withdrawal validation
        _shadowBalance += usdcAmount;

        emit PaymentProcessed(linkId, order.feeId, msg.sender);
    }

    // =========================================================================
    // ADMIN: Treasury
    // =========================================================================

    /**
     * @notice Returns the encrypted treasury balance handle.
     * Decrypt client-side using the cofhe SDK:
     *   const handle  = await contract.getTreasuryBalanceHandle();
     *   const balance = await cofheClient.decrypt(handle, permit);
     */
    function getTreasuryBalanceHandle() external view onlyAdmin returns (euint64) {
        return _treasuryBalance;
    }

    /**
     * @notice Returns the plain shadow balance for quick on-chain reference.
     * This equals total USDC deposited minus total USDC withdrawn.
     */
    function getShadowBalance() external view onlyAdmin returns (uint256) {
        return _shadowBalance;
    }

    /**
     * @notice Withdraw plain USDC from the treasury.
     * Admin reads their balance off-chain first, then supplies the plain amount.
     * On-chain validation uses _shadowBalance — no FHE.decrypt needed.
     */
    function adminWithdraw(uint256 amount, address recipient) external onlyAdmin {
        if (amount == 0)                    revert ZeroAmount();
        if (recipient == address(0))        revert InvalidAddress();
        if (amount > _shadowBalance)        revert InsufficientTreasuryBalance();

        _shadowBalance -= amount;

        // Deduct from encrypted treasury (no on-chain decryption required)
        euint64 encAmount = FHE.asEuint64(uint64(amount));
        _treasuryBalance  = FHE.sub(_treasuryBalance, encAmount);
        FHE.allowThis(_treasuryBalance);
        FHE.allow(_treasuryBalance, admin);

        cusdc.unwrap(amount, recipient);
        emit AdminWithdrawal(recipient, amount);
    }

    // =========================================================================
    // PARENT: Direct Payment (no link required)
    // =========================================================================

    /**
     * @notice Pay a fee directly — no payment link needed.
     *         msg.sender must be the registered parent for the fee's student.
     *         Identical processing to processPayment() but skips linkId validation.
     */
    function payDirect(bytes32 feeId, uint256 usdcAmount) external {
        if (usdcAmount == 0) revert ZeroAmount();

        SchoolTypes.FeeSchedule storage fee = _feeSchedules[feeId];
        if (!fee.isActive) revert FeeNotFound();

        SchoolTypes.Student storage student = _students[fee.studentId];
        if (student.parentWallet != msg.sender) revert NotParent();

        address parentWallet = student.parentWallet;

        usdc.safeTransferFrom(msg.sender, address(this), usdcAmount);
        euint64 encPaid = _wrapForTreasury(usdcAmount);

        _treasuryBalance = FHE.add(_treasuryBalance, encPaid);
        FHE.allowThis(_treasuryBalance);
        FHE.allow(_treasuryBalance, admin);

        fee.encAmountPaid = FHE.add(fee.encAmountPaid, encPaid);
        FHE.allowThis(fee.encAmountPaid);
        FHE.allow(fee.encAmountPaid, admin);
        FHE.allow(fee.encAmountPaid, parentWallet);

        _shadowBalance += usdcAmount;

        // bytes32(0) as linkId marks a direct payment in event logs
        emit PaymentProcessed(bytes32(0), feeId, msg.sender);
    }

    // =========================================================================
    // PARENT: Fee amount handles (client decrypts via @cofhe/sdk)
    // =========================================================================

    /**
     * @notice Returns encrypted handles for the parent's fee amounts.
     *         The parent wallet must have been granted FHE.allow access
     *         in scheduleFee() and processPayment().
     *         Handles are decrypted client-side using the cofhe SDK.
     */
    function getMyFeeHandles(bytes32 feeId)
        external view
        returns (euint64 totalHandle, euint64 paidHandle)
    {
        SchoolTypes.FeeSchedule storage fee = _feeSchedules[feeId];
        if (!fee.isActive) revert FeeNotFound();
        if (_students[fee.studentId].parentWallet != msg.sender) revert NotParent();
        return (fee.encAmount, fee.encAmountPaid);
    }

    // =========================================================================
    // ADMIN: Fee handles (client decrypts via @cofhe/sdk)
    // =========================================================================

    /**
     * @notice Returns encrypted handles for a fee schedule.
     *         Admin decrypts client-side using the cofhe SDK.
     */
    function getFeeHandles(bytes32 feeId)
        external view onlyAdmin
        returns (euint64 totalHandle, euint64 paidHandle)
    {
        SchoolTypes.FeeSchedule storage fee = _feeSchedules[feeId];
        if (!fee.isActive) revert FeeNotFound();
        return (fee.encAmount, fee.encAmountPaid);
    }

    // =========================================================================
    // PUBLIC / ADMIN: Non-sensitive Reads
    // =========================================================================

    function getStudent(bytes32 studentId)
        external view returns (SchoolTypes.Student memory)
    {
        return _students[studentId];
    }

    function getStudentFeeIds(bytes32 studentId)
        external view onlyAdmin returns (bytes32[] memory)
    {
        return _studentFees[studentId];
    }

    function getFeeMetadata(bytes32 feeId) external view returns (
        bytes32 studentId,
        SchoolTypes.FeeCategory category,
        uint32  deadline,
        bool    isActive,
        uint256 createdAt
    ) {
        SchoolTypes.FeeSchedule storage fee = _feeSchedules[feeId];
        return (fee.studentId, fee.category, fee.deadline, fee.isActive, fee.createdAt);
    }

    function getPaymentOrder(bytes32 linkId)
        external view returns (SchoolTypes.PaymentOrder memory)
    {
        return _paymentOrders[linkId];
    }

    function getAllStudentIds()
        external view onlyAdmin returns (bytes32[] memory)
    {
        return _studentIds;
    }

    // =========================================================================
    // ADMIN: Management
    // =========================================================================

    function transferAdmin(address newAdmin) external onlyAdmin {
        if (newAdmin == address(0)) revert InvalidAddress();
        // Grant new admin ACL access to the current treasury handle
        FHE.allow(_treasuryBalance, newAdmin);
        emit AdminTransferred(admin, newAdmin);
        admin = newAdmin;
    }

    // =========================================================================
    // Internal
    // =========================================================================

    function _wrapForTreasury(uint256 amount) internal returns (euint64) {
        usdc.safeTransfer(address(cusdc), amount);
        return cusdc.wrap(amount);
    }

    function _generateId(bytes32 seed, uint256 nonce) internal view returns (bytes32) {
        return keccak256(abi.encodePacked(schoolId, seed, nonce, block.timestamp));
    }
}
