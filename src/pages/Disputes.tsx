import { Contract } from "ethers";
import { Gavel } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { DISPUTE_REASONS, RULING_LABELS, arbitratorAbi } from "../../sdk";
import { titleOf } from "../components/AgreementList";
import { KlerosCase } from "../components/KlerosCase";
import { ArbitrationNotice } from "../components/notices";
import { Badge, Button, EmptyState, Field, Loading, Notice, PageHeader, Panel, TxLink } from "../components/ui";
import { useActivity, useAgreements, useChain } from "../lib/chain";
import { deployment } from "../lib/config";
import { dateTime, sameAddress, money } from "../lib/format";
import { useWallet } from "../lib/wallet";

/** Visible only to the test arbitrator's owner. Rulings here are controlled tests. */
function TestRulingPanel() {
  const { arbitration, send, canTransact, busy } = useChain();
  const { address } = useWallet();
  const [disputeId, setDisputeId] = useState("");
  const [ruling, setRuling] = useState("");
  const [tried, setTried] = useState(false);
  if (!arbitration?.isTest || !sameAddress(arbitration.owner, address)) return null;
  const idError = /^\d{1,20}$/.test(disputeId) ? null : "Enter the dispute number.";
  const rulingError = ruling === "" ? "Choose a ruling." : null;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (idError || rulingError) return;
    const receipt = await send(`Test ruling on dispute #${disputeId}`, async (_, signer) =>
      new Contract(arbitration.arbitrator, arbitratorAbi, signer).getFunction("giveRuling")(BigInt(disputeId), Number(ruling)));
    if (receipt) { setDisputeId(""); setRuling(""); setTried(false); }
  };
  return (
    <div className="mt-8">
      <Panel title="Give a controlled test ruling">
        <form noValidate onSubmit={submit} className="space-y-4">
          <p className="max-w-prose text-sm leading-relaxed text-muted">This wallet owns the test arbitrator. A ruling settles the milestone on-chain and cannot be undone. It is not a Kleros juror decision.</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Dispute number" error={tried ? idError : null}>{(p) => <input {...p} inputMode="numeric" className="field" value={disputeId} onChange={(e) => setDisputeId(e.target.value.trim())} />}</Field>
            <Field label="Ruling" error={tried ? rulingError : null}>
              {(p) => (
                <select {...p} className="field" value={ruling} onChange={(e) => setRuling(e.target.value)}>
                  <option value="">Choose a ruling</option>
                  <option value="1">{RULING_LABELS[1]}</option><option value="2">{RULING_LABELS[2]}</option><option value="0">{RULING_LABELS[0]}</option>
                </select>
              )}
            </Field>
          </div>
          <Button type="submit" loading={busy} disabled={!canTransact}>Submit test ruling</Button>
        </form>
      </Panel>
    </div>
  );
}

export function DisputesPage() {
  const list = useAgreements();
  const activity = useActivity();
  const byId = new Map(list.data?.agreements.map((a) => [a.id, a]));
  const events = activity.data ?? [];
  const rows = events.filter((e) => e.name === "DisputeRaised" && byId.has(e.agreementId!));
  const rulings = new Map(events.filter((e) => e.name === "DisputeResolved").map((e) => [String(e.args.disputeID), Number(e.args.ruling)]));
  const error = list.error ?? activity.error;
  const loading = list.loading || activity.loading;
  return (
    <>
      <PageHeader title="Disputes">Raise a dispute from the milestone it concerns. Its funds stay frozen until the arbitrator rules.</PageHeader>
      <div className="mb-8"><ArbitrationNotice /></div>
      {error && <div className="mb-6"><Notice tone="bad" title="Could not load the latest blockchain data">{error}</Notice></div>}
      {loading && <Loading label="Reading disputes from the blockchain" />}
      {rows.length > 0 && (
        <ul className="divide-y divide-line rounded-lg border border-line bg-panel">
          {rows.map((e) => {
            const a = byId.get(e.agreementId!)!;
            const m = a.milestones[e.milestoneIndex!]!;
            const id = String(e.args.disputeID);
            const ruling = rulings.get(id);
            return (
              <li key={e.key} className="grid gap-x-6 gap-y-2 px-5 py-4 sm:grid-cols-[1fr_auto]">
                <div className="min-w-0">
                  <Link to={`/app/agreements/${a.id}`} className="font-medium underline-offset-4 hover:underline">Dispute #{id}: {m.title}</Link>
                  <p className="text-sm text-muted">{titleOf(a)} · {money(m.amount)} · {dateTime(e.timestamp)}</p>
                  <p className="mt-2 text-sm">{DISPUTE_REASONS[Number(e.args.reason)] ?? "Other"}</p>
                  <p className="mt-0.5 max-w-prose whitespace-pre-wrap break-words text-sm text-muted">{String(e.args.statement)}</p>
                </div>
                <div className="flex items-center gap-4 sm:flex-col sm:items-end sm:gap-2">
                  {ruling === undefined ? <Badge tone="bad">Awaiting ruling</Badge> : <Badge>{RULING_LABELS[ruling] ?? "Ruled"}</Badge>}
                  <TxLink hash={e.transactionHash} />
                </div>
                <div className="empty:hidden sm:col-span-2"><KlerosCase disputeID={BigInt(id)} /></div>
              </li>
            );
          })}
        </ul>
      )}
      {(!deployment || (!loading && !error && rows.length === 0)) && <EmptyState icon={Gavel} title="No disputes">Disputes on your agreements appear here, with their on-chain status and ruling.</EmptyState>}
      <TestRulingPanel />
    </>
  );
}
