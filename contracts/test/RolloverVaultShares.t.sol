/// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {IERC20Errors} from "@openzeppelin/contracts/interfaces/draft-IERC6093.sol";
import {VaultFixture} from "./utils/VaultFixture.sol";

/// @notice Deposits mint rCAP at the current rate, and redemption returns CAP pro rata at any time.
contract RolloverVaultSharesTest is VaultFixture {
    function test_FirstDepositMintsShares() public {
        uint256 shares = _deposit(ownerA, 10 ether);

        assertEq(shares, 10 * _oneShare());
        assertEq(vault.balanceOf(ownerA), shares);
        assertEq(vault.totalAssets(), 10 ether);
    }

    function test_DepositAfterRateRiseMintsFewerShares() public {
        _deposit(ownerA, 10 ether);
        _addCapToVault(1 ether);
        assertApproxEqRel(vault.convertToAssets(_oneShare()), 1.1 ether, 1e6);

        uint256 shares = _deposit(ownerB, 11 ether);

        assertApproxEqRel(shares, 10 * _oneShare(), 1e6);
    }

    function test_RedeemReturnsProRataCap() public {
        uint256 sharesA = _deposit(ownerA, 10 ether);
        _deposit(ownerB, 30 ether);
        _addCapToVault(4 ether);

        uint256 assets = _redeemAs(ownerA, sharesA, ownerA);

        assertApproxEqAbs(assets, 11 ether, 1e6);
        assertEq(cap.balanceOf(ownerA), assets);
        assertEq(vault.balanceOf(ownerA), 0);
    }

    function test_RevertWhen_RedeemingSomeoneElsesShares() public {
        uint256 sharesA = _deposit(ownerA, 10 ether);

        vm.expectRevert(abi.encodeWithSelector(IERC20Errors.ERC20InsufficientAllowance.selector, ownerB, 0, sharesA));
        _redeemAs(ownerB, sharesA, ownerA);
    }
}
