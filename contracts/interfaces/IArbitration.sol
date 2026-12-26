// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

/// @notice Minimal ERC-792 arbitrator surface.
/// @dev The two functions below have identical signatures in Kleros V1
///      (KlerosLiquid / xKlerosLiquid) and in the native-fee path of Kleros V2
///      (IArbitratorV2 / ForeignGateway). `currentRuling` is deliberately left out
///      because its return type differs between V1 and V2 and the escrow never reads it.
interface IArbitrator {
    function createDispute(uint256 _choices, bytes calldata _extraData)
        external
        payable
        returns (uint256 disputeID);

    function arbitrationCost(bytes calldata _extraData) external view returns (uint256 cost);
}

/// @notice ERC-792 arbitrable callback. Same signature in Kleros V1 and V2.
interface IArbitrable {
    event Ruling(IArbitrator indexed _arbitrator, uint256 indexed _disputeID, uint256 _ruling);

    function rule(uint256 _disputeID, uint256 _ruling) external;
}

/// @notice ERC-1497 evidence standard events (Kleros V1 court interface).
interface IEvidence {
    event MetaEvidence(uint256 indexed _metaEvidenceID, string _evidence);
    event Evidence(
        IArbitrator indexed _arbitrator, uint256 indexed _evidenceGroupID, address indexed _party, string _evidence
    );
    event Dispute(
        IArbitrator indexed _arbitrator,
        uint256 indexed _disputeID,
        uint256 _metaEvidenceID,
        uint256 _evidenceGroupID
    );
}
