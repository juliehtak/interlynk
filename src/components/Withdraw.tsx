import { useChain } from "../lib/chain";
import { xdai } from "../lib/format";
import { Button } from "./ui";

export function Withdraw({ amount }: { amount: bigint }) {
  const { send, canTransact } = useChain();
  if (amount === 0n) return null;
  return (
    <div className="mb-8 flex flex-wrap items-center justify-between gap-4 rounded-lg border border-accent/50 bg-panel px-5 py-4">
      <div>
        <p className="font-medium"><span className="tabular-nums">{xdai(amount)} xDAI</span> ready to withdraw</p>
        <p className="mt-0.5 text-sm text-muted">Total credited to this wallet across all your agreements.</p>
      </div>
      <Button disabled={!canTransact} onClick={() => send(`Withdraw ${xdai(amount)} xDAI`, (c) => c.withdraw())}>Withdraw to wallet</Button>
    </div>
  );
}
