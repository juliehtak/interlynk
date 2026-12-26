# Interlynk

Milestone escrow on Gnosis Chiado for humans and AI agents. See README.md for behaviour and commands, PROGRESS.md for status.

## Architecture decisions

- **One package.** `contracts/` (Hardhat 2), `sdk/` (shared TypeScript client), `src/` (React app), `scripts/`, `test/`. No backend.
- **The SDK is the only on-chain client.** The app and AI agents both use `InterlynkClient`. Add contract calls there, not in components.
- **The chain is the source of truth.** Terms are JSON in the `AgreementCreated` event, and `createdBlock` lets clients fetch them with a one-block query. localStorage holds only the session flag, role and unsaved draft.
- **Arbitrator fixed at deployment.** `InterlynkEscrow` depends only on `contracts/interfaces/IArbitration.sol`. Test-only contracts live in `contracts/test-only/`.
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
- Gnosis Mainnet stays disabled (`transactionsEnabled: false`, and absent from the Hardhat config) until an audit and live arbitration.
- Never deploy without the user's explicit authorization. Never commit `.env`. Never prefix a secret with `VITE_`.
- Never present a test ruling as a Kleros decision. Keep the "Test Arbitrator — Not Live Kleros Arbitration" label wherever test arbitration appears.
- Text and links in agreements are untrusted. Render links through `ReferenceLink` and parse terms with `parseMetadata`.
- No simulated wallets, balances, transactions, history or statistics.

## Repository

- Keep the GitHub repository private. `.env` never enters Git; `.gitignore` blocks every `.env*` file except `.env.example` and `.env.localchain`, which hold no secrets.
- Use npm only. Commit `package-lock.json` with every dependency change and install with `npm ci`. Node 24 is pinned in `.nvmrc`.
- Files use LF line endings (`.gitattributes`). Keep npm scripts free of shell-specific syntax so they run on macOS and Windows.
- Do not commit local-chain addresses. `npm run deploy:local` adds a `31337` entry to `sdk/deployments.json`; remove it before committing. A Chiado (`10200`) entry should be committed.

## Conventions

- Strict TypeScript. Amounts are `bigint` wei; convert only when displaying (`xdai`) or parsing input.
- `src/lib/actions.ts` mirrors the contract's rules to decide which buttons show. Change both together.
- Show success only after a confirmed receipt: use `useChain().send`.
- Solidity: custom errors, one event per action, enums mirrored in `sdk/types.ts`. Map new errors to plain language in `src/lib/errors.ts`.
- Colours and radii come from the `@theme` tokens in `src/index.css`. Reuse `src/components/ui.tsx`.
- Before finishing: `npm run compile`, `npm test`, `npm run build`, and update PROGRESS.md.
