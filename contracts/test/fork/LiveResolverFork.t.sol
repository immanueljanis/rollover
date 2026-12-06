/// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Test} from "forge-std/Test.sol";
import {DeployLiveResolver} from "../../script/DeployLiveResolver.s.sol";
import {LiveResolver} from "../../src/LiveResolver.sol";
import {RolloverVault} from "../../src/RolloverVault.sol";

/// @notice The ENS UniversalResolver that viem 2.x uses for Sepolia (`sepolia.contracts.ensUniversalResolver`).
interface IUniversalResolver {
    function resolveWithGateways(bytes calldata name, bytes calldata data, string[] calldata gateways)
        external
        view
        returns (bytes memory result, address resolver);
}

/// @notice The ENSv2 Sepolia registry calls this test needs.
interface IRegistryV2 {
    function findTokenId(string calldata label) external view returns (uint256);
    function findOwner(string calldata label) external view returns (address);
    function getResolver(string calldata label) external view returns (address);
    function setResolver(uint256 anyId, address resolver) external;
}

/// @notice Points `rollover.eth` at a LiveResolver deployed by the deploy script on a Sepolia fork, then reads its
///         names through the same UniversalResolver call viem makes (`resolveWithGateways` with the local batch
///         gateway), so the test sees what a buyer's client sees.
/// @dev The fork starts a few blocks behind the head, like the other fork tests. Set `RPC_URL` to use another
///      endpoint.
contract LiveResolverForkTest is Test {
    IUniversalResolver internal constant UNIVERSAL_RESOLVER =
        IUniversalResolver(0xeEeEEEeE14D718C2B47D9923Deab1335E144EeEe);
    IRegistryV2 internal constant REGISTRY = IRegistryV2(0xD4eBcbBdF463C9c45784603Db0dDD499BC44A8B4);
    address internal constant NAME_OWNER = 0x152EAa05A488f582f4eb832f8A4465c35c272843;
    address internal constant AGENT = 0xF2301031B14E3895AC0F0F1252f7B3b77f74AF52;
    bytes internal constant AGENT_NAME = "\x05agent\x08rollover\x03eth\x00";
    uint256 internal constant FORK_LAG = 5;

    RolloverVault internal vault;
    bytes internal vaultName;
    LiveResolver internal live;
    string internal urlBefore;

    function setUp() public {
        vm.createSelectFork(vm.envOr("RPC_URL", string("https://ethereum-sepolia-rpc.publicnode.com")));
        vm.rollFork(block.number - FORK_LAG);
        DeployLiveResolver script = new DeployLiveResolver();
        vault = RolloverVault(script.VAULT());
        vaultName = script.VAULT_NAME();
        urlBefore = _text(vaultName, "url");

        live = script.run();
        assertEq(REGISTRY.findOwner("rollover"), NAME_OWNER);
        uint256 tokenId = REGISTRY.findTokenId("rollover");
        vm.prank(NAME_OWNER);
        REGISTRY.setResolver(tokenId, address(live));
        assertEq(REGISTRY.getResolver("rollover"), address(live));
    }

    function test_ForwardsWrittenRecords() public view {
        assertGt(bytes(urlBefore).length, 0);
        assertEq(_text(vaultName, "url"), urlBefore);
        assertEq(_node(AGENT_NAME), vm.ensNamehash("agent.rollover.eth"));
        bytes memory data = abi.encodeWithSignature("addr(bytes32)", _node(AGENT_NAME));
        assertEq(abi.decode(_resolve(AGENT_NAME, data), (address)), AGENT);
    }

    function test_ComputesTheLivePrice() public {
        uint256 epoch = vault.currentEpoch();
        string memory price = _text(vaultName, "rollover.price");
        if (vault.windowOf(epoch).opened) {
            assertEq(vm.toString(vm.parseUint(price)), price);
        } else {
            assertEq(price, "");
            _openCurrentWindow();
            price = _text(vaultName, "rollover.price");
        }
        RolloverVault.Window memory window = vault.windowOf(epoch);
        uint256 elapsed = block.timestamp - vault.epochStart(epoch);
        uint256 expected = live.priceAt(window.startPrice, window.policy.floorPerUnit, elapsed, vault.epochLength());
        assertEq(price, vm.toString(expected));
    }

    function test_EpochNameReportsTheCurrentWindow() public {
        if (!vault.windowOf(vault.currentEpoch()).opened) _openCurrentWindow();
        bytes memory label = bytes(vm.toString(vault.currentEpoch()));
        bytes memory name = bytes.concat(bytes1(uint8(label.length)), label, vaultName);
        assertEq(_text(name, "rollover.opened"), "true");
        bytes memory data = abi.encodeWithSignature("addr(bytes32)", _node(name));
        assertEq(abi.decode(_resolve(name, data), (address)), address(vault));
    }

    /// @dev The agent may be offline at the fork block; this opens the current window the way it would, so the
    ///      opened-window path is always exercised.
    function _openCurrentWindow() internal {
        uint256 epoch = vault.currentEpoch();
        uint256 capacity = vault.capacity();
        vm.prank(vault.agent());
        vault.openWindow(epoch, capacity, 0, vault.policyAt(epoch).floorPerUnit);
    }

    function _text(bytes memory name, string memory key) internal view returns (string memory) {
        bytes memory data = abi.encodeWithSignature("text(bytes32,string)", _node(name), key);
        return abi.decode(_resolve(name, data), (string));
    }

    /// @dev Reads through the UniversalResolver exactly as viem's `getEnsText` and `getEnsAddress` do.
    function _resolve(bytes memory name, bytes memory data) internal view returns (bytes memory result) {
        string[] memory gateways = new string[](1);
        gateways[0] = "x-batch-gateway:true";
        address resolver;
        (result, resolver) = UNIVERSAL_RESOLVER.resolveWithGateways(name, data, gateways);
        if (REGISTRY.getResolver("rollover") == address(live)) assertEq(resolver, address(live));
    }

    /// @dev ENS namehash of a DNS-encoded name.
    function _node(bytes memory name) internal pure returns (bytes32 node) {
        return _nodeAt(name, 0);
    }

    function _nodeAt(bytes memory name, uint256 offset) private pure returns (bytes32) {
        uint256 len = uint8(name[offset]);
        if (len == 0) return bytes32(0);
        bytes memory label = new bytes(len);
        for (uint256 i = 0; i < len; ++i) {
            label[i] = name[offset + 1 + i];
        }
        return keccak256(abi.encodePacked(_nodeAt(name, offset + 1 + len), keccak256(label)));
    }
}
