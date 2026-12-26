// Deploys the escrow. On Arbitrum Sepolia it uses Kleros's testnet court. Elsewhere it also
// deploys the test-only arbitrator, unless ARBITRATOR_ADDRESS is set.
// Writes addresses to sdk/deployments.json, which the frontend and SDK read.
const { readFileSync, writeFileSync } = require("node:fs");
const { join } = require("node:path");
const { ethers, network } = require("hardhat");

const kleros = require("./kleros.cjs");

const ARBITRUM_SEPOLIA = 421614;
const FAUCETS = {
  [ARBITRUM_SEPOLIA]: "https://faucet.quicknode.com/arbitrum/sepolia",
  10200: "https://faucet.gnosischain.com/?chain=chiado",
};
const ALLOWED = [ARBITRUM_SEPOLIA, 10200, 31337];
const FILE = join(__dirname, "../sdk/deployments.json");

async function main() {
  const chainId = Number((await ethers.provider.getNetwork()).chainId);
  if (!ALLOWED.includes(chainId)) throw new Error(`Refusing to deploy to chain ${chainId}: testnets only.`);
  const [deployer] = await ethers.getSigners();
  if (!deployer) throw new Error("Set DEPLOYER_PRIVATE_KEY in .env (a throwaway testnet key).");
  const balance = await ethers.provider.getBalance(deployer.address);
  console.log(`Network ${network.name} (${chainId})\nDeployer ${deployer.address}, balance ${ethers.formatEther(balance)} ${chainId === ARBITRUM_SEPOLIA ? "ETH" : "xDAI"}`);
  if (balance === 0n) throw new Error(`The deployer has no test funds. Use ${FAUCETS[chainId] ?? "a funded local account"}`);

  const useKleros = chainId === ARBITRUM_SEPOLIA;
  let arbitrator = useKleros ? kleros.CORE : process.env.ARBITRATOR_ADDRESS;
  if (useKleros) {
    const core = await ethers.getContractAt("IArbitrator", kleros.CORE);
    const fee = await core.arbitrationCost(kleros.EXTRA_DATA); // Fails here, before deploying, if Kleros has moved.
    console.log(`Kleros testnet court ${kleros.COURT_ID}, current fee ${ethers.formatEther(fee)} ETH`);
  } else if (!arbitrator) {
    const fee = ethers.parseEther(process.env.TEST_ARBITRATION_FEE || "0.001");
    const owner = process.env.TEST_ARBITRATOR_OWNER || deployer.address;
    const contract = await ethers.deployContract("TestArbitrator", [fee, owner]);
    await contract.waitForDeployment();
    arbitrator = contract.target;
    console.log(`TestArbitrator (NOT LIVE KLEROS) ${arbitrator}, ruled by ${owner}`);
  }
  const escrow = await ethers.deployContract("InterlynkEscrow", [
    arbitrator,
    useKleros ? kleros.EXTRA_DATA : process.env.ARBITRATOR_EXTRA_DATA || "0x",
    useKleros ? "" : process.env.META_EVIDENCE_URI || "",
    useKleros
      ? [kleros.TEMPLATE_REGISTRY, kleros.EVIDENCE_MODULE, kleros.TEMPLATE]
      : [ethers.ZeroAddress, ethers.ZeroAddress, ""],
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
