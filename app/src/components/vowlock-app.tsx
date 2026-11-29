"use client";

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  useAnchorWallet,
  useConnection,
  useWallet,
} from "@solana/wallet-adapter-react";
import {
  approveVow,
  createVow,
  explorerTx,
  fetchAllVows,
  rejectVow,
  settleExpired,
  type CreateVowInput,
  type Vow,
} from "@/lib/vowlock";
import { friendlyError } from "@/lib/format";
import { WalletButton } from "@/components/wallet-button";
import { NewVowForm } from "@/components/new-vow-form";
import {
  VowCard,
  type VowAction,
  type VowView,
} from "@/components/vow-card";
import {
  ArrowUpRightIcon,
  CloseIcon,
  LockIcon,
  PlusIcon,
} from "@/components/icons";

type Tab = "my" | "judge" | "settle" | "new";
type ToastKind = "success" | "error";
interface ToastData {
  id: number;
  kind: ToastKind;
  message: string;
  signature?: string;
}

const actionFunctions = {
  approve: approveVow,
  reject: rejectVow,
  settle: settleExpired,
};

const actionSuccessMessages: Record<VowAction, string> = {
  approve: "Vow approved. The stake returns to the creator.",
  reject: "Vow rejected. The stake goes to the beneficiary.",
  settle: "Expired vow settled. The stake goes to the beneficiary.",
};

const tabContent: Record<Exclude<Tab, "new">, { title: string; copy: string }> = {
  my: {
    title: "My vows",
    copy: "Every promise you have put behind real stakes.",
  },
  judge: {
    title: "To judge",
    copy: "Active vows waiting for your call as referee.",
  },
  settle: {
    title: "Ready to settle",
    copy: "Expired active vows. Anyone can send these stakes to their beneficiaries.",
  },
};

function Wordmark() {
  return (
    <Link href="/" className="inline-flex items-center gap-2.5" aria-label="Vowlock home">
      <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent text-white">
        <LockIcon className="h-5 w-5" />
      </span>
      <span className="text-[21px] font-semibold tracking-[-0.045em]">vowlock</span>
    </Link>
  );
}

function Header() {
  return (
    <header className="border-b border-line bg-paper">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-3 px-4 py-4 sm:px-6 lg:px-8">
        <Wordmark />
        <div className="flex items-center gap-2.5 sm:gap-4">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-2.5 py-1 text-[11px] font-semibold text-accent-dark">
            <span className="h-1.5 w-1.5 rounded-full bg-accent" aria-hidden="true" />
            Devnet
          </span>
          <a
            className="hidden text-xs font-semibold text-muted underline decoration-line underline-offset-4 transition-colors hover:text-ink min-[420px]:inline"
            href="https://faucet.solana.com"
            target="_blank"
            rel="noreferrer"
          >
            Faucet
          </a>
          <WalletButton />
        </div>
      </div>
    </header>
  );
}

function Footer() {
  return (
    <footer className="border-t border-line">
      <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-6 text-xs text-muted sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
        <p>Vowlock on Solana devnet · Program DhNj…PMGJ</p>
        <a
          className="inline-flex w-fit items-center gap-1 font-medium text-ink hover:text-accent"
          href="https://faucet.solana.com"
          target="_blank"
          rel="noreferrer"
        >
          Get devnet SOL
          <ArrowUpRightIcon className="h-3.5 w-3.5" />
        </a>
      </div>
    </footer>
  );
}

function Landing() {
  return (
    <main>
      <section className="mx-auto grid max-w-6xl items-center gap-12 px-4 py-12 sm:px-6 sm:py-20 lg:grid-cols-[1.12fr_0.88fr] lg:gap-16 lg:px-8 lg:py-24">
        <div>
          <p className="mb-5 inline-flex items-center gap-2 text-sm font-medium text-accent">
            <LockIcon className="h-4 w-4" />
            Accountability, with something at stake
          </p>
          <h1 className="max-w-2xl text-[3.25rem] font-semibold leading-[0.98] tracking-[-0.065em] sm:text-7xl lg:text-[5.25rem]">
            Put SOL on your word.
          </h1>
          <p className="mt-7 max-w-xl text-lg leading-8 text-muted">
            Lock SOL behind a promise. A friend you trust confirms you kept it and
            you get it back — otherwise it goes to a cause you picked.
          </p>
          <div className="mt-8 flex flex-col items-stretch gap-4 min-[420px]:flex-row min-[420px]:items-center">
            <WalletButton hero />
            <a
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-lg px-3 text-sm font-semibold text-ink transition-colors hover:text-accent"
              href="#how-it-works"
            >
              See how it works
              <span aria-hidden="true">↓</span>
            </a>
          </div>
          <p className="mt-5 text-xs leading-5 text-muted">
            Phantom or Solflare · Devnet only · No mainnet funds
          </p>
        </div>

        <div className="relative mx-auto w-full max-w-md lg:mx-0 lg:justify-self-end">
          <div className="absolute -bottom-3 -left-3 -right-3 -top-3 -z-0 rounded-2xl border border-line/80" />
          <div className="relative rounded-2xl border border-ink/20 bg-surface p-6 sm:p-7">
            <div className="flex items-center justify-between gap-4">
              <span className="font-mono text-[11px] text-muted">EXAMPLE VOW / 001</span>
              <span className="rounded-md bg-accent-soft px-2.5 py-1 text-xs font-semibold text-accent-dark">
                Active
              </span>
            </div>
            <h2 className="mt-7 max-w-xs text-2xl font-semibold leading-8 tracking-[-0.04em]">
              Ship my side project by Friday
            </h2>
            <div className="mt-7 border-y border-line py-5">
              <p className="text-xs text-muted">I’m putting up</p>
              <p className="mt-1 text-4xl font-semibold tracking-[-0.055em]">
                0.25 <span className="text-base font-medium tracking-normal text-muted">SOL</span>
              </p>
            </div>
            <dl className="mt-5 space-y-4 text-sm">
              <div className="flex items-center justify-between gap-4">
                <dt className="text-muted">Referee</dt>
                <dd className="font-medium">A trusted friend</dd>
              </div>
              <div className="flex items-center justify-between gap-4">
                <dt className="text-muted">Deadline</dt>
                <dd className="font-medium">Friday, 6:00 PM</dd>
              </div>
              <div className="flex items-center justify-between gap-4">
                <dt className="text-muted">If I break it</dt>
                <dd className="font-medium">My chosen cause</dd>
              </div>
            </dl>
            <div className="mt-7 flex items-center gap-3 rounded-lg bg-accent-soft px-4 py-3.5 text-sm font-medium text-accent-dark">
              <LockIcon className="h-5 w-5 shrink-0" />
              Kept promise, returned stake.
            </div>
          </div>
        </div>
      </section>

      <section id="how-it-works" className="border-t border-line bg-surface">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <h2 className="text-2xl font-semibold tracking-[-0.04em] sm:text-3xl">
              Three steps. No excuses.
            </h2>
            <p className="text-sm text-muted">The outcome is publicly verifiable.</p>
          </div>
          <div className="mt-9 grid gap-8 md:grid-cols-3 md:gap-0">
            {[
              {
                number: "01",
                title: "Lock",
                copy: "Set a clear goal, choose your stake and deadline, then name a referee and a cause.",
              },
              {
                number: "02",
                title: "Prove",
                copy: "Do the work. Your referee checks the outcome and approves or rejects your vow.",
              },
              {
                number: "03",
                title: "Resolve",
                copy: "Get your SOL back if you kept it. Otherwise it goes to the cause — expired vows can be settled by anyone.",
              },
            ].map((step, index) => (
              <div
                key={step.number}
                className={`border-t border-line pt-5 md:pr-8 ${
                  index > 0 ? "md:border-l md:border-t-0 md:pl-8" : ""
                }`}
              >
                <p className="font-mono text-xs font-medium text-accent">{step.number}</p>
                <h3 className="mt-4 text-xl font-semibold tracking-[-0.03em]">
                  {step.title}
                </h3>
                <p className="mt-3 max-w-sm text-sm leading-6 text-muted">{step.copy}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}

function ToastItem({
  toast,
  onDismiss,
}: {
  toast: ToastData;
  onDismiss: (id: number) => void;
}) {
  useEffect(() => {
    const timer = window.setTimeout(() => onDismiss(toast.id), 7500);
    return () => window.clearTimeout(timer);
  }, [onDismiss, toast.id]);

  return (
    <div
      className={`toast-enter pointer-events-auto rounded-xl border bg-surface p-4 shadow-[0_8px_30px_rgba(23,33,28,0.12)] ${
        toast.kind === "error" ? "border-danger/35" : "border-accent/30"
      }`}
      role={toast.kind === "error" ? "alert" : "status"}
    >
      <div className="flex items-start gap-3">
        <span
          className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
            toast.kind === "error" ? "bg-danger" : "bg-accent"
          }`}
          aria-hidden="true"
        />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium leading-5">{toast.message}</p>
          {toast.signature && (
            <a
              className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-accent underline decoration-accent/30 underline-offset-4 hover:decoration-accent"
              href={explorerTx(toast.signature)}
              target="_blank"
              rel="noreferrer"
            >
              View on Explorer
              <ArrowUpRightIcon className="h-3.5 w-3.5" />
            </a>
          )}
        </div>
        <button
          type="button"
          className="-mr-1 -mt-1 rounded-md p-1 text-muted transition-colors hover:bg-paper hover:text-ink"
          onClick={() => onDismiss(toast.id)}
          aria-label="Dismiss notification"
        >
          <CloseIcon className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

function EmptyState({
  tab,
  onNewVow,
}: {
  tab: Exclude<Tab, "new">;
  onNewVow: () => void;
}) {
  const content: Record<Exclude<Tab, "new">, { title: string; copy: string }> = {
    my: {
      title: "No promises on the line yet.",
      copy: "Start with one specific goal and a stake that will make you show up.",
    },
    judge: {
      title: "Nothing waiting on your call.",
      copy: "When someone names you as referee, their active vows will appear here.",
    },
    settle: {
      title: "No expired vows to settle.",
      copy: "Active vows that pass their deadline will appear here for anyone to settle.",
    },
  };
  const item = content[tab];

  return (
    <div className="rounded-2xl border border-dashed border-muted/40 bg-surface/60 px-6 py-12 text-center sm:py-16">
      <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl border border-line bg-surface text-muted">
        <LockIcon className="h-5 w-5" />
      </span>
      <h3 className="mt-5 text-lg font-semibold tracking-[-0.025em]">{item.title}</h3>
      <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted">{item.copy}</p>
      {tab === "my" && (
        <button
          type="button"
          className="mt-6 inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-accent px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-accent-dark"
          onClick={onNewVow}
        >
          <PlusIcon className="h-4 w-4" />
          Create your first vow
        </button>
      )}
    </div>
  );
}

function DashboardSection({
  title,
  copy,
  children,
}: {
  title: string;
  copy: string;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby="dashboard-section-title">
      <div className="mb-5">
        <h2 id="dashboard-section-title" className="text-2xl font-semibold tracking-[-0.035em]">
          {title}
        </h2>
        <p className="mt-1.5 text-sm leading-6 text-muted">{copy}</p>
      </div>
      {children}
    </section>
  );
}

export function VowlockApp() {
  const { connection } = useConnection();
  const baseAnchorWallet = useAnchorWallet();
  const { connected, publicKey, sendTransaction } = useWallet();
  const anchorWallet = useMemo(
    () => (baseAnchorWallet ? { ...baseAnchorWallet, sendTransaction } : undefined),
    [baseAnchorWallet, sendTransaction],
  );
  const creator = publicKey?.toBase58() ?? "";
  const [vows, setVows] = useState<Vow[]>([]);
  const [activeTab, setActiveTab] = useState<Tab>("my");
  const [isLoading, setIsLoading] = useState(true);
  const [now, setNow] = useState<number | null>(null);
  const [toasts, setToasts] = useState<ToastData[]>([]);
  const toastId = useRef(0);

  const dismissToast = useCallback((id: number) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const pushToast = useCallback(
    (kind: ToastKind, message: string, signature?: string) => {
      toastId.current += 1;
      const toast = { id: toastId.current, kind, message, signature };
      setToasts((current) => [...current.slice(-2), toast]);
    },
    [],
  );

  const refreshVows = useCallback(
    async (showLoading = true) => {
      if (showLoading) setIsLoading(true);
      try {
        const result = await fetchAllVows(connection);
        setVows(result);
      } catch (error) {
        pushToast("error", friendlyError(error));
      } finally {
        setIsLoading(false);
      }
    },
    [connection, pushToast],
  );

  useEffect(() => {
    if (!connected) return;
    let cancelled = false;

    fetchAllVows(connection)
      .then((result) => {
        if (cancelled) return;
        setVows(result);
        setIsLoading(false);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        pushToast("error", friendlyError(error));
        setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [connected, creator, connection, pushToast]);

  useEffect(() => {
    const updateClock = () => setNow(Math.floor(Date.now() / 1000));
    updateClock();
    const timer = window.setInterval(updateClock, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const runTransaction = useCallback(
    async (
      operation: () => Promise<string | { signature: string; vow: string }>,
      successMessage: string,
    ): Promise<boolean> => {
      try {
        const result = await operation();
        const signature = typeof result === "string" ? result : result.signature;
        pushToast("success", successMessage, signature);
        await refreshVows(false);
        return true;
      } catch (error) {
        pushToast("error", friendlyError(error));
        return false;
      }
    },
    [pushToast, refreshVows],
  );

  const handleCreate = useCallback(
    async (input: CreateVowInput) => {
      if (!anchorWallet) {
        pushToast("error", "Connect a wallet that supports transaction signing.");
        return false;
      }
      const created = await runTransaction(
        () => createVow(connection, anchorWallet, input),
        "Vow created. Your promise is active.",
      );
      if (created) setActiveTab("my");
      return created;
    },
    [anchorWallet, connection, pushToast, runTransaction],
  );

  const handleAction = useCallback(
    async (vow: Vow, action: VowAction) => {
      if (!anchorWallet) {
        pushToast("error", "Connect a wallet that supports transaction signing.");
        return false;
      }
      return runTransaction(
        () => actionFunctions[action](connection, anchorWallet, vow),
        actionSuccessMessages[action],
      );
    },
    [anchorWallet, connection, pushToast, runTransaction],
  );

  const myVows = vows.filter((vow) => vow.creator === creator);
  const judgeVows = vows.filter(
    (vow) => vow.referee === creator && vow.status === "active",
  );
  const settleVows = vows.filter(
    (vow) =>
      vow.status === "active" && now !== null && vow.deadline <= now,
  );

  const tabs: { id: Tab; label: string; count?: number }[] = [
    { id: "my", label: "My vows", count: myVows.length },
    { id: "judge", label: "To judge", count: judgeVows.length },
    { id: "settle", label: "Settle", count: settleVows.length },
    { id: "new", label: "New vow" },
  ];

  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <div className="flex-1">
        {connected && creator ? (
          <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="text-sm font-medium text-accent">Your commitments</p>
                <h1 className="mt-2 text-3xl font-semibold tracking-[-0.045em] sm:text-4xl">
                  Your word, at work.
                </h1>
                <p className="mt-2 max-w-lg text-sm leading-6 text-muted">
                  Keep an eye on your stakes, make referee calls, and settle expired vows.
                </p>
              </div>
              <button
                type="button"
                className="inline-flex min-h-11 w-fit items-center justify-center gap-2 rounded-lg bg-accent px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-accent-dark"
                onClick={() => setActiveTab("new")}
              >
                <PlusIcon className="h-4 w-4" />
                New vow
              </button>
            </div>


            <nav
              className="mt-7 grid grid-cols-2 gap-1.5 rounded-xl border border-line bg-[#e9ece5] p-1.5 sm:flex sm:w-fit"
              aria-label="Vow views"
            >
              {tabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors ${
                    activeTab === tab.id
                      ? "bg-surface text-ink"
                      : "text-muted hover:text-ink"
                  }`}
                  onClick={() => setActiveTab(tab.id)}
                  aria-pressed={activeTab === tab.id}
                >
                  {tab.id === "new" && <PlusIcon className="h-4 w-4" />}
                  {tab.label}
                  {tab.count !== undefined && (
                    <span
                      className={`min-w-5 rounded px-1 py-0.5 text-center font-mono text-[10px] ${
                        activeTab === tab.id ? "bg-accent-soft text-accent-dark" : "bg-line/60 text-muted"
                      }`}
                    >
                      {tab.count}
                    </span>
                  )}
                </button>
              ))}
            </nav>

            <div className="mt-8">
              {activeTab === "new" ? (
                <NewVowForm creator={creator} onCreate={handleCreate} />
              ) : (
                <DashboardSection
                  title={tabContent[activeTab].title}
                  copy={tabContent[activeTab].copy}
                >
                  {isLoading ? (
                    <div className="rounded-2xl border border-line bg-surface px-6 py-12 text-center text-sm text-muted">
                      Loading vows…
                    </div>
                  ) : (
                    (() => {
                      const list =
                        activeTab === "my"
                          ? myVows
                          : activeTab === "judge"
                            ? judgeVows
                            : settleVows;
                      const view: VowView =
                        activeTab === "my"
                          ? "creator"
                          : activeTab === "judge"
                            ? "referee"
                            : "settlement";

                      return list.length > 0 ? (
                        <div className="grid items-start gap-4 lg:grid-cols-2">
                          {list.map((vow) => (
                            <VowCard
                              key={vow.address}
                              vow={vow}
                              view={view}
                              now={now}
                              onAction={handleAction}
                            />
                          ))}
                        </div>
                      ) : (
                        <EmptyState tab={activeTab} onNewVow={() => setActiveTab("new")} />
                      );
                    })()
                  )}
                </DashboardSection>
              )}
            </div>
          </main>
        ) : (
          <Landing />
        )}
      </div>
      <Footer />

      <div className="pointer-events-none fixed inset-x-4 bottom-4 z-[90] flex flex-col gap-2 sm:left-auto sm:w-[390px]" aria-live="polite">
        {toasts.map((toast) => (
          <ToastItem key={toast.id} toast={toast} onDismiss={dismissToast} />
        ))}
      </div>
    </div>
  );
}
