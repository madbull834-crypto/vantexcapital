const { ethers } = require("hardhat");

const EXPECTED_UNFUNDED_MEMBERS = 29;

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

  const queue = [owner];
  const seen = new Set([owner.toLowerCase()]);
  const unfunded = [];
  while (queue.length !== 0) {
    const account = queue.shift();
    const [member, positions, childA, childB] = await Promise.all([
      contract.members(account),
      contract.positionsOf(account),
      contract.directLeg(account, 0),
      contract.directLeg(account, 1)
    ]);
    if (account.toLowerCase() !== owner.toLowerCase() && member.registered && member.personalBusiness === 0n && positions.length === 0) {
      unfunded.push(account);
    }
    for (const child of [childA, childB]) {
      if (child === ethers.ZeroAddress || seen.has(child.toLowerCase())) continue;
      seen.add(child.toLowerCase());
      queue.push(child);
    }
  }

  console.log(JSON.stringify({ chainId: 56, proxy, owner, activeTreeAccounts: seen.size, unfunded }, null, 2));
  if (unfunded.length !== EXPECTED_UNFUNDED_MEMBERS) {
    throw new Error(`Safety check failed: expected ${EXPECTED_UNFUNDED_MEMBERS} unfunded members, found ${unfunded.length}. Review the live tree before changing state.`);
  }
  if (process.env.MAINNET_DEACTIVATION_CONFIRM !== "DISABLE_FREE_REGISTRATION_AND_29_UNFUNDED_MEMBERS") {
    console.log("Dry run only. Set MAINNET_DEACTIVATION_CONFIRM=DISABLE_FREE_REGISTRATION_AND_29_UNFUNDED_MEMBERS to broadcast.");
    return;
  }

  if (!(await contract.freeRegistrationDisabled())) {
    const disableTx = await contract.disableFreeRegistration();
    console.log(`disableFreeRegistration transaction: ${disableTx.hash}`);
    await disableTx.wait(5);
  }
  const deactivateTx = await contract.deactivateUnfundedMembers(unfunded);
  console.log(`deactivateUnfundedMembers transaction: ${deactivateTx.hash}`);
  await deactivateTx.wait(5);

  for (const account of unfunded) {
    const [member, blocked] = await Promise.all([contract.members(account), contract.deactivated(account)]);
    if (member.registered || !blocked) throw new Error(`Post-transaction verification failed for ${account}.`);
  }
  console.log(JSON.stringify({ freeRegistrationDisabled: await contract.freeRegistrationDisabled(), deactivated: unfunded.length }, null, 2));
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
