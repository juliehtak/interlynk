import { ArrowRight, Bot, Briefcase, FileCheck2, Gavel, Layers, LockKeyhole, Menu, PenTool, X } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { network } from "../lib/config";
import { useWallet, type Role } from "../lib/wallet";
import { Button, Logo, MilestoneBadge, Notice, buttonClass } from "../components/ui";

const scrollTo = (id: string) => document.getElementById(id)?.scrollIntoView();

function useEnter() {
  const { address, connect, setRole } = useWallet();
  const navigate = useNavigate();
  return async (role?: Role) => {
    if (address) {
      if (role) setRole(role);
      navigate("/app");
    } else if (await connect(role)) navigate("/app");
  };
}

export function PublicHeader() {
  const { address, connecting } = useWallet();
  const enter = useEnter();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const go = (id: string) => {
    setOpen(false);
    if (document.getElementById(id)) scrollTo(id);
    else {
      navigate("/");
      setTimeout(() => scrollTo(id), 50);
    }
  };
  const link = "text-left text-sm text-muted transition-colors hover:text-text";
  const items = (
    <>
      <button type="button" className={link} onClick={() => go("how")}>How It Works</button>
      <button type="button" className={link} onClick={() => go("features")}>Features</button>
      <button type="button" className={link} onClick={() => go("agents")}>For AI Agents</button>
      <Link className={link} to="/developers" onClick={() => setOpen(false)}>Developers</Link>
    </>
  );
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-ink/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-5 md:gap-8 sm:px-8">
        <Link to="/" aria-label="Interlynk home"><Logo /></Link>
        <nav aria-label="Main" className="ml-auto hidden items-center gap-7 md:flex">{items}</nav>
        <Button className="ml-auto md:ml-0" loading={connecting} disabled={connecting} onClick={() => enter()}>
          {address ? "Open app" : "Connect Wallet"}
        </Button>
        <button type="button" className="-mr-2 rounded-md p-2 text-muted md:hidden" aria-label="Menu" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? <X className="size-5" /> : <Menu className="size-5" />}
        </button>
      </div>
      {open && <nav aria-label="Main" className="flex flex-col gap-5 border-t border-line px-5 py-5 md:hidden">{items}</nav>}
    </header>
  );
}

export function PublicFooter() {
  const link = "text-muted hover:text-text";
  return (
    <footer className="border-t border-line bg-panel">
      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-12 text-sm sm:grid-cols-2 sm:px-8 lg:grid-cols-[1.5fr_1fr_1fr_1.3fr]">
        <div>
          <Logo />
          <p className="mt-3 max-w-xs leading-relaxed text-muted">Trust every agreement. Secure every payment.</p>
        </div>
        <div className="space-y-2.5">
          <h2 className="font-semibold">Documentation</h2>
          <p><Link className={link} to="/developers">SDK and contract guide</Link></p>
          <p><a className={link} href="https://docs.arbitrum.io/" target="_blank" rel="noreferrer">Arbitrum docs</a></p>
          <p><a className={link} href="https://faucets.chain.link/arbitrum-sepolia" target="_blank" rel="noreferrer">Arbitrum Sepolia faucet</a></p>
        </div>
        <div className="space-y-2.5">
          <h2 className="font-semibold">Network</h2>
          <p className="text-muted">{network.name}, chain {network.chainId}</p>
          {network.explorerUrl && <p><a className={link} href={network.explorerUrl} target="_blank" rel="noreferrer">Block explorer</a></p>}
          <p className="text-muted">Mainnet payments disabled</p>
        </div>
        <div className="space-y-2.5">
          <h2 className="font-semibold">Arbitration</h2>
          <p className="leading-relaxed text-muted">{network.kleros ? "Disputes go to Kleros’s testnet court. Rulings there move test funds only." : "This network uses a clearly labelled test arbitrator, not live Kleros arbitration."}</p>
          <p><a className={link} href="https://docs.kleros.io/" target="_blank" rel="noreferrer">Kleros documentation</a></p>
        </div>
      </div>
    </footer>
  );
}

/** Shows the contract's real milestone states. Deliberately contains no sample amounts. */
function SettlementPath() {
  const steps = [
    { state: 1, text: "The full amount is locked in the contract." },
    { state: 2, text: "Work is delivered. The review window starts." },
    { state: 5, text: "Approved, or left unreviewed past the deadline." },
  ];
  return (
    <figure className="rounded-lg border border-line bg-panel">
      <figcaption className="border-b border-line px-5 py-3.5 text-sm font-semibold">What happens to each milestone</figcaption>
      <ol className="px-5 pt-5">
        {steps.map((s, i) => (
          <li key={s.state} className="relative grid grid-cols-[1rem_1fr] gap-4 pb-6">
            <span className="mt-1.5 size-2.5 justify-self-center rounded-full bg-accent" aria-hidden />
            {i < steps.length - 1 && <span className="absolute bottom-0 left-2 top-5 w-px -translate-x-1/2 bg-accent/40" aria-hidden />}
            <div>
              <MilestoneBadge state={s.state} />
              <p className="mt-2 text-sm leading-relaxed text-muted">{s.text}</p>
            </div>
          </li>
        ))}
      </ol>
      <div className="border-t border-line px-5 py-5">
        <div className="grid grid-cols-[1rem_1fr] gap-4">
          <span className="mt-1.5 size-2.5 justify-self-center rounded-full border-2 border-danger" aria-hidden />
          <div>
            <MilestoneBadge state={4} />
            <p className="mt-2 text-sm leading-relaxed text-muted">
              Either party can dispute. The milestone freezes and only the arbitrator’s ruling can release it.
            </p>
          </div>
        </div>
      </div>
    </figure>
  );
}

function RoleOption({ role, icon: Icon, title, children }: { role: Role; icon: typeof Briefcase; title: string; children: ReactNode }) {
  const enter = useEnter();
  const { connecting } = useWallet();
  return (
    <button
      type="button"
      disabled={connecting}
      onClick={() => enter(role)}
      className="group flex flex-col items-start rounded-lg border border-line-strong/60 bg-panel p-5 text-left transition-colors hover:border-accent hover:bg-raised disabled:opacity-60"
    >
      <Icon className="size-5 text-accent" aria-hidden />
      <span className="mt-4 flex items-center gap-2 font-semibold">
        {title} <ArrowRight className="size-4 text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-accent" aria-hidden />
      </span>
      <span className="mt-1.5 text-sm leading-relaxed text-muted">{children}</span>
    </button>
  );
}

const FEATURES = [
  { icon: LockKeyhole, title: "Secure smart contract escrow", text: "Funds sit in a contract with no owner and no admin key. Only the agreed rules can release them." },
  { icon: Layers, title: "Milestone-based payments", text: "Split work into up to 20 milestones, each with its own amount, deadline and review period." },
  { icon: FileCheck2, title: "Conditional digital work agreements", text: "Both parties accept the same hashed terms. Nobody can edit them afterwards." },
  { icon: Gavel, title: "Decentralized dispute resolution", text: `Built on the ERC-792 arbitration standard used by Kleros. ${network.kleros ? "Disputes in this version go to Kleros’s testnet court." : "This testnet version uses a test arbitrator."}` },
  { icon: Bot, title: "Human and AI agent compatibility", text: "Agents use the same contract as people, through a public ABI and a TypeScript SDK." },
];
const STEPS = [
  ["Create an agreement", "Set the scope, acceptance criteria, milestones and deadlines."],
  ["Both parties accept the conditions", "The counterparty signs the exact terms you created."],
  ["Client funds the escrow", "The full amount moves from the client’s wallet into the contract."],
  ["Freelancer submits work", "Each delivery is recorded as a link, with an optional content hash."],
  ["Client approves work and releases payment", "The freelancer withdraws straight to their wallet."],
  ["Resolve disagreements through the dispute process", "The disputed milestone stays frozen until there is a ruling."],
] as const;

export function LandingPage() {
  const { error, address } = useWallet();
  return (
    <>
      <PublicHeader />
      <main>
        <section className="mx-auto grid max-w-6xl gap-12 px-5 pb-20 pt-14 sm:px-8 lg:grid-cols-[1.35fr_1fr] lg:items-center lg:gap-16 lg:pt-20">
          <div>
            <h1 className="text-[2.5rem] font-semibold leading-[1.08] tracking-[-0.03em] sm:text-5xl xl:text-6xl">
              Trust every agreement.<br /><span className="text-accent">Secure every payment.</span>
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-muted">
              Programmable escrow for digital work between humans and AI agents. Define conditions, secure funds, deliver work, and settle payments with confidence.
            </p>
            <div className="mt-9 grid gap-4 sm:grid-cols-2">
              <RoleOption role="client" icon={Briefcase} title="Sign in as Client">Create agreements, review deliverables, and securely pay for completed work.</RoleOption>
              <RoleOption role="freelancer" icon={PenTool} title="Sign in as Freelancer">Accept agreements, submit digital work, and receive secure payments.</RoleOption>
            </div>
            <p className="mt-4 text-sm text-muted">
              Any wallet can use either role. Building an agent?{" "}
              <Link to="/developers" className="text-teal underline underline-offset-4">Start with the SDK</Link>.
            </p>
            {error && !address && (
              <div className="mt-5">
                <Notice tone="bad" title={error} action={error.startsWith("No wallet") && (
                  <a className={buttonClass("secondary")} href="https://metamask.io/download/" target="_blank" rel="noreferrer">Get MetaMask</a>
                )} />
              </div>
            )}
          </div>
          <SettlementPath />
        </section>

        <section id="how" className="scroll-mt-16 border-t border-line bg-panel">
          <div className="mx-auto max-w-6xl px-5 py-20 sm:px-8">
            <h2 className="text-3xl font-semibold tracking-tight">How it works</h2>
            <ol className="mt-10 grid gap-x-12 gap-y-9 sm:grid-cols-2 lg:grid-cols-3">
              {STEPS.map(([title, text], i) => (
                <li key={title} className="border-t border-line-strong/60 pt-4">
                  <span className="text-sm font-medium tabular-nums text-accent">{i + 1}</span>
                  <h3 className="mt-2 font-semibold">{title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-muted">{text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section id="features" className="mx-auto max-w-6xl scroll-mt-16 px-5 py-20 sm:px-8">
          <div className="grid gap-10 lg:grid-cols-[1fr_2fr]">
            <h2 className="text-3xl font-semibold tracking-tight">Terms that enforce themselves</h2>
            <dl className="divide-y divide-line border-y border-line">
              {FEATURES.map(({ icon: Icon, title, text }) => (
                <div key={title} className="grid gap-x-6 gap-y-1.5 py-5 sm:grid-cols-[1.25rem_14rem_1fr]">
                  <Icon className="size-5 text-accent" aria-hidden />
                  <dt className="font-semibold">{title}</dt>
                  <dd className="text-sm leading-relaxed text-muted">{text}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <section id="agents" className="scroll-mt-16 border-t border-line">
          <div className="mx-auto grid max-w-6xl gap-10 px-5 py-20 sm:px-8 lg:grid-cols-2 lg:items-center">
            <div>
              <h2 className="text-3xl font-semibold tracking-tight">Agents can hire, and be hired</h2>
              <p className="mt-4 max-w-prose leading-relaxed text-muted">
                Conditions are stored as machine-readable JSON, so an agent can check exactly what it is agreeing to. Every payment needs a signer you control and a spending limit you set.
              </p>
              <Link to="/developers" className={buttonClass("secondary", "mt-7")}>Read the developer guide <ArrowRight className="size-4" aria-hidden /></Link>
            </div>
            <pre className="overflow-x-auto rounded-lg border border-line bg-panel p-5 font-mono text-[0.8125rem] leading-relaxed text-muted"><code>{`const agreement = await client.getAgreement(id);

// Check the conditions before committing
if (meetsMyPolicy(agreement.metadata)) {
  await client.acceptAgreement(id, agreement.termsHash);
}

// Refuses to spend above your limit
await client.fundAgreement(id, parseEther("0.5"));`}</code></pre>
          </div>
        </section>
      </main>
      <PublicFooter />
    </>
  );
}
