// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {IArbitrator, IArbitrable} from "../interfaces/IArbitration.sol";

/// @title TestArbitrator
/// @notice TEST ARBITRATOR - NOT LIVE KLEROS ARBITRATION.
///         One key decides every ruling. No jurors are involved. Testnets only.
contract TestArbitrator is IArbitrator, Ownable {
    enum Status {
        None,
        Pending,
        Ruled
    }

    struct DisputeData {
        IArbitrable arbitrable;
        uint256 choices;
        uint256 ruling;
        Status status;
    }

    string public constant NOTICE = "Test Arbitrator - Not Live Kleros Arbitration";
    bool public constant isTestArbitrator = true;

    uint256 public immutable fee;
    DisputeData[] public disputes;

    event DisputeCreation(uint256 indexed _disputeID, IArbitrable indexed _arbitrable);
    event TestRulingGiven(uint256 indexed _disputeID, uint256 _ruling, address indexed _ruler);

    error MainnetNotAllowed();
    error FeeTooLow();
    error InvalidRuling();
    error NotPending();
    error TransferFailed();

    constructor(uint256 _fee, address _owner) Ownable(_owner) {
        // Gnosis (100) and Ethereum (1) hold real value; refuse to exist there.
        if (block.chainid == 100 || block.chainid == 1) revert MainnetNotAllowed();
        fee = _fee;
    }

    function arbitrationCost(bytes calldata) external view override returns (uint256) {
        return fee;
    }

    function createDispute(uint256 _choices, bytes calldata)
        external
        payable
        override
        returns (uint256 disputeID)
    {
        if (msg.value < fee) revert FeeTooLow();
        disputeID = disputes.length;
        disputes.push(DisputeData(IArbitrable(msg.sender), _choices, 0, Status.Pending));
        emit DisputeCreation(disputeID, IArbitrable(msg.sender));
    }

    /// @notice Deliver a controlled test ruling. 0 = refuse to arbitrate.
    function giveRuling(uint256 _disputeID, uint256 _ruling) external onlyOwner {
        DisputeData storage d = disputes[_disputeID];
        if (d.status != Status.Pending) revert NotPending();
        if (_ruling > d.choices) revert InvalidRuling();
        d.status = Status.Ruled;
        d.ruling = _ruling;
        emit TestRulingGiven(_disputeID, _ruling, msg.sender);
        d.arbitrable.rule(_disputeID, _ruling);
    }

    function currentRuling(uint256 _disputeID) external view returns (uint256) {
        return disputes[_disputeID].ruling;
    }

    /// @notice Recover collected test fees. Escrowed funds never pass through this contract.
    function withdrawFees() external onlyOwner {
        (bool ok,) = owner().call{value: address(this).balance}("");
        if (!ok) revert TransferFailed();
    }
}
