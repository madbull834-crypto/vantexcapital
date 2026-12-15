const { ethers, upgrades } = require("hardhat");

async function main() {
  const [deployer] = await ethers.getSigners();
  if (!deployer) throw new Error("DEPLOYER_PRIVATE_KEY is not configured.");
  const network = await ethers.provider.getNetwork();
  const chainId = Number(network.chainId);
  const mainnet = chainId === 56;
  if (mainnet && process.env.MAINNET_UPGRADE_CONFIRM !== "UPGRADE_VANTEX_BSC_MAINNET") {
    throw new Error("Set MAINNET_UPGRADE_CONFIRM=UPGRADE_VANTEX_BSC_MAINNET to authorize a mainnet upgrade.");
  }
  const proxyAddress = process.env.VANTEX_PROXY_ADDRESS;
  if (!ethers.isAddress(proxyAddress)) {
    throw new Error("Set VANTEX_PROXY_ADDRESS to the deployed UUPS proxy address.");
  }
  if ((await ethers.provider.getCode(proxyAddress)) === "0x") throw new Error("VANTEX_PROXY_ADDRESS has no contract code on this network.");

  const VantexCapital = await ethers.getContractFactory("VantexCapital");
  await upgrades.validateUpgrade(proxyAddress, VantexCapital, { kind: "uups" });
  const current = await ethers.getContractAt("VantexCapital", proxyAddress);
  const owner = await current.owner();
  if (owner.toLowerCase() !== deployer.address.toLowerCase()) {
    throw new Error(`The configured deployer ${deployer.address} is not the proxy owner ${owner}. Use the owner wallet or a multisig prepare-upgrade flow.`);
  }
  const currentTreasury = await current.treasury().catch(() => ethers.ZeroAddress);
  const treasury = currentTreasury === ethers.ZeroAddress ? process.env.TREASURY_ADDRESS : currentTreasury;
  const salarySyncAccount = process.env.SALARY_SYNC_ACCOUNT || "";
  if (salarySyncAccount && !ethers.isAddress(salarySyncAccount)) {
    throw new Error("SALARY_SYNC_ACCOUNT must be a valid address when configured.");
  }
  if (!ethers.isAddress(treasury) || treasury === ethers.ZeroAddress) {
    throw new Error("Set TREASURY_ADDRESS when upgrading a proxy that does not have a treasury configured.");
  }
  const postUpgradeCall = currentTreasury === ethers.ZeroAddress
    ? { fn: "setTreasury", args: [treasury] }
    : salarySyncAccount
      ? { fn: "syncSalaryRank", args: [salarySyncAccount] }
      : null;
  // Always deploy the implementation compiled from the current source. This avoids accidentally
  // reusing a stale manifest entry when an earlier implementation has a matching validation hash.
  const upgraded = await upgrades.upgradeProxy(proxyAddress, VantexCapital, {
    kind: "uups",
    redeployImplementation: "always",
    ...(postUpgradeCall ? { call: postUpgradeCall } : {})
  });
  const upgradeTransaction = upgraded.deployTransaction ?? upgraded.deploymentTransaction();
  if (!upgradeTransaction) throw new Error("The upgrade transaction is unavailable.");
  await upgradeTransaction.wait();
  const implementation = await upgrades.erc1967.getImplementationAddress(proxyAddress);
  if ((await upgraded.treasury()).toLowerCase() !== treasury.toLowerCase()) throw new Error("Post-upgrade treasury verification failed.");
  console.log(JSON.stringify({
    chainId,
    owner,
    treasury,
    proxy: proxyAddress,
    implementation,
    upgradeTransaction: upgradeTransaction.hash,
    salarySyncAccount: salarySyncAccount || null
  }, null, 2));
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
