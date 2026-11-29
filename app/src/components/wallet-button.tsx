"use client";

import dynamic from "next/dynamic";
import { useWallet } from "@solana/wallet-adapter-react";
import { shortAddress } from "@/lib/format";

const WalletMultiButton = dynamic(
  () =>
    import("@solana/wallet-adapter-react-ui").then(
      (module) => module.WalletMultiButton,
    ),
  {
    ssr: false,
    loading: () => (
      <button className="wallet-adapter-button" type="button" disabled>
        Connect Wallet
      </button>
    ),
  },
);

export function WalletButton({ hero = false }: { hero?: boolean }) {
  const { connected, connecting, publicKey } = useWallet();
  const label = connected
    ? shortAddress(publicKey?.toBase58() ?? "")
    : connecting
      ? "Connecting…"
      : "Connect Wallet";

  return (
    <div className={hero ? "wallet-hero-button" : "wallet-header-button"}>
      <WalletMultiButton>{label}</WalletMultiButton>
    </div>
  );
}
