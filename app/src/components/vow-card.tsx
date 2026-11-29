"use client";

import { useState } from "react";
import { explorerAddress, type Vow, type VowStatus } from "@/lib/vowlock";
import {
  formatCountdown,
  formatDate,
  formatSol,
  shortAddress,
} from "@/lib/format";
import { ArrowUpRightIcon, CheckIcon, LockIcon } from "@/components/icons";

export type VowAction = "approve" | "reject" | "settle";
export type VowView = "creator" | "referee" | "settlement";

const statusStyles: Record<VowStatus, string> = {
  active: "bg-accent-soft text-accent-dark",
  kept: "bg-accent text-white",
  broken: "bg-danger-soft text-danger",
  expired: "bg-[#eee9dc] text-[#73603b]",
};

const statusLabels: Record<VowStatus, string> = {
  active: "Active",
  kept: "Kept",
  broken: "Broken",
  expired: "Expired",
};

const resolvedCopy: Partial<Record<VowStatus, string>> = {
  kept: "Stake returned to the creator",
  broken: "Stake sent to the beneficiary",
  expired: "Settled to the beneficiary after the deadline",
};

export function VowCard({
  vow,
  view,
  now,
  onAction,
}: {
  vow: Vow;
  view: VowView;
  now: number | null;
  onAction: (vow: Vow, action: VowAction) => Promise<boolean>;
}) {
  const [pending, setPending] = useState<VowAction | null>(null);
  const isActive = vow.status === "active";
  const isExpired = isActive && now !== null && vow.deadline <= now;
  const primaryAddressLabel = view === "creator" ? "Referee" : "Creator";
  const primaryAddress = view === "creator" ? vow.referee : vow.creator;

  async function perform(action: VowAction) {
    setPending(action);
    try {
      await onAction(vow, action);
    } finally {
      setPending(null);
    }
  }

  return (
    <article className="flex h-full flex-col rounded-2xl border border-line bg-surface p-5 sm:p-6">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="font-mono text-[11px] text-muted">VOW {vow.vowId}</p>
          <h3 className="mt-2 break-words text-lg font-semibold leading-7 tracking-[-0.025em]">
            {vow.title}
          </h3>
        </div>
        <span
          className={`shrink-0 rounded-md px-2.5 py-1 text-xs font-semibold ${statusStyles[vow.status]}`}
        >
          {statusLabels[vow.status]}
        </span>
      </div>

      <div className="mt-5 flex items-end justify-between gap-4 border-y border-line py-4">
        <div>
          <p className="text-xs text-muted">At stake</p>
          <p className="mt-1 text-2xl font-semibold tracking-[-0.04em]">
            {formatSol(vow.amountLamports)}{" "}
            <span className="text-sm font-medium tracking-normal text-muted">SOL</span>
          </p>
        </div>
        <div className="text-right">
          <p className="text-xs text-muted">
            {isActive ? "Time to deadline" : "Deadline"}
          </p>
          <p
            className={`mt-1 text-sm font-medium ${isExpired ? "text-danger" : "text-ink"}`}
          >
            {formatCountdown(vow.deadline, now, vow.status)}
          </p>
        </div>
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-4 text-sm">
        <div className="min-w-0">
          <dt className="text-xs text-muted">{primaryAddressLabel}</dt>
          <dd className="mt-1 truncate font-mono text-[13px]" title={primaryAddress}>
            {shortAddress(primaryAddress)}
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="text-xs text-muted">Beneficiary</dt>
          <dd
            className="mt-1 truncate font-mono text-[13px]"
            title={vow.beneficiary}
          >
            {shortAddress(vow.beneficiary)}
          </dd>
        </div>
      </dl>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-xs text-muted">
        <span>Due {formatDate(vow.deadline)}</span>
        <a
          className="inline-flex items-center gap-1 font-semibold text-accent hover:text-accent-dark"
          href={explorerAddress(vow.address)}
          target="_blank"
          rel="noreferrer"
        >
          View account
          <ArrowUpRightIcon className="h-3.5 w-3.5" />
        </a>
      </div>

      {vow.status !== "active" && (
        <div className="mt-5 flex items-center gap-2 rounded-lg bg-paper px-3 py-3 text-xs font-medium text-muted">
          {vow.status === "kept" ? (
            <CheckIcon className="h-4 w-4 shrink-0 text-accent" />
          ) : (
            <LockIcon className="h-4 w-4 shrink-0" />
          )}
          {resolvedCopy[vow.status]}
        </div>
      )}

      {view === "referee" && isActive && (
        <div className="mt-6 border-t border-line pt-5">
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              className="min-h-11 rounded-lg bg-accent px-3 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-accent-dark disabled:bg-muted/30 disabled:text-muted"
              onClick={() => perform("approve")}
              disabled={isExpired || pending !== null}
              title={isExpired ? "Approval is unavailable after the deadline" : undefined}
            >
              {pending === "approve" ? "Approving…" : "Approve"}
            </button>
            <button
              type="button"
              className="min-h-11 rounded-lg border border-danger/35 bg-transparent px-3 py-2.5 text-sm font-semibold text-danger transition-colors hover:bg-danger-soft disabled:opacity-50"
              onClick={() => perform("reject")}
              disabled={pending !== null}
            >
              {pending === "reject" ? "Rejecting…" : "Reject"}
            </button>
          </div>
          {isExpired && (
            <p className="mt-3 text-xs leading-5 text-danger">
              Approval closed at the deadline. You can still reject, or anyone can settle.
            </p>
          )}
        </div>
      )}

      {isExpired && (
        <div className={`${view === "referee" ? "mt-4" : "mt-auto pt-6"}`}>
          <div className="rounded-lg border border-danger/20 bg-danger-soft/55 p-3.5">
            <p className="text-xs leading-5 text-danger">
              The deadline passed. Settling sends {formatSol(vow.amountLamports)} SOL to
              the beneficiary.
            </p>
            <button
              type="button"
              className="mt-3 min-h-10 w-full rounded-lg bg-ink px-4 py-2.5 text-sm font-semibold text-white transition-opacity hover:opacity-85 disabled:opacity-50"
              onClick={() => perform("settle")}
              disabled={pending !== null}
            >
              {pending === "settle" ? "Settling…" : "Settle expired vow"}
            </button>
          </div>
        </div>
      )}
    </article>
  );
}
