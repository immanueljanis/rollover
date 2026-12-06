/// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";
import {Strings} from "@openzeppelin/contracts/utils/Strings.sol";
import {IERC165} from "@openzeppelin/contracts/utils/introspection/IERC165.sol";
import {RolloverVault} from "./RolloverVault.sol";

/// @notice ENSIP-10 wildcard resolution.
interface IExtendedResolver {
    function resolve(bytes calldata name, bytes calldata data) external view returns (bytes memory);
}

/// @title LiveResolver
/// @notice ENSIP-10 resolver that computes the market's records from the vault at read time, so nobody writes them
///         and they are never stale. Every query it does not compute goes unchanged to `fallbackResolver`.
/// @dev Computed on the vault name: text `rollover.price`, `rollover.sellable`, `rollover.floor`, `rollover.rate`.
///      Computed on `<epoch>.<vault name>`, where `<epoch>` is a decimal of 1 to 10 digits without leading zeros:
///      `addr(bytes32)`, `addr(bytes32,60)` and the window's text records. Any other name, selector or label
///      shape is forwarded. The node inside `data` is not checked; the name decides.
contract LiveResolver is IERC165, IExtendedResolver {
    bytes4 private constant TEXT = 0x59d1d43c;
    bytes4 private constant ADDR = 0x3b3b57de;
    bytes4 private constant ADDR_COIN = 0xf1cb7e06;
    uint256 private constant COIN_ETH = 60;
    uint256 private constant MAX_EPOCH_DIGITS = 10;
    bytes1 private constant DIGIT_0 = "0";
    bytes1 private constant DIGIT_9 = "9";

    /// @dev `_epochOf` result for a name that is not `<epoch>.<vault name>`; ten digits never reach it.
    uint256 private constant NOT_EPOCH = type(uint256).max;

    bytes32 private constant PRICE = keccak256("rollover.price");
    bytes32 private constant SELLABLE = keccak256("rollover.sellable");
    bytes32 private constant FLOOR = keccak256("rollover.floor");
    bytes32 private constant RATE = keccak256("rollover.rate");
    bytes32 private constant CAPACITY = keccak256("rollover.capacity");
    bytes32 private constant RESERVE = keccak256("rollover.reserve");
    bytes32 private constant SOLD = keccak256("rollover.sold");
    bytes32 private constant OPENED = keccak256("rollover.opened");

    /// @notice The vault the records describe.
    RolloverVault public immutable vault;

    /// @notice Answers every query this contract does not compute.
    IExtendedResolver public immutable fallbackResolver;

    bytes32 private immutable vaultNameHash;
    uint256 private immutable vaultNameLength;

    /// @param vault_ The vault the records describe.
    /// @param vaultDnsName The DNS-encoded vault name, for example `vault.rollover.eth`.
    /// @param fallbackResolver_ The resolver that holds the written records.
    constructor(address vault_, bytes memory vaultDnsName, address fallbackResolver_) {
        vault = RolloverVault(vault_);
        fallbackResolver = IExtendedResolver(fallbackResolver_);
        vaultNameHash = keccak256(vaultDnsName);
        vaultNameLength = vaultDnsName.length;
    }

    /// @notice ERC-165 and IExtendedResolver. The ENS UniversalResolver needs only IExtendedResolver for a wildcard
    ///         name.
    function supportsInterface(bytes4 interfaceId) external pure returns (bool) {
        return interfaceId == type(IERC165).interfaceId || interfaceId == type(IExtendedResolver).interfaceId;
    }

    /// @inheritdoc IExtendedResolver
    function resolve(bytes calldata name, bytes calldata data) external view returns (bytes memory) {
        if (data.length >= 4) {
            bytes4 selector = bytes4(data[:4]);
            if (keccak256(name) == vaultNameHash) {
                if (selector == TEXT && _isVaultKey(_key(data))) return abi.encode(_vaultText(_key(data)));
            } else {
                uint256 epoch = _epochOf(name);
                if (epoch != NOT_EPOCH) {
                    if (selector == TEXT) return abi.encode(_epochText(epoch, _key(data)));
                    if (selector == ADDR) return abi.encode(address(vault));
                    if (selector == ADDR_COIN && _coinType(data) == COIN_ETH) {
                        return abi.encode(abi.encodePacked(address(vault)));
                    }
                }
            }
        }
        return fallbackResolver.resolve(name, data);
    }

    /// @notice The sale price `elapsed` seconds into an epoch: `max(floor, floor(start * sqrt(1 - elapsed / T)))`,
    ///         in integers. Equals `priceAt` in packages/core/src/price.ts.
    /// @dev `sqrt(floor(x)) == floor(sqrt(x))` for integer square roots, so dividing before the root loses nothing.
    ///      ponytail: reverts once `startPrice >= 2^128`, far above any USDC amount.
    function priceAt(uint256 startPrice, uint256 floor, uint256 elapsed, uint256 epochLength)
        public
        pure
        returns (uint256)
    {
        uint256 left = elapsed >= epochLength ? 0 : epochLength - elapsed;
        return Math.max(floor, Math.sqrt(Math.mulDiv(startPrice * startPrice, left, epochLength)));
    }

    /// @dev The text keys this contract computes for the vault name; the fallback holds every other key.
    function _isVaultKey(bytes32 key) private pure returns (bool) {
        return key == PRICE || key == SELLABLE || key == FLOOR || key == RATE;
    }

    /// @dev Live records of the vault name, for a key `_isVaultKey` accepts.
    function _vaultText(bytes32 key) private view returns (string memory) {
        uint256 current = vault.currentEpoch();
        if (key == PRICE) return _priceText(current, current);
        if (key == FLOOR) return Strings.toString(vault.policyAt(current + 1).floorPerUnit);
        if (key == RATE) return Strings.toString(vault.convertToAssets(10 ** vault.decimals()));
        RolloverVault.Window memory window = vault.windowOf(current);
        return Strings.toString(window.sellable - window.sold);
    }

    /// @dev Records of `<epoch>.<vault name>`; unknown keys are empty.
    function _epochText(uint256 epoch, bytes32 key) private view returns (string memory) {
        if (key == PRICE) return _priceText(epoch, vault.currentEpoch());
        RolloverVault.Window memory window = vault.windowOf(epoch);
        if (key == OPENED) return window.opened ? "true" : "false";
        if (key == CAPACITY) return Strings.toString(window.capacity);
        if (key == RESERVE) return Strings.toString(window.reserve);
        if (key == SELLABLE) return Strings.toString(window.sellable);
        if (key == SOLD) return Strings.toString(window.sold);
        if (key == FLOOR) return Strings.toString(window.policy.floorPerUnit);
        return "";
    }

    /// @dev Empty for a past or unopened window, the start price for a future one, the decayed price for the
    ///      current one.
    function _priceText(uint256 epoch, uint256 current) private view returns (string memory) {
        RolloverVault.Window memory window = vault.windowOf(epoch);
        if (!window.opened || epoch < current) return "";
        if (epoch > current) return Strings.toString(window.startPrice);
        uint256 elapsed = block.timestamp - vault.epochStart(epoch);
        return Strings.toString(priceAt(window.startPrice, window.policy.floorPerUnit, elapsed, vault.epochLength()));
    }

    /// @dev Parses `<epoch>.<vault name>`; `NOT_EPOCH` for any other shape.
    function _epochOf(bytes calldata name) private view returns (uint256 epoch) {
        if (name.length <= vaultNameLength) return NOT_EPOCH;
        uint256 len = uint8(name[0]);
        if (len == 0 || len > MAX_EPOCH_DIGITS || name.length != 1 + len + vaultNameLength) return NOT_EPOCH;
        if (keccak256(name[1 + len:]) != vaultNameHash) return NOT_EPOCH;
        if (len > 1 && name[1] == DIGIT_0) return NOT_EPOCH;
        for (uint256 i = 1; i <= len; ++i) {
            bytes1 c = name[i];
            if (c < DIGIT_0 || c > DIGIT_9) return NOT_EPOCH;
            epoch = epoch * 10 + uint8(c) - uint8(DIGIT_0);
        }
    }

    /// @dev The keccak256 of the key in `text(bytes32,string)` calldata.
    function _key(bytes calldata data) private pure returns (bytes32) {
        (, string memory key) = abi.decode(data[4:], (bytes32, string));
        return keccak256(bytes(key));
    }

    /// @dev The coin type of `addr(bytes32,uint256)` calldata.
    function _coinType(bytes calldata data) private pure returns (uint256 coinType) {
        (, coinType) = abi.decode(data[4:], (bytes32, uint256));
    }
}
