/// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Test} from "forge-std/Test.sol";
import {CapToken} from "../../src/CapToken.sol";
import {RolloverVault} from "../../src/RolloverVault.sol";
import {MockUSDC} from "../mocks/MockUSDC.sol";
import {IPoolManager} from "@uniswap/v4-core/src/interfaces/IPoolManager.sol";

/// @notice Shared setup for vault tests: a CAP token, a vault, an admin, the planning agent and two capacity owners.
abstract contract VaultFixture is Test {
    uint64 internal constant EPOCH_LENGTH = 60;
    uint256 internal constant UNITS_PER_TOKEN = 10;
    uint16 internal constant MIN_RESERVE_BPS = 4_000;
    uint128 internal constant FLOOR_PER_UNIT = 5_000;

    CapToken internal cap;
    MockUSDC internal usdc;
    RolloverVault internal vault;

    address internal admin = makeAddr("admin");
    address internal agent = makeAddr("agent");
    address internal ownerA = makeAddr("ownerA");
    address internal ownerB = makeAddr("ownerB");
    IPoolManager internal poolManager = IPoolManager(makeAddr("poolManager"));
    address internal buyer;
    uint256 internal buyerKey;

    uint256 internal constant BUYER_USDC = 1_000e6;

    function setUp() public virtual {
        cap = new CapToken(admin);
        usdc = new MockUSDC();
        vault = _newVault(EPOCH_LENGTH, UNITS_PER_TOKEN);
        (buyer, buyerKey) = makeAddrAndKey("buyer");
        usdc.mint(buyer, BUYER_USDC);
    }

    /// @notice Deploys a vault with the fixture's tokens, admin, agent and policy; tests vary only the clock
    ///         settings.
    function _newVault(uint64 epochLength, uint256 unitsPerToken) internal returns (RolloverVault) {
        return new RolloverVault(
            cap, usdc, poolManager, admin, agent, epochLength, unitsPerToken, _policy(MIN_RESERVE_BPS, FLOOR_PER_UNIT)
        );
    }

    /// @notice Builds a policy value.
    function _policy(uint16 minReserveBps, uint128 floorPerUnit) internal pure returns (RolloverVault.Policy memory) {
        return RolloverVault.Policy({minReserveBps: minReserveBps, floorPerUnit: floorPerUnit});
    }

    /// @notice Mints `amount` CAP to `owner` and deposits all of it; returns the shares minted.
    function _deposit(address owner, uint256 amount) internal returns (uint256 shares) {
        vm.prank(admin);
        cap.mint(owner, amount);
        vm.startPrank(owner);
        assertTrue(cap.approve(address(vault), amount));
        shares = vault.deposit(amount, owner);
        vm.stopPrank();
    }

    /// @notice Redeems `shares` owned by `owner`, sent by `caller`, paying CAP to `caller`.
    function _redeemAs(address caller, uint256 shares, address owner) internal returns (uint256 assets) {
        vm.prank(caller);
        assets = vault.redeem(shares, caller, owner);
    }

    /// @notice Sends CAP straight to the vault, which is how compounding raises the exchange rate.
    function _addCapToVault(uint256 amount) internal {
        vm.prank(admin);
        cap.mint(address(vault), amount);
    }

    /// @notice Opens the sell window for `epoch` as the agent.
    function _openWindow(uint256 epoch, uint256 reserve, uint256 sellable, uint256 startPrice) internal {
        vm.prank(agent);
        vault.openWindow(epoch, reserve, sellable, startPrice);
    }

    /// @notice A sale of `units` for `amount` USDC whose authorization pays the vault.
    function _sale(uint256 epoch, uint256 units, uint256 amount) internal view returns (RolloverVault.Sale memory) {
        return _saleTo(address(vault), epoch, units, amount);
    }

    /// @notice A sale whose authorization the buyer signed to pay `payee`. It signs the way a USDC client does:
    ///         EIP-712 over the token's name, version, chain and address, with a fresh nonce per sale.
    function _saleTo(address payee, uint256 epoch, uint256 units, uint256 amount)
        internal
        view
        returns (RolloverVault.Sale memory sale)
    {
        sale.epoch = epoch;
        sale.buyer = buyer;
        sale.units = units;
        sale.amount = amount;
        sale.validBefore = block.timestamp + 1 hours;
        sale.nonce = bytes32(vm.randomUint());
        bytes32 structHash = keccak256(
            abi.encode(
                usdc.RECEIVE_WITH_AUTHORIZATION_TYPEHASH(),
                buyer,
                payee,
                amount,
                sale.validAfter,
                sale.validBefore,
                sale.nonce
            )
        );
        (sale.v, sale.r, sale.s) =
            vm.sign(buyerKey, keccak256(abi.encodePacked("\x19\x01", _usdcDomainSeparator(), structHash)));
    }

    /// @notice Wraps one sale in a batch.
    function _batch(RolloverVault.Sale memory sale) internal pure returns (RolloverVault.Sale[] memory sales) {
        sales = new RolloverVault.Sale[](1);
        sales[0] = sale;
    }

    /// @notice Settles `sales` as the agent.
    function _settle(RolloverVault.Sale[] memory sales) internal {
        vm.prank(agent);
        vault.settleSales(sales);
    }

    /// @notice Moves the clock to the first second of `epoch`.
    function _warpToEpoch(uint256 epoch) internal {
        vm.warp(vault.epochStart(epoch));
    }

    /// @dev Built from the domain fields, not read from the token, so a domain mismatch fails the tests.
    function _usdcDomainSeparator() private view returns (bytes32) {
        return keccak256(
            abi.encode(
                keccak256("EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)"),
                keccak256("USDC"),
                keccak256("2"),
                block.chainid,
                address(usdc)
            )
        );
    }

    /// @notice One whole rCAP share in base units.
    function _oneShare() internal view returns (uint256) {
        return 10 ** vault.decimals();
    }
}
