import { isAddress, parseEther } from "ethers";
import { METADATA_SCHEMA, type AgreementInput } from "../../sdk";
import { sameAddress } from "./format";

export type Unit = "minutes" | "hours" | "days";
export interface Period { value: string; unit: Unit }
export interface MilestoneDraft {
  key: string;
  title: string;
  description: string;
  acceptanceCriteria: string;
  amount: string;
  deadline: string;
  review: Period;
}
export interface Draft {
  title: string;
  description: string;
  payer: string;
  recipient: string;
  payerType: number;
  recipientType: number;
  scope: string;
  deliverables: string;
  acceptanceCriteria: string;
  deadline: string;
  review: Period;
  maxRevisions: string;
  revisionWindow: Period;
  revisionConditions: string;
  disputeConditions: string;
  refusalShare: string;
  milestones: MilestoneDraft[];
}
export type Errors = Record<string, string>;

const UNIT_SECONDS: Record<Unit, number> = { minutes: 60, hours: 3_600, days: 86_400 };
const MAX_PERIOD = 90 * 86_400;
const MAX_HORIZON = 3650 * 86_400;
export const MAX_MILESTONES = 20;

export const seconds = (p: Period) => Math.round(Number(p.value) * UNIT_SECONDS[p.unit]);
export const toUnix = (local: string) => Math.floor(new Date(local).getTime() / 1000);

/** Value for a datetime-local input, in the user's own timezone. */
export function localInput(date: Date): string {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

export function newMilestone(from?: Pick<Draft, "deadline" | "review">): MilestoneDraft {
  return {
    key: crypto.randomUUID(), title: "", description: "", acceptanceCriteria: "", amount: "",
    deadline: from?.deadline ?? "", review: { ...(from?.review ?? { value: "3", unit: "days" }) },
  };
}

export function emptyDraft(): Draft {
  const deadline = localInput(new Date(Date.now() + 14 * 86_400_000));
  const review: Period = { value: "3", unit: "days" };
  return {
    title: "", description: "", payer: "", recipient: "", payerType: 0, recipientType: 0,
    scope: "", deliverables: "", acceptanceCriteria: "", deadline, review,
    maxRevisions: "2", revisionWindow: { value: "3", unit: "days" },
    revisionConditions: "", disputeConditions: "", refusalShare: "50",
    milestones: [newMilestone({ deadline, review })],
  };
}

export function parseAmount(value: string): bigint | null {
  if (!/^\d{1,12}(\.\d{1,18})?$/.test(value.trim())) return null;
  const wei = parseEther(value.trim());
  return wei > 0n ? wei : null;
}
export const total = (d: Draft) => d.milestones.reduce((sum, m) => sum + (parseAmount(m.amount) ?? 0n), 0n);

function periodError(p: Period): string | null {
  const s = seconds(p);
  return Number.isFinite(s) && s >= 60 && s <= MAX_PERIOD ? null : "Enter between 1 minute and 90 days.";
}
function deadlineError(value: string, now: number): string | null {
  const t = toUnix(value);
  if (!value || Number.isNaN(t)) return "Choose a date and time.";
  if (t <= now + 60) return "Choose a time in the future.";
  if (t > now + MAX_HORIZON) return "Choose a date within the next 10 years.";
  return null;
}

/** Validates one step (0 details, 1 conditions, 2 milestones). Keys match field names. */
export function validate(d: Draft, step: number, connected: string | null): Errors {
  const errors: Errors = {};
  const now = Math.floor(Date.now() / 1000);
  const add = (key: string, message: string | null) => { if (message) errors[key] = message; };
  const required = (key: string, value: string) => add(key, value.trim() ? null : "This is required.");

  if (step === 0) {
    required("title", d.title);
    required("description", d.description);
    add("payer", isAddress(d.payer) ? null : "Enter a valid wallet address.");
    add("recipient", isAddress(d.recipient) ? null : "Enter a valid wallet address.");
    if (!errors.payer && !errors.recipient) {
      if (sameAddress(d.payer, d.recipient)) errors.recipient = "Payer and recipient must be different wallets.";
      else if (!sameAddress(d.payer, connected) && !sameAddress(d.recipient, connected)) {
        errors.payer = "Your connected wallet must be the payer or the recipient.";
      }
    }
  }
  if (step === 1) {
    for (const key of ["scope", "deliverables", "acceptanceCriteria", "revisionConditions", "disputeConditions"] as const) required(key, d[key]);
    add("deadline", deadlineError(d.deadline, now));
    add("review", periodError(d.review));
    add("revisionWindow", periodError(d.revisionWindow));
    add("maxRevisions", /^\d{1,2}$/.test(d.maxRevisions) ? null : "Enter a whole number from 0 to 99.");
    add("refusalShare", /^\d{1,3}$/.test(d.refusalShare) && Number(d.refusalShare) <= 100 ? null : "Enter a whole number from 0 to 100.");
  }
  if (step === 2) {
    d.milestones.forEach((m) => {
      required(`${m.key}.title`, m.title);
      required(`${m.key}.description`, m.description);
      required(`${m.key}.acceptanceCriteria`, m.acceptanceCriteria);
      add(`${m.key}.amount`, parseAmount(m.amount) ? null : "Enter an amount above 0.");
      add(`${m.key}.deadline`, deadlineError(m.deadline, now) ?? (toUnix(m.deadline) > toUnix(d.deadline) ? "This is after the overall deadline." : null));
      add(`${m.key}.review`, periodError(m.review));
    });
    if (new TextEncoder().encode(JSON.stringify(toInput(d, true).metadata)).length > 16_000) {
      errors.size = "The agreement text is too long to store on-chain. Shorten it to under 16 KB in total.";
    }
  }
  return errors;
}

export function toInput(d: Draft, lenient = false): AgreementInput {
  return {
    payer: d.payer, recipient: d.recipient, payerType: d.payerType, recipientType: d.recipientType,
    maxRevisions: Number(d.maxRevisions),
    revisionWindow: seconds(d.revisionWindow),
    refusalRecipientBps: Number(d.refusalShare) * 100,
    metadata: {
      schema: METADATA_SCHEMA,
      title: d.title.trim(), description: d.description.trim(), scope: d.scope.trim(), deliverables: d.deliverables.trim(),
      acceptanceCriteria: d.acceptanceCriteria.trim(), deliveryDeadline: toUnix(d.deadline),
      revisionConditions: d.revisionConditions.trim(), disputeConditions: d.disputeConditions.trim(),
      milestones: d.milestones.map((m) => ({ title: m.title.trim(), description: m.description.trim(), acceptanceCriteria: m.acceptanceCriteria.trim() })),
    },
    milestones: d.milestones.map((m) => {
      const amount = parseAmount(m.amount);
      if (amount === null && !lenient) throw new Error("Invalid milestone amount.");
      return { amount: amount ?? 0n, deliveryDeadline: toUnix(m.deadline), reviewPeriod: seconds(m.review) };
    }),
  };
}

// Unsaved form text only. Never used for anything on-chain.
const DRAFT_KEY = "interlynk.draft";
export function loadDraft(): Draft {
  try {
    const saved = JSON.parse(localStorage.getItem(DRAFT_KEY) ?? "null");
    if (saved && Array.isArray(saved.milestones) && saved.milestones.length > 0) return { ...emptyDraft(), ...saved };
  } catch { /* Fall through to a fresh draft. */ }
  return emptyDraft();
}
/** False for a blank form, including one that only had the connected wallet filled in. */
export function hasContent(d: Draft, connected: string | null): boolean {
  const texts = [d.title, d.description, d.scope, d.deliverables, d.acceptanceCriteria, d.revisionConditions, d.disputeConditions,
    ...d.milestones.flatMap((m) => [m.title, m.description, m.acceptanceCriteria, m.amount])];
  return d.milestones.length > 1 || texts.some((t) => t.trim() !== "")
    || [d.payer, d.recipient].some((a) => a !== "" && !sameAddress(a, connected));
}
export const saveDraft = (d: Draft) => localStorage.setItem(DRAFT_KEY, JSON.stringify(d));
export const clearDraft = () => localStorage.removeItem(DRAFT_KEY);
