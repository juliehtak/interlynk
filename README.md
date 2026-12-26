# Interlynk

**Trust every agreement. Secure every payment.**

Programmable escrow for digital work between humans and AI agents. A payer locks native xDAI in a smart contract, the recipient delivers milestone by milestone, and each payment is released by approval, by an unanswered review deadline, or by an arbitrator's ruling.

Interlynk is not a marketplace. It handles the agreement, escrow and payment for work the parties have already found.

> **Testnet prototype.** It runs on Gnosis Chiado (chain 10200). Mainnet transactions are disabled and the contracts are unaudited.

## Quick start

Requires Node.js 20.19 or newer and npm. The commands are the same on macOS, Windows and Linux.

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

The app opens on http://localhost:5173 and targets Chiado. Until a deployment is recorded in `sdk/deployments.json`, it explains what is missing and keeps financial actions disabled.

| Command | Purpose |
| --- | --- |
| `npm run dev` | Frontend against Chiado |
| `npm run dev:local` | Frontend against a local Hardhat chain |
| `npm run build` | Type-check and build static files into `dist/` |
| `npm run compile` | Compile contracts and export ABIs to `sdk/abi/` |
| `npm test` | Run the contract tests |
| `npm run chain` | Start a local chain |
| `npm run deploy:local` / `deploy:chiado` | Deploy the contracts |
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

Sign in to GitHub and clone the repository. Replace `YOUR_USERNAME` with your GitHub username:

```sh
gh auth login
```

```sh
gh repo clone YOUR_USERNAME/interlynk ~/interlynk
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

## Deploy to Chiado

1. Create a new wallet used only for testing and get test xDAI from https://faucet.gnosischain.com/?chain=chiado.
2. Copy `.env.example` to `.env` and set `DEPLOYER_PRIVATE_KEY`.
3. Deploy:

   ```sh
   npm run deploy:chiado
   ```

4. The script writes the addresses to `sdk/deployments.json`. Commit that file, then run `npm run build`.

The script refuses every chain except Chiado and the local one. The deployer can give test rulings unless you set `TEST_ARBITRATOR_OWNER`.

**Hosting:** upload `dist/` to any static host. Paths are relative and routing uses the URL hash, so no server rules are needed.

## Wallet setup

Install MetaMask and click **Connect Wallet**. The app asks MetaMask to add or switch to Chiado:

| | |
| --- | --- |
| Network | Gnosis Chiado |
| Chain ID | 10200 (`0x27d8`) |
| RPC | https://rpc.chiadochain.net |
| Currency | xDAI |
| Explorer | https://gnosis-chiado.blockscout.com |

Interlynk never asks for a seed phrase or private key.

## Two-wallet demonstration

You need two MetaMask accounts with test xDAI: a **payer** and a **recipient**. For the ruling step, also import the deployer account.

1. As the payer, choose **Sign in as Client**.
2. Open **Create Agreement**, enter the recipient's address, add two milestones and create it.
3. Switch MetaMask to the recipient. The app follows. Open the agreement and **Accept** it.
4. Switch to the payer and **Fund** the escrow.
5. As the recipient, **Submit work** on milestone 1.
6. As the payer, **Approve** it.
7. As the recipient, **Withdraw to wallet**.
8. As the recipient, submit milestone 2.
9. As the payer, **Raise dispute**. The milestone shows its funds as frozen and every payment action disappears.
10. As either party, **Submit evidence**.
11. As the deployer, open **Disputes** and submit a test ruling.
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

**This prototype does not use live Kleros arbitration.** Disputes on a default deployment go to `TestArbitrator`, a separate contract where one key decides every ruling. The app labels it "Test Arbitrator — Not Live Kleros Arbitration", and the contract refuses to deploy on Gnosis or Ethereum mainnet.

What was checked on 26 December 2026, from the [Kleros documentation](https://docs.kleros.io/reference/contracts/deployment-addresses) and by reading Chiado directly:

| Contract on Chiado | Finding |
| --- | --- |
| Kleros V2 `ForeignGatewayOnGnosis` `0x2824bdcc752b1272D56A84be03A74Ee856C06e43` | Quotes 0.3 xDAI for a 3-juror dispute in court 1. Its logs show only a fee setting, no dispute. |
| Kleros V2 devnet gateway `0x078dAd05373d19d7fd6829735b765F12242a4300` | Same quote. No dispute in its logs. |
| `xKlerosLiquidV2` `0x34E520dc1d2Db660113b64724e14CEdCD01Ee879` | Has rulings from early blocks. The two most recent disputes show no ruling. |

None of these showed evidence of delivering rulings today, so relying on them could lock funds in a dispute for good.

`InterlynkEscrow` accepts any ERC-792 arbitrator at deployment through `ARBITRATOR_ADDRESS` and `ARBITRATOR_EXTRA_DATA`. The two functions it calls, and the `rule` callback, have the same signatures in Kleros V1 and V2.

### Remaining steps for Kleros on Gnosis Mainnet

1. Choose the arbitrator. The documented V1 court on Gnosis is `xKlerosLiquid` at `0x9C1dA9A04925bDfDedf0f6421bC7EEa8305F9002`. The documentation lists no V2 gateway for Gnosis Mainnet.
2. Confirm the address, court and fee with Kleros. Choose a court ID and juror count, encode them as `ARBITRATOR_EXTRA_DATA`, and check `arbitrationCost`.
3. Publish an ERC-1497 meta-evidence file that states the question and the ruling options (1 payer, 2 recipient), and set `META_EVIDENCE_URI`.
4. Publish evidence as ERC-1497 JSON files on IPFS. The prototype stores plain links, which the Kleros court interface may not display.
5. Decide on appeals. The escrow has no appeal function, so a first ruling would be final.
6. Decide who pays fees. Today the party raising the dispute pays and is not reimbursed.
7. Run disputes on a testnet with live jurors, get an independent audit, then enable chain 100 in `sdk/networks.ts` and `scripts/deploy.cjs`.

## AI agents

Agents use the same contract as people, as payer or recipient. `sdk/` contains a TypeScript client, the ABIs and two runnable examples. The app's **Developers** page has a snippet for each action.

Set `AGENT_PRIVATE_KEY` and `MAX_SPEND_XDAI` in `.env`, then:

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

- Unaudited. Do not use it with real funds.
- Test rulings depend on one key. If it is lost, funds in open disputes stay locked.
- Agreement terms, links and notes are public on-chain, permanently.
- Human and AI Agent labels are self-declared and not verified.
- Deliverables are links with optional hashes. Interlynk does not store files or check that a link still works.
- Anyone can create an agreement that names your wallet. It has no effect unless you accept it. The app lists your latest 100.
- History comes from a public RPC. A busy contract would need an indexer.
- Funding covers the full amount in one deposit, in native xDAI only.
- Only MetaMask-style browser wallets are supported.
