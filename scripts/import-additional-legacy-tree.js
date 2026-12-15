const { ethers } = require("hardhat");

const RAW_ENTRIES = [
  ["0xDa50ef34204067Ccb0f7688F7c6aE82cAB668BB2", "0xF4748a0e7D3A7031A7a341E0cab94F80ACc38B8b", 0, "50", 0],
  ["0x881aaE574DCDe2D22828E85eF06c7E94DFf60056", "0xDa50ef34204067Ccb0f7688F7c6aE82cAB668BB2", 0, "50", 0],
  ["0x9Ccdcc11e04a5327b1cFc18725a8E69f03584043", "0x881aaE574DCDe2D22828E85eF06c7E94DFf60056", 0, "50", 0],
  ["0x7818806a78f29A30b716bC2c132B079768050F19", "0x9Ccdcc11e04a5327b1cFc18725a8E69f03584043", 0, "111", 1],
  ["0x65B44f852DBc77B9F6Ec90b3680D227d2b1Dc47c", "0x7818806a78f29A30b716bC2c132B079768050F19", 0, "501", 2],
  ["0xFA8a3965248e9543A5F09137A8Fb599d7b78C7B0", "0x7818806a78f29A30b716bC2c132B079768050F19", 1, "501", 2],
  ["0x99f9C5C3D0eF2D948b23a1384c425e4885bFd287", "0x881aaE574DCDe2D22828E85eF06c7E94DFf60056", 1, "1001", 3]
];

async function main() {
  const [signer] = await ethers.getSigners();
  const network = await ethers.provider.getNetwork();
  if (Number(network.chainId) !== 56) throw new Error(`Expected BSC mainnet chain 56, received ${network.chainId}.`);
  const proxy = process.env.VANTEX_PROXY_ADDRESS;
  const contract = await ethers.getContractAt("VantexCapital", proxy, signer);
  const owner = await contract.owner();
  if (owner.toLowerCase() !== signer.address.toLowerCase()) throw new Error("Configured signer is not the contract owner.");
  if (!(await contract.legacyImportCompleted())) throw new Error("The first legacy import is not complete.");
  if (await contract.additionalLegacyImportCompleted().catch(() => false)) throw new Error("The additional legacy import is already complete.");

  const decimals = await contract.tokenDecimals();
  const entries = RAW_ENTRIES.map(([account, sponsor, leg, amount, plan]) => ({
    account: ethers.getAddress(account), sponsor: ethers.getAddress(sponsor), leg,
    amount: ethers.parseUnits(amount, decimals), plan
  }));
  const principal = entries.reduce((sum, entry) => sum + entry.amount, 0n);
  if (ethers.formatUnits(principal, decimals) !== "2264.0") throw new Error("Import principal safety check failed.");

  const active = new Set();
  const occupied = new Set();
  const firstSponsor = entries[0].sponsor;
  const firstSponsorMember = await contract.members(firstSponsor);
  if (!firstSponsorMember.registered || await contract.deactivated(firstSponsor)) {
    throw new Error("The first sponsor is not an active imported member.");
  }
  active.add(firstSponsor.toLowerCase());
  for (const entry of entries) {
    const member = await contract.members(entry.account);
    if (member.registered || !(await contract.deactivated(entry.account))) {
      throw new Error(`Import target is not frozen and unregistered: ${entry.account}`);
    }
    if (!active.has(entry.sponsor.toLowerCase())) throw new Error(`Sponsor is not ready before child: ${entry.sponsor}`);
    const slotKey = `${entry.sponsor.toLowerCase()}:${entry.leg}`;
    if (occupied.has(slotKey)) throw new Error(`Duplicate requested slot: ${slotKey}`);
    const sponsorIsImported = entries.some((candidate) => candidate.account.toLowerCase() === entry.sponsor.toLowerCase());
    const liveChild = await contract.directLeg(entry.sponsor, entry.leg);
    if (!sponsorIsImported && liveChild !== ethers.ZeroAddress) {
      throw new Error(`Requested live slot is occupied: ${slotKey} by ${liveChild}`);
    }
    occupied.add(slotKey);
    active.add(entry.account.toLowerCase());
  }

  const oldPositions = [];
  for (const entry of entries) {
    const positions = await contract.positionsOf(entry.account);
    oldPositions.push({ account: entry.account, positions: positions.length,
      principal: ethers.formatUnits(positions.reduce((sum, position) => sum + position.principal, 0n), decimals) });
  }
  console.log(JSON.stringify({ proxy, owner, members: entries.length,
    importedPrincipal: ethers.formatUnits(principal, decimals), oldPositions, entries: RAW_ENTRIES }, null, 2));
  if (process.env.MAINNET_ADDITIONAL_LEGACY_IMPORT_CONFIRM !== "IMPORT_7_MEMBERS_WITH_2264_USDT_NO_TRANSFER") {
    console.log("Dry run only. Set MAINNET_ADDITIONAL_LEGACY_IMPORT_CONFIRM=IMPORT_7_MEMBERS_WITH_2264_USDT_NO_TRANSFER to broadcast.");
    return;
  }

  const token = await ethers.getContractAt(["function balanceOf(address) view returns(uint256)"], await contract.paymentToken());
  const treasury = await contract.treasury();
  const [treasuryBefore, poolBefore, depositedBefore] = await Promise.all([
    token.balanceOf(treasury), token.balanceOf(proxy), contract.totalDeposited()
  ]);
  const tx = await contract.importAdditionalLegacyTree(entries);
  console.log(`importAdditionalLegacyTree transaction: ${tx.hash}`);
  await tx.wait(5);

  const [treasuryAfter, poolAfter, depositedAfter] = await Promise.all([
    token.balanceOf(treasury), token.balanceOf(proxy), contract.totalDeposited()
  ]);
  if (treasuryAfter !== treasuryBefore || poolAfter !== poolBefore || depositedAfter !== depositedBefore + principal) {
    throw new Error("Post-import token or deposit accounting verification failed.");
  }
  for (const entry of entries) {
    const [member, blocked, positions, child] = await Promise.all([
      contract.members(entry.account), contract.deactivated(entry.account),
      contract.positionsOf(entry.account), contract.directLeg(entry.sponsor, entry.leg)
    ]);
    if (!member.registered || blocked || positions.length !== 1 || positions[0].principal !== entry.amount
        || child.toLowerCase() !== entry.account.toLowerCase()) throw new Error(`Post-import verification failed: ${entry.account}`);
  }
  console.log(JSON.stringify({ transaction: tx.hash, importedMembers: entries.length,
    importedPrincipal: ethers.formatUnits(principal, decimals), totalDeposited: ethers.formatUnits(depositedAfter, decimals),
    treasuryTokenChange: (treasuryAfter - treasuryBefore).toString(), rewardPoolChange: (poolAfter - poolBefore).toString()
  }, null, 2));
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
