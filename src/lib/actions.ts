import { AgreementStatus, MilestoneState, type Agreement, type Milestone } from "../../sdk";
import { sameAddress } from "./format";

export type Party = "payer" | "recipient" | null;

export function partyOf(a: Agreement, address: string | null): Party {
  if (sameAddress(a.payer, address)) return "payer";
  if (sameAddress(a.recipient, address)) return "recipient";
  return null;
}

/** Mirrors the contract's own checks so the UI only offers calls that can succeed. */
export function agreementActions(a: Agreement, party: Party, now: number) {
  const accepted = party === "payer" ? a.payerAccepted : a.recipientAccepted;
  const expired = a.milestones.some((m) => m.deliveryDeadline <= now);
  const open = a.status === AgreementStatus.Proposed || a.status === AgreementStatus.Accepted;
  return {
    accept: !!party && a.status === AgreementStatus.Proposed && !accepted,
    fund: party === "payer" && a.status === AgreementStatus.Accepted && !expired,
    cancel: !!party && open,
    expiredBeforeFunding: open && expired,
  };
}

export function milestoneActions(a: Agreement, m: Milestone, party: Party, now: number) {
  const awaitingWork = m.state === MilestoneState.Funded || m.state === MilestoneState.RevisionRequested;
  const submitted = m.state === MilestoneState.Submitted;
  const reviewOpen = submitted && now <= m.reviewDeadline;
  return {
    submit: party === "recipient" && awaitingWork && now <= m.deliveryDeadline,
    claim: party === "recipient" && submitted && now > m.reviewDeadline,
    approve: party === "payer" && submitted,
    requestRevision: party === "payer" && reviewOpen && m.revisionCount < a.maxRevisions,
    refund: party === "payer" && awaitingWork && now > m.deliveryDeadline,
    dispute: (party === "payer" && (awaitingWork || reviewOpen)) || (party === "recipient" && (awaitingWork || submitted)),
    evidence: !!party && m.state === MilestoneState.Disputed,
  };
}

/** The one thing this wallet should do next, or null when it is waiting on someone else. */
export function nextStep(a: Agreement, party: Party, now: number): string | null {
  const act = agreementActions(a, party, now);
  if (act.expiredBeforeFunding) return null;
  if (act.accept) return "Review and accept";
  if (act.fund) return "Fund escrow";
  for (const m of a.milestones) {
    const can = milestoneActions(a, m, party, now);
    if (can.approve) return `Review “${m.title}”`;
    if (can.claim) return `Claim “${m.title}”`;
    if (can.refund) return `Reclaim “${m.title}”`;
    if (can.submit) return `${m.state === MilestoneState.RevisionRequested ? "Revise" : "Deliver"} “${m.title}”`;
  }
  return null;
}
