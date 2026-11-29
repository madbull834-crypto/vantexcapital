const { ethers } = require("hardhat");

const ENTRIES = [
  { account: "0xC871903f0dEc36868a544ec846C0982c66094EaE", sponsor: null, referrer: null, leg: 0, amount: "101", plan: 1 },
  { account: "0x7eAC0e862935B2a1CB7B82B1703FC9B59fE7864E", sponsor: 0, referrer: 0, leg: 0, amount: "10", plan: 0 },
  { account: "0x25580F8C1f614020a1e80D472567B46603373382", sponsor: 1, referrer: 1, leg: 0, amount: "250", plan: 1 },
  { account: "0xE3f874581C7F5A36848d1BE71A007F8921A909f3", sponsor: 2, referrer: 2, leg: 0, amount: "250", plan: 1 },
  { account: "0x99f9C5C3D0eF2D948b23a1384c425e4885bFd287", sponsor: 2, referrer: 2, leg: 1, amount: "200", plan: 1 },
  { account: "0x9b80870a9043bb3bDB614518A2562eFE2aa6adBE", sponsor: 2, referrer: 3, leg: 0, amount: "50", plan: 0 }
];

async function main() {
  if (process.env.MAINNET_MIGRATION_CONFIRM !== "MIGRATE_SIX_VANTEX_ENTRIES") {
    throw new Error("Set MAINNET_MIGRATION_CONFIRM=MIGRATE_SIX_VANTEX_ENTRIES to authorize this one-time migration.");
  }
  const [signer] = await ethers.getSigners();
  const proxy = process.env.VANTEX_PROXY_ADDRESS;
  if (!ethers.isAddress(proxy)) throw new Error("VANTEX_PROXY_ADDRESS is not configured.");
  const contract = await ethers.getContractAt("VantexCapital", proxy, signer);
  const [owner, completed, decimals] = await Promise.all([contract.owner(), contract.migrationCompleted(), contract.tokenDecimals()]);
  if (owner.toLowerCase() !== signer.address.toLowerCase()) throw new Error("The configured signer is not the contract owner.");
  if (completed) throw new Error("The one-time migration has already completed.");
  const root = owner;
  const addresses = ENTRIES.map(entry => entry.account);
  const encoded = ENTRIES.map(entry => ({
    account: entry.account,
    sponsor: entry.sponsor === null ? root : addresses[entry.sponsor],
    referrer: entry.referrer === null ? root : addresses[entry.referrer],
    leg: entry.leg,
    amount: ethers.parseUnits(entry.amount, decimals),
    plan: entry.plan
  }));
  const tx = await contract.migrateRoiEntries(encoded);
  const receipt = await tx.wait(5);
  const results = [];
  for (let i = 0; i < addresses.length; i += 1) {
    const [member, sponsor, positions] = await Promise.all([
      contract.members(addresses[i]), contract.sponsorOf(addresses[i]), contract.positionsOf(addresses[i])
    ]);
    results.push({
      entry: i + 1,
      account: addresses[i],
      registered: member.registered,
      sponsor,
      referrer: member.referrer,
      personalBusiness: ethers.formatUnits(member.personalBusiness, decimals),
      positionPrincipal: ethers.formatUnits(positions[0].principal, decimals),
      plan: Number(positions[0].plan)
    });
  }
  console.log(JSON.stringify({ transaction: tx.hash, block: receipt.blockNumber, entries: results }, null, 2));
}

main().catch(error => { console.error(error); process.exitCode = 1; });
