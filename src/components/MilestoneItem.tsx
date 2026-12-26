import { ZeroHash, isHexString, keccak256 } from "ethers";
import { useState, type FormEvent } from "react";
import {
  DISPUTE_REASONS, MilestoneState, RULING_LABELS, type Agreement, type HistoryEvent, type InterlynkClient, type Milestone,
} from "../../sdk";
import { milestoneActions, type Party } from "../lib/actions";
import { useChain } from "../lib/chain";
import { dateTime, isReference, relative, shortAddress, shortHash, money } from "../lib/format";
import { KlerosCase } from "./KlerosCase";
import { ArbitrationNotice } from "./notices";
import { Button, buttonClass, Field, MilestoneBadge, Notice, ReferenceLink, TxLink } from "./ui";

type Form = "submit" | "revision" | "dispute" | "evidence" | null;
const MAX_FILE = 50 * 1024 * 1024;

function HashField({ value, onChange }: { value: string; onChange(v: string): void }) {
  const [note, setNote] = useState<string | null>(null);
  const invalid = value !== "" && !isHexString(value, 32);
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Content hash (optional)" error={invalid ? "Enter a 32-byte hash starting with 0x." : null} hint="Proves later that the file was not changed.">
        {(p) => <input {...p} className="field font-mono" placeholder="0x…" value={value} onChange={(e) => onChange(e.target.value.trim())} />}
      </Field>
      <Field label="Or hash a file" hint={note ?? "Hashed in your browser. The file is never uploaded."}>
        {(p) => (
          <input {...p} type="file" className="field file:mr-3 file:rounded file:border-0 file:bg-raised file:px-2 file:py-0.5 file:text-text"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              if (file.size > MAX_FILE) return setNote("Choose a file under 50 MB.");
              onChange(keccak256(new Uint8Array(await file.arrayBuffer())));
              setNote(`Hashed ${file.name}`);
            }} />
        )}
      </Field>
    </div>
  );
}

function HistoryEntry({ event }: { event: HistoryEvent }) {
  const a = event.args as Record<string, never>;
  const hash = a.contentHash as string | undefined;
  const title = {
    WorkSubmitted: "Work submitted",
    RevisionRequested: "Revision requested",
    DisputeRaised: `Dispute raised by ${shortAddress(String(a.party ?? ""))}: ${DISPUTE_REASONS[Number(a.reason)] ?? "Other"}`,
    EvidenceSubmitted: `Evidence from ${shortAddress(String(a.party ?? ""))}`,
    DisputeResolved: `Ruling: ${RULING_LABELS[Number(a.ruling)] ?? "Unknown"}`,
  }[event.name];
  if (!title) return null;
  return (
    <li className="border-l-2 border-line-strong/50 pl-4">
      <p className="flex flex-wrap items-baseline gap-x-3 text-sm font-medium">
        {title} <span className="text-xs font-normal text-muted">{dateTime(event.timestamp)}</span> <TxLink hash={event.transactionHash} />
      </p>
      <div className="mt-1 space-y-1 text-sm text-muted">
        {a.uri && <p><ReferenceLink uri={a.uri} /></p>}
        {hash && hash !== ZeroHash && <p className="font-mono text-xs" title={hash}>Hash {shortHash(hash)}</p>}
        {(a.note || a.statement) && <p className="whitespace-pre-wrap break-words">{a.note || a.statement}</p>}
        {event.name === "RevisionRequested" && <p className="whitespace-pre-wrap break-words">{a.reason}</p>}
      </div>
    </li>
  );
}

export function MilestoneItem({ agreement, milestone: m, party, now, history }: {
  agreement: Agreement;
  milestone: Milestone;
  party: Party;
  now: number;
  history: HistoryEvent[];
}) {
  const { send, busy, canTransact, arbitration } = useChain();
  const [form, setForm] = useState<Form>(null);
  const [uri, setUri] = useState("");
  const [hash, setHash] = useState("");
  const [text, setText] = useState("");
  const [reason, setReason] = useState("");
  const [tried, setTried] = useState(false);

  const can = milestoneActions(agreement, m, party, now);
  const events = history.filter((e) => e.milestoneIndex === m.index).reverse();
  const id = agreement.id;
  const name = `Milestone ${m.index + 1}`;

  const open = (next: Form) => {
    setForm(form === next ? null : next);
    setUri(""); setHash(""); setText(""); setReason(""); setTried(false);
  };
  const run = async (label: string, action: (c: InterlynkClient) => ReturnType<InterlynkClient["withdraw"]>) => {
    if (await send(`${label}: ${name}`, action)) setForm(null);
  };

  const needsUri = form === "submit" || form === "evidence";
  const uriError = !isReference(uri) ? "Enter a full https:// or ipfs:// link." : null;
  const textError = !text.trim() && (form === "revision" || form === "dispute") ? "This is required." : null;
  const reasonError = form === "dispute" && reason === "" ? "Choose a reason." : null;
  const hashError = needsUri && hash !== "" && !isHexString(hash, 32);
  const invalid = (needsUri && uriError) || textError || reasonError || hashError;

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (invalid) return;
    const contentHash = hash || ZeroHash;
    if (form === "submit") void run("Submit work", (c) => c.submitMilestone(id, m.index, uri.trim(), contentHash, text.trim()));
    if (form === "revision") void run("Request revision", (c) => c.requestRevision(id, m.index, text.trim()));
    if (form === "evidence") void run("Submit evidence", (c) => c.submitEvidence(id, m.index, uri.trim(), contentHash));
    if (form === "dispute" && arbitration) void run("Raise dispute", (c) => c.raiseDispute(id, m.index, Number(reason), text.trim(), arbitration.fee));
  };

  const waiting =
    m.state === MilestoneState.Submitted
      ? now <= m.reviewDeadline
        ? `Review closes ${relative(m.reviewDeadline, now)}. If the payer does nothing by then, the recipient can claim the payment.`
        : "The review window has closed. The recipient can claim the payment."
      : (m.state === MilestoneState.Funded || m.state === MilestoneState.RevisionRequested) && now > m.deliveryDeadline
        ? "The delivery deadline passed without a submission. The payer can reclaim these funds."
        : null;

  return (
    <li className="py-6 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-medium break-words">{m.index + 1}. {m.title}</h3>
          {m.description && <p className="mt-1 max-w-prose whitespace-pre-wrap break-words text-sm leading-relaxed text-muted">{m.description}</p>}
        </div>
        <div className="flex items-center gap-3">
          <span className="font-medium tabular-nums">{money(m.amount)}</span>
          <MilestoneBadge state={m.state} />
        </div>
      </div>

      <dl className="mt-4 grid gap-x-8 gap-y-3 text-sm sm:grid-cols-2">
        {m.acceptanceCriteria && (
          <div className="sm:col-span-2"><dt className="text-muted">Acceptance criteria</dt><dd className="mt-0.5 max-w-prose whitespace-pre-wrap break-words">{m.acceptanceCriteria}</dd></div>
        )}
        <div><dt className="text-muted">Delivery deadline</dt><dd className="mt-0.5">{dateTime(m.deliveryDeadline)}</dd></div>
        <div><dt className="text-muted">Revisions used</dt><dd className="mt-0.5 tabular-nums">{m.revisionCount} of {agreement.maxRevisions}</dd></div>
      </dl>

      {waiting && <p className="mt-4 text-sm text-warn">{waiting}</p>}
      {m.disputeID !== null && <div className="mt-4 empty:hidden"><KlerosCase disputeID={m.disputeID} /></div>}
      {m.state === MilestoneState.Disputed && (
        <div className="mt-4 space-y-3">
          <Notice tone="bad" title={`${money(m.amount)} is frozen on-chain`}>
            Dispute #{String(m.disputeID)} is waiting for a ruling. Nobody can approve, claim or refund this milestone until then.
          </Notice>
          <ArbitrationNotice />
        </div>
      )}

      {events.length > 0 && <ol className="mt-5 space-y-4">{events.map((e) => <HistoryEntry key={e.key} event={e} />)}</ol>}

      {Object.values(can).some(Boolean) && (
        <div className="mt-5 flex flex-wrap gap-2">
          {can.submit && <Button disabled={!canTransact} onClick={() => open("submit")} aria-expanded={form === "submit"}>{m.state === MilestoneState.RevisionRequested ? "Submit revision" : "Submit work"}</Button>}
          {can.approve && <Button disabled={!canTransact} onClick={() => run("Approve", (c) => c.approveMilestone(id, m.index))}>Approve and release {money(m.amount)}</Button>}
          {can.claim && <Button disabled={!canTransact} onClick={() => run("Claim payment", (c) => c.claimAfterReviewDeadline(id, m.index))}>Claim {money(m.amount)}</Button>}
          {can.refund && <Button disabled={!canTransact} onClick={() => run("Reclaim funds", (c) => c.refundExpiredMilestone(id, m.index))}>Reclaim {money(m.amount)}</Button>}
          {can.requestRevision && <Button variant="secondary" disabled={!canTransact} onClick={() => open("revision")} aria-expanded={form === "revision"}>Request revision</Button>}
          {can.evidence && <Button variant="secondary" disabled={!canTransact} onClick={() => open("evidence")} aria-expanded={form === "evidence"}>Submit evidence</Button>}
          {can.dispute && <Button variant="danger" disabled={!canTransact} onClick={() => open("dispute")} aria-expanded={form === "dispute"}>Raise dispute</Button>}
        </div>
      )}

      {form && (
        <form onSubmit={onSubmit} noValidate className="mt-4 space-y-4 rounded-md border border-line-strong/50 bg-ink/50 p-4">
          {form === "evidence" && arbitration?.kleros && m.disputeID !== null && (
            <Notice tone="warn" title="Kleros’s case page does not show evidence sent from here"
              action={<a className={buttonClass("secondary")} href={arbitration.kleros.caseUrl(m.disputeID)} target="_blank" rel="noreferrer">Open the case</a>}>
              It is recorded on-chain, but jurors may miss it. The same applies to the terms and statement sent with the dispute. Add them on the Kleros case page too, before the evidence stage ends.
            </Notice>
          )}
          {needsUri && (
            <>
              <Field label={form === "submit" ? "Link to the work" : "Link to the evidence"} error={tried ? uriError : null} hint="Stored publicly on-chain. Do not link to anything confidential.">
                {(p) => <input {...p} type="url" className="field" placeholder="https://" value={uri} onChange={(e) => setUri(e.target.value)} />}
              </Field>
              <HashField value={hash} onChange={setHash} />
            </>
          )}
          {form === "dispute" && (
            <Field label="Reason" error={tried ? reasonError : null}>
              {(p) => (
                <select {...p} className="field" value={reason} onChange={(e) => setReason(e.target.value)}>
                  <option value="">Choose a reason</option>
                  {DISPUTE_REASONS.map((r, i) => <option key={r} value={i}>{r}</option>)}
                </select>
              )}
            </Field>
          )}
          {form !== "evidence" && (
            <Field label={{ submit: "Note (optional)", revision: "What needs to change?", dispute: "What happened?" }[form]} error={tried ? textError : null}>
              {(p) => <textarea {...p} rows={3} maxLength={600} className="field" value={text} onChange={(e) => setText(e.target.value)} />}
            </Field>
          )}
          {form === "dispute" && (
            <p className="text-sm leading-relaxed text-muted">
              This freezes {money(m.amount)} until the arbitrator rules. The arbitration fee is{" "}
              <strong className="text-text">{arbitration ? `${money(arbitration.fee)}` : "loading"}</strong>, paid by you and not refunded.
              If the arbitrator refuses to rule, the recipient gets {agreement.refusalRecipientBps / 100}% and the payer gets the rest.
            </p>
          )}
          <div className="flex gap-2">
            <Button type="submit" loading={busy} disabled={!canTransact || (form === "dispute" && !arbitration)}>
              {{ submit: "Submit work", revision: "Request revision", dispute: "Pay fee and raise dispute", evidence: "Submit evidence" }[form]}
            </Button>
            <Button variant="ghost" onClick={() => setForm(null)}>Cancel</Button>
          </div>
        </form>
      )}
    </li>
  );
}
