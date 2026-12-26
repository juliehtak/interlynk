# Development

Setup, deployment and design details. For a short description, see the [README](../README.md). Deployed addresses are in [PROGRESS.md](../PROGRESS.md).

## Commands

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

Use `npm ci`, not `npm install`, to get exactly the locked dependency versions. Never copy `node_modules` between computers.

`.env` is not in Git. Only deployment and the agent command line need it. Run `cp .env.example .env` and fill it in on the computer that needs it. Do not send keys through Git, email or chat.

## Set up a new Mac

Install [Homebrew](https://brew.sh), then:

```sh
brew install git node@24
```

```sh
echo "export PATH=\"$(brew --prefix node@24)/bin:\$PATH\"" >> ~/.zshrc && source ~/.zshrc
```

Then follow [Run it](../README.md#run-it) in the README.

## Run everything locally

Run each in its own terminal, in this order: `npm run chain`, `npm run deploy:local`, `npm run dev:local`.

To use MetaMask, add the network `http://127.0.0.1:8545` with chain ID 31337, and import two of the accounts `npm run chain` prints. Those keys are public. Never send real funds to them. After restarting the chain, clear MetaMask's activity data for those accounts.

`npm run e2e:local` runs the whole workflow from a script.

To rule on a local dispute, use **Disputes** as the deployer. That is the test arbitrator, not Kleros.

## Deploy to Arbitrum Sepolia

1. Create a new wallet used only for testing and get test ETH from one of the faucets in the README.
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

**Hosting:** `.github/workflows/publish.yml` tests, builds and publishes the app to GitHub Pages on every push to `main`. It never deploys a contract. You can also upload `dist/` to any static host. Paths are relative and routing uses the URL hash, so no server rules are needed.

## Escrow rules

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

To show a timeout, set a milestone's review period to a few minutes, submit work and wait. The recipient can then claim the payment.

## Arbitration details

| Network | Who decides |
| --- | --- |
| Arbitrum Sepolia | Kleros V2 testnet, court 8, the Agentic Commerce Court. Three jurors, expected to be AI agents |
| Chiado and local | `TestArbitrator`, where one key decides. Labelled "Test Arbitrator — Not Live Kleros Arbitration" |

A Kleros testnet case is real, but it is not a mainnet ruling and moves test funds only.

When a dispute is raised, the escrow opens the case and sends the accepted terms, the work link and the statement in the same transaction. It checks the terms against the hash both parties accepted.

What was checked on 26 December 2026 by reading Arbitrum Sepolia directly:

- 35 of the 40 most recent cases had a final ruling.
- Court 8 periods: evidence 15 minutes, hidden voting 45, vote reveal 30, appeal 45. Fee for three jurors: 0.00081 ETH.
- `npm run check:kleros` opened a case against an in-memory copy of the real contracts.

Settings and juror question: `scripts/kleros.cjs`. Addresses: [Kleros documentation](https://docs.kleros.io/reference/contracts/deployment-addresses).

Chiado was not used because its Kleros contracts showed no evidence of delivering rulings.

## Remaining steps for Kleros V1 on Gnosis Mainnet

1. Choose the arbitrator. The documented V1 court on Gnosis is `xKlerosLiquid` at `0x9C1dA9A04925bDfDedf0f6421bC7EEa8305F9002`. The documentation lists no V2 gateway for Gnosis Mainnet.
2. Confirm the address, court and fee with Kleros. Choose a court ID and juror count, encode them as `ARBITRATOR_EXTRA_DATA`, and check `arbitrationCost`.
3. Publish an ERC-1497 meta-evidence file that states the question and the ruling options (1 payer, 2 recipient), and set `META_EVIDENCE_URI`.
4. Publish evidence as ERC-1497 JSON files on IPFS. The prototype stores plain links, which the Kleros court interface may not display.
5. Decide on appeals. The escrow has no appeal function, so a first ruling would be final.
6. Decide who pays fees. Today the party raising the dispute pays and is not reimbursed.
7. Run disputes on a testnet with live jurors, get an independent audit, then enable chain 100 in `sdk/networks.ts` and `scripts/deploy.cjs`.

## AI agent command line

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

## All known limitations

- **Evidence is hidden on Kleros's case page.** The deployed contract files evidence under the Kleros case number, but that page looks it up under a different ID the contract also sends. The evidence is on-chain and in Kleros's index, but the Evidence tab does not show it. Until a corrected contract is deployed, add the key points on that tab by hand, as was done for case 271. Evidence sent from Interlynk has the same problem.
- Unaudited. Do not use it with real funds.
- Funds in a dispute stay locked until the arbitrator rules. Kleros's testnet gives no guarantee that jurors will vote, and test arbitrator rulings depend on one key.
- The Kleros testnet contracts can be upgraded by Kleros. If its evidence contract stopped working, new disputes would fail until a new escrow is deployed.
- Work links must be public, or jurors cannot open them.
- Agreement terms, links and notes are public on-chain, permanently.
- Human and AI Agent labels are self-declared and not verified.
- Deliverables are links with optional hashes. Interlynk does not store files or check that a link still works.
- Anyone can create an agreement that names your wallet. It has no effect unless you accept it. The app lists your latest 100.
- History comes from a public RPC. A busy contract would need an indexer.
- Funding covers the full amount in one deposit, in the network's native currency only.
- Only MetaMask-style browser wallets are supported.
