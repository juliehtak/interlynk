// Copies compiled ABIs to sdk/abi so the frontend and SDK share one source.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const sources = {
  InterlynkEscrow: "artifacts/contracts/InterlynkEscrow.sol/InterlynkEscrow.json",
  TestArbitrator: "artifacts/contracts/test-only/TestArbitrator.sol/TestArbitrator.json",
};
mkdirSync("sdk/abi", { recursive: true });
for (const [name, path] of Object.entries(sources)) {
  const { abi } = JSON.parse(readFileSync(path, "utf8"));
  writeFileSync(`sdk/abi/${name}.json`, JSON.stringify(abi, null, 2) + "\n");
  console.log(`exported ${name} (${abi.length} entries)`);
}
