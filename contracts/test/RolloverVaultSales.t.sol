/// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Vm} from "forge-std/Vm.sol";
import {RolloverVault} from "../src/RolloverVault.sol";
import {MockUSDC} from "./mocks/MockUSDC.sol";
import {VaultFixture} from "./utils/VaultFixture.sol";

/// @notice Buyer payments settle into the vault through the vault, count against the window, and respect the
///         floor. The epoch 0 window has 45 sellable units and the floor is 5_000 per unit.
contract RolloverVaultSalesTest is VaultFixture {
    uint256 private constant SELLABLE = 45;

    function setUp() public override {
        super.setUp();
        _deposit(ownerA, 10 ether);
        _openWindow(0, 55, SELLABLE, 6_000);
    }

    function test_SaleWithinWindow() public {
        _settle(_batch(_sale(0, 44, 44 * FLOOR_PER_UNIT)));
        RolloverVault.Sale[] memory last = _batch(_sale(0, 1, 6_000));

        vm.recordLogs();
        _settle(last);
        Vm.Log[] memory logs = vm.getRecordedLogs();

        assertEq(logs[0].emitter, address(vault));
        assertEq(logs[0].topics[0], RolloverVault.SaleSettled.selector);
        assertEq(uint256(logs[0].topics[1]), 0);
        assertEq(address(uint160(uint256(logs[0].topics[2]))), buyer);
        assertEq(logs[0].data, abi.encode(uint256(1), uint256(6_000)));

        assertEq(vault.windowOf(0).sold, SELLABLE);
        assertEq(usdc.balanceOf(address(vault)), 44 * FLOOR_PER_UNIT + 6_000);
        assertEq(usdc.balanceOf(buyer), BUYER_USDC - 44 * FLOOR_PER_UNIT - 6_000);
    }

    function test_SaleAtExactlyTheFloorSettles() public {
        _settle(_batch(_sale(0, 2, 2 * FLOOR_PER_UNIT)));

        assertEq(vault.windowOf(0).sold, 2);
    }

    function test_RevertWhen_WindowSoldOut() public {
        _settle(_batch(_sale(0, SELLABLE, SELLABLE * FLOOR_PER_UNIT)));
        RolloverVault.Sale[] memory extra = _batch(_sale(0, 1, FLOOR_PER_UNIT));
        uint256 buyerBefore = usdc.balanceOf(buyer);

        vm.prank(agent);
        vm.expectRevert(RolloverVault.WindowSoldOut.selector);
        vault.settleSales(extra);

        assertEq(usdc.balanceOf(buyer), buyerBefore);
        assertEq(vault.windowOf(0).sold, SELLABLE);
    }

    function test_RevertWhen_AuthorizationPaysSomeoneElse() public {
        RolloverVault.Sale[] memory sales = _batch(_saleTo(ownerB, 0, 1, FLOOR_PER_UNIT));

        vm.prank(agent);
        vm.expectRevert(MockUSDC.InvalidSignature.selector);
        vault.settleSales(sales);

        assertEq(vault.windowOf(0).sold, 0);
        assertEq(usdc.balanceOf(buyer), BUYER_USDC);
    }

    /// @dev 0.008 USDC for 2 units is 0.004 per unit, below the 0.005 floor.
    function test_RevertWhen_SaleBelowFloor() public {
        RolloverVault.Sale[] memory sales = _batch(_sale(0, 2, 8_000));

        vm.prank(agent);
        vm.expectRevert(RolloverVault.BelowFloor.selector);
        vault.settleSales(sales);

        assertEq(usdc.balanceOf(buyer), BUYER_USDC);
        assertEq(usdc.balanceOf(address(vault)), 0);
    }

    function test_RevertWhen_AuthorizationIsReplayed() public {
        RolloverVault.Sale[] memory sales = _batch(_sale(0, 1, FLOOR_PER_UNIT));
        _settle(sales);

        vm.prank(agent);
        vm.expectRevert(MockUSDC.AuthorizationUsed.selector);
        vault.settleSales(sales);

        assertEq(vault.windowOf(0).sold, 1);
    }

    function test_RevertWhen_EpochHasNoWindow() public {
        _warpToEpoch(1);
        RolloverVault.Sale[] memory sales = _batch(_sale(1, 1, FLOOR_PER_UNIT));

        vm.prank(agent);
        vm.expectRevert(RolloverVault.WindowSoldOut.selector);
        vault.settleSales(sales);
    }

    function test_RevertWhen_NonAgentSettles() public {
        RolloverVault.Sale[] memory sales = _batch(_sale(0, 1, FLOOR_PER_UNIT));

        vm.prank(buyer);
        vm.expectRevert(RolloverVault.NotAgent.selector);
        vault.settleSales(sales);
    }
}
