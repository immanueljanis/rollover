/// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {RolloverVault} from "../src/RolloverVault.sol";
import {VaultFixture} from "./utils/VaultFixture.sol";

/// @notice Access rules of compounding, without a pool. The swap itself is covered by the Sepolia fork tests.
contract RolloverVaultCompoundTest is VaultFixture {
    function test_RevertWhen_NonAgentCompounds() public {
        usdc.mint(address(vault), 1e6);

        vm.expectRevert(RolloverVault.NotAgent.selector);
        _compoundAs(admin);
    }

    function test_RevertWhen_NothingToCompound() public {
        vm.expectRevert(RolloverVault.NothingToCompound.selector);
        _compoundAs(agent);
    }

    function test_RevertWhen_CallbackIsNotFromPoolManager() public {
        vm.prank(agent);
        vm.expectRevert(RolloverVault.NotPoolManager.selector);
        assertEq(vault.unlockCallback(abi.encode(uint256(1e6), uint256(0))).length, 0);
    }

    function test_PoolKeyIsCapUsdcWithFixedFeeAndNoHook() public view {
        (address low, address high) =
            address(usdc) < address(cap) ? (address(usdc), address(cap)) : (address(cap), address(usdc));

        assertEq(abi.encode(vault.poolKey()), abi.encode(low, high, uint24(3_000), int24(60), address(0)));
    }

    function _compoundAs(address caller) private returns (uint256) {
        vm.prank(caller);
        return vault.compound(0);
    }
}
