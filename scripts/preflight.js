const { ethers, upgrades } = require("hardhat");

async function main() {
  const [deployer] = await ethers.getSigners();
  if (!deployer) throw new Error("DEPLOYER_PRIVATE_KEY is not configured.");
  const network = await ethers.provider.getNetwork();
  if (Number(network.chainId) !== 56) throw new Error(`Expected BSC mainnet chain 56, received ${network.chainId}.`);

  const tokenAddress = process.env.PAYMENT_TOKEN;
  if (!ethers.isAddress(tokenAddress) || tokenAddress === ethers.ZeroAddress) throw new Error("PAYMENT_TOKEN must be a valid non-zero mainnet token address.");
  if ((await ethers.provider.getCode(tokenAddress)) === "0x") throw new Error("PAYMENT_TOKEN has no contract code on BSC mainnet.");
  const owner = process.env.CONTRACT_OWNER;
  if (!ethers.isAddress(owner) || owner === ethers.ZeroAddress) throw new Error("CONTRACT_OWNER must be a valid non-zero address (prefer a multisig).");
  const treasury = process.env.TREASURY_ADDRESS;
  if (!ethers.isAddress(treasury) || treasury === ethers.ZeroAddress) throw new Error("TREASURY_ADDRESS must be a valid non-zero address.");

  const token = await ethers.getContractAt([
    "function decimals() view returns (uint8)",
    "function symbol() view returns (string)"
  ], tokenAddress);
  const [decimals, symbol, deployerBalance] = await Promise.all([
    token.decimals(), token.symbol().catch(() => "unknown"), ethers.provider.getBalance(deployer.address)
  ]);
  if (Number(decimals) > 18) throw new Error("Payment token uses more than 18 decimals and is unsupported.");
  if (process.env.PAYMENT_TOKEN_DECIMALS !== undefined && Number(process.env.PAYMENT_TOKEN_DECIMALS) !== Number(decimals)) {
    throw new Error(`Expected ${process.env.PAYMENT_TOKEN_DECIMALS} token decimals, found ${decimals}.`);
  }
  if (deployerBalance === 0n) throw new Error("Deployer has no BNB for deployment gas.");

  const VantexCapital = await ethers.getContractFactory("VantexCapital");
  await upgrades.validateImplementation(VantexCapital, { kind: "uups" });
  console.log(JSON.stringify({
    ready: true,
    chainId: Number(network.chainId),
    deployer: deployer.address,
    deployerBnb: ethers.formatEther(deployerBalance),
    owner,
    treasury,
    paymentToken: tokenAddress,
    tokenSymbol: symbol,
    tokenDecimals: Number(decimals),
    salaryRanks: 8,
    note: "No transaction was broadcast. Set MAINNET_DEPLOY_CONFIRM only for the actual deployment."
  }, null, 2));
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
