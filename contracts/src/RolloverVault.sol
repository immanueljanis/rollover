/// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {ERC4626} from "@openzeppelin/contracts/token/ERC20/extensions/ERC4626.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";

/// @title RolloverVault
/// @notice Pools a perishable capacity token (CAP) and mints rCAP shares. Sales revenue is compounded into
///         more CAP, so the CAP behind each share rises over time, the way a liquid staking token's rate does.
/// @dev Redemption is plain ERC-4626: a share holder can exit at any time without any other role's approval.
contract RolloverVault is ERC4626, Ownable {
    /// @dev Shares carry 6 extra decimals so the first-depositor inflation attack costs 10^6 times
    ///      what it can steal (design D2).
    uint8 private constant DECIMALS_OFFSET = 6;

    /// @param cap The capacity token the vault pools.
    /// @param admin The policy admin.
    constructor(IERC20 cap, address admin) ERC20("Rollover CAP", "rCAP") ERC4626(cap) Ownable(admin) {}

    /// @dev Virtual shares for inflation-attack resistance; see `DECIMALS_OFFSET`.
    function _decimalsOffset() internal pure override returns (uint8) {
        return DECIMALS_OFFSET;
    }
}
