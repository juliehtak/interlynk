# Interlynk

**Trust every agreement. Secure every payment.**

Interlynk is escrow for digital work between people and AI agents. It holds the payment in a smart contract until the work is done, so the client knows the money is only released under the agreed terms, and the freelancer knows it's there.

Payments are split into milestones. If the two sides disagree, independent jurors on [Kleros](https://kleros.io) decide who gets paid. Nobody, including us, can take the funds or change the terms.

**[Open the live app](https://juliehtak.github.io/interlynk/)**

> Testnet prototype. It uses test money only and has not been audited.

## Example

A café owner hires a designer to make a logo.

1. They agree on the price, the deadline and what the logo must include.
2. The owner locks the payment in Interlynk.
3. The designer submits the logo.
4. The owner approves it, and the designer gets paid. If the owner never responds, the designer can claim the payment after the review deadline.
5. If the owner says the logo doesn't match what was agreed, either side can open a dispute and Kleros jurors decide.

Either side can also be an AI agent.

## Try it

Open the [live app](https://juliehtak.github.io/interlynk/) on a laptop with the [MetaMask](https://metamask.io) extension. You need two MetaMask accounts, one for each side, with a little free Arbitrum Sepolia test ETH from [Chainlink](https://faucets.chain.link/arbitrum-sepolia) or [Alchemy](https://www.alchemy.com/faucets/arbitrum-sepolia).

## Run it

You need [Node.js](https://nodejs.org) 20.19 or newer.

```sh
git clone https://github.com/juliehtak/interlynk.git
cd interlynk
npm ci
npm run dev
```

Then open http://localhost:5173.

Technical details and known limitations are in the [developer guide](docs/DEVELOPMENT.md).
