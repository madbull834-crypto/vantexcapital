const { ethers } = require("hardhat");

const ACCOUNT = "0xC871903f0dEc36868a544ec846C0982c66094EaE";

async function main() {
  const [signer] = await ethers.getSigners();
  const network = await ethers.provider.getNetwork();
  if (Number(network.chainId) !== 56) throw new Error(`Expected BSC mainnet chain 56, received ${network.chainId}.`);
  const proxy = process.env.VANTEX_PROXY_ADDRESS;
  const contract = await ethers.getContractAt("VantexCapital", proxy, signer);
  const owner = await contract.owner();
  if (owner.toLowerCase() !== signer.address.toLowerCase()) throw new Error("Configured signer is not the contract owner.");
  if (await contract.legacySponsorRootReactivated().catch(() => false)) throw new Error("The sponsor root is already reactivated.");

  const decimals = await contract.tokenDecimals();
  const [memberBefore, blockedBefore, positionsBefore, pendingBefore] = await Promise.all([
    contract.members(ACCOUNT), contract.deactivated(ACCOUNT),
    contract.positionsOf(ACCOUNT), contract.pendingRoi(ACCOUNT)
  ]);
  if (!memberBefore.registered || !blockedBefore || positionsBefore.length !== 1
      || positionsBefore[0].principal !== ethers.parseUnits("101", decimals)) {
    throw new Error("The legacy sponsor root state does not match the expected registered, frozen 101-USDT position.");
  }
  console.log(JSON.stringify({ proxy, owner, account: ACCOUNT, registered: memberBefore.registered,
    deactivated: blockedBefore, principal: ethers.formatUnits(positionsBefore[0].principal, decimals),
    pendingRoi: ethers.formatUnits(pendingBefore, decimals) }, null, 2));
  if (process.env.MAINNET_REACTIVATE_CONFIRM !== "REACTIVATE_C871_SPONSOR_ROOT") {
    console.log("Dry run only. Set MAINNET_REACTIVATE_CONFIRM=REACTIVATE_C871_SPONSOR_ROOT to broadcast.");
    return;
  }

  const token = await ethers.getContractAt(["function balanceOf(address) view returns(uint256)"], await contract.paymentToken());
  const [poolBefore, depositedBefore] = await Promise.all([token.balanceOf(proxy), contract.totalDeposited()]);
  const tx = await contract.reactivateLegacySponsorRoot();
  console.log(`reactivateLegacySponsorRoot transaction: ${tx.hash}`);
  await tx.wait(5);

  const [memberAfter, blockedAfter, positionsAfter, pendingAfter, poolAfter, depositedAfter] = await Promise.all([
    contract.members(ACCOUNT), contract.deactivated(ACCOUNT), contract.positionsOf(ACCOUNT),
    contract.pendingRoi(ACCOUNT), token.balanceOf(proxy), contract.totalDeposited()
  ]);
  if (!memberAfter.registered || blockedAfter || positionsAfter.length !== 1
      || positionsAfter[0].principal !== positionsBefore[0].principal
      || positionsAfter[0].claimed !== positionsBefore[0].claimed
      || poolAfter !== poolBefore || depositedAfter !== depositedBefore) {
    throw new Error("Post-reactivation state verification failed.");
  }
  console.log(JSON.stringify({ transaction: tx.hash, account: ACCOUNT, registered: memberAfter.registered,
    deactivated: blockedAfter, principal: ethers.formatUnits(positionsAfter[0].principal, decimals),
    pendingRoi: ethers.formatUnits(pendingAfter, decimals), rewardPoolChange: (poolAfter - poolBefore).toString(),
    totalDepositedChange: (depositedAfter - depositedBefore).toString() }, null, 2));
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
