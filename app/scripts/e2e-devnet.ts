// End-to-end test of the real client against the deployed devnet program.
// Run: NEXT_PUBLIC_PROGRAM_ID=<id> node scripts/e2e-devnet.ts  (Node >= 23, type stripping)
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import {
  Connection,
  Keypair,
  LAMPORTS_PER_SOL,
  PublicKey,
  SystemProgram,
  Transaction,
  sendAndConfirmTransaction,
  type VersionedTransaction,
} from "@solana/web3.js";
import {
  approveVow,
  createVow,
  fetchAllVows,
  rejectVow,
  settleExpired,
  type Vow,
} from "../src/lib/vowlock.ts";

const conn = new Connection(process.env.RPC_URL ?? "https://api.devnet.solana.com", "confirmed");
const creatorKp = Keypair.fromSecretKey(
  Uint8Array.from(JSON.parse(readFileSync(`${homedir()}/.config/solana/id.json`, "utf8"))),
);
const refereeKp = Keypair.generate();
const strangerKp = Keypair.generate();
const beneficiary = Keypair.generate().publicKey;

const walletOf = (kp: Keypair) => ({
  publicKey: kp.publicKey,
  signTransaction: async <T extends Transaction | VersionedTransaction>(tx: T) => {
    (tx as Transaction).partialSign(kp);
    return tx;
  },
  signAllTransactions: async <T extends Transaction | VersionedTransaction>(txs: T[]) => {
    txs.forEach((tx) => (tx as Transaction).partialSign(kp));
    return txs;
  },
});
const creator = walletOf(creatorKp);
const referee = walletOf(refereeKp);
const stranger = walletOf(strangerKp);

let failures = 0;
const check = (ok: boolean, msg: string) => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${msg}`);
  if (!ok) failures++;
};
const findVow = async (addr: string): Promise<Vow> => {
  const v = (await fetchAllVows(conn)).find((x) => x.address === addr);
  if (!v) throw new Error(`vow ${addr} not found`);
  return v;
};
const AMOUNT = 0.01;
const lamports = AMOUNT * LAMPORTS_PER_SOL;

async function main() {
  console.log("creator", creatorKp.publicKey.toBase58());
  // fund referee + stranger for fees
  const fund = new Transaction().add(
    SystemProgram.transfer({ fromPubkey: creatorKp.publicKey, toPubkey: refereeKp.publicKey, lamports: 0.02 * LAMPORTS_PER_SOL }),
    SystemProgram.transfer({ fromPubkey: creatorKp.publicKey, toPubkey: strangerKp.publicKey, lamports: 0.02 * LAMPORTS_PER_SOL }),
  );
  await sendAndConfirmTransaction(conn, fund, [creatorKp]);

  const now = () => Math.floor(Date.now() / 1000);
  const base = { amountSol: AMOUNT, referee: refereeKp.publicKey.toBase58(), beneficiary: beneficiary.toBase58() };

  // 1) create -> approve: SOL back to creator
  const a = await createVow(conn, creator, { ...base, title: "E2E approve", deadline: now() + 3600 });
  let v = await findVow(a.vow);
  check(v.status === "active" && v.amountLamports === lamports && v.title === "E2E approve", "create: decoded vow matches input");
  check((await conn.getBalance(new PublicKey(a.vow))) >= lamports, "create: SOL locked in PDA");

  let strangerFailed = false;
  try { await approveVow(conn, stranger, v); } catch { strangerFailed = true; }
  check(strangerFailed, "approve by non-referee is rejected");

  const creatorBefore = await conn.getBalance(creatorKp.publicKey);
  await approveVow(conn, referee, v);
  v = await findVow(a.vow);
  const creatorAfter = await conn.getBalance(creatorKp.publicKey);
  check(v.status === "kept" && v.resolvedAt > 0, "approve: status kept");
  check(creatorAfter - creatorBefore === lamports, `approve: creator got ${(creatorAfter - creatorBefore) / LAMPORTS_PER_SOL} SOL back`);

  let doubleFailed = false;
  try { await rejectVow(conn, referee, v); } catch { doubleFailed = true; }
  check(doubleFailed, "resolved vow cannot be resolved again");

  // 2) create -> reject: SOL to beneficiary
  const b = await createVow(conn, creator, { ...base, title: "E2E reject", deadline: now() + 3600 });
  await rejectVow(conn, referee, await findVow(b.vow));
  check((await findVow(b.vow)).status === "broken", "reject: status broken");
  check((await conn.getBalance(beneficiary)) === lamports, "reject: beneficiary received SOL");

  // 3) create with short deadline -> settle by anyone after expiry
  const c = await createVow(conn, creator, { ...base, title: "E2E expire", deadline: now() + 6 });
  let earlyFailed = false;
  try { await settleExpired(conn, stranger, await findVow(c.vow)); } catch { earlyFailed = true; }
  check(earlyFailed, "settle before deadline is rejected");
  await new Promise((r) => setTimeout(r, 15000));
  let lateApproveFailed = false;
  try { await approveVow(conn, referee, await findVow(c.vow)); } catch { lateApproveFailed = true; }
  check(lateApproveFailed, "approve after deadline is rejected");
  await settleExpired(conn, stranger, await findVow(c.vow));
  check((await findVow(c.vow)).status === "expired", "settle: status expired");
  check((await conn.getBalance(beneficiary)) === 2 * lamports, "settle: beneficiary received SOL");

  console.log(failures ? `\n${failures} FAILED` : "\nALL PASSED");
  process.exit(failures ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });
