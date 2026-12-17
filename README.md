# Vantex Capital

Full-stack EVM implementation of the supplied Vantex Capital brochure: a Solidity stablecoin contract plus a responsive React dashboard.

## Included rules

- Four amount-bound ROI packages. Package rates are 0.50%, 0.55%, 0.60%, and 0.65%; each pays the same percentage again as returned capital. Total Monday–Friday payouts are therefore 1.00%, 1.10%, 1.20%, and 1.30% per earning day. Each position stops at exactly 2× the deposited principal, completing in approximately 200, 182, 167, and 154 earning days.
- Personal ROI can be withdrawn partially by entering an exact amount or selecting Max. ROI-only withdrawals retain the $5 minimum, and any unclaimed balance remains available on-chain.
- ROI-on-ROI commissions accrue from earned ROI. A qualified upline can claim at least $5 of accrued income from unlocked Levels 1–15 without waiting for each source's personal withdrawal and pays the BNB gas; smaller amounts remain available until the minimum is reached, and source checkpoints prevent later double payment. Direct referrals pay 10% to their inviting sponsor at Level 1, including spillover referrals. Indirect commissions follow placement depth and use the rates for Levels 2–15. Level groups unlock from 50:50 matched deposits made by personally sponsored members in Organizations A and B; indirect team business is excluded from level qualification but still counts for salary. Each level must be unlocked when ROI-to-ROI is settled. ROI-mode referral earnings share the existing 3× deposit cap.
- The dashboard includes on-chain ROI-to-ROI history with the payment date and time, source wallet, level, rate, amount, per-level totals, filters, and payment-count summaries. A qualified sponsor can settle accrued direct income with the claim button; a source member's personal ROI claim also settles any remaining qualified level rewards.
- The main dashboard includes an ROI-to-ROI summary card showing total level income, payment count, unlocked levels, ROI-mode capacity, qualifying direct A/B business, and a shortcut to the full payment history.
- Personal ROI activity loads live position data and claim records directly from the contract—including invested, accrued, claimed, available, maximum payout and status—without depending on a public event-history service. Claims made before direct history tracking are shown as an on-chain aggregate. Full event scanning can still be enabled with `VITE_ROI_EVENT_HISTORY=true` when a dedicated log RPC is configured.
- Registration supports `ROI` mode for claimable rewards or `Auto Compound` mode. The permissionless automation entry point processes an opted-in member at most once per Monday–Friday UTC day; an external keeper must submit that daily transaction.
- Team deposits continue to propagate through the binary A/B organization for salary qualification.
- Binary A/B registration with selectable 60/40 or 40/60 volume normalization.
- Strict-side placement: an A selection follows only A slots at every depth, while B follows only B slots.
- Eight cumulative salary ranks requiring additional 50:50 business at each stage: $500/$1k/$2.5k/$5k/$10k/$25k/$50k/$125k in both Organizations A and B. Prior requirements are deducted once, producing cumulative per-leg thresholds of $500/$1.5k/$4k/$9k/$19k/$44k/$94k/$219k. Each rank adds $25/$50/$125/$250/$500/$1,250/$2,500/$6,250 to the 15-day payment, paid for six cycles.
- New investment principal is transferred directly to the configured treasury. ROI, referral, salary, and returned-principal claims are paid only from the separately funded contract reward pool.

## BSC Testnet contracts

- Vantex UUPS proxy: `0xb69043907a9573850Df09b756aBEE689CB20D931`
- Current implementation: `0xe1F5DF716ACC296EADe031d52452ca78a36F8580`
- Mock USDT: `0x02E9442E94306f59D2408A8414eFdEbB0d29C4C3`
- Network: BSC Testnet (`97`)

The frontend requests BSC Testnet when a wallet connects. No local blockchain deployment is required.

## Run the frontend

```bash
npm ci
cp .env.example .env
npm run compile
npm test
npm run dev
```

Build the production bundle in `dist/`:

```bash
npm run build
```

To deploy a new UUPS proxy on BSC Testnet, add a funded test-wallet `DEPLOYER_PRIVATE_KEY` to `.env` and run `npm run deploy:testnet`. Leave `PAYMENT_TOKEN` unset to deploy a new MockUSDT, or set it to an existing BSC Testnet token. Never commit `.env`.

To upgrade the existing proxy (for example to add sponsor tracking for "people who joined with my link"), set `DEPLOYER_PRIVATE_KEY` to the **contract owner's** test-wallet key and `VANTEX_PROXY_ADDRESS` to the proxy, then run `npm run upgrade:testnet`. The OpenZeppelin plugin checks storage compatibility before deploying. Members who registered before the sponsor upgrade have no sponsor record; the dashboard treats their placement parent as their sponsor.

To upgrade the implementation while preserving proxy state, set `VANTEX_PROXY_ADDRESS` to the proxy and run `npm run upgrade:testnet`. Only the contract owner can authorize a UUPS upgrade. Keep storage variables append-only across versions and commit the `.openzeppelin/bsc-testnet.json` deployment manifest.

## BSC mainnet deployment

### Current BSC Mainnet contracts

- Vantex UUPS proxy: `0x7deA6E17842011A71948B415f66d07bB5317331F`
- Implementation: `0x891eEe39D4AD67269207851BC9C6841ae3EcaD2a`
- Payment token (USDT): `0x55d398326f99059fF775485246999027B3197955`
- Treasury: `0x9eea22e760d5d01e3badf8dc764eff8175982570`
- Owner: `0x8c660f7A2005b901E4b5fbfD487954FB368e1a7a`
- Deployment block: `136358790`
- Deployment transaction: `0xf26ecbf4dc6fd9c800079c6a07670789ae335f9dbf11ab69fce418285815dcd8`
- Migration transaction: `0xc4a18ac5cdc7f277fabfb406f116a17c85f71eb09902e2c56dadf6e70a1779be`
- Mandatory-investment upgrade transaction: `0x1fdeb58b3a7b963d94574de80185e7bd5cfbdb10ea2e24b3efa931658e0709da`
- Free-registration disable transaction: `0x4b4a131584e437e27946b5370ae09814c84c51ffde1db15f2a9d929f86328148`
- Unfunded-member deactivation transaction: `0x024c4cb4bb7195f0155eed05606c04a222a015315d7dc29151c9f054ed6c7975`
- Cumulative-salary upgrade transaction: `0x171bb7b6ec0d753af1635cb2909d4e37058f8f13ed4286090b73f649e0a11bd9`
- Strict-side placement upgrade transaction: `0x441a34c20b91edd0a4d62090905c9608c6773c137cc106476d33c75bbe60853c`
- Fresh-tree implementation transaction: `0x66c56488b08a95db8e811764202cfdefb0cca6a6e0610e98c4799a463600ecf2`
- Historical-member freeze and tree-reset transaction: `0x3ec3f421d2fedfd6e24dd4505ab15d44dec336371b6d7e14ec551b281e2c35af`
- Legacy-import implementation transaction: `0x0fa2eb99324a894dcb6a374ef60384a28297143951f4fbc92f3182874ef5023a`
- Fourteen-member 1,300 USDT no-transfer import: `0x89378e78769d909330f74d195db1155e4c9282579a24bdbc82e7225703f6aa7e`
- Additional-import implementation transaction: `0x6fcbdf1eb56187634c3c975bb3a854d5235cbf5ef8733f6263f9b8da9503e80e`
- Seven-member 2,264 USDT no-transfer import: `0xa5d197c4ea6c16476d0775709582af43b6a88d0ca115f7aced82f6d83dec3044`
- Fresh-business-per-rank salary upgrade transaction: `0x1c4837c67f39e460aa07f0b04bc2e8017f7da799eae7c1a60a3e78faf4b22685`
- Incremental-threshold salary correction transaction: `0x92a606f369deac0383dcab21520ca852bb2bfb956fe31965e745ae388633475a`
- Full-organization ROI-level qualification upgrade transaction: `0x61c672c1c46672781024c4017188d0b19c2f87efaaff97cd9a1ae7ab74207c5d`
- Balanced-direct-business ROI-level correction transaction: `0x6562955f753fd9ab14b198d3740cb23b74fc001b89d97efebdfeeb9fd6fec3fe`
- Recorded total deposited after both imports: `4,675 USDT`
- Sponsor-root reactivation implementation transaction: `0xcdcb304d1424fd59094e5f10f98d3c67af36d3ef9d92893c0b0a5ce1b011fbcc`
- Sponsor-root reactivation transaction: `0x2bbf8c63d507521d427b80f1f71f0c87eaec3696d1ea15dd4d8d4460e04bb68a`

Mainnet deployment is intentionally fail-closed: it will not create a mock token, it reads the real payment token's decimals on-chain, validates the UUPS implementation, requires an explicit owner address, and requires a one-time confirmation phrase.

1. Obtain an independent smart-contract security audit and legal review. This contract accepts real assets, advertises financial returns, uses referral rewards, and allows the owner to pause, upgrade, and withdraw tokens.
2. Choose and independently verify the mainnet payment-token contract. Use a standard ERC-20 without transfer fees or rebasing behavior.
3. Use a dedicated funded deployment wallet and set `CONTRACT_OWNER` to a secured multisig where practical.
4. Copy `.env.mainnet.example` to `.env`, fill every address, and remove any testnet values. Never commit `.env` or private keys.
5. Run the non-broadcasting checks:

```bash
npm ci
npm run compile
npm test
npm run build
npm run preflight:mainnet
```

6. Recheck the displayed chain ID, deployer, owner, token address, symbol, and decimals. Then set `MAINNET_DEPLOY_CONFIRM=DEPLOY_VANTEX_BSC_MAINNET` and deploy:

```bash
npm run deploy:mainnet
```

7. Save the proxy, implementation, transaction, and deployment block printed by the script. Commit `.openzeppelin/bsc.json`. Put the proxy and deployment block into the `VITE_*` settings, rebuild the frontend, verify the implementation on BscScan, fund the reward pool, and perform a small end-to-end transaction before public launch.

The deployment script does not fund rewards automatically on mainnet. Because 100% of each investment is forwarded to the treasury, the contract must be funded separately with enough payment tokens for ROI, returned principal, referral rewards, and salary claims. Monitor solvency continuously; otherwise claims revert as insolvent.

## Important assumptions and risk notes

The testnet configuration uses a 6-decimal mock stablecoin; mainnet reads the selected token's decimals on-chain. The contract caps every ROI position at a 2× payout. It does not promise solvency or profit; rewards require sufficient token funding. Commission and financial-product rules vary by jurisdiction. Do not treat passing automated tests as a security audit.
