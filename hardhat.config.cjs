require("dotenv").config({ quiet: true });
require("@nomicfoundation/hardhat-ethers");
require("@nomicfoundation/hardhat-chai-matchers");

const key = process.env.DEPLOYER_PRIVATE_KEY;

/** Every mainnet is deliberately not configured: this prototype is testnet-only. */
module.exports = {
  solidity: {
    version: "0.8.28",
    settings: { optimizer: { enabled: true, runs: 200 }, viaIR: true, evmVersion: "cancun" },
  },
  networks: {
    // Only used by `npm run check:kleros`, which copies Arbitrum Sepolia into memory.
    hardhat: { chains: { 421614: { hardforkHistory: { cancun: 0 } } } },
    localhost: { url: "http://127.0.0.1:8545", chainId: 31337 },
    arbitrumSepolia: {
      url: process.env.ARBITRUM_SEPOLIA_RPC_URL || "https://sepolia-rollup.arbitrum.io/rpc",
      chainId: 421614,
      accounts: key ? [key] : [],
    },
    chiado: {
      url: process.env.CHIADO_RPC_URL || "https://rpc.chiadochain.net",
      chainId: 10200,
      accounts: key ? [key] : [],
    },
  },
  mocha: { timeout: 60000, parallel: true },
};
