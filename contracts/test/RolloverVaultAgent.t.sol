/// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {RolloverVault} from "../src/RolloverVault.sol";
import {VaultFixture} from "./utils/VaultFixture.sol";

/// @notice Only the admin can rotate the agent key.
contract RolloverVaultAgentTest is VaultFixture {
    function test_AdminRotatesAgent() public {
        address next = makeAddr("nextAgent");

        vm.prank(admin);
        vault.setAgent(next);

        assertEq(vault.agent(), next);
    }

    function test_RevertWhen_AgentRotatesItself() public {
        vm.prank(agent);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, agent));
        vault.setAgent(agent);
    }

    function test_RevertWhen_AgentIsZeroAddress() public {
        vm.prank(admin);
        vm.expectRevert(RolloverVault.ZeroAddress.selector);
        vault.setAgent(address(0));
    }
}

/// @notice Whatever the agent calls, in any order, the vault's CAP and USDC never decrease and the agent never
///         ends up holding CAP, USDC or rCAP. New agent functions are covered automatically because the fuzzer
///         calls every function of the vault. The fixture's pool manager has no code, so `compound` always
///         reverts here; the fork tests cover the swap, which is the only path that spends vault USDC.
contract RolloverVaultAgentInvariantTest is VaultFixture {
    uint256 private constant DEPOSITED = 40 ether;
    uint256 private constant REVENUE = 5e6;

    function setUp() public override {
        super.setUp();
        _deposit(ownerA, 10 ether);
        _deposit(ownerB, 30 ether);
        usdc.mint(address(vault), REVENUE);
        targetContract(address(vault));
        targetSender(agent);
    }

    function invariant_AgentNeverMovesVaultAssets() public view {
        assertGe(cap.balanceOf(address(vault)), DEPOSITED);
        assertGe(usdc.balanceOf(address(vault)), REVENUE);
        assertEq(cap.balanceOf(agent), 0);
        assertEq(usdc.balanceOf(agent), 0);
        assertEq(vault.balanceOf(agent), 0);
        assertEq(vault.balanceOf(ownerA) + vault.balanceOf(ownerB), vault.totalSupply());
    }
}
