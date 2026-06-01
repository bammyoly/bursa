// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import { Ownable }          from "@openzeppelin/contracts/access/Ownable.sol";
import { SchoolContract }   from "./SchoolContract.sol";
import { ConfidentialUSDC } from "./ConfidentialUSDC.sol";

/**
 * @title SchoolFactory
 * @notice Entry point for the SchoolPay system.
 *         Deploys one SchoolContract per school and wires it to the shared
 *         ConfidentialUSDC wrapper.
 *
 *  Ownership
 *  ─────────
 *  The factory deployer (platform operator) is the Ownable owner.
 *  The factory is also set as owner of ConfidentialUSDC so it can
 *  authorize/revoke school contracts.
 *
 *  Each school gets its own isolated contract (separate treasury, student
 *  registry, and fee schedules). Schools cannot access each other's data.
 *
 *  Deployment Order
 *  ────────────────
 *  1. Deploy USDC (or use existing Circle USDC address).
 *  2. Deploy ConfidentialUSDC(usdc, factoryAddress).
 *  3. Deploy SchoolFactory(cusdcAddress, usdcAddress).
 *  4. Call factory.createSchool(...) for each school.
 */
contract SchoolFactory is Ownable {

    // ─── Immutables ───────────────────────────────────────────────────────────

    ConfidentialUSDC public immutable cusdc;
    address          public immutable usdc;

    // ─── State ────────────────────────────────────────────────────────────────

    /// @notice schoolId → SchoolContract address.
    mapping(bytes32 => address) public schools;

    /// @notice SchoolContract address → registered flag (for registerLink auth).
    mapping(address => bool) public isRegisteredSchool;

    /// @notice linkId → SchoolContract address — enables Quick Pay link resolution.
    mapping(bytes32 => address) public linkSchool;

    /// @notice Ordered list of all deployed school contract addresses.
    address[] public allSchools;

    // ─── Events ───────────────────────────────────────────────────────────────

    event SchoolCreated(
        bytes32 indexed schoolId,
        address indexed schoolContract,
        address indexed admin,
        string          name
    );

    event SchoolRevoked(bytes32 indexed schoolId, address indexed schoolContract);

    // ─── Errors ───────────────────────────────────────────────────────────────

    error SchoolAlreadyExists();
    error SchoolNotFound();
    error InvalidAddress();
    error NotRegisteredSchool();

    // ─── Constructor ──────────────────────────────────────────────────────────

    /**
     * @param _cusdc  Address of the already-deployed ConfidentialUSDC contract.
     * @param _usdc   Address of Circle USDC ERC-20.
     */
    constructor(address _cusdc, address _usdc) Ownable(msg.sender) {
        if (_cusdc == address(0) || _usdc == address(0)) revert InvalidAddress();
        cusdc = ConfidentialUSDC(_cusdc);
        usdc  = _usdc;
    }

    // ─── Core ─────────────────────────────────────────────────────────────────

    /**
     * @notice Deploy a new SchoolContract.
     *         Anyone can create a school — the caller becomes the admin.
     *         School IDs are first-come-first-served; a taken ID reverts.
     *
     * @param schoolId  keccak256 of your school code (hashed client-side).
     * @param name      Human-readable school name stored on the contract.
     * @return addr     Address of the deployed SchoolContract.
     */
    function createSchool(
        bytes32         schoolId,
        string calldata name
    ) external returns (address addr) {
        if (schools[schoolId] != address(0)) revert SchoolAlreadyExists();

        SchoolContract school = new SchoolContract(
            schoolId,
            name,
            msg.sender,   // caller becomes the school admin
            address(this), // factory address for link registration
            address(cusdc),
            usdc
        );
        addr = address(school);

        schools[schoolId]           = addr;
        isRegisteredSchool[addr]    = true;
        allSchools.push(addr);

        cusdc.authorizeCaller(addr);

        emit SchoolCreated(schoolId, addr, msg.sender, name);
    }

    /**
     * @notice Called by a SchoolContract when it creates a payment link.
     *         Maps the linkId to the school address so Quick Pay can resolve
     *         a bare linkId to the correct contract without knowing the school code.
     *
     * @dev Only callable by contracts registered via createSchool().
     */
    function registerLink(bytes32 linkId) external {
        if (!isRegisteredSchool[msg.sender]) revert NotRegisteredSchool();
        linkSchool[linkId] = msg.sender;
    }

    /**
     * @notice Revoke a school contract's authorization on cUSDC.
     *         Does NOT delete the school's on-chain data; it only prevents
     *         future payments and withdrawals.
     *
     * @dev    Use this if a school is removed from the platform.
     *         The school contract itself is not self-destructed.
     */
    function revokeSchool(bytes32 schoolId) external onlyOwner {
        address addr = schools[schoolId];
        if (addr == address(0)) revert SchoolNotFound();

        cusdc.revokeCaller(addr);

        emit SchoolRevoked(schoolId, addr);
    }

    // ─── Views ────────────────────────────────────────────────────────────────

    /**
     * @notice Resolve a schoolId to its SchoolContract address.
     */
    function getSchool(bytes32 schoolId) external view returns (address) {
        address addr = schools[schoolId];
        if (addr == address(0)) revert SchoolNotFound();
        return addr;
    }

    /**
     * @notice Total number of school contracts deployed.
     */
    function totalSchools() external view returns (uint256) {
        return allSchools.length;
    }

    /**
     * @notice Paginated retrieval of school contract addresses.
     * @param offset  Starting index.
     * @param limit   Maximum number of addresses to return.
     */
    function getSchoolsPaginated(uint256 offset, uint256 limit)
        external view returns (address[] memory result)
    {
        uint256 total = allSchools.length;
        if (offset >= total) return new address[](0);

        uint256 end = offset + limit;
        if (end > total) end = total;

        result = new address[](end - offset);
        for (uint256 i = offset; i < end; ) {
            result[i - offset] = allSchools[i];
            unchecked { ++i; }
        }
    }
}
