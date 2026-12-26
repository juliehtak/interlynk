import { AlertTriangle, CheckCircle2, Loader2, X, XCircle } from "lucide-react";
import { deployment, isUnsafeAccount, network } from "../lib/config";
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
            : n.status === "unconfirmed" ? <AlertTriangle className="size-5 shrink-0 text-warn" aria-hidden />
            : <Loader2 className="size-5 shrink-0 animate-spin text-teal" aria-hidden />}
          <div className="min-w-0 flex-1 text-sm">
            <p className="font-medium">{n.label}</p>
            <p className="mt-0.5 text-muted">
              {{ signing: "Confirm in your wallet", pending: "Waiting for on-chain confirmation", confirmed: "Confirmed on-chain", failed: n.error, unconfirmed: "Sent, but its result could not be read. Check it in your wallet before trying again, so you do not repeat it." }[n.status]}
            </p>
            {n.hash && <TxLink hash={n.hash} />}
          </div>
          {n.status !== "signing" && n.status !== "pending" && (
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
  const { address, wrongNetwork, switchNetwork, switchAccount, error } = useWallet();
  const { contractError } = useChain();
  const items = [
    !deployment && (
      <Notice key="deploy" tone="warn" title={`The escrow contract is not deployed on ${network.name} yet`}>
        Creating, funding and settling agreements stay disabled until a deployment is recorded in <code>sdk/deployments.json</code>. The deployment steps are in <code>docs/DEVELOPMENT.md</code>.
      </Notice>
    ),
    contractError && (
      <Notice key="contract" tone="bad" title="The escrow contract could not be read">{contractError} Retrying automatically.</Notice>
    ),
    wrongNetwork && (
      <Notice key="network" tone="warn" title={`Your wallet is on a different network`} action={<Button variant="secondary" onClick={switchNetwork}>Switch to {network.name}</Button>}>
        You can browse, but transactions need {network.name}.
      </Notice>
    ),
    isUnsafeAccount(address) && (
      <Notice key="unsafe" tone="bad" title="This is a public test account" action={<Button variant="secondary" onClick={switchAccount}>Switch account</Button>}>
        Its private key is published for local testing, so anyone can take its funds. Use an account only you control on {network.name}.
      </Notice>
    ),
    error && <Notice key="wallet" tone="bad" title="Wallet problem">{error}</Notice>,
  ].filter(Boolean);
  return items.length ? <div className="mb-8 space-y-3">{items}</div> : null;
}

export function ArbitrationNotice() {
  const { arbitration } = useChain();
  if (arbitration?.kleros) {
    return (
      <Notice title="Kleros testnet arbitration">
        Disputes open a real case in Kleros’s {arbitration.kleros.courtName} on {network.name}. It is a testnet court, so its rulings move test funds only. Jurors see the agreement terms, the work link and your statement. The time to add more evidence can be as short as 15 minutes.
      </Notice>
    );
  }
  if (!arbitration?.isTest) return null;
  return (
    <Notice tone="warn" title="Test Arbitrator — Not Live Kleros Arbitration">
      Disputes on this deployment are decided by a single test key, not by Kleros jurors. Use it only to try the dispute flow with test funds.
    </Notice>
  );
}
