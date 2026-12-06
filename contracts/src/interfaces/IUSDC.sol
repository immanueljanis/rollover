/// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";

/// @notice The part of USDC (FiatToken v2) the vault uses: ERC-20 plus EIP-3009 `receiveWithAuthorization`.
interface IUSDC is IERC20 {
    /// @notice Moves `value` from `from` to `to` under `from`'s signed authorization.
    /// @dev Reverts unless the caller is `to`. Thus only the payee can submit the authorization, and a sale
    ///      cannot settle around the vault's checks (design D3).
    function receiveWithAuthorization(
        address from,
        address to,
        uint256 value,
        uint256 validAfter,
        uint256 validBefore,
        bytes32 nonce,
        uint8 v,
        bytes32 r,
        bytes32 s
    ) external;
}
