// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Strings} from "@openzeppelin/contracts/utils/Strings.sol";

/// @notice Builds Kleros evidence JSON. Agreement text is untrusted, so every value that a
///         party wrote passes through `escapeJSON` and cannot add or replace a field.
library JurorEvidence {
    using Strings for uint256;
    using Strings for address;

    struct Statement {
        address party;
        bool byPayer;
        uint256 agreementId;
        uint256 milestoneNumber; // starts at 1, as in the app
        string reason;
        uint256 amount;
        uint256 deliveryDeadline;
        uint256 reviewDeadline;
        uint256 revisionCount;
        string deliverableUri;
        bytes32 deliverableHash;
        string statement;
    }

    function terms(address payer, address recipient, uint256 refusalRecipientBps, string memory metadata)
        internal
        pure
        returns (string memory)
    {
        return _json(
            "Agreement terms",
            string.concat(
                "The escrow contract checked that these are the terms both parties accepted.\nPayer: ",
                payer.toChecksumHexString(),
                "\nRecipient: ",
                recipient.toChecksumHexString(),
                "\nRecipient share if jurors refuse to arbitrate, in basis points: ",
                refusalRecipientBps.toString(),
                "\n\nTerms (JSON, written by the parties):\n",
                metadata
            )
        );
    }

    function statement(Statement memory s) internal pure returns (string memory) {
        string memory facts = string.concat(
            "Agreement ",
            s.agreementId.toString(),
            ", milestone ",
            s.milestoneNumber.toString(),
            "\nRaised by the ",
            s.byPayer ? "payer " : "recipient ",
            s.party.toChecksumHexString(),
            "\nReason: ",
            s.reason,
            "\nMilestone amount (wei): ",
            s.amount.toString()
        );
        string memory work = s.reviewDeadline == 0
            ? "\nSubmitted work: none"
            : string.concat(
                "\nSubmitted work: ",
                s.deliverableUri,
                "\nWork hash: ",
                uint256(s.deliverableHash).toHexString(32),
                "\nReview deadline (unix): ",
                s.reviewDeadline.toString()
            );
        return _json(
            "Dispute statement",
            string.concat(
                facts,
                "\nDelivery deadline (unix): ",
                s.deliveryDeadline.toString(),
                "\nRevisions requested: ",
                s.revisionCount.toString(),
                work,
                "\n\nStatement (written by the party):\n",
                s.statement
            )
        );
    }

    function link(address party, bool byPayer, string memory uri, bytes32 contentHash)
        internal
        pure
        returns (string memory)
    {
        return _json(
            byPayer ? "Evidence from the payer" : "Evidence from the recipient",
            string.concat(
                "Submitted by ",
                party.toChecksumHexString(),
                "\nLink: ",
                uri,
                "\nContent hash: ",
                uint256(contentHash).toHexString(32)
            )
        );
    }

    function _json(string memory name, string memory description) private pure returns (string memory) {
        return string.concat('{"name":"', name, '","description":"', Strings.escapeJSON(description), '"}');
    }
}
