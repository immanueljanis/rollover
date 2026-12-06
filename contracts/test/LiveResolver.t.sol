/// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {LiveResolver} from "../src/LiveResolver.sol";
import {VaultFixture} from "./utils/VaultFixture.sol";

/// @notice Stands in for the PermissionedResolver: echoes the query it got, and reverts on empty calldata.
contract EchoResolver {
    error Unset(bytes name);

    function resolve(bytes calldata name, bytes calldata data) external pure returns (bytes memory) {
        if (data.length == 0) revert Unset(name);
        return abi.encode(name, data);
    }
}

/// @notice LiveResolver against a real vault: computed market records, epoch subnames, and forwarding of everything
///         else to the fallback resolver.
contract LiveResolverTest is VaultFixture {
    bytes internal constant VAULT_NAME = "\x05vault\x08rollover\x03eth\x00";
    bytes internal constant AGENT_NAME = "\x05agent\x08rollover\x03eth\x00";
    bytes32 internal constant NODE = keccak256("any node");
    uint256 internal constant START_PRICE = 8_000;

    EchoResolver internal echo;
    LiveResolver internal live;

    function setUp() public override {
        super.setUp();
        echo = new EchoResolver();
        live = new LiveResolver(address(vault), VAULT_NAME, address(echo));
        _deposit(ownerA, 10 ether);
    }

    function test_SupportsExtendedResolver() public view {
        assertTrue(live.supportsInterface(0x01ffc9a7));
        assertTrue(live.supportsInterface(0x9061b923));
        assertFalse(live.supportsInterface(0xffffffff));
    }

    function test_PriceMatchesTheTypeScriptCurve() public view {
        uint256[61] memory withFloor = _tableFloor5000();
        uint256[61] memory noFloor = _tableFloor0();
        for (uint256 elapsed = 0; elapsed <= 60; ++elapsed) {
            assertEq(live.priceAt(START_PRICE, 5_000, elapsed, 60), withFloor[elapsed]);
            assertEq(live.priceAt(START_PRICE, 0, elapsed, 60), noFloor[elapsed]);
        }
    }

    function test_VaultPriceDecaysThroughTheEpoch() public {
        _warpToEpoch(1);
        _openWindow(1, 40, 60, START_PRICE);
        uint256[61] memory table = _tableFloor5000();
        for (uint256 elapsed = 0; elapsed < 60; ++elapsed) {
            vm.warp(vault.epochStart(1) + elapsed);
            assertEq(_text(VAULT_NAME, "rollover.price"), vm.toString(table[elapsed]));
        }
    }

    function test_VaultRecordsBeforeTheWindowOpens() public view {
        assertEq(_text(VAULT_NAME, "rollover.price"), "");
        assertEq(_text(VAULT_NAME, "rollover.sellable"), "0");
    }

    function test_VaultSellableIsWhatIsLeft() public {
        _openWindow(0, 40, 60, START_PRICE);
        _settle(_batch(_sale(0, 3, 3 * START_PRICE)));
        assertEq(_text(VAULT_NAME, "rollover.sellable"), "57");
    }

    function test_VaultFloorIsTheNextEpochsPolicy() public {
        assertEq(_text(VAULT_NAME, "rollover.floor"), "5000");
        vm.prank(admin);
        vault.setPolicy(_policy(MIN_RESERVE_BPS, 6_000));
        assertEq(_text(VAULT_NAME, "rollover.floor"), "6000");
    }

    function test_VaultRateIsAssetsPerWholeShare() public {
        _addCapToVault(1 ether);
        assertGt(vault.convertToAssets(_oneShare()), 1 ether);
        assertEq(_text(VAULT_NAME, "rollover.rate"), vm.toString(vault.convertToAssets(_oneShare())));
    }

    function test_ForwardsOtherVaultRecords() public view {
        _assertForwarded(VAULT_NAME, _textCall("url"));
        _assertForwarded(VAULT_NAME, _textCall("rollover.epoch"));
        _assertForwarded(VAULT_NAME, abi.encodeWithSignature("addr(bytes32)", NODE));
    }

    function test_ForwardsOtherNames() public view {
        _assertForwarded(AGENT_NAME, _textCall("rollover.price"));
        _assertForwarded(bytes.concat("\x011\x05agent\x08rollover\x03eth\x00"), _textCall("rollover.opened"));
    }

    function test_BubblesTheFallbackRevert() public {
        vm.expectRevert(abi.encodeWithSelector(EchoResolver.Unset.selector, VAULT_NAME));
        live.resolve(VAULT_NAME, "");
    }

    function test_EpochNamesReportTheirWindow() public {
        _openWindow(0, 40, 60, START_PRICE);
        _warpToEpoch(1);
        _openWindow(1, 50, 50, 9_000);
        _openWindow(2, 40, 30, START_PRICE);
        _settle(_batch(_sale(1, 4, 4 * 9_000)));
        vm.warp(block.timestamp + 30);

        assertEq(_text(_epochName("0"), "rollover.price"), "");
        assertEq(_text(_epochName("0"), "rollover.opened"), "true");
        assertEq(_text(_epochName("1"), "rollover.price"), "6363");
        assertEq(_text(VAULT_NAME, "rollover.price"), "6363");
        assertEq(_text(_epochName("2"), "rollover.price"), "8000");
        assertEq(_text(_epochName("3"), "rollover.price"), "");
        assertEq(_text(_epochName("3"), "rollover.opened"), "false");
        assertEq(_text(_epochName("3"), "rollover.capacity"), "0");
        assertEq(_text(_epochName("9999999999"), "rollover.opened"), "false");

        bytes memory one = _epochName("1");
        assertEq(_text(one, "rollover.capacity"), "100");
        assertEq(_text(one, "rollover.reserve"), "50");
        assertEq(_text(one, "rollover.sellable"), "50");
        assertEq(_text(one, "rollover.sold"), "4");
        assertEq(_text(one, "rollover.floor"), "5000");
        assertEq(_text(one, "rollover.opened"), "true");
        assertEq(_text(one, "url"), "");
    }

    function test_EpochNamesResolveToTheVault() public view {
        bytes memory name = _epochName("7");
        assertEq(
            abi.decode(live.resolve(name, abi.encodeWithSignature("addr(bytes32)", NODE)), (address)), address(vault)
        );
        bytes memory eth = live.resolve(name, abi.encodeWithSignature("addr(bytes32,uint256)", NODE, 60));
        assertEq(abi.decode(eth, (bytes)), abi.encodePacked(address(vault)));
        _assertForwarded(name, abi.encodeWithSignature("addr(bytes32,uint256)", NODE, 0));
    }

    function test_MalformedEpochLabelsForward() public view {
        string[6] memory labels = ["01", "1a", "", "12345678901", "-1", "a"];
        for (uint256 i = 0; i < labels.length; ++i) {
            _assertForwarded(_epochName(labels[i]), _textCall("rollover.opened"));
        }
        _assertForwarded(bytes.concat("\x011\x012", VAULT_NAME), _textCall("rollover.opened"));
    }

    function _assertForwarded(bytes memory name, bytes memory data) internal view {
        assertEq(live.resolve(name, data), abi.encode(name, data));
    }

    function _textCall(string memory key) internal pure returns (bytes memory) {
        return abi.encodeWithSignature("text(bytes32,string)", NODE, key);
    }

    function _text(bytes memory name, string memory key) internal view returns (string memory) {
        return abi.decode(live.resolve(name, _textCall(key)), (string));
    }

    function _epochName(string memory label) internal pure returns (bytes memory) {
        return bytes.concat(bytes1(uint8(bytes(label).length)), bytes(label), VAULT_NAME);
    }

    /// @dev `priceAt` of packages/core/src/price.ts for elapsed 0..60 of 60 s, list price 10000 with the default
    ///      shape (start 8000), floor 5000; generated with Node 24.
    function _tableFloor5000() internal pure returns (uint256[61] memory) {
        return [
            uint256(8000),
            7933,
            7865,
            7797,
            7728,
            7659,
            7589,
            7518,
            7447,
            7375,
            7302,
            7229,
            7155,
            7080,
            7004,
            6928,
            6850,
            6772,
            6693,
            6613,
            6531,
            6449,
            6366,
            6282,
            6196,
            6110,
            6022,
            5932,
            5842,
            5750,
            5656,
            5561,
            5465,
            5366,
            5266,
            5163,
            5059,
            5000,
            5000,
            5000,
            5000,
            5000,
            5000,
            5000,
            5000,
            5000,
            5000,
            5000,
            5000,
            5000,
            5000,
            5000,
            5000,
            5000,
            5000,
            5000,
            5000,
            5000,
            5000,
            5000,
            5000
        ];
    }

    /// @dev The same curve with floor 0.
    function _tableFloor0() internal pure returns (uint256[61] memory) {
        return [
            uint256(8000),
            7933,
            7865,
            7797,
            7728,
            7659,
            7589,
            7518,
            7447,
            7375,
            7302,
            7229,
            7155,
            7080,
            7004,
            6928,
            6850,
            6772,
            6693,
            6613,
            6531,
            6449,
            6366,
            6282,
            6196,
            6110,
            6022,
            5932,
            5842,
            5750,
            5656,
            5561,
            5465,
            5366,
            5266,
            5163,
            5059,
            4953,
            4844,
            4732,
            4618,
            4501,
            4381,
            4258,
            4131,
            4000,
            3864,
            3723,
            3577,
            3425,
            3265,
            3098,
            2921,
            2732,
            2529,
            2309,
            2065,
            1788,
            1460,
            1032,
            0
        ];
    }
}
