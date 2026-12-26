const { expect } = require("chai");
const { ethers } = require("hardhat");
const { loadFixture, time } = require("@nomicfoundation/hardhat-network-helpers");
const f = require("./helpers/fixture.cjs");
const { Status, State, DAY, HASH, FEE, xdai } = f;

const fundedFx = () => f.funded();
const submittedFx = () => f.submitted();
const disputedFx = () => f.disputed();

describe("Disputes and arbitration", () => {
  it("lets either party dispute a funded, submitted or revision-requested milestone", async () => {
    const a = await loadFixture(submittedFx);
    await expect(a.escrow.connect(a.recipient).raiseDispute(1, 0, 1, "No approval", f.METADATA, { value: FEE }))
      .to.emit(a.escrow, "DisputeRaised").withArgs(1, 0, a.recipient.address, 0, 1, "No approval")
      .and.to.emit(a.escrow, "Dispute").withArgs(a.arbitrator.target, 0, 0, await a.escrow.evidenceGroupID(1, 0));
    await a.escrow.connect(a.payer).raiseDispute(1, 1, 0, "Late", f.METADATA, { value: FEE });
    expect((await a.escrow.getMilestone(1, 1)).disputeID).to.equal(1n);
    const b = await loadFixture(submittedFx);
    await b.escrow.connect(b.payer).requestRevision(1, 0, "x");
    await b.escrow.connect(b.recipient).raiseDispute(1, 0, 6, "Unfair", f.METADATA, { value: FEE });
  });

  it("rejects strangers, low fees, empty statements and unfunded milestones", async () => {
    const { escrow, payer, stranger } = await loadFixture(submittedFx);
    await expect(escrow.connect(stranger).raiseDispute(1, 0, 0, "x", f.METADATA, { value: FEE })).to.be.revertedWithCustomError(escrow, "NotParty");
    await expect(escrow.connect(payer).raiseDispute(1, 0, 0, "x", f.METADATA, { value: FEE - 1n })).to.be.revertedWithCustomError(escrow, "ArbitrationFeeTooLow");
    await expect(escrow.connect(payer).raiseDispute(1, 0, 0, "", f.METADATA, { value: FEE })).to.be.revertedWithCustomError(escrow, "InvalidReference");
    await escrow.connect(payer).approveMilestone(1, 0);
    await expect(escrow.connect(payer).raiseDispute(1, 0, 0, "x", f.METADATA, { value: FEE })).to.be.revertedWithCustomError(escrow, "WrongMilestoneState");
    const p = await f.accepted();
    await expect(p.escrow.connect(p.payer).raiseDispute(1, 0, 0, "x", f.METADATA, { value: FEE })).to.be.revertedWithCustomError(p.escrow, "WrongMilestoneState");
  });

  it("credits any excess arbitration fee back", async () => {
    const { escrow, payer } = await loadFixture(submittedFx);
    await escrow.connect(payer).raiseDispute(1, 0, 0, "x", f.METADATA, { value: FEE + 5n });
    expect(await escrow.withdrawable(payer.address)).to.equal(5n);
    await f.expectSolvent(escrow);
  });

  it("stops the payer disputing once the review window closed, but not the recipient", async () => {
    const { escrow, payer, recipient } = await loadFixture(submittedFx);
    await time.increase(4 * DAY);
    await expect(escrow.connect(payer).raiseDispute(1, 0, 3, "x", f.METADATA, { value: FEE })).to.be.revertedWithCustomError(escrow, "DeadlinePassed");
    await escrow.connect(recipient).raiseDispute(1, 0, 1, "x", f.METADATA, { value: FEE });
  });

  it("freezes disputed funds against every normal action, at any time", async () => {
    const ctx = await loadFixture(disputedFx);
    const { escrow, payer, recipient } = ctx;
    await time.increase(60 * DAY);
    const attempts = [
      escrow.connect(payer).approveMilestone(1, 0),
      escrow.connect(payer).requestRevision(1, 0, "x"),
      escrow.connect(payer).refundExpiredMilestone(1, 0),
      escrow.connect(recipient).claimAfterReviewDeadline(1, 0),
      f.submit(ctx),
      escrow.connect(payer).raiseDispute(1, 0, 0, "x", f.METADATA, { value: FEE }),
    ];
    for (const attempt of attempts) {
      await expect(attempt).to.be.revertedWithCustomError(escrow, "WrongMilestoneState").withArgs(State.Disputed);
    }
    expect(await escrow.totalLocked()).to.equal(xdai("3"));
    expect(await escrow.totalWithdrawable()).to.equal(0n);
    await f.expectSolvent(escrow);
  });

  it("leaves other milestones usable during a dispute", async () => {
    const ctx = await loadFixture(disputedFx);
    await f.submit(ctx, 1);
    await ctx.escrow.connect(ctx.payer).approveMilestone(1, 1);
    expect((await ctx.escrow.getAgreement(1)).status).to.equal(Status.Active);
  });

  it("accepts evidence from both parties only while disputed", async () => {
    const { escrow, arbitrator, payer, recipient, stranger } = await loadFixture(disputedFx);
    for (const who of [payer, recipient]) {
      await expect(escrow.connect(who).submitEvidence(1, 0, "https://e.x/1", HASH))
        .to.emit(escrow, "EvidenceSubmitted").withArgs(1, 0, who.address, "https://e.x/1", HASH)
        .and.to.emit(escrow, "Evidence");
    }
    await expect(escrow.connect(stranger).submitEvidence(1, 0, "u", HASH)).to.be.revertedWithCustomError(escrow, "NotParty");
    await expect(escrow.connect(payer).submitEvidence(1, 1, "u", HASH)).to.be.revertedWithCustomError(escrow, "WrongMilestoneState");
    await arbitrator.giveRuling(0, 1);
    await expect(escrow.connect(payer).submitEvidence(1, 0, "u", HASH)).to.be.revertedWithCustomError(escrow, "WrongMilestoneState");
  });

  it("settles each ruling as agreed", async () => {
    const cases = [
      { ruling: 2, bps: 5000, recipient: xdai("1"), state: State.Paid },
      { ruling: 1, bps: 5000, recipient: 0n, state: State.Refunded },
      { ruling: 0, bps: 5000, recipient: xdai("0.5"), state: State.Split },
      { ruling: 0, bps: 0, recipient: 0n, state: State.Split },
      { ruling: 0, bps: 3333, recipient: xdai("0.3333"), state: State.Split },
    ];
    for (const c of cases) {
      const ctx = await f.disputed({ refusalRecipientBps: c.bps });
      const { escrow, arbitrator } = ctx;
      await expect(arbitrator.giveRuling(0, c.ruling))
        .to.emit(escrow, "Ruling").withArgs(arbitrator.target, 0, c.ruling)
        .and.to.emit(escrow, "DisputeResolved").withArgs(1, 0, 0, c.ruling);
      expect((await escrow.getMilestone(1, 0)).state).to.equal(c.state);
      expect(await escrow.withdrawable(ctx.recipient.address)).to.equal(c.recipient);
      expect(await escrow.withdrawable(ctx.payer.address)).to.equal(xdai("1") - c.recipient);
      await f.expectSolvent(escrow);
    }
  });

  it("completes the agreement when the last milestone is ruled on", async () => {
    const ctx = await loadFixture(disputedFx);
    await f.submit(ctx, 1);
    await ctx.escrow.connect(ctx.payer).approveMilestone(1, 1);
    await expect(ctx.arbitrator.giveRuling(0, 1)).to.emit(ctx.escrow, "AgreementCompleted");
  });

  it("accepts rulings only from the arbitrator, and only from its owner", async () => {
    const { escrow, arbitrator, owner, payer, recipient } = await loadFixture(disputedFx);
    for (const who of [owner, payer, recipient]) {
      await expect(escrow.connect(who).rule(0, 2)).to.be.revertedWithCustomError(escrow, "NotArbitrator");
    }
    await expect(arbitrator.connect(recipient).giveRuling(0, 2)).to.be.revertedWithCustomError(arbitrator, "OwnableUnauthorizedAccount");
    await expect(arbitrator.giveRuling(0, 3)).to.be.revertedWithCustomError(arbitrator, "InvalidRuling");
  });

  it("prevents duplicate rulings in the test arbitrator", async () => {
    const { arbitrator } = await loadFixture(disputedFx);
    await arbitrator.giveRuling(0, 2);
    await expect(arbitrator.giveRuling(0, 1)).to.be.revertedWithCustomError(arbitrator, "NotPending");
  });

  it("withstands an arbitrator that replays, invents or rushes rulings", async () => {
    const ctx = await f.deploy();
    const { payer, recipient } = ctx;
    const hostile = await ethers.deployContract("HostileArbitrator");
    const escrow = await ethers.deployContract("InterlynkEscrow", [hostile.target, "0x", "", f.NO_KLEROS]);
    await escrow.connect(payer).createAgreement(await f.terms(ctx));
    await escrow.connect(recipient).acceptAgreement(1, (await escrow.getAgreement(1)).termsHash);
    await escrow.connect(payer).fundAgreement(1, { value: xdai("3") });
    await hostile.setRuleDuringCreation(true);
    await expect(escrow.connect(payer).raiseDispute(1, 0, 0, "x", f.METADATA)).to.be.reverted;
    await hostile.setRuleDuringCreation(false);
    await escrow.connect(payer).raiseDispute(1, 0, 0, "x", f.METADATA);
    await expect(hostile.forceRule(escrow.target, 77, 2)).to.be.revertedWithCustomError(escrow, "UnknownDispute");
    await expect(hostile.forceRule(escrow.target, 0, 3)).to.be.revertedWithCustomError(escrow, "InvalidRuling");
    await hostile.forceRule(escrow.target, 0, 2);
    await expect(hostile.forceRule(escrow.target, 0, 2)).to.be.revertedWithCustomError(escrow, "DisputeAlreadyResolved");
    expect(await escrow.withdrawable(recipient.address)).to.equal(xdai("1"));
    await f.expectSolvent(escrow);
  });

  it("labels the test arbitrator and only pays its fees to the owner", async () => {
    const { arbitrator, owner, payer, escrow } = await loadFixture(disputedFx);
    expect(await arbitrator.isTestArbitrator()).to.equal(true);
    expect(await arbitrator.NOTICE()).to.contain("Not Live Kleros");
    expect(await escrow.arbitrationCost()).to.equal(FEE);
    await expect(arbitrator.connect(payer).withdrawFees()).to.be.revertedWithCustomError(arbitrator, "OwnableUnauthorizedAccount");
    await expect(arbitrator.withdrawFees()).to.changeEtherBalance(owner, FEE);
  });
});
