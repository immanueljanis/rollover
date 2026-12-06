/// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Test} from "forge-std/Test.sol";
import {CapToken} from "../../src/CapToken.sol";
import {RolloverVault} from "../../src/RolloverVault.sol";
import {MockUSDC} from "../mocks/MockUSDC.sol";

/// @notice Shared setup for vault tests: a CAP token, a vault, an admin, the planning agent and two capacity owners.
abstract contract VaultFixture is Test {
    uint64 internal constant EPOCH_LENGTH = 60;
    uint256 internal constant UNITS_PER_TOKEN = 10;
    uint16 internal constant MIN_RESERVE_BPS = 4_000;
    uint128 internal constant FLOOR_PER_UNIT = 5_000;

    CapToken internal cap;
    MockUSDC internal usdc;
    RolloverVault internal vault;

    address internal admin = makeAddr("admin");
    address internal agent = makeAddr("agent");
    address internal ownerA = makeAddr("ownerA");
    address internal ownerB = makeAddr("ownerB");

    function setUp() public virtual {
        cap = new CapToken(admin);
        usdc = new MockUSDC();
        vault = _newVault(EPOCH_LENGTH, UNITS_PER_TOKEN);
    }

    /// @notice Deploys a vault with the fixture's tokens, admin, agent and policy; tests vary only the clock
    ///         settings.
    function _newVault(uint64 epochLength, uint256 unitsPerToken) internal returns (RolloverVault) {
        return new RolloverVault(
            cap, usdc, admin, agent, epochLength, unitsPerToken, _policy(MIN_RESERVE_BPS, FLOOR_PER_UNIT)
        );
    }

    /// @notice Builds a policy value.
    function _policy(uint16 minReserveBps, uint128 floorPerUnit) internal pure returns (RolloverVault.Policy memory) {
        return RolloverVault.Policy({minReserveBps: minReserveBps, floorPerUnit: floorPerUnit});
    }

    /// @notice Mints `amount` CAP to `owner` and deposits all of it; returns the shares minted.
    function _deposit(address owner, uint256 amount) internal returns (uint256 shares) {
        vm.prank(admin);
        cap.mint(owner, amount);
        vm.startPrank(owner);
        assertTrue(cap.approve(address(vault), amount));
        shares = vault.deposit(amount, owner);
        vm.stopPrank();
    }

    /// @notice Redeems `shares` owned by `owner`, sent by `caller`, paying CAP to `caller`.
    function _redeemAs(address caller, uint256 shares, address owner) internal returns (uint256 assets) {
        vm.prank(caller);
        assets = vault.redeem(shares, caller, owner);
    }

    /// @notice Sends CAP straight to the vault, which is how compounding raises the exchange rate.
    function _addCapToVault(uint256 amount) internal {
        vm.prank(admin);
        cap.mint(address(vault), amount);
    }

    /// @notice Opens the sell window for `epoch` as the agent.
    function _openWindow(uint256 epoch, uint256 reserve, uint256 sellable, uint256 startPrice) internal {
        vm.prank(agent);
        vault.openWindow(epoch, reserve, sellable, startPrice);
    }

    /// @notice Moves the clock to the first second of `epoch`.
    function _warpToEpoch(uint256 epoch) internal {
        vm.warp(vault.epochStart(epoch));
    }

    /// @notice One whole rCAP share in base units.
    function _oneShare() internal view returns (uint256) {
        return 10 ** vault.decimals();
    }
}
