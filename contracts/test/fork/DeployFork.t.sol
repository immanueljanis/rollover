/// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Test} from "forge-std/Test.sol";
import {SafeCast} from "@openzeppelin/contracts/utils/math/SafeCast.sol";
import {IPoolManager} from "@uniswap/v4-core/src/interfaces/IPoolManager.sol";
import {PoolKey} from "@uniswap/v4-core/src/types/PoolKey.sol";
import {StateLibrary} from "@uniswap/v4-core/src/libraries/StateLibrary.sol";
import {Deploy} from "../../script/Deploy.s.sol";
import {RolloverVault} from "../../src/RolloverVault.sol";
import {IUSDC} from "../../src/interfaces/IUSDC.sol";

/// @notice Runs the deploy script on a Sepolia fork with the values from `.env.example`. The test contract calls
///         `run`, so it is the deployer. Checks the wiring, the seeded pool, and that a demo-sized compound fits.
/// @dev The script sizes the seed position differently when USDC is currency0 or currency1. CAP is the
///      deployer's first contract, so each concrete test sets the deployer's nonce to put CAP on one side.
abstract contract DeployForkTest is Test {
    IUSDC internal constant USDC = IUSDC(0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238);
    IPoolManager internal constant POOL_MANAGER = IPoolManager(0xE03A1074c86CFeDd5C142C4F04F1a1536e203543);
    uint256 internal constant POOL_USDC = 10e6;
    uint256 internal constant FORK_LAG = 5;

    address internal agent = makeAddr("agent");
    uint256 internal forkId;
    Deploy.Deployment internal deployment;

    function setUp() public {
        forkId = vm.createSelectFork(vm.envOr("RPC_URL", string("https://ethereum-sepolia-rpc.publicnode.com")));
        vm.rollFork(block.number - FORK_LAG);
        vm.setEnv("AGENT_ADDRESS", vm.toString(agent));
        vm.setEnv("USDC", vm.toString(address(USDC)));
        vm.setEnv("POOL_MANAGER", vm.toString(address(POOL_MANAGER)));
        vm.setEnv("EPOCH_SECONDS", "60");
        vm.setEnv("UNITS_PER_TOKEN", "10");
        vm.setEnv("MIN_RESERVE_BPS", "4000");
        vm.setEnv("FLOOR_PER_UNIT", "5000");
        vm.setEnv("FEE_BPS", "1000");
        vm.setEnv("POOL_USDC", vm.toString(POOL_USDC));
        deal(address(USDC), address(this), POOL_USDC);
        Deploy script = new Deploy();
        _setNonceSoCapSorts(_capBelowUsdc());

        deployment = script.run();
        assertEq(address(deployment.cap) < address(USDC), _capBelowUsdc());
    }

    function test_WiresVaultFromEnv() public view {
        RolloverVault vault = deployment.vault;

        assertEq(vault.owner(), address(this));
        assertEq(deployment.cap.owner(), address(this));
        assertEq(vault.asset(), address(deployment.cap));
        assertEq(address(vault.usdc()), address(USDC));
        assertEq(address(vault.poolManager()), address(POOL_MANAGER));
        assertEq(vault.agent(), agent);
        assertEq(vault.epochLength(), 60);
        assertEq(vault.unitsPerToken(), 10);
        assertEq(vault.feeBps(), 1_000);
        RolloverVault.Policy memory policy = vault.policyAt(0);
        assertEq(policy.minReserveBps, 4_000);
        assertEq(policy.floorPerUnit, 5_000);
    }

    function test_SeedsPoolWithTheDeployersUsdc() public view {
        PoolKey memory key = deployment.vault.poolKey();
        (uint160 sqrtPriceX96,,,) = StateLibrary.getSlot0(POOL_MANAGER, key.toId());

        assertGt(sqrtPriceX96, 0);
        assertEq(StateLibrary.getLiquidity(POOL_MANAGER, key.toId()), deployment.liquidity);
        assertGt(deployment.liquidity, 0);
        assertLe(USDC.balanceOf(address(this)), 1);
        assertLe(deployment.cap.balanceOf(address(this)), 1);
        assertLt(deployment.seeded.amount0(), 0);
        assertLt(deployment.seeded.amount1(), 0);
    }

    /// @dev About one demo epoch of revenue after the fee: 45 units at 0.008 USDC.
    function test_DemoSizedCompoundFitsTheDefaultSlippage() public {
        deal(address(USDC), address(deployment.vault), 360_000);

        vm.prank(agent);
        uint256 capOut = deployment.vault.compound(0);

        assertGt(capOut, 0.32 ether * 99 / 100);
    }

    function test_RevertWhen_DeployerLacksPoolUsdc() public {
        Deploy script = new Deploy();
        Deploy.Config memory config = script.readConfig();
        address poor = makeAddr("poor");

        vm.expectRevert(abi.encodeWithSelector(Deploy.InsufficientUsdc.selector, 0, POOL_USDC));
        _deploy(script, config, poor);
    }

    /// @notice True to deploy CAP at an address below USDC, which makes USDC currency1.
    function _capBelowUsdc() internal pure virtual returns (bool);

    /// @dev Moves the nonce forward until CAP sorts on the wanted side. A broadcast from this contract account
    ///      creates its first contract at nonce n + 1 (measured with Foundry 1.7: setting nonce 9 put CAP at the
    ///      nonce 10 address). `setUp` asserts the outcome, so a change in that behavior fails loudly.
    function _setNonceSoCapSorts(bool below) private {
        uint8 nonce = SafeCast.toUint8(vm.getNonce(address(this)));
        while (nonce < 126 && _createdBelowUsdc(nonce + 1) != below) {
            ++nonce;
        }
        vm.setNonce(address(this), nonce);
    }

    /// @dev CREATE address of this contract at `nonce`, from the RLP of [address, nonce]; valid for nonces 1 to 127.
    function _createdBelowUsdc(uint8 nonce) private view returns (bool) {
        bytes32 hash = keccak256(abi.encodePacked(bytes1(0xd6), bytes1(0x94), address(this), nonce));
        return address(uint160(uint256(hash))) < address(USDC);
    }

    /// @notice Accepts ETH like the deployer EOA does. The liquidity router refunds any ETH it holds to its caller,
    ///         and on a fork its fresh address can already hold Sepolia ETH.
    receive() external payable {}

    function _deploy(Deploy script, Deploy.Config memory config, address deployer)
        private
        returns (Deploy.Deployment memory)
    {
        return script.deploy(config, deployer);
    }
}

/// @notice CAP above USDC: USDC is currency0.
contract DeployForkUsdcFirstTest is DeployForkTest {
    function _capBelowUsdc() internal pure override returns (bool) {
        return false;
    }
}

/// @notice CAP below USDC: USDC is currency1.
contract DeployForkCapFirstTest is DeployForkTest {
    function _capBelowUsdc() internal pure override returns (bool) {
        return true;
    }
}
