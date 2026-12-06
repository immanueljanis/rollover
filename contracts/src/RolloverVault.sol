/// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {ERC4626} from "@openzeppelin/contracts/token/ERC20/extensions/ERC4626.sol";
import {IERC20Metadata} from "@openzeppelin/contracts/token/ERC20/extensions/IERC20Metadata.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";
import {SafeCast} from "@openzeppelin/contracts/utils/math/SafeCast.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {IPoolManager} from "@uniswap/v4-core/src/interfaces/IPoolManager.sol";
import {IUnlockCallback} from "@uniswap/v4-core/src/interfaces/callback/IUnlockCallback.sol";
import {IHooks} from "@uniswap/v4-core/src/interfaces/IHooks.sol";
import {PoolKey} from "@uniswap/v4-core/src/types/PoolKey.sol";
import {Currency} from "@uniswap/v4-core/src/types/Currency.sol";
import {BalanceDelta} from "@uniswap/v4-core/src/types/BalanceDelta.sol";
import {StateLibrary} from "@uniswap/v4-core/src/libraries/StateLibrary.sol";
import {TickMath} from "@uniswap/v4-core/src/libraries/TickMath.sol";
import {IUSDC} from "./interfaces/IUSDC.sol";

/// @title RolloverVault
/// @notice Pools a perishable capacity token (CAP) and mints rCAP shares. Sales revenue is compounded into
///         more CAP, so the CAP behind each share rises over time, the way a liquid staking token's rate does.
/// @dev Redemption is plain ERC-4626: a share holder can exit at any time without any other role's approval.
contract RolloverVault is ERC4626, Ownable, IUnlockCallback {
    /// @notice The owners' selling rules for an epoch.
    /// @param minReserveBps Share of epoch capacity, in basis points, that can never be sold.
    /// @param floorPerUnit Lowest price per capacity unit, in USDC base units (6 decimals).
    struct Policy {
        uint16 minReserveBps;
        uint128 floorPerUnit;
    }

    /// @notice How much of one epoch's capacity the agent may sell, and on what terms.
    /// @param capacity Epoch capacity in units, fixed when the window opens.
    /// @param reserve Units held back for owners.
    /// @param sellable Units buyers may buy.
    /// @param sold Units sold so far.
    /// @param startPrice Price per unit when the epoch starts, in USDC base units.
    /// @param policy The policy in force when the window opened. Later policy changes never alter it.
    /// @param opened True once the window exists.
    struct Window {
        uint256 capacity;
        uint256 reserve;
        uint256 sellable;
        uint256 sold;
        uint256 startPrice;
        Policy policy;
        bool opened;
    }

    /// @notice One buyer payment for capacity already served, with the buyer's EIP-3009 authorization to pay
    ///         the vault.
    /// @param epoch The epoch whose window the units count against.
    /// @param buyer The payer, who signed the authorization.
    /// @param units Capacity units served.
    /// @param amount USDC base units paid.
    /// @param validAfter Authorization start, as signed.
    /// @param validBefore Authorization end, as signed.
    /// @param nonce Authorization nonce, as signed.
    struct Sale {
        uint256 epoch;
        address buyer;
        uint256 units;
        uint256 amount;
        uint256 validAfter;
        uint256 validBefore;
        bytes32 nonce;
        uint8 v;
        bytes32 r;
        bytes32 s;
    }

    /// @dev Shares carry 6 extra decimals so the first-depositor inflation attack costs 10^6 times
    ///      what it can steal (design D2).
    uint8 private constant DECIMALS_OFFSET = 6;

    uint16 private constant MAX_BPS = 10_000;

    /// @dev The protocol fee can never exceed 10% of revenue (design D9).
    uint16 private constant MAX_FEE_BPS = 1_000;

    /// @notice LP fee of the CAP/USDC pool: 0.30% (design D8).
    uint24 public constant POOL_FEE = 3_000;

    /// @notice Tick spacing of the CAP/USDC pool, the standard one for a 0.30% fee.
    int24 public constant POOL_TICK_SPACING = 60;

    uint256 private constant Q96 = 2 ** 96;

    /// @notice Timestamp at which epoch 0 starts (the deployment time).
    uint256 public immutable genesis;

    /// @notice Seconds per epoch. Capacity resets at every epoch boundary (design D4).
    uint64 public immutable epochLength;

    /// @notice Capacity units that one whole CAP grants per epoch.
    uint256 public immutable unitsPerToken;

    /// @dev 10 ** CAP decimals, so `capacity` works in whole tokens.
    uint256 private immutable capUnit;

    /// @notice The token buyers pay in. Revenue stays in the vault until it is compounded into CAP.
    IUSDC public immutable usdc;

    /// @notice The Uniswap v4 PoolManager that holds the CAP/USDC pool.
    IPoolManager public immutable poolManager;

    /// @dev v4 orders a pool's two currencies by address; this records which side USDC is on.
    bool private immutable usdcIsCurrency0;

    /// @notice The planning agent. It may only open windows, settle sales and compound; no function lets it
    ///         move vault assets anywhere else (design D9).
    address public agent;

    /// @notice First epoch of `scheduledPolicy`; 0 while nothing is scheduled.
    uint256 public scheduledPolicyEpoch;

    Policy private activePolicy;
    Policy private scheduledPolicy;

    mapping(uint256 epoch => Window) private windows;

    /// @notice Share of each compound's USDC, in basis points, paid to the admin before the swap.
    uint16 public feeBps;

    /// @notice Most a compound may fill below the pool price at call time, in basis points. The 0.30% pool fee
    ///         counts against it.
    uint16 public maxSlippageBps = 100;

    event AgentSet(address indexed agent);
    event FeeSet(uint16 feeBps);
    event MaxSlippageSet(uint16 maxSlippageBps);
    event Compounded(uint256 revenue, uint256 fee, uint256 usdcIn, uint256 capOut);
    event PolicyScheduled(uint256 indexed fromEpoch, uint16 minReserveBps, uint128 floorPerUnit);
    event WindowOpened(uint256 indexed epoch, uint256 capacity, uint256 reserve, uint256 sellable, uint256 startPrice);
    event SaleSettled(uint256 indexed epoch, address indexed buyer, uint256 units, uint256 amount);

    error ZeroAddress();
    error InvalidEpochLength();
    error InvalidUnitsPerToken();
    error InvalidMinReserveBps();
    error NotAgent();
    error WindowExists();
    error EpochClosed();
    error EpochTooFar();
    error OverReserve();
    error BelowFloor();
    error EpochNotStarted();
    error WindowSoldOut();
    error FeeTooHigh();
    error InvalidMaxSlippageBps();
    error NothingToCompound();
    error NotPoolManager();
    error SlippageExceeded();

    /// @param cap The capacity token the vault pools.
    /// @param usdc_ The token buyers pay in.
    /// @param poolManager_ The Uniswap v4 PoolManager of the CAP/USDC pool.
    /// @param admin The policy admin.
    /// @param agent_ The planning agent.
    /// @param epochLength_ Seconds per epoch.
    /// @param unitsPerToken_ Capacity units one whole CAP grants per epoch.
    /// @param policy The selling rules from epoch 0.
    constructor(
        IERC20Metadata cap,
        IUSDC usdc_,
        IPoolManager poolManager_,
        address admin,
        address agent_,
        uint64 epochLength_,
        uint256 unitsPerToken_,
        Policy memory policy
    ) ERC20("Rollover CAP", "rCAP") ERC4626(cap) Ownable(admin) {
        if (address(usdc_) == address(0) || address(poolManager_) == address(0)) {
            revert ZeroAddress();
        }
        if (epochLength_ == 0) revert InvalidEpochLength();
        if (unitsPerToken_ == 0) revert InvalidUnitsPerToken();
        _checkPolicy(policy);
        usdc = usdc_;
        poolManager = poolManager_;
        usdcIsCurrency0 = address(usdc_) < address(cap);
        genesis = block.timestamp;
        epochLength = epochLength_;
        unitsPerToken = unitsPerToken_;
        _setAgent(agent_);
        activePolicy = policy;
        emit PolicyScheduled(0, policy.minReserveBps, policy.floorPerUnit);
        capUnit = 10 ** cap.decimals();
    }

    /// @notice Replaces the planning agent, for example after a key rotation.
    function setAgent(address agent_) external onlyOwner {
        _setAgent(agent_);
    }

    /// @notice Sets the protocol fee, at most 10% of revenue. The fee is taken only from USDC revenue, never
    ///         from deposited CAP.
    function setFeeBps(uint16 feeBps_) external onlyOwner {
        if (feeBps_ > MAX_FEE_BPS) revert FeeTooHigh();
        feeBps = feeBps_;
        emit FeeSet(feeBps_);
    }

    /// @notice Sets how far below the pool price a compound may fill.
    function setMaxSlippageBps(uint16 maxSlippageBps_) external onlyOwner {
        if (maxSlippageBps_ > MAX_BPS) revert InvalidMaxSlippageBps();
        maxSlippageBps = maxSlippageBps_;
        emit MaxSlippageSet(maxSlippageBps_);
    }

    /// @notice Schedules `policy` from the first later epoch without an open window, so no open window ever
    ///         changes its rules. That is the next epoch, or the one after it when the agent already opened
    ///         the next epoch's window.
    /// @dev A schedule whose first epoch has already started is promoted to active before it is replaced.
    ///      Two calls in one epoch leave only the second schedule. A replaced schedule that an open window
    ///      already uses lives on in that window's copy.
    function setPolicy(Policy calldata policy) external onlyOwner {
        _checkPolicy(policy);
        uint256 epoch = currentEpoch();
        if (scheduledPolicyEpoch != 0 && epoch >= scheduledPolicyEpoch) activePolicy = scheduledPolicy;
        uint256 fromEpoch = windows[epoch + 1].opened ? epoch + 2 : epoch + 1;
        scheduledPolicy = policy;
        scheduledPolicyEpoch = fromEpoch;
        emit PolicyScheduled(fromEpoch, policy.minReserveBps, policy.floorPerUnit);
    }

    /// @notice Opens the sell window for the current or the next epoch. The agent opens epoch N+1 during
    ///         epoch N, so the window is mined before the epoch starts (design D4).
    /// @dev Fixes the epoch's capacity from current holdings, so deposits made after this call do not change
    ///      what may be sold. The minimum reserve rounds up, in the owners' favor.
    /// @param epoch The epoch the window sells.
    /// @param reserve Units held back for owners; at least the policy minimum.
    /// @param sellable Units for buyers; at most capacity minus `reserve`.
    /// @param startPrice Price per unit when the epoch starts; at least the policy floor.
    function openWindow(uint256 epoch, uint256 reserve, uint256 sellable, uint256 startPrice) external {
        _checkAgent();
        uint256 current = currentEpoch();
        if (epoch < current) revert EpochClosed();
        if (epoch > current + 1) revert EpochTooFar();
        if (windows[epoch].opened) revert WindowExists();

        Policy memory policy = policyAt(epoch);
        uint256 epochCapacity = capacity();
        uint256 minReserve = Math.mulDiv(epochCapacity, policy.minReserveBps, MAX_BPS, Math.Rounding.Ceil);
        if (reserve < minReserve || reserve > epochCapacity || sellable > epochCapacity - reserve) {
            revert OverReserve();
        }
        if (startPrice < policy.floorPerUnit) revert BelowFloor();

        windows[epoch] = Window({
            capacity: epochCapacity,
            reserve: reserve,
            sellable: sellable,
            sold: 0,
            startPrice: startPrice,
            policy: policy,
            opened: true
        });
        emit WindowOpened(epoch, epochCapacity, reserve, sellable, startPrice);
    }

    /// @notice Settles a batch of sales into the vault. Each sale pulls the buyer's USDC through
    ///         `receiveWithAuthorization`, which only the payee may call, so every payment passes these checks.
    /// @dev Sales are checked in order and the batch is all-or-nothing: one failing sale reverts every sale.
    ///      A sale may name the current epoch or the one that just ended, so a batch sent right after an epoch
    ///      boundary still counts against the right window (design D4).
    function settleSales(Sale[] calldata sales) external {
        _checkAgent();
        uint256 current = currentEpoch();
        for (uint256 i = 0; i < sales.length; ++i) {
            _settle(sales[i], current);
        }
    }

    /// @notice Swaps the vault's USDC revenue, minus the protocol fee, into CAP through the v4 pool. The CAP
    ///         stays in the vault, so every share is backed by more CAP.
    /// @dev The fee goes to the admin before the swap. If the swap fails, the fee transfer reverts with it.
    ///      The event comes after the PoolManager call because only the swap knows `capOut`; the PoolManager
    ///      and USDC are fixed at deployment and do not call back into `compound`.
    ///      forge-lint: disable-next-item(reentrancy-events)
    /// @param minCapOut The least CAP the caller accepts.
    /// @return capOut CAP received.
    function compound(uint256 minCapOut) external returns (uint256 capOut) {
        _checkAgent();
        uint256 revenue = usdc.balanceOf(address(this));
        if (revenue == 0) revert NothingToCompound();
        uint256 fee = revenue * feeBps / MAX_BPS;
        if (fee != 0) SafeERC20.safeTransfer(usdc, owner(), fee);
        uint256 usdcIn;
        (usdcIn, capOut) = abi.decode(poolManager.unlock(abi.encode(revenue - fee, minCapOut)), (uint256, uint256));
        emit Compounded(revenue, fee, usdcIn, capOut);
    }

    /// @notice Runs the compound swap inside the PoolManager lock: swap exact USDC in, check slippage, pay the
    ///         USDC and take the CAP.
    /// @dev Only the PoolManager may call this. It calls back only the address that called `unlock`, so the
    ///      swap can run only from `compound`. A thin pool can fill part of the input; the slippage check uses
    ///      the USDC actually paid.
    function unlockCallback(bytes calldata data) external returns (bytes memory) {
        if (msg.sender != address(poolManager)) revert NotPoolManager();
        (uint256 usdcIn, uint256 minCapOut) = abi.decode(data, (uint256, uint256));
        PoolKey memory key = poolKey();
        (uint160 sqrtPriceX96,,,) = StateLibrary.getSlot0(poolManager, key.toId());

        BalanceDelta delta = poolManager.swap(
            key,
            IPoolManager.SwapParams({
                zeroForOne: usdcIsCurrency0,
                amountSpecified: -SafeCast.toInt256(usdcIn),
                sqrtPriceLimitX96: usdcIsCurrency0 ? TickMath.MIN_SQRT_PRICE + 1 : TickMath.MAX_SQRT_PRICE - 1
            }),
            ""
        );
        (int128 usdcDelta, int128 capDelta) =
            usdcIsCurrency0 ? (delta.amount0(), delta.amount1()) : (delta.amount1(), delta.amount0());
        uint256 usdcPaid = SafeCast.toUint256(-int256(usdcDelta));
        uint256 capOut = SafeCast.toUint256(int256(capDelta));
        if (capOut < minCapOut || capOut < _minOutAtSpot(usdcPaid, sqrtPriceX96)) revert SlippageExceeded();

        poolManager.sync(Currency.wrap(address(usdc)));
        SafeERC20.safeTransfer(usdc, address(poolManager), usdcPaid);
        uint256 settled = poolManager.settle();
        poolManager.take(Currency.wrap(asset()), address(this), capOut);
        return abi.encode(settled, capOut);
    }

    /// @notice The CAP/USDC pool the vault compounds through: 0.30% fee, no hook.
    function poolKey() public view returns (PoolKey memory) {
        (address currency0, address currency1) = usdcIsCurrency0 ? (address(usdc), asset()) : (asset(), address(usdc));
        return PoolKey({
            currency0: Currency.wrap(currency0),
            currency1: Currency.wrap(currency1),
            fee: POOL_FEE,
            tickSpacing: POOL_TICK_SPACING,
            hooks: IHooks(address(0))
        });
    }

    /// @notice The sell window of `epoch`; `opened` is false when the agent has not opened one.
    function windowOf(uint256 epoch) external view returns (Window memory) {
        return windows[epoch];
    }

    /// @notice The policy that governs `epoch`.
    /// @dev An epoch with a window answers with the window's copy. Otherwise the answer is exact for the
    ///      current epoch and later ones.
    function policyAt(uint256 epoch) public view returns (Policy memory) {
        Window storage window = windows[epoch];
        if (window.opened) return window.policy;
        if (scheduledPolicyEpoch != 0 && epoch >= scheduledPolicyEpoch) return scheduledPolicy;
        return activePolicy;
    }

    /// @notice The epoch that contains the current block.
    function currentEpoch() public view returns (uint256) {
        return (block.timestamp - genesis) / epochLength;
    }

    /// @notice Timestamp at which `epoch` starts.
    function epochStart(uint256 epoch) public view returns (uint256) {
        return genesis + epoch * epochLength;
    }

    /// @notice Capacity units the vault's current holdings grant per epoch.
    /// @dev A window fixes this value for its epoch when it opens, so later deposits do not change it.
    function capacity() public view returns (uint256) {
        return totalAssets() * unitsPerToken / capUnit;
    }

    /// @dev The zero address would leave windows, settlement and compounding without a caller.
    function _setAgent(address agent_) private {
        if (agent_ == address(0)) revert ZeroAddress();
        agent = agent_;
        emit AgentSet(agent_);
    }

    /// @dev An epoch without a window has nothing sellable, so its sales fail as sold out. The floor check
    ///      multiplies instead of dividing, so it never rounds in the buyer's favor. The loop lints are off on
    ///      purpose: a batch must revert as a whole, and the call goes to the immutable USDC token, which does
    ///      not call back.
    ///      forge-lint: disable-next-item(calls-loop,require-revert-in-loop,reentrancy-events)
    function _settle(Sale calldata sale, uint256 current) private {
        if (sale.epoch > current) revert EpochNotStarted();
        if (sale.epoch + 1 < current) revert EpochClosed();
        Window storage window = windows[sale.epoch];
        uint256 sold = window.sold + sale.units;
        if (sold > window.sellable) revert WindowSoldOut();
        if (sale.amount < sale.units * window.policy.floorPerUnit) revert BelowFloor();
        window.sold = sold;
        emit SaleSettled(sale.epoch, sale.buyer, sale.units, sale.amount);
        usdc.receiveWithAuthorization(
            sale.buyer,
            address(this),
            sale.amount,
            sale.validAfter,
            sale.validBefore,
            sale.nonce,
            sale.v,
            sale.r,
            sale.s
        );
    }

    /// @dev CAP that `usdcIn` buys at the spot price, less `maxSlippageBps`. `sqrtPriceX96` is
    ///      sqrt(currency1 per currency0) * 2^96, so USDC as currency0 multiplies by the price and USDC as
    ///      currency1 divides by it.
    function _minOutAtSpot(uint256 usdcIn, uint160 sqrtPriceX96) private view returns (uint256) {
        uint256 spotOut = usdcIsCurrency0
            ? Math.mulDiv(Math.mulDiv(usdcIn, sqrtPriceX96, Q96), sqrtPriceX96, Q96)
            : Math.mulDiv(Math.mulDiv(usdcIn, Q96, sqrtPriceX96), Q96, sqrtPriceX96);
        return spotOut * (MAX_BPS - maxSlippageBps) / MAX_BPS;
    }

    /// @dev Windows, settlement and compounding are the agent's only powers (design D9).
    function _checkAgent() private view {
        if (msg.sender != agent) revert NotAgent();
    }

    /// @dev A reserve above 100% of capacity has no meaning.
    function _checkPolicy(Policy memory policy) private pure {
        if (policy.minReserveBps > MAX_BPS) revert InvalidMinReserveBps();
    }

    /// @dev Virtual shares for inflation-attack resistance; see `DECIMALS_OFFSET`.
    function _decimalsOffset() internal pure override returns (uint8) {
        return DECIMALS_OFFSET;
    }
}
