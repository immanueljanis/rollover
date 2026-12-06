/// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Script, console} from "forge-std/Script.sol";
import {SafeCast} from "@openzeppelin/contracts/utils/math/SafeCast.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {IPoolManager} from "@uniswap/v4-core/src/interfaces/IPoolManager.sol";
import {PoolKey} from "@uniswap/v4-core/src/types/PoolKey.sol";
import {Currency} from "@uniswap/v4-core/src/types/Currency.sol";
import {BalanceDelta} from "@uniswap/v4-core/src/types/BalanceDelta.sol";
import {TickMath} from "@uniswap/v4-core/src/libraries/TickMath.sol";
import {PoolModifyLiquidityTest} from "@uniswap/v4-core/src/test/PoolModifyLiquidityTest.sol";
import {LiquidityAmounts} from "@uniswap/v4-core/test/utils/LiquidityAmounts.sol";
import {CapToken} from "../src/CapToken.sol";
import {RolloverVault} from "../src/RolloverVault.sol";
import {IUSDC} from "../src/interfaces/IUSDC.sol";

/// @notice Deploys Rollover on Sepolia: CAP, the vault with its policy, fee and agent, the CAP/USDC v4 pool at
///         1 CAP = 1 USDC, and the team's seed liquidity in a narrow range around that price.
/// @dev Run from `contracts/` with the env from `.env.example`:
///      `forge script script/Deploy.s.sol --rpc-url sepolia --private-key $DEPLOYER_PRIVATE_KEY --broadcast --slow
///      --skip-simulation --verify`
///      The signer becomes the admin. It needs Sepolia ETH and `POOL_USDC` of USDC (6 decimals).
///      `--skip-simulation` makes forge take each gas limit from the node. Sepolia now charges far more gas to create
///      state than the local `cancun` simulation does: CAP took 7.3M gas and the vault 33.9M, about 6 times the local
///      figure, so a locally simulated limit runs out of gas. `--slow` sends each transaction after the previous one
///      is mined, so every estimate sees the contracts deployed before it.
contract Deploy is Script {
    /// @notice Settings read from the environment.
    struct Config {
        address agent;
        IUSDC usdc;
        IPoolManager poolManager;
        uint64 epochLength;
        uint256 unitsPerToken;
        RolloverVault.Policy policy;
        uint16 feeBps;
        uint256 poolUsdc;
    }

    /// @notice What the script deployed.
    struct Deployment {
        CapToken cap;
        RolloverVault vault;
        PoolModifyLiquidityTest liquidityRouter;
        uint128 liquidity;
        BalanceDelta seeded;
    }

    /// @dev sqrtPriceX96 is sqrt(currency1 per currency0) * 2^96. One CAP (1e18) per USDC (1e6) is a ratio of
    ///      1e12, so the square root is 1e6 when USDC is currency0 and 1e-6 when it is currency1.
    uint160 internal constant SQRT_PRICE_USDC_FIRST = 79_228_162_514_264_337_593_543_950_336_000_000;
    uint160 internal constant SQRT_PRICE_CAP_FIRST = 79_228_162_514_264_337_593_543;

    /// @dev Seed liquidity spans 1,200 ticks each side of the start price, about +/-12.7%. Compounding only buys
    ///      CAP, so the price drifts up; this range keeps about 20 demo epochs of revenue in range while giving
    ///      roughly 17 times the depth of a full-range position with the same USDC.
    int24 internal constant RANGE_TICKS = 1_200;

    /// @notice The seed position: its tick range, its liquidity and the CAP it takes.
    struct SeedPosition {
        int24 tickLower;
        int24 tickUpper;
        uint128 liquidity;
        uint256 capNeeded;
    }

    error InsufficientUsdc(uint256 balance, uint256 needed);

    function run() external returns (Deployment memory deployment) {
        Config memory config = readConfig();
        address deployer = msg.sender;
        vm.startBroadcast(deployer);
        deployment = deploy(config, deployer);
        vm.stopBroadcast();

        console.log("deployer (admin)", deployer);
        console.log("CAP             ", address(deployment.cap));
        console.log("RolloverVault   ", address(deployment.vault));
        console.log("liquidity router", address(deployment.liquidityRouter));
        console.log("pool liquidity  ", deployment.liquidity);
        console.log("currency0 seeded", -int256(deployment.seeded.amount0()));
        console.log("currency1 seeded", -int256(deployment.seeded.amount1()));
    }

    /// @notice Reads the deploy settings; every variable is required.
    function readConfig() public view returns (Config memory) {
        return Config({
            agent: vm.envAddress("AGENT_ADDRESS"),
            usdc: IUSDC(vm.envAddress("USDC")),
            poolManager: IPoolManager(vm.envAddress("POOL_MANAGER")),
            epochLength: SafeCast.toUint64(vm.envUint("EPOCH_SECONDS")),
            unitsPerToken: vm.envUint("UNITS_PER_TOKEN"),
            policy: RolloverVault.Policy({
                minReserveBps: SafeCast.toUint16(vm.envUint("MIN_RESERVE_BPS")),
                floorPerUnit: SafeCast.toUint128(vm.envUint("FLOOR_PER_UNIT"))
            }),
            feeBps: SafeCast.toUint16(vm.envUint("FEE_BPS")),
            poolUsdc: vm.envUint("POOL_USDC")
        });
    }

    /// @notice Deploys and wires everything as `deployer`, which must be the broadcasting account.
    function deploy(Config memory config, address deployer) public returns (Deployment memory deployment) {
        uint256 balance = config.usdc.balanceOf(deployer);
        if (balance < config.poolUsdc) revert InsufficientUsdc(balance, config.poolUsdc);

        deployment.cap = new CapToken(deployer);
        deployment.vault = new RolloverVault(
            deployment.cap,
            config.usdc,
            config.poolManager,
            deployer,
            config.agent,
            config.epochLength,
            config.unitsPerToken,
            config.policy
        );
        deployment.vault.setFeeBps(config.feeBps);
        _seedPool(config, deployment, deployer);
    }

    /// @dev Opens the pool, mints the CAP side of the seed position to the deployer, and adds the position
    ///      through v4-core's liquidity router, which pulls both tokens from the deployer. Records the router,
    ///      the liquidity and the amounts paid in `deployment`.
    function _seedPool(Config memory config, Deployment memory deployment, address deployer) private {
        PoolKey memory key = deployment.vault.poolKey();
        SeedPosition memory position = _openPool(config, key);

        PoolModifyLiquidityTest router = new PoolModifyLiquidityTest(config.poolManager);
        deployment.cap.mint(deployer, position.capNeeded);
        SafeERC20.forceApprove(deployment.cap, address(router), position.capNeeded);
        SafeERC20.forceApprove(config.usdc, address(router), config.poolUsdc);
        deployment.seeded = router.modifyLiquidity(
            key,
            IPoolManager.ModifyLiquidityParams({
                tickLower: position.tickLower,
                tickUpper: position.tickUpper,
                liquidityDelta: SafeCast.toInt256(uint256(position.liquidity)),
                salt: bytes32(0)
            }),
            ""
        );
        deployment.liquidityRouter = router;
        deployment.liquidity = position.liquidity;
    }

    /// @dev Initializes the pool at 1 CAP = 1 USDC and sizes a position of `RANGE_TICKS` each side that takes at
    ///      most `poolUsdc`. The CAP side gets one extra base unit because the pool rounds amounts owed up.
    function _openPool(Config memory config, PoolKey memory key) private returns (SeedPosition memory position) {
        bool usdcFirst = Currency.unwrap(key.currency0) == address(config.usdc);
        uint160 sqrtPriceX96 = usdcFirst ? SQRT_PRICE_USDC_FIRST : SQRT_PRICE_CAP_FIRST;
        int24 tick = config.poolManager.initialize(key, sqrtPriceX96);
        int24 center = tick - tick % key.tickSpacing;
        position.tickLower = center - RANGE_TICKS;
        position.tickUpper = center + RANGE_TICKS;

        uint160 sqrtLower = TickMath.getSqrtPriceAtTick(position.tickLower);
        uint160 sqrtUpper = TickMath.getSqrtPriceAtTick(position.tickUpper);
        position.liquidity = usdcFirst
            ? LiquidityAmounts.getLiquidityForAmount0(sqrtPriceX96, sqrtUpper, config.poolUsdc)
            : LiquidityAmounts.getLiquidityForAmount1(sqrtLower, sqrtPriceX96, config.poolUsdc);
        (uint256 amount0, uint256 amount1) =
            LiquidityAmounts.getAmountsForLiquidity(sqrtPriceX96, sqrtLower, sqrtUpper, position.liquidity);
        position.capNeeded = (usdcFirst ? amount1 : amount0) + 1;
    }
}
