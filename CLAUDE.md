# Interlynk

Milestone escrow on Arbitrum Sepolia for humans and AI agents, with disputes decided by Kleros's testnet court. Gnosis Chiado stays configured with the test arbitrator. See README.md for a short description, docs/DEVELOPMENT.md for behaviour and commands, PROGRESS.md for status. Keep README.md to a brief description, a general example and how to try it; no case details.

## Architecture decisions

- **One package.** `contracts/` (Hardhat 2), `sdk/` (shared TypeScript client), `src/` (React app), `scripts/`, `test/`. No backend.
- **The SDK is the only on-chain client.** The app and AI agents both use `InterlynkClient`. Add contract calls there, not in components.
- **The chain is the source of truth.** Terms are JSON in the `AgreementCreated` event, and `createdBlock` lets clients fetch them with a one-block query. localStorage holds only the session flag, role and unsaved draft.
- **Arbitrator fixed at deployment.** `InterlynkEscrow` depends only on `contracts/interfaces/`. The Kleros V2 template registry and evidence module are optional and also fixed at deployment. Test-only contracts live in `contracts/test-only/`.
- **Jurors get the terms automatically.** `raiseDispute` takes the agreement metadata, checks it against `metadataHash`, and sends it with the work link and statement as evidence. Party text goes through `JurorEvidence`, which escapes it. Never put party text in the dispute template.
- **Arbitrum block numbers.** `block.number` there is the Ethereum block. Use `_blockNumber()` for anything clients use to find logs.
- **Reads use the configured RPC, writes use the wallet.** Reads therefore stay correct when the wallet is on another network. The read provider's cache is off (`cacheTimeout: -1`), otherwise the UI shows stale state after a confirmation.
- **Hash routing and relative paths**, so `dist/` works on any static host.
- `sdk/abi/` and `sdk/deployments.json` are generated. Run `npm run compile` or a deploy script instead of editing them.

## Security requirements

- No owner, admin, pause or upgrade path in `InterlynkEscrow`.
- Escrowed funds leave only through `_settle`, which writes a terminal state. Never add a second exit.
- `Disputed` ends only through `rule`, called by the arbitrator.
- Invariant: contract balance equals `totalLocked + totalWithdrawable`. Call `expectSolvent` in any test that moves money.
- Pay out only through `withdraw`. Checks, effects, then interactions.
- Terms never change after creation. New conditions must be part of `AgreementInput` so the terms hash covers them.
- Every mainnet stays disabled (`transactionsEnabled: false` or not listed, and absent from the Hardhat config) until an audit and live arbitration.
- Never deploy without the user's explicit authorization. Never commit `.env`. Never prefix a secret with `VITE_`.
- Never present a test ruling as a Kleros decision, or a Kleros testnet case as a mainnet one. Show Kleros status only when the escrow's own arbitrator matches `NETWORKS[chainId].kleros.core`. Keep the "Test Arbitrator — Not Live Kleros Arbitration" label wherever test arbitration appears.
- Text and links in agreements are untrusted. Render links through `ReferenceLink` and parse terms with `parseMetadata`.
- No simulated wallets, balances, transactions, history or statistics.

## Repository

- The GitHub repository is public, so everything pushed is visible to anyone. Never commit personal details. `.env` never enters Git; `.gitignore` blocks every `.env*` file except `.env.example` and `.env.localchain`, which hold no secrets.
- Use npm only. Commit `package-lock.json` with every dependency change and install with `npm ci`. Node 24 is pinned in `.nvmrc`.
- Files use LF line endings (`.gitattributes`). Keep npm scripts free of shell-specific syntax so they run on macOS and Windows.
- Do not commit local-chain addresses. `npm run deploy:local` adds a `31337` entry to `sdk/deployments.json`; remove it before committing. Arbitrum Sepolia (`421614`) and Chiado (`10200`) entries should be committed.

## Conventions

- Strict TypeScript. Amounts are `bigint` wei; convert only when displaying (`money`, which names the network's currency) or parsing input.
- `src/lib/actions.ts` mirrors the contract's rules to decide which buttons show. Change both together.
- Show success only after a confirmed receipt: use `useChain().send`.
- Solidity: custom errors, one event per action, enums mirrored in `sdk/types.ts`. Map new errors to plain language in `src/lib/errors.ts`.
- Colours and radii come from the `@theme` tokens in `src/index.css`. Reuse `src/components/ui.tsx`.
- Before finishing: `npm run compile`, `npm test`, `npm run build`, `npm run check:kleros` after a contract or Kleros change, and update PROGRESS.md.
