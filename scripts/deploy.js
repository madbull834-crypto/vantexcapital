const { ethers, upgrades } = require("hardhat");

async function main() {
  const [deployer] = await ethers.getSigners();
  if (!deployer) throw new Error("DEPLOYER_PRIVATE_KEY is not configured.");
  const network = await ethers.provider.getNetwork();
  const chainId = Number(network.chainId);
  const mainnet = chainId === 56;
  if (mainnet && process.env.MAINNET_DEPLOY_CONFIRM !== "DEPLOY_VANTEX_BSC_MAINNET") {
    throw new Error("Set MAINNET_DEPLOY_CONFIRM=DEPLOY_VANTEX_BSC_MAINNET to authorize a mainnet deployment.");
  }

  const tokenAddress = process.env.PAYMENT_TOKEN;
  let token;
  let mock = false;
  if (tokenAddress) {
    if (!ethers.isAddress(tokenAddress) || tokenAddress === ethers.ZeroAddress) throw new Error("PAYMENT_TOKEN must be a valid non-zero address.");
    if ((await ethers.provider.getCode(tokenAddress)) === "0x") throw new Error("PAYMENT_TOKEN has no contract code on this network.");
    token = await ethers.getContractAt([
      "function decimals() view returns (uint8)",
      "function symbol() view returns (string)"
    ], tokenAddress);
  }
  else {
    if (mainnet) throw new Error("PAYMENT_TOKEN is required on mainnet; mock-token deployment is disabled.");
    token = await ethers.deployContract("MockUSDT");
    await token.waitForDeployment();
    mock = true;
  }

  const tokenDecimals = Number(await token.decimals());
  if (!Number.isInteger(tokenDecimals) || tokenDecimals < 0 || tokenDecimals > 18) throw new Error("Payment token decimals must be between 0 and 18.");
  const expectedDecimals = process.env.PAYMENT_TOKEN_DECIMALS;
  if (expectedDecimals !== undefined && Number(expectedDecimals) !== tokenDecimals) {
    throw new Error(`PAYMENT_TOKEN_DECIMALS=${expectedDecimals} does not match the token's on-chain decimals (${tokenDecimals}).`);
  }
  const owner = process.env.CONTRACT_OWNER || deployer.address;
  if (!ethers.isAddress(owner) || owner === ethers.ZeroAddress) throw new Error("CONTRACT_OWNER must be a valid non-zero address.");
  if (mainnet && !process.env.CONTRACT_OWNER) throw new Error("CONTRACT_OWNER is required on mainnet (prefer a multisig).");
  const treasury = process.env.TREASURY_ADDRESS || owner;
  if (!ethers.isAddress(treasury) || treasury === ethers.ZeroAddress) throw new Error("TREASURY_ADDRESS must be a valid non-zero address.");
  if (mainnet && !process.env.TREASURY_ADDRESS) throw new Error("TREASURY_ADDRESS is required on mainnet.");

  const VantexCapital = await ethers.getContractFactory("VantexCapital");
  await upgrades.validateImplementation(VantexCapital, { kind: "uups" });
  const vantex = await upgrades.deployProxy(
    VantexCapital,
    [await token.getAddress(), tokenDecimals, owner, treasury],
    { initializer: "initialize", kind: "uups" }
  );
  await vantex.waitForDeployment();
  if (mock) {
    const seed = ethers.parseUnits("100000", 6);
    const rewardPool = ethers.parseUnits("50000", 6);
    await (await token.mint(deployer.address, seed)).wait();
    await (await token.approve(await vantex.getAddress(), rewardPool)).wait();
    await (await vantex.fundRewards(rewardPool)).wait();
  }
  const proxy = await vantex.getAddress();
  const deploymentTransaction = vantex.deploymentTransaction();
  if (!deploymentTransaction) throw new Error("Proxy deployment transaction is unavailable.");
  const receipt = await deploymentTransaction.wait(mainnet ? 5 : 1);
  const implementation = await upgrades.erc1967.getImplementationAddress(proxy);
  const [storedOwner, storedToken, storedDecimals, storedTreasury, salaryRanks] = await Promise.all([
    vantex.owner(), vantex.paymentToken(), vantex.tokenDecimals(), vantex.treasury(), vantex.SALARY_RANKS()
  ]);
  if (storedOwner.toLowerCase() !== owner.toLowerCase()) throw new Error("Post-deployment owner verification failed.");
  if (storedToken.toLowerCase() !== (await token.getAddress()).toLowerCase()) throw new Error("Post-deployment token verification failed.");
  if (storedTreasury.toLowerCase() !== treasury.toLowerCase()) throw new Error("Post-deployment treasury verification failed.");
  if (Number(storedDecimals) !== tokenDecimals || Number(salaryRanks) !== 8) throw new Error("Post-deployment configuration verification failed.");
  const symbol = await token.symbol().catch(() => "unknown");
  console.log(JSON.stringify({
    chainId, deployer: deployer.address, owner, treasury, paymentToken: await token.getAddress(),
    tokenSymbol: symbol, tokenDecimals, proxy, implementation,
    deploymentBlock: receipt.blockNumber, deploymentTransaction: deploymentTransaction.hash
  }, null, 2));
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
