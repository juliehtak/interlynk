// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {InterlynkEscrow} from "../InterlynkEscrow.sol";
import {IArbitrator, IArbitrable} from "../interfaces/IArbitration.sol";

/// @dev Recipient that tries to withdraw twice in one call. Used by tests only.
contract ReentrantRecipient {
    InterlynkEscrow public immutable escrow;
    bool public reentryBlocked;

    constructor(InterlynkEscrow _escrow) {
        escrow = _escrow;
    }

    function accept(uint256 id, bytes32 termsHash) external {
        escrow.acceptAgreement(id, termsHash);
    }

    function submit(uint256 id, uint256 index) external {
        escrow.submitMilestone(id, index, "ipfs://x", bytes32(0), "");
    }

    function attack() external {
        escrow.withdraw();
    }

    receive() external payable {
        try escrow.withdraw() {}
        catch {
            reentryBlocked = true;
        }
    }
}

/// @dev Arbitrator that calls `rule` from inside `createDispute`, before the dispute is
///      registered, and can replay rulings. Used by tests only.
contract HostileArbitrator is IArbitrator {
    bool public ruleDuringCreation;
    uint256 private _next;

    function setRuleDuringCreation(bool value) external {
        ruleDuringCreation = value;
    }

    function arbitrationCost(bytes calldata) external pure returns (uint256) {
        return 0;
    }

    function createDispute(uint256, bytes calldata) external payable returns (uint256 id) {
        id = _next++;
        if (ruleDuringCreation) IArbitrable(msg.sender).rule(id, 2);
    }

    function forceRule(IArbitrable target, uint256 id, uint256 ruling) external {
        target.rule(id, ruling);
    }
}
