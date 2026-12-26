import { BrowserProvider, getAddress, type Eip1193Provider } from "ethers";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { network, readProvider } from "./config";
import { errorMessage } from "./errors";

export type Role = "client" | "freelancer";

interface InjectedProvider extends Eip1193Provider {
  isMetaMask?: boolean;
  providers?: InjectedProvider[];
  on?(event: string, handler: (...args: never[]) => void): void;
  removeListener?(event: string, handler: (...args: never[]) => void): void;
}
declare global {
  interface Window {
    ethereum?: InjectedProvider;
  }
}

// EIP-6963 lets us find MetaMask even when several wallet extensions are installed.
let announced: InjectedProvider | null = null;
window.addEventListener("eip6963:announceProvider", ((event: CustomEvent) => {
  if (event.detail?.info?.rdns === "io.metamask") announced = event.detail.provider;
}) as EventListener);
window.dispatchEvent(new Event("eip6963:requestProvider"));

function findProvider(): InjectedProvider | null {
  const injected = window.ethereum;
  return announced ?? injected?.providers?.find((p) => p.isMetaMask) ?? injected ?? null;
}

/**
 * Always lets the user pick. eth_requestAccounts silently returns the accounts approved
 * earlier, so a newly added account would never be offered.
 */
async function askForAccounts(source: InjectedProvider): Promise<string[]> {
  try {
    await source.request({ method: "wallet_requestPermissions", params: [{ eth_accounts: {} }] });
    return await source.request({ method: "eth_accounts" });
  } catch (e) {
    const code = (e as { code?: number }).code;
    if (code !== 4200 && code !== -32601) throw e; // Only fall back if the wallet lacks the method.
    return source.request({ method: "eth_requestAccounts" });
  }
}

// Preferences only. No financial state is ever stored in the browser.
const SESSION_KEY = "interlynk.session";
const ROLE_KEY = "interlynk.role";

interface WalletState {
  address: string | null;
  chainId: number | null;
  balance: bigint | null;
  role: Role;
  connecting: boolean;
  restoring: boolean;
  error: string | null;
  hasWallet: boolean;
  wrongNetwork: boolean;
  connect(role?: Role): Promise<boolean>;
  disconnect(): void;
  /** Opens the wallet's account picker. */
  switchAccount(): Promise<void>;
  switchNetwork(): Promise<void>;
  setRole(role: Role): void;
  refreshBalance(): Promise<void>;
  clearError(): void;
  getSigner(): Promise<Awaited<ReturnType<BrowserProvider["getSigner"]>>>;
}

const WalletContext = createContext<WalletState | null>(null);

export function WalletProvider({ children }: { children: ReactNode }) {
  const [provider, setProvider] = useState<InjectedProvider | null>(null);
  const [address, setAddress] = useState<string | null>(null);
  const [chainId, setChainId] = useState<number | null>(null);
  const [balance, setBalance] = useState<bigint | null>(null);
  const [role, setRoleState] = useState<Role>(() => (localStorage.getItem(ROLE_KEY) === "freelancer" ? "freelancer" : "client"));
  const [connecting, setConnecting] = useState(false);
  const [restoring, setRestoring] = useState(() => localStorage.getItem(SESSION_KEY) === "1");
  const [error, setError] = useState<string | null>(null);

  const setRole = useCallback((next: Role) => {
    localStorage.setItem(ROLE_KEY, next);
    setRoleState(next);
  }, []);

  const attach = useCallback(async (source: InjectedProvider, accounts: string[]) => {
    const first = accounts[0];
    if (!first) return false;
    const chain = await source.request({ method: "eth_chainId" });
    setProvider(source);
    setChainId(Number(chain));
    setAddress(getAddress(first));
    localStorage.setItem(SESSION_KEY, "1");
    return true;
  }, []);

  const disconnect = useCallback(() => {
    localStorage.removeItem(SESSION_KEY);
    setProvider(null);
    setAddress(null);
    setChainId(null);
    setBalance(null);
  }, []);

  /** Also withdraws the site's approval, so the next sign-in starts from a clean choice. */
  const signOut = useCallback(() => {
    provider?.request({ method: "wallet_revokePermissions", params: [{ eth_accounts: {} }] }).catch(() => {});
    disconnect();
  }, [provider, disconnect]);

  const requestNetwork = useCallback(async (source: InjectedProvider) => {
    const hexId = `0x${network.chainId.toString(16)}`;
    try {
      await source.request({ method: "wallet_switchEthereumChain", params: [{ chainId: hexId }] });
    } catch (e) {
      const code = (e as { code?: number; data?: { originalError?: { code?: number } } });
      if (code.code !== 4902 && code.data?.originalError?.code !== 4902) throw e;
      await source.request({
        method: "wallet_addEthereumChain",
        params: [{
          chainId: hexId,
          chainName: network.name,
          rpcUrls: [network.rpcUrl],
          nativeCurrency: network.currency,
          ...(network.explorerUrl ? { blockExplorerUrls: [network.explorerUrl] } : {}),
        }],
      });
    }
    setChainId(Number(await source.request({ method: "eth_chainId" })));
  }, []);

  const connect = useCallback(async (nextRole?: Role) => {
    setError(null);
    const source = findProvider();
    if (!source) {
      setError("No wallet found. Install MetaMask, then reload this page.");
      return false;
    }
    setConnecting(true);
    try {
      const ok = await attach(source, await askForAccounts(source));
      if (!ok) return false;
      if (nextRole) setRole(nextRole);
      // Declining the network switch still leaves a usable, read-only session.
      if (Number(await source.request({ method: "eth_chainId" })) !== network.chainId) {
        await requestNetwork(source).catch((e) => setError(errorMessage(e)));
      }
      return true;
    } catch (e) {
      setError(errorMessage(e));
      return false;
    } finally {
      setConnecting(false);
    }
  }, [attach, requestNetwork, setRole]);

  const switchNetwork = useCallback(async () => {
    if (!provider) return;
    setError(null);
    await requestNetwork(provider).catch((e) => setError(errorMessage(e)));
  }, [provider, requestNetwork]);

  const switchAccount = useCallback(async () => {
    if (!provider) return;
    setError(null);
    try {
      await attach(provider, await askForAccounts(provider));
    } catch (e) {
      setError(errorMessage(e));
    }
  }, [provider, attach]);

  // Restore silently: eth_accounts never opens a wallet prompt.
  useEffect(() => {
    if (localStorage.getItem(SESSION_KEY) !== "1") return;
    const source = findProvider();
    (async () => {
      if (source) await attach(source, await source.request({ method: "eth_accounts" }));
    })().catch(() => {}).finally(() => setRestoring(false));
  }, [attach]);

  useEffect(() => {
    if (!provider?.on) return;
    const onAccounts = (accounts: string[]) => {
      if (accounts[0]) {
        setBalance(null);
        setAddress(getAddress(accounts[0]));
      } else disconnect();
    };
    const onChain = (id: string) => setChainId(Number(id));
    provider.on("accountsChanged", onAccounts as never);
    provider.on("chainChanged", onChain as never);
    return () => {
      provider.removeListener?.("accountsChanged", onAccounts as never);
      provider.removeListener?.("chainChanged", onChain as never);
    };
  }, [provider, disconnect]);

  const refreshBalance = useCallback(async () => {
    if (!address) return;
    try {
      setBalance(await readProvider.getBalance(address));
    } catch {
      setBalance(null); // Shown as unavailable rather than stale.
    }
  }, [address]);

  useEffect(() => {
    void refreshBalance();
    const timer = setInterval(refreshBalance, 15_000);
    return () => clearInterval(timer);
  }, [refreshBalance]);

  const getSigner = useCallback(async () => {
    if (!provider || !address) throw new Error("Connect a wallet first.");
    const browser = new BrowserProvider(provider, "any");
    const { chainId: current } = await browser.getNetwork();
    if (Number(current) !== network.chainId) throw new Error(`Switch your wallet to ${network.name} first.`);
    const signer = await browser.getSigner(address);
    // Wallets can offer a limit at the current base fee, which the network rejects as soon as
    // the fee rises. Suggest about twice the base fee; only the actual fee is charged.
    const sendTransaction = signer.sendTransaction.bind(signer);
    signer.sendTransaction = async (tx) => {
      const { maxFeePerGas, maxPriorityFeePerGas } = await readProvider.getFeeData();
      return sendTransaction(maxFeePerGas === null ? tx : { maxFeePerGas, maxPriorityFeePerGas, ...tx });
    };
    return signer;
  }, [provider, address]);

  const value = useMemo<WalletState>(() => ({
    address, chainId, balance, role, connecting, restoring, error,
    hasWallet: !!findProvider(),
    wrongNetwork: address !== null && chainId !== network.chainId,
    connect, disconnect: signOut, switchAccount, switchNetwork, setRole, refreshBalance, getSigner,
    clearError: () => setError(null),
  }), [address, chainId, balance, role, connecting, restoring, error, connect, signOut, switchAccount, switchNetwork, setRole, refreshBalance, getSigner]);

  return <WalletContext.Provider value={value}>{children}</WalletContext.Provider>;
}

export function useWallet(): WalletState {
  const value = useContext(WalletContext);
  if (!value) throw new Error("useWallet must be used inside WalletProvider");
  return value;
}
