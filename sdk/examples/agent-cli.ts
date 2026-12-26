/**
 * Minimal command line an AI agent (or its operator) can use as payer or recipient.
 *
 *   npm run agent -- read 1
 *   npm run agent -- create sdk/examples/agreement.example.json
 *   npm run agent -- accept 1 <termsHash>
 *   npm run agent -- fund 1
 *   npm run agent -- submit 1 0 https://example.com/work.zip [contentHash]
 *   npm run agent -- approve 1 0
 *   npm run agent -- dispute 1 0 4 "Criteria not met"
 *   npm run agent -- withdraw
 *
 * Writes need AGENT_PRIVATE_KEY. Payments also need MAX_SPEND, a hard per-transaction cap.
 */
import "dotenv/config";
import { readFileSync } from "node:fs";
import { JsonRpcProvider, Wallet, parseEther } from "ethers";
import {
  AGREEMENT_STATUS_LABELS, DEFAULT_CHAIN_ID, InterlynkClient, METADATA_SCHEMA, MILESTONE_STATE_LABELS, NETWORKS, agreementIdFromReceipt, getDeployment,
} from "../index";

const chainId = Number(process.env.CHAIN_ID ?? DEFAULT_CHAIN_ID);
const network = NETWORKS[chainId];
const deployment = getDeployment(chainId);
if (!network || !deployment) throw new Error(`Interlynk is not deployed on chain ${chainId} yet.`);

const provider = new JsonRpcProvider(network.rpcUrl, chainId, { staticNetwork: true, cacheTimeout: -1 });
const key = process.env.AGENT_PRIVATE_KEY;
const client = new InterlynkClient(deployment, provider, key ? new Wallet(key, provider) : null);

function spendLimit(): bigint {
  const limit = process.env.MAX_SPEND;
  if (!limit) throw new Error("Set MAX_SPEND to authorise payments.");
  return parseEther(limit);
}
function need(value: string | undefined, name: string): string {
  if (!value) throw new Error(`Missing argument: ${name}`);
  return value;
}

/** JSON uses decimal amounts in the native currency and relative days so examples never go stale. */
function loadInput(path: string) {
  const file = JSON.parse(readFileSync(path, "utf8"));
  const now = Math.floor(Date.now() / 1000);
  const deadline = (days: number) => now + Math.round(days * 86_400);
  return {
    ...file,
    revisionWindow: file.revisionWindowDays * 86_400,
    metadata: { schema: METADATA_SCHEMA, ...file.metadata, deliveryDeadline: deadline(file.metadata.deliveryInDays) },
    milestones: file.milestones.map((m: { amount: string; deliveryInDays: number; reviewDays: number }) => ({
      amount: parseEther(m.amount),
      deliveryDeadline: deadline(m.deliveryInDays),
      reviewPeriod: m.reviewDays * 86_400,
    })),
  };
}

const [command, a, b, c, d] = process.argv.slice(2);
const id = () => BigInt(need(a, "agreement id"));
const index = () => Number(need(b, "milestone index"));

async function run() {
  switch (command) {
    case "read": {
      const agreement = await client.getAgreement(id());
      const view = {
        ...agreement,
        rawMetadata: undefined,
        status: AGREEMENT_STATUS_LABELS[agreement.status],
        milestones: agreement.milestones.map((m) => ({ ...m, state: MILESTONE_STATE_LABELS[m.state] })),
      };
      console.log(JSON.stringify(view, (_, v) => (typeof v === "bigint" ? v.toString() : v), 2));
      return null;
    }
    case "create": return client.createAgreement(loadInput(need(a, "path to agreement JSON")));
    case "accept": return client.acceptAgreement(id(), need(b, "terms hash you reviewed"));
    case "fund": return client.fundAgreement(id(), spendLimit());
    case "submit": return client.submitMilestone(id(), index(), need(c, "deliverable URL"), d);
    case "approve": return client.approveMilestone(id(), index());
    case "dispute": return client.raiseDispute(id(), index(), Number(need(c, "reason 0-6")), need(d, "statement"), spendLimit());
    case "withdraw": return client.withdraw();
    default: throw new Error("Commands: read, create, accept, fund, submit, approve, dispute, withdraw");
  }
}

try {
  const tx = await run();
  if (tx) {
    console.log(`Sent ${tx.hash}`);
    const receipt = await tx.wait();
    console.log(`Confirmed in block ${receipt!.blockNumber}`);
    if (command === "create") console.log(`Agreement #${agreementIdFromReceipt(receipt!)}`);
  }
} catch (error) {
  console.error((error as Error).message);
  process.exitCode = 1;
} finally {
  provider.destroy();
}
