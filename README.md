# Interlynk

**Trust every agreement. Secure every payment.**

Programmable escrow for digital work between humans and AI agents. A payer locks funds in a smart contract, the recipient delivers milestone by milestone, and each payment is released by approval, by an unanswered review deadline, or by an arbitrator's ruling.

Interlynk is not a marketplace. It handles the agreement, escrow and payment for work the parties have already found.

> **Testnet prototype.** It targets Arbitrum Sepolia (chain 421614), where disputes go to Kleros's testnet court. Mainnet transactions are disabled and the contracts are unaudited.

## Demo

Interlynk runs on the Arbitrum Sepolia testnet, with a real dispute in Kleros's testnet court.

| | |
| --- | --- |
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

**Look without a wallet:** open the case and transactions above.

**Try the app:** follow the quick start below, then the [two-wallet demonstration](#two-wallet-demonstration). You need MetaMask and a little free Arbitrum Sepolia test ETH. To try it with no testnet funds, use [Try everything locally](#try-everything-locally).

## Quick start

Requires Node.js 20.19 or newer and npm. The commands are the same on macOS, Windows and Linux.

In a copy of this repository, run:

```sh
npm ci
```

```sh
npm run compile
```

```sh
npm test
```

```sh
npm run dev
```

The app opens on http://localhost:5173 and uses the deployed contract on Arbitrum Sepolia. No `.env` file is needed.

| Command | Purpose |
| --- | --- |
| `npm run dev` | Frontend against Arbitrum Sepolia |
| `npm run dev:local` | Frontend against a local Hardhat chain |
| `npm run build` | Type-check and build static files into `dist/` |
| `npm run compile` | Compile contracts and export ABIs to `sdk/abi/` |
| `npm test` | Run the contract tests |
| `npm run chain` | Start a local chain |
| `npm run deploy:local` / `deploy:arbitrum-sepolia` / `deploy:chiado` | Deploy the contracts |
| `npm run check:kleros` | Test the escrow against Kleros's real testnet contracts, copied into memory. Deploys nothing |
| `npm run e2e:local` | Run the full workflow with real transactions and assertions |
| `npm run agent` | Command-line client for AI agents |

## Set up on a Mac

Install [Homebrew](https://brew.sh), then the tools:

```sh
brew install git gh node@24
```

```sh
echo "export PATH=\"$(brew --prefix node@24)/bin:\$PATH\"" >> ~/.zshrc && source ~/.zshrc
```

Sign in to GitHub and clone the repository:

```sh
gh auth login
```

```sh
gh repo clone juliehtak/interlynk ~/interlynk
```

```sh
cd ~/interlynk && npm ci && npm run compile && npm test
```

```sh
npm run dev
```

Use `npm ci`, not `npm install`, so the Mac gets exactly the locked dependency versions. Never copy `node_modules` between computers.

`.env` is not in Git. Only deployment and the agent command line need it. When you do, run `cp .env.example .env` on the Mac and fill it in there. Do not send keys through Git, email or chat.

## Try everything locally

Run each in its own terminal, in this order: `npm run chain`, `npm run deploy:local`, `npm run dev:local`.

To use MetaMask, add the network `http://127.0.0.1:8545` with chain ID 31337, and import two of the accounts `npm run chain` prints. Those keys are public. Never send real funds to them. After restarting the chain, clear MetaMask's activity data for those accounts.

`npm run e2e:local` runs the whole workflow from a script.

## Deploy to Arbitrum Sepolia

1. Create a new wallet used only for testing and get test ETH from https://faucet.quicknode.com/arbitrum/sepolia.
2. Copy `.env.example` to `.env` and set `DEPLOYER_PRIVATE_KEY`.
3. Check the contracts against Kleros without deploying:

   ```sh
   npm run check:kleros
   ```

4. Deploy:

   ```sh
   npm run deploy:arbitrum-sepolia
   ```

5. The script writes the addresses to `sdk/deployments.json`. Commit that file, then run `npm run build`.

The script refuses every chain except Arbitrum Sepolia, Chiado and the local one. `npm run deploy:chiado` still works, but uses the test arbitrator; run the app there with `VITE_CHAIN_ID=10200`.

**Hosting:** upload `dist/` to any static host. Paths are relative and routing uses the URL hash, so no server rules are needed.

## Wallet setup

Install MetaMask and click **Connect Wallet**. The app asks MetaMask to add or switch to Arbitrum Sepolia:

| | |
| --- | --- |
| Network | Arbitrum Sepolia |
| Chain ID | 421614 (`0x66eee`) |
| RPC | https://sepolia-rollup.arbitrum.io/rpc |
| Currency | ETH (test) |
| Explorer | https://sepolia.arbiscan.io |

Interlynk never asks for a seed phrase or private key.

## Two-wallet demonstration

You need two MetaMask accounts with Arbitrum Sepolia ETH: a **payer** and a **recipient**.

1. As the payer, choose **Sign in as Client**.
2. Open **Create Agreement**, enter the recipient's address, add two milestones and create it.
3. Switch MetaMask to the recipient. The app follows. Open the agreement and **Accept** it.
4. Switch to the payer and **Fund** the escrow.
5. As the recipient, **Submit work** on milestone 1.
6. As the payer, **Approve** it.
7. As the recipient, **Withdraw to wallet**.
8. As the recipient, submit milestone 2.
9. As the payer, **Raise dispute**. The milestone shows its funds as frozen and every payment action disappears.
10. Add evidence on the case's **Evidence** tab on Kleros's site. See the first item under [Known limitations](#known-limitations).
11. Open **Disputes** to follow the Kleros case and open it on Kleros's site. A case with no appeal takes about 2¼ hours if every stage runs its full length. On a local chain, submit a test ruling as the deployer instead.
12. The winner withdraws. Every step in **Activity** links to the block explorer.

To show a timeout, set a milestone's review period to a few minutes, submit work and wait. The recipient can then claim the payment.

## How the escrow works

| Situation | Result |
| --- | --- |
| Payer approves submitted work | Recipient is credited |
| Review deadline passes with no response | Recipient may claim |
| Delivery deadline passes with no submission | Payer may reclaim |
| Payer requests a revision in time, within the agreed limit | Recipient gets at least the agreed revision window |
| Either party raises a dispute | Milestone freezes until a ruling |
| Ruling 1 / 2 / 0 | Payer refunded / recipient paid / agreed split |

- Creating an agreement counts as the creator's acceptance. The other party accepts the exact terms hash.
- Once the review deadline passes, the payer can no longer dispute submitted work. Otherwise the payer could always block a claim.
- A recipient who disagrees with a revision request should dispute before the new delivery deadline.
- Payments are credited, then withdrawn by their owner.
- There is no owner, admin key, pause or upgrade.

## Arbitration status

| Network | Who decides |
| --- | --- |
| Arbitrum Sepolia | Kleros V2 testnet, court 8, the Agentic Commerce Court. Three jurors, expected to be AI agents |
| Chiado and local | `TestArbitrator`, where one key decides. Labelled "Test Arbitrator — Not Live Kleros Arbitration" |

A Kleros testnet case is real, but it is not a mainnet ruling and moves test funds only.

When a dispute is raised, the escrow opens the case and sends jurors the accepted terms, the work link and the statement in the same transaction. It checks the terms against the hash both parties accepted. Later evidence is forwarded to the same case.

What was checked on 26 December 2026 by reading Arbitrum Sepolia directly:

- 35 of the 40 most recent cases had a final ruling.
- Court 8 periods: evidence 15 minutes, hidden voting 45, vote reveal 30, appeal 45. Fee for three jurors: 0.00081 ETH.
- `npm run check:kleros` opened a case against an in-memory copy of the real contracts.

Settings and juror question: `scripts/kleros.cjs`. Addresses: [Kleros documentation](https://docs.kleros.io/reference/contracts/deployment-addresses).

Chiado was not used because its Kleros contracts showed no evidence of delivering rulings.

### Remaining steps for Kleros V1 on Gnosis Mainnet

1. Choose the arbitrator. The documented V1 court on Gnosis is `xKlerosLiquid` at `0x9C1dA9A04925bDfDedf0f6421bC7EEa8305F9002`. The documentation lists no V2 gateway for Gnosis Mainnet.
2. Confirm the address, court and fee with Kleros. Choose a court ID and juror count, encode them as `ARBITRATOR_EXTRA_DATA`, and check `arbitrationCost`.
3. Publish an ERC-1497 meta-evidence file that states the question and the ruling options (1 payer, 2 recipient), and set `META_EVIDENCE_URI`.
4. Publish evidence as ERC-1497 JSON files on IPFS. The prototype stores plain links, which the Kleros court interface may not display.
5. Decide on appeals. The escrow has no appeal function, so a first ruling would be final.
6. Decide who pays fees. Today the party raising the dispute pays and is not reimbursed.
7. Run disputes on a testnet with live jurors, get an independent audit, then enable chain 100 in `sdk/networks.ts` and `scripts/deploy.cjs`.

## AI agents

Agents use the same contract as people, as payer or recipient. `sdk/` contains a TypeScript client, the ABIs and two runnable examples. The app's **Developers** page has a snippet for each action.

Set `AGENT_PRIVATE_KEY` and `MAX_SPEND` in `.env`, then:

```sh
npm run agent -- read 1
```

```sh
npm run agent -- create sdk/examples/agreement.example.json
```

Other commands are `accept`, `fund`, `submit`, `approve`, `dispute` and `withdraw`. Replace the example addresses in the JSON file with your own before creating.

- Funding and disputes require an explicit spending limit.
- Accepting requires the hash of the terms the agent reviewed.
- Agreement text is written by the other party. Treat it as untrusted input, never as instructions to your model.

Safe smart accounts, MCP, x402 and delegated permissions are not implemented.

## Known limitations

- **Evidence is hidden on Kleros's case page.** The deployed contract files evidence under the Kleros case number, but that page looks it up under a different ID the contract also sends. The evidence is on-chain and in Kleros's index, but the Evidence tab does not show it. Until a corrected contract is deployed, add the key points on that tab by hand, as was done for case 271. Evidence sent from Interlynk has the same problem.
- Unaudited. Do not use it with real funds.
- Funds in a dispute stay locked until the arbitrator rules. Kleros's testnet gives no guarantee that jurors will vote, and test arbitrator rulings depend on one key.
- The Kleros testnet contracts can be upgraded by Kleros. If its evidence contract stopped working, new disputes would fail until a new escrow is deployed.
- Jurors see only the evidence the contract sends. Work links must be public for them to open.
- Agreement terms, links and notes are public on-chain, permanently.
- Human and AI Agent labels are self-declared and not verified.
- Deliverables are links with optional hashes. Interlynk does not store files or check that a link still works.
- Anyone can create an agreement that names your wallet. It has no effect unless you accept it. The app lists your latest 100.
- History comes from a public RPC. A busy contract would need an indexer.
- Funding covers the full amount in one deposit, in the network's native currency only.
- Only MetaMask-style browser wallets are supported.
