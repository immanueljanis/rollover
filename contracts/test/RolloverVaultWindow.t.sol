/// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Vm} from "forge-std/Vm.sol";
import {RolloverVault} from "../src/RolloverVault.sol";
import {VaultFixture} from "./utils/VaultFixture.sol";

/// @notice The agent opens one window per epoch, and the vault refuses any window that sells into the owners'
///         reserve or below their floor. The vault holds 10 CAP, so capacity is 100 units with a 40% minimum
///         reserve and a 5_000 floor.
contract RolloverVaultWindowTest is VaultFixture {
    function setUp() public override {
        super.setUp();
        _deposit(ownerA, 10 ether);
        _warpToEpoch(6);
    }

    function test_OpensValidWindowForNextEpoch() public {
        vm.recordLogs();
        _openWindow(7, 55, 45, 6_000);
        Vm.Log[] memory logs = vm.getRecordedLogs();

        assertEq(logs.length, 1);
        assertEq(logs[0].topics[0], RolloverVault.WindowOpened.selector);
        assertEq(uint256(logs[0].topics[1]), 7);
        assertEq(logs[0].data, abi.encode(uint256(100), uint256(55), uint256(45), uint256(6_000)));

        RolloverVault.Window memory window = vault.windowOf(7);
        assertTrue(window.opened);
        assertEq(window.capacity, 100);
        assertEq(window.reserve, 55);
        assertEq(window.sellable, 45);
        assertEq(window.sold, 0);
        assertEq(window.startPrice, 6_000);
        assertEq(window.policy.minReserveBps, MIN_RESERVE_BPS);
        assertEq(window.policy.floorPerUnit, FLOOR_PER_UNIT);
    }

    function test_OpensWindowForCurrentEpoch() public {
        _openWindow(6, 40, 60, FLOOR_PER_UNIT);

        assertTrue(vault.windowOf(6).opened);
    }

    function test_CapacityIsFixedWhenWindowOpens() public {
        _openWindow(7, 55, 45, 6_000);
        _warpToEpoch(7);
        _deposit(ownerB, 5 ether);

        assertEq(vault.capacity(), 150);
        assertEq(vault.windowOf(7).capacity, 100);
    }

    function test_RevertWhen_WindowExists() public {
        _openWindow(7, 55, 45, 6_000);

        vm.prank(agent);
        vm.expectRevert(RolloverVault.WindowExists.selector);
        vault.openWindow(7, 60, 40, 6_000);
    }

    function test_RevertWhen_EpochClosed() public {
        vm.prank(agent);
        vm.expectRevert(RolloverVault.EpochClosed.selector);
        vault.openWindow(5, 55, 45, 6_000);
    }

    function test_RevertWhen_EpochTooFar() public {
        vm.prank(agent);
        vm.expectRevert(RolloverVault.EpochTooFar.selector);
        vault.openWindow(8, 55, 45, 6_000);
    }

    function test_RevertWhen_ReserveBelowMinimum() public {
        vm.prank(agent);
        vm.expectRevert(RolloverVault.OverReserve.selector);
        vault.openWindow(7, 30, 70, 6_000);
    }

    function test_RevertWhen_SellableEatsIntoReserve() public {
        vm.prank(agent);
        vm.expectRevert(RolloverVault.OverReserve.selector);
        vault.openWindow(7, 55, 46, 6_000);
    }

    function test_RevertWhen_ReserveAboveCapacity() public {
        vm.prank(agent);
        vm.expectRevert(RolloverVault.OverReserve.selector);
        vault.openWindow(7, 101, 0, 6_000);
    }

    /// @dev 40% of 101 units is 40.4, so the reserve must be at least 41.
    function test_MinimumReserveRoundsUpForOwners() public {
        _deposit(ownerB, 0.1 ether);

        vm.prank(agent);
        vm.expectRevert(RolloverVault.OverReserve.selector);
        vault.openWindow(7, 40, 61, 6_000);

        _openWindow(7, 41, 60, 6_000);
        assertEq(vault.windowOf(7).capacity, 101);
    }

    function test_RevertWhen_StartPriceBelowFloor() public {
        vm.prank(agent);
        vm.expectRevert(RolloverVault.BelowFloor.selector);
        vault.openWindow(7, 55, 45, 4_000);
    }

    function test_RevertWhen_NonAgentOpensWindow() public {
        vm.prank(admin);
        vm.expectRevert(RolloverVault.NotAgent.selector);
        vault.openWindow(7, 55, 45, 6_000);
    }
}
