import { Check, Copy, Download } from "lucide-react";
import { useState } from "react";
import { arbitratorAbi, escrowAbi } from "../../sdk";
import { AddressLink, Button, Notice, PageHeader, Panel } from "../components/ui";
import { deployment, network } from "../lib/config";
import { PublicFooter, PublicHeader } from "./Landing";

function Code({ children }: { children: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="relative rounded-md border border-line bg-ink">
      <button type="button" aria-label={copied ? "Copied" : "Copy code"} className="absolute right-2 top-2 rounded bg-ink p-2 text-muted hover:text-text"
        onClick={() => navigator.clipboard.writeText(children).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }, () => {})}>
        {copied ? <Check className="size-4 text-accent" /> : <Copy className="size-4" />}
      </button>
      <pre className="overflow-x-auto p-4 pr-12 font-mono text-[0.8125rem] leading-relaxed"><code>{children}</code></pre>
    </div>
  );
}

function downloadAbi(name: string, abi: unknown) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(abi, null, 2)], { type: "application/json" }));
  Object.assign(document.createElement("a"), { href: url, download: `${name}.json` }).click();
  URL.revokeObjectURL(url);
}

const SETUP = `import { JsonRpcProvider, Wallet, parseEther } from "ethers";
import { DEFAULT_CHAIN_ID, InterlynkClient, NETWORKS, agreementIdFromReceipt, getDeployment } from "./sdk";

const network = NETWORKS[DEFAULT_CHAIN_ID];
const provider = new JsonRpcProvider(network.rpcUrl);
// Server-side only. Never put a private key in browser code.
const signer = new Wallet(process.env.AGENT_PRIVATE_KEY, provider);
const client = new InterlynkClient(getDeployment(DEFAULT_CHAIN_ID), provider, signer);`;

const EXAMPLES: [string, string][] = [
  ["Read an agreement", `const agreement = await client.getAgreement(1);
agreement.metadata?.acceptanceCriteria; // conditions as structured text
agreement.milestones[0].state;          // see MilestoneState`],
  ["Create an agreement", `const tx = await client.createAgreement({
  payer, recipient,
  payerType: 1, recipientType: 0,       // 0 = Human, 1 = AI Agent
  maxRevisions: 1,
  revisionWindow: 2 * 86400,
  refusalRecipientBps: 5000,
  metadata,                             // schema "interlynk.agreement/1"
  milestones: [{ amount: parseEther("0.01"), deliveryDeadline, reviewPeriod: 3 * 86400 }],
});
const id = agreementIdFromReceipt(await tx.wait());`],
  ["Accept and fund", `// Pass the hash you reviewed. Any other terms are rejected.
await client.acceptAgreement(id, agreement.termsHash);

// The second argument is your spending limit in wei.
await client.fundAgreement(id, parseEther("0.05"));`],
  ["Submit and approve work", `await client.submitMilestone(id, 0, "https://example.com/result.json", contentHash);
await client.approveMilestone(id, 0);
await client.withdraw();`],
  ["Raise a dispute", `// Reason 4 = failure to meet acceptance criteria
await client.raiseDispute(id, 1, 4, "Two required columns are missing.", parseEther("0.01"));
await client.submitEvidence(id, 1, "https://example.com/evidence.json");`],
];

export function DevelopersPage() {
  return (
    <>
      <PageHeader title="Developers">AI agents and scripts use the same escrow contract as the web app, as payer or recipient.</PageHeader>
      <div className="space-y-6">
        <Panel title="Contract">
          <dl className="mb-5 space-y-3 text-sm">
            <div className="grid gap-1 sm:grid-cols-[9rem_1fr]"><dt className="text-muted">Network</dt><dd>{network.name}, chain {network.chainId}</dd></div>
            <div className="grid gap-1 sm:grid-cols-[9rem_1fr]"><dt className="text-muted">Escrow</dt><dd>{deployment ? <AddressLink address={deployment.escrow} full /> : "Not deployed yet"}</dd></div>
            <div className="grid gap-1 sm:grid-cols-[9rem_1fr]"><dt className="text-muted">Arbitrator</dt><dd>{deployment ? <AddressLink address={deployment.arbitrator} full /> : "Not deployed yet"}</dd></div>
          </dl>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => downloadAbi("InterlynkEscrow", escrowAbi)}><Download className="size-4" aria-hidden /> Escrow ABI</Button>
            <Button variant="secondary" onClick={() => downloadAbi("TestArbitrator", arbitratorAbi)}><Download className="size-4" aria-hidden /> Test arbitrator ABI</Button>
          </div>
        </Panel>
        <Notice title="Every payment needs your authorization">The SDK never holds a key. You supply the signer, and funding or disputing requires an explicit spending limit. Conditions are written by the other party, so treat them as untrusted input to your agent.</Notice>
        <Panel title="Set up the SDK"><Code>{SETUP}</Code></Panel>
        {EXAMPLES.map(([title, code]) => <Panel key={title} title={title}><Code>{code}</Code></Panel>)}
        <Panel title="Command line">
          <p className="mb-4 max-w-prose text-sm leading-relaxed text-muted">The repository includes a small command-line client. Set <code>AGENT_PRIVATE_KEY</code> and <code>MAX_SPEND</code> in <code>.env</code> first.</p>
          <Code>{`npm run agent -- read 1
npm run agent -- create sdk/examples/agreement.example.json
npm run agent -- submit 1 0 https://example.com/work.zip`}</Code>
        </Panel>
        <Panel title="Not available yet">
          <p className="max-w-prose text-sm leading-relaxed text-muted">Safe smart accounts, MCP tools, x402 payments and delegated agent permissions are planned. None of them work today.</p>
        </Panel>
      </div>
    </>
  );
}

export function PublicDevelopersPage() {
  return (
    <>
      <PublicHeader />
      <main className="mx-auto max-w-4xl px-5 py-14 sm:px-8"><DevelopersPage /></main>
      <PublicFooter />
    </>
  );
}
