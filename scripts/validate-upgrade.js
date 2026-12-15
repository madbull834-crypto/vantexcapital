const { ethers, upgrades } = require("hardhat");

async function main() {
  const proxy = process.env.VANTEX_PROXY_ADDRESS;
  if (!ethers.isAddress(proxy)) throw new Error("VANTEX_PROXY_ADDRESS is not configured.");
  if ((await ethers.provider.getCode(proxy)) === "0x") throw new Error("VANTEX_PROXY_ADDRESS has no contract code on this network.");
  const VantexCapital = await ethers.getContractFactory("VantexCapital");
  await upgrades.validateUpgrade(proxy, VantexCapital, { kind: "uups" });
  console.log(`Upgrade storage layout is compatible for proxy ${proxy}.`);
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
