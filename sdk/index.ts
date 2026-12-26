import {
  Contract, Interface, ZeroHash, getAddress,
  type ContractTransactionReceipt, type ContractTransactionResponse, type Log, type Provider, type Signer,
  type TransactionReceipt,
} from "ethers";
import escrowAbi from "./abi/InterlynkEscrow.json";
import arbitratorAbi from "./abi/TestArbitrator.json";
import { NETWORKS, type Deployment } from "./networks";
import { METADATA_SCHEMA, type Agreement, type AgreementInput, type AgreementMetadata, type HistoryEvent, type KlerosCase } from "./types";

export * from "./types";
export * from "./networks";
export { escrowAbi, arbitratorAbi };

export const escrowInterface = new Interface(escrowAbi);
export const arbitratorInterface = new Interface(arbitratorAbi);

const LOG_CHUNK = 500_000;
const REORG_MARGIN = 20;
// The ERC-792 / ERC-1497 and Kleros V2 events duplicate Interlynk's own, richer events.
const STANDARD_EVENTS = new Set(["Dispute", "DisputeRequest", "Evidence", "Ruling", "MetaEvidence"]);

const klerosCoreAbi = [
  "function disputes(uint256) view returns (uint96 courtID, address arbitrated, uint8 period, bool ruled, uint256 lastPeriodChange)",
  "function currentRuling(uint256) view returns (uint256 ruling, bool tied, bool overridden)",
  "function getTimesPerPeriod(uint96) view returns (uint256[4])",
];

const isString = (v: unknown): v is string => typeof v === "string";

/** Metadata is written by whoever creates the agreement, so never trust its shape. */
export function parseMetadata(raw: string): AgreementMetadata | null {
  try {
    const m = JSON.parse(raw) as AgreementMetadata;
    const texts = [m.title, m.description, m.scope, m.deliverables, m.acceptanceCriteria, m.revisionConditions, m.disputeConditions];
    const ok =
      m.schema === METADATA_SCHEMA &&
      texts.every(isString) &&
      typeof m.deliveryDeadline === "number" &&
      Array.isArray(m.milestones) &&
      m.milestones.every((x) => isString(x?.title) && isString(x?.description) && isString(x?.acceptanceCriteria));
    return ok ? m : null;
  } catch {
    return null;
  }
}

function toContractInput(input: AgreementInput) {
  if (input.metadata.milestones.length !== input.milestones.length) {
    throw new Error("metadata.milestones and milestones must have the same length");
  }
  return {
    ...input,
    payer: getAddress(input.payer),
    recipient: getAddress(input.recipient),
    metadata: JSON.stringify(input.metadata),
  };
}

/**
 * Client for the Interlynk escrow, used by the web app and by AI agents.
 * Reads go through `provider`; every write is signed by the `signer` you supply.
 */
export class InterlynkClient {
  readonly contract: Contract;
  private readonly writer: Contract | null;
  private readonly signer: Signer | null;
  private readonly metadataCache = new Map<string, string>();
  private readonly blockTimes = new Map<number, number>();
  private logs: Log[] = [];
  private syncedTo = -1;
  private syncing: Promise<void> | null = null;

  constructor(readonly deployment: Deployment, readonly provider: Provider, signer?: Signer | null) {
    this.contract = new Contract(deployment.escrow, escrowAbi, provider);
    this.signer = signer ?? null;
    this.writer = signer ? new Contract(deployment.escrow, escrowAbi, signer) : null;
  }

  // ---------------------------------------------------------------- reads

  async getAgreement(id: bigint | number): Promise<Agreement> {
    const [a, ms] = await Promise.all([this.contract.getAgreement(id), this.contract.getMilestones(id)]);
    const raw = await this.getRawMetadata(BigInt(id), Number(a.createdBlock));
    const metadata = parseMetadata(raw);
    return {
      id: BigInt(id),
      payer: a.payer,
      recipient: a.recipient,
      payerType: Number(a.payerType),
      recipientType: Number(a.recipientType),
      status: Number(a.status),
      payerAccepted: a.payerAccepted,
      recipientAccepted: a.recipientAccepted,
      maxRevisions: Number(a.maxRevisions),
      revisionWindow: Number(a.revisionWindow),
      refusalRecipientBps: Number(a.refusalRecipientBps),
      createdBlock: Number(a.createdBlock),
      termsHash: a.termsHash,
      totalAmount: a.totalAmount,
      fundedAmount: a.fundedAmount,
      paidAmount: a.paidAmount,
      refundedAmount: a.refundedAmount,
      lockedAmount: BigInt(a.fundedAmount) - BigInt(a.paidAmount) - BigInt(a.refundedAmount),
      metadata,
      rawMetadata: raw,
      milestones: [...ms].map((m, index) => {
        const text = metadata?.milestones[index];
        const state = Number(m.state);
        return {
          index,
          title: text?.title || `Milestone ${index + 1}`,
          description: text?.description ?? "",
          acceptanceCriteria: text?.acceptanceCriteria ?? "",
          amount: m.amount,
          deliveryDeadline: Number(m.deliveryDeadline),
          reviewDeadline: Number(m.reviewDeadline),
          reviewPeriod: Number(m.reviewPeriod),
          revisionCount: Number(m.revisionCount),
          state,
          // ID 0 is valid, so only the state can tell whether a live dispute exists.
          disputeID: state === 4 || m.disputeID > 0n ? m.disputeID : null,
          deliverableHash: m.deliverableHash,
        };
      }),
    };
  }

  /** Agreements naming `account`, newest first. */
  async listAgreements(account: string, limit = 100): Promise<Agreement[]> {
    const count = Number(await this.contract.agreementCountOf(account));
    const ids: bigint[] = [...(await this.contract.agreementsOf(account, Math.max(0, count - limit), limit))];
    return Promise.all(ids.reverse().map((id) => this.getAgreement(id)));
  }

  withdrawable(account: string): Promise<bigint> {
    return this.contract.withdrawable(account);
  }

  arbitrationCost(): Promise<bigint> {
    return this.contract.arbitrationCost();
  }

  /** Live Kleros case. Only valid when the escrow's arbitrator is KlerosCore. */
  async getKlerosCase(disputeID: bigint): Promise<KlerosCase> {
    const core = new Contract(this.deployment.arbitrator, klerosCoreAbi, this.provider);
    const [dispute, current] = await Promise.all([core.disputes(disputeID), core.currentRuling(disputeID)]);
    const period = Number(dispute.period);
    const times = period < 4 ? await core.getTimesPerPeriod(dispute.courtID) : null;
    return {
      disputeID,
      period,
      periodEnds: times ? Number(dispute.lastPeriodChange + times[period]) : null,
      ruled: dispute.ruled,
      ruling: dispute.ruled || (period >= 3 && !current.tied) ? Number(current.ruling) : null,
    };
  }

  computeTermsHash(input: AgreementInput): Promise<string> {
    return this.contract.computeTermsHash(toContractInput(input));
  }

  private async getRawMetadata(id: bigint, createdBlock: number): Promise<string> {
    const cached = this.metadataCache.get(String(id));
    if (cached !== undefined) return cached;
    const found = await this.contract.queryFilter(this.contract.filters.AgreementCreated(id), createdBlock, createdBlock);
    const log = found[0];
    const raw = log ? String(escrowInterface.parseLog(log)?.args.metadata ?? "") : "";
    if (log) this.metadataCache.set(String(id), raw);
    return raw;
  }

  /** Contract events, newest first. Fetched once, then kept up to date incrementally. */
  async getHistory(filter: (event: Omit<HistoryEvent, "timestamp">) => boolean = () => true): Promise<HistoryEvent[]> {
    this.syncing ??= this.syncLogs().finally(() => (this.syncing = null));
    await this.syncing;
    const events: Omit<HistoryEvent, "timestamp">[] = [];
    for (const log of this.logs) {
      const parsed = escrowInterface.parseLog(log);
      if (!parsed || STANDARD_EVENTS.has(parsed.name)) continue;
      const args = parsed.args.toObject();
      events.push({
        key: `${log.transactionHash}-${log.index}`,
        name: parsed.name,
        agreementId: (args.agreementId as bigint | undefined) ?? null,
        milestoneIndex: args.milestoneIndex === undefined ? null : Number(args.milestoneIndex),
        args,
        transactionHash: log.transactionHash,
        blockNumber: log.blockNumber,
        logIndex: log.index,
      });
    }
    const selected = events.filter(filter).reverse();
    const missing = [...new Set(selected.map((e) => e.blockNumber))].filter((n) => !this.blockTimes.has(n));
    await Promise.all(
      missing.map(async (n) => {
        const block = await this.provider.getBlock(n);
        if (block) this.blockTimes.set(n, block.timestamp);
      }),
    );
    return selected.map((e) => ({ ...e, timestamp: this.blockTimes.get(e.blockNumber) ?? 0 }));
  }

  private async syncLogs(): Promise<void> {
    const latest = await this.provider.getBlockNumber();
    let from = Math.max(this.deployment.deployBlock, this.syncedTo + 1 - REORG_MARGIN);
    let size = LOG_CHUNK;
    const fresh: Log[] = [];
    const start = from;
    while (from <= latest) {
      const to = Math.min(latest, from + size - 1);
      try {
        fresh.push(...(await this.provider.getLogs({ address: this.deployment.escrow, fromBlock: from, toBlock: to })));
        from = to + 1;
      } catch (error) {
        // Public RPCs cap ranges differently; shrink until accepted.
        if (size <= 1_000) throw error;
        size = Math.floor(size / 4);
      }
    }
    this.logs = [...this.logs.filter((l) => l.blockNumber < start), ...fresh];
    this.syncedTo = latest;
  }

  // --------------------------------------------------------------- writes

  private async write(): Promise<Contract> {
    if (!this.writer || !this.signer?.provider) throw new Error("A signer connected to a provider is required.");
    const { chainId } = await this.signer.provider.getNetwork();
    if (!NETWORKS[Number(chainId)]?.transactionsEnabled) {
      throw new Error(`Transactions are disabled on chain ${chainId}.`);
    }
    return this.writer;
  }

  async createAgreement(input: AgreementInput): Promise<ContractTransactionResponse> {
    return (await this.write()).createAgreement(toContractInput(input));
  }

  /** Pass the hash you actually reviewed; the contract rejects any other. */
  async acceptAgreement(id: bigint | number, termsHash: string): Promise<ContractTransactionResponse> {
    return (await this.write()).acceptAgreement(id, termsHash);
  }

  async cancelAgreement(id: bigint | number): Promise<ContractTransactionResponse> {
    return (await this.write()).cancelAgreement(id);
  }

  /** Deposits the full amount. Refuses to spend more than `maxAmount` wei. */
  async fundAgreement(id: bigint | number, maxAmount: bigint): Promise<ContractTransactionResponse> {
    const { totalAmount } = await this.contract.getAgreement(id);
    if (totalAmount > maxAmount) throw new Error(`Funding needs ${totalAmount} wei, above the ${maxAmount} wei limit.`);
    return (await this.write()).fundAgreement(id, { value: totalAmount });
  }

  async submitMilestone(id: bigint | number, index: number, uri: string, contentHash = ZeroHash, note = ""): Promise<ContractTransactionResponse> {
    return (await this.write()).submitMilestone(id, index, uri, contentHash, note);
  }

  async requestRevision(id: bigint | number, index: number, reason: string): Promise<ContractTransactionResponse> {
    return (await this.write()).requestRevision(id, index, reason);
  }

  async approveMilestone(id: bigint | number, index: number): Promise<ContractTransactionResponse> {
    return (await this.write()).approveMilestone(id, index);
  }

  async claimAfterReviewDeadline(id: bigint | number, index: number): Promise<ContractTransactionResponse> {
    return (await this.write()).claimAfterReviewDeadline(id, index);
  }

  async refundExpiredMilestone(id: bigint | number, index: number): Promise<ContractTransactionResponse> {
    return (await this.write()).refundExpiredMilestone(id, index);
  }

  /** Pays the current arbitration fee. Refuses to spend more than `maxFee` wei. Jurors get the accepted terms. */
  async raiseDispute(id: bigint | number, index: number, reason: number, statement: string, maxFee: bigint): Promise<ContractTransactionResponse> {
    const [cost, agreement] = await Promise.all([this.arbitrationCost(), this.contract.getAgreement(id)]);
    if (cost > maxFee) throw new Error(`Arbitration costs ${cost} wei, above the ${maxFee} wei limit.`);
    const metadata = await this.getRawMetadata(BigInt(id), Number(agreement.createdBlock));
    return (await this.write()).raiseDispute(id, index, reason, statement, metadata, { value: cost });
  }

  async submitEvidence(id: bigint | number, index: number, uri: string, contentHash = ZeroHash): Promise<ContractTransactionResponse> {
    return (await this.write()).submitEvidence(id, index, uri, contentHash);
  }

  async withdraw(): Promise<ContractTransactionResponse> {
    return (await this.write()).withdraw();
  }
}

/** Reads the new agreement ID from a confirmed createAgreement receipt. */
export function agreementIdFromReceipt(receipt: TransactionReceipt | ContractTransactionReceipt): bigint {
  for (const log of receipt.logs) {
    const parsed = escrowInterface.parseLog(log);
    if (parsed?.name === "AgreementCreated") return parsed.args.agreementId;
  }
  throw new Error("No AgreementCreated event in this receipt.");
}
