import { Contract, isError, type ContractTransactionResponse, type JsonRpcSigner, type TransactionReceipt } from "ethers";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { InterlynkClient, arbitratorAbi, type KlerosCourt } from "../../sdk";
import { deployment, network, readProvider, reader } from "./config";
import { errorMessage } from "./errors";
import { sameAddress } from "./format";
import { useWallet } from "./wallet";

// ------------------------------------------------------------ transactions

export interface TxNotice {
  id: number;
  label: string;
  /** "unconfirmed" means it was sent, but its result could not be read. */
  status: "signing" | "pending" | "confirmed" | "failed" | "unconfirmed";
  hash?: string;
  error?: string;
}
type Send = (client: InterlynkClient, signer: JsonRpcSigner) => Promise<ContractTransactionResponse>;

export interface ArbitrationInfo {
  arbitrator: string;
  fee: bigint;
  isTest: boolean;
  /** Set only when the escrow's own arbitrator is the known Kleros contract. */
  kleros: KlerosCourt | null;
  owner: string | null;
}

interface ChainState {
  /** Increments after every confirmed transaction so queries refetch. */
  version: number;
  notices: TxNotice[];
  dismiss(id: number): void;
  busy: boolean;
  /** Resolves with the receipt only once confirmed on-chain, or null on failure. */
  send(label: string, action: Send): Promise<TransactionReceipt | null>;
  canTransact: boolean;
  arbitration: ArbitrationInfo | null;
  contractError: string | null;
}

const ChainContext = createContext<ChainState | null>(null);

export function ChainProvider({ children }: { children: ReactNode }) {
  const { address, wrongNetwork, getSigner, refreshBalance } = useWallet();
  const [version, setVersion] = useState(0);
  const [notices, setNotices] = useState<TxNotice[]>([]);
  const [busy, setBusy] = useState(false);
  const [arbitration, setArbitration] = useState<ArbitrationInfo | null>(null);
  const [contractError, setContractError] = useState<string | null>(null);
  const nextId = useRef(1);

  useEffect(() => {
    if (!reader || !deployment) return;
    const client = reader;
    const { escrow } = deployment;
    let live = true;
    let timer: ReturnType<typeof setTimeout>;
    const check = async () => {
      if ((await readProvider.getCode(escrow)) === "0x") {
        throw new Error("No contract exists at the configured escrow address.");
      }
      // Ask the escrow itself which arbitrator it trusts, not the config file.
      const arbitrator: string = await client.contract.arbitrator();
      const probe = new Contract(arbitrator, arbitratorAbi, readProvider);
      const [fee, isTest] = await Promise.all([
        client.arbitrationCost(),
        probe.isTestArbitrator().then(Boolean, () => false),
      ]);
      const kleros = sameAddress(arbitrator, network.kleros?.core) ? network.kleros! : null;
      const owner: string | null = isTest ? await probe.owner() : null;
      if (!live) return;
      setArbitration({ arbitrator, fee, isTest, kleros, owner });
      setContractError(null);
    };
    // Keep retrying, so a dropped connection never leaves every action disabled.
    const run = (failures: number) => {
      check().catch((e) => {
        if (!live) return;
        if (failures >= 1) setContractError(errorMessage(e));
        timer = setTimeout(() => run(failures + 1), Math.min(1_000 * 2 ** failures, 15_000));
      });
    };
    run(0);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [version]);

  const dismiss = useCallback((id: number) => setNotices((all) => all.filter((n) => n.id !== id)), []);

  const send = useCallback(async (label: string, action: Send) => {
    if (!deployment) return null;
    const id = nextId.current++;
    const update = (patch: Partial<TxNotice>) =>
      setNotices((all) => all.map((n) => (n.id === id ? { ...n, ...patch } : n)));
    // A new action supersedes finished ones, so notices never stack up over the page.
    setNotices((all) => [...all.filter((n) => n.status === "signing" || n.status === "pending"), { id, label, status: "signing" }]);
    setBusy(true);
    try {
      const signer = await getSigner();
      const tx = await action(new InterlynkClient(deployment, readProvider, signer), signer);
      update({ status: "pending", hash: tx.hash });
      let receipt: TransactionReceipt | null;
      try {
        receipt = await tx.wait(1);
      } catch (e) {
        // "Speed up" in MetaMask replaces the transaction but keeps its effect.
        if (isError(e, "TRANSACTION_REPLACED") && !e.cancelled) receipt = e.receipt;
        else if (isError(e, "CALL_EXCEPTION") || isError(e, "TRANSACTION_REPLACED")) throw e;
        else {
          update({ status: "unconfirmed" });
          return null;
        }
      }
      if (!receipt || receipt.status !== 1) throw new Error("The transaction failed on-chain.");
      update({ hash: receipt.hash });
      // The read RPC may trail the wallet's RPC, so wait until it has the block too.
      // The receipt already proves success, so a failed read here must not look like a failed transaction.
      await readProvider.waitForTransaction(receipt.hash, 1, 60_000).catch(() => null);
      update({ status: "confirmed" });
      setVersion((v) => v + 1);
      void refreshBalance();
      setTimeout(() => dismiss(id), 8_000);
      return receipt;
    } catch (e) {
      update({ status: "failed", error: errorMessage(e) });
      return null;
    } finally {
      setBusy(false);
    }
  }, [getSigner, refreshBalance, dismiss]);

  const value = useMemo<ChainState>(() => ({
    version, notices, dismiss, busy, send, arbitration, contractError,
    canTransact: !!deployment && !contractError && !!address && !wrongNetwork && !busy,
  }), [version, notices, dismiss, busy, send, arbitration, contractError, address, wrongNetwork]);

  return <ChainContext.Provider value={value}>{children}</ChainContext.Provider>;
}

export function useChain(): ChainState {
  const value = useContext(ChainContext);
  if (!value) throw new Error("useChain must be used inside ChainProvider");
  return value;
}

// ----------------------------------------------------------------- queries

export interface Query<T> {
  data: T | null;
  error: string | null;
  loading: boolean;
}

/** Fetches on mount, after each confirmed transaction, and every 15 seconds. */
function useQuery<T>(key: string | null, fetcher: () => Promise<T>): Query<T> {
  const { version } = useChain();
  const [state, setState] = useState<{ key: string | null; data: T | null; error: string | null }>({ key: null, data: null, error: null });
  const latest = useRef(fetcher);
  latest.current = fetcher;

  useEffect(() => {
    if (key === null) return;
    let live = true;
    const load = async () => {
      try {
        const data = await latest.current();
        if (live) setState({ key, data, error: null });
      } catch (e) {
        // Keep the last confirmed data on a failed refresh, but surface the error.
        if (live) setState((s) => ({ key, data: s.key === key ? s.data : null, error: errorMessage(e) }));
      }
    };
    void load();
    const timer = setInterval(load, 15_000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [key, version]);

  const current = state.key === key;
  return {
    data: current ? state.data : null,
    error: current ? state.error : null,
    loading: key !== null && !current,
  };
}

const chainNow = async () => {
  const block = await readProvider.getBlock("latest");
  const local = Math.floor(Date.now() / 1000);
  if (!block) return local;
  // Deadlines are enforced against block time, and this device's clock can be wrong.
  // A local chain only makes blocks for transactions, so its last block can be old.
  return network.chainId === 31337 ? Math.max(block.timestamp, local) : block.timestamp;
};

export function useAgreements() {
  const { address } = useWallet();
  return useQuery(reader && address ? `list:${address}` : null, async () => {
    const [agreements, withdrawable, now] = await Promise.all([
      reader!.listAgreements(address!), reader!.withdrawable(address!), chainNow(),
    ]);
    return { agreements, withdrawable, now };
  });
}

export function useAgreement(id: string | undefined) {
  const { address } = useWallet();
  const valid = !!id && /^[1-9]\d{0,30}$/.test(id);
  return useQuery(reader && valid ? `agreement:${id}:${address}` : null, async () => {
    const [agreement, history, withdrawable, now] = await Promise.all([
      reader!.getAgreement(BigInt(id!)),
      reader!.getHistory((e) => e.agreementId === BigInt(id!)),
      address ? reader!.withdrawable(address) : 0n,
      chainNow(),
    ]);
    return { agreement, history, withdrawable, now };
  });
}

export function useKlerosCase(disputeID: bigint) {
  const { arbitration } = useChain();
  return useQuery(reader && arbitration?.kleros ? `kleros:${disputeID}` : null, async () => {
    const [kleros, now] = await Promise.all([reader!.getKlerosCase(disputeID), chainNow()]);
    return { ...kleros, now };
  });
}

export function useActivity() {
  const { address } = useWallet();
  return useQuery(reader && address ? `activity:${address}` : null, async () => {
    const agreements = await reader!.listAgreements(address!);
    const ids = new Set(agreements.map((a) => a.id));
    return reader!.getHistory((e) =>
      e.agreementId !== null ? ids.has(e.agreementId) : e.args.account === address,
    );
  });
}
