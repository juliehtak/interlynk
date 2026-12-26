import { JsonRpcProvider } from "ethers";
import { InterlynkClient, NETWORKS, getDeployment } from "../../sdk";

const requested = Number(import.meta.env.VITE_CHAIN_ID ?? 10200);
// Mainnet stays unreachable even if someone sets VITE_CHAIN_ID=100.
const chainId = NETWORKS[requested]?.transactionsEnabled ? requested : 10200;

export const network = NETWORKS[chainId]!;
export const deployment = getDeployment(chainId);
export const readProvider = new JsonRpcProvider(import.meta.env.VITE_RPC_URL || network.rpcUrl, chainId, {
  staticNetwork: true,
  cacheTimeout: -1, // Never serve a cached read right after a confirmed transaction.
});
/** Read-only client. Null until the contract is deployed on the active network. */
export const reader = deployment ? new InterlynkClient(deployment, readProvider) : null;

export const txUrl = (hash: string) => (network.explorerUrl ? `${network.explorerUrl}/tx/${hash}` : null);
export const addressUrl = (address: string) =>
  network.explorerUrl ? `${network.explorerUrl}/address/${address}` : null;
