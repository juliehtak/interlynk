// Numeric values mirror the enums in contracts/InterlynkEscrow.sol.

export const ParticipantType = { Human: 0, AIAgent: 1 } as const;
export const PARTICIPANT_LABELS = ["Human", "AI Agent"] as const;

export const AgreementStatus = { None: 0, Proposed: 1, Accepted: 2, Active: 3, Completed: 4, Cancelled: 5 } as const;
export const AGREEMENT_STATUS_LABELS = [
  "Unknown", "Awaiting acceptance", "Awaiting funding", "Active", "Completed", "Cancelled",
] as const;

export const MilestoneState = {
  Pending: 0, Funded: 1, Submitted: 2, RevisionRequested: 3, Disputed: 4, Paid: 5, Refunded: 6, Split: 7,
} as const;
export const MILESTONE_STATE_LABELS = [
  "Pending", "Funded", "Submitted", "Revision requested", "Disputed", "Paid", "Refunded", "Split",
] as const;

export const DISPUTE_REASONS = [
  "Late delivery",
  "Late payment or approval",
  "Incomplete work",
  "Unsatisfactory work",
  "Failure to meet acceptance criteria",
  "Agreement violation",
  "Other",
] as const;

export const RULING_LABELS = ["Refused to arbitrate", "Payer wins", "Recipient wins"] as const;

export const METADATA_SCHEMA = "interlynk.agreement/1";

/** Machine-readable conditions, stored verbatim in the AgreementCreated event. */
export interface AgreementMetadata {
  schema: typeof METADATA_SCHEMA;
  title: string;
  description: string;
  scope: string;
  deliverables: string;
  acceptanceCriteria: string;
  /** Overall delivery deadline, unix seconds. Milestone deadlines are the enforced ones. */
  deliveryDeadline: number;
  revisionConditions: string;
  disputeConditions: string;
  milestones: { title: string; description: string; acceptanceCriteria: string }[];
}

export interface AgreementInput {
  payer: string;
  recipient: string;
  payerType: number;
  recipientType: number;
  maxRevisions: number;
  /** Seconds. */
  revisionWindow: number;
  /** Recipient share, in basis points, if the arbitrator refuses to rule. */
  refusalRecipientBps: number;
  metadata: AgreementMetadata;
  milestones: {
    /** Wei. */
    amount: bigint;
    /** Unix seconds. */
    deliveryDeadline: number;
    /** Seconds. */
    reviewPeriod: number;
  }[];
}

export interface Milestone {
  index: number;
  title: string;
  description: string;
  acceptanceCriteria: string;
  amount: bigint;
  deliveryDeadline: number;
  reviewDeadline: number;
  reviewPeriod: number;
  revisionCount: number;
  state: number;
  /** Null until a dispute has been raised. */
  disputeID: bigint | null;
  deliverableHash: string;
}

export interface Agreement {
  id: bigint;
  payer: string;
  recipient: string;
  payerType: number;
  recipientType: number;
  status: number;
  payerAccepted: boolean;
  recipientAccepted: boolean;
  maxRevisions: number;
  revisionWindow: number;
  refusalRecipientBps: number;
  createdBlock: number;
  termsHash: string;
  totalAmount: bigint;
  fundedAmount: bigint;
  paidAmount: bigint;
  refundedAmount: bigint;
  lockedAmount: bigint;
  /** Null when the on-chain metadata is not valid interlynk.agreement/1 JSON. */
  metadata: AgreementMetadata | null;
  rawMetadata: string;
  milestones: Milestone[];
}

export const KLEROS_PERIODS = ["Evidence", "Hidden voting", "Vote reveal", "Appeal", "Finished"] as const;

/** Live state of a case, read from KlerosCore. */
export interface KlerosCase {
  disputeID: bigint;
  /** Index into KLEROS_PERIODS. */
  period: number;
  /** Unix seconds at which the current period can end. Null once the case is finished. */
  periodEnds: number | null;
  /** True once Kleros has delivered the ruling to the escrow. */
  ruled: boolean;
  /** Provisional until `ruled`. Null before any vote can be counted, or while votes are tied. */
  ruling: number | null;
}

export interface HistoryEvent {
  key: string;
  name: string;
  agreementId: bigint | null;
  milestoneIndex: number | null;
  args: Record<string, unknown>;
  transactionHash: string;
  blockNumber: number;
  logIndex: number;
  timestamp: number;
}
