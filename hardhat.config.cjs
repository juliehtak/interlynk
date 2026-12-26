require("dotenv").config({ quiet: true });
require("@nomicfoundation/hardhat-ethers");
require("@nomicfoundation/hardhat-chai-matchers");

const key = process.env.DEPLOYER_PRIVATE_KEY;

/** Gnosis Mainnet is deliberately not configured: this prototype is testnet-only. */
module.exports = {
  solidity: {
    version: "0.8.28",
    settings: { optimizer: { enabled: true, runs: 200 }, viaIR: true, evmVersion: "cancun" },
  },
  networks: {
    localhost: { url: "http://127.0.0.1:8545", chainId: 31337 },
    chiado: {
      url: process.env.CHIADO_RPC_URL || "https://rpc.chiadochain.net",
      chainId: 10200,
      accounts: key ? [key] : [],
    },
  },
  mocha: { timeout: 60000, parallel: true },
};
