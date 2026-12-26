import { formatEther } from "ethers";
import { network } from "./config";

export const sameAddress = (a?: string | null, b?: string | null) => !!a && !!b && a.toLowerCase() === b.toLowerCase();
export const shortAddress = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;
export const shortHash = (h: string) => `${h.slice(0, 10)}…${h.slice(-6)}`;

/** Exact below 6 decimals; otherwise truncated (never rounded up) and marked as approximate. */
function amount(wei: bigint): string {
  const [whole = "0", fraction = ""] = formatEther(wei).split(".");
  const digits = fraction.replace(/0+$/, "");
  const grouped = BigInt(whole).toLocaleString("en-US");
  if (digits.length <= 6) return digits ? `${grouped}.${digits}` : grouped;
  const cut = digits.slice(0, 6).replace(/0+$/, "");
  if (!cut && whole === "0") return "<0.000001";
  return cut ? `${grouped}.${cut}` : grouped;
}

/** Amount with the active network's currency, such as "0.5 ETH". */
export const money = (wei: bigint) => `${amount(wei)} ${network.currency.symbol}`;

export const dateTime = (unix: number) =>
  unix ? new Date(unix * 1000).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : "—";

export function duration(seconds: number): string {
  const units: [number, string][] = [[86_400, "day"], [3_600, "hour"], [60, "minute"]];
  for (const [size, name] of units) {
    if (seconds >= size) {
      const n = Math.round((seconds / size) * 10) / 10;
      return `${n} ${name}${n === 1 ? "" : "s"}`;
    }
  }
  return `${seconds} seconds`;
}

export function relative(unix: number, now: number): string {
  const delta = unix - now;
  return delta >= 0 ? `in ${duration(delta)}` : `${duration(-delta)} ago`;
}

/** Links in agreements come from the other party: allow only schemes that cannot run code. */
export function safeHref(uri: string): string | null {
  if (/^ipfs:\/\//i.test(uri)) return `https://ipfs.io/ipfs/${uri.slice(7).replace(/^\/+/, "")}`;
  try {
    const url = new URL(uri);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : null;
  } catch {
    return null;
  }
}

export const isReference = (uri: string) => safeHref(uri.trim()) !== null;
