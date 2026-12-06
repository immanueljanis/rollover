/// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {RolloverVault} from "../src/RolloverVault.sol";
import {VaultFixture} from "./utils/VaultFixture.sol";

/// @notice A settlement batch is all-or-nothing, and it may still settle the epoch that just ended. The epoch 0
///         window has 45 sellable units and the floor is 5_000 per unit.
contract RolloverVaultBatchTest is VaultFixture {
    uint256 private constant SELLABLE = 45;
    uint256 private constant PRICE = 6_000;

    function setUp() public override {
        super.setUp();
        _deposit(ownerA, 10 ether);
        _openWindow(0, 55, SELLABLE, PRICE);
    }

    function test_BatchSettlesEverySale() public {
        _settle(_fiveSales(3, 3 * PRICE));

        assertEq(vault.windowOf(0).sold, 15);
        assertEq(usdc.balanceOf(address(vault)), 15 * PRICE);
    }

    function test_RevertWhen_OneSaleInBatchIsBelowFloor() public {
        RolloverVault.Sale[] memory sales = _fiveSales(3, 3 * PRICE);
        sales[3] = _sale(0, 3, 3 * FLOOR_PER_UNIT / 2);

        vm.prank(agent);
        vm.expectRevert(RolloverVault.BelowFloor.selector);
        vault.settleSales(sales);

        assertEq(vault.windowOf(0).sold, 0);
        assertEq(usdc.balanceOf(address(vault)), 0);
        assertEq(usdc.balanceOf(buyer), BUYER_USDC);
    }

    function test_RevertWhen_BatchOverfillsWindow() public {
        RolloverVault.Sale[] memory sales = _fiveSales(10, 10 * PRICE);

        vm.prank(agent);
        vm.expectRevert(RolloverVault.WindowSoldOut.selector);
        vault.settleSales(sales);

        assertEq(vault.windowOf(0).sold, 0);
    }

    function test_SettlesSaleForJustEndedEpoch() public {
        RolloverVault.Sale[] memory sales = _batch(_sale(0, 2, 2 * PRICE));
        _warpToEpoch(1);

        _settle(sales);

        assertEq(vault.windowOf(0).sold, 2);
    }

    function test_RevertWhen_SaleEpochEndedBeforeTheLastOne() public {
        RolloverVault.Sale[] memory sales = _batch(_sale(0, 2, 2 * PRICE));
        _warpToEpoch(2);

        vm.prank(agent);
        vm.expectRevert(RolloverVault.EpochClosed.selector);
        vault.settleSales(sales);
    }

    function test_RevertWhen_SaleEpochNotStarted() public {
        _openWindow(1, 55, SELLABLE, PRICE);
        RolloverVault.Sale[] memory sales = _batch(_sale(1, 2, 2 * PRICE));

        vm.prank(agent);
        vm.expectRevert(RolloverVault.EpochNotStarted.selector);
        vault.settleSales(sales);
    }

    /// @notice Five epoch 0 sales of `units` for `amount` each.
    function _fiveSales(uint256 units, uint256 amount) private view returns (RolloverVault.Sale[] memory sales) {
        sales = new RolloverVault.Sale[](5);
        sales[0] = _sale(0, units, amount);
        sales[1] = _sale(0, units, amount);
        sales[2] = _sale(0, units, amount);
        sales[3] = _sale(0, units, amount);
        sales[4] = _sale(0, units, amount);
    }
}
