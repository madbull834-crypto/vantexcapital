const { ethers } = require("hardhat");

const SPONSOR_ROOT = "0xC871903f0dEc36868a544ec846C0982c66094EaE";
const RAW_ENTRIES = [
  ["0x1eB6C7Fd2F35BF5953D4b4F230bCC69CCF4288e2", SPONSOR_ROOT, 0, "50", 0],
  ["0xB815F8DEfA8f787B46886817184e016e3353e247", "0x1eB6C7Fd2F35BF5953D4b4F230bCC69CCF4288e2", 0, "250", 1],
  ["0x3409B1C92D2949988EDbf344FD1228eAe4B02535", "0xB815F8DEfA8f787B46886817184e016e3353e247", 0, "200", 1],
  ["0xe3ef50717D84665e65E2965cAfc0d588054f1d4c", "0xB815F8DEfA8f787B46886817184e016e3353e247", 1, "250", 1],
  ["0x9b80870a9043bb3bDB614518A2562eFE2aa6adBE", "0x3409B1C92D2949988EDbf344FD1228eAe4B02535", 0, "50", 0],
  ["0x69A878a35e53280C7C3E49EAe9da62cbcaf0E2d7", "0x9b80870a9043bb3bDB614518A2562eFE2aa6adBE", 0, "50", 0],
  ["0xA2F40CD3700c7B5E8697074665dC8a142E8243ab", "0x69A878a35e53280C7C3E49EAe9da62cbcaf0E2d7", 0, "50", 0],
  ["0x03499664C94d11Ed00d9c92f98aCC90F184DA59A", "0xA2F40CD3700c7B5E8697074665dC8a142E8243ab", 0, "50", 0],
  ["0x8863558f309bAEd8fc1A9DAA8Ae4E79aA55228D4", "0x03499664C94d11Ed00d9c92f98aCC90F184DA59A", 0, "100", 0],
  ["0x946dfcE2EEaDD41712C7253820E94f6933a805Cf", "0x8863558f309bAEd8fc1A9DAA8Ae4E79aA55228D4", 0, "50", 0],
  ["0xA2e84Fae3A8f67c76D5d3E343f7b220F29a2c2Fc", "0x946dfcE2EEaDD41712C7253820E94f6933a805Cf", 0, "50", 0],
  ["0xe4383645139401ce4179B169a4643B2C09347837", "0xA2e84Fae3A8f67c76D5d3E343f7b220F29a2c2Fc", 0, "50", 0],
  ["0xAF8a20B6a9d6551C4D0c5E2b9e143cE53c7fdB28", "0xe4383645139401ce4179B169a4643B2C09347837", 0, "50", 0],
  ["0xF4748a0e7D3A7031A7a341E0cab94F80ACc38B8b", "0xAF8a20B6a9d6551C4D0c5E2b9e143cE53c7fdB28", 0, "50", 0]
];

async function main() {
  const [signer] = await ethers.getSigners();
  const network = await ethers.provider.getNetwork();
  if (Number(network.chainId) !== 56) throw new Error(`Expected BSC mainnet chain 56, received ${network.chainId}.`);
  const proxy = process.env.VANTEX_PROXY_ADDRESS;
  const contract = await ethers.getContractAt("VantexCapital", proxy, signer);
  const owner = await contract.owner();
  if (owner.toLowerCase() !== signer.address.toLowerCase()) throw new Error("Configured signer is not the contract owner.");
  if (!(await contract.treeResetCompleted())) throw new Error("The historical tree reset is not complete.");
  if (await contract.legacyImportCompleted().catch(() => false)) throw new Error("The legacy tree import is already complete.");
  if ((await contract.directLeg(owner, 0)) !== ethers.ZeroAddress || (await contract.directLeg(owner, 1)) !== ethers.ZeroAddress) {
    throw new Error("The root tree is not empty.");
  }

  const decimals = await contract.tokenDecimals();
  const entries = RAW_ENTRIES.map(([account, sponsor, leg, amount, plan]) => ({
    account: ethers.getAddress(account), sponsor: ethers.getAddress(sponsor), leg,
    amount: ethers.parseUnits(amount, decimals), plan
  }));
  const principal = entries.reduce((sum, entry) => sum + entry.amount, 0n);
  if (ethers.formatUnits(principal, decimals) !== "1300.0") throw new Error("Import principal safety check failed.");

  const sponsorMember = await contract.members(SPONSOR_ROOT);
  const sponsorPositions = await contract.positionsOf(SPONSOR_ROOT);
  if (sponsorMember.registered || !(await contract.deactivated(SPONSOR_ROOT)) || sponsorPositions.length !== 1
      || ethers.formatUnits(sponsorPositions[0].principal, decimals) !== "101.0") {
    throw new Error("Sponsor-only root state does not match the expected frozen 101 USDT history.");
  }
  for (const entry of entries) {
    const member = await contract.members(entry.account);
    if (member.registered || !(await contract.deactivated(entry.account))) {
      throw new Error(`Import target is not frozen: ${entry.account}`);
    }
  }

  console.log(JSON.stringify({ proxy, owner, sponsorRoot: SPONSOR_ROOT, members: entries.length,
    importedPrincipal: ethers.formatUnits(principal, decimals), entries: RAW_ENTRIES }, null, 2));
  if (process.env.MAINNET_LEGACY_IMPORT_CONFIRM !== "IMPORT_14_MEMBERS_WITH_1300_USDT_NO_TRANSFER") {
    console.log("Dry run only. Set MAINNET_LEGACY_IMPORT_CONFIRM=IMPORT_14_MEMBERS_WITH_1300_USDT_NO_TRANSFER to broadcast.");
    return;
  }

  const token = await ethers.getContractAt(["function balanceOf(address) view returns(uint256)"], await contract.paymentToken());
  const treasury = await contract.treasury();
  const [treasuryBefore, poolBefore, depositedBefore] = await Promise.all([
    token.balanceOf(treasury), token.balanceOf(proxy), contract.totalDeposited()
  ]);
  const tx = await contract.importLegacyTree(SPONSOR_ROOT, entries);
  console.log(`importLegacyTree transaction: ${tx.hash}`);
  await tx.wait(5);

  const [treasuryAfter, poolAfter, depositedAfter] = await Promise.all([
    token.balanceOf(treasury), token.balanceOf(proxy), contract.totalDeposited()
  ]);
  if (treasuryAfter !== treasuryBefore || poolAfter !== poolBefore || depositedAfter !== depositedBefore + principal) {
    throw new Error("Post-import token or deposit accounting verification failed.");
  }
  if ((await contract.directLeg(owner, 0)).toLowerCase() !== SPONSOR_ROOT.toLowerCase()
      || (await contract.directLeg(owner, 1)) !== ethers.ZeroAddress) throw new Error("Sponsor root placement failed.");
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
