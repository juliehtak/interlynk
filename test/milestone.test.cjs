const { expect } = require("chai");
const { ethers } = require("hardhat");
const { loadFixture, time } = require("@nomicfoundation/hardhat-network-helpers");
const f = require("./helpers/fixture.cjs");
const { Status, State, DAY, HASH, xdai } = f;

const fundedFx = () => f.funded();
const submittedFx = () => f.submitted();

describe("Milestones, settlement and withdrawal", () => {
  it("pays both milestones and completes the agreement", async () => {
    const ctx = await loadFixture(submittedFx);
    const { escrow, payer, recipient } = ctx;
    await expect(escrow.connect(payer).approveMilestone(1, 0))
      .to.emit(escrow, "MilestoneApproved").withArgs(1, 0, payer.address)
      .and.to.emit(escrow, "MilestonePaid").withArgs(1, 0, recipient.address, xdai("1"));
    await f.expectSolvent(escrow);
    await expect(escrow.connect(recipient).withdraw())
      .to.changeEtherBalances([escrow, recipient], [-xdai("1"), xdai("1")]);
    await f.submit(ctx, 1);
    await expect(escrow.connect(payer).approveMilestone(1, 1)).to.emit(escrow, "AgreementCompleted").withArgs(1);
    await escrow.connect(recipient).withdraw();
    const a = await escrow.getAgreement(1);
    expect([a.status, a.paidAmount, a.refundedAmount]).to.deep.equal([Status.Completed, xdai("3"), 0n]);
    expect(await ethers.provider.getBalance(escrow.target)).to.equal(0n);
    await f.expectSolvent(escrow);
  });

  it("enforces roles on every milestone action", async () => {
    const { escrow, payer, recipient, stranger } = await loadFixture(submittedFx);
    for (const who of [payer, stranger]) {
      await expect(escrow.connect(who).submitMilestone(1, 1, "u", HASH, "")).to.be.revertedWithCustomError(escrow, "NotRecipient");
      await expect(escrow.connect(who).claimAfterReviewDeadline(1, 0)).to.be.revertedWithCustomError(escrow, "NotRecipient");
    }
    for (const who of [recipient, stranger]) {
      await expect(escrow.connect(who).approveMilestone(1, 0)).to.be.revertedWithCustomError(escrow, "NotPayer");
      await expect(escrow.connect(who).requestRevision(1, 0, "x")).to.be.revertedWithCustomError(escrow, "NotPayer");
      await expect(escrow.connect(who).refundExpiredMilestone(1, 1)).to.be.revertedWithCustomError(escrow, "NotPayer");
    }
    for (const who of [payer, recipient, stranger]) {
      await expect(escrow.connect(who).withdraw()).to.be.revertedWithCustomError(escrow, "NothingToWithdraw");
    }
  });

  it("rejects invalid state transitions", async () => {
    const pending = await f.accepted();
    await expect(f.submit(pending)).to.be.revertedWithCustomError(pending.escrow, "WrongMilestoneState").withArgs(State.Pending);

    const ctx = await loadFixture(submittedFx);
    const { escrow, payer, recipient } = ctx;
    await expect(f.submit(ctx)).to.be.revertedWithCustomError(escrow, "WrongMilestoneState").withArgs(State.Submitted);
    await expect(escrow.connect(payer).approveMilestone(1, 1))
      .to.be.revertedWithCustomError(escrow, "WrongMilestoneState").withArgs(State.Funded);
    await expect(escrow.connect(payer).requestRevision(1, 1, "x")).to.be.revertedWithCustomError(escrow, "WrongMilestoneState");
    await expect(escrow.connect(payer).refundExpiredMilestone(1, 0)).to.be.revertedWithCustomError(escrow, "WrongMilestoneState");
    await expect(escrow.connect(recipient).submitMilestone(1, 1, "", HASH, "")).to.be.revertedWithCustomError(escrow, "InvalidReference");
  });

  it("prevents double settlement and double withdrawal", async () => {
    const { escrow, payer, recipient } = await loadFixture(submittedFx);
    await escrow.connect(payer).approveMilestone(1, 0);
    await expect(escrow.connect(payer).approveMilestone(1, 0))
      .to.be.revertedWithCustomError(escrow, "WrongMilestoneState").withArgs(State.Paid);
    await time.increase(30 * DAY);
    await expect(escrow.connect(recipient).claimAfterReviewDeadline(1, 0)).to.be.revertedWithCustomError(escrow, "WrongMilestoneState");
    await expect(escrow.connect(payer).refundExpiredMilestone(1, 0)).to.be.revertedWithCustomError(escrow, "WrongMilestoneState");
    await escrow.connect(recipient).withdraw();
    await expect(escrow.connect(recipient).withdraw()).to.be.revertedWithCustomError(escrow, "NothingToWithdraw");
    expect(await escrow.totalLocked()).to.equal(xdai("2"));
    await f.expectSolvent(escrow);
  });

  it("limits revisions and guarantees a response window", async () => {
    const ctx = await loadFixture(fundedFx);
    const { escrow, payer } = ctx;
    await time.increase(10 * DAY - 3600);
    await f.submit(ctx);
    await escrow.connect(payer).requestRevision(1, 0, "Fix the header");
    const m = await escrow.getMilestone(1, 0);
    expect(m.state).to.equal(State.RevisionRequested);
    expect(m.deliveryDeadline).to.equal(BigInt((await time.latest()) + 2 * DAY));
    await f.submit(ctx);
    await expect(escrow.connect(payer).requestRevision(1, 0, "again")).to.be.revertedWithCustomError(escrow, "NoRevisionsLeft");
    await escrow.connect(payer).approveMilestone(1, 0);
  });

  it("never shortens a deadline on revision", async () => {
    const { escrow, payer } = await loadFixture(submittedFx);
    const before = (await escrow.getMilestone(1, 0)).deliveryDeadline;
    await escrow.connect(payer).requestRevision(1, 0, "x");
    expect((await escrow.getMilestone(1, 0)).deliveryDeadline).to.equal(before);
  });

  it("lets the recipient claim only after the review deadline", async () => {
    const { escrow, payer, recipient } = await loadFixture(submittedFx);
    await expect(escrow.connect(recipient).claimAfterReviewDeadline(1, 0)).to.be.revertedWithCustomError(escrow, "DeadlineNotReached");
    const { reviewDeadline } = await escrow.getMilestone(1, 0);
    await time.increaseTo(reviewDeadline + 1n);
    await expect(escrow.connect(payer).requestRevision(1, 0, "late")).to.be.revertedWithCustomError(escrow, "DeadlinePassed");
    await expect(escrow.connect(recipient).claimAfterReviewDeadline(1, 0)).to.emit(escrow, "MilestoneClaimed");
    expect(await escrow.withdrawable(recipient.address)).to.equal(xdai("1"));
  });

  it("refunds the payer only after a missed delivery deadline", async () => {
    const ctx = await loadFixture(fundedFx);
    const { escrow, payer } = ctx;
    await expect(escrow.connect(payer).refundExpiredMilestone(1, 0)).to.be.revertedWithCustomError(escrow, "DeadlineNotReached");
    const { deliveryDeadline } = await escrow.getMilestone(1, 0);
    await time.increaseTo(deliveryDeadline + 1n);
    await expect(f.submit(ctx)).to.be.revertedWithCustomError(escrow, "DeadlinePassed");
    await expect(escrow.connect(payer).refundExpiredMilestone(1, 0))
      .to.emit(escrow, "MilestoneRefunded").withArgs(1, 0, payer.address, xdai("1"));
    await expect(escrow.connect(payer).refundExpiredMilestone(1, 0)).to.be.revertedWithCustomError(escrow, "WrongMilestoneState");
    await expect(escrow.connect(payer).withdraw()).to.changeEtherBalance(payer, xdai("1"));
    await f.expectSolvent(escrow);
  });

  it("blocks reentrant withdrawal", async () => {
    const ctx = await f.deploy();
    const { escrow, payer } = ctx;
    const attacker = await ethers.deployContract("ReentrantRecipient", [escrow.target]);
    const input = await f.terms(ctx, { recipient: attacker.target });
    await escrow.connect(payer).createAgreement(input);
    await attacker.accept(1, (await escrow.getAgreement(1)).termsHash);
    await escrow.connect(payer).fundAgreement(1, { value: xdai("3") });
    await attacker.submit(1, 0);
    await escrow.connect(payer).approveMilestone(1, 0);
    await attacker.attack();
    expect(await attacker.reentryBlocked()).to.equal(true);
    expect(await ethers.provider.getBalance(attacker.target)).to.equal(xdai("1"));
    await f.expectSolvent(escrow);
  });
});
