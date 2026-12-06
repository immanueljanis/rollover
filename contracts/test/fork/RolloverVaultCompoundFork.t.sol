/// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Test} from "forge-std/Test.sol";
import {Vm} from "forge-std/Vm.sol";
import {IPoolManager} from "@uniswap/v4-core/src/interfaces/IPoolManager.sol";
import {PoolKey} from "@uniswap/v4-core/src/types/PoolKey.sol";
import {Currency} from "@uniswap/v4-core/src/types/Currency.sol";
import {BalanceDelta} from "@uniswap/v4-core/src/types/BalanceDelta.sol";
import {TickMath} from "@uniswap/v4-core/src/libraries/TickMath.sol";
import {PoolModifyLiquidityTest} from "@uniswap/v4-core/src/test/PoolModifyLiquidityTest.sol";
import {CapToken} from "../../src/CapToken.sol";
import {RolloverVault} from "../../src/RolloverVault.sol";
import {IUSDC} from "../../src/interfaces/IUSDC.sol";

/// @notice Compounding against the real Sepolia PoolManager and USDC on a fork. Each test creates a fresh CAP/USDC
///         pool at 1 CAP = 1 USDC with about 1,000 of each in full-range liquidity, and a vault holding 100 CAP.
/// @dev The fork starts a few blocks behind the head: public RPCs serve only recent state, and a load-balanced
///      endpoint may not have the newest block on every node. Each test builds its own pool, so the result does
///      not depend on the block. Set `RPC_URL` to use another endpoint.
///      v4 orders a pool's currencies by address, and the slippage math has one branch per order. The two
///      concrete contracts below place CAP above and below USDC, so every test runs on both branches.
abstract contract RolloverVaultCompoundForkTest is Test {
    IUSDC internal constant USDC = IUSDC(0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238);
    IPoolManager internal constant POOL_MANAGER = IPoolManager(0xE03A1074c86CFeDd5C142C4F04F1a1536e203543);

    /// @dev Full-range liquidity of 1e15 at 1 CAP = 1 USDC holds about 1,000 USDC and 1,000 CAP.
    int256 internal constant LIQUIDITY = 1e15;

    /// @dev Blocks behind the head the fork starts at.
    uint256 internal constant FORK_LAG = 5;

    uint256 internal constant DEPOSIT = 100 ether;

    /// @dev sqrtPriceX96 is sqrt(currency1 per currency0) * 2^96. One CAP (1e18) per USDC (1e6) is a ratio of
    ///      1e12, so the square root is 1e6 when USDC is currency0 and 1e-6 when it is currency1.
    uint160 internal constant SQRT_PRICE_USDC_FIRST = 79_228_162_514_264_337_593_543_950_336_000_000;
    uint160 internal constant SQRT_PRICE_CAP_FIRST = 79_228_162_514_264_337_593_543;

    address internal admin = makeAddr("admin");
    address internal agent = makeAddr("agent");
    address internal owner = makeAddr("owner");

    uint256 internal forkId;
    CapToken internal cap;
    RolloverVault internal vault;

    function setUp() public {
        forkId = vm.createSelectFork(vm.envOr("RPC_URL", string("https://ethereum-sepolia-rpc.publicnode.com")));
        vm.rollFork(block.number - FORK_LAG);
        cap = _deployCap();
        vault = new RolloverVault(
            cap,
            USDC,
            POOL_MANAGER,
            admin,
            agent,
            60,
            10,
            RolloverVault.Policy({minReserveBps: 4_000, floorPerUnit: 5_000})
        );
        PoolKey memory key = vault.poolKey();
        _initializePool(key);
        _seedFullRangeLiquidity(key);

        vm.prank(admin);
        cap.mint(owner, DEPOSIT);
        vm.startPrank(owner);
        assertTrue(cap.approve(address(vault), DEPOSIT));
        assertEq(vault.deposit(DEPOSIT, owner), DEPOSIT * 1e6);
        vm.stopPrank();
    }

    /// @dev The spec scenario: 2.80 USDC of revenue and a 10% fee.
    function test_CompoundSwapsRevenueAfterFee() public {
        deal(address(USDC), address(vault), 2_800_000);
        vm.prank(admin);
        vault.setFeeBps(1_000);
        uint256 assetsBefore = vault.totalAssets();

        vm.recordLogs();
        uint256 capOut = _compound(0);
        Vm.Log[] memory logs = vm.getRecordedLogs();

        assertEq(USDC.balanceOf(admin), 280_000);
        assertEq(USDC.balanceOf(address(vault)), 0);
        assertEq(vault.totalAssets(), assetsBefore + capOut);
        assertApproxEqRel(capOut, 2.52 ether, 0.01e18);

        Vm.Log memory last = logs[logs.length - 1];
        assertEq(last.emitter, address(vault));
        assertEq(last.topics[0], RolloverVault.Compounded.selector);
        assertEq(last.data, abi.encode(uint256(2_800_000), uint256(280_000), uint256(2_520_000), capOut));
    }

    /// @dev 30 USDC into about 1,000 USDC of liquidity fills about 3% below the pool price, over the 1% limit.
    function test_RevertWhen_SlippageExceedsMax() public {
        deal(address(USDC), address(vault), 30e6);

        vm.expectRevert(RolloverVault.SlippageExceeded.selector);
        _compound(0);

        assertEq(USDC.balanceOf(address(vault)), 30e6);
        assertEq(vault.totalAssets(), DEPOSIT);
    }

    function test_WiderSlippageLimitAllowsTheSameSwap() public {
        deal(address(USDC), address(vault), 30e6);
        vm.prank(admin);
        vault.setMaxSlippageBps(500);

        uint256 capOut = _compound(0);

        assertGt(capOut, 28.5 ether);
        assertEq(USDC.balanceOf(address(vault)), 0);
    }

    function test_RevertWhen_BelowCallerMinimum() public {
        deal(address(USDC), address(vault), 2_800_000);

        vm.expectRevert(RolloverVault.SlippageExceeded.selector);
        _compound(2.8 ether);

        assertEq(USDC.balanceOf(address(vault)), 2_800_000);
    }

    /// @dev Revenue sized so the CAP received is about 2% of the 100 CAP held.
    function test_RateRisesTwoPercent() public {
        uint256 oneShare = 10 ** vault.decimals();
        assertApproxEqRel(vault.convertToAssets(oneShare), 1 ether, 1e12);
        deal(address(USDC), address(vault), 2_012_000);

        uint256 capOut = _compound(0);

        assertApproxEqRel(capOut, 2 ether, 0.001e18);
        assertApproxEqRel(vault.convertToAssets(oneShare), 1.02 ether, 0.001e18);
    }

    /// @notice Deploys CAP; the concrete contract decides whether it sorts above or below USDC.
    function _deployCap() internal virtual returns (CapToken);

    function _compound(uint256 minCapOut) internal returns (uint256) {
        vm.prank(agent);
        return vault.compound(minCapOut);
    }

    /// @dev Opens the pool at 1 CAP = 1 USDC and checks the starting tick brackets that price.
    function _initializePool(PoolKey memory key) private {
        uint160 sqrtPriceX96 =
            Currency.unwrap(key.currency0) == address(USDC) ? SQRT_PRICE_USDC_FIRST : SQRT_PRICE_CAP_FIRST;
        int24 tick = POOL_MANAGER.initialize(key, sqrtPriceX96);
        assertLe(TickMath.getSqrtPriceAtTick(tick), sqrtPriceX96);
        assertGt(TickMath.getSqrtPriceAtTick(tick + 1), sqrtPriceX96);
    }

    function _seedFullRangeLiquidity(PoolKey memory key) private {
        PoolModifyLiquidityTest router = new PoolModifyLiquidityTest(POOL_MANAGER);
        deal(address(USDC), address(this), 2_000e6);
        vm.prank(admin);
        cap.mint(address(this), 2_000 ether);
        assertTrue(USDC.approve(address(router), type(uint256).max));
        assertTrue(cap.approve(address(router), type(uint256).max));
        BalanceDelta paid = router.modifyLiquidity(
            key,
            IPoolManager.ModifyLiquidityParams({
                tickLower: TickMath.minUsableTick(key.tickSpacing),
                tickUpper: TickMath.maxUsableTick(key.tickSpacing),
                liquidityDelta: LIQUIDITY,
                salt: bytes32(0)
            }),
            ""
        );
        assertLt(paid.amount0(), 0);
        assertLt(paid.amount1(), 0);
    }
}

/// @notice CAP deployed normally, which on this fork sorts above USDC: USDC is currency0.
contract RolloverVaultCompoundForkUsdcFirstTest is RolloverVaultCompoundForkTest {
    function _deployCap() internal override returns (CapToken) {
        CapToken token = new CapToken(admin);
        assertGt(uint160(address(token)), uint160(address(USDC)));
        return token;
    }
}

/// @notice CAP placed at a low address, so it sorts below USDC: USDC is currency1.
contract RolloverVaultCompoundForkCapFirstTest is RolloverVaultCompoundForkTest {
    function _deployCap() internal override returns (CapToken) {
        address where = address(uint160(0xCA9000));
        deployCodeTo("CapToken.sol:CapToken", abi.encode(admin), where);
        return CapToken(where);
    }
}
