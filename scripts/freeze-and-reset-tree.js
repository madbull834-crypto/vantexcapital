const { ethers } = require("hardhat");

const EXPECTED_ACTIVE_MEMBERS = 16;
const EXPECTED_HISTORICAL_PRINCIPAL = "1111.0";

async function main() {
  const [signer] = await ethers.getSigners();
  if (!signer) throw new Error("DEPLOYER_PRIVATE_KEY is not configured.");
  const network = await ethers.provider.getNetwork();
  if (Number(network.chainId) !== 56) throw new Error(`Expected BSC mainnet chain 56, received ${network.chainId}.`);
  const proxy = process.env.VANTEX_PROXY_ADDRESS;
  if (!ethers.isAddress(proxy)) throw new Error("VANTEX_PROXY_ADDRESS is not configured.");

  const contract = await ethers.getContractAt("VantexCapital", proxy, signer);
  const owner = await contract.owner();
  if (owner.toLowerCase() !== signer.address.toLowerCase()) {
    throw new Error(`Configured signer ${signer.address} is not contract owner ${owner}.`);
  }
  // The getter exists only after the reset-capable implementation is deployed.
  if (await contract.treeResetCompleted().catch(() => false)) throw new Error("The historical tree has already been reset.");

  const decimals = await contract.tokenDecimals();
  const queue = [owner];
  const seen = new Set([owner.toLowerCase()]);
  const active = [];
  let principal = 0n;
  while (queue.length !== 0) {
    const account = queue.shift();
    const [member, positions, childA, childB] = await Promise.all([
      contract.members(account),
      contract.positionsOf(account),
      contract.directLeg(account, 0),
      contract.directLeg(account, 1)
    ]);
    if (account.toLowerCase() !== owner.toLowerCase() && member.registered) {
      active.push(account);
      principal += positions.reduce((sum, position) => sum + position.principal, 0n);
    }
    for (const child of [childA, childB]) {
      if (child === ethers.ZeroAddress || seen.has(child.toLowerCase())) continue;
      seen.add(child.toLowerCase());
      queue.push(child);
    }
  }

  const principalFormatted = ethers.formatUnits(principal, decimals);
  console.log(JSON.stringify({ chainId: 56, proxy, owner, treeAccounts: seen.size, active, principal: principalFormatted }, null, 2));
  if (active.length !== EXPECTED_ACTIVE_MEMBERS || principalFormatted !== EXPECTED_HISTORICAL_PRINCIPAL) {
    throw new Error(`Safety check failed: expected ${EXPECTED_ACTIVE_MEMBERS} active members and ${EXPECTED_HISTORICAL_PRINCIPAL} USDT, found ${active.length} and ${principalFormatted}.`);
  }
  if (process.env.MAINNET_TREE_RESET_CONFIRM !== "FREEZE_16_MEMBERS_AND_START_FRESH_TREE") {
    console.log("Dry run only. Set MAINNET_TREE_RESET_CONFIRM=FREEZE_16_MEMBERS_AND_START_FRESH_TREE to broadcast.");
    return;
  }

  const tx = await contract.freezeMembersAndResetTree(active);
  console.log(`freezeMembersAndResetTree transaction: ${tx.hash}`);
  await tx.wait(5);

  for (const account of active) {
    const [member, blocked] = await Promise.all([contract.members(account), contract.deactivated(account)]);
    if (member.registered || !blocked) throw new Error(`Post-reset verification failed for ${account}.`);
  }
  const [root, legA, legB, referrals, reset, totalDeposited] = await Promise.all([
    contract.members(owner), contract.directLeg(owner, 0), contract.directLeg(owner, 1),
    contract.directReferralCount(owner), contract.treeResetCompleted(), contract.totalDeposited()
  ]);
  if (legA !== ethers.ZeroAddress || legB !== ethers.ZeroAddress || referrals !== 0n || !reset) {
    throw new Error("Post-reset root verification failed.");
  }
  if (root.legABusiness !== 0n || root.legBBusiness !== 0n || root.salaryRank !== 0n || root.salaryClaims !== 0n) {
    throw new Error("Post-reset team or salary state was not cleared.");
  }
  console.log(JSON.stringify({
    transaction: tx.hash,
    frozenMembers: active.length,
    rootLegA: legA,
    rootLegB: legB,
    rootDirectReferrals: referrals.toString(),
    totalDeposited: ethers.formatUnits(totalDeposited, decimals),
    treeResetCompleted: reset
  }, null, 2));
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
