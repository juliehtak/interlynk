import { arbitratorInterface, escrowInterface } from "../../sdk";
import { network } from "./config";

const MESSAGES: Record<string, string> = {
  AlreadyAccepted: "You have already accepted this agreement.",
  ArbitrationFeeTooLow: "The arbitration fee has changed. Try again.",
  DeadlineNotReached: "The deadline has not passed yet.",
  DeadlinePassed: "The deadline for this action has passed.",
  IncorrectFunding: "The deposit must equal the agreement total exactly.",
  InvalidDeadline: "Every deadline must be in the future.",
  MetadataMismatch: "The agreement terms could not be verified. Reload the page and try again.",
  NoRevisionsLeft: "All agreed revisions have been used. Approve the work or raise a dispute.",
  NotArbitrator: "Only the arbitrator can do this.",
  NotParty: "This wallet is not a party to the agreement.",
  NotPayer: "Only the payer can do this.",
  NotRecipient: "Only the recipient can do this.",
  NothingToWithdraw: "There is nothing to withdraw.",
  TermsMismatch: "The terms do not match the ones stored on-chain.",
  WrongAgreementStatus: "The agreement has moved on. Refresh to see its current status.",
  WrongMilestoneState: "The milestone has moved on. Refresh to see its current state.",
  NotPending: "This dispute has already been ruled on.",
  OwnableUnauthorizedAccount: "Only the test arbitrator's owner can give a ruling.",
};

/** Wallets nest revert data at different depths, so search for it. */
function findRevertData(value: unknown, depth = 0): string | null {
  if (typeof value === "string") return /^0x[0-9a-f]{8,}$/i.test(value) ? value : null;
  if (!value || typeof value !== "object" || depth > 6) return null;
  const record = value as Record<string, unknown>;
  for (const key of ["data", "info", "error", "originalError", "cause"]) {
    const found = findRevertData(record[key], depth + 1);
    if (found) return found;
  }
  return null;
}

/** ethers wraps wallet errors it does not recognise and keeps the original in `error`. */
function walletMessage(error: unknown): string {
  const e = error as { error?: { message?: unknown; data?: { message?: unknown } } } | null;
  return [e?.error?.message, e?.error?.data?.message].filter((m) => typeof m === "string").join(" ");
}

export function errorMessage(error: unknown): string {
  const e = error as { code?: unknown; shortMessage?: string; message?: string; info?: { error?: { code?: number } } };
  const walletCode = e?.info?.error?.code ?? e?.code;
  if (e?.code === "ACTION_REJECTED" || walletCode === 4001) return "You rejected the request in your wallet.";
  if (walletCode === -32002) return "Your wallet already has a pending request. Open it to continue.";
  if (e?.code === "INSUFFICIENT_FUNDS") return `This wallet does not have enough ${network.currency.symbol} for the amount plus gas.`;

  const data = findRevertData(error);
  if (data) {
    const name = (escrowInterface.parseError(data) ?? arbitratorInterface.parseError(data))?.name;
    if (name) return MESSAGES[name] ?? `The contract rejected this action (${name}).`;
  }
  if (e?.code === "NETWORK_ERROR" || e?.code === "TIMEOUT" || /failed to fetch|load failed|networkerror/i.test(e?.message ?? "")) return "The network did not respond. Check your connection and try again.";
  const inner = walletMessage(error);
  if (/max fee per gas less than block base fee/i.test(`${inner} ${e?.message ?? ""}`)) {
    return "The network fee rose above the limit set in your wallet, so nothing was sent. Try again. If it repeats, raise the max fee in your wallet.";
  }
  if (e?.code === "UNKNOWN_ERROR" && inner) return `Your wallet reported an error: ${inner.slice(0, 200)}`;
  return e?.shortMessage || e?.message || "Something went wrong.";
}
