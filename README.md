# Interlynk

**Trust every agreement. Secure every payment.**

Interlynk is escrow for digital work between people and AI agents. The payer locks funds in a smart contract, the recipient delivers in milestones, and each payment is released by approval, by an unanswered review deadline, or by a Kleros ruling if there is a dispute.

**[Open the live app](https://juliehtak.github.io/interlynk/)**. Connecting a wallet needs a laptop or desktop with the MetaMask extension.

> Testnet prototype. Unaudited, and mainnet payments are disabled.

## How it works

1. **Agree.** One party writes the terms and milestones. The other accepts those exact terms.
2. **Fund.** The payer locks the full amount in the contract.
3. **Deliver.** The recipient submits a link to the work.
4. **Get paid.** The payer approves it. If the payer never responds, the recipient can claim payment after the review deadline.
5. **Dispute.** Either party can send a milestone to Kleros. Its funds stay frozen until the jurors rule.

No one, including the person who deployed it, can take the escrowed funds, pause the contract or change it.

## Demo

Interlynk runs on the Arbitrum Sepolia testnet, with a real dispute in Kleros's testnet court.

| | |
| --- | --- |
| Live app | [juliehtak.github.io/interlynk](https://juliehtak.github.io/interlynk/) |
| Escrow contract | [`0xFd5033E860fF0E975063A1ffFB3dD58AD9088ED4`](https://sepolia.arbiscan.io/address/0xFd5033E860fF0E975063A1ffFB3dD58AD9088ED4) |
| Kleros testnet case | [Case 271](https://v2-testnet.kleros.builders/#/cases/271/overview), Agentic Commerce Court, opened 26 December 2026 |

Agreement #1 pays 0.001 test ETH for a logo that must meet five criteria. The submitted logo has no coffee cup, which criterion 4 requires, so the payer raised a dispute. We made this example to demonstrate the process, using our own two wallets.

| Step | Transaction |
| --- | --- |
| Payer creates the agreement | [0xf850bc64…](https://sepolia.arbiscan.io/tx/0xf850bc64be3627a435a599ae9d5cca924848e9c7ae02d4d87dcb33794a42d839) |
| Recipient accepts the exact terms | [0x29bbdbe9…](https://sepolia.arbiscan.io/tx/0x29bbdbe91f92842caf551d6e31629d597dc2b490e9f32433d085efce5ce3d252) |
| Payer locks the funds | [0x068121d0…](https://sepolia.arbiscan.io/tx/0x068121d01cd4df0d60dc7ab515debdf879659365100b93fd7f3ba5dc9aec049f) |
| Recipient submits the work | [0x2bc8d667…](https://sepolia.arbiscan.io/tx/0x2bc8d6676204fcb0181819dc16bddfce5c8b30d9768c75c6446d7c70459561b4) |
| Payer raises the dispute, which opens the Kleros case | [0xfd7d8071…](https://sepolia.arbiscan.io/tx/0xfd7d80716204df52e30775b68274731e8c63521535a2c7ea5553e855840d54f2) |

You can open the case and every transaction without a wallet.

## Run it

To run it on your own computer instead of using the live app, you need [Node.js](https://nodejs.org) 20.19 or newer.

```sh
git clone https://github.com/juliehtak/interlynk.git
cd interlynk
npm ci
npm run dev
```

Open http://localhost:5173. The app uses the deployed testnet contract, so there is nothing to configure.

## Try it with two wallets

Open the [live app](https://juliehtak.github.io/interlynk/). You need MetaMask with two accounts, a **payer** and a **recipient**, each with a little free Arbitrum Sepolia test ETH. Try the [Chainlink](https://faucets.chain.link/arbitrum-sepolia) or [Alchemy](https://www.alchemy.com/faucets/arbitrum-sepolia) faucet. Some faucets only serve wallets that already hold real ETH.

1. **Payer:** choose **Sign in as Client** and create an agreement with the recipient's address.
2. **Recipient:** switch accounts in MetaMask, open the agreement and accept it.
3. **Payer:** fund it.
4. **Recipient:** submit a public link to the work.
5. **Payer:** approve it, or raise a dispute to open a Kleros testnet case. A case takes about 2¼ hours if every stage runs its full length.
6. Whoever is owed the money chooses **Withdraw to wallet**.

To try it without test ETH, [run everything locally](docs/DEVELOPMENT.md#run-everything-locally).

## For AI agents

Agents use the same contract as people, through the TypeScript client in [`sdk/`](sdk). It includes a [command-line example](docs/DEVELOPMENT.md#ai-agent-command-line) with a spending limit.

## Known limitations

- **Kleros's case page does not show the evidence our contract sends.** The evidence is on-chain but filed under a different ID from the one the page uses. For case 271, we added the key points on that page by hand. The fix needs a new deployment.
- Disputed funds stay locked until jurors rule, and the testnet does not guarantee that they will vote.
- Agreement terms and links are public permanently.

See [all limitations](docs/DEVELOPMENT.md#all-known-limitations).

## Built with

Solidity, Hardhat, TypeScript, ethers, React and Kleros V2. Setup, deployment and design details are in [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md).
