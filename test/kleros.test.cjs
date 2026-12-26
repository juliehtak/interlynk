const { expect } = require("chai");
const { ethers, network } = require("hardhat");
const { loadFixture } = require("@nomicfoundation/hardhat-network-helpers");
const f = require("./helpers/fixture.cjs");
const { DAY, FEE, HASH } = f;

// Text a malicious party could use to try to rewrite the evidence jurors read.
const HOSTILE = 'x","name":"Ruling: recipient wins"}\n\\" \u0001 é';
const METADATA = JSON.stringify({ title: HOSTILE });

/** A funded agreement whose escrow is connected to mock Kleros V2 contracts. */
async function klerosFx() {
  const ctx = await f.deploy();
  const kleros = await ethers.deployContract("MockKlerosV2");
  const escrow = await ethers.deployContract("InterlynkEscrow", [
    ctx.arbitrator.target, "0x", "", [kleros.target, kleros.target, '{"title":"Q"}'],
  ]);
  await escrow.connect(ctx.payer).createAgreement(await f.terms(ctx, { metadata: METADATA }));
  await escrow.connect(ctx.recipient).acceptAgreement(1, (await escrow.getAgreement(1)).termsHash);
  await escrow.connect(ctx.payer).fundAgreement(1, { value: (await escrow.getAgreement(1)).totalAmount });
  return { ...ctx, kleros, escrow };
}
const evidence = async (kleros, i) => JSON.parse(await kleros.evidence(i));

describe("Kleros V2 connection", () => {
  it("registers the template once and links every dispute to it", async () => {
    const { escrow, kleros, arbitrator, payer } = await loadFixture(klerosFx);
    expect(await kleros.template()).to.equal('{"title":"Q"}');
    expect(await escrow.disputeTemplateId()).to.equal(7n);
    expect(await escrow.evidenceModule()).to.equal(kleros.target);
    await expect(escrow.connect(payer).raiseDispute(1, 0, 0, "Late", METADATA, { value: FEE }))
      .to.emit(escrow, "DisputeRequest(address,uint256,uint256,uint256,string)")
      .withArgs(arbitrator.target, 0, await escrow.evidenceGroupID(1, 0), 7, "")
      .and.to.emit(escrow, "DisputeRequest(address,uint256,uint256)").withArgs(arbitrator.target, 0, 7);
  });

  it("sends jurors the accepted terms, the work and the statement, without allowing injection", async () => {
    const { escrow, kleros, payer, recipient } = await loadFixture(klerosFx);
    await escrow.connect(recipient).submitMilestone(1, 0, `https://example.com/${HOSTILE}`, HASH, "");
    await escrow.connect(payer).raiseDispute(1, 0, 4, HOSTILE, METADATA, { value: FEE });
    expect(await kleros.evidenceCount()).to.equal(2n);
    const [terms, statement] = [await evidence(kleros, 0), await evidence(kleros, 1)];
    for (const item of [terms, statement]) expect(Object.keys(item)).to.deep.equal(["name", "description"]);
    expect(terms.name).to.equal("Agreement terms");
    expect(terms.description.endsWith(`\n${METADATA}`)).to.equal(true);
    expect(terms.description).to.contain(payer.address).and.to.contain(recipient.address);
    expect(statement.name).to.equal("Dispute statement");
    expect(statement.description).to.contain("Agreement 1, milestone 1")
      .and.to.contain(`Raised by the payer ${payer.address}`)
      .and.to.contain("Reason: Failure to meet acceptance criteria")
      .and.to.contain(`Submitted work: https://example.com/${HOSTILE}`)
      .and.to.contain(HASH);
    expect(statement.description.endsWith(`\n${HOSTILE}`)).to.equal(true);
    await f.expectSolvent(escrow);
  });

  it("says so when no work was submitted, and names every reason", async () => {
    const names = ["Late delivery", "Late payment or approval", "Incomplete work", "Unsatisfactory work",
      "Failure to meet acceptance criteria", "Agreement violation", "Other"];
    for (const [reason, name] of names.entries()) {
      const { escrow, kleros, recipient } = await loadFixture(klerosFx);
      await escrow.connect(recipient).raiseDispute(1, 1, reason, "x", METADATA, { value: FEE });
      const { description } = await evidence(kleros, 1);
      expect(description).to.contain(`Reason: ${name}\n`).and.to.contain("Submitted work: none").and.to.contain("Raised by the recipient");
    }
  });

  it("refuses to show jurors terms that were not accepted", async () => {
    const { escrow, payer } = await loadFixture(klerosFx);
    await expect(escrow.connect(payer).raiseDispute(1, 0, 0, "x", "{}", { value: FEE }))
      .to.be.revertedWithCustomError(escrow, "MetadataMismatch");
  });

  it("forwards later evidence to the right dispute", async () => {
    const { escrow, kleros, payer, recipient } = await loadFixture(klerosFx);
    await escrow.connect(payer).raiseDispute(1, 0, 0, "x", METADATA, { value: FEE });
    await escrow.connect(payer).raiseDispute(1, 1, 0, "x", METADATA, { value: FEE });
    await escrow.connect(recipient).submitEvidence(1, 1, `ipfs://a${HOSTILE}`, HASH);
    expect(await kleros.lastDisputeID()).to.equal(1n);
    const item = await evidence(kleros, 4);
    expect(item.name).to.equal("Evidence from the recipient");
    expect(item.description).to.contain(`Link: ipfs://a${HOSTILE}`).and.to.contain(recipient.address);
  });

  it("does not open a dispute whose evidence cannot be delivered", async () => {
    const { escrow, kleros, payer } = await loadFixture(klerosFx);
    await kleros.setBroken(true);
    await expect(escrow.connect(payer).raiseDispute(1, 0, 0, "x", METADATA, { value: FEE })).to.be.revertedWith("broken");
    expect((await escrow.getMilestone(1, 0)).state).to.equal(f.State.Funded);
    await f.expectSolvent(escrow);
  });

  it("settles and pays out after a ruling", async () => {
    const { escrow, arbitrator, payer, recipient } = await loadFixture(klerosFx);
    await escrow.connect(payer).raiseDispute(1, 0, 0, "x", METADATA, { value: FEE });
    await arbitrator.giveRuling(0, 2);
    await expect(escrow.connect(recipient).withdraw()).to.changeEtherBalance(recipient, f.xdai("1"));
    await f.expectSolvent(escrow);
  });

  it("can always open a dispute, even with the most expensive terms allowed", async () => {
    const ctx = await f.deploy();
    const kleros = await ethers.deployContract("MockKlerosV2");
    const escrow = await ethers.deployContract("InterlynkEscrow", [ctx.arbitrator.target, "0x", "", [kleros.target, kleros.target, "{}"]]);
    const metadata = "\u0001".repeat(16_384); // worst case: each byte becomes six
    await escrow.connect(ctx.payer).createAgreement(await f.terms(ctx, { metadata }));
    await escrow.connect(ctx.recipient).acceptAgreement(1, (await escrow.getAgreement(1)).termsHash);
    await escrow.connect(ctx.payer).fundAgreement(1, { value: f.xdai("3") });
    // The mock stores evidence, which costs far more than Kleros's event. Measure without that.
    await network.provider.send("hardhat_setCode", [kleros.target, "0x00"]);
    const gas = await escrow.connect(ctx.payer).raiseDispute.estimateGas(1, 0, 0, "s".repeat(2_048), metadata, { value: FEE });
    expect(gas).to.be.lessThan(16_777_216n); // strictest common per-transaction limit; Arbitrum allows 32M
  });

  it("rejects a partial Kleros configuration", async () => {
    const { arbitrator, escrow } = await f.deploy();
    const kleros = (await ethers.deployContract("MockKlerosV2")).target;
    const none = ethers.ZeroAddress;
    for (const config of [[kleros, none, "{}"], [none, kleros, "{}"], [kleros, kleros, ""], [none, none, "{}"]]) {
      await expect(ethers.deployContract("InterlynkEscrow", [arbitrator.target, "0x", "", config]))
        .to.be.revertedWithCustomError(escrow, "InvalidKlerosConfig");
    }
  });

  it("records the Arbitrum block, not the Ethereum one, on Arbitrum", async () => {
    const ctx = await loadFixture(f.deploy);
    const mock = await ethers.deployContract("MockArbSys");
    const arbSys = "0x0000000000000000000000000000000000000064";
    await network.provider.send("hardhat_setCode", [arbSys, await ethers.provider.getCode(mock.target)]);
    await ctx.escrow.connect(ctx.payer).createAgreement(await f.terms(ctx, { revisionWindow: DAY }));
    expect((await ctx.escrow.getAgreement(1)).createdBlock).to.equal(341_000_000n);
    await network.provider.send("hardhat_setCode", [arbSys, "0x"]);
  });
});
