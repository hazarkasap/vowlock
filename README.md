# Vowlock — Put SOL on your word

![Vowlock banner](docs/assets/banner.png)

Lock SOL behind a promise. A friend you trust (the **referee**) confirms you kept it and
you get your SOL back. If you break it, or the deadline passes without confirmation, the
SOL goes to a **beneficiary** you chose up front (a charity, a club fund, a friend).

Built for the Dev3pack Global Hackathon (Malatya Build Station).

- **Live demo:** https://vowlock-bound-pay.vercel.app (Solana devnet, use Phantom/Solflare on Devnet)
- **Demo video:** https://vimeo.com/1250930736/0d1ebc8669
- **Program (devnet):** [`DhNj8eYUiNodZ8PJDMj5s2M8MBfCfwzPcpsSpaJhPMGJ`](https://explorer.solana.com/address/DhNj8eYUiNodZ8PJDMj5s2M8MBfCfwzPcpsSpaJhPMGJ?cluster=devnet)
- **Stack:** Anchor 1.2 (Rust) · Next.js · TypeScript · Tailwind · Solana Wallet Adapter

## The problem

Personal goals fail quietly: "study every day this week", "ship my side project by
Friday", "go to the gym three times". Nothing happens when we break them. Commitment
contracts work, but existing apps hold your money and decide the outcome themselves.

## How it works

1. **Lock.** Write your vow, choose a deadline and an amount, pick a referee and a
   beneficiary. The SOL moves into a program account (PDA) that nobody controls.
2. **Prove.** Show your referee you did it. They press **Approve** before the deadline.
3. **Outcome.**
   - Approved → SOL returns to you (`kept`).
   - Referee rejects → SOL goes to the beneficiary (`broken`).
   - Deadline passes with no approval → anyone can **Settle**, SOL goes to the beneficiary (`expired`).

## Why Solana

The money needs a neutral holder that nobody can take, including us. Solana fees are a
fraction of a cent and confirmation takes about a second, so small stakes like 0.05 SOL
make sense. Every outcome is public and verifiable on the explorer.

## On-chain program

`program/programs/vowlock/src/lib.rs`

| Instruction | Who | Rule | SOL goes to |
|---|---|---|---|
| `create_vow(vow_id, title, amount, deadline)` | creator | deadline in the future, referee ≠ creator, beneficiary ≠ creator, title ≤ 80 bytes | vow PDA |
| `approve_vow` | referee only | vow active, before deadline | creator |
| `reject_vow` | referee only | vow active | beneficiary |
| `settle_expired` | anyone | vow active, after deadline | beneficiary |

Vow PDA seeds: `["vow", creator, vow_id (u64 LE)]`. Each resolved vow stays on chain as
a public record (status + `resolved_at`).

## Run locally

```bash
# web app
cd app
cp .env.example .env.local   # NEXT_PUBLIC_PROGRAM_ID is already set to the devnet program
npm install
npm run dev                  # http://localhost:3000
```
Use Phantom or Solflare on **Devnet**. Get test SOL at https://faucet.solana.com.

```bash
# program
cd program
anchor build
solana program deploy target/deploy/vowlock.so --program-id target/deploy/vowlock-keypair.json --url devnet

# end-to-end test against devnet (create / approve / reject / expire + negative cases)
cd ../app
NEXT_PUBLIC_PROGRAM_ID=DhNj8eYUiNodZ8PJDMj5s2M8MBfCfwzPcpsSpaJhPMGJ node scripts/e2e-devnet.ts
```

## What's next

- Group challenges with a shared pool (everyone who keeps the vow splits the pot)
- USDC stakes
- Recurring vows for daily habits
- Mobile app for Solana Seeker with reminders before deadlines
