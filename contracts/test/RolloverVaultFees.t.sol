/// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {RolloverVault} from "../src/RolloverVault.sol";
import {VaultFixture} from "./utils/VaultFixture.sol";

/// @notice Only the admin sets the protocol fee, capped at 10%, and the compound slippage limit.
contract RolloverVaultFeesTest is VaultFixture {
    function test_DefaultsAreNoFeeAndOnePercentSlippage() public view {
        assertEq(vault.feeBps(), 0);
        assertEq(vault.maxSlippageBps(), 100);
    }

    function test_AdminSetsFeeUpToCap() public {
        vm.prank(admin);
        vault.setFeeBps(1_000);

        assertEq(vault.feeBps(), 1_000);
    }

    function test_RevertWhen_FeeAboveCap() public {
        vm.startPrank(admin);
        vault.setFeeBps(500);
        vm.expectRevert(RolloverVault.FeeTooHigh.selector);
        vault.setFeeBps(1_500);
        vm.stopPrank();

        assertEq(vault.feeBps(), 500);
    }

    function test_RevertWhen_AgentSetsFee() public {
        vm.prank(agent);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, agent));
        vault.setFeeBps(100);
    }

    function test_AdminSetsMaxSlippage() public {
        vm.prank(admin);
        vault.setMaxSlippageBps(300);

        assertEq(vault.maxSlippageBps(), 300);
    }

    function test_RevertWhen_MaxSlippageAboveFullPrice() public {
        vm.prank(admin);
        vm.expectRevert(RolloverVault.InvalidMaxSlippageBps.selector);
        vault.setMaxSlippageBps(10_001);
    }

    function test_RevertWhen_AgentSetsMaxSlippage() public {
        vm.prank(agent);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, agent));
        vault.setMaxSlippageBps(10_000);
    }
}
