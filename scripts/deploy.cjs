// Deploys the escrow and, unless ARBITRATOR_ADDRESS is set, the test-only arbitrator.
// Writes addresses to sdk/deployments.json, which the frontend and SDK read.
const { readFileSync, writeFileSync } = require("node:fs");
const { join } = require("node:path");
const { ethers, network } = require("hardhat");

const ALLOWED = [10200, 31337];
const FILE = join(__dirname, "../sdk/deployments.json");

async function main() {
  const chainId = Number((await ethers.provider.getNetwork()).chainId);
  if (!ALLOWED.includes(chainId)) throw new Error(`Refusing to deploy to chain ${chainId}: testnets only.`);
  const [deployer] = await ethers.getSigners();
  if (!deployer) throw new Error("Set DEPLOYER_PRIVATE_KEY in .env (a throwaway testnet key).");
  const balance = await ethers.provider.getBalance(deployer.address);
  console.log(`Network ${network.name} (${chainId})\nDeployer ${deployer.address}, balance ${ethers.formatEther(balance)} xDAI`);
  if (balance === 0n) throw new Error("Deployer has no test xDAI. Use https://faucet.gnosischain.com/?chain=chiado");

  let arbitrator = process.env.ARBITRATOR_ADDRESS;
  if (!arbitrator) {
    const fee = ethers.parseEther(process.env.TEST_ARBITRATION_FEE || "0.001");
    const owner = process.env.TEST_ARBITRATOR_OWNER || deployer.address;
    const contract = await ethers.deployContract("TestArbitrator", [fee, owner]);
    await contract.waitForDeployment();
    arbitrator = contract.target;
    console.log(`TestArbitrator (NOT LIVE KLEROS) ${arbitrator}, ruled by ${owner}`);
  }
  const escrow = await ethers.deployContract("InterlynkEscrow", [
    arbitrator, process.env.ARBITRATOR_EXTRA_DATA || "0x", process.env.META_EVIDENCE_URI || "",
  ]);
  const receipt = await escrow.deploymentTransaction().wait(chainId === 31337 ? 1 : 2);
  console.log(`InterlynkEscrow ${escrow.target}\nTransaction ${receipt.hash}`);

  const all = JSON.parse(readFileSync(FILE, "utf8"));
  all[chainId] = { escrow: escrow.target, arbitrator, deployBlock: receipt.blockNumber };
  writeFileSync(FILE, JSON.stringify(all, null, 2) + "\n");
  console.log("Updated sdk/deployments.json");
}

main().catch((error) => {
  console.error(error.message ?? error);
  process.exitCode = 1;
});
