import deployments from "./deployments.json";

export interface Network {
  chainId: number;
  name: string;
  rpcUrl: string;
  explorerUrl: string | null;
  currency: { name: string; symbol: string; decimals: number };
  /** False means the app must refuse to send any transaction on this network. */
  transactionsEnabled: boolean;
  /** Set where an escrow can use a real Kleros court. */
  kleros?: KlerosCourt;
}

export interface KlerosCourt {
  /** KlerosCore. An escrow uses Kleros only if this is its arbitrator. */
  core: string;
  courtName: string;
  /** Page of a case in the Kleros court app. */
  caseUrl(disputeID: bigint): string;
}

export interface Deployment {
  escrow: string;
  arbitrator: string;
  deployBlock: number;
}

const xDAI = { name: "xDAI", symbol: "xDAI", decimals: 18 };

/** Default network for the app, the SDK examples and the agent command line. */
export const DEFAULT_CHAIN_ID = 421614;

export const NETWORKS: Record<number, Network> = {
  421614: {
    chainId: 421614,
    name: "Arbitrum Sepolia",
    rpcUrl: "https://sepolia-rollup.arbitrum.io/rpc",
    explorerUrl: "https://sepolia.arbiscan.io",
    currency: { name: "Test Ether", symbol: "ETH", decimals: 18 },
    transactionsEnabled: true,
    kleros: {
      core: "0xE8442307d36e9bf6aB27F1A009F95CE8E11C3479",
      courtName: "Agentic Commerce Court",
      caseUrl: (id) => `https://v2-testnet.kleros.builders/#/cases/${id}/overview`,
    },
  },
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
