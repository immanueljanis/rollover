/// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Test} from "forge-std/Test.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {CapToken} from "../src/CapToken.sol";

/// @notice Only the admin can mint capacity.
contract CapTokenTest is Test {
    CapToken internal cap;
    address internal admin = makeAddr("admin");
    address internal stranger = makeAddr("stranger");

    function setUp() public {
        cap = new CapToken(admin);
    }

    function test_AdminMints() public {
        vm.prank(admin);
        cap.mint(stranger, 10 ether);
        assertEq(cap.balanceOf(stranger), 10 ether);
    }

    function test_RevertWhen_NonAdminMints() public {
        vm.prank(stranger);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, stranger));
        cap.mint(stranger, 1 ether);
    }
}
