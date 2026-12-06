/// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";

/// @title CapToken
/// @notice Mock capacity token. Holding 1 CAP grants a fixed number of inference units per epoch at the
///         mock provider, the same way one staked Venice DIEM grants $1 of API credit per day.
/// @dev Stands in for a real provider-issued capacity token, which this build cannot custody (design D2).
contract CapToken is ERC20, Ownable {
    /// @param admin The provider account allowed to issue capacity.
    constructor(address admin) ERC20("Mock Capacity", "CAP") Ownable(admin) {}

    /// @notice Issues `amount` of capacity to `to`. Only the admin can mint, as only a provider issues capacity.
    function mint(address to, uint256 amount) external onlyOwner {
        _mint(to, amount);
    }
}
