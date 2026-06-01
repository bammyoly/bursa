// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import { euint64 } from "@fhenixprotocol/cofhe-contracts/FHE.sol";

/**
 * @title IConfidentialUSDC
 * @notice Interface for the FHERC-20 cUSDC wrapper contract.
 */
interface IConfidentialUSDC {
    event Wrapped(address indexed school, uint256 usdcAmount);
    event Unwrapped(address indexed school, address indexed recipient, uint256 usdcAmount);
    event CallerAuthorized(address indexed caller);
    event CallerRevoked(address indexed caller);

    error Unauthorized();
    error ZeroAmount();
    error InsufficientLocked();

    function wrap(uint256 amount) external returns (euint64);
    function unwrap(uint256 amount, address recipient) external;
    function authorizeCaller(address caller) external;
    function revokeCaller(address caller) external;
    function totalLocked() external view returns (uint256);
    function authorizedCallers(address caller) external view returns (bool);
}
