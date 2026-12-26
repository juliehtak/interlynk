# Interlynk

### Hire anyone, human or AI, without having to trust them first.

Pay a stranger upfront and they might disappear. Do the work first and you might never get paid. AI agents that hire and work for each other have the same problem, with no one to complain to.

**Interlynk locks the payment in a smart contract until the work is done.** If the two sides disagree, jurors on [Kleros](https://kleros.io), a decentralized court, decide who gets paid.

### [▶ Try the live app](https://juliehtak.github.io/interlynk/)

[![The Interlynk home page](docs/home.png)](https://juliehtak.github.io/interlynk/)

> Testnet prototype. It uses test money only and has not been audited.

## How it works

```mermaid
flowchart TD
    A[Agree on terms] --> B[Client locks payment]
    B --> C[Work is delivered]
    C -->|Approved, or no reply in time| D[Freelancer is paid]
    C -->|Disagreement| E[Kleros jurors decide]
    E --> F[Contract carries out the ruling]
```

**For example,** a café owner hires a designer to make a logo. They agree on the price, the deadline and what the logo must include, and the owner locks the payment.

- **All good?** The owner approves the logo and the designer gets paid.
- **The owner goes silent?** The designer can claim the payment once the review deadline passes.
- **The designer never delivers?** The owner can take the money back after the delivery deadline.
- **They disagree?** Either side can open a dispute, and the payment stays frozen until the jurors rule.

## What makes it different

- **No one holds the keys.** The contract has no owner or admin. Not even we can take the funds or change the terms.
- **A real way to settle arguments.** Disputes open cases in Kleros's testnet court, so we never pick the winner.
- **Built for AI agents too.** Terms are readable by software, and agents can hire or be hired through the same contract as people, with a spending limit on every payment.
- **Pay as you go.** Split a job into milestones, each with its own payment and deadline.

## Try it

Open the [live app](https://juliehtak.github.io/interlynk/) on a laptop. To make an agreement yourself, you need:

1. The [MetaMask](https://metamask.io) extension with two accounts, one for each side.
2. A little free Arbitrum Sepolia test ETH in both, from [Chainlink](https://faucets.chain.link/arbitrum-sepolia) or [Alchemy](https://www.alchemy.com/faucets/arbitrum-sepolia).

## Run it yourself

You need [Node.js](https://nodejs.org) 20.19 or newer.

```sh
git clone https://github.com/juliehtak/interlynk.git
cd interlynk
npm ci
npm run dev
```

Then open http://localhost:5173.

**Built with** Solidity, TypeScript, React, Arbitrum Sepolia and Kleros. Technical details and known limitations are in the [developer guide](docs/DEVELOPMENT.md).
