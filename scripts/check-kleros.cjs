// Checks the escrow against Kleros's real testnet contracts without deploying anything.
// It copies Arbitrum Sepolia into memory, so every transaction here disappears on exit.
//   npm run check:kleros
const assert = require("node:assert/strict");
const { ethers, network, artifacts } = require("hardhat");
const kleros = require("./kleros.cjs");

const RPC = process.env.ARBITRUM_SEPOLIA_RPC_URL || "https://sepolia-rollup.arbitrum.io/rpc";
const DAY = 86400;

async function main() {
  if (network.name !== "hardhat") throw new Error("Run this on the in-memory network only.");
  await network.provider.request({ method: "hardhat_reset", params: [{ forking: { jsonRpcUrl: RPC } }] });
  // Arbitrum's system contract is native code that a local copy cannot run.
  const arbSys = await artifacts.readArtifact("MockArbSys");
  await network.provider.send("hardhat_setCode", ["0x0000000000000000000000000000000000000064", arbSys.deployedBytecode]);

  const [payer, recipient] = await ethers.getSigners();
  const escrow = await ethers.deployContract("InterlynkEscrow", [
    kleros.CORE, kleros.EXTRA_DATA, "", [kleros.TEMPLATE_REGISTRY, kleros.EVIDENCE_MODULE, kleros.TEMPLATE],
  ]);
  console.log(`Template ${await escrow.disputeTemplateId()} registered; deployment gas ${(await escrow.deploymentTransaction().wait()).gasUsed}`);

  const now = (await ethers.provider.getBlock("latest")).timestamp;
  const metadata = JSON.stringify({ title: 'Quote " and\nnew line' });
  const amount = ethers.parseEther("0.001");
  await (await escrow.createAgreement({
    payer: payer.address, recipient: recipient.address, payerType: 0, recipientType: 1, maxRevisions: 1,
    revisionWindow: DAY, refusalRecipientBps: 5000, metadata,
    milestones: [{ amount, deliveryDeadline: now + 5 * DAY, reviewPeriod: DAY }],
  })).wait();
  await (await escrow.connect(recipient).acceptAgreement(1, (await escrow.getAgreement(1)).termsHash)).wait();
  await (await escrow.fundAgreement(1, { value: amount })).wait();
  await (await escrow.connect(recipient).submitMilestone(1, 0, "https://example.com/work", ethers.ZeroHash, "")).wait();

  const fee = await escrow.arbitrationCost();
  const receipt = await (await escrow.raiseDispute(1, 0, 4, "The work is incomplete.", metadata, { value: fee })).wait();
  const { disputeID } = await escrow.getMilestone(1, 0);
  const core = await ethers.getContractAt([
    "function disputes(uint256) view returns (uint96 courtID, address arbitrated, uint8 period, bool ruled, uint256 lastPeriodChange)",
  ], kleros.CORE);
  const dispute = await core.disputes(disputeID);
  assert.equal(dispute.arbitrated, escrow.target);
  assert.equal(dispute.courtID, BigInt(kleros.COURT_ID));
  const evidenceTopic = ethers.id("Evidence(uint256,address,string)");
  const items = receipt.logs
    .filter((l) => l.address === kleros.EVIDENCE_MODULE && l.topics[0] === evidenceTopic)
    .map((l) => JSON.parse(ethers.AbiCoder.defaultAbiCoder().decode(["string"], l.data)[0]));
  assert.deepEqual(items.map((i) => i.name), ["Agreement terms", "Dispute statement"]);
  assert.ok(items[0].description.endsWith(metadata));
  console.log(`Case ${disputeID} accepted by the real Kleros code, court ${dispute.courtID}; fee ${ethers.formatEther(fee)} ETH, gas ${receipt.gasUsed}`);

  // Simulated: only the real court can produce a real ruling.
  await network.provider.send("hardhat_impersonateAccount", [kleros.CORE]);
  await network.provider.send("hardhat_setBalance", [kleros.CORE, "0xde0b6b3a7640000"]);
  await (await escrow.connect(await ethers.getSigner(kleros.CORE)).rule(disputeID, 2)).wait();
  assert.equal(await escrow.withdrawable(recipient.address), amount);
  await (await escrow.connect(recipient).withdraw()).wait();
  assert.equal(await ethers.provider.getBalance(escrow.target), 0n);
  console.log("Simulated ruling settled and paid out. Nothing was deployed or sent to a public network.");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
