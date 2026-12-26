import { FilePlus2, Files } from "lucide-react";
import { Link } from "react-router-dom";
import { AgreementStatus, MilestoneState } from "../../sdk";
import { AgreementList } from "../components/AgreementList";
import { EmptyState, Loading, Notice, PageHeader, buttonClass } from "../components/ui";
import { Withdraw } from "../components/Withdraw";
import { nextStep, partyOf } from "../lib/actions";
import { useAgreements } from "../lib/chain";
import { deployment } from "../lib/config";
import { xdai } from "../lib/format";
import { useWallet } from "../lib/wallet";

export function OverviewPage() {
  const { address, role } = useWallet();
  const { data, error, loading } = useAgreements();
  const isClient = role === "client";
  const mine = data?.agreements.filter((a) => partyOf(a, address) === (isClient ? "payer" : "recipient")) ?? [];
  const sum = (pick: (a: (typeof mine)[number]) => bigint) => mine.reduce((total, a) => total + pick(a), 0n);
  const todo = data ? mine.filter((a) => nextStep(a, partyOf(a, address), data.now)) : [];
  const disputes = mine.flatMap((a) => a.milestones).filter((m) => m.state === MilestoneState.Disputed).length;

  const metrics = [
    [isClient ? "Locked in escrow" : "Secured for you", `${xdai(sum((a) => a.lockedAmount))} xDAI`],
    [isClient ? "Paid to freelancers" : "Earned", `${xdai(sum((a) => a.paidAmount))} xDAI`],
    ["Active agreements", String(mine.filter((a) => a.status === AgreementStatus.Active).length)],
    ["Open disputes", String(disputes)],
  ];

  return (
    <>
      <PageHeader title="Overview" action={<Link to="/app/create" className={buttonClass()}><FilePlus2 className="size-4" aria-hidden /> Create agreement</Link>}>
        {isClient ? "Agreements where this wallet pays." : "Agreements where this wallet gets paid."} Every figure is read from the contract.
      </PageHeader>
      {error && <div className="mb-6"><Notice tone="bad" title="Could not load the latest blockchain data">{error}</Notice></div>}
      {loading && <Loading label="Reading agreements from the blockchain" />}
      {data && (
        <>
          <Withdraw amount={data.withdrawable} />
          <dl className="mb-10 grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line lg:grid-cols-4">
            {metrics.map(([label, value]) => (
              <div key={label} className="bg-panel px-5 py-4">
                <dt className="text-sm text-muted">{label}</dt>
                <dd className="mt-1.5 text-xl font-semibold tabular-nums tracking-tight">{value}</dd>
              </div>
            ))}
          </dl>
        </>
      )}
      {data && todo.length > 0 && (
        <section>
          <h2 className="mb-4 font-semibold">Waiting for you</h2>
          <AgreementList agreements={todo} now={data.now} />
        </section>
      )}
      {data && mine.length > 0 && todo.length === 0 && (
        <EmptyState icon={Files} title="Nothing needs your attention" action={<Link to="/app/agreements" className={buttonClass("secondary")}>View agreements</Link>}>
          Your agreements are waiting on the other party, or already settled.
        </EmptyState>
      )}
      {(!deployment || (data && mine.length === 0)) && (
        <EmptyState icon={Files} title={isClient ? "No agreements to pay yet" : "No agreements to deliver yet"}
          action={<Link to="/app/create" className={buttonClass("secondary")}>Create agreement</Link>}>
          {isClient
            ? "Create an agreement with the freelancer’s wallet address. You fund it after they accept."
            : "When a client names this wallet as the recipient, the agreement appears here. You can also propose one yourself."}
        </EmptyState>
      )}
    </>
  );
}
