/**
 * Runs the complete two-milestone workflow with real transactions and checks each result.
 *
 *   Local:  npm run chain | npm run deploy:local | npm run e2e:local
 *   Chiado (test arbitrator only): set CHAIN_ID=10200 plus PAYER_PRIVATE_KEY, RECIPIENT_PRIVATE_KEY and
 *           ARBITRATOR_PRIVATE_KEY (the test arbitrator's owner) in .env
 */
import "dotenv/config";
import assert from "node:assert/strict";
import { Contract, JsonRpcProvider, NonceManager, Wallet, formatEther, id as hashText, parseEther, type Signer } from "ethers";
import {
  AgreementStatus, InterlynkClient, METADATA_SCHEMA, MilestoneState, NETWORKS, ParticipantType,
  agreementIdFromReceipt, arbitratorAbi, getDeployment,
} from "../index";

const chainId = Number(process.env.CHAIN_ID ?? 31337);
const network = NETWORKS[chainId];
const deployment = getDeployment(chainId);
if (!network?.transactionsEnabled) throw new Error(`Chain ${chainId} is not enabled.`);
if (network.kleros) throw new Error("Only Kleros jurors can rule here. Use a local chain, or `npm run check:kleros`.");
if (!deployment) throw new Error(`No deployment for chain ${chainId}. Deploy first.`);

const provider = new JsonRpcProvider(network.rpcUrl, chainId, { staticNetwork: true, cacheTimeout: -1 });

async function signer(envName: string, localIndex: number): Promise<Signer> {
  const key = process.env[envName];
  if (chainId === 31337) return new NonceManager(await provider.getSigner(localIndex));
  if (!key) throw new Error(`${envName} is required on ${network!.name}.`);
  return new NonceManager(new Wallet(key, provider));
}

const [arbiter, payer, recipient] = await Promise.all([
  signer("ARBITRATOR_PRIVATE_KEY", 0),
  signer("PAYER_PRIVATE_KEY", 1),
  signer("RECIPIENT_PRIVATE_KEY", 2),
]);
const payerAddress = await payer.getAddress();
const recipientAddress = await recipient.getAddress();
const client = new InterlynkClient(deployment, provider, payer);
const freelancer = new InterlynkClient(deployment, provider, recipient);
const amount = parseEther(process.env.MILESTONE_AMOUNT ?? "0.001");

let step = 0;
async function send(label: string, pending: Promise<{ hash: string; wait(): Promise<any> }>) {
  const tx = await pending;
  const receipt = await tx.wait();
  assert.equal(receipt?.status, 1, `${label} failed`);
  const link = network!.explorerUrl ? `${network!.explorerUrl}/tx/${tx.hash}` : tx.hash;
  console.log(`${String(++step).padStart(2)}. ${label}\n    ${link}`);
  return receipt!;
}

const now = (await provider.getBlock("latest"))!.timestamp;
const day = 86_400;
const created = await send("Payer creates a two-milestone agreement", client.createAgreement({
  payer: payerAddress,
  recipient: recipientAddress,
  payerType: ParticipantType.Human,
  recipientType: ParticipantType.AIAgent,
  maxRevisions: 1,
  revisionWindow: 2 * day,
  refusalRecipientBps: 5000,
  metadata: {
    schema: METADATA_SCHEMA,
    title: "Dataset cleanup and report",
    description: "End-to-end verification agreement created by sdk/examples/full-workflow.ts.",
    scope: "Clean the supplied dataset and write a summary report.",
    deliverables: "A cleaned CSV and a PDF report.",
    acceptanceCriteria: "No duplicate rows; the report covers every column.",
    deliveryDeadline: now + 14 * day,
    revisionConditions: "One revision per milestone, limited to the original scope.",
    disputeConditions: "Judge against the acceptance criteria above.",
    milestones: [
      { title: "Cleaned dataset", description: "Deduplicated CSV.", acceptanceCriteria: "No duplicate rows." },
      { title: "Summary report", description: "PDF report.", acceptanceCriteria: "Covers every column." },
    ],
  },
  milestones: [
    { amount, deliveryDeadline: now + 7 * day, reviewPeriod: 3 * day },
    { amount, deliveryDeadline: now + 14 * day, reviewPeriod: 3 * day },
  ],
}));
const id = agreementIdFromReceipt(created);
console.log(`    Agreement #${id}`);

const proposed = await freelancer.getAgreement(id);
assert.equal(proposed.metadata?.title, "Dataset cleanup and report");
await send("Recipient accepts the exact terms", freelancer.acceptAgreement(id, proposed.termsHash));

await assert.rejects(client.fundAgreement(id, amount), /above the/, "spending limit must be enforced");
await send("Payer funds the escrow", client.fundAgreement(id, amount * 2n));
assert.equal((await client.getAgreement(id)).lockedAmount, amount * 2n);

await send("Recipient submits milestone 1", freelancer.submitMilestone(id, 0, "https://example.com/dataset.csv", hashText("dataset")));
await send("Payer approves milestone 1", client.approveMilestone(id, 0));
const credit = await client.withdrawable(recipientAddress);
assert.ok(credit >= amount);
const withdrawal = await send(`Recipient withdraws ${formatEther(credit)} ${network.currency.symbol}`, freelancer.withdraw());
const [before, after] = await Promise.all([withdrawal.blockNumber - 1, withdrawal.blockNumber].map((n) => provider.getBalance(deployment.escrow, n)));
assert.equal(before! - after!, credit);

await send("Recipient submits milestone 2", freelancer.submitMilestone(id, 1, "https://example.com/report.pdf", hashText("report")));
const fee = await client.arbitrationCost();
await send("Payer raises a dispute", client.raiseDispute(id, 1, 4, "The report omits two columns.", fee));

const frozen = await client.getAgreement(id);
assert.equal(frozen.milestones[1]!.state, MilestoneState.Disputed);
assert.equal(frozen.lockedAmount, amount);
await assert.rejects(client.contract.approveMilestone.staticCall(id, 1, { from: payerAddress }));
await assert.rejects(client.contract.claimAfterReviewDeadline.staticCall(id, 1, { from: recipientAddress }));
console.log("    Verified: disputed funds are frozen");

await send("Payer submits evidence", client.submitEvidence(id, 1, "https://example.com/payer-evidence.json"));
await send("Recipient submits evidence", freelancer.submitEvidence(id, 1, "https://example.com/recipient-evidence.json"));

const disputeID = frozen.milestones[1]!.disputeID!;
await assert.rejects(client.contract.rule.staticCall(disputeID, 1, { from: payerAddress }));
const arbitrator = new Contract(deployment.arbitrator, arbitratorAbi, arbiter);
await send("TEST arbitrator rules for the payer (not a Kleros decision)", arbitrator.giveRuling(disputeID, 1));

const final = await client.getAgreement(id);
assert.equal(final.status, AgreementStatus.Completed);
assert.equal(final.milestones[1]!.state, MilestoneState.Refunded);
assert.equal(final.paidAmount, amount);
assert.equal(final.refundedAmount, amount);
assert.equal(final.lockedAmount, 0n);
await send("Payer withdraws the refund", client.withdraw());

const history = await client.getHistory((e) => e.agreementId === id);
console.log(`\nAll checks passed. Agreement #${id} completed with ${history.length} recorded events.`);
provider.destroy();
