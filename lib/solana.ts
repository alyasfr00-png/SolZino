import { Connection, clusterApiUrl } from "@solana/web3.js";

export type Network = "devnet" | "testnet" | "mainnet-beta";

export const NETWORK: Network = (process.env.NEXT_PUBLIC_SOLANA_NETWORK as Network) || "mainnet-beta";
export const RPC = process.env.NEXT_PUBLIC_SOLANA_RPC || (NETWORK === "mainnet-beta" ? "https://api.mainnet-beta.solana.com" : clusterApiUrl(NETWORK));
export const connection = new Connection(RPC, "confirmed");

export const CHAIN =
  NETWORK === "mainnet-beta"
    ? ("solana:mainnet" as const)
    : NETWORK === "testnet"
      ? ("solana:testnet" as const)
      : ("solana:devnet" as const);

export const FEE_RESERVE = 0.00001;

export function explorerAddress(address: string) {
  const cluster = NETWORK === "mainnet-beta" ? "" : `?cluster=${NETWORK}`;
  return `https://explorer.solana.com/address/${address}${cluster}`;
}
