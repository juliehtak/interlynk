import deployments from "./deployments.json";

export interface Network {
  chainId: number;
  name: string;
  rpcUrl: string;
  explorerUrl: string | null;
  currency: { name: string; symbol: string; decimals: number };
  /** False means the app must refuse to send any transaction on this network. */
  transactionsEnabled: boolean;
}

export interface Deployment {
  escrow: string;
  arbitrator: string;
  deployBlock: number;
}

const xDAI = { name: "xDAI", symbol: "xDAI", decimals: 18 };

export const NETWORKS: Record<number, Network> = {
  10200: {
    chainId: 10200,
    name: "Gnosis Chiado",
    rpcUrl: "https://rpc.chiadochain.net",
    explorerUrl: "https://gnosis-chiado.blockscout.com",
    currency: xDAI,
    transactionsEnabled: true,
  },
  // Production target. Financial operations stay disabled in this prototype.
  100: {
    chainId: 100,
    name: "Gnosis",
    rpcUrl: "https://rpc.gnosischain.com",
    explorerUrl: "https://gnosis.blockscout.com",
    currency: xDAI,
    transactionsEnabled: false,
  },
  31337: {
    chainId: 31337,
    name: "Local Hardhat",
    rpcUrl: "http://127.0.0.1:8545",
    explorerUrl: null,
    currency: xDAI,
    transactionsEnabled: true,
  },
};

export function getDeployment(chainId: number): Deployment | null {
  return (deployments as Record<string, Deployment | undefined>)[String(chainId)] ?? null;
}
