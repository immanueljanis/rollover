/// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Vm} from "forge-std/Vm.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {RolloverVault} from "../src/RolloverVault.sol";
import {VaultFixture} from "./utils/VaultFixture.sol";

/// @notice Only the admin changes the owners' policy, and a change applies from the next epoch.
contract RolloverVaultPolicyTest is VaultFixture {
    function test_InitialPolicyAppliesFromGenesis() public view {
        _assertPolicy(vault.policyAt(0), MIN_RESERVE_BPS, FLOOR_PER_UNIT);
        assertEq(vault.scheduledPolicyEpoch(), 0);
    }

    function test_ChangeAppliesFromNextEpoch() public {
        _warpToEpoch(5);

        vm.recordLogs();
        _setPolicyAsAdmin(6_000, 7_000);
        Vm.Log[] memory logs = vm.getRecordedLogs();

        assertEq(logs.length, 1);
        assertEq(logs[0].topics[0], RolloverVault.PolicyScheduled.selector);
        assertEq(uint256(logs[0].topics[1]), 6);
        assertEq(logs[0].data, abi.encode(uint16(6_000), uint128(7_000)));
        _assertPolicy(vault.policyAt(5), MIN_RESERVE_BPS, FLOOR_PER_UNIT);
        _assertPolicy(vault.policyAt(6), 6_000, 7_000);
    }

    function test_ActivatedScheduleSurvivesTheNextChange() public {
        _warpToEpoch(5);
        _setPolicyAsAdmin(6_000, 7_000);
        _warpToEpoch(9);
        _setPolicyAsAdmin(8_000, 9_000);

        _assertPolicy(vault.policyAt(9), 6_000, 7_000);
        _assertPolicy(vault.policyAt(10), 8_000, 9_000);
    }

    function test_SecondChangeInSameEpochReplacesTheSchedule() public {
        _warpToEpoch(5);
        _setPolicyAsAdmin(6_000, 7_000);
        _setPolicyAsAdmin(5_000, 5_500);

        _assertPolicy(vault.policyAt(5), MIN_RESERVE_BPS, FLOOR_PER_UNIT);
        _assertPolicy(vault.policyAt(6), 5_000, 5_500);
    }

    function test_ChangeAfterNextWindowOpenedSkipsThatEpoch() public {
        _warpToEpoch(5);
        _openWindow(6, 0, 0, FLOOR_PER_UNIT);

        vm.recordLogs();
        _setPolicyAsAdmin(6_000, 7_000);
        Vm.Log[] memory logs = vm.getRecordedLogs();

        assertEq(uint256(logs[0].topics[1]), 7);
        _assertPolicy(vault.policyAt(6), MIN_RESERVE_BPS, FLOOR_PER_UNIT);
        _assertPolicy(vault.windowOf(6).policy, MIN_RESERVE_BPS, FLOOR_PER_UNIT);
        _assertPolicy(vault.policyAt(7), 6_000, 7_000);
    }

    /// @dev The window for epoch 6 opened under the first change. A second change replaces the schedule, but
    ///      epoch 6 must keep the rules its window opened with.
    function test_OpenWindowKeepsThePolicyItOpenedWith() public {
        _warpToEpoch(5);
        _setPolicyAsAdmin(6_000, 7_000);
        _openWindow(6, 0, 0, 7_000);
        _setPolicyAsAdmin(8_000, 9_000);

        _assertPolicy(vault.policyAt(5), MIN_RESERVE_BPS, FLOOR_PER_UNIT);
        _assertPolicy(vault.policyAt(6), 6_000, 7_000);
        _assertPolicy(vault.policyAt(7), 8_000, 9_000);

        _warpToEpoch(6);
        _assertPolicy(vault.policyAt(6), 6_000, 7_000);
    }

    function test_RevertWhen_NonAdminSetsPolicy() public {
        vm.prank(ownerA);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, ownerA));
        vault.setPolicy(_policy(0, 1));

        _assertPolicy(vault.policyAt(1), MIN_RESERVE_BPS, FLOOR_PER_UNIT);
    }

    function test_RevertWhen_ReserveAboveFullCapacity() public {
        vm.prank(admin);
        vm.expectRevert(RolloverVault.InvalidMinReserveBps.selector);
        vault.setPolicy(_policy(10_001, FLOOR_PER_UNIT));
    }

    function _setPolicyAsAdmin(uint16 minReserveBps, uint128 floorPerUnit) private {
        vm.prank(admin);
        vault.setPolicy(_policy(minReserveBps, floorPerUnit));
    }

    function _assertPolicy(RolloverVault.Policy memory actual, uint16 minReserveBps, uint128 floorPerUnit)
        private
        pure
    {
        assertEq(actual.minReserveBps, minReserveBps);
        assertEq(actual.floorPerUnit, floorPerUnit);
    }
}
