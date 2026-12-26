import { Link } from "react-router-dom";
import { PARTICIPANT_LABELS, type Agreement } from "../../sdk";
import { nextStep, partyOf } from "../lib/actions";
import { shortAddress, xdai } from "../lib/format";
import { useWallet } from "../lib/wallet";
import { AgreementBadge } from "./ui";

export const titleOf = (a: Agreement) => a.metadata?.title || `Agreement #${a.id}`;

export function AgreementList({ agreements, now }: { agreements: Agreement[]; now: number }) {
  const { address } = useWallet();
  return (
    <ul className="divide-y divide-line rounded-lg border border-line bg-panel">
      {agreements.map((a) => {
        const party = partyOf(a, address);
        const step = nextStep(a, party, now);
        const other = party === "payer" ? a.recipient : a.payer;
        const otherType = party === "payer" ? a.recipientType : a.payerType;
        const settled = a.milestones.filter((m) => m.state >= 5).length;
        return (
          <li key={String(a.id)}>
            <Link to={`/app/agreements/${a.id}`} className="grid gap-x-6 gap-y-3 px-5 py-4 transition-colors hover:bg-raised sm:grid-cols-[1fr_auto_auto] sm:items-center">
              <div className="min-w-0">
                <p className="truncate font-medium">{titleOf(a)}</p>
                <p className="mt-1 text-sm text-muted">
                  #{String(a.id)} · {party === "payer" ? "You pay" : "Pays you:"} {shortAddress(other)} ({PARTICIPANT_LABELS[otherType]}) · {settled} of {a.milestones.length} milestones settled
                </p>
                {step && <p className="mt-1.5 text-sm font-medium text-accent">Next: {step}</p>}
              </div>
              <span className="font-medium tabular-nums">{xdai(a.totalAmount)} xDAI</span>
              <span className="sm:w-40 sm:text-right"><AgreementBadge status={a.status} /></span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
