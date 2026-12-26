// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {IArbitrator} from "./IArbitration.sol";

/// @notice Kleros V2 `DisputeTemplateRegistry`: stores the question jurors answer.
interface IDisputeTemplateRegistry {
    function setDisputeTemplate(string calldata _tag, string calldata _data, string calldata _dataMappings)
        external
        returns (uint256 templateId);
}

/// @notice Kleros V2 `EvidenceModule`: the evidence jurors see in the court interface.
interface IEvidenceModule {
    function submitEvidence(uint256 _arbitratorDisputeID, string calldata _evidence) external;
}

/// @notice Links a dispute to its template. Kleros is moving from the first form to the
///         second, so arbitrables on the testnet emit both.
interface IDisputeRequest {
    event DisputeRequest(
        IArbitrator indexed _arbitrator,
        uint256 indexed _arbitratorDisputeID,
        uint256 _externalDisputeID,
        uint256 _templateId,
        string _templateUri
    );
    event DisputeRequest(IArbitrator indexed _arbitrator, uint256 indexed _arbitratorDisputeID, uint256 _templateId);
}

/// @notice Arbitrum system contract. `block.number` there is the Ethereum block, not the L2 one.
interface IArbSys {
    function arbBlockNumber() external view returns (uint256);
}
