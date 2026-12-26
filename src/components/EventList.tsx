import { Link } from "react-router-dom";
import { DISPUTE_REASONS, RULING_LABELS, type HistoryEvent } from "../../sdk";
import { dateTime, shortAddress, xdai } from "../lib/format";
import { TxLink } from "./ui";

const LABELS: Record<string, string> = {
  AgreementCreated: "Agreement created",
  AgreementAccepted: "Agreement accepted",
  AgreementCancelled: "Agreement cancelled",
  AgreementFunded: "Escrow funded",
  AgreementCompleted: "Agreement completed",
  WorkSubmitted: "Work submitted",
  RevisionRequested: "Revision requested",
  MilestoneApproved: "Milestone approved",
  MilestoneClaimed: "Claimed after review deadline",
  MilestonePaid: "Payment credited to recipient",
  MilestoneRefunded: "Refund credited to payer",
  DisputeRaised: "Dispute raised",
  EvidenceSubmitted: "Evidence submitted",
  DisputeResolved: "Arbitration ruling",
  Withdrawn: "Payment withdrawn",
};

function detail(e: HistoryEvent): string {
  const a = e.args;
  const parts: string[] = [];
  if (e.milestoneIndex !== null) parts.push(`Milestone ${e.milestoneIndex + 1}`);
  if (typeof a.amount === "bigint") parts.push(`${xdai(a.amount)} xDAI`);
  if (e.name === "DisputeRaised") parts.push(DISPUTE_REASONS[Number(a.reason)] ?? "Other");
  if (e.name === "DisputeResolved") parts.push(RULING_LABELS[Number(a.ruling)] ?? "Unknown ruling");
  const actor = a.creator ?? a.party ?? a.account ?? a.recipient ?? a.payer;
  if (typeof actor === "string") parts.push(shortAddress(actor));
  return parts.join(" · ");
}

export function EventList({ events, linkAgreements }: { events: HistoryEvent[]; linkAgreements?: boolean }) {
  return (
    <ol className="divide-y divide-line">
      {events.map((e) => (
        <li key={e.key} className="grid gap-x-6 gap-y-1 py-3.5 first:pt-0 last:pb-0 sm:grid-cols-[1fr_auto]">
          <div className="min-w-0">
            <p className="text-sm font-medium">
              {LABELS[e.name] ?? e.name}
              {linkAgreements && e.agreementId !== null && (
                <Link to={`/app/agreements/${e.agreementId}`} className="ml-2 font-normal text-teal underline-offset-4 hover:underline">
                  Agreement #{String(e.agreementId)}
                </Link>
              )}
            </p>
            <p className="mt-0.5 text-sm text-muted">{detail(e)}</p>
          </div>
          <div className="flex items-center gap-4 sm:flex-col sm:items-end sm:gap-0.5">
            <TxLink hash={e.transactionHash} />
            <time className="text-xs text-muted">{dateTime(e.timestamp)}</time>
          </div>
        </li>
      ))}
    </ol>
  );
}
