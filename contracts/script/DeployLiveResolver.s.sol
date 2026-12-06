/// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Script, console} from "forge-std/Script.sol";
import {LiveResolver} from "../src/LiveResolver.sol";

/// @notice Deploys the LiveResolver for `vault.rollover.eth` on Sepolia, against the deployed vault and the
///         PermissionedResolver that holds the written records. It has no owner and no settings.
/// @dev Run from `contracts/`:
///      `forge script script/DeployLiveResolver.s.sol --rpc-url sepolia --private-key $DEPLOYER_PRIVATE_KEY --broadcast
///      --slow --skip-simulation --verify`
///      `--skip-simulation` takes the gas limit from the node, because Sepolia charges far more gas to create state
///      than the local simulation does (see `Deploy.s.sol`).
///      Then the owner of rollover.eth points the name at the printed address:
///      `cast send 0xD4eBcbBdF463C9c45784603Db0dDD499BC44A8B4 "setResolver(uint256,address)"
///      $(cast call 0xD4eBcbBdF463C9c45784603Db0dDD499BC44A8B4 "findTokenId(string)" rollover --rpc-url sepolia)
///      <LiveResolver> --rpc-url sepolia --private-key $DEPLOYER_PRIVATE_KEY`
contract DeployLiveResolver is Script {
    address public constant VAULT = 0x3a0Ed69808b40025fD50888E4d131F31F1558f5e;
    address public constant FALLBACK_RESOLVER = 0xB3dF59ADB24FEF574A3897174cC9D9FA4c6fEff8;
    bytes public constant VAULT_NAME = "\x05vault\x08rollover\x03eth\x00";

    function run() external returns (LiveResolver live) {
        vm.startBroadcast();
        live = new LiveResolver(VAULT, VAULT_NAME, FALLBACK_RESOLVER);
        vm.stopBroadcast();
        console.log("LiveResolver", address(live));
    }
}
