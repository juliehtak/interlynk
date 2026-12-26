const { ethers } = require("hardhat");
const { time } = require("@nomicfoundation/hardhat-network-helpers");
const { expect } = require("chai");

const xdai = ethers.parseEther;
const FEE = xdai("0.01");
const DAY = 86400;
const HASH = ethers.id("deliverable");
const METADATA = JSON.stringify({ title: "Test agreement" });
const NO_KLEROS = [ethers.ZeroAddress, ethers.ZeroAddress, ""];
const Status = { None: 0n, Proposed: 1n, Accepted: 2n, Active: 3n, Completed: 4n, Cancelled: 5n };
const State = {
  Pending: 0n, Funded: 1n, Submitted: 2n, RevisionRequested: 3n,
  Disputed: 4n, Paid: 5n, Refunded: 6n, Split: 7n,
};

async function deploy() {
  const [owner, payer, recipient, stranger] = await ethers.getSigners();
  const arbitrator = await ethers.deployContract("TestArbitrator", [FEE, owner.address]);
  const escrow = await ethers.deployContract("InterlynkEscrow", [arbitrator.target, "0x", "", NO_KLEROS]);
  return { owner, payer, recipient, stranger, arbitrator, escrow };
}

async function terms(ctx, overrides = {}) {
  const now = await time.latest();
  return {
    payer: ctx.payer.address,
    recipient: ctx.recipient.address,
    payerType: 0,
    recipientType: 1,
    maxRevisions: 1,
    revisionWindow: 2 * DAY,
    refusalRecipientBps: 5000,
    metadata: METADATA,
    milestones: [
      { amount: xdai("1"), deliveryDeadline: now + 10 * DAY, reviewPeriod: 3 * DAY },
      { amount: xdai("2"), deliveryDeadline: now + 20 * DAY, reviewPeriod: 3 * DAY },
    ],
    ...overrides,
  };
}

async function created(overrides) {
  const ctx = await deploy();
  ctx.terms = await terms(ctx, overrides);
  await ctx.escrow.connect(ctx.payer).createAgreement(ctx.terms);
  ctx.hash = (await ctx.escrow.getAgreement(1)).termsHash;
  return ctx;
}
async function accepted(overrides) {
  const ctx = await created(overrides);
  await ctx.escrow.connect(ctx.recipient).acceptAgreement(1, ctx.hash);
  return ctx;
}
async function funded(overrides) {
  const ctx = await accepted(overrides);
  const { totalAmount } = await ctx.escrow.getAgreement(1);
  await ctx.escrow.connect(ctx.payer).fundAgreement(1, { value: totalAmount });
  return ctx;
}
const submit = (ctx, index = 0) =>
  ctx.escrow.connect(ctx.recipient).submitMilestone(1, index, "https://example.com/work", HASH, "done");
async function submitted(overrides) {
  const ctx = await funded(overrides);
  await submit(ctx);
  return ctx;
}
async function disputed(overrides) {
  const ctx = await submitted(overrides);
  await ctx.escrow.connect(ctx.payer).raiseDispute(1, 0, 4, "Criteria not met", METADATA, { value: FEE });
  return ctx;
}

/** The contract must always hold exactly what it owes. */
async function expectSolvent(escrow) {
  const held = await ethers.provider.getBalance(escrow.target);
  expect(held).to.equal((await escrow.totalLocked()) + (await escrow.totalWithdrawable()));
}

module.exports = {
  xdai, FEE, DAY, HASH, METADATA, NO_KLEROS, Status, State,
  deploy, terms, created, accepted, funded, submit, submitted, disputed, expectSolvent,
};
