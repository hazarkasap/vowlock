"use client";

import { useMemo, type ReactNode } from "react";
import {
  ConnectionProvider,
  WalletProvider,
} from "@solana/wallet-adapter-react";
import { WalletModalProvider } from "@solana/wallet-adapter-react-ui";
import { clusterApiUrl } from "@solana/web3.js";

const endpoint =
  process.env.NEXT_PUBLIC_RPC_URL ?? clusterApiUrl("devnet");

export function WalletProviders({ children }: { children: ReactNode }) {
  // Phantom, Solflare, Backpack etc. register themselves via Wallet Standard.
  // Adding legacy adapters on top creates a second, stale Phantom connection
  // that fails with "not connected" after account switches.
  const wallets = useMemo(() => [], []);

  return (
    <ConnectionProvider endpoint={endpoint}>
      <WalletProvider wallets={wallets} autoConnect>
        <WalletModalProvider>{children}</WalletModalProvider>
      </WalletProvider>
    </ConnectionProvider>
  );
}
