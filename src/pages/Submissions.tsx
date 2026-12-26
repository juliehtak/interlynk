import { PackageCheck } from "lucide-react";
import { Link } from "react-router-dom";
import { MilestoneState } from "../../sdk";
import { titleOf } from "../components/AgreementList";
import { EmptyState, Loading, MilestoneBadge, Notice, PageHeader, ReferenceLink, TxLink } from "../components/ui";
import { useActivity, useAgreements } from "../lib/chain";
import { deployment } from "../lib/config";
import { dateTime, relative } from "../lib/format";

export function SubmissionsPage() {
  const list = useAgreements();
  const activity = useActivity();
  const byId = new Map(list.data?.agreements.map((a) => [a.id, a]));
  const rows = (activity.data ?? []).filter((e) => e.name === "WorkSubmitted" && byId.has(e.agreementId!));
  const latest = new Set<string>();
  const error = list.error ?? activity.error;
  const loading = list.loading || activity.loading;
  return (
    <>
      <PageHeader title="Work Submissions">Deliveries you sent or received, newest first.</PageHeader>
      {error && <div className="mb-6"><Notice tone="bad" title="Could not load the latest blockchain data">{error}</Notice></div>}
      {loading && <Loading label="Reading submissions from the blockchain" />}
      {rows.length > 0 && (
        <ul className="divide-y divide-line rounded-lg border border-line bg-panel">
          {rows.map((e) => {
            const a = byId.get(e.agreementId!)!;
            const m = a.milestones[e.milestoneIndex!]!;
            const key = `${a.id}-${m.index}`;
            const isLatest = !latest.has(key);
            latest.add(key);
            return (
              <li key={e.key} className="grid gap-x-6 gap-y-2 px-5 py-4 sm:grid-cols-[1fr_auto]">
                <div className="min-w-0">
                  <Link to={`/app/agreements/${a.id}`} className="font-medium underline-offset-4 hover:underline">{m.title}</Link>
                  <p className="text-sm text-muted">{titleOf(a)} · {dateTime(e.timestamp)}</p>
                  <p className="mt-2"><ReferenceLink uri={String(e.args.uri)} /></p>
                  {isLatest && m.state === MilestoneState.Submitted && list.data && list.data.now <= m.reviewDeadline && (
                    <p className="mt-1.5 text-sm text-warn">Review closes {relative(m.reviewDeadline, list.data.now)}</p>
                  )}
                </div>
                <div className="flex items-center gap-4 sm:flex-col sm:items-end sm:gap-2">
                  {isLatest ? <MilestoneBadge state={m.state} /> : <span className="text-xs text-muted">Earlier version</span>}
                  <TxLink hash={e.transactionHash} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {(!deployment || (!loading && !error && rows.length === 0)) && (
        <EmptyState icon={PackageCheck} title="No work submitted yet">Once an agreement is funded, the recipient submits each milestone from its agreement page.</EmptyState>
      )}
    </>
  );
}
