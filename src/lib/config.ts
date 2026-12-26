import { JsonRpcProvider } from "ethers";
import { DEFAULT_CHAIN_ID, InterlynkClient, NETWORKS, getDeployment } from "../../sdk";

const requested = Number(import.meta.env.VITE_CHAIN_ID ?? DEFAULT_CHAIN_ID);
// Mainnet stays unreachable even if someone sets VITE_CHAIN_ID=100.
const chainId = NETWORKS[requested]?.transactionsEnabled ? requested : DEFAULT_CHAIN_ID;

export const network = NETWORKS[chainId]!;
export const deployment = getDeployment(chainId);
export const readProvider = new JsonRpcProvider(import.meta.env.VITE_RPC_URL || network.rpcUrl, chainId, {
  staticNetwork: true,
  cacheTimeout: -1, // Never serve a cached read right after a confirmed transaction.
});
/** Read-only client. Null until the contract is deployed on the active network. */
export const reader = deployment ? new InterlynkClient(deployment, readProvider) : null;

/** First accounts of every Hardhat chain. Their private keys are public. */
const PUBLIC_TEST_ACCOUNTS = [
  "0xf39fd6e51aad88f6f4ce6ab8827279cfffb92266",
  "0x70997970c51812dc3a010c7d01b50e0d17dc79c8",
  "0x3c44cdddb6a900fa2b585dd299e03d12fa4293bc",
];
export const isUnsafeAccount = (address: string | null) =>
  chainId !== 31337 && !!address && PUBLIC_TEST_ACCOUNTS.includes(address.toLowerCase());

export const txUrl = (hash: string) => (network.explorerUrl ? `${network.explorerUrl}/tx/${hash}` : null);
export const addressUrl = (address: string) =>
  network.explorerUrl ? `${network.explorerUrl}/address/${address}` : null;
