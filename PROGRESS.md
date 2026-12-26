# Progress

Last updated: 27 December 2026

**Current phase:** 4. The target network is now Arbitrum Sepolia, so disputes can use Kleros's real testnet court. The escrow was deployed there on 26 December 2026 with the user's authorization. Do not deploy again, to any network, without new explicit authorization.

| Arbitrum Sepolia | |
| --- | --- |
| Escrow | `0xFd5033E860fF0E975063A1ffFB3dD58AD9088ED4` |
| Transaction | `0x9c0d3b7c873db083663b87fa63b25840007d7d48ab07b46dd40ca61ca36a2055` |
| Kleros question template | 221 |
| Live app | https://juliehtak.github.io/interlynk/, published from `main` by GitHub Actions |
| First dispute | Kleros testnet case 271, opened 26 December 2026 |

## Completed

| Phase | Status |
| --- | --- |
| 1. Project and frontend | Done: landing page, app shell, all 8 app sections, agreement page |
| 2. Wallet | Code done. Tested with an injected EIP-1193 provider. MetaMask connects and reports its account and network; agreement #1 was created, accepted, funded, submitted and disputed with it on Arbitrum Sepolia |
| 3. Contracts | Done: `InterlynkEscrow`, `TestArbitrator`, Kleros V2 connection, 42 tests |
| 4. Deployment and integration | Done: deployed to Arbitrum Sepolia. Live code and Kleros settings checked against the source |
| 5. Arbitration and AI agents | Done: Kleros V2 testnet court connected and shown live in the app, labelled test arbitrator, SDK, agent command line. First real testnet case opened: 271, no ruling yet |
| 6. Final testing | Full workflow passes locally, by script and through the UI. On Arbitrum Sepolia, everything up to the dispute is done; ruling and withdrawal pending |

## Test results

- `npm test`: 42 passing.
- `npm run check:kleros`: the real Kleros testnet contracts, copied into memory, accept a case in court 8 with its evidence. The ruling in this check is simulated.
- Browser, copied testnet: raising a dispute opens the Kleros case and shows its live stage. The finished state was checked with a real ruled case. No overflow at 375px.
- `npm run build`: no type errors.
- `npm run e2e:local`: all assertions pass (two milestones, payment, withdrawal, dispute, frozen funds, evidence, test ruling, refund).
- Agent command line: create, accept, fund, submit, approve and withdraw pass locally. Funding above `MAX_SPEND` is refused.
- Browser, local chain: create, accept, fund, submit, revise, approve, withdraw, dispute, evidence and test ruling. Also form validation, rejected transactions, adding and switching networks, account changes, and a declined network switch.
- Layout: the landing page, public developer guide and 9 app pages have no horizontal overflow at 375px.

- Browser, local chain with an injected test wallet: claiming after the review deadline, reclaiming after a missed delivery, and a refused ruling with a 30/70 split. Both parties withdrew and the escrow balance ended at zero.
- Browser, injected test wallet: choosing an account at sign-in, switching, rejecting the switch, disconnecting, the public test account warning, and restoring or deleting a draft.
- MetaMask rejected the first real `createAgreement` because its fee limit was just below the base fee. The app now suggests about twice the base fee. Agreement #1 was then created on Arbitrum Sepolia with MetaMask.
- Simulated connection outage: the app shows the problem, retries, and enables its actions again without a reload.
- Simulated connection loss after sending: a confirmed transaction still shows as confirmed, and an unreadable result shows as sent but unconfirmed. Deadlines follow block time when the device clock is a day fast.
- macOS (Apple Silicon, Node 24.24.0): compile, tests, build, `npm run e2e:local`, and agent command line create and read pass.
- Transfer check: `npm ci`, compile, tests and build pass on Windows from a copy holding only the files Git tracks.

- Live site: all 9 app pages, the home page and the developer guide load at laptop size with a stand-in wallet and show agreement #1 and case 271. No console errors.

## Not tested

- Intel Macs.
- A real ruling reaching the escrow. Case 271 is the first that could deliver one.
- Approving, claiming, reclaiming and withdrawing on a public network.
- Disconnecting in the real MetaMask extension, and MetaMask transactions from the live site.
- The MetaMask phone app.

## Known errors

**Open: evidence is hidden on Kleros's case page.** `_briefJurors` emits `evidenceGroupID(agreementId, index)` as the external dispute ID, but sends evidence under the Kleros dispute ID. Kleros's page looks evidence up by the external ID. Both must match, and a fix needs a new deployment, which needs the user's authorization. Until then the evidence form warns about it and links to the case page.

In development, editing `src/lib/chain.tsx` or `src/lib/wallet.tsx` can log a "must be used inside ChainProvider" error until the page reloads. Production builds are not affected.

## Files

- `contracts/`: escrow, juror evidence builder, arbitration and Kleros interfaces, `test-only/` arbitrator and test helpers
- `test/`: agreement, milestone, dispute and Kleros tests
- `scripts/`: deployment, Kleros settings and check, ABI export
- `sdk/`: client, types, networks, ABIs, deployments, examples
- `src/`: `lib/` (wallet, chain, actions, draft), `components/`, `pages/`

## Next steps

1. Check whether case 271 has a ruling and that it reached the escrow, then withdraw as the winner.
2. Fix the evidence ID in `_briefJurors` and `submitEvidence`, and test it. Deploy only with new authorization.

Later: verify the contract source on Blockscout, choose a mainnet court (see docs/DEVELOPMENT.md), get an audit, add an indexer.
