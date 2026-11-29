# Vantex Capital

Full-stack EVM implementation of the supplied Vantex Capital brochure: a Solidity stablecoin contract plus a responsive React dashboard.

## Included rules

- Four amount-bound ROI packages. Package rates are 0.50%, 0.55%, 0.60%, and 0.65%; each pays the same percentage again as returned capital. Total Monday–Friday payouts are therefore 1.00%, 1.10%, 1.20%, and 1.30% per earning day. Each position stops at exactly 2× the deposited principal, completing in approximately 200, 182, 167, and 154 earning days.
- ROI-on-ROI commissions apply to claimed ROI. Direct referrals pay 10% to their inviting sponsor at Level 1, including spillover referrals. Indirect commissions follow placement depth and use the rates for Levels 2–15. Each level must be unlocked when the claim is submitted. ROI-mode referral earnings share the existing 3× deposit cap.
- Registration supports `ROI` mode for claimable rewards or `Auto Compound` mode. The permissionless automation entry point processes an opted-in member at most once per Monday–Friday UTC day; an external keeper must submit that daily transaction.
- Team deposits continue to propagate through the binary A/B organization for salary qualification.
- Binary A/B registration with selectable 60/40 or 40/60 volume normalization.
- Eight salary ranks at $1k/$2k/$5k/$10k/$20k/$50k/$100k/$250k business, paid $25/$50/$125/$250/$500/$1,250/$2,500/$6,250 every 15 days for six cycles.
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
- Implementation: `0x9D01e2507d3C811d9d0A4bb52D6cC20837540E90`
- Payment token (USDT): `0x55d398326f99059fF775485246999027B3197955`
- Treasury: `0x9eea22e760d5d01e3badf8dc764eff8175982570`
- Owner: `0x8c660f7A2005b901E4b5fbfD487954FB368e1a7a`
- Deployment block: `136358790`
- Deployment transaction: `0xf26ecbf4dc6fd9c800079c6a07670789ae335f9dbf11ab69fce418285815dcd8`
- Migration transaction: `0xc4a18ac5cdc7f277fabfb406f116a17c85f71eb09902e2c56dadf6e70a1779be`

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
