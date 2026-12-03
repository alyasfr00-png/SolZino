// Creates the house wallet (the server wallet that holds deposits and pays out winners).
// Run once:  npm run house-key
import { Keypair } from "@solana/web3.js";
import fs from "node:fs";

const file = ".env.local";
const env = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
const existing = env.match(/^HOUSE_SECRET_KEY=(.*)$/m);

let kp;
if (existing) {
  kp = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(existing[1])));
  console.log("A house wallet already exists in .env.local.");
} else {
  kp = Keypair.generate();
  const sep = env === "" || env.endsWith("\n") ? "" : "\n";
  fs.appendFileSync(file, `${sep}HOUSE_SECRET_KEY=${JSON.stringify(Array.from(kp.secretKey))}\n`);
  console.log("Created a new house wallet and saved its key in .env.local (never share or commit that file).");
}
console.log("\nHouse wallet address:", kp.publicKey.toBase58());
console.log("Fund it with test SOL at https://faucet.solana.com (choose Devnet) so it can pay cash-outs.");
