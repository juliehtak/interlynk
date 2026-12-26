# Progress

Last updated: 26 December 2026

**Current phase:** 4. Development is moving to a MacBook through a private GitHub repository. Chiado deployment is on hold: do not deploy any contract until the user explicitly authorizes it.

## Completed

| Phase | Status |
| --- | --- |
| 1. Project and frontend | Done: landing page, app shell, all 8 app sections, agreement page |
| 2. Wallet | Code done. Tested with an injected EIP-1193 provider, **not yet with MetaMask itself** |
| 3. Contracts | Done: `InterlynkEscrow`, `TestArbitrator`, 32 tests |
| 4. Deployment and integration | Script and integration work locally. **Not deployed to Chiado** |
| 5. Arbitration and AI agents | Done: Kleros checked, labelled test arbitrator, SDK, agent command line |
| 6. Final testing | Full workflow passes locally, by script and through the UI. Chiado run pending |

## Test results

- `npm test`: 32 passing.
- `npm run build`: no type errors.
- `npm run e2e:local`: all assertions pass (two milestones, payment, withdrawal, dispute, frozen funds, evidence, test ruling, refund).
- Agent command line: create, accept, fund, submit, approve and withdraw pass locally. Funding above `MAX_SPEND_XDAI` is refused.
- Browser, local chain: create, accept, fund, submit, revise, approve, withdraw, dispute, evidence and test ruling. Also form validation, rejected transactions, adding and switching networks, account changes, and a declined network switch.
- Layout: the landing page, public developer guide and 9 app pages have no horizontal overflow at 375px.

- Transfer check: `npm ci`, compile, tests and build pass on Windows from a copy holding only the files Git tracks.

## Not tested

- macOS. The lockfile includes the Apple Silicon and Intel packages, but the project has only run on Windows so far.

- Anything on Chiado that sends a transaction, including explorer links to real transactions.
- The real MetaMask extension.
- Claiming after the review deadline, reclaiming after a missed delivery, and a refused ruling, through the UI. The contract tests cover all three.

## Known errors

None open. In development, editing `src/lib/chain.tsx` or `src/lib/wallet.tsx` can log a "must be used inside ChainProvider" error until the page reloads. Production builds are not affected.

## Files

- `contracts/`: escrow, arbitration interfaces, `test-only/` arbitrator and test helpers
- `test/`: agreement, milestone and dispute tests
- `scripts/`: deployment and ABI export
- `sdk/`: client, types, networks, ABIs, deployments, examples
- `src/`: `lib/` (wallet, chain, actions, draft), `components/`, `pages/`

## Resume on the Mac

1. Follow "Set up on a Mac" in README.md. Expect 32 passing tests.
2. Run `npm run dev` and open http://localhost:5173 in a browser with MetaMask.
3. To use the whole app before any deployment, follow "Try everything locally" in README.md.

## Next steps after deployment is authorized

1. Create a throwaway wallet and get test xDAI from https://faucet.gnosischain.com/?chain=chiado.
2. Copy `.env.example` to `.env` and set `DEPLOYER_PRIVATE_KEY`.
3. After explicit authorization, run `npm run deploy:chiado`.
4. Run `npm run build` and `npm run dev`, then follow the two-wallet demonstration in README.md with MetaMask.
5. Open each transaction from **Activity** in the Chiado explorer.
6. Upload `dist/` to a static host.

Later: verify the contract source on Blockscout, integrate live Kleros (see README.md), get an audit, add an indexer.
