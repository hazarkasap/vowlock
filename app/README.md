# Vowlock

A responsive Solana devnet interface for locking SOL behind a promise, with a trusted referee and a chosen beneficiary.

## Run locally

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000), connect Phantom or Solflare, and use the **Devnet faucet** link to fund your wallet.

To use a custom devnet RPC endpoint, create `.env.local`:

```bash
NEXT_PUBLIC_RPC_URL=https://your-devnet-rpc.example
```

## Verify a production build

```bash
npm run build
```

## Program client

`src/lib/vowlock.ts` talks to the Vowlock program on devnet
(`DhNj8eYUiNodZ8PJDMj5s2M8MBfCfwzPcpsSpaJhPMGJ`, override with `NEXT_PUBLIC_PROGRAM_ID`).
Instructions and the `Vow` account are encoded by hand (Anchor discriminators + Borsh layout),
so the app has no IDL or Anchor runtime dependency.

End-to-end test against devnet (uses `~/.config/solana/id.json` as the creator):

```bash
node scripts/e2e-devnet.ts
```
