/// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {ERC4626} from "@openzeppelin/contracts/token/ERC20/extensions/ERC4626.sol";
import {IERC20Metadata} from "@openzeppelin/contracts/token/ERC20/extensions/IERC20Metadata.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";

/// @title RolloverVault
/// @notice Pools a perishable capacity token (CAP) and mints rCAP shares. Sales revenue is compounded into
///         more CAP, so the CAP behind each share rises over time, the way a liquid staking token's rate does.
/// @dev Redemption is plain ERC-4626: a share holder can exit at any time without any other role's approval.
contract RolloverVault is ERC4626, Ownable {
    /// @dev Shares carry 6 extra decimals so the first-depositor inflation attack costs 10^6 times
    ///      what it can steal (design D2).
    uint8 private constant DECIMALS_OFFSET = 6;

    /// @notice Timestamp at which epoch 0 starts (the deployment time).
    uint256 public immutable genesis;

    /// @notice Seconds per epoch. Capacity resets at every epoch boundary (design D4).
    uint64 public immutable epochLength;

    /// @notice Capacity units that one whole CAP grants per epoch.
    uint256 public immutable unitsPerToken;

    /// @dev 10 ** CAP decimals, so `capacity` works in whole tokens.
    uint256 private immutable capUnit;

    error InvalidEpochLength();
    error InvalidUnitsPerToken();

    /// @param cap The capacity token the vault pools.
    /// @param admin The policy admin.
    /// @param epochLength_ Seconds per epoch.
    /// @param unitsPerToken_ Capacity units one whole CAP grants per epoch.
    constructor(IERC20Metadata cap, address admin, uint64 epochLength_, uint256 unitsPerToken_)
        ERC20("Rollover CAP", "rCAP")
        ERC4626(cap)
        Ownable(admin)
    {
        if (epochLength_ == 0) revert InvalidEpochLength();
        if (unitsPerToken_ == 0) revert InvalidUnitsPerToken();
        genesis = block.timestamp;
        epochLength = epochLength_;
        unitsPerToken = unitsPerToken_;
        capUnit = 10 ** cap.decimals();
    }

    /// @notice The epoch that contains the current block.
    function currentEpoch() public view returns (uint256) {
        return (block.timestamp - genesis) / epochLength;
    }

    /// @notice Timestamp at which `epoch` starts.
    function epochStart(uint256 epoch) public view returns (uint256) {
        return genesis + epoch * epochLength;
    }

    /// @notice Capacity units the vault's current holdings grant per epoch.
    /// @dev A window fixes this value for its epoch when it opens, so later deposits do not change it.
    function capacity() public view returns (uint256) {
        return totalAssets() * unitsPerToken / capUnit;
    }

    /// @dev Virtual shares for inflation-attack resistance; see `DECIMALS_OFFSET`.
    function _decimalsOffset() internal pure override returns (uint8) {
        return DECIMALS_OFFSET;
    }
}
