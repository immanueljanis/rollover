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
    /// @notice The owners' selling rules for an epoch.
    /// @param minReserveBps Share of epoch capacity, in basis points, that can never be sold.
    /// @param floorPerUnit Lowest price per capacity unit, in USDC base units (6 decimals).
    struct Policy {
        uint16 minReserveBps;
        uint128 floorPerUnit;
    }

    /// @dev Shares carry 6 extra decimals so the first-depositor inflation attack costs 10^6 times
    ///      what it can steal (design D2).
    uint8 private constant DECIMALS_OFFSET = 6;

    uint16 private constant MAX_BPS = 10_000;

    /// @notice Timestamp at which epoch 0 starts (the deployment time).
    uint256 public immutable genesis;

    /// @notice Seconds per epoch. Capacity resets at every epoch boundary (design D4).
    uint64 public immutable epochLength;

    /// @notice Capacity units that one whole CAP grants per epoch.
    uint256 public immutable unitsPerToken;

    /// @dev 10 ** CAP decimals, so `capacity` works in whole tokens.
    uint256 private immutable capUnit;

    /// @notice The planning agent. It may only open windows, settle sales and compound; no function lets it
    ///         move vault assets anywhere else (design D9).
    address public agent;

    /// @notice First epoch of `scheduledPolicy`; 0 while nothing is scheduled.
    uint256 public scheduledPolicyEpoch;

    Policy private activePolicy;
    Policy private scheduledPolicy;

    event AgentSet(address indexed agent);
    event PolicyScheduled(uint256 indexed fromEpoch, uint16 minReserveBps, uint128 floorPerUnit);

    error ZeroAddress();
    error InvalidEpochLength();
    error InvalidUnitsPerToken();
    error InvalidMinReserveBps();

    /// @param cap The capacity token the vault pools.
    /// @param admin The policy admin.
    /// @param agent_ The planning agent.
    /// @param epochLength_ Seconds per epoch.
    /// @param unitsPerToken_ Capacity units one whole CAP grants per epoch.
    /// @param policy The selling rules from epoch 0.
    constructor(
        IERC20Metadata cap,
        address admin,
        address agent_,
        uint64 epochLength_,
        uint256 unitsPerToken_,
        Policy memory policy
    ) ERC20("Rollover CAP", "rCAP") ERC4626(cap) Ownable(admin) {
        if (epochLength_ == 0) revert InvalidEpochLength();
        if (unitsPerToken_ == 0) revert InvalidUnitsPerToken();
        _checkPolicy(policy);
        genesis = block.timestamp;
        epochLength = epochLength_;
        unitsPerToken = unitsPerToken_;
        _setAgent(agent_);
        activePolicy = policy;
        emit PolicyScheduled(0, policy.minReserveBps, policy.floorPerUnit);
        capUnit = 10 ** cap.decimals();
    }

    /// @notice Replaces the planning agent, for example after a key rotation.
    function setAgent(address agent_) external onlyOwner {
        _setAgent(agent_);
    }

    /// @notice Schedules `policy` from the next epoch, so the current epoch keeps the rules it started with.
    /// @dev A schedule whose first epoch has already started is promoted to active before it is replaced.
    ///      Two calls in one epoch leave only the second schedule.
    function setPolicy(Policy calldata policy) external onlyOwner {
        _checkPolicy(policy);
        uint256 epoch = currentEpoch();
        if (scheduledPolicyEpoch != 0 && epoch >= scheduledPolicyEpoch) activePolicy = scheduledPolicy;
        scheduledPolicy = policy;
        scheduledPolicyEpoch = epoch + 1;
        emit PolicyScheduled(epoch + 1, policy.minReserveBps, policy.floorPerUnit);
    }

    /// @notice The policy that governs `epoch`.
    /// @dev Exact for the current epoch and later ones. Windows keep their own copy, so past epochs are not needed.
    function policyAt(uint256 epoch) public view returns (Policy memory) {
        if (scheduledPolicyEpoch != 0 && epoch >= scheduledPolicyEpoch) return scheduledPolicy;
        return activePolicy;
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

    /// @dev The zero address would leave windows, settlement and compounding without a caller.
    function _setAgent(address agent_) private {
        if (agent_ == address(0)) revert ZeroAddress();
        agent = agent_;
        emit AgentSet(agent_);
    }

    /// @dev A reserve above 100% of capacity has no meaning.
    function _checkPolicy(Policy memory policy) private pure {
        if (policy.minReserveBps > MAX_BPS) revert InvalidMinReserveBps();
    }

    /// @dev Virtual shares for inflation-attack resistance; see `DECIMALS_OFFSET`.
    function _decimalsOffset() internal pure override returns (uint8) {
        return DECIMALS_OFFSET;
    }
}
