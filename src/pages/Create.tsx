import { Check, Plus, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { AgreementStatus, PARTICIPANT_LABELS, agreementIdFromReceipt } from "../../sdk";
import { AddressLink, Button, Field, Notice, PageHeader, Panel, Tabs, buttonClass, cx } from "../components/ui";
import { useAgreement, useChain } from "../lib/chain";
import { deployment, network, reader } from "../lib/config";
import { MAX_MILESTONES, clearDraft, emptyDraft, hasContent, loadDraft, newMilestone, saveDraft, seconds, toInput, toUnix, total, validate, type Draft, type Errors, type MilestoneDraft, type Period, type Unit } from "../lib/draft";
import { errorMessage } from "../lib/errors";
import { dateTime, duration, sameAddress, money } from "../lib/format";
import { useWallet } from "../lib/wallet";
import { Conditions } from "./Agreement";

const STEPS = ["Details", "Conditions", "Milestones", "Review", "Create and fund"];

function PeriodField({ label, value, onChange, error, hint }: { label: string; value: Period; onChange(p: Period): void; error?: string; hint?: string }) {
  return (
    <Field label={label} error={error} hint={hint}>
      {(p) => (
        <div className="flex gap-2">
          <input {...p} inputMode="decimal" className="field min-w-0" value={value.value} onChange={(e) => onChange({ ...value, value: e.target.value })} />
          <select aria-label={`${label} unit`} className="field w-28 shrink-0" value={value.unit} onChange={(e) => onChange({ ...value, unit: e.target.value as Unit })}>
            <option value="minutes">minutes</option><option value="hours">hours</option><option value="days">days</option>
          </select>
        </div>
      )}
    </Field>
  );
}

export function CreatePage() {
  const { address, role } = useWallet();
  const [draft, setDraft] = useState<Draft>(loadDraft);
  /** The draft as it was loaded, until the user starts over or creates the agreement. */
  const [restored, setRestored] = useState<Draft | null>(draft);
  const [confirmReset, setConfirmReset] = useState(false);
  const [step, setStep] = useState(0);
  const [errors, setErrors] = useState<Errors>({});
  const [createdId, setCreatedId] = useState<string | null>(null);
  const heading = useRef<HTMLDivElement>(null);

  useEffect(() => { if (!createdId) saveDraft(draft); }, [draft, createdId]);
  // Clear each error as soon as its field is fixed, without flagging untouched fields.
  useEffect(() => {
    setErrors((shown) => {
      if (!Object.keys(shown).length) return shown;
      const current = validate(draft, step, address);
      return Object.fromEntries(Object.entries(current).filter(([key]) => key in shown));
    });
  }, [draft, step, address]);
  // Prefill the connected wallet on the side matching the chosen role.
  useEffect(() => {
    if (address) setDraft((d) => (d.payer || d.recipient ? d : { ...d, [role === "client" ? "payer" : "recipient"]: address }));
  }, [address, role]);

  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));
  const goTo = (n: number) => {
    setErrors({});
    setStep(n);
    heading.current?.scrollIntoView({ block: "center" });
  };
  const startOver = () => {
    setCreatedId(null);
    setRestored(null);
    setConfirmReset(false);
    setDraft({ ...emptyDraft(), ...(address ? { [role === "client" ? "payer" : "recipient"]: address } : {}) });
    goTo(0);
  };
  const next = () => {
    // Recheck everything so far: deadlines can lapse while the form sits open.
    for (let s = 0; s <= Math.min(step, 2); s++) {
      const found = validate(draft, s, address);
      if (Object.keys(found).length) {
        setStep(s);
        setErrors(found);
        setTimeout(() => document.querySelector<HTMLElement>("[aria-invalid=true]")?.focus(), 0);
        return;
      }
    }
    goTo(step + 1);
  };

  const text = (key: "title" | "description" | "scope" | "deliverables" | "acceptanceCriteria" | "revisionConditions" | "disputeConditions", label: string, options: { rows?: number; hint?: string; placeholder?: string } = {}) => (
    <Field label={label} error={errors[key]} hint={options.hint}>
      {(p) => options.rows
        ? <textarea {...p} rows={options.rows} className="field" placeholder={options.placeholder} value={draft[key]} onChange={(e) => set({ [key]: e.target.value })} />
        : <input {...p} maxLength={120} className="field" placeholder={options.placeholder} value={draft[key]} onChange={(e) => set({ [key]: e.target.value })} />}
    </Field>
  );
  const party = (key: "payer" | "recipient", label: string) => {
    const typeKey = `${key}Type` as const;
    return (
      <div className="space-y-3">
        <Field label={`${label} wallet address`} error={errors[key]}>
          {(p) => <input {...p} spellCheck={false} autoComplete="off" className="field font-mono" placeholder="0x…" value={draft[key]} onChange={(e) => set({ [key]: e.target.value.trim() })} />}
        </Field>
        <div className="flex flex-wrap items-center gap-3">
          <Tabs label={`${label} type`} value={String(draft[typeKey])} onChange={(v) => set({ [typeKey]: Number(v) })} options={PARTICIPANT_LABELS.map((l, i) => ({ value: String(i), label: l }))} />
          {address && !sameAddress(draft[key], address) && <Button variant="ghost" className="px-2" onClick={() => set({ [key]: address })}>Use my wallet</Button>}
        </div>
      </div>
    );
  };
  const setMilestone = (key: string, patch: Partial<MilestoneDraft>) =>
    set({ milestones: draft.milestones.map((m) => (m.key === key ? { ...m, ...patch } : m)) });

  return (
    <>
      <div ref={heading}>
        <PageHeader title="Create Agreement">Terms cannot be edited once created. Everything you enter is stored publicly on-chain.</PageHeader>
      </div>
      <ol className="mb-8 flex gap-2" aria-label="Progress">
        {STEPS.map((label, i) => (
          <li key={label} aria-current={i === step ? "step" : undefined} className={cx("flex-1 border-t-2 pt-2.5 text-sm", i <= step ? "border-accent" : "border-line", i === step ? "font-medium" : "text-muted")}>
            <span className="sr-only sm:not-sr-only">{i < step && <Check className="mr-1.5 inline size-3.5 text-accent" aria-label="Done:" />}{label}</span>
          </li>
        ))}
      </ol>
      {restored && step < 4 && hasContent(restored, address) && (
        <div className="mb-6">
          <Notice title="Draft restored" action={confirmReset ? (
            <div className="flex flex-wrap gap-2">
              <Button variant="danger" onClick={startOver}>Delete draft</Button>
              <Button variant="ghost" onClick={() => setConfirmReset(false)}>Keep draft</Button>
            </div>
          ) : <Button variant="secondary" onClick={() => setConfirmReset(true)}>Start over</Button>}>
            {confirmReset ? "Delete everything entered in this form? This cannot be undone." : "This is unfinished text saved in this browser. Check the wallet addresses, amounts and deadlines before you continue."}
          </Notice>
        </div>
      )}
      {Object.keys(errors).length > 0 && <div className="mb-6"><Notice tone="bad" title={errors.size ?? "Fix the highlighted fields to continue"} /></div>}

      {step === 0 && (
        <Panel>
          <div className="space-y-6">
            {text("title", "Agreement title", { placeholder: "Landing page design and build" })}
            {text("description", "Description", { rows: 3 })}
            <div className="grid gap-6 lg:grid-cols-2">{party("payer", "Payer")}{party("recipient", "Recipient")}</div>
          </div>
        </Panel>
      )}

      {step === 1 && (
        <Panel>
          <div className="space-y-6">
            {text("scope", "Scope of work", { rows: 3 })}
            {text("deliverables", "Expected deliverables", { rows: 2 })}
            {text("acceptanceCriteria", "Acceptance criteria", { rows: 3, hint: "Make these checkable. An arbitrator would judge the work against them." })}
            <div className="grid gap-6 sm:grid-cols-2">
              <Field label="Overall delivery deadline" error={errors.deadline} hint="Default for new milestones.">
                {(p) => <input {...p} type="datetime-local" className="field" value={draft.deadline} onChange={(e) => set({ deadline: e.target.value })} />}
              </Field>
              <PeriodField label="Review period" value={draft.review} onChange={(review) => set({ review })} error={errors.review} hint="Default for new milestones. After it ends, the recipient can claim payment." />
              <Field label="Revisions allowed per milestone" error={errors.maxRevisions}>
                {(p) => <input {...p} inputMode="numeric" className="field" value={draft.maxRevisions} onChange={(e) => set({ maxRevisions: e.target.value })} />}
              </Field>
              <PeriodField label="Minimum time to revise" value={draft.revisionWindow} onChange={(revisionWindow) => set({ revisionWindow })} error={errors.revisionWindow} hint="Extends the deadline if a revision is requested late." />
            </div>
            {text("revisionConditions", "Revision conditions", { rows: 2, placeholder: "Revisions must stay within the original scope." })}
            {text("disputeConditions", "Dispute conditions", { rows: 2, placeholder: "Try to agree in writing before raising a dispute." })}
            <Field label="Recipient’s share if the arbitrator refuses to rule (%)" error={errors.refusalShare} hint="The rest goes back to the payer.">
              {(p) => <input {...p} inputMode="numeric" className="field max-w-32" value={draft.refusalShare} onChange={(e) => set({ refusalShare: e.target.value })} />}
            </Field>
          </div>
        </Panel>
      )}

      {step === 2 && (
        <div className="space-y-5">
          {draft.milestones.map((m, i) => (
            <Panel key={m.key} title={`Milestone ${i + 1}`} action={draft.milestones.length > 1 && (
              <Button variant="ghost" className="min-h-8 px-2 py-1" onClick={() => set({ milestones: draft.milestones.filter((x) => x.key !== m.key) })}><Trash2 className="size-4" aria-hidden /> Remove</Button>
            )}>
              <div className="space-y-5">
                <div className="grid gap-5 sm:grid-cols-[1fr_12rem]">
                  <Field label="Title" error={errors[`${m.key}.title`]}>{(p) => <input {...p} maxLength={120} className="field" value={m.title} onChange={(e) => setMilestone(m.key, { title: e.target.value })} />}</Field>
                  <Field label={`Payment (${network.currency.symbol})`} error={errors[`${m.key}.amount`]}>{(p) => <input {...p} inputMode="decimal" className="field tabular-nums" placeholder="0.00" value={m.amount} onChange={(e) => setMilestone(m.key, { amount: e.target.value })} />}</Field>
                </div>
                <Field label="Description" error={errors[`${m.key}.description`]}>{(p) => <textarea {...p} rows={2} className="field" value={m.description} onChange={(e) => setMilestone(m.key, { description: e.target.value })} />}</Field>
                <Field label="Acceptance criteria" error={errors[`${m.key}.acceptanceCriteria`]}>{(p) => <textarea {...p} rows={2} className="field" value={m.acceptanceCriteria} onChange={(e) => setMilestone(m.key, { acceptanceCriteria: e.target.value })} />}</Field>
                <div className="grid gap-5 sm:grid-cols-2">
                  <Field label="Delivery deadline" error={errors[`${m.key}.deadline`]}>{(p) => <input {...p} type="datetime-local" className="field" value={m.deadline} onChange={(e) => setMilestone(m.key, { deadline: e.target.value })} />}</Field>
                  <PeriodField label="Review period" value={m.review} onChange={(review) => setMilestone(m.key, { review })} error={errors[`${m.key}.review`]} />
                </div>
              </div>
            </Panel>
          ))}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <Button variant="secondary" disabled={draft.milestones.length >= MAX_MILESTONES} onClick={() => set({ milestones: [...draft.milestones, newMilestone(draft)] })}><Plus className="size-4" aria-hidden /> Add milestone</Button>
            <p className="text-sm text-muted">Total escrow <strong className="ml-2 text-lg tabular-nums text-text">{money(total(draft))}</strong></p>
          </div>
        </div>
      )}

      {step === 3 && <ReviewStep draft={draft} />}
      {step === 4 && (
        <CreateStep draft={draft} createdId={createdId} onCreated={(id) => { setCreatedId(id); setRestored(null); clearDraft(); }}
          onReset={startOver} />
      )}

      {!createdId && (
        <div className="mt-8 flex justify-between gap-3">
          {step > 0 ? <Button variant="secondary" onClick={() => goTo(step - 1)}>Back</Button> : <span />}
          {step < 4 && <Button onClick={next}>{step === 3 ? "Continue" : `Next: ${STEPS[step + 1]}`}</Button>}
        </div>
      )}
    </>
  );
}

function ReviewStep({ draft }: { draft: Draft }) {
  const [hash, setHash] = useState<string | null>(null);
  const input = toInput(draft);
  useEffect(() => {
    let live = true;
    reader?.computeTermsHash(toInput(draft)).then((h) => live && setHash(h), (e) => live && setHash(errorMessage(e)));
    return () => { live = false; };
  }, [draft]);
  return (
    <div className="space-y-6">
      <Notice title="Both parties must accept these exact terms before funding">The contract hashes every condition and milestone below. Nobody can change them after creation.</Notice>
      <Panel title={draft.title}>
        <dl className="mb-6 grid gap-5 border-b border-line pb-6 text-sm sm:grid-cols-2">
          <div><dt className="text-muted">Payer ({PARTICIPANT_LABELS[draft.payerType]})</dt><dd className="mt-1"><AddressLink address={draft.payer} full /></dd></div>
          <div><dt className="text-muted">Recipient ({PARTICIPANT_LABELS[draft.recipientType]})</dt><dd className="mt-1"><AddressLink address={draft.recipient} full /></dd></div>
        </dl>
        <Conditions metadata={input.metadata} a={input} />
      </Panel>
      <Panel title="Milestones" action={<strong className="tabular-nums">{money(total(draft))} total</strong>}>
        <ol className="divide-y divide-line">
          {draft.milestones.map((m, i) => (
            <li key={m.key} className="py-4 text-sm first:pt-0 last:pb-0">
              <p className="flex justify-between gap-4 text-base font-medium"><span className="break-words">{i + 1}. {m.title}</span><span className="whitespace-nowrap tabular-nums">{money(input.milestones[i]!.amount)}</span></p>
              <p className="mt-1 max-w-prose whitespace-pre-wrap leading-relaxed text-muted">{m.description}</p>
              <p className="mt-2 max-w-prose whitespace-pre-wrap leading-relaxed"><span className="text-muted">Accepted when: </span>{m.acceptanceCriteria}</p>
              <p className="mt-2 text-muted">Due {dateTime(toUnix(m.deadline))}, then {duration(seconds(m.review))} to review</p>
            </li>
          ))}
        </ol>
      </Panel>
      {reader && <p className="break-all font-mono text-xs text-muted">Terms hash {hash ?? "calculating…"}</p>}
    </div>
  );
}

function CreateStep({ draft, createdId, onCreated, onReset }: { draft: Draft; createdId: string | null; onCreated(id: string): void; onReset(): void }) {
  const { address } = useWallet();
  const { send, canTransact, busy } = useChain();
  const { data } = useAgreement(createdId ?? undefined);
  const amount = `${money(total(draft))}`;

  if (!createdId) {
    const isPayer = sameAddress(draft.payer, address);
    return (
      <Panel title="Create the agreement on-chain">
        <p className="max-w-prose text-sm leading-relaxed text-muted">
          Your wallet will ask you to confirm a transaction. Creating costs only gas and counts as your acceptance.{" "}
          {isPayer ? `You deposit ${amount} after the recipient accepts.` : `The payer deposits ${amount} after accepting.`}
        </p>
        <Button className="mt-5" loading={busy} disabled={!canTransact || !deployment} onClick={async () => {
          const receipt = await send("Create agreement", (c) => c.createAgreement(toInput(draft)));
          if (receipt) onCreated(String(agreementIdFromReceipt(receipt)));
        }}>Create agreement</Button>
      </Panel>
    );
  }

  const a = data?.agreement;
  const funded = !!a && a.status >= AgreementStatus.Active && a.fundedAmount > 0n;
  const canFund = a?.status === AgreementStatus.Accepted && sameAddress(a.payer, address);
  return (
    <Panel title={`Agreement #${createdId} is confirmed on-chain`}>
      <p className="max-w-prose text-sm leading-relaxed text-muted">
        {funded ? "The escrow is funded. Work can start."
          : canFund ? "Both parties accepted. You can fund the escrow now."
          : a?.status === AgreementStatus.Accepted ? "Both parties accepted. Waiting for the payer to fund the escrow."
          : "The other party must accept next. The agreement already appears in their Interlynk account. This page updates by itself."}
      </p>
      <div className="mt-5 flex flex-wrap gap-2">
        {canFund && a && <Button disabled={!canTransact} loading={busy} onClick={() => send(`Fund escrow with ${money(a.totalAmount)}`, (c) => c.fundAgreement(a.id, a.totalAmount))}>Fund {money(a.totalAmount)}</Button>}
        <Link to={`/app/agreements/${createdId}`} className={buttonClass(canFund ? "secondary" : "primary")}>Open agreement</Link>
        <Button variant="ghost" onClick={onReset}>Create another</Button>
      </div>
    </Panel>
  );
}
