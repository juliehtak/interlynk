import { CheckCircle2, Loader2, X, XCircle } from "lucide-react";
import { deployment, network } from "../lib/config";
import { useChain } from "../lib/chain";
import { useWallet } from "../lib/wallet";
import { Button, Notice, TxLink } from "./ui";

export function TransactionNotices() {
  const { notices, dismiss } = useChain();
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-4 bottom-4 z-50 flex flex-col items-end gap-2">
      {notices.map((n) => (
        <div key={n.id} className="pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-lg border border-line-strong/60 bg-raised p-4 shadow-xl shadow-black/40">
          {n.status === "confirmed" ? <CheckCircle2 className="size-5 shrink-0 text-accent" aria-hidden />
            : n.status === "failed" ? <XCircle className="size-5 shrink-0 text-danger" aria-hidden />
            : <Loader2 className="size-5 shrink-0 animate-spin text-teal" aria-hidden />}
          <div className="min-w-0 flex-1 text-sm">
            <p className="font-medium">{n.label}</p>
            <p className="mt-0.5 text-muted">
              {{ signing: "Confirm in your wallet", pending: "Waiting for on-chain confirmation", confirmed: "Confirmed on-chain", failed: n.error }[n.status]}
            </p>
            {n.hash && <TxLink hash={n.hash} />}
          </div>
          {(n.status === "confirmed" || n.status === "failed") && (
            <button type="button" onClick={() => dismiss(n.id)} aria-label="Dismiss" className="-m-1 rounded p-1 text-muted hover:text-text">
              <X className="size-4" />
            </button>
          )}
        </div>
      ))}
    </div>
  );
}

/** Explains anything that would stop the connected wallet from transacting. */
export function SystemNotices() {
  const { wrongNetwork, switchNetwork, error } = useWallet();
  const { contractError } = useChain();
  const items = [
    !deployment && (
      <Notice key="deploy" tone="warn" title={`The escrow contract is not deployed on ${network.name} yet`}>
        Creating, funding and settling agreements stay disabled until a deployment is recorded in <code>sdk/deployments.json</code>. The README has the deployment steps.
      </Notice>
    ),
    contractError && (
      <Notice key="contract" tone="bad" title="The escrow contract could not be read">{contractError}</Notice>
    ),
    wrongNetwork && (
      <Notice key="network" tone="warn" title={`Your wallet is on a different network`} action={<Button variant="secondary" onClick={switchNetwork}>Switch to {network.name}</Button>}>
        You can browse, but transactions need {network.name}.
      </Notice>
    ),
    error && <Notice key="wallet" tone="bad" title="Wallet problem">{error}</Notice>,
  ].filter(Boolean);
  return items.length ? <div className="mb-8 space-y-3">{items}</div> : null;
}

export function TestArbitratorNotice() {
  const { arbitration } = useChain();
  if (!arbitration?.isTest) return null;
  return (
    <Notice tone="warn" title="Test Arbitrator — Not Live Kleros Arbitration">
      Disputes on this deployment are decided by a single test key, not by Kleros jurors. Use it only to try the dispute flow with test xDAI.
    </Notice>
  );
}
