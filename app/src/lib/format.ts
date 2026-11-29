import type { VowStatus } from "@/lib/vowlock";

export function shortAddress(address: string): string {
  if (address.length <= 10) return address;
  return `${address.slice(0, 4)}…${address.slice(-4)}`;
}

export function formatSol(lamports: number): string {
  const sol = lamports / 1_000_000_000;
  return sol.toLocaleString("en-US", { maximumFractionDigits: 9 });
}

export function formatDate(timestamp: number): string {
  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(timestamp * 1000));
}

export function formatCountdown(
  deadline: number,
  now: number | null,
  status: VowStatus,
): string {
  if (status !== "active") return formatDate(deadline);
  if (now === null) return "Checking the clock…";

  const seconds = deadline - now;
  if (seconds <= 0) return "Deadline passed";

  const days = Math.floor(seconds / 86_400);
  const hours = Math.floor((seconds % 86_400) / 3_600);
  const minutes = Math.floor((seconds % 3_600) / 60);
  const remainingSeconds = seconds % 60;

  if (days > 0) return `${days}d ${hours}h remaining`;
  if (hours > 0) return `${hours}h ${minutes}m remaining`;
  return `${minutes}m ${remainingSeconds.toString().padStart(2, "0")}s remaining`;
}

export function toDateTimeLocal(secondsFromNow: number): string {
  const date = new Date(Date.now() + secondsFromNow * 1000);
  const localTime = new Date(
    date.getTime() - date.getTimezoneOffset() * 60_000,
  );
  return localTime.toISOString().slice(0, 16);
}

export function friendlyError(error: unknown): string {
  const rawMessage =
    error instanceof Error ? error.message : "Something went wrong.";
  const message = rawMessage.toLowerCase();
  if (typeof console !== "undefined") console.error("[vowlock] tx error", error);

  if (
    message.includes("user rejected") ||
    message.includes("rejected the request") ||
    message.includes("transaction was rejected") ||
    message.includes("4001")
  ) {
    return "Transaction cancelled in your wallet. Nothing was changed.";
  }

  if (
    message.includes("insufficient") ||
    message.includes("not enough sol") ||
    message.includes("attempt to debit") ||
    /custom program error: 0x1$/.test(message)
  ) {
    return "Not enough devnet SOL for this transaction. Use the faucet, then try again.";
  }

  if (
    message.includes("wallet not connected") ||
    message.includes("no wallet") ||
    message.includes("wallet is disconnected")
  ) {
    return "Connect your wallet to continue.";
  }

  if (
    message.includes("blockhash") ||
    message.includes("network") ||
    message.includes("failed to fetch") ||
    message.includes("429")
  ) {
    return "The devnet connection is busy or unavailable. Please try again.";
  }

  return rawMessage.length > 180
    ? "The transaction could not be completed. Please try again."
    : rawMessage;
}
