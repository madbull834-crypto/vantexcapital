// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20Permit} from "@openzeppelin/contracts/token/ERC20/extensions/IERC20Permit.sol";
import {VantexCapital} from "../VantexCapital.sol";

/// @dev Test-only compatibility surface for completed/disabled production entry points.
contract VantexCapitalHarness is VantexCapital {
    event FreeRegistrationDisabled();

    modifier freeRegistrationAllowedForTest() {
        if (freeRegistrationDisabled) revert InvestmentRequired();
        _;
    }

    function register(address referrer, Leg leg, Split split) external whenNotPaused freeRegistrationAllowedForTest {
        _register(msg.sender, referrer, referrer, leg, split, RewardMode.ROI);
    }

    function registerWithMode(address referrer, Leg leg, Split split, RewardMode mode)
        external whenNotPaused freeRegistrationAllowedForTest
    {
        _register(msg.sender, referrer, referrer, leg, split, mode);
    }

    function registerWithSponsor(address sponsor, address referrer, Leg leg, Split split, RewardMode mode)
        external whenNotPaused freeRegistrationAllowedForTest
    {
        _register(msg.sender, sponsor, referrer, leg, split, mode);
    }

    function registerAndInvestWithPermit(
        address referrer,
        Leg leg,
        Split split,
        uint256 amount,
        Plan plan,
        uint256 deadline,
        uint8 v,
        bytes32 r,
        bytes32 s
    ) external nonReentrant whenNotPaused {
        _register(msg.sender, referrer, referrer, leg, split, RewardMode.ROI);
        IERC20Permit(address(paymentToken)).permit(msg.sender, address(this), amount, deadline, v, r, s);
        _invest(msg.sender, amount, plan);
    }

    function disableFreeRegistration() external onlyOwner {
        if (freeRegistrationDisabled) revert InvestmentRequired();
        freeRegistrationDisabled = true;
        emit FreeRegistrationDisabled();
    }

    function prepareLegacyImport(address sponsorRoot, address[] calldata accounts, uint256 sponsorBusiness) external onlyOwner {
        treeResetCompleted = true;
        freeRegistrationDisabled = true;
        members[sponsorRoot].personalBusiness = uint128(sponsorBusiness);
        deactivated[sponsorRoot] = true;
        for (uint256 i; i < accounts.length; ++i) deactivated[accounts[i]] = true;
    }

    function prepareAdditionalLegacyImport(address[] calldata accounts) external onlyOwner {
        for (uint256 i; i < accounts.length; ++i) deactivated[accounts[i]] = true;
    }

    function setSalaryStateForTest(address account, uint8 rank, uint8 claims, uint40 startedAt) external onlyOwner {
        members[account].salaryRank = rank;
        members[account].salaryClaims = claims;
        members[account].salaryStartedAt = startedAt;
    }
}
