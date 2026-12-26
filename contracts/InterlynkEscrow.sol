// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {IArbitrator, IArbitrable, IEvidence} from "./interfaces/IArbitration.sol";

/// @title InterlynkEscrow
/// @notice Milestone escrow in the chain's native token between two parties, each of
///         which may be a human or an AI agent.
/// @dev There is no owner, no admin and no upgrade path. Funds leave a milestone only by:
///      payer approval, recipient claim after an unanswered review window, payer refund after
///      a missed delivery deadline, or a ruling from the arbitrator fixed at deployment.
///      Every settlement credits an internal balance; recipients pull it with `withdraw`.
contract InterlynkEscrow is IArbitrable, IEvidence, ReentrancyGuard {
    // ---------------------------------------------------------------- types

    enum ParticipantType {
        Human,
        AIAgent
    }

    enum AgreementStatus {
        None,
        Proposed, // created, waiting for the counterparty to accept
        Accepted, // both parties accepted, waiting for funding
        Active, // fully funded
        Completed, // every milestone settled
        Cancelled // withdrawn by a party before funding
    }

    enum MilestoneState {
        Pending, // not funded
        Funded,
        Submitted,
        RevisionRequested,
        Disputed, // frozen until the arbitrator rules
        Paid, // terminal: credited to the recipient
        Refunded, // terminal: credited to the payer
        Split // terminal: arbitrator refused, divided by the agreed ratio
    }

    enum DisputeReason {
        LateDelivery,
        LatePaymentOrApproval,
        IncompleteWork,
        UnsatisfactoryWork,
        AcceptanceCriteriaNotMet,
        AgreementViolation,
        Other
    }

    struct MilestoneInput {
        uint128 amount;
        uint64 deliveryDeadline;
        uint32 reviewPeriod;
    }

    struct AgreementInput {
        address payer;
        address recipient;
        ParticipantType payerType;
        ParticipantType recipientType;
        uint8 maxRevisions; // revisions the payer may request per milestone
        uint32 revisionWindow; // minimum time the recipient gets to answer a revision
        uint16 refusalRecipientBps; // recipient share if the arbitrator refuses to rule
        string metadata; // human/machine-readable conditions (JSON)
        MilestoneInput[] milestones;
    }

    struct Agreement {
        address payer;
        address recipient;
        ParticipantType payerType;
        ParticipantType recipientType;
        AgreementStatus status;
        bool payerAccepted;
        bool recipientAccepted;
        uint8 maxRevisions;
        uint8 milestoneCount;
        uint8 settledCount;
        uint16 refusalRecipientBps;
        uint32 revisionWindow;
        uint64 createdBlock; // lets clients fetch the metadata event with a one-block query
        bytes32 termsHash;
        uint256 totalAmount;
        uint256 fundedAmount;
        uint256 paidAmount; // credited to the recipient
        uint256 refundedAmount; // credited to the payer
    }

    struct Milestone {
        uint128 amount;
        uint64 deliveryDeadline;
        uint64 reviewDeadline; // set on submission
        uint32 reviewPeriod;
        uint8 revisionCount;
        MilestoneState state;
        uint256 disputeID; // meaningful only once a dispute was raised
        bytes32 deliverableHash;
    }

    struct DisputeRef {
        uint256 agreementId;
        uint8 milestoneIndex;
        bool exists;
        bool resolved;
    }

    // ------------------------------------------------------------ constants

    uint256 public constant MAX_MILESTONES = 20;
    uint256 public constant MAX_METADATA_BYTES = 16_384;
    uint256 public constant MAX_REFERENCE_BYTES = 2_048;
    uint256 public constant MIN_PERIOD = 1 minutes;
    uint256 public constant MAX_PERIOD = 90 days;
    uint256 public constant MAX_DEADLINE_HORIZON = 3650 days;
    uint256 public constant BPS = 10_000;

    uint256 public constant RULING_CHOICES = 2;
    uint256 public constant RULING_REFUSED = 0;
    uint256 public constant RULING_PAYER_WINS = 1;
    uint256 public constant RULING_RECIPIENT_WINS = 2;

    // -------------------------------------------------------------- storage

    IArbitrator public immutable arbitrator;
    bytes public arbitratorExtraData; // written once, in the constructor

    uint256 public agreementCount;
    /// @notice Sum of all milestone amounts funded and not yet settled.
    uint256 public totalLocked;
    /// @notice Sum of all credited, not yet withdrawn balances.
    uint256 public totalWithdrawable;

    mapping(address account => uint256) public withdrawable;
    mapping(uint256 agreementId => Agreement) private _agreements;
    mapping(uint256 agreementId => Milestone[]) private _milestones;
    mapping(address account => uint256[]) private _agreementsOf;
    mapping(uint256 disputeID => DisputeRef) public disputes;

    // --------------------------------------------------------------- events

    event AgreementCreated(
        uint256 indexed agreementId,
        address indexed payer,
        address indexed recipient,
        address creator,
        bytes32 termsHash,
        string metadata
    );
    event AgreementAccepted(uint256 indexed agreementId, address indexed party, bytes32 termsHash);
    event AgreementCancelled(uint256 indexed agreementId, address indexed party);
    event AgreementFunded(uint256 indexed agreementId, address indexed payer, uint256 amount);
    event AgreementCompleted(uint256 indexed agreementId);
    event WorkSubmitted(
        uint256 indexed agreementId,
        uint256 indexed milestoneIndex,
        address indexed recipient,
        string uri,
        bytes32 contentHash,
        string note,
        uint256 reviewDeadline
    );
    event RevisionRequested(
        uint256 indexed agreementId,
        uint256 indexed milestoneIndex,
        address indexed payer,
        string reason,
        uint256 newDeliveryDeadline
    );
    event MilestoneApproved(uint256 indexed agreementId, uint256 indexed milestoneIndex, address indexed payer);
    event MilestoneClaimed(uint256 indexed agreementId, uint256 indexed milestoneIndex, address indexed recipient);
    event MilestonePaid(
        uint256 indexed agreementId, uint256 indexed milestoneIndex, address indexed recipient, uint256 amount
    );
    event MilestoneRefunded(
        uint256 indexed agreementId, uint256 indexed milestoneIndex, address indexed payer, uint256 amount
    );
    event DisputeRaised(
        uint256 indexed agreementId,
        uint256 indexed milestoneIndex,
        address indexed party,
        uint256 disputeID,
        DisputeReason reason,
        string statement
    );
    event EvidenceSubmitted(
        uint256 indexed agreementId,
        uint256 indexed milestoneIndex,
        address indexed party,
        string uri,
        bytes32 contentHash
    );
    event DisputeResolved(
        uint256 indexed agreementId, uint256 indexed milestoneIndex, uint256 indexed disputeID, uint256 ruling
    );
    event Withdrawn(address indexed account, uint256 amount);

    // --------------------------------------------------------------- errors

    error UnknownAgreement();
    error UnknownMilestone();
    error UnknownDispute();
    error NotPayer();
    error NotRecipient();
    error NotParty();
    error NotArbitrator();
    error InvalidParties();
    error InvalidArbitrator();
    error InvalidMilestoneCount();
    error InvalidAmount();
    error InvalidDeadline();
    error InvalidPeriod();
    error InvalidBps();
    error InvalidMetadata();
    error InvalidReference();
    error InvalidRuling();
    error TermsMismatch();
    error AlreadyAccepted();
    error WrongAgreementStatus(AgreementStatus current);
    error WrongMilestoneState(MilestoneState current);
    error IncorrectFunding(uint256 expected, uint256 received);
    error DeadlinePassed();
    error DeadlineNotReached();
    error NoRevisionsLeft();
    error ArbitrationFeeTooLow(uint256 required, uint256 received);
    error DisputeAlreadyResolved();
    error DuplicateDisputeID();
    error NothingToWithdraw();
    error TransferFailed();

    // ---------------------------------------------------------- constructor

    /// @param _arbitrator ERC-792 arbitrator. Cannot be changed later.
    /// @param _extraData Court configuration passed through to the arbitrator.
    /// @param _metaEvidenceURI ERC-1497 meta-evidence describing the ruling options.
    constructor(IArbitrator _arbitrator, bytes memory _extraData, string memory _metaEvidenceURI) {
        if (address(_arbitrator).code.length == 0) revert InvalidArbitrator();
        arbitrator = _arbitrator;
        arbitratorExtraData = _extraData;
        emit MetaEvidence(0, _metaEvidenceURI);
    }

    // ------------------------------------------------- agreement lifecycle

    /// @notice Create an agreement. Terms can never be edited afterwards, so creating it
    ///         counts as the creator's acceptance. The counterparty must accept separately.
    function createAgreement(AgreementInput calldata input) external returns (uint256 agreementId) {
        if (input.payer == address(0) || input.recipient == address(0) || input.payer == input.recipient) {
            revert InvalidParties();
        }
        if (msg.sender != input.payer && msg.sender != input.recipient) revert NotParty();
        uint256 count = input.milestones.length;
        if (count == 0 || count > MAX_MILESTONES) revert InvalidMilestoneCount();
        if (bytes(input.metadata).length == 0 || bytes(input.metadata).length > MAX_METADATA_BYTES) {
            revert InvalidMetadata();
        }
        if (input.refusalRecipientBps > BPS) revert InvalidBps();
        _checkPeriod(input.revisionWindow);

        agreementId = ++agreementCount;
        Agreement storage a = _agreements[agreementId];

        uint256 total;
        for (uint256 i; i < count; ++i) {
            MilestoneInput calldata m = input.milestones[i];
            if (m.amount == 0) revert InvalidAmount();
            if (m.deliveryDeadline <= block.timestamp || m.deliveryDeadline > block.timestamp + MAX_DEADLINE_HORIZON) {
                revert InvalidDeadline();
            }
            _checkPeriod(m.reviewPeriod);
            total += m.amount;
            Milestone storage s = _milestones[agreementId].push();
            s.amount = m.amount;
            s.deliveryDeadline = m.deliveryDeadline;
            s.reviewPeriod = m.reviewPeriod;
        }

        bytes32 termsHash = computeTermsHash(input);
        a.payer = input.payer;
        a.recipient = input.recipient;
        a.payerType = input.payerType;
        a.recipientType = input.recipientType;
        a.status = AgreementStatus.Proposed;
        a.payerAccepted = msg.sender == input.payer;
        a.recipientAccepted = msg.sender == input.recipient;
        a.maxRevisions = input.maxRevisions;
        a.milestoneCount = uint8(count);
        a.refusalRecipientBps = input.refusalRecipientBps;
        a.revisionWindow = input.revisionWindow;
        a.createdBlock = uint64(block.number);
        a.termsHash = termsHash;
        a.totalAmount = total;

        _agreementsOf[input.payer].push(agreementId);
        _agreementsOf[input.recipient].push(agreementId);

        emit AgreementCreated(agreementId, input.payer, input.recipient, msg.sender, termsHash, input.metadata);
        emit AgreementAccepted(agreementId, msg.sender, termsHash);
    }

    /// @notice Accept the exact terms identified by `termsHash`.
    function acceptAgreement(uint256 agreementId, bytes32 termsHash) external {
        Agreement storage a = _party(agreementId);
        if (a.status != AgreementStatus.Proposed) revert WrongAgreementStatus(a.status);
        if (termsHash != a.termsHash) revert TermsMismatch();
        if (msg.sender == a.payer) {
            if (a.payerAccepted) revert AlreadyAccepted();
            a.payerAccepted = true;
        } else {
            if (a.recipientAccepted) revert AlreadyAccepted();
            a.recipientAccepted = true;
        }
        a.status = AgreementStatus.Accepted;
        emit AgreementAccepted(agreementId, msg.sender, termsHash);
    }

    /// @notice Either party may walk away at no cost until the escrow is funded.
    function cancelAgreement(uint256 agreementId) external {
        Agreement storage a = _party(agreementId);
        if (a.status != AgreementStatus.Proposed && a.status != AgreementStatus.Accepted) {
            revert WrongAgreementStatus(a.status);
        }
        a.status = AgreementStatus.Cancelled;
        emit AgreementCancelled(agreementId, msg.sender);
    }

    /// @notice Deposit the full escrow amount. Partial funding is not supported.
    function fundAgreement(uint256 agreementId) external payable {
        Agreement storage a = _party(agreementId);
        if (msg.sender != a.payer) revert NotPayer();
        if (a.status != AgreementStatus.Accepted) revert WrongAgreementStatus(a.status);
        if (msg.value != a.totalAmount) revert IncorrectFunding(a.totalAmount, msg.value);

        Milestone[] storage ms = _milestones[agreementId];
        for (uint256 i; i < ms.length; ++i) {
            // An expired milestone would be instantly refundable, so refuse to fund it.
            if (ms[i].deliveryDeadline <= block.timestamp) revert DeadlinePassed();
            ms[i].state = MilestoneState.Funded;
        }
        a.status = AgreementStatus.Active;
        a.fundedAmount = msg.value;
        totalLocked += msg.value;
        emit AgreementFunded(agreementId, msg.sender, msg.value);
    }

    // ------------------------------------------------- milestone lifecycle

    /// @notice Submit or resubmit work. Only possible up to the delivery deadline.
    function submitMilestone(
        uint256 agreementId,
        uint256 index,
        string calldata uri,
        bytes32 contentHash,
        string calldata note
    ) external {
        (Agreement storage a, Milestone storage m) = _load(agreementId, index);
        if (msg.sender != a.recipient) revert NotRecipient();
        if (m.state != MilestoneState.Funded && m.state != MilestoneState.RevisionRequested) {
            revert WrongMilestoneState(m.state);
        }
        if (block.timestamp > m.deliveryDeadline) revert DeadlinePassed();
        _checkReference(uri);
        if (bytes(note).length > MAX_REFERENCE_BYTES) revert InvalidReference();

        m.state = MilestoneState.Submitted;
        m.reviewDeadline = uint64(block.timestamp) + m.reviewPeriod;
        m.deliverableHash = contentHash;
        emit WorkSubmitted(agreementId, index, msg.sender, uri, contentHash, note, m.reviewDeadline);
    }

    /// @notice Ask for changes during the review window, within the agreed revision limit.
    ///         The recipient always gets at least `revisionWindow` to respond.
    function requestRevision(uint256 agreementId, uint256 index, string calldata reason) external {
        (Agreement storage a, Milestone storage m) = _load(agreementId, index);
        if (msg.sender != a.payer) revert NotPayer();
        if (m.state != MilestoneState.Submitted) revert WrongMilestoneState(m.state);
        if (block.timestamp > m.reviewDeadline) revert DeadlinePassed();
        if (m.revisionCount >= a.maxRevisions) revert NoRevisionsLeft();
        _checkReference(reason);

        m.revisionCount += 1;
        m.state = MilestoneState.RevisionRequested;
        uint64 minimum = uint64(block.timestamp) + a.revisionWindow;
        if (m.deliveryDeadline < minimum) m.deliveryDeadline = minimum;
        emit RevisionRequested(agreementId, index, msg.sender, reason, m.deliveryDeadline);
    }

    /// @notice Approve submitted work and credit the recipient.
    function approveMilestone(uint256 agreementId, uint256 index) external {
        (Agreement storage a, Milestone storage m) = _load(agreementId, index);
        if (msg.sender != a.payer) revert NotPayer();
        if (m.state != MilestoneState.Submitted) revert WrongMilestoneState(m.state);
        emit MilestoneApproved(agreementId, index, msg.sender);
        _settle(agreementId, index, a, m, m.amount, MilestoneState.Paid);
    }

    /// @notice Recipient claims a submitted milestone the payer did not review in time.
    function claimAfterReviewDeadline(uint256 agreementId, uint256 index) external {
        (Agreement storage a, Milestone storage m) = _load(agreementId, index);
        if (msg.sender != a.recipient) revert NotRecipient();
        if (m.state != MilestoneState.Submitted) revert WrongMilestoneState(m.state);
        if (block.timestamp <= m.reviewDeadline) revert DeadlineNotReached();
        emit MilestoneClaimed(agreementId, index, msg.sender);
        _settle(agreementId, index, a, m, m.amount, MilestoneState.Paid);
    }

    /// @notice Payer recovers a milestone whose delivery deadline passed without a submission.
    function refundExpiredMilestone(uint256 agreementId, uint256 index) external {
        (Agreement storage a, Milestone storage m) = _load(agreementId, index);
        if (msg.sender != a.payer) revert NotPayer();
        if (m.state != MilestoneState.Funded && m.state != MilestoneState.RevisionRequested) {
            revert WrongMilestoneState(m.state);
        }
        if (block.timestamp <= m.deliveryDeadline) revert DeadlineNotReached();
        _settle(agreementId, index, a, m, 0, MilestoneState.Refunded);
    }

    // ------------------------------------------------------------- disputes

    /// @notice Current native-token fee for raising a dispute.
    function arbitrationCost() public view returns (uint256) {
        return arbitrator.arbitrationCost(arbitratorExtraData);
    }

    /// @notice Freeze a milestone and open a dispute. The caller pays the arbitration fee,
    ///         which is not reimbursed; any excess is credited back to the caller.
    /// @dev The payer cannot dispute submitted work once the review window has closed,
    ///      otherwise `claimAfterReviewDeadline` could always be front-run.
    function raiseDispute(uint256 agreementId, uint256 index, DisputeReason reason, string calldata statement)
        external
        payable
        nonReentrant
        returns (uint256 disputeID)
    {
        (Agreement storage a, Milestone storage m) = _load(agreementId, index);
        if (msg.sender != a.payer && msg.sender != a.recipient) revert NotParty();
        if (
            m.state != MilestoneState.Funded && m.state != MilestoneState.Submitted
                && m.state != MilestoneState.RevisionRequested
        ) revert WrongMilestoneState(m.state);
        if (msg.sender == a.payer && m.state == MilestoneState.Submitted && block.timestamp > m.reviewDeadline) {
            revert DeadlinePassed();
        }
        _checkReference(statement);

        uint256 cost = arbitrationCost();
        if (msg.value < cost) revert ArbitrationFeeTooLow(cost, msg.value);

        // Freeze before calling out. `rule` cannot succeed until `disputes` is written below.
        m.state = MilestoneState.Disputed;
        if (msg.value > cost) _credit(msg.sender, msg.value - cost);

        disputeID = arbitrator.createDispute{value: cost}(RULING_CHOICES, arbitratorExtraData);
        if (disputes[disputeID].exists) revert DuplicateDisputeID();
        disputes[disputeID] = DisputeRef(agreementId, uint8(index), true, false);
        m.disputeID = disputeID;

        emit DisputeRaised(agreementId, index, msg.sender, disputeID, reason, statement);
        emit Dispute(arbitrator, disputeID, 0, evidenceGroupID(agreementId, index));
    }

    /// @notice Attach an evidence reference to an open dispute.
    function submitEvidence(uint256 agreementId, uint256 index, string calldata uri, bytes32 contentHash) external {
        (Agreement storage a, Milestone storage m) = _load(agreementId, index);
        if (msg.sender != a.payer && msg.sender != a.recipient) revert NotParty();
        if (m.state != MilestoneState.Disputed) revert WrongMilestoneState(m.state);
        _checkReference(uri);
        emit EvidenceSubmitted(agreementId, index, msg.sender, uri, contentHash);
        emit Evidence(arbitrator, evidenceGroupID(agreementId, index), msg.sender, uri);
    }

    /// @notice Arbitrator callback; the only way out of the Disputed state.
    ///         0 = refused (agreed split), 1 = payer wins, 2 = recipient wins.
    function rule(uint256 _disputeID, uint256 _ruling) external override nonReentrant {
        if (msg.sender != address(arbitrator)) revert NotArbitrator();
        DisputeRef storage d = disputes[_disputeID];
        if (!d.exists) revert UnknownDispute();
        if (d.resolved) revert DisputeAlreadyResolved();
        if (_ruling > RULING_CHOICES) revert InvalidRuling();
        d.resolved = true;

        uint256 id = d.agreementId;
        uint256 index = d.milestoneIndex;
        Agreement storage a = _agreements[id];
        Milestone storage m = _milestones[id][index];

        emit Ruling(arbitrator, _disputeID, _ruling);
        emit DisputeResolved(id, index, _disputeID, _ruling);

        if (_ruling == RULING_RECIPIENT_WINS) {
            _settle(id, index, a, m, m.amount, MilestoneState.Paid);
        } else if (_ruling == RULING_PAYER_WINS) {
            _settle(id, index, a, m, 0, MilestoneState.Refunded);
        } else {
            _settle(id, index, a, m, (uint256(m.amount) * a.refusalRecipientBps) / BPS, MilestoneState.Split);
        }
    }

    // ----------------------------------------------------------- withdrawal

    /// @notice Withdraw everything credited to the caller.
    function withdraw() external nonReentrant returns (uint256 amount) {
        amount = withdrawable[msg.sender];
        if (amount == 0) revert NothingToWithdraw();
        withdrawable[msg.sender] = 0;
        totalWithdrawable -= amount;
        emit Withdrawn(msg.sender, amount);
        (bool ok,) = msg.sender.call{value: amount}("");
        if (!ok) revert TransferFailed();
    }

    // ---------------------------------------------------------------- views

    function getAgreement(uint256 agreementId) external view returns (Agreement memory) {
        if (_agreements[agreementId].status == AgreementStatus.None) revert UnknownAgreement();
        return _agreements[agreementId];
    }

    function getMilestone(uint256 agreementId, uint256 index) external view returns (Milestone memory) {
        if (index >= _milestones[agreementId].length) revert UnknownMilestone();
        return _milestones[agreementId][index];
    }

    function getMilestones(uint256 agreementId) external view returns (Milestone[] memory) {
        return _milestones[agreementId];
    }

    function agreementCountOf(address account) external view returns (uint256) {
        return _agreementsOf[account].length;
    }

    /// @notice Page through an account's agreement IDs, oldest first.
    function agreementsOf(address account, uint256 offset, uint256 limit)
        external
        view
        returns (uint256[] memory ids)
    {
        uint256[] storage all = _agreementsOf[account];
        if (offset >= all.length) return ids;
        uint256 size = all.length - offset;
        if (size > limit) size = limit;
        ids = new uint256[](size);
        for (uint256 i; i < size; ++i) {
            ids[i] = all[offset + i];
        }
    }

    /// @notice Hash binding every condition to this contract, chain and arbitrator.
    function computeTermsHash(AgreementInput calldata input) public view returns (bytes32) {
        return keccak256(
            abi.encode(block.chainid, address(this), address(arbitrator), keccak256(arbitratorExtraData), input)
        );
    }

    function evidenceGroupID(uint256 agreementId, uint256 index) public pure returns (uint256) {
        return uint256(keccak256(abi.encode(agreementId, index)));
    }

    // ------------------------------------------------------------- internal

    /// @dev Single exit point for escrowed funds. Writes a terminal state, so a milestone
    ///      can pass through here only once.
    function _settle(
        uint256 agreementId,
        uint256 index,
        Agreement storage a,
        Milestone storage m,
        uint256 toRecipient,
        MilestoneState finalState
    ) private {
        uint256 amount = m.amount;
        uint256 toPayer = amount - toRecipient;
        m.state = finalState;
        totalLocked -= amount;
        a.paidAmount += toRecipient;
        a.refundedAmount += toPayer;
        a.settledCount += 1;

        if (toRecipient > 0) {
            _credit(a.recipient, toRecipient);
            emit MilestonePaid(agreementId, index, a.recipient, toRecipient);
        }
        if (toPayer > 0) {
            _credit(a.payer, toPayer);
            emit MilestoneRefunded(agreementId, index, a.payer, toPayer);
        }
        if (a.settledCount == a.milestoneCount) {
            a.status = AgreementStatus.Completed;
            emit AgreementCompleted(agreementId);
        }
    }

    function _credit(address account, uint256 amount) private {
        withdrawable[account] += amount;
        totalWithdrawable += amount;
    }

    function _party(uint256 agreementId) private view returns (Agreement storage a) {
        a = _agreements[agreementId];
        if (a.status == AgreementStatus.None) revert UnknownAgreement();
        if (msg.sender != a.payer && msg.sender != a.recipient) revert NotParty();
    }

    function _load(uint256 agreementId, uint256 index)
        private
        view
        returns (Agreement storage a, Milestone storage m)
    {
        a = _agreements[agreementId];
        if (a.status == AgreementStatus.None) revert UnknownAgreement();
        if (index >= a.milestoneCount) revert UnknownMilestone();
        m = _milestones[agreementId][index];
    }

    function _checkPeriod(uint256 period) private pure {
        if (period < MIN_PERIOD || period > MAX_PERIOD) revert InvalidPeriod();
    }

    function _checkReference(string calldata value) private pure {
        uint256 length = bytes(value).length;
        if (length == 0 || length > MAX_REFERENCE_BYTES) revert InvalidReference();
    }
}
