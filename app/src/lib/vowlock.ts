// Real on-chain client for the Vowlock Anchor program.
// Hand-encoded (no IDL dependency): discriminators = sha256("global:<ix>")[0..8]
// and sha256("account:Vow")[0..8].
import {
  Connection,
  PublicKey,
  SystemProgram,
  Transaction,
  TransactionInstruction,
  LAMPORTS_PER_SOL,
} from "@solana/web3.js";
import { Buffer } from "buffer";
import type { AnchorWallet } from "@solana/wallet-adapter-react";

export type VowStatus = "active" | "kept" | "broken" | "expired";
export interface Vow {
  address: string;
  creator: string;
  referee: string;
  beneficiary: string;
  vowId: string;
  title: string;
  amountLamports: number;
  createdAt: number;
  deadline: number;
  resolvedAt: number;
  status: VowStatus;
}
export interface CreateVowInput {
  title: string;
  amountSol: number;
  deadline: number;
  referee: string;
  beneficiary: string;
}

export const PROGRAM_ID: string =
  process.env.NEXT_PUBLIC_PROGRAM_ID ?? "DhNj8eYUiNodZ8PJDMj5s2M8MBfCfwzPcpsSpaJhPMGJ";
const programId = () => new PublicKey(PROGRAM_ID);

const DISC = {
  createVow: [78, 21, 71, 231, 45, 131, 0, 45],
  approveVow: [217, 80, 231, 131, 173, 211, 121, 32],
  rejectVow: [100, 140, 164, 83, 54, 245, 223, 243],
  settleExpired: [187, 68, 57, 40, 121, 72, 73, 161],
  vowAccount: [133, 240, 130, 20, 17, 215, 31, 12],
};
const STATUSES: VowStatus[] = ["active", "kept", "broken", "expired"];

const u64le = (v: bigint) => {
  const b = new Uint8Array(8);
  new DataView(b.buffer).setBigUint64(0, v, true);
  return b;
};
const i64le = (v: bigint) => {
  const b = new Uint8Array(8);
  new DataView(b.buffer).setBigInt64(0, v, true);
  return b;
};
const concat = (...parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
};

export function findVowPda(creator: PublicKey, vowId: bigint): PublicKey {
  return PublicKey.findProgramAddressSync(
    [new TextEncoder().encode("vow"), creator.toBytes(), u64le(vowId)],
    programId(),
  )[0];
}

function decodeVow(address: PublicKey, data: Uint8Array): Vow | null {
  if (data.length < 150) return null;
  for (let i = 0; i < 8; i++) if (data[i] !== DISC.vowAccount[i]) return null;
  const dv = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const pk = (o: number) => new PublicKey(data.subarray(o, o + 32)).toBase58();
  const titleLen = dv.getUint32(146, true);
  const title = new TextDecoder().decode(data.subarray(150, 150 + titleLen));
  return {
    address: address.toBase58(),
    creator: pk(8),
    referee: pk(40),
    beneficiary: pk(72),
    vowId: dv.getBigUint64(104, true).toString(),
    amountLamports: Number(dv.getBigUint64(112, true)),
    createdAt: Number(dv.getBigInt64(120, true)),
    deadline: Number(dv.getBigInt64(128, true)),
    resolvedAt: Number(dv.getBigInt64(136, true)),
    status: STATUSES[data[144]] ?? "active",
    title,
  };
}

export async function fetchAllVows(connection: Connection): Promise<Vow[]> {
  const accounts = await connection.getProgramAccounts(programId(), {
    commitment: "confirmed",
  });
  return accounts
    .map((a) => decodeVow(a.pubkey, a.account.data))
    .filter((v): v is Vow => v !== null)
    .sort((a, b) => b.createdAt - a.createdAt);
}

// Wallets from the adapter also expose sendTransaction (Phantom's preferred
// signAndSendTransaction path); fall back to sign + sendRaw for plain keypairs.
type TxWallet = AnchorWallet & {
  sendTransaction?: (
    tx: Transaction,
    connection: Connection,
    options?: { preflightCommitment?: "confirmed" },
  ) => Promise<string>;
};

async function send(
  connection: Connection,
  wallet: TxWallet,
  ix: TransactionInstruction,
): Promise<string> {
  const { blockhash, lastValidBlockHeight } =
    await connection.getLatestBlockhash("confirmed");
  const tx = new Transaction({
    feePayer: wallet.publicKey,
    blockhash,
    lastValidBlockHeight,
  }).add(ix);
  let sig: string;
  if (wallet.sendTransaction) {
    sig = await wallet.sendTransaction(tx, connection, { preflightCommitment: "confirmed" });
  } else {
    const signed = await wallet.signTransaction(tx);
    sig = await connection.sendRawTransaction(signed.serialize(), {
      preflightCommitment: "confirmed",
    });
  }
  const res = await connection.confirmTransaction(
    { signature: sig, blockhash, lastValidBlockHeight },
    "confirmed",
  );
  if (res.value.err) throw new Error(`Transaction failed: ${JSON.stringify(res.value.err)}`);
  return sig;
}

export async function createVow(
  connection: Connection,
  wallet: TxWallet,
  input: CreateVowInput,
): Promise<{ signature: string; vow: string }> {
  const creator = wallet.publicKey;
  const referee = new PublicKey(input.referee);
  const beneficiary = new PublicKey(input.beneficiary);
  const titleBytes = new TextEncoder().encode(input.title.trim());
  if (titleBytes.length === 0 || titleBytes.length > 80)
    throw new Error("Title must be 1–80 bytes");
  // Unique per creator: millisecond timestamp + random suffix.
  const vowId = BigInt(Date.now()) * BigInt(1000) +BigInt(Math.floor(Math.random() * 1000));
  const vow = findVowPda(creator, vowId);
  const amount = BigInt(Math.round(input.amountSol * LAMPORTS_PER_SOL));
  const titleLen = new Uint8Array(4);
  new DataView(titleLen.buffer).setUint32(0, titleBytes.length, true);

  const data = concat(
    Uint8Array.from(DISC.createVow),
    u64le(vowId),
    titleLen,
    titleBytes,
    u64le(amount),
    i64le(BigInt(Math.floor(input.deadline))),
  );
  const ix = new TransactionInstruction({
    programId: programId(),
    keys: [
      { pubkey: creator, isSigner: true, isWritable: true },
      { pubkey: referee, isSigner: false, isWritable: false },
      { pubkey: beneficiary, isSigner: false, isWritable: false },
      { pubkey: vow, isSigner: false, isWritable: true },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    ],
    data: Buffer.from(data),
  });
  const signature = await send(connection, wallet, ix);
  return { signature, vow: vow.toBase58() };
}

function decisionIx(disc: number[], wallet: TxWallet, v: Vow) {
  return new TransactionInstruction({
    programId: programId(),
    keys: [
      { pubkey: wallet.publicKey, isSigner: true, isWritable: false },
      { pubkey: new PublicKey(v.creator), isSigner: false, isWritable: true },
      { pubkey: new PublicKey(v.beneficiary), isSigner: false, isWritable: true },
      { pubkey: new PublicKey(v.address), isSigner: false, isWritable: true },
    ],
    data: Buffer.from(disc),
  });
}

export function approveVow(connection: Connection, wallet: TxWallet, vow: Vow) {
  return send(connection, wallet, decisionIx(DISC.approveVow, wallet, vow));
}

export function rejectVow(connection: Connection, wallet: TxWallet, vow: Vow) {
  return send(connection, wallet, decisionIx(DISC.rejectVow, wallet, vow));
}

export function settleExpired(connection: Connection, wallet: TxWallet, vow: Vow) {
  const ix = new TransactionInstruction({
    programId: programId(),
    keys: [
      { pubkey: wallet.publicKey, isSigner: true, isWritable: false },
      { pubkey: new PublicKey(vow.beneficiary), isSigner: false, isWritable: true },
      { pubkey: new PublicKey(vow.address), isSigner: false, isWritable: true },
    ],
    data: Buffer.from(DISC.settleExpired),
  });
  return send(connection, wallet, ix);
}

export const explorerTx = (sig: string) =>
  `https://explorer.solana.com/tx/${sig}?cluster=devnet`;
export const explorerAddress = (addr: string) =>
  `https://explorer.solana.com/address/${addr}?cluster=devnet`;
