"use client";

import { useState, type FormEvent } from "react";
import { PublicKey } from "@solana/web3.js";
import { DEMO_CHARITY_ADDRESS } from "@/lib/presets";
import { toDateTimeLocal } from "@/lib/format";
import type { CreateVowInput } from "@/lib/vowlock";
import { ArrowUpRightIcon } from "@/components/icons";

type Field = "title" | "amount" | "deadline" | "referee" | "beneficiary";
type Errors = Partial<Record<Field, string>>;

const quickDeadlines = [
  { label: "5 min (demo)", seconds: 5 * 60 },
  { label: "1 day", seconds: 24 * 60 * 60 },
  { label: "1 week", seconds: 7 * 24 * 60 * 60 },
];

const inputClass =
  "mt-2 w-full rounded-lg border border-line bg-surface px-3.5 py-3 text-[15px] text-ink outline-none transition-colors placeholder:text-muted/70 hover:border-muted/60 focus:border-accent focus:ring-2 focus:ring-accent/10 disabled:opacity-60";

function validAddress(value: string): string | null {
  try {
    return new PublicKey(value.trim()).toBase58();
  } catch {
    return null;
  }
}

export function NewVowForm({
  creator,
  onCreate,
}: {
  creator: string;
  onCreate: (input: CreateVowInput) => Promise<boolean>;
}) {
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [deadline, setDeadline] = useState(() =>
    toDateTimeLocal(24 * 60 * 60),
  );
  const [referee, setReferee] = useState("");
  const [beneficiary, setBeneficiary] = useState("");
  const [selectedQuick, setSelectedQuick] = useState<number | null>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [submitting, setSubmitting] = useState(false);

  const titleBytes = new TextEncoder().encode(title).length;

  function clearError(field: Field) {
    setErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
  }

  function chooseDeadline(seconds: number) {
    setDeadline(toDateTimeLocal(seconds));
    setSelectedQuick(seconds);
    clearError("deadline");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextErrors: Errors = {};
    const cleanTitle = title.trim();
    const cleanTitleBytes = new TextEncoder().encode(cleanTitle).length;
    const amountSol = Number(amount);
    const deadlineSeconds = Math.floor(new Date(deadline).getTime() / 1000);
    const refereeAddress = validAddress(referee);
    const beneficiaryAddress = validAddress(beneficiary);

    if (!cleanTitle) {
      nextErrors.title = "Tell yourself exactly what you are committing to.";
    } else if (cleanTitleBytes > 80) {
      nextErrors.title = "Keep the title to 80 bytes or fewer.";
    }

    const lamports = Math.round(amountSol * 1_000_000_000);
    if (!amount || !Number.isFinite(amountSol) || amountSol <= 0) {
      nextErrors.amount = "Enter an amount greater than 0 SOL.";
    } else if (
      !Number.isSafeInteger(lamports) ||
      Math.abs(amountSol * 1_000_000_000 - lamports) > 0.000001
    ) {
      nextErrors.amount = "Use a valid SOL amount with at most 9 decimal places.";
    }

    if (!deadline || !Number.isFinite(deadlineSeconds)) {
      nextErrors.deadline = "Choose a deadline.";
    } else if (deadlineSeconds <= Math.floor(Date.now() / 1000)) {
      nextErrors.deadline = "The deadline needs to be in the future.";
    }

    if (!refereeAddress) {
      nextErrors.referee = "Enter a valid Solana wallet address.";
    } else if (refereeAddress === creator) {
      nextErrors.referee = "Choose someone else — you cannot referee your own vow.";
    }

    if (!beneficiaryAddress) {
      nextErrors.beneficiary = "Enter a valid Solana wallet address.";
    } else if (beneficiaryAddress === creator) {
      nextErrors.beneficiary = "Choose a beneficiary other than your own wallet.";
    }

    setErrors(nextErrors);
    if (
      Object.keys(nextErrors).length > 0 ||
      !refereeAddress ||
      !beneficiaryAddress
    ) {
      return;
    }

    setSubmitting(true);
    try {
      const created = await onCreate({
        title: cleanTitle,
        amountSol,
        deadline: deadlineSeconds,
        referee: refereeAddress,
        beneficiary: beneficiaryAddress,
      });
      if (created) {
        setTitle("");
        setAmount("");
        setDeadline(toDateTimeLocal(24 * 60 * 60));
        setReferee("");
        setBeneficiary("");
        setSelectedQuick(null);
        setErrors({});
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="overflow-hidden rounded-2xl border border-line bg-surface">
      <div className="border-b border-line px-5 py-6 sm:px-8 sm:py-7">
        <p className="text-sm font-medium text-accent">New vow</p>
        <h2 className="mt-2 text-2xl font-semibold tracking-[-0.035em] sm:text-3xl">
          Make the goal concrete.
        </h2>
        <p className="mt-2 max-w-xl text-sm leading-6 text-muted">
          Choose a specific outcome, a meaningful stake, and one person you
          trust to make the call.
        </p>
      </div>

      <form
        className="grid gap-6 px-5 py-6 sm:grid-cols-2 sm:px-8 sm:py-8"
        onSubmit={handleSubmit}
        noValidate
      >
        <div className="sm:col-span-2">
          <div className="flex items-baseline justify-between gap-4">
            <label className="text-sm font-semibold" htmlFor="vow-title">
              Your promise
            </label>
            <span
              className={`font-mono text-xs ${titleBytes > 80 ? "text-danger" : "text-muted"}`}
            >
              {titleBytes}/80 bytes
            </span>
          </div>
          <input
            id="vow-title"
            className={inputClass}
            value={title}
            onChange={(event) => {
              setTitle(event.target.value);
              clearError("title");
            }}
            placeholder="Ship my side project by Friday"
            maxLength={80}
            disabled={submitting}
            aria-invalid={Boolean(errors.title)}
            aria-describedby={errors.title ? "title-error" : undefined}
          />
          {errors.title && (
            <p id="title-error" className="mt-2 text-sm text-danger" role="alert">
              {errors.title}
            </p>
          )}
        </div>

        <div>
          <label className="text-sm font-semibold" htmlFor="vow-amount">
            Amount at stake
          </label>
          <div className="relative">
            <input
              id="vow-amount"
              className={`${inputClass} pr-14`}
              value={amount}
              onChange={(event) => {
                setAmount(event.target.value);
                clearError("amount");
              }}
              placeholder="0.10"
              type="number"
              inputMode="decimal"
              min="0.000000001"
              step="0.001"
              disabled={submitting}
              aria-invalid={Boolean(errors.amount)}
              aria-describedby={errors.amount ? "amount-error" : "amount-hint"}
            />
            <span className="pointer-events-none absolute right-3.5 top-1/2 mt-1 text-sm font-medium text-muted">
              SOL
            </span>
          </div>
          {errors.amount ? (
            <p id="amount-error" className="mt-2 text-sm text-danger" role="alert">
              {errors.amount}
            </p>
          ) : (
            <p id="amount-hint" className="mt-2 text-xs leading-5 text-muted">
              Devnet SOL only for this prototype.
            </p>
          )}
        </div>

        <div>
          <label className="text-sm font-semibold" htmlFor="vow-deadline">
            Deadline
          </label>
          <input
            id="vow-deadline"
            className={inputClass}
            value={deadline}
            onChange={(event) => {
              setDeadline(event.target.value);
              setSelectedQuick(null);
              clearError("deadline");
            }}
            type="datetime-local"
            disabled={submitting}
            aria-invalid={Boolean(errors.deadline)}
            aria-describedby={errors.deadline ? "deadline-error" : undefined}
          />
          <div className="mt-2 flex flex-wrap gap-1.5">
            {quickDeadlines.map((quick) => (
              <button
                key={quick.seconds}
                type="button"
                className={`rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  selectedQuick === quick.seconds
                    ? "border-accent bg-accent-soft text-accent-dark"
                    : "border-line bg-transparent text-muted hover:border-muted/60 hover:text-ink"
                }`}
                onClick={() => chooseDeadline(quick.seconds)}
                disabled={submitting}
                aria-pressed={selectedQuick === quick.seconds}
              >
                {quick.label}
              </button>
            ))}
          </div>
          {errors.deadline && (
            <p id="deadline-error" className="mt-2 text-sm text-danger" role="alert">
              {errors.deadline}
            </p>
          )}
        </div>

        <div className="sm:col-span-2">
          <label className="text-sm font-semibold" htmlFor="vow-referee">
            Referee wallet
          </label>
          <input
            id="vow-referee"
            className={`${inputClass} font-mono text-[13px]`}
            value={referee}
            onChange={(event) => {
              setReferee(event.target.value);
              clearError("referee");
            }}
            placeholder="Your trusted friend's Solana address"
            autoComplete="off"
            spellCheck={false}
            disabled={submitting}
            aria-invalid={Boolean(errors.referee)}
            aria-describedby={errors.referee ? "referee-error" : "referee-hint"}
          />
          {errors.referee ? (
            <p id="referee-error" className="mt-2 text-sm text-danger" role="alert">
              {errors.referee}
            </p>
          ) : (
            <p id="referee-hint" className="mt-2 text-xs leading-5 text-muted">
              They can approve before the deadline, or reject while the vow is active.
            </p>
          )}
        </div>

        <div className="sm:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-sm font-semibold" htmlFor="vow-beneficiary">
              Beneficiary wallet
            </label>
            <button
              type="button"
              className="text-xs font-semibold text-accent underline decoration-accent/30 underline-offset-4 hover:decoration-accent"
              onClick={() => {
                setBeneficiary(DEMO_CHARITY_ADDRESS);
                clearError("beneficiary");
              }}
              disabled={submitting}
            >
              Demo charity
            </button>
          </div>
          <input
            id="vow-beneficiary"
            className={`${inputClass} font-mono text-[13px]`}
            value={beneficiary}
            onChange={(event) => {
              setBeneficiary(event.target.value);
              clearError("beneficiary");
            }}
            placeholder={DEMO_CHARITY_ADDRESS}
            autoComplete="off"
            spellCheck={false}
            disabled={submitting}
            aria-invalid={Boolean(errors.beneficiary)}
            aria-describedby={
              errors.beneficiary ? "beneficiary-error" : "beneficiary-hint"
            }
          />
          {errors.beneficiary ? (
            <p
              id="beneficiary-error"
              className="mt-2 text-sm text-danger"
              role="alert"
            >
              {errors.beneficiary}
            </p>
          ) : (
            <p id="beneficiary-hint" className="mt-2 text-xs leading-5 text-muted">
              Rejected or expired vows send the stake to this address.
            </p>
          )}
        </div>

        <div className="border-t border-line pt-6 sm:col-span-2">
          <button
            className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-accent px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-accent-dark disabled:opacity-55 sm:w-auto"
            type="submit"
            disabled={submitting}
          >
            {submitting ? "Creating vow…" : "Create vow"}
            {!submitting && <ArrowUpRightIcon className="h-4 w-4" />}
          </button>
          <p className="mt-3 text-xs leading-5 text-muted">
            Your wallet will ask you to approve one transaction. The SOL is held by
            the Vowlock program until your referee decides or the deadline passes.
          </p>
        </div>
      </form>
    </section>
  );
}
