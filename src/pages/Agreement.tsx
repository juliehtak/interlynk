import { useState } from "react";
import { useParams } from "react-router-dom";
import { AgreementStatus, PARTICIPANT_LABELS, type Agreement } from "../../sdk";
import { titleOf } from "../components/AgreementList";
import { EventList } from "../components/EventList";
import { MilestoneItem } from "../components/MilestoneItem";
import { AddressLink, AgreementBadge, Badge, Button, Loading, Notice, PageHeader, Panel } from "../components/ui";
import { Withdraw } from "../components/Withdraw";
import { agreementActions, partyOf, type Party } from "../lib/actions";
import { useAgreement, useChain } from "../lib/chain";
import { dateTime, duration, xdai } from "../lib/format";
import { useWallet } from "../lib/wallet";

export function Conditions({ metadata: m, a }: { metadata: Agreement["metadata"]; a: Pick<Agreement, "maxRevisions" | "revisionWindow" | "refusalRecipientBps"> }) {
  const share = a.refusalRecipientBps / 100;
  const rows: [string, string][] = [
    ["Description", m?.description ?? ""],
    ["Scope of work", m?.scope ?? ""],
    ["Expected deliverables", m?.deliverables ?? ""],
    ["Acceptance criteria", m?.acceptanceCriteria ?? ""],
    ["Overall delivery deadline", m ? dateTime(m.deliveryDeadline) : ""],
    ["Revisions", [`Up to ${a.maxRevisions} per milestone, with at least ${duration(a.revisionWindow)} to respond.`, m?.revisionConditions].filter(Boolean).join("\n")],
    ["Disputes", [m?.disputeConditions, `If the arbitrator refuses to rule: ${share}% to the recipient, ${100 - share}% to the payer.`].filter(Boolean).join("\n")],
  ];
  return (
    <dl className="space-y-4 text-sm">
      {rows.filter(([, v]) => v).map(([label, value]) => (
        <div key={label} className="grid gap-x-6 gap-y-1 sm:grid-cols-[11rem_1fr]">
          <dt className="text-muted">{label}</dt>
          <dd className="max-w-prose whitespace-pre-wrap break-words leading-relaxed">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function AgreementActions({ a, party, now }: { a: Agreement; party: Party; now: number }) {
  const { send, canTransact } = useChain();
  const [confirmCancel, setConfirmCancel] = useState(false);
  const can = agreementActions(a, party, now);
  if (!party) return <div className="mb-8"><Notice title="You are viewing this agreement as an observer">The connected wallet is neither the payer nor the recipient.</Notice></div>;
  if (a.status > AgreementStatus.Accepted) return null;

  const message = can.expiredBeforeFunding
    ? "A milestone deadline passed before funding, so this agreement can no longer be funded. Cancel it and create a new one."
    : can.accept ? "Read every condition and milestone below. Accepting binds you to these exact terms."
    : can.fund ? `Both parties accepted. Funding moves ${xdai(a.totalAmount)} xDAI from your wallet into the escrow contract.`
    : a.status === AgreementStatus.Proposed ? "Waiting for the other party to accept these terms."
    : "Both parties accepted. Waiting for the payer to fund the escrow.";

  return (
    <div className="mb-8 rounded-lg border border-line-strong/60 bg-panel px-5 py-4">
      <p className="max-w-prose text-sm leading-relaxed">{message}</p>
      <div className="mt-4 flex flex-wrap gap-2">
        {can.accept && !can.expiredBeforeFunding && <Button disabled={!canTransact} onClick={() => send("Accept agreement", (c) => c.acceptAgreement(a.id, a.termsHash))}>Accept agreement</Button>}
        {can.fund && <Button disabled={!canTransact} onClick={() => send(`Fund escrow with ${xdai(a.totalAmount)} xDAI`, (c) => c.fundAgreement(a.id, a.totalAmount))}>Fund {xdai(a.totalAmount)} xDAI</Button>}
        {can.cancel && !confirmCancel && <Button variant="ghost" onClick={() => setConfirmCancel(true)}>Cancel agreement</Button>}
        {can.cancel && confirmCancel && (
          <>
            <Button variant="danger" disabled={!canTransact} onClick={() => send("Cancel agreement", (c) => c.cancelAgreement(a.id))}>Cancel permanently</Button>
            <Button variant="ghost" onClick={() => setConfirmCancel(false)}>Keep agreement</Button>
          </>
        )}
      </div>
    </div>
  );
}

export function AgreementPage() {
  const { id } = useParams();
  const { address } = useWallet();
  const { data, error, loading } = useAgreement(id);

  if (loading) return <Loading label="Reading the agreement from the blockchain" />;
  if (!data) return <Notice tone="bad" title="This agreement could not be loaded">{error ?? "Check the agreement ID, and that the contract is deployed."}</Notice>;

  const { agreement: a, history, withdrawable, now } = data;
  const party = partyOf(a, address);
  const settled = a.milestones.filter((m) => m.state >= 5).length;
  const amounts: [string, bigint][] = [
    ["Total escrow", a.totalAmount], ["Funded", a.fundedAmount], ["Paid", a.paidAmount],
    ...(a.refundedAmount > 0n ? [["Refunded", a.refundedAmount] as [string, bigint]] : []),
    ["Still locked", a.lockedAmount],
  ];

  return (
    <>
      <PageHeader title={titleOf(a)} action={<AgreementBadge status={a.status} />}>Agreement #{String(a.id)}</PageHeader>
      {error && <div className="mb-6"><Notice tone="warn" title="Showing the last confirmed data">{error}</Notice></div>}
      {!a.metadata && <div className="mb-6"><Notice tone="warn" title="The conditions are not in a readable format">Do not accept or fund this agreement unless you can verify its raw metadata yourself.</Notice></div>}
      {party && <Withdraw amount={withdrawable} />}
      <AgreementActions a={a} party={party} now={now} />

      <dl className="mb-8 grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line sm:flex">
        {amounts.map(([label, value]) => (
          <div key={label} className="flex-1 bg-panel px-5 py-4">
            <dt className="text-sm text-muted">{label}</dt>
            <dd className="mt-1 whitespace-nowrap font-semibold tabular-nums">{xdai(value)} xDAI</dd>
          </div>
        ))}
      </dl>

      <div className="space-y-6">
        <Panel title="Milestones" action={<span className="text-sm text-muted">{settled} of {a.milestones.length} settled</span>}>
          <ol className="divide-y divide-line">
            {a.milestones.map((m) => <MilestoneItem key={m.index} agreement={a} milestone={m} party={party} now={now} history={history} />)}
          </ol>
        </Panel>

        <Panel title="Parties">
          <dl className="grid gap-6 text-sm sm:grid-cols-2">
            {([["Payer", a.payer, a.payerType, a.payerAccepted, "payer"], ["Recipient", a.recipient, a.recipientType, a.recipientAccepted, "recipient"]] as const).map(([label, who, type, accepted, key]) => (
              <div key={key}>
                <dt className="flex items-center gap-2 font-medium">{label}{party === key && " (you)"} <Badge>{PARTICIPANT_LABELS[type]}</Badge></dt>
                <dd className="mt-2"><AddressLink address={who} full /></dd>
                <dd className="mt-1 text-muted">{accepted ? "Accepted the terms" : "Has not accepted yet"}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-5 text-xs text-muted">Human and AI Agent labels are declared by whoever created the agreement. The contract does not verify them.</p>
        </Panel>

        <Panel title="Conditions">
          <Conditions metadata={a.metadata} a={a} />
          <p className="mt-6 break-all border-t border-line pt-4 font-mono text-xs text-muted">Terms hash {a.termsHash}</p>
        </Panel>

        <Panel title="Transaction history"><EventList events={history} /></Panel>
      </div>
    </>
  );
}
