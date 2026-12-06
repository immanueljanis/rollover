/// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {RolloverVault} from "../src/RolloverVault.sol";
import {VaultFixture} from "./utils/VaultFixture.sol";

/// @notice Epochs tick from deployment time, and capacity follows the vault's CAP holdings.
contract RolloverVaultEpochTest is VaultFixture {
    function test_EpochZeroStartsAtGenesis() public view {
        assertEq(vault.currentEpoch(), 0);
        assertEq(vault.epochStart(0), vault.genesis());
    }

    function test_EpochAdvancesAtEachBoundary() public {
        uint256 start = vault.epochStart(7);

        vm.warp(start);
        assertEq(vault.currentEpoch(), 7);
        vm.warp(start + EPOCH_LENGTH - 1);
        assertEq(vault.currentEpoch(), 7);
        vm.warp(start + EPOCH_LENGTH);
        assertEq(vault.currentEpoch(), 8);
    }

    function testFuzz_CurrentEpochContainsNow(uint32 elapsed) public {
        vm.warp(vault.genesis() + elapsed);
        uint256 epoch = vault.currentEpoch();

        assertLe(vault.epochStart(epoch), block.timestamp);
        assertGt(vault.epochStart(epoch + 1), block.timestamp);
    }

    function test_CapacityIsHoldingsTimesUnitsPerToken() public {
        _deposit(ownerA, 10 ether);
        assertEq(vault.capacity(), 100);

        _addCapToVault(1 ether);
        assertEq(vault.capacity(), 110);
    }

    function test_RevertWhen_EpochLengthIsZero() public {
        vm.expectRevert(RolloverVault.InvalidEpochLength.selector);
        new RolloverVault(cap, admin, 0, UNITS_PER_TOKEN, _policy(MIN_RESERVE_BPS, FLOOR_PER_UNIT));
    }

    function test_RevertWhen_UnitsPerTokenIsZero() public {
        vm.expectRevert(RolloverVault.InvalidUnitsPerToken.selector);
        new RolloverVault(cap, admin, EPOCH_LENGTH, 0, _policy(MIN_RESERVE_BPS, FLOOR_PER_UNIT));
    }
}
