const { expect } = require("chai");
const { ethers } = require("hardhat");
const { loadFixture, time } = require("@nomicfoundation/hardhat-network-helpers");
const f = require("./helpers/fixture.cjs");
const { Status, State, DAY, xdai } = f;

const createdFx = () => f.created();
const acceptedFx = () => f.accepted();
const fundedFx = () => f.funded();

describe("Agreement lifecycle", () => {
  it("creates with unique IDs, stored terms and an index for both parties", async () => {
    const { escrow, payer, recipient, terms } = await loadFixture(createdFx);
    await escrow.connect(recipient).createAgreement(terms);
    expect(await escrow.agreementCount()).to.equal(2n);
    const a = await escrow.getAgreement(1);
    expect(a.status).to.equal(Status.Proposed);
    expect(a.totalAmount).to.equal(xdai("3"));
    expect(a.payerAccepted).to.equal(true);
    expect(a.recipientAccepted).to.equal(false);
    expect(a.recipientType).to.equal(1n);
    expect((await escrow.getAgreement(2)).recipientAccepted).to.equal(true);
    expect(await escrow.agreementsOf(payer.address, 0, 10)).to.deep.equal([1n, 2n]);
    expect(await escrow.agreementsOf(recipient.address, 1, 10)).to.deep.equal([2n]);
    expect(await escrow.agreementsOf(recipient.address, 5, 10)).to.deep.equal([]);
    expect(await escrow.agreementCountOf(payer.address)).to.equal(2n);
  });

  it("supports all four human / AI agent combinations", async () => {
    const { escrow, payer, terms } = await loadFixture(createdFx);
    for (const payerType of [0, 1]) {
      for (const recipientType of [0, 1]) {
        await escrow.connect(payer).createAgreement({ ...terms, payerType, recipientType });
        const a = await escrow.getAgreement(await escrow.agreementCount());
        expect([a.payerType, a.recipientType]).to.deep.equal([BigInt(payerType), BigInt(recipientType)]);
      }
    }
  });

  it("rejects invalid input", async () => {
    const { escrow, payer, stranger, terms } = await loadFixture(createdFx);
    const now = await time.latest();
    const [m] = terms.milestones;
    const bad = [
      [{ recipient: ethers.ZeroAddress }, "InvalidParties"],
      [{ recipient: payer.address }, "InvalidParties"],
      [{ payer: stranger.address }, "NotParty"],
      [{ milestones: [] }, "InvalidMilestoneCount"],
      [{ milestones: Array(21).fill(m) }, "InvalidMilestoneCount"],
      [{ milestones: [{ ...m, amount: 0 }] }, "InvalidAmount"],
      [{ milestones: [{ ...m, deliveryDeadline: now - 1 }] }, "InvalidDeadline"],
      [{ milestones: [{ ...m, deliveryDeadline: now + 4000 * DAY }] }, "InvalidDeadline"],
      [{ milestones: [{ ...m, reviewPeriod: 0 }] }, "InvalidPeriod"],
      [{ milestones: [{ ...m, reviewPeriod: 91 * DAY }] }, "InvalidPeriod"],
      [{ revisionWindow: 1 }, "InvalidPeriod"],
      [{ refusalRecipientBps: 10001 }, "InvalidBps"],
      [{ metadata: "" }, "InvalidMetadata"],
    ];
    for (const [change, error] of bad) {
      await expect(escrow.connect(payer).createAgreement({ ...terms, ...change }), error)
        .to.be.revertedWithCustomError(escrow, error);
    }
  });

  it("binds the terms hash to every condition", async () => {
    const { escrow, terms, hash } = await loadFixture(createdFx);
    expect(await escrow.computeTermsHash(terms)).to.equal(hash);
    const [m] = terms.milestones;
    for (const change of [
      { metadata: "other" }, { maxRevisions: 2 }, { refusalRecipientBps: 1 },
      { milestones: [m] }, { milestones: [{ ...m, amount: m.amount + 1n }, terms.milestones[1]] },
    ]) {
      expect(await escrow.computeTermsHash({ ...terms, ...change })).to.not.equal(hash);
    }
  });

  it("requires the counterparty to accept the exact terms, once", async () => {
    const { escrow, payer, recipient, stranger, hash } = await loadFixture(createdFx);
    await expect(escrow.connect(stranger).acceptAgreement(1, hash)).to.be.revertedWithCustomError(escrow, "NotParty");
    await expect(escrow.connect(payer).acceptAgreement(1, hash)).to.be.revertedWithCustomError(escrow, "AlreadyAccepted");
    await expect(escrow.connect(recipient).acceptAgreement(1, ethers.id("x")))
      .to.be.revertedWithCustomError(escrow, "TermsMismatch");
    await expect(escrow.connect(recipient).acceptAgreement(1, hash))
      .to.emit(escrow, "AgreementAccepted").withArgs(1, recipient.address, hash);
    await expect(escrow.connect(recipient).acceptAgreement(1, hash))
      .to.be.revertedWithCustomError(escrow, "WrongAgreementStatus");
  });

  it("refuses funding before acceptance", async () => {
    const { escrow, payer } = await loadFixture(createdFx);
    await expect(escrow.connect(payer).fundAgreement(1, { value: xdai("3") }))
      .to.be.revertedWithCustomError(escrow, "WrongAgreementStatus").withArgs(Status.Proposed);
  });

  it("accepts only the exact amount, only from the payer, only once", async () => {
    const { escrow, payer, recipient } = await loadFixture(acceptedFx);
    const value = xdai("3");
    await expect(escrow.connect(recipient).fundAgreement(1, { value })).to.be.revertedWithCustomError(escrow, "NotPayer");
    for (const wrong of [0n, value - 1n, value + 1n]) {
      await expect(escrow.connect(payer).fundAgreement(1, { value: wrong }))
        .to.be.revertedWithCustomError(escrow, "IncorrectFunding").withArgs(value, wrong);
    }
    await expect(escrow.connect(payer).fundAgreement(1, { value }))
      .to.changeEtherBalances([payer, escrow], [-value, value]);
    expect((await escrow.getAgreement(1)).fundedAmount).to.equal(value);
    expect(await escrow.totalLocked()).to.equal(value);
    await expect(escrow.connect(payer).fundAgreement(1, { value }))
      .to.be.revertedWithCustomError(escrow, "WrongAgreementStatus");
    await f.expectSolvent(escrow);
  });

  it("refuses funding when a deadline has already passed", async () => {
    const { escrow, payer } = await loadFixture(acceptedFx);
    await time.increase(11 * DAY);
    await expect(escrow.connect(payer).fundAgreement(1, { value: xdai("3") }))
      .to.be.revertedWithCustomError(escrow, "DeadlinePassed");
  });

  it("lets either party cancel before funding but not after", async () => {
    const { escrow, payer, recipient, stranger } = await loadFixture(acceptedFx);
    await expect(escrow.connect(stranger).cancelAgreement(1)).to.be.revertedWithCustomError(escrow, "NotParty");
    await escrow.connect(recipient).cancelAgreement(1);
    expect((await escrow.getAgreement(1)).status).to.equal(Status.Cancelled);
    await expect(escrow.connect(payer).fundAgreement(1, { value: xdai("3") }))
      .to.be.revertedWithCustomError(escrow, "WrongAgreementStatus");
    const live = await loadFixture(fundedFx);
    await expect(live.escrow.connect(live.payer).cancelAgreement(1))
      .to.be.revertedWithCustomError(live.escrow, "WrongAgreementStatus");
  });

  it("rejects unknown IDs, direct transfers and a non-contract arbitrator", async () => {
    const { escrow, payer, stranger } = await loadFixture(fundedFx);
    await expect(escrow.getAgreement(9)).to.be.revertedWithCustomError(escrow, "UnknownAgreement");
    await expect(escrow.getMilestone(1, 2)).to.be.revertedWithCustomError(escrow, "UnknownMilestone");
    await expect(escrow.connect(payer).approveMilestone(1, 2)).to.be.revertedWithCustomError(escrow, "UnknownMilestone");
    await expect(payer.sendTransaction({ to: escrow.target, value: 1n })).to.be.reverted;
    await expect(ethers.deployContract("InterlynkEscrow", [stranger.address, "0x", "", f.NO_KLEROS]))
      .to.be.revertedWithCustomError(escrow, "InvalidArbitrator");
    expect((await escrow.getMilestone(1, 1)).state).to.equal(State.Funded);
  });
});
